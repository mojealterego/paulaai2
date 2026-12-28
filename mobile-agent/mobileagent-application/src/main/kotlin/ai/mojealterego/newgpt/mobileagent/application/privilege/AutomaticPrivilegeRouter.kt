package ai.mojealterego.newgpt.mobileagent.application.privilege

import ai.mojealterego.newgpt.mobileagent.domain.model.AccessLevel
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityId
import ai.mojealterego.newgpt.mobileagent.domain.model.ErrorCode
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionRequest
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionResult
import ai.mojealterego.newgpt.mobileagent.domain.model.SideEffectClass
import ai.mojealterego.newgpt.mobileagent.domain.ports.L2L3AdapterPort
import ai.mojealterego.newgpt.mobileagent.domain.runtime.MobileAgentCapabilityIds
import ai.mojealterego.newgpt.mobileagent.domain.security.CanonicalHasher
import ai.mojealterego.newgpt.mobileagent.domain.security.SecretRedactor
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

enum class PrivilegeChannel { SHELL, SHIZUKU, ROOT }

sealed interface PrivilegeProbeResult {
    data object Available : PrivilegeProbeResult
    data class Unavailable(val reason: String) : PrivilegeProbeResult
}

sealed interface PrivilegeTransportOutcome {
    data class Succeeded(val output: String) : PrivilegeTransportOutcome
    data class Unavailable(val reason: String) : PrivilegeTransportOutcome
    data class PermissionDenied(val reason: String) : PrivilegeTransportOutcome
    data class Failed(val errorCode: ErrorCode, val reason: String, val sideEffectPossible: Boolean) :
        PrivilegeTransportOutcome
    data class Uncertain(val errorCode: ErrorCode, val reason: String) : PrivilegeTransportOutcome
}

data class PrivilegedCommand(
    val executable: String,
    val arguments: List<String>,
    val timeoutMs: Long,
    val fallbackSafeOnPermissionDenied: Boolean = false
)

fun interface PrivilegedCommandResolver {
    fun resolve(request: ExecutionRequest): Result<PrivilegedCommand>
}

interface PrivilegeCommandTransport {
    val channel: PrivilegeChannel
    suspend fun probe(): PrivilegeProbeResult
    suspend fun execute(command: PrivilegedCommand): PrivilegeTransportOutcome
}

object PrivilegeCommandAllowlist {
    val executables: Set<String> = setOf(
        "/system/bin/am", "/system/bin/cmd", "/system/bin/df", "/system/bin/dumpsys",
        "/system/bin/getprop", "/system/bin/id", "/system/bin/ls", "/system/bin/mount",
        "/system/bin/pm", "/system/bin/readlink", "/system/bin/settings", "/system/bin/stat",
        "/system/bin/svc"
    )
}

/**
 * Automatic channel order: Shell -> Shizuku -> Root.
 * Root is available only for MA-06/L3 after the second platform consent gate.
 * Fallback is forbidden after command failure, timeout, or uncertain result.
 */
