package ai.mojealterego.newgpt.mobileagent.mcp
<PARSED TEXT FOR PAGE: 121 / 164>
import ai.mojealterego.newgpt.mobileagent.application.runtime.MobileAgentRuntime
import ai.mojealterego.newgpt.mobileagent.application.runtime.PrepareOutcome
import ai.mojealterego.newgpt.mobileagent.domain.model.ErrorCode
import ai.mojealterego.newgpt.mobileagent.domain.model.IdempotencyKey
import ai.mojealterego.newgpt.mobileagent.domain.model.InitiatorOrigin
import ai.mojealterego.newgpt.mobileagent.domain.model.PrincipalId
import ai.mojealterego.newgpt.mobileagent.domain.ports.ClockPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.JsonSchemaValidatorPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.SchemaValidationOutcome
import ai.mojealterego.newgpt.mobileagent.domain.security.CanonicalHasher
import ai.mojealterego.newgpt.mobileagent.domain.security.SecretRedactor
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
sealed interface McpBridgeResponse {
data class PendingLocalConsent(val operationId: String, val message: String) :
McpBridgeResponse
data class Deduplicated(val operationId: String) : McpBridgeResponse
data class Rejected(val errorCode: ErrorCode, val reasonRedacted: String) :
McpBridgeResponse
data class NeedsUserInputMrtr(val continuation: MrtrPendingContinuation, val reason:
String) : McpBridgeResponse
data class ElicitationValidated(val handledKeys: Set<String>) : McpBridgeResponse
data class ElicitationAborted(val action: String) : McpBridgeResponse
}
/**
* Bezstanowy most MCP 2026-07-28 -> lokalny MobileAgentRuntime (sekcja 28.8).
* Żadne zdalne narzędzie nie wywołuje bezpośrednio API Androida ani nie omija lokalnego
brokera.
*/
class McpMobileAgentBridge(
private val runtime: MobileAgentRuntime,
private val schemaValidator: JsonSchemaValidatorPort,
private val clock: ClockPort,
servers: List<McpServerManifest>
) {
private val lock = Any()
private val serversById = HashMap<String, McpServerManifest>()
private val toolIndex = HashMap<Pair<String, String>, McpToolManifest>()
private val taskMetaStore = LinkedHashMap<String, McpTaskRecordMetadata>()
init {
for (server in servers) {
require(serversById.put(server.serverId, server) == null) {
"Zduplikowany serverId w rejestrze MCP: ${server.serverId}"
}
<PARSED TEXT FOR PAGE: 122 / 164>
require(server.protocolVersion == McpSpecConstants.PROTOCOL_VERSION) {
"Nieobsługiwana wersja protokołu MCP '${server.protocolVersion}' (wymagana $
{McpSpecConstants.PROTOCOL_VERSION})."
}
val seenTools = HashSet<String>()
for (tool in server.tools) {
require(seenTools.add(tool.toolId)) { "Zduplikowany toolId '${tool.toolId}' w
serwerze ${server.serverId}." }
toolIndex[server.serverId to tool.toolId] = tool
}
}
}
suspend fun handleToolCall(envelope: McpToolCallEnvelope): McpBridgeResponse {
if (envelope.meta.protocolVersion != McpSpecConstants.PROTOCOL_VERSION) {
return McpBridgeResponse.Rejected(
ErrorCode.UNSUPPORTED_CAPABILITY,
"Oczekiwano bezstanowego protokołu MCP $
{McpSpecConstants.PROTOCOL_VERSION}."
)
}
val server = serversById[envelope.serverId]
?: return McpBridgeResponse.Rejected(ErrorCode.POLICY_DENIED, "Nieznany
serwer MCP.")
if (!server.enabled) {
return McpBridgeResponse.Rejected(ErrorCode.POLICY_DENIED, "Serwer MCP
jest wyłączony.")
}
val guard = EgressSsrfGuard(server.allowedHosts)
when (val check = guard.validateUrl(server.endpointUrl)) {
is EgressCheckResult.Blocked -> {
return McpBridgeResponse.Rejected(ErrorCode.SECURITY_VIOLATION,
check.reason)
}
is EgressCheckResult.Allowed -> Unit
}
val tool = toolIndex[envelope.serverId to envelope.toolId]
?: return McpBridgeResponse.Rejected(ErrorCode.UNSUPPORTED_CAPABILITY,
"Nieznane narzędzie MCP.")
if (envelope.argumentsJson.encodeToByteArray().size > tool.maxPayloadBytes) {
return McpBridgeResponse.Rejected(ErrorCode.INVALID_ARGUMENT, "Payload
przekracza limit narzędzia.")
}
when (val schemaCheck = schemaValidator.validate(tool.inputSchemaJson,
envelope.argumentsJson)) {
SchemaValidationOutcome.Valid -> Unit
is SchemaValidationOutcome.Invalid -> {
return McpBridgeResponse.Rejected(
<PARSED TEXT FOR PAGE: 123 / 164>
ErrorCode.INVALID_ARGUMENT,
SecretRedactor.redactText(schemaCheck.errors.joinToString("; "))
)
}
}
val outcome = runtime.prepareOperation(
deviceId = envelope.targetDeviceId,
capabilityId = tool.mappedCapabilityId,
capabilityVersion = tool.mappedCapabilityVersion,
argumentsJson = envelope.argumentsJson,
origin = InitiatorOrigin.REMOTE_MCP,
principalId = PrincipalId("mcp:${server.serverId}:${envelope.meta.callerPrincipal}"),
idempotencyKey = IdempotencyKey("mcp:${server.serverId}:$
{envelope.idempotencyKey}"),
deadlineMs = tool.timeoutMs
)
return when (outcome) {
is PrepareOutcome.Deduplicated ->
McpBridgeResponse.Deduplicated(outcome.existingOperationId.value)
is PrepareOutcome.Rejected -> McpBridgeResponse.Rejected(outcome.errorCode,
SecretRedactor.redactText(outcome.reason))
is PrepareOutcome.WaitingForConsent ->
McpBridgeResponse.PendingLocalConsent(
outcome.intent.record.operationId.value,
"Wymagana lokalna zgoda użytkownika na urządzeniu."
)
is PrepareOutcome.ReadyWithoutConsent ->
McpBridgeResponse.PendingLocalConsent(
outcome.intent.record.operationId.value,
"Zdalne wywołanie wymaga jawnego potwierdzenia lokalnego operatora."
)
}
}
fun recordTaskPollMetadata(
taskId: String,
serverId: String,
callId: String,
operationId: String,
deviceId: String,
status: McpTaskStatus,
serverPollIntervalMs: Long,
ttlMs: Long?
): Result<McpTaskRecordMetadata> = runCatching {
synchronized(lock) {
val now = clock.nowEpochMs()
<PARSED TEXT FOR PAGE: 124 / 164>
pruneExpiredTerminalLocked(now)
val existing = taskMetaStore[taskId]
if (existing == null && !status.isTerminal) {
val activeCount = taskMetaStore.values.count { !it.status.isTerminal }
require(activeCount < McpSpecConstants.MAX_ACTIVE_TASKS) {
"Przekroczono limit aktywnych zadań MCP ($
{McpSpecConstants.MAX_ACTIVE_TASKS})."
}
}
require(taskMetaStore.size < McpSpecConstants.MAX_METADATA_RECORDS ||
existing != null) {
"Przekroczono limit rekordów metadanych MCP ($
{McpSpecConstants.MAX_METADATA_RECORDS})."
}
val safePollMs = serverPollIntervalMs.coerceAtLeast(250L)
val meta = McpTaskRecordMetadata(
taskId = taskId,
serverId = serverId,
callId = callId,
operationId = operationId,
deviceId = deviceId,
status = status,
pollIntervalMs = safePollMs,
ttlMs = ttlMs,
nextAllowedPollEpochMs = now + safePollMs,
createdAtEpochMs = existing?.createdAtEpochMs ?: now,
updatedAtEpochMs = now,
handledInputKeys = existing?.handledInputKeys.orEmpty()
)
taskMetaStore[taskId] = meta
meta
}
}
fun canPollTaskNow(taskId: String): Boolean = synchronized(lock) {
val meta = taskMetaStore[taskId] ?: return true
clock.nowEpochMs() >= meta.nextAllowedPollEpochMs
}
fun validateElicitationResponse(
request: ElicitationFormRequest,
userAction: ElicitationUserAction
): McpBridgeResponse {
if (request.mode != "form") {
return McpBridgeResponse.Rejected(ErrorCode.UNSUPPORTED_CAPABILITY,
"Obsługiwany wyłącznie tryb form-only elicitation.")
}
return when (userAction) {
<PARSED TEXT FOR PAGE: 125 / 164>
ElicitationUserAction.Decline ->
McpBridgeResponse.ElicitationAborted("DECLINED")
ElicitationUserAction.Cancel ->
McpBridgeResponse.ElicitationAborted("CANCELLED")
is ElicitationUserAction.Accept -> {
if (!userAction.explicitlyConfirmedByUser) {
return McpBridgeResponse.Rejected(
ErrorCode.SECURITY_VIOLATION,
"Odpowiedź elicitation nie może być syntetyzowana bez świadomego
potwierdzenia użytkownika."
)
}
when (schemaValidator.validate(request.requestedSchemaJson,
userAction.formValuesJson)) {
is SchemaValidationOutcome.Invalid -> McpBridgeResponse.Rejected(
ErrorCode.INVALID_ARGUMENT,
"Odpowiedź formularza niezgodna z JSON Schema."
)
SchemaValidationOutcome.Valid -> {
val keys = extractTopLevelKeys(userAction.formValuesJson)
synchronized(lock) {
val existing = taskMetaStore[request.taskId]
if (existing != null) {
taskMetaStore[request.taskId] = existing.copy(
handledInputKeys = existing.handledInputKeys + keys,
updatedAtEpochMs = clock.nowEpochMs()
)
}
}
McpBridgeResponse.ElicitationValidated(keys)
}
}
}
}
}
fun handleMrtrInputRequired(
callId: String,
taskId: String,
serverId: String,
rawRequestPayload: String,
ttlMs: Long = 300_000L
): McpBridgeResponse.NeedsUserInputMrtr {
val reqHash = CanonicalHasher.sha256Hex(rawRequestPayload)
val continuation = MrtrPendingContinuation(
callId = callId,
taskId = taskId,
serverId = serverId,
<PARSED TEXT FOR PAGE: 126 / 164>
requestHash = reqHash,
expiresAtEpochMs = clock.nowEpochMs() + ttlMs
)
return McpBridgeResponse.NeedsUserInputMrtr(
continuation = continuation,
reason = "NEEDS_USER_INPUT: pełna ścieżka MRTR retry/resume jest
wstrzymana (sekcja 37.4 specyfikacji)."
)
}
private fun pruneExpiredTerminalLocked(nowEpochMs: Long) {
val cutoff = nowEpochMs - McpSpecConstants.TERMINAL_RETENTION_DAYS *
86_400_000L
val iter = taskMetaStore.entries.iterator()
while (iter.hasNext()) {
val item = iter.next().value
if (item.status.isTerminal && item.updatedAtEpochMs < cutoff) {
iter.remove()
}
}
}
private fun extractTopLevelKeys(jsonText: String): Set<String> = runCatching {
val el = Json.parseToJsonElement(jsonText)
if (el is JsonObject) el.keys else emptySet()
}.getOrDefault(emptySet())
}
