package ai.mojealterego.newgpt.mobileagent.domain.ports
import ai.mojealterego.newgpt.mobileagent.domain.model.AuditEvent
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityDescriptor
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityId
import ai.mojealterego.newgpt.mobileagent.domain.model.CheckpointRecord
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceRecord
import ai.mojealterego.newgpt.mobileagent.domain.model.ErrorCode
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionRequest
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionResult
import ai.mojealterego.newgpt.mobileagent.domain.model.FencingToken
import ai.mojealterego.newgpt.mobileagent.domain.model.GrantId
import ai.mojealterego.newgpt.mobileagent.domain.model.IdempotencyKey
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationId
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationReceipt
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationRecord
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationState
import ai.mojealterego.newgpt.mobileagent.domain.model.PermissionSnapshot
import ai.mojealterego.newgpt.mobileagent.domain.model.TenantId
interface ClockPort {
fun nowEpochMs(): Long
fun monotonicMs(): Long
}
interface SecureRandomPort {
fun nextUuidString(): String
}
interface PermissionSnapshotPort {
suspend fun capture(deviceId: DeviceId): PermissionSnapshot
<PARSED TEXT FOR PAGE: 25 / 164>
}
interface DevicePort {
val adapterId: String
val supportedCapabilities: Set<CapabilityId>
suspend fun inspectDevice(deviceId: DeviceId): DeviceRecord
suspend fun execute(request: ExecutionRequest): ExecutionResult
suspend fun cancel(operationId: OperationId, sideEffectPossible: Boolean): Boolean
}
interface L2L3AdapterPort {
val adapterId: String
val maId: String
val capabilities: Set<CapabilityId>
val executableInCurrentBuild: Boolean
suspend fun invoke(request: ExecutionRequest): ExecutionResult
}
data class EncryptionContext(
val tableName: String,
val tenantId: TenantId,
val deviceId: DeviceId,
val rowId: String,
val schemaVersion: Int,
val revision: Long
) {
fun toAadBytes(): ByteArray =
"$tableName|${tenantId.value}|${deviceId.value}|$rowId|$schemaVersion|$revision"
.encodeToByteArray()
}
interface CryptoEnvelopePort {
suspend fun encrypt(plaintext: ByteArray, context: EncryptionContext): ByteArray
suspend fun decrypt(ciphertext: ByteArray, context: EncryptionContext): ByteArray
}
sealed interface SchemaValidationOutcome {
data object Valid : SchemaValidationOutcome
data class Invalid(val errors: List<String>) : SchemaValidationOutcome
}
interface JsonSchemaValidatorPort {
fun validate(schemaJson: String, payloadJson: String): SchemaValidationOutcome
}
interface AuditSinkPort {
suspend fun append(event: AuditEvent)
suspend fun listRecent(limit: Int): List<AuditEvent>
<PARSED TEXT FOR PAGE: 26 / 164>
}
interface ReceiptSinkPort {
suspend fun store(receipt: OperationReceipt)
suspend fun findByOperation(operationId: OperationId): OperationReceipt?
suspend fun listRecent(limit: Int): List<OperationReceipt>
}
interface IdempotencyLedgerPort {
suspend fun findExistingOperation(
tenantId: TenantId,
deviceId: DeviceId,
key: IdempotencyKey
): OperationId?
suspend fun reserve(
tenantId: TenantId,
deviceId: DeviceId,
key: IdempotencyKey,
operationId: OperationId,
nowEpochMs: Long
): Boolean
}
data class LeaseAcquisition(
val acquired: Boolean,
val fencingToken: FencingToken,
val currentRevision: Long
)
interface MobileAgentOperationStore {
suspend fun insert(record: OperationRecord, auditEvent: AuditEvent)
suspend fun findById(operationId: OperationId): OperationRecord?
suspend fun listByState(states: Set<OperationState>): List<OperationRecord>
suspend fun listAll(limit: Int = 200): List<OperationRecord>
suspend fun transitionAtomically(
operationId: OperationId,
expectedRevision: Long,
targetState: OperationState,
consentGrantId: GrantId? = null,
errorCode: ErrorCode? = null,
errorMessageRedacted: String? = null,
resultRef: String? = null,
startedAtEpochMs: Long? = null,
finishedAtEpochMs: Long? = null,
updatedAtEpochMs: Long,
event: AuditEvent
): Boolean
<PARSED TEXT FOR PAGE: 27 / 164>
suspend fun acquireLease(
operationId: OperationId,
workerId: String,
nowEpochMs: Long,
leaseDurationMs: Long
): LeaseAcquisition
suspend fun releaseOrCompleteWithFence(
operationId: OperationId,
fencingToken: FencingToken,
targetState: OperationState,
errorCode: ErrorCode?,
errorMessageRedacted: String?,
resultRef: String?,
finishedAtEpochMs: Long?,
event: AuditEvent
): Boolean
}
interface MobileAgentCheckpointStore {
suspend fun save(checkpoint: CheckpointRecord, safeMetadataJson: String)
suspend fun loadLatest(operationId: OperationId): CheckpointRecord?
}
interface CapabilityRegistryPort {
fun listAll(): List<CapabilityDescriptor>
fun find(id: CapabilityId, version: String? = null): CapabilityDescriptor?
}
