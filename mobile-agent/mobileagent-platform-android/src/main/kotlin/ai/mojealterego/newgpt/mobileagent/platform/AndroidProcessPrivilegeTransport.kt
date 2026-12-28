package ai.mojealterego.newgpt.mobileagent.platform

import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeChannel
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeCommandAllowlist
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeCommandTransport
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeProbeResult
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeTransportOutcome
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegedCommand
import ai.mojealterego.newgpt.mobileagent.domain.model.ErrorCode
import ai.mojealterego.newgpt.mobileagent.domain.security.SecretRedactor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

sealed interface ProcessCommandResult {
    data class Completed(val exitCode: Int, val output: String, val truncated: Boolean) : ProcessCommandResult
    data class TimedOut(val output: String) : ProcessCommandResult
    data class LaunchFailure(val reason: String) : ProcessCommandResult
}

class ProcessCommandRunner(private val maxOutputBytes: Int = 32 * 1024) {
    init { require(maxOutputBytes in 1024..256 * 1024) }

    suspend fun run(argv: List<String>, timeoutMs: Long): ProcessCommandResult =
        withContext(Dispatchers.IO) {
            if (argv.isEmpty() || argv.size > 66 || timeoutMs !in 1L..120_000L ||
                argv.any { it.isBlank() || it.length > 8192 || it.contains('\u0000') }
            ) {
                return@withContext ProcessCommandResult.LaunchFailure("Invalid process arguments.")
            }

            val process = try {
                ProcessBuilder(argv).redirectErrorStream(true).start()
            } catch (error: IOException) {
                return@withContext ProcessCommandResult.LaunchFailure(
                    SecretRedactor.redactText(error.message ?: "Unable to start process.")
                )
            } catch (error: SecurityException) {
                return@withContext ProcessCommandResult.LaunchFailure(
                    SecretRedactor.redactText(error.message ?: "System denied process execution.")
                )
            }

            val output = ByteArrayOutputStream()
            val truncated = AtomicBoolean(false)
            val reader = Thread({
                try {
                    process.inputStream.use { input ->
                        val buffer = ByteArray(4096)
                        while (true) {
                            val count = input.read(buffer)
                            if (count < 0) break
                            synchronized(output) {
                                val remaining = maxOutputBytes - output.size()
                                if (remaining > 0) output.write(buffer, 0, minOf(count, remaining))
                                if (count > remaining) truncated.set(true)
                            }
                        }
                    }
                } catch (_: IOException) {
                    truncated.set(true)
                }
            }, "mobile-agent-process-output")
            reader.isDaemon = true
            reader.start()
            runCatching { process.outputStream.close() }

            val finished = try {
                process.waitFor(timeoutMs, TimeUnit.MILLISECONDS)
            } catch (error: InterruptedException) {
                process.destroyForcibly()
                return@withContext ProcessCommandResult.TimedOut("")
            }

            if (!finished) {
                process.destroy()
                val exited = runCatching { process.waitFor(150, TimeUnit.MILLISECONDS) }.getOrDefault(false)
                if (!exited) process.destroyForcibly()
                reader.join(500L)
                val partial = synchronized(output) { output.toString(Charsets.UTF_8.name()) }
                return@withContext ProcessCommandResult.TimedOut(SecretRedactor.redactText(partial))
            }

            reader.join(1_000L)
            val safeOutput = synchronized(output) { output.toString(Charsets.UTF_8.name()) }
            ProcessCommandResult.Completed(process.exitValue(), SecretRedactor.redactText(safeOutput), truncated.get())
        }
}