class AutomaticPrivilegeL2L3Adapter(
    transports: List<PrivilegeCommandTransport>,
    private val commandResolver: PrivilegedCommandResolver,
    override val capabilities: Set<CapabilityId> = setOf(
        MobileAgentCapabilityIds.LOCAL_SHELL_COMMAND,
        MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC
    )
) : L2L3AdapterPort {
    override val adapterId = "android-automatic-privilege-router"
    override val maId = "MA-04-SHELL/MA-06"
    private val orderedTransports = transports.distinctBy { it.channel }.sortedBy {
        when (it.channel) {
            PrivilegeChannel.SHELL -> 0
            PrivilegeChannel.SHIZUKU -> 1
            PrivilegeChannel.ROOT -> 2
        }
    }
    override val executableInCurrentBuild: Boolean
        get() = orderedTransports.isNotEmpty()

    override suspend fun invoke(request: ExecutionRequest): ExecutionResult {
        val capability = request.capability
        if (capability.id !in capabilities) {
            return ExecutionResult.Unsupported(
                maId = capability.maId,
                reason = "Capability is not handled by this router.",
                adapterId = adapterId
            )
        }

        val grant = request.grant
        val requiresJit = capability.accessLevel.rank >= AccessLevel.L1_USER_VISIBLE.rank
        val requiresDualGate = capability.accessLevel == AccessLevel.L3_SYSTEM_CRITICAL
        if (requiresJit && (
                grant == null ||
                grant.operationId != request.operationId ||
                grant.deviceId != request.deviceId ||
                grant.capabilityId != capability.id ||
                grant.capabilityVersion != capability.version ||
                grant.canonicalArgumentsHash != request.canonicalArgumentsHash ||
                grant.usedCount !in 1..grant.maxUsageCount ||
                grant.revoked
            )
        ) {
            return ExecutionResult.Failed(
                ErrorCode.PERMISSION_DENIED,
                "No matching, consumed JIT grant is present.",
                adapterId,
                sideEffectPossible = false
            )
        }
        if (requiresDualGate && grant?.secondPlatformGateConfirmed != true) {
            return ExecutionResult.Failed(
                ErrorCode.PERMISSION_DENIED,
                "L3 requires the second platform consent gate.",
                adapterId,
                sideEffectPossible = false
            )
        }

        val rootAllowed = capability.id == MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC &&
            requiresDualGate && grant?.secondPlatformGateConfirmed == true

        val command = commandResolver.resolve(request).getOrElse { error ->
            return ExecutionResult.Failed(
                ErrorCode.INVALID_ARGUMENT,
                SecretRedactor.redactText(error.message ?: "Invalid command descriptor."),
                adapterId,
                sideEffectPossible = false
            )
        }
        if (!isSafeCommand(command, capability.timeoutMs, capability.id)) {
            return ExecutionResult.Failed(
                ErrorCode.SECURITY_VIOLATION,
                "Command violates allowlist, argument bounds, or timeout.",
                adapterId,
                sideEffectPossible = false
            )
        }

        val unavailable = mutableListOf<String>()
        for (transport in orderedTransports) {
            if (transport.channel == PrivilegeChannel.ROOT && !rootAllowed) continue

            val probe = try {
                transport.probe()
            } catch (error: Exception) {
                if (error is kotlinx.coroutines.CancellationException) throw error
                PrivilegeProbeResult.Unavailable(
                    SecretRedactor.redactText(error.message ?: "Channel probe failed.")
                )
            }
            if (probe is PrivilegeProbeResult.Unavailable) {
                unavailable += transport.channel.name + ": " + SecretRedactor.redactText(probe.reason)
                continue
            }

            val outcome = try {
                transport.execute(command)
            } catch (error: Exception) {
                if (error is kotlinx.coroutines.CancellationException) throw error
                if (capability.sideEffectClass != SideEffectClass.NONE) {
                    PrivilegeTransportOutcome.Uncertain(
                        ErrorCode.UNCERTAIN,
                        "Channel " + transport.channel.name + " stopped; operation result is unknown."
                    )
                } else {
                    PrivilegeTransportOutcome.Failed(
                        ErrorCode.TRANSPORT_DISCONNECTED,
                        SecretRedactor.redactText(error.message ?: "Execution channel stopped."),
                        sideEffectPossible = false
                    )
                }
            }

            when (outcome) {
                is PrivilegeTransportOutcome.Succeeded -> {
                    val safeOutput = SecretRedactor.redactText(outcome.output).take(32_768)
                    val payload = buildJsonObject {
                        put("channel", transport.channel.name)
                        put("output", safeOutput)
                    }.toString()
                    return ExecutionResult.Succeeded(
                        outputJsonRedacted = payload,
                        resultHash = CanonicalHasher.sha256Hex(payload),
                        adapterId = adapterId + ":" + transport.channel.name.lowercase()
                    )
                }
                is PrivilegeTransportOutcome.Unavailable ->
                    unavailable += transport.channel.name + ": " + SecretRedactor.redactText(outcome.reason)
                is PrivilegeTransportOutcome.PermissionDenied -> {
                    if (!command.fallbackSafeOnPermissionDenied) {
                        return ExecutionResult.Failed(
                            ErrorCode.PERMISSION_DENIED,
                            SecretRedactor.redactText(outcome.reason),
                            adapterId + ":" + transport.channel.name.lowercase(),
                            sideEffectPossible = false
                        )
                    }
                    unavailable += transport.channel.name + ": " + SecretRedactor.redactText(outcome.reason)
                }
                is PrivilegeTransportOutcome.Failed ->
                    return ExecutionResult.Failed(
                        outcome.errorCode,
                        SecretRedactor.redactText(outcome.reason),
                        adapterId + ":" + transport.channel.name.lowercase(),
                        outcome.sideEffectPossible
                    )
                is PrivilegeTransportOutcome.Uncertain ->
                    return ExecutionResult.Uncertain(
                        outcome.errorCode,
                        SecretRedactor.redactText(outcome.reason),
                        adapterId + ":" + transport.channel.name.lowercase()
                    )
            }
        }

        return ExecutionResult.Unsupported(
            maId = capability.maId,
            reason = if (unavailable.isEmpty()) {
                "No allowed execution channel exists for " + capability.id.value + "."
            } else {
                "No available execution channel: " + unavailable.joinToString("; ") + "."
            },
            adapterId = adapterId
        )
    }

    private fun isSafeCommand(command: PrivilegedCommand, maxTimeoutMs: Long, capabilityId: CapabilityId): Boolean {
        if (command.executable !in PrivilegeCommandAllowlist.executables) return false
        if (command.fallbackSafeOnPermissionDenied && capabilityId != MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC) return false
        if (command.arguments.size > 64) return false
        if (command.arguments.any { argument ->
                argument.length > 4096 || argument.any { it == '\u0000' || it == '\n' || it == '\r' }
            }
        ) return false
        return command.timeoutMs in 1L..minOf(maxTimeoutMs, 120_000L)
    }
}
