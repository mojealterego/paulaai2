package ai.mojealterego.newgpt.mobileagent.data.store
import ai.mojealterego.newgpt.mobileagent.data.db.CheckpointEntity
import ai.mojealterego.newgpt.mobileagent.data.db.IdempotencyLedgerEntity
import ai.mojealterego.newgpt.mobileagent.data.db.MobileAgentDatabase
import ai.mojealterego.newgpt.mobileagent.data.db.OperationEntity
import ai.mojealterego.newgpt.mobileagent.data.db.OperationEventEntity
import ai.mojealterego.newgpt.mobileagent.data.db.ReceiptEntity
import ai.mojealterego.newgpt.mobileagent.domain.model.AuditEvent
<PARSED TEXT FOR PAGE: 96 / 164>
import ai.mojealterego.newgpt.mobileagent.domain.model.AuditEventId
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityId
import ai.mojealterego.newgpt.mobileagent.domain.model.CheckpointId
import ai.mojealterego.newgpt.mobileagent.domain.model.CheckpointRecord
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
import ai.mojealterego.newgpt.mobileagent.domain.model.ErrorCode
import ai.mojealterego.newgpt.mobileagent.domain.model.FencingToken
import ai.mojealterego.newgpt.mobileagent.domain.model.GrantId
import ai.mojealterego.newgpt.mobileagent.domain.model.IdempotencyKey
import ai.mojealterego.newgpt.mobileagent.domain.model.InitiatorOrigin
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationId
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationReceipt
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationRecord
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationState
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationStateMachine
import ai.mojealterego.newgpt.mobileagent.domain.model.PrincipalId
import ai.mojealterego.newgpt.mobileagent.domain.model.ReceiptId
import ai.mojealterego.newgpt.mobileagent.domain.model.Sha256Hex
import ai.mojealterego.newgpt.mobileagent.domain.model.SideEffectClass
import ai.mojealterego.newgpt.mobileagent.domain.model.TaskId
import ai.mojealterego.newgpt.mobileagent.domain.model.TenantId
import ai.mojealterego.newgpt.mobileagent.domain.ports.AuditSinkPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.CryptoEnvelopePort
import ai.mojealterego.newgpt.mobileagent.domain.ports.EncryptionContext
import ai.mojealterego.newgpt.mobileagent.domain.ports.IdempotencyLedgerPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.LeaseAcquisition
import ai.mojealterego.newgpt.mobileagent.domain.ports.MobileAgentCheckpointStore
import ai.mojealterego.newgpt.mobileagent.domain.ports.MobileAgentOperationStore
import ai.mojealterego.newgpt.mobileagent.domain.ports.ReceiptSinkPort
import ai.mojealterego.newgpt.mobileagent.domain.security.SecretRedactor
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
class RoomMobileAgentOperationStore(
private val db: MobileAgentDatabase
) : MobileAgentOperationStore, AuditSinkPort {
private val json = Json { ignoreUnknownKeys = true }
override suspend fun insert(record: OperationRecord, auditEvent: AuditEvent) {
db.operationDao().insertOperationWithEvent(record.toEntity(), auditEvent.toEntity())
}
override suspend fun findById(operationId: OperationId): OperationRecord? =
db.operationDao().findById(operationId.value)?.toDomain()
override suspend fun listByState(states: Set<OperationState>): List<OperationRecord> =
if (states.isEmpty()) emptyList()
else db.operationDao().listByStates(states.map { it.name }).map { it.toDomain() }
<PARSED TEXT FOR PAGE: 97 / 164>
override suspend fun listAll(limit: Int): List<OperationRecord> =
db.operationDao().listRecent(limit.coerceIn(1, 500)).map { it.toDomain() }
override suspend fun transitionAtomically(
operationId: OperationId,
expectedRevision: Long,
targetState: OperationState,
consentGrantId: GrantId?,
errorCode: ErrorCode?,
errorMessageRedacted: String?,
resultRef: String?,
startedAtEpochMs: Long?,
finishedAtEpochMs: Long?,
updatedAtEpochMs: Long,
event: AuditEvent
): Boolean {
val current = db.operationDao().findById(operationId.value) ?: return false
OperationStateMachine.requireTransition(OperationState.valueOf(current.state),
targetState)
return db.operationDao().transitionWithEvent(
operationId = operationId.value,
expectedRevision = expectedRevision,
targetState = targetState.name,
consentGrantId = consentGrantId?.value,
errorCode = errorCode?.name,
errorMessageRedacted = errorMessageRedacted?.let(SecretRedactor::redactText),
resultRef = resultRef,
startedAtEpochMs = startedAtEpochMs,
finishedAtEpochMs = finishedAtEpochMs,
updatedAtEpochMs = updatedAtEpochMs,
event = event.toEntity()
)
}
override suspend fun acquireLease(
operationId: OperationId,
workerId: String,
nowEpochMs: Long,
leaseDurationMs: Long
): LeaseAcquisition {
val rows = db.operationDao().acquireLeaseCas(
operationId = operationId.value,
workerId = workerId,
nowEpochMs = nowEpochMs,
leaseExpiresAt = nowEpochMs + leaseDurationMs
)
val refreshed = db.operationDao().findById(operationId.value)
<PARSED TEXT FOR PAGE: 98 / 164>
return if (rows == 1 && refreshed != null) {
LeaseAcquisition(true, FencingToken(refreshed.fencingToken), refreshed.revision)
} else {
LeaseAcquisition(false, FencingToken(refreshed?.fencingToken ?: 0L),
refreshed?.revision ?: 0L)
}
}
override suspend fun releaseOrCompleteWithFence(
operationId: OperationId,
fencingToken: FencingToken,
targetState: OperationState,
errorCode: ErrorCode?,
errorMessageRedacted: String?,
resultRef: String?,
finishedAtEpochMs: Long?,
event: AuditEvent
): Boolean {
val current = db.operationDao().findById(operationId.value) ?: return false
OperationStateMachine.requireTransition(OperationState.valueOf(current.state),
targetState)
return db.operationDao().completeWithFenceAndEvent(
operationId = operationId.value,
fencingToken = fencingToken.value,
targetState = targetState.name,
errorCode = errorCode?.name,
errorMessageRedacted = errorMessageRedacted?.let(SecretRedactor::redactText),
resultRef = resultRef,
finishedAtEpochMs = finishedAtEpochMs,
updatedAtEpochMs = event.timestampEpochMs,
event = event.toEntity()
)
}
override suspend fun append(event: AuditEvent) {
db.operationDao().insertEvent(event.toEntity())
}
override suspend fun listRecent(limit: Int): List<AuditEvent> =
db.operationDao().listRecentEvents(limit.coerceIn(1, 500)).map { it.toDomain(json) }
private fun OperationRecord.toEntity() = OperationEntity(
operationId = operationId.value,
tenantId = tenantId.value,
deviceId = deviceId.value,
taskId = taskId?.value,
parentOperationId = parentOperationId?.value,
capabilityId = capabilityId.value,
<PARSED TEXT FOR PAGE: 99 / 164>
capabilityVersion = capabilityVersion,
canonicalArgumentsHash = canonicalArgumentsHash.value,
origin = origin.name,
initiatingPrincipal = initiatingPrincipal.value,
deadlineEpochMs = deadlineEpochMs,
startedAtEpochMs = startedAtEpochMs,
finishedAtEpochMs = finishedAtEpochMs,
state = state.name,
consentGrantId = consentGrantId?.value,
idempotencyKey = idempotencyKey.value,
sideEffectClass = sideEffectClass.name,
checkpointId = checkpointId?.value,
resultRef = resultRef,
errorCode = errorCode?.name,
errorMessageRedacted = errorMessageRedacted,
revision = revision,
leaseOwner = leaseOwner,
leaseExpiresAtEpochMs = leaseExpiresAtEpochMs,
fencingToken = fencingToken.value,
priority = priority,
createdAtEpochMs = createdAtEpochMs,
updatedAtEpochMs = updatedAtEpochMs
)
private fun OperationEntity.toDomain() = OperationRecord(
operationId = OperationId(operationId),
tenantId = TenantId(tenantId),
deviceId = DeviceId(deviceId),
taskId = taskId?.let(::TaskId),
parentOperationId = parentOperationId?.let(::OperationId),
capabilityId = CapabilityId(capabilityId),
capabilityVersion = capabilityVersion,
canonicalArgumentsHash = Sha256Hex(canonicalArgumentsHash),
origin = InitiatorOrigin.valueOf(origin),
initiatingPrincipal = PrincipalId(initiatingPrincipal),
createdAtEpochMs = createdAtEpochMs,
updatedAtEpochMs = updatedAtEpochMs,
deadlineEpochMs = deadlineEpochMs,
startedAtEpochMs = startedAtEpochMs,
finishedAtEpochMs = finishedAtEpochMs,
state = OperationState.valueOf(state),
consentGrantId = consentGrantId?.let(::GrantId),
idempotencyKey = IdempotencyKey(idempotencyKey),
sideEffectClass = SideEffectClass.valueOf(sideEffectClass),
checkpointId = checkpointId?.let(::CheckpointId),
resultRef = resultRef,
errorCode = errorCode?.let(ErrorCode::valueOf),
errorMessageRedacted = errorMessageRedacted,
<PARSED TEXT FOR PAGE: 100 / 164>
revision = revision,
leaseOwner = leaseOwner,
leaseExpiresAtEpochMs = leaseExpiresAtEpochMs,
fencingToken = FencingToken(fencingToken),
priority = priority
)
private fun AuditEvent.toEntity(): OperationEventEntity {
val redactedMap = SecretRedactor.redactMap(redactedDetails)
val encoded = json.encodeToString(redactedMap)
return OperationEventEntity(
eventId = eventId.value,
tenantId = tenantId.value,
deviceId = targetDeviceId?.value,
operationId = correlationOperationId?.value,
actor = actor.value,
origin = origin.name,
action = action,
capabilityId = targetCapabilityId?.value,
policyDecision = policyDecision,
policyReason = SecretRedactor.redactText(policyReason),
consentGrantId = consentGrantId?.value,
status = status,
errorCode = errorCode?.name,
redactedDetailsJson = encoded,
timestampEpochMs = timestampEpochMs,
createdAtEpochMs = timestampEpochMs,
updatedAtEpochMs = timestampEpochMs
)
}
private fun OperationEventEntity.toDomain(codec: Json) = AuditEvent(
eventId = AuditEventId(eventId),
tenantId = TenantId(tenantId),
timestampEpochMs = timestampEpochMs,
actor = PrincipalId(actor),
origin = InitiatorOrigin.valueOf(origin),
action = action,
targetDeviceId = deviceId?.let(::DeviceId),
targetCapabilityId = capabilityId?.let(::CapabilityId),
correlationOperationId = operationId?.let(::OperationId),
policyDecision = policyDecision,
policyReason = policyReason,
consentGrantId = consentGrantId?.let(::GrantId),
status = status,
errorCode = errorCode?.let(ErrorCode::valueOf),
redactedDetails = runCatching {
codec.decodeFromString<Map<String, String>>(redactedDetailsJson)
<PARSED TEXT FOR PAGE: 101 / 164>
}.getOrDefault(emptyMap())
)
}
class RoomIdempotencyLedger(
private val db: MobileAgentDatabase
) : IdempotencyLedgerPort {
override suspend fun findExistingOperation(
tenantId: TenantId,
deviceId: DeviceId,
key: IdempotencyKey
): OperationId? =
db.idempotencyDao().findOperationId(tenantId.value, deviceId.value,
key.value)?.let(::OperationId)
override suspend fun reserve(
tenantId: TenantId,
deviceId: DeviceId,
key: IdempotencyKey,
operationId: OperationId,
nowEpochMs: Long
): Boolean {
val insertedRow = db.idempotencyDao().insertIgnore(
IdempotencyLedgerEntity(
tenantId = tenantId.value,
deviceId = deviceId.value,
idempotencyKey = key.value,
operationId = operationId.value,
createdAtEpochMs = nowEpochMs,
updatedAtEpochMs = nowEpochMs
)
)
return insertedRow != -1L
}
}
class RoomMobileAgentCheckpointStore(
private val db: MobileAgentDatabase,
private val crypto: CryptoEnvelopePort
) : MobileAgentCheckpointStore {
override suspend fun save(checkpoint: CheckpointRecord, safeMetadataJson: String) {
val redacted = SecretRedactor.redactText(safeMetadataJson)
val context = EncryptionContext(
tableName = "checkpoints",
tenantId = checkpoint.tenantId,
deviceId = checkpoint.deviceId,
rowId = checkpoint.checkpointId.value,
schemaVersion = 1,
<PARSED TEXT FOR PAGE: 102 / 164>
revision = checkpoint.revision
)
val encrypted = crypto.encrypt(redacted.encodeToByteArray(), context)
db.checkpointDao().upsert(
CheckpointEntity(
checkpointId = checkpoint.checkpointId.value,
tenantId = checkpoint.tenantId.value,
taskId = checkpoint.taskId?.value,
operationId = checkpoint.operationId.value,
deviceId = checkpoint.deviceId.value,
version = checkpoint.version,
revision = checkpoint.revision,
completedStepIdsCsv = checkpoint.completedStepIds.joinToString(","),
payloadHash = checkpoint.payloadHash.value,
encryptedMetadata = encrypted,
idempotencyKey = checkpoint.idempotencyKey.value,
artifactRef = checkpoint.artifactRef,
stateSnapshot = checkpoint.stateSnapshot.name,
createdAtEpochMs = checkpoint.updatedAtEpochMs,
updatedAtEpochMs = checkpoint.updatedAtEpochMs
)
)
}
override suspend fun loadLatest(operationId: OperationId): CheckpointRecord? {
val entity = db.checkpointDao().findLatest(operationId.value) ?: return null
val context = EncryptionContext(
tableName = "checkpoints",
tenantId = TenantId(entity.tenantId),
deviceId = DeviceId(entity.deviceId),
rowId = entity.checkpointId,
schemaVersion = entity.schemaVersion,
revision = entity.revision
)
crypto.decrypt(entity.encryptedMetadata, context)
return CheckpointRecord(
checkpointId = CheckpointId(entity.checkpointId),
tenantId = TenantId(entity.tenantId),
taskId = entity.taskId?.let(::TaskId),
operationId = OperationId(entity.operationId),
deviceId = DeviceId(entity.deviceId),
version = entity.version,
revision = entity.revision,
completedStepIds = entity.completedStepIdsCsv.split(",").filter
{ it.isNotBlank() }.toSet(),
payloadHash = Sha256Hex(entity.payloadHash),
idempotencyKey = IdempotencyKey(entity.idempotencyKey),
artifactRef = entity.artifactRef,
<PARSED TEXT FOR PAGE: 103 / 164>
stateSnapshot = OperationState.valueOf(entity.stateSnapshot),
updatedAtEpochMs = entity.updatedAtEpochMs
)
}
}
class RoomReceiptSink(
private val db: MobileAgentDatabase
) : ReceiptSinkPort {
override suspend fun store(receipt: OperationReceipt) {
db.receiptDao().insert(
ReceiptEntity(
receiptId = receipt.receiptId.value,
tenantId = receipt.tenantId.value,
operationId = receipt.operationId.value,
deviceId = receipt.deviceId.value,
capabilityId = receipt.capabilityId.value,
capabilityVersion = receipt.capabilityVersion,
requestHash = receipt.requestHash.value,
resultHash = receipt.resultHash.value,
timestampEpochMs = receipt.timestampEpochMs,
sourceAdapterId = receipt.sourceAdapterId,
finalState = receipt.finalState.name,
errorCode = receipt.errorCode?.name,
externallySigned = receipt.externallySigned,
signatureRef = receipt.signatureRef,
createdAtEpochMs = receipt.timestampEpochMs,
updatedAtEpochMs = receipt.timestampEpochMs
)
)
}
override suspend fun findByOperation(operationId: OperationId): OperationReceipt? =
db.receiptDao().findByOperation(operationId.value)?.toDomain()
override suspend fun listRecent(limit: Int): List<OperationReceipt> =
db.receiptDao().listRecent(limit.coerceIn(1, 500)).map { it.toDomain() }
private fun ReceiptEntity.toDomain() = OperationReceipt(
receiptId = ReceiptId(receiptId),
tenantId = TenantId(tenantId),
operationId = OperationId(operationId),
deviceId = DeviceId(deviceId),
capabilityId = CapabilityId(capabilityId),
capabilityVersion = capabilityVersion,
requestHash = Sha256Hex(requestHash),
resultHash = Sha256Hex(resultHash),
timestampEpochMs = timestampEpochMs,
<PARSED TEXT FOR PAGE: 104 / 164>
sourceAdapterId = sourceAdapterId,
finalState = OperationState.valueOf(finalState),
errorCode = errorCode?.let(ErrorCode::valueOf),
externallySigned = externallySigned,
signatureRef = signatureRef
)
}