/** Root requires an installed, already-authorized su manager; this code does not bypass its consent. */
class AndroidProcessPrivilegeTransport(
    override val channel: PrivilegeChannel,
    private val runner: ProcessCommandRunner = ProcessCommandRunner()
) : PrivilegeCommandTransport {
    override suspend fun probe(): PrivilegeProbeResult {
        val result = when (channel) {
            PrivilegeChannel.SHELL -> runner.run(listOf("/system/bin/sh", "-c", "id -u"), 1_000L)
            PrivilegeChannel.ROOT -> runner.run(listOf("su", "-c", "id -u"), 1_500L)
            PrivilegeChannel.SHIZUKU -> return PrivilegeProbeResult.Unavailable(
                "Shizuku requires a separately authorized Binder transport."
            )
        }
        return when (result) {
            is ProcessCommandResult.Completed -> {
                val usable = if (channel == PrivilegeChannel.ROOT) {
                    result.exitCode == 0 && result.output.lineSequence().firstOrNull()?.trim() == "0"
                } else result.exitCode == 0
                if (usable) PrivilegeProbeResult.Available
                else PrivilegeProbeResult.Unavailable("Channel did not confirm required privileges.")
            }
            is ProcessCommandResult.TimedOut -> PrivilegeProbeResult.Unavailable("Channel probe timed out.")
            is ProcessCommandResult.LaunchFailure -> PrivilegeProbeResult.Unavailable(result.reason)
        }
    }

    override suspend fun execute(command: PrivilegedCommand): PrivilegeTransportOutcome {
        if (command.executable !in PrivilegeCommandAllowlist.executables) {
            return PrivilegeTransportOutcome.Failed(
                ErrorCode.SECURITY_VIOLATION, "Executable is not allowlisted.", false
            )
        }
        if (command.arguments.size > 64 ||
            command.arguments.any { arg -> arg.length > 4096 || arg.any { it == '\u0000' || it == '\n' || it == '\r' } }
        ) {
            return PrivilegeTransportOutcome.Failed(
                ErrorCode.INVALID_ARGUMENT, "Command arguments failed validation.", false
            )
        }

        val argv = when (channel) {
            PrivilegeChannel.SHELL -> listOf(command.executable) + command.arguments
            PrivilegeChannel.ROOT -> listOf(
                "su", "-c",
                (listOf(command.executable) + command.arguments).joinToString(" ", transform = ::quotePosix)
            )
            PrivilegeChannel.SHIZUKU -> return PrivilegeTransportOutcome.Unavailable(
                "No Shizuku Binder transport is configured."
            )
        }

        return when (val result = runner.run(argv, command.timeoutMs)) {
            is ProcessCommandResult.Completed -> {
                if (result.exitCode == 0) {
                    val value = if (result.truncated) result.output + "\n[OUTPUT_TRUNCATED]" else result.output
                    PrivilegeTransportOutcome.Succeeded(value)
                } else {
                    val permissionDenied = result.output.lowercase().let { output ->
                        output.contains("permission denied") ||
                            output.contains("operation not permitted") ||
                            output.contains("not permitted") ||
                            output.contains("access denied")
                    }
                    if (permissionDenied && command.fallbackSafeOnPermissionDenied) {
                        PrivilegeTransportOutcome.PermissionDenied("Selected channel denied read access.")
                    } else {
                        PrivilegeTransportOutcome.Failed(
                            if (permissionDenied) ErrorCode.PERMISSION_DENIED else ErrorCode.INVALID_RESPONSE,
                            if (permissionDenied) "Channel denied this read-only operation."
                            else "Command exited with code ${result.exitCode}.",
                            sideEffectPossible = !command.fallbackSafeOnPermissionDenied
                        )
                    }
                }
            }
            is ProcessCommandResult.TimedOut -> PrivilegeTransportOutcome.Uncertain(
                ErrorCode.TRANSPORT_TIMEOUT,
                "Process timed out; its side-effect status is unknown."
            )
            is ProcessCommandResult.LaunchFailure -> PrivilegeTransportOutcome.Unavailable(result.reason)
        }
    }

    private fun quotePosix(value: String): String = "'" + value.replace("'", "'\\''") + "'"
}
