package ai.mojealterego.newgpt.mobileagent.mcp
import ai.mojealterego.newgpt.mobileagent.domain.model.AccessLevel
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityId
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
import ai.mojealterego.newgpt.mobileagent.domain.model.Sha256Hex
import ai.mojealterego.newgpt.mobileagent.domain.model.SideEffectClass
import kotlinx.serialization.Serializable
object McpSpecConstants {
const val PROTOCOL_VERSION = "2026-07-28"
const val HEADER_PROTOCOL_VERSION = "MCP-Protocol-Version"
const val HEADER_METHOD = "Mcp-Method"
const val HEADER_NAME = "Mcp-Name"
const val TASKS_EXTENSION_ID = "io.modelcontextprotocol/tasks"
// Limity zgodne z sekcją 28.3 i 37.3 specyfikacji NewGPT.
const val MAX_ACTIVE_TASKS = 128
const val MAX_METADATA_RECORDS = 4096
const val TERMINAL_RETENTION_DAYS = 30L
}
@Serializable
<PARSED TEXT FOR PAGE: 116 / 164>
enum class McpTaskStatus {
working,
input_required,
completed,
failed,
cancelled;
val isTerminal: Boolean
get() = this == completed || this == failed || this == cancelled
}
@Serializable
data class McpRequestMeta(
val protocolVersion: String = McpSpecConstants.PROTOCOL_VERSION,
val extensions: Set<String> = setOf(McpSpecConstants.TASKS_EXTENSION_ID),
val callerPrincipal: String
)
@Serializable
data class McpServerManifest(
val serverId: String,
val owner: String,
val endpointUrl: String,
val protocolVersion: String,
val authScheme: String,
val serverCertPinSha256: String?,
val dataClassification: String,
val allowedHosts: Set<String>,
val timeoutMs: Long,
val maxConcurrency: Int,
val sourceSha: String,
val enabled: Boolean,
val tools: List<McpToolManifest>
)
@Serializable
data class McpToolManifest(
val toolId: String,
val version: String,
val description: String,
val inputSchemaJson: String,
val outputSchemaJson: String,
val requiredScopes: Set<String>,
val minimumAccessLevel: AccessLevel,
val consentRequired: Boolean,
val sideEffectClass: SideEffectClass,
val timeoutMs: Long,
val maxPayloadBytes: Int = 32 * 1024,
<PARSED TEXT FOR PAGE: 117 / 164>
val mappedCapabilityId: CapabilityId,
val mappedCapabilityVersion: String = "1.0.0"
)
@Serializable
data class McpToolCallEnvelope(
val callId: String,
val serverId: String,
val toolId: String,
val targetDeviceId: DeviceId,
val argumentsJson: String,
val idempotencyKey: String,
val meta: McpRequestMeta
)
@Serializable
data class McpTaskRecordMetadata(
val taskId: String,
val serverId: String,
val callId: String,
val operationId: String,
val deviceId: String,
val status: McpTaskStatus,
val pollIntervalMs: Long,
val ttlMs: Long?,
val nextAllowedPollEpochMs: Long,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val handledInputKeys: Set<String> = emptySet()
// Bez promptów, requestState i treści odpowiedzi w trwałym rejestrze (sekcja 37.3).
)
@Serializable
data class ElicitationFormRequest(
val requestId: String,
val taskId: String,
val serverId: String,
val untrustedPromptTitle: String,
val requestedSchemaJson: String,
val mode: String = "form"
)
@Serializable
sealed interface ElicitationUserAction {
@Serializable
data class Accept(val formValuesJson: String, val explicitlyConfirmedByUser: Boolean) :
ElicitationUserAction
<PARSED TEXT FOR PAGE: 118 / 164>
@Serializable
data object Decline : ElicitationUserAction
@Serializable
data object Cancel : ElicitationUserAction
}
@Serializable
data class MrtrPendingContinuation(
val callId: String,
val taskId: String,
val serverId: String,
val requestHash: Sha256Hex,
val expiresAtEpochMs: Long,
val state: String = "WAITING_FOR_INPUT"
)
