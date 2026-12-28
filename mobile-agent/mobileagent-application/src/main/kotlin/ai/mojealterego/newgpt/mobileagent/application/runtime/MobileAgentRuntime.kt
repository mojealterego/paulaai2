package ai.mojealterego.newgpt.mobileagent.application.runtime
import ai.mojealterego.newgpt.mobileagent.application.metrics.MobileAgentMetrics
import ai.mojealterego.newgpt.mobileagent.application.metrics.MobileAgentMetricsSnapshot
import ai.mojealterego.newgpt.mobileagent.application.planning.ExecutionPlan
import ai.mojealterego.newgpt.mobileagent.application.planning.MobileAgentPlanner
import ai.mojealterego.newgpt.mobileagent.application.scheduling.MobileAgentScheduler
import ai.mojealterego.newgpt.mobileagent.application.scheduling.ScheduledPermit
import ai.mojealterego.newgpt.mobileagent.domain.model.AuditEvent
import ai.mojealterego.newgpt.mobileagent.domain.model.AuditEventId
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityDescriptor
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityId
import ai.mojealterego.newgpt.mobileagent.domain.model.CheckpointId
import ai.mojealterego.newgpt.mobileagent.domain.model.CheckpointRecord
import ai.mojealterego.newgpt.mobileagent.domain.model.ConsentGrant
import ai.mojealterego.newgpt.mobileagent.domain.model.ConsentMode
import ai.mojealterego.newgpt.mobileagent.domain.model.ConsentPrompt
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceRecord
import ai.mojealterego.newgpt.mobileagent.domain.model.ErrorCode
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionRequest
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionResult
import ai.mojealterego.newgpt.mobileagent.domain.model.FencingToken
import ai.mojealterego.newgpt.mobileagent.domain.model.GrantId
import ai.mojealterego.newgpt.mobileagent.domain.model.IdempotencyKey
import ai.mojealterego.newgpt.mobileagent.domain.model.InitiatorOrigin
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationId
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationReceipt
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationRecord
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationState
import ai.mojealterego.newgpt.mobileagent.domain.model.PolicyDecision
import ai.mojealterego.newgpt.mobileagent.domain.model.PrincipalId
import ai.mojealterego.newgpt.mobileagent.domain.model.ReceiptId
<PARSED TEXT FOR PAGE: 57 / 164>
import ai.mojealterego.newgpt.mobileagent.domain.model.SideEffectClass
import ai.mojealterego.newgpt.mobileagent.domain.model.TaskDefinition
import ai.mojealterego.newgpt.mobileagent.domain.model.TaskId
import ai.mojealterego.newgpt.mobileagent.domain.model.TenantId
import ai.mojealterego.newgpt.mobileagent.domain.model.UiScreenState
import ai.mojealterego.newgpt.mobileagent.domain.policy.GrantConsumptionResult
import ai.mojealterego.newgpt.mobileagent.domain.policy.MobileAgentPermissionBroker
import ai.mojealterego.newgpt.mobileagent.domain.policy.MobileAgentPolicy
import ai.mojealterego.newgpt.mobileagent.domain.policy.PolicyEvaluationInput
import ai.mojealterego.newgpt.mobileagent.domain.ports.AuditSinkPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.CapabilityRegistryPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.ClockPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.DevicePort
import ai.mojealterego.newgpt.mobileagent.domain.ports.IdempotencyLedgerPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.MobileAgentCheckpointStore
import ai.mojealterego.newgpt.mobileagent.domain.ports.MobileAgentOperationStore
import ai.mojealterego.newgpt.mobileagent.domain.ports.PermissionSnapshotPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.ReceiptSinkPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.SecureRandomPort
import ai.mojealterego.newgpt.mobileagent.domain.security.CanonicalHasher
import ai.mojealterego.newgpt.mobileagent.domain.security.SecretRedactor
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.job
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeout
data class PendingOperationIntent(
val record: OperationRecord,
val capability: CapabilityDescriptor,
val canonicalArgumentsJson: String,
val consentPrompt: ConsentPrompt?
)
data class RuntimeSnapshot(
val uiState: UiScreenState = UiScreenState.Idle,
val isGlobalStopped: Boolean = false,
val devices: List<DeviceRecord> = emptyList(),
val capabilities: List<CapabilityDescriptor> = emptyList(),
val recentOperations: List<OperationRecord> = emptyList(),
val recentReceipts: List<OperationReceipt> = emptyList(),
val recentAuditEvents: List<AuditEvent> = emptyList(),
val metrics: MobileAgentMetricsSnapshot? = null
<PARSED TEXT FOR PAGE: 58 / 164>
)
data class RecoveryReport(
val invalidatedVolatileGrantsCleared: Boolean,
val uncertainOperationIds: List<OperationId>,
val resumableOperationIds: List<OperationId>
)
sealed interface PrepareOutcome {
data class ReadyWithoutConsent(val intent: PendingOperationIntent) : PrepareOutcome
data class WaitingForConsent(val intent: PendingOperationIntent, val prompt:
ConsentPrompt) : PrepareOutcome
data class Deduplicated(val existingOperationId: OperationId) : PrepareOutcome
data class Rejected(val operationId: OperationId?, val errorCode: ErrorCode, val reason:
String) : PrepareOutcome
}
class MobileAgentRuntime(
private val deviceAdapters: Map<DeviceId, DevicePort>,
private val permissionSnapshotPort: PermissionSnapshotPort,
private val registry: CapabilityRegistryPort,
private val policy: MobileAgentPolicy,
private val permissionBroker: MobileAgentPermissionBroker,
private val planner: MobileAgentPlanner,
private val scheduler: MobileAgentScheduler,
private val operationStore: MobileAgentOperationStore,
private val checkpointStore: MobileAgentCheckpointStore,
private val idempotencyLedger: IdempotencyLedgerPort,
private val auditSink: AuditSinkPort,
private val receiptSink: ReceiptSinkPort,
private val metrics: MobileAgentMetrics,
private val clock: ClockPort,
private val random: SecureRandomPort,
private val workerId: String = "local-runtime-worker"
) {
private val registryMutex = Mutex()
private val registeredDevices = HashMap<DeviceId, DeviceRecord>()
private val pendingIntents = HashMap<OperationId, PendingOperationIntent>()
private val _state = MutableStateFlow(RuntimeSnapshot(capabilities = registry.listAll()))
val state: StateFlow<RuntimeSnapshot> = _state.asStateFlow()
suspend fun registerOrRefreshDevice(deviceId: DeviceId): Result<DeviceRecord> {
val adapter = deviceAdapters[deviceId]
?: return Result.failure(IllegalArgumentException("Brak adaptera dla urządzenia $
{deviceId.value}."))
updateUi(UiScreenState.Loading("Inwentaryzacja urządzenia ${deviceId.value}...",
"MA00_INSPECT"))
return runCatching {
<PARSED TEXT FOR PAGE: 59 / 164>
val record = adapter.inspectDevice(deviceId)
registryMutex.withLock { registeredDevices[deviceId] = record }
auditSink.append(
newAudit(
tenantId = record.tenantId,
actor = PrincipalId("system:mobile-agent"),
origin = InitiatorOrigin.LOCAL_USER,
action = "DEVICE_INVENTORY_REFRESH",
deviceId = deviceId,
capabilityId = null,
operationId = null,
policyDecision = "ALLOW",
policyReason = "Odczyt L0",
grantId = null,
status = "SUCCEEDED",
details = mapOf("apiLevel" to (record.apiLevel?.toString() ?: "UNKNOWN"))
)
)
publishSnapshot(UiScreenState.Success("Urządzenie ${record.model} gotowe (L0/
L1).", "MA00_OK"))
record
}.onFailure { err ->
if (err is CancellationException) throw err
publishSnapshot(
UiScreenState.Error(
message = SecretRedactor.redactText(err.message ?: "Błąd odczytu
urządzenia."),
errorCode = ErrorCode.INVALID_RESPONSE,
recoverable = true
)
)
}
}
fun planTask(task: TaskDefinition): Result<ExecutionPlan> = planner.buildPlan(task)
suspend fun prepareOperation(
tenantId: TenantId = TenantId.DEFAULT_LOCAL,
deviceId: DeviceId,
capabilityId: CapabilityId,
capabilityVersion: String = "1.0.0",
argumentsJson: String = "{}",
origin: InitiatorOrigin,
principalId: PrincipalId,
idempotencyKey: IdempotencyKey,
taskId: TaskId? = null,
deadlineMs: Long = 60_000L,
isOffline: Boolean = false
<PARSED TEXT FOR PAGE: 60 / 164>
): PrepareOutcome {
val now = clock.nowEpochMs()
if (permissionBroker.isGlobalStopped()) {
publishSnapshot(UiScreenState.Stopped("Aktywny Global STOP.", now))
return PrepareOutcome.Rejected(null, ErrorCode.POLICY_DENIED, "Global STOP
aktywny.")
}
val existingOp = idempotencyLedger.findExistingOperation(tenantId, deviceId,
idempotencyKey)
if (existingOp != null) {
return PrepareOutcome.Deduplicated(existingOp)
}
val (canonicalArgs, argsHash) =
CanonicalHasher.parseAndCanonicalize(argumentsJson).getOrElse { err ->
return PrepareOutcome.Rejected(null, ErrorCode.INVALID_ARGUMENT,
err.message ?: "Nieprawidłowy JSON.")
}
val device = registryMutex.withLock { registeredDevices[deviceId] }
?: deviceAdapters[deviceId]?.let { runCatching
{ it.inspectDevice(deviceId) }.getOrNull() }
?.also { refreshed -> registryMutex.withLock { registeredDevices[deviceId] =
refreshed } }
val capability = registry.find(capabilityId, capabilityVersion)
val snapshot = if (device != null) permissionSnapshotPort.capture(deviceId) else null
val operationId = OperationId("op-${random.nextUuidString()}")
val created = OperationRecord(
operationId = operationId,
tenantId = tenantId,
deviceId = deviceId,
taskId = taskId,
capabilityId = capabilityId,
capabilityVersion = capabilityVersion,
canonicalArgumentsHash = argsHash,
origin = origin,
initiatingPrincipal = principalId,
createdAtEpochMs = now,
updatedAtEpochMs = now,
deadlineEpochMs = now + deadlineMs,
state = OperationState.CREATED,
idempotencyKey = idempotencyKey,
sideEffectClass = capability?.sideEffectClass ?: SideEffectClass.NONE
)
<PARSED TEXT FOR PAGE: 61 / 164>
val reserved = idempotencyLedger.reserve(tenantId, deviceId, idempotencyKey,
operationId, now)
if (!reserved) {
val winner = idempotencyLedger.findExistingOperation(tenantId, deviceId,
idempotencyKey)
return if (winner != null) {
PrepareOutcome.Deduplicated(winner)
} else {
PrepareOutcome.Rejected(null, ErrorCode.RESOURCE_EXHAUSTED, "Konflikt
rezerwacji klucza idempotencji.")
}
}
val createAudit = newAudit(
tenantId = tenantId,
actor = principalId,
origin = origin,
action = "OPERATION_CREATED",
deviceId = deviceId,
capabilityId = capabilityId,
operationId = operationId,
policyDecision = "PENDING",
policyReason = "Oczekuje na walidację",
grantId = null,
status = "CREATED"
)
operationStore.insert(created, createAudit)
metrics.recordStateTransition(null, OperationState.CREATED)
val decision = policy.evaluate(
PolicyEvaluationInput(
origin = origin,
device = device,
capability = capability,
requestedVersion = capabilityVersion,
argumentsJson = canonicalArgs,
permissionSnapshot = snapshot,
nowEpochMs = now,
isGlobalStopped = permissionBroker.isGlobalStopped(),
isOffline = isOffline
)
)
return when (decision) {
is PolicyDecision.Deny -> {
val validatingAudit = createAudit.copy(
eventId = AuditEventId("aud-${random.nextUuidString()}"),
action = "VALIDATING",
<PARSED TEXT FOR PAGE: 62 / 164>
status = "VALIDATING"
)
val rejectAudit = newAudit(
tenantId = tenantId,
actor = principalId,
origin = origin,
action = "POLICY_EVALUATED",
deviceId = deviceId,
capabilityId = capabilityId,
operationId = operationId,
policyDecision = "DENY",
policyReason = decision.reason,
grantId = null,
status = "REJECTED",
errorCode = decision.errorCode
)
operationStore.transitionAtomically(
operationId = operationId,
expectedRevision = 0L,
targetState = OperationState.VALIDATING,
updatedAtEpochMs = now,
event = validatingAudit
)
operationStore.transitionAtomically(
operationId = operationId,
expectedRevision = 1L,
targetState = OperationState.REJECTED,
errorCode = decision.errorCode,
errorMessageRedacted = SecretRedactor.redactText(decision.reason),
finishedAtEpochMs = now,
updatedAtEpochMs = now,
event = rejectAudit
)
metrics.recordStateTransition(OperationState.CREATED,
OperationState.REJECTED)
publishSnapshot(
if (decision.errorCode == ErrorCode.UNSUPPORTED_CAPABILITY) {
UiScreenState.Unsupported(capabilityId, decision.reason)
} else {
UiScreenState.Error(decision.reason, decision.errorCode, recoverable =
false)
}
)
PrepareOutcome.Rejected(operationId, decision.errorCode, decision.reason)
}
is PolicyDecision.Allow -> {
val cap = requireNotNull(capability)
operationStore.transitionAtomically(
<PARSED TEXT FOR PAGE: 63 / 164>
operationId = operationId,
expectedRevision = 0L,
targetState = OperationState.VALIDATING,
updatedAtEpochMs = now,
event = createAudit.copy(
eventId = AuditEventId("aud-${random.nextUuidString()}"),
action = "VALIDATING",
status = "VALIDATING"
)
)
operationStore.transitionAtomically(
operationId = operationId,
expectedRevision = 1L,
targetState = OperationState.APPROVED,
updatedAtEpochMs = now,
event = createAudit.copy(
eventId = AuditEventId("aud-${random.nextUuidString()}"),
action = "POLICY_ALLOW",
policyDecision = "ALLOW",
policyReason = decision.reason,
status = "APPROVED"
)
)
metrics.recordStateTransition(OperationState.CREATED,
OperationState.APPROVED)
val latest = operationStore.findById(operationId)
?: created.copy(state = OperationState.APPROVED, revision = 2L)
val intent = PendingOperationIntent(latest, cap, canonicalArgs, null)
registryMutex.withLock { pendingIntents[operationId] = intent }
PrepareOutcome.ReadyWithoutConsent(intent)
}
is PolicyDecision.RequireConsent -> {
val cap = requireNotNull(capability)
val dev = requireNotNull(device)
operationStore.transitionAtomically(
operationId = operationId,
expectedRevision = 0L,
targetState = OperationState.VALIDATING,
updatedAtEpochMs = now,
event = createAudit.copy(
eventId = AuditEventId("aud-${random.nextUuidString()}"),
action = "VALIDATING",
status = "VALIDATING"
)
)
operationStore.transitionAtomically(
operationId = operationId,
expectedRevision = 1L,
<PARSED TEXT FOR PAGE: 64 / 164>
targetState = OperationState.WAITING_FOR_CONSENT,
updatedAtEpochMs = now,
event = createAudit.copy(
eventId = AuditEventId("aud-${random.nextUuidString()}"),
action = "CONSENT_REQUIRED",
policyDecision = "REQUIRE_CONSENT",
policyReason = decision.reason,
status = "WAITING_FOR_CONSENT"
)
)
metrics.recordStateTransition(OperationState.CREATED,
OperationState.WAITING_FOR_CONSENT)
val prompt = ConsentPrompt(
operationId = operationId,
deviceId = deviceId,
deviceModelLabel = "${dev.manufacturer} ${dev.model}",
capabilityId = cap.id,
capabilityTitle = cap.title,
capabilityVersion = cap.version,
accessLevel = cap.accessLevel,
riskClass = cap.riskClass,
destructive = cap.destructive,
canonicalArgumentsHash = argsHash,
summaryForUser = "${cap.title} (${cap.maId}) na ${dev.model}",
dataReadOrChanged = cap.description,
requiresSecondPlatformGate = decision.requiresSecondPlatformGate,
expiresInMs = 60_000L,
rollbackSupported = !cap.destructive && cap.sideEffectClass !=
SideEffectClass.IRREVERSIBLE_SYSTEM,
defaultPreselected = false
)
val latest = operationStore.findById(operationId)
?: created.copy(state = OperationState.WAITING_FOR_CONSENT, revision =
2L)
val intent = PendingOperationIntent(latest, cap, canonicalArgs, prompt)
registryMutex.withLock { pendingIntents[operationId] = intent }
publishSnapshot(UiScreenState.WaitingForConsent(prompt))
PrepareOutcome.WaitingForConsent(intent, prompt)
}
}
}
suspend fun approveAndExecute(
operationId: OperationId,
principalId: PrincipalId,
secondPlatformGateConfirmed: Boolean = false,
overrideTtlMs: Long = 60_000L
): ExecutionResult {
<PARSED TEXT FOR PAGE: 65 / 164>
val consentStartMono = clock.monotonicMs()
val intent = registryMutex.withLock { pendingIntents[operationId] }
?: return ExecutionResult.Failed(ErrorCode.INVALID_ARGUMENT, "Brak
oczekującej operacji.", "runtime", false)
val grantResult = permissionBroker.issueGrant(
operationId = intent.record.operationId,
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
capabilityVersion = intent.capability.version,
canonicalArgumentsHash = intent.record.canonicalArgumentsHash,
principalId = principalId,
ttlMs = overrideTtlMs,
singleUse = true,
secondPlatformGateConfirmed = secondPlatformGateConfirmed
)
metrics.recordConsentDecisionLatency(clock.monotonicMs() - consentStartMono)
val grant = grantResult.getOrElse { err ->
return ExecutionResult.Failed(ErrorCode.POLICY_DENIED, err.message ?: "STOP
aktywny.", "broker", false)
}
val moved = operationStore.transitionAtomically(
operationId = operationId,
expectedRevision = intent.record.revision,
targetState = OperationState.APPROVED,
consentGrantId = grant.grantId,
updatedAtEpochMs = clock.nowEpochMs(),
event = newAudit(
tenantId = intent.record.tenantId,
actor = principalId,
origin = intent.record.origin,
action = "CONSENT_GRANTED",
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
operationId = operationId,
policyDecision = "ALLOW",
policyReason = "Wydano jednorazowy grant JIT",
grantId = grant.grantId,
status = "APPROVED"
)
)
if (!moved) {
permissionBroker.revoke(grant.grantId, "STATE_REVISION_CONFLICT")
return ExecutionResult.Failed(ErrorCode.RESOURCE_EXHAUSTED, "Konflikt stanu
operacji podczas zapisu zgody.", "store", false)
}
metrics.recordStateTransition(OperationState.WAITING_FOR_CONSENT,
OperationState.APPROVED)
return dispatch(operationId, grant.grantId)
<PARSED TEXT FOR PAGE: 66 / 164>
}
suspend fun declineConsent(operationId: OperationId, principalId: PrincipalId) {
val intent = registryMutex.withLock { pendingIntents.remove(operationId) } ?: return
val latest = operationStore.findById(operationId) ?: return
val now = clock.nowEpochMs()
operationStore.transitionAtomically(
operationId = operationId,
expectedRevision = latest.revision,
targetState = OperationState.CANCELLED,
errorCode = ErrorCode.CANCELLED,
errorMessageRedacted = "Użytkownik odmówił zgody.",
finishedAtEpochMs = now,
updatedAtEpochMs = now,
event = newAudit(
tenantId = intent.record.tenantId,
actor = principalId,
origin = InitiatorOrigin.LOCAL_USER,
action = "CONSENT_DECLINED",
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
operationId = operationId,
policyDecision = "DENY",
policyReason = "Odmowa użytkownika",
grantId = null,
status = "CANCELLED"
)
)
metrics.recordStateTransition(latest.state, OperationState.CANCELLED)
publishSnapshot(UiScreenState.Empty("Anulowano żądanie zgody.",
"CONSENT_DECLINED"))
}
suspend fun executeApprovedWithoutConsent(operationId: OperationId): ExecutionResult
=
dispatch(operationId, grantId = null)
suspend fun dispatchWithExplicitGrant(operationId: OperationId, grantId: GrantId):
ExecutionResult =
dispatch(operationId, grantId = grantId)
private suspend fun dispatch(operationId: OperationId, grantId: GrantId?):
ExecutionResult {
val intent = registryMutex.withLock { pendingIntents[operationId] }
?: return ExecutionResult.Failed(ErrorCode.INVALID_ARGUMENT, "Operacja nie
jest gotowa do wykonania.", "runtime", false)
val adapter = deviceAdapters[intent.record.deviceId]
<PARSED TEXT FOR PAGE: 67 / 164>
?: return ExecutionResult.Failed(ErrorCode.DEVICE_OFFLINE, "Brak adaptera
urządzenia.", "runtime", false)
val now = clock.nowEpochMs()
val permit = ScheduledPermit(operationId, intent.record.deviceId, intent.record.priority,
intent.record.deadlineEpochMs)
if (!scheduler.tryAcquireSlot(permit, now)) {
return ExecutionResult.Failed(ErrorCode.RESOURCE_EXHAUSTED, "Operacja już
trwa, wygasła lub przekroczono limit współbieżności.", "scheduler", false)
}
val startMono = clock.monotonicMs()
var currentState = OperationState.APPROVED
var acquiredFence: FencingToken? = null
try {
// Rewalidacja uprawnień, polityki i grantu tuż przed wykonaniem (krok 12 sekcji 7.1).
val freshSnapshot = permissionSnapshotPort.capture(intent.record.deviceId)
val freshDevice = adapter.inspectDevice(intent.record.deviceId)
registryMutex.withLock { registeredDevices[intent.record.deviceId] = freshDevice }
val recheck = policy.evaluate(
PolicyEvaluationInput(
origin = intent.record.origin,
device = freshDevice,
capability = intent.capability,
requestedVersion = intent.capability.version,
argumentsJson = intent.canonicalArgumentsJson,
permissionSnapshot = freshSnapshot,
nowEpochMs = clock.nowEpochMs(),
isGlobalStopped = permissionBroker.isGlobalStopped(),
isOffline = false
)
)
if (recheck is PolicyDecision.Deny) {
if (grantId != null) permissionBroker.revoke(grantId, "PRE_DISPATCH_DENY")
return finalizeFailure(intent, recheck.errorCode, recheck.reason, "policy",
sideEffectPossible = false)
}
var consumedGrant: ConsentGrant? = null
if (intent.capability.consentMode == ConsentMode.PER_OPERATION_JIT ||
intent.capability.consentMode == ConsentMode.DUAL_GATE_L3
) {
if (grantId == null) {
return finalizeFailure(intent, ErrorCode.PERMISSION_DENIED, "Brak grantu
JIT.", "broker", false)
}
when (val consumption = permissionBroker.consumeForDispatch(
<PARSED TEXT FOR PAGE: 68 / 164>
grantId = grantId,
operationId = intent.record.operationId,
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
capabilityVersion = intent.capability.version,
canonicalArgumentsHash = intent.record.canonicalArgumentsHash,
requiresSecondPlatformGate = intent.capability.consentMode ==
ConsentMode.DUAL_GATE_L3
)) {
is GrantConsumptionResult.Denied -> {
return finalizeFailure(intent, consumption.errorCode, consumption.reason,
"broker", false)
}
is GrantConsumptionResult.Granted -> consumedGrant = consumption.grant
}
}
val lease = operationStore.acquireLease(operationId, workerId, clock.nowEpochMs(),
intent.capability.timeoutMs + 5_000L)
if (!lease.acquired) {
return ExecutionResult.Failed(ErrorCode.RESOURCE_EXHAUSTED, "Nie udało
się przejąć lease operacji.", "store", false)
}
acquiredFence = lease.fencingToken
operationStore.transitionAtomically(
operationId = operationId,
expectedRevision = lease.currentRevision,
targetState = OperationState.RUNNING,
consentGrantId = consumedGrant?.grantId,
startedAtEpochMs = clock.nowEpochMs(),
updatedAtEpochMs = clock.nowEpochMs(),
event = newAudit(
tenantId = intent.record.tenantId,
actor = intent.record.initiatingPrincipal,
origin = intent.record.origin,
action = "DISPATCH_STARTED",
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
operationId = operationId,
policyDecision = "ALLOW",
policyReason = "Rewalidacja zakończona powodzeniem",
grantId = consumedGrant?.grantId,
status = "RUNNING"
)
)
currentState = OperationState.RUNNING
<PARSED TEXT FOR PAGE: 69 / 164>
metrics.recordStateTransition(OperationState.APPROVED,
OperationState.RUNNING)
saveCheckpoint(intent, OperationState.RUNNING, lease.currentRevision + 1L)
updateUi(UiScreenState.Loading("Wykonywanie: ${intent.capability.title}...",
intent.capability.maId))
val execResult = coroutineScope {
scheduler.registerJob(operationId, coroutineContext.job)
withTimeout(intent.capability.timeoutMs) {
adapter.execute(
ExecutionRequest(
operationId = operationId,
tenantId = intent.record.tenantId,
deviceId = intent.record.deviceId,
capability = intent.capability,
canonicalArgumentsJson = intent.canonicalArgumentsJson,
canonicalArgumentsHash = intent.record.canonicalArgumentsHash,
idempotencyKey = intent.record.idempotencyKey,
grant = consumedGrant,
timeoutMs = intent.capability.timeoutMs,
permissionSnapshot = freshSnapshot
)
)
}
}
val endNow = clock.nowEpochMs()
return when (execResult) {
is ExecutionResult.Succeeded -> {
val receipt = OperationReceipt(
receiptId = ReceiptId("rcpt-${random.nextUuidString()}"),
tenantId = intent.record.tenantId,
operationId = operationId,
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
capabilityVersion = intent.capability.version,
requestHash = intent.record.canonicalArgumentsHash,
resultHash = execResult.resultHash,
timestampEpochMs = endNow,
sourceAdapterId = execResult.adapterId,
finalState = OperationState.SUCCEEDED
)
val committed = operationStore.releaseOrCompleteWithFence(
operationId = operationId,
fencingToken = lease.fencingToken,
targetState = OperationState.SUCCEEDED,
errorCode = null,
errorMessageRedacted = null,
<PARSED TEXT FOR PAGE: 70 / 164>
resultRef = receipt.receiptId.value,
finishedAtEpochMs = endNow,
event = newAudit(
tenantId = intent.record.tenantId,
actor = intent.record.initiatingPrincipal,
origin = intent.record.origin,
action = "EXECUTION_SUCCEEDED",
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
operationId = operationId,
policyDecision = "ALLOW",
policyReason = "Wykonanie potwierdzone paragonem",
grantId = consumedGrant?.grantId,
status = "SUCCEEDED",
details = mapOf("receiptId" to receipt.receiptId.value)
)
)
if (!committed) {
registryMutex.withLock { pendingIntents.remove(operationId) }
val msg = "Utracono fencing token podczas zatwierdzania wyniku."
publishSnapshot(UiScreenState.Uncertain(operationId, msg))
return ExecutionResult.Uncertain(ErrorCode.UNCERTAIN, msg,
execResult.adapterId)
}
receiptSink.store(receipt)
metrics.recordStateTransition(OperationState.RUNNING,
OperationState.SUCCEEDED)
registryMutex.withLock { pendingIntents.remove(operationId) }
publishSnapshot(UiScreenState.Success("Zakończono: $
{intent.capability.title}.", "OK"))
execResult
}
is ExecutionResult.Uncertain -> {
markUncertain(intent, lease.fencingToken, execResult.errorCode,
execResult.reasonRedacted, execResult.adapterId)
execResult
}
is ExecutionResult.NeedsUserAction -> {
markUncertainOrFailed(intent, lease.fencingToken, execResult.errorCode,
execResult.userInstruction, execResult.adapterId, sideEffectPossible = false)
publishSnapshot(UiScreenState.NeedsUserReview(operationId,
execResult.userInstruction))
execResult
}
is ExecutionResult.Unsupported -> {
markUncertainOrFailed(intent, lease.fencingToken,
ErrorCode.UNSUPPORTED_CAPABILITY, execResult.reason, execResult.adapterId,
sideEffectPossible = false)
<PARSED TEXT FOR PAGE: 71 / 164>
publishSnapshot(UiScreenState.Unsupported(intent.capability.id,
execResult.reason))
execResult
}
is ExecutionResult.Failed -> {
if (execResult.sideEffectPossible) {
markUncertain(intent, lease.fencingToken, execResult.errorCode,
execResult.messageRedacted, execResult.adapterId)
} else {
markUncertainOrFailed(intent, lease.fencingToken, execResult.errorCode,
execResult.messageRedacted, execResult.adapterId, sideEffectPossible = false)
}
execResult
}
}
} catch (_: TimeoutCancellationException) {
val sideEffect = intent.capability.sideEffectClass != SideEffectClass.NONE
val token = acquiredFence ?: operationStore.findById(operationId)?.fencingToken ?:
FencingToken(0L)
return if (sideEffect && currentState == OperationState.RUNNING) {
markUncertain(intent, token, ErrorCode.TRANSPORT_TIMEOUT, "Timeout
podczas operacji z możliwym side-effect.", adapter.adapterId)
ExecutionResult.Uncertain(ErrorCode.TRANSPORT_TIMEOUT, "Wynik niepewny
po przekroczeniu czasu.", adapter.adapterId)
} else {
markUncertainOrFailed(intent, token, ErrorCode.TRANSPORT_TIMEOUT,
"Przekroczono limit czasu.", adapter.adapterId, sideEffectPossible = false)
ExecutionResult.Failed(ErrorCode.TRANSPORT_TIMEOUT, "Przekroczono limit
czasu.", adapter.adapterId, false)
}
} catch (ce: CancellationException) {
val sideEffect = intent.capability.sideEffectClass != SideEffectClass.NONE &&
currentState == OperationState.RUNNING
adapter.cancel(operationId, sideEffectPossible = sideEffect)
transitionCancelledSafely(intent, grantId, sideEffect)
registryMutex.withLock { pendingIntents.remove(operationId) }
throw ce
} finally {
metrics.recordOperationDuration(clock.monotonicMs() - startMono)
scheduler.releaseSlot(operationId, intent.record.deviceId)
}
}
private suspend fun transitionCancelledSafely(
intent: PendingOperationIntent,
grantId: GrantId?,
sideEffectPossible: Boolean
) {
<PARSED TEXT FOR PAGE: 72 / 164>
val opId = intent.record.operationId
val latest = operationStore.findById(opId) ?: return
if (latest.state.isTerminal) return
val now = clock.nowEpochMs()
if (latest.state == OperationState.RUNNING) {
val movedToCancelReq = operationStore.transitionAtomically(
operationId = opId,
expectedRevision = latest.revision,
targetState = OperationState.CANCEL_REQUESTED,
errorCode = ErrorCode.CANCELLED,
errorMessageRedacted = "Przerwano wykonanie (STOP/cancel).",
updatedAtEpochMs = now,
event = newAudit(
tenantId = intent.record.tenantId,
actor = intent.record.initiatingPrincipal,
origin = intent.record.origin,
action = "CANCEL_REQUESTED",
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
operationId = opId,
policyDecision = "DENY",
policyReason = "Cancel/STOP",
grantId = grantId,
status = OperationState.CANCEL_REQUESTED.name
)
)
if (!movedToCancelReq) return
val afterReq = operationStore.findById(opId) ?: return
val target = if (sideEffectPossible) OperationState.UNCERTAIN else
OperationState.CANCELLED
operationStore.transitionAtomically(
operationId = opId,
expectedRevision = afterReq.revision,
targetState = target,
errorCode = if (sideEffectPossible) ErrorCode.UNCERTAIN else
ErrorCode.CANCELLED,
errorMessageRedacted = "Przerwano wykonanie (STOP/cancel).",
finishedAtEpochMs = if (sideEffectPossible) null else now,
updatedAtEpochMs = now,
event = newAudit(
tenantId = intent.record.tenantId,
actor = intent.record.initiatingPrincipal,
origin = intent.record.origin,
action = "OPERATION_CANCELLED",
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
operationId = opId,
policyDecision = "DENY",
<PARSED TEXT FOR PAGE: 73 / 164>
policyReason = "Cancel/STOP",
grantId = grantId,
status = target.name
)
)
metrics.recordStateTransition(OperationState.RUNNING, target)
} else {
operationStore.transitionAtomically(
operationId = opId,
expectedRevision = latest.revision,
targetState = OperationState.CANCELLED,
errorCode = ErrorCode.CANCELLED,
errorMessageRedacted = "Anulowano przed wykonaniem (STOP/cancel).",
finishedAtEpochMs = now,
updatedAtEpochMs = now,
event = newAudit(
tenantId = intent.record.tenantId,
actor = intent.record.initiatingPrincipal,
origin = intent.record.origin,
action = "OPERATION_CANCELLED",
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
operationId = opId,
policyDecision = "DENY",
policyReason = "Cancel/STOP",
grantId = grantId,
status = OperationState.CANCELLED.name
)
)
metrics.recordStateTransition(latest.state, OperationState.CANCELLED)
}
}
suspend fun triggerGlobalStop(actor: PrincipalId, reason: String = "STOP wywołany przez
użytkownika") {
val revokedGrants = permissionBroker.invalidateAllOnStop(reason)
val cancelledJobs = scheduler.cancelAllActive(reason)
val now = clock.nowEpochMs()
registryMutex.withLock { pendingIntents.clear() }
auditSink.append(
newAudit(
tenantId = TenantId.DEFAULT_LOCAL,
actor = actor,
origin = InitiatorOrigin.LOCAL_USER,
action = "GLOBAL_STOP",
deviceId = null,
capabilityId = null,
operationId = null,
<PARSED TEXT FOR PAGE: 74 / 164>
policyDecision = "DENY",
policyReason = SecretRedactor.redactText(reason),
grantId = null,
status = "STOPPED",
details = mapOf("revokedGrants" to revokedGrants.toString(), "cancelledJobs" to
cancelledJobs.toString())
)
)
publishSnapshot(UiScreenState.Stopped(SecretRedactor.redactText(reason), now))
}
suspend fun resumeAfterGlobalStop(actor: PrincipalId) {
permissionBroker.resumeAfterStop()
auditSink.append(
newAudit(
tenantId = TenantId.DEFAULT_LOCAL,
actor = actor,
origin = InitiatorOrigin.LOCAL_USER,
action = "GLOBAL_RESUME",
deviceId = null,
capabilityId = null,
operationId = null,
policyDecision = "ALLOW",
policyReason = "Jawne wznowienie przez użytkownika (poprzednie granty
pozostają nieważne).",
grantId = null,
status = "RESUMED"
)
)
publishSnapshot(UiScreenState.Idle)
}
suspend fun recoverAfterProcessDeath(): RecoveryReport {
permissionBroker.clearAllOnProcessRestart()
registryMutex.withLock { pendingIntents.clear() }
val inFlight = operationStore.listByState(
setOf(OperationState.RUNNING, OperationState.CANCEL_REQUESTED,
OperationState.UNCERTAIN)
)
val uncertainIds = mutableListOf<OperationId>()
val resumableIds = mutableListOf<OperationId>()
val now = clock.nowEpochMs()
for (op in inFlight) {
if (op.sideEffectClass != SideEffectClass.NONE) {
if (op.state == OperationState.RUNNING || op.state ==
OperationState.CANCEL_REQUESTED) {
operationStore.transitionAtomically(
operationId = op.operationId,
<PARSED TEXT FOR PAGE: 75 / 164>
expectedRevision = op.revision,
targetState = OperationState.UNCERTAIN,
errorCode = ErrorCode.UNCERTAIN,
errorMessageRedacted = "Restart procesu podczas operacji z side-effect —
wymagana reconciliation.",
updatedAtEpochMs = now,
event = newAudit(
tenantId = op.tenantId,
actor = PrincipalId("system:recovery"),
origin = InitiatorOrigin.RECOVERY_WORKER,
action = "RECOVERY_MARKED_UNCERTAIN",
deviceId = op.deviceId,
capabilityId = op.capabilityId,
operationId = op.operationId,
policyDecision = "DENY",
policyReason = "Brak dowodu zakończenia side-effect",
grantId = null,
status = "UNCERTAIN"
)
)
}
val reloaded = operationStore.findById(op.operationId)
if (reloaded?.state == OperationState.UNCERTAIN) {
operationStore.transitionAtomically(
operationId = reloaded.operationId,
expectedRevision = reloaded.revision,
targetState = OperationState.RECONCILIATION_REQUIRED,
errorCode = ErrorCode.UNCERTAIN,
errorMessageRedacted = "Oczekuje na ręczne uzgodnienie wyniku.",
updatedAtEpochMs = now,
event = newAudit(
tenantId = op.tenantId,
actor = PrincipalId("system:recovery"),
origin = InitiatorOrigin.RECOVERY_WORKER,
action = "RECONCILIATION_REQUIRED",
deviceId = op.deviceId,
capabilityId = op.capabilityId,
operationId = op.operationId,
policyDecision = "DENY",
policyReason = "Wymagana reconciliation przed retry",
grantId = null,
status = "RECONCILIATION_REQUIRED"
)
)
}
uncertainIds.add(op.operationId)
} else {
resumableIds.add(op.operationId)
<PARSED TEXT FOR PAGE: 76 / 164>
}
}
val uiState = if (uncertainIds.isNotEmpty()) {
UiScreenState.Uncertain(uncertainIds.first(), "Znaleziono ${uncertainIds.size}
niepewnych operacji po restarcie.")
} else {
UiScreenState.Idle
}
publishSnapshot(uiState)
return RecoveryReport(
invalidatedVolatileGrantsCleared = true,
uncertainOperationIds = uncertainIds,
resumableOperationIds = resumableIds
)
}
private suspend fun finalizeFailure(
intent: PendingOperationIntent,
errorCode: ErrorCode,
reason: String,
adapterId: String,
sideEffectPossible: Boolean
): ExecutionResult.Failed {
val redacted = SecretRedactor.redactText(reason)
val latest = operationStore.findById(intent.record.operationId)
if (latest != null && !latest.state.isTerminal) {
operationStore.transitionAtomically(
operationId = latest.operationId,
expectedRevision = latest.revision,
targetState = OperationState.CANCELLED,
errorCode = errorCode,
errorMessageRedacted = redacted,
finishedAtEpochMs = clock.nowEpochMs(),
updatedAtEpochMs = clock.nowEpochMs(),
event = newAudit(
tenantId = intent.record.tenantId,
actor = intent.record.initiatingPrincipal,
origin = intent.record.origin,
action = "PRE_DISPATCH_ABORT",
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
operationId = intent.record.operationId,
policyDecision = "DENY",
policyReason = redacted,
grantId = null,
status = "CANCELLED",
errorCode = errorCode
)
<PARSED TEXT FOR PAGE: 77 / 164>
)
metrics.recordStateTransition(latest.state, OperationState.CANCELLED)
}
registryMutex.withLock { pendingIntents.remove(intent.record.operationId) }
publishSnapshot(UiScreenState.Error(redacted, errorCode, recoverable = true))
return ExecutionResult.Failed(errorCode, redacted, adapterId, sideEffectPossible)
}
private suspend fun markUncertain(
intent: PendingOperationIntent,
fencingToken: FencingToken,
errorCode: ErrorCode,
reason: String,
adapterId: String
) {
val redacted = SecretRedactor.redactText(reason)
operationStore.releaseOrCompleteWithFence(
operationId = intent.record.operationId,
fencingToken = fencingToken,
targetState = OperationState.UNCERTAIN,
errorCode = errorCode,
errorMessageRedacted = redacted,
resultRef = null,
finishedAtEpochMs = null,
event = newAudit(
tenantId = intent.record.tenantId,
actor = intent.record.initiatingPrincipal,
origin = intent.record.origin,
action = "EXECUTION_UNCERTAIN",
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
operationId = intent.record.operationId,
policyDecision = "DENY",
policyReason = redacted,
grantId = null,
status = "UNCERTAIN",
errorCode = errorCode,
details = mapOf("adapter" to adapterId)
)
)
metrics.recordStateTransition(OperationState.RUNNING, OperationState.UNCERTAIN)
registryMutex.withLock { pendingIntents.remove(intent.record.operationId) }
publishSnapshot(UiScreenState.Uncertain(intent.record.operationId, redacted))
}
private suspend fun markUncertainOrFailed(
intent: PendingOperationIntent,
fencingToken: FencingToken,
<PARSED TEXT FOR PAGE: 78 / 164>
errorCode: ErrorCode,
reason: String,
adapterId: String,
sideEffectPossible: Boolean
) {
if (sideEffectPossible) {
markUncertain(intent, fencingToken, errorCode, reason, adapterId)
return
}
val redacted = SecretRedactor.redactText(reason)
operationStore.releaseOrCompleteWithFence(
operationId = intent.record.operationId,
fencingToken = fencingToken,
targetState = OperationState.FAILED,
errorCode = errorCode,
errorMessageRedacted = redacted,
resultRef = null,
finishedAtEpochMs = clock.nowEpochMs(),
event = newAudit(
tenantId = intent.record.tenantId,
actor = intent.record.initiatingPrincipal,
origin = intent.record.origin,
action = "EXECUTION_FAILED",
deviceId = intent.record.deviceId,
capabilityId = intent.capability.id,
operationId = intent.record.operationId,
policyDecision = "ALLOW",
policyReason = redacted,
grantId = null,
status = "FAILED",
errorCode = errorCode,
details = mapOf("adapter" to adapterId)
)
)
metrics.recordStateTransition(OperationState.RUNNING, OperationState.FAILED)
registryMutex.withLock { pendingIntents.remove(intent.record.operationId) }
publishSnapshot(UiScreenState.Error(redacted, errorCode, recoverable = true))
}
private suspend fun saveCheckpoint(intent: PendingOperationIntent, state:
OperationState, revision: Long) {
val safeMeta = """{"operationId":"${intent.record.operationId.value}","state":"$
{state.name}","revision":$revision}"""
val checkpoint = CheckpointRecord(
checkpointId = CheckpointId("chk-${random.nextUuidString()}"),
tenantId = intent.record.tenantId,
taskId = intent.record.taskId,
operationId = intent.record.operationId,
<PARSED TEXT FOR PAGE: 79 / 164>
deviceId = intent.record.deviceId,
version = 1,
revision = revision,
completedStepIds = emptySet(),
payloadHash = CanonicalHasher.sha256Hex(safeMeta),
idempotencyKey = intent.record.idempotencyKey,
artifactRef = null,
stateSnapshot = state,
updatedAtEpochMs = clock.nowEpochMs()
)
checkpointStore.save(checkpoint, safeMeta)
}
private suspend fun updateUi(uiState: UiScreenState) {
_state.value = _state.value.copy(uiState = uiState)
}
private suspend fun publishSnapshot(uiState: UiScreenState) {
val devices = registryMutex.withLock { registeredDevices.values.toList() }
_state.value = RuntimeSnapshot(
uiState = uiState,
isGlobalStopped = permissionBroker.isGlobalStopped(),
devices = devices,
capabilities = registry.listAll(),
recentOperations = operationStore.listAll(50),
recentReceipts = receiptSink.listRecent(50),
recentAuditEvents = auditSink.listRecent(50),
metrics = metrics.snapshot()
)
}
private fun newAudit(
tenantId: TenantId,
actor: PrincipalId,
origin: InitiatorOrigin,
action: String,
deviceId: DeviceId?,
capabilityId: CapabilityId?,
operationId: OperationId?,
policyDecision: String,
policyReason: String,
grantId: GrantId?,
status: String,
errorCode: ErrorCode? = null,
details: Map<String, String> = emptyMap()
) = AuditEvent(
eventId = AuditEventId("aud-${random.nextUuidString()}"),
tenantId = tenantId,
<PARSED TEXT FOR PAGE: 80 / 164>
timestampEpochMs = clock.nowEpochMs(),
actor = actor,
origin = origin,
action = action,
targetDeviceId = deviceId,
targetCapabilityId = capabilityId,
correlationOperationId = operationId,
policyDecision = policyDecision,
policyReason = SecretRedactor.redactText(policyReason),
consentGrantId = grantId,
status = status,
errorCode = errorCode,
redactedDetails = SecretRedactor.redactMap(details)
)
}
