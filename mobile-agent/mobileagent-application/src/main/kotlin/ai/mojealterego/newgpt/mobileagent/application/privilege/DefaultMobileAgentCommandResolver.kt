package ai.mojealterego.newgpt.mobileagent.application.privilege

import ai.mojealterego.newgpt.mobileagent.domain.model.AccessLevel
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionRequest
import ai.mojealterego.newgpt.mobileagent.domain.runtime.MobileAgentCapabilityIds
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * Deterministic command catalogue. Callers provide only a commandId; executable paths
 * and argv are selected here and cannot be supplied by a chat prompt or remote MCP call.
 */
class DefaultMobileAgentCommandResolver : PrivilegedCommandResolver {
    private val json = Json {
        isLenient = false
        ignoreUnknownKeys = false
    }

    override fun resolve(request: ExecutionRequest): Result<PrivilegedCommand> = runCatching {
        val root = json.parseToJsonElement(request.canonicalArgumentsJson).jsonObject
        val commandId = root["commandId"]?.jsonPrimitive?.content
            ?: throw IllegalArgumentException("Required commandId is missing.")
        require(commandId.length in 1..80) { "commandId length is outside allowed bounds." }
        require(
            request.capability.id == MobileAgentCapabilityIds.LOCAL_SHELL_COMMAND ||
                request.capability.id == MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC
        ) { "Command catalogue is only available to local Shell or L3 Root capability." }
        if (commandId == "root.app-data.list") {
            require(
                request.capability.id == MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC &&
                    request.capability.accessLevel == AccessLevel.L3_SYSTEM_CRITICAL
            ) { "This command is restricted to the explicitly authorized L3 capability." }
        }

        val definition = when (commandId) {
            "device.identity" -> "/system/bin/id" to listOf("-u")
            "android.release" -> "/system/bin/getprop" to listOf("ro.build.version.release")
            "device.model" -> "/system/bin/getprop" to listOf("ro.product.model")
            "battery.status" -> "/system/bin/dumpsys" to listOf("battery")
            "storage.data" -> "/system/bin/df" to listOf("-k", "/data")
            "packages.third-party" -> "/system/bin/pm" to listOf("list", "packages", "-3")
            "system.mounts" -> "/system/bin/mount" to emptyList()
            "root.app-data.list" -> "/system/bin/ls" to listOf("-la", "/data/data")
            else -> throw IllegalArgumentException("Unknown Mobile Agent commandId.")
        }

        require(definition.first in PrivilegeCommandAllowlist.executables) {
            "Command executable is not part of the platform allowlist."
        }
        PrivilegedCommand(
            executable = definition.first,
            arguments = definition.second,
            timeoutMs = minOf(request.timeoutMs, request.capability.timeoutMs, 15_000L),
            fallbackSafeOnPermissionDenied = commandId == "root.app-data.list"
        )
    }
}
