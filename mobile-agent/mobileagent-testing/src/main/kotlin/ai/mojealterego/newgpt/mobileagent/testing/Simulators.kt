<PARSED TEXT FOR PAGE: 144 / 164>
package ai.mojealterego.newgpt.mobileagent.testing
import ai.mojealterego.newgpt.mobileagent.domain.model.AuditEvent
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityId
import ai.mojealterego.newgpt.mobileagent.domain.model.CheckpointRecord
import ai.mojealterego.newgpt.mobileagent.domain.model.ConnectionState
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
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationStateMachine
import ai.mojealterego.newgpt.mobileagent.domain.model.PermissionSnapshot
import ai.mojealterego.newgpt.mobileagent.domain.model.TenantId
import ai.mojealterego.newgpt.mobileagent.domain.model.ThermalState
import ai.mojealterego.newgpt.mobileagent.domain.model.TransportType
import ai.mojealterego.newgpt.mobileagent.domain.ports.AuditSinkPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.ClockPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.CryptoEnvelopePort
import ai.mojealterego.newgpt.mobileagent.domain.ports.DevicePort
import ai.mojealterego.newgpt.mobileagent.domain.ports.EncryptionContext
import ai.mojealterego.newgpt.mobileagent.domain.ports.IdempotencyLedgerPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.LeaseAcquisition
import ai.mojealterego.newgpt.mobileagent.domain.ports.MobileAgentCheckpointStore
import ai.mojealterego.newgpt.mobileagent.domain.ports.MobileAgentOperationStore
import ai.mojealterego.newgpt.mobileagent.domain.ports.PermissionSnapshotPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.ReceiptSinkPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.SecureRandomPort
import ai.mojealterego.newgpt.mobileagent.domain.runtime.MobileAgentCapabilityIds
import ai.mojealterego.newgpt.mobileagent.domain.security.CanonicalHasher
import kotlinx.coroutines.delay
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
class FakeClock(initialEpochMs: Long = 1_766_390_400_000L) : ClockPort {
private val epoch = AtomicLong(initialEpochMs)
private val mono = AtomicLong(1_000L)
<PARSED TEXT FOR PAGE: 145 / 164>
override fun nowEpochMs(): Long = epoch.get()
override fun monotonicMs(): Long = mono.get()
fun advanceMs(deltaMs: Long) {
epoch.addAndGet(deltaMs)
mono.addAndGet(deltaMs.coerceAtLeast(0L))
}
fun rollbackEpochMs(deltaMs: Long) {
epoch.addAndGet(-deltaMs)
}
}
class DeterministicRandom : SecureRandomPort {
private val counter = AtomicInteger(1)
override fun nextUuidString(): String = "det-%08d".format(counter.getAndIncrement())
}
sealed interface FaultMode {
data object None : FaultMode
data object DisconnectAfterSideEffect : FaultMode
data class SlowDelayMs(val delayMs: Long) : FaultMode
data object ThrowSecurityError : FaultMode
}
class FakePermissionSnapshotPort(
private val clock: ClockPort
) : PermissionSnapshotPort {
var granted: Set<String> = setOf("android.permission.INTERNET")
var specialServices: Set<String> = emptySet()
var snapshotTimestampOverride: Long? = null
override suspend fun capture(deviceId: DeviceId): PermissionSnapshot =
PermissionSnapshot(
deviceId = deviceId,
capturedAtEpochMs = snapshotTimestampOverride ?: clock.nowEpochMs(),
grantedPermissions = granted,
deniedPermissions = emptySet(),
specialServicesActive = specialServices,
source = "fake-permission-simulator"
)
}
class FakeDevicePort(
private val deviceId: DeviceId,
private val permissionPort: PermissionSnapshotPort,
private val clock: ClockPort
) : DevicePort {
<PARSED TEXT FOR PAGE: 146 / 164>
override val adapterId: String = "fake-device-simulator"
override val supportedCapabilities: Set<CapabilityId> = setOf(
MobileAgentCapabilityIds.DEVICE_INVENTORY_READ,
MobileAgentCapabilityIds.DEVICE_HEALTH_READ,
MobileAgentCapabilityIds.APP_LAUNCHER_OPEN
)
var apiLevel: Int = 36
var thermalState: ThermalState = ThermalState.NONE
var connectionState: ConnectionState = ConnectionState.ONLINE
var availableRamBytes: Long = 2L * 1024L * 1024L * 1024L
var freeStorageBytes: Long = 10L * 1024L * 1024L * 1024L
var batteryPercent: Int = 80
var faultMode: FaultMode = FaultMode.None
val executionCount = AtomicInteger(0)
override suspend fun inspectDevice(deviceId: DeviceId): DeviceRecord = DeviceRecord(
deviceId = this.deviceId,
platform = "Android-Sim",
manufacturer = "SimOEM",
model = "SimPhone-X",
product = "sim_x",
minimalFingerprintHash = CanonicalHasher.sha256Hex("sim:${this.deviceId.value}"),
apiLevel = apiLevel,
buildId = "SIM.2026.12",
securityPatchLevel = "2026-12-01",
supportedAbis = listOf("arm64-v8a"),
cpuCores = 8,
totalRamBytes = 8L * 1024L * 1024L * 1024L,
availableRamBytes = availableRamBytes,
freeStorageBytes = freeStorageBytes,
thermalState = thermalState,
batteryPercent = batteryPercent,
isCharging = false,
advertisedCapabilities = supportedCapabilities,
executableCapabilities = supportedCapabilities,
connectionState = connectionState,
transport = TransportType.LOCAL,
permissionSnapshot = permissionPort.capture(this.deviceId),
lastSeenAtEpochMs = clock.nowEpochMs(),
lastHealthCheckAtEpochMs = clock.nowEpochMs(),
provenanceSource = "engineering-simulator"
)
override suspend fun execute(request: ExecutionRequest): ExecutionResult {
when (val f = faultMode) {
is FaultMode.SlowDelayMs -> delay(f.delayMs)
FaultMode.ThrowSecurityError -> return ExecutionResult.Failed(
<PARSED TEXT FOR PAGE: 147 / 164>
ErrorCode.PERMISSION_DENIED,
"Symulowany SecurityException",
adapterId,
sideEffectPossible = false
)
FaultMode.DisconnectAfterSideEffect -> {
executionCount.incrementAndGet()
return ExecutionResult.Uncertain(
ErrorCode.TRANSPORT_DISCONNECTED,
"Połączenie utracone po potencjalnym side-effect.",
adapterId
)
}
FaultMode.None -> Unit
}
executionCount.incrementAndGet()
val out = """{"ok":true,"cap":"${request.capability.id.value}","count":$
{executionCount.get()}}"""
return ExecutionResult.Succeeded(out, CanonicalHasher.sha256Hex(out), adapterId)
}
override suspend fun cancel(operationId: OperationId, sideEffectPossible: Boolean):
Boolean = !sideEffectPossible
}
class InMemoryOperationStore : MobileAgentOperationStore, AuditSinkPort,
IdempotencyLedgerPort, MobileAgentCheckpointStore {
private val ops = LinkedHashMap<OperationId, OperationRecord>()
private val events = mutableListOf<AuditEvent>()
private val idempotency = HashMap<Triple<TenantId, DeviceId, IdempotencyKey>,
OperationId>()
private val checkpoints = HashMap<OperationId, CheckpointRecord>()
override suspend fun insert(record: OperationRecord, auditEvent: AuditEvent) {
ops[record.operationId] = record
events.add(auditEvent)
}
override suspend fun findById(operationId: OperationId): OperationRecord? =
ops[operationId]
override suspend fun listByState(states: Set<OperationState>): List<OperationRecord> =
ops.values.filter { it.state in states }
override suspend fun listAll(limit: Int): List<OperationRecord> =
ops.values.toList().takeLast(limit)
override suspend fun transitionAtomically(
<PARSED TEXT FOR PAGE: 148 / 164>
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
val current = ops[operationId] ?: return false
if (current.revision != expectedRevision) return false
OperationStateMachine.requireTransition(current.state, targetState)
ops[operationId] = current.copy(
state = targetState,
consentGrantId = consentGrantId ?: current.consentGrantId,
errorCode = errorCode,
errorMessageRedacted = errorMessageRedacted,
resultRef = resultRef ?: current.resultRef,
startedAtEpochMs = startedAtEpochMs ?: current.startedAtEpochMs,
finishedAtEpochMs = finishedAtEpochMs ?: current.finishedAtEpochMs,
revision = current.revision + 1L,
updatedAtEpochMs = updatedAtEpochMs
)
events.add(event)
return true
}
override suspend fun acquireLease(
operationId: OperationId,
workerId: String,
nowEpochMs: Long,
leaseDurationMs: Long
): LeaseAcquisition {
val current = ops[operationId] ?: return LeaseAcquisition(false, FencingToken(0L), 0L)
val free = current.leaseOwner == null || (current.leaseExpiresAtEpochMs ?: 0L) <
nowEpochMs
if (!free) return LeaseAcquisition(false, current.fencingToken, current.revision)
val nextFence = current.fencingToken.next()
val updated = current.copy(
leaseOwner = workerId,
leaseExpiresAtEpochMs = nowEpochMs + leaseDurationMs,
fencingToken = nextFence,
revision = current.revision + 1L
)
ops[operationId] = updated
<PARSED TEXT FOR PAGE: 149 / 164>
return LeaseAcquisition(true, nextFence, updated.revision)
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
val current = ops[operationId] ?: return false
if (current.fencingToken != fencingToken) return false
OperationStateMachine.requireTransition(current.state, targetState)
ops[operationId] = current.copy(
state = targetState,
errorCode = errorCode,
errorMessageRedacted = errorMessageRedacted,
resultRef = resultRef ?: current.resultRef,
finishedAtEpochMs = finishedAtEpochMs ?: current.finishedAtEpochMs,
leaseOwner = null,
leaseExpiresAtEpochMs = null,
revision = current.revision + 1L,
updatedAtEpochMs = event.timestampEpochMs
)
events.add(event)
return true
}
override suspend fun append(event: AuditEvent) {
events.add(event)
}
override suspend fun listRecent(limit: Int): List<AuditEvent> = events.takeLast(limit)
override suspend fun findExistingOperation(tenantId: TenantId, deviceId: DeviceId, key:
IdempotencyKey): OperationId? =
idempotency[Triple(tenantId, deviceId, key)]
override suspend fun reserve(tenantId: TenantId, deviceId: DeviceId, key:
IdempotencyKey, operationId: OperationId, nowEpochMs: Long): Boolean {
val k = Triple(tenantId, deviceId, key)
if (idempotency.containsKey(k)) return false
idempotency[k] = operationId
return true
}
<PARSED TEXT FOR PAGE: 150 / 164>
override suspend fun save(checkpoint: CheckpointRecord, safeMetadataJson: String) {
checkpoints[checkpoint.operationId] = checkpoint
}
override suspend fun loadLatest(operationId: OperationId): CheckpointRecord? =
checkpoints[operationId]
}
class InMemoryReceiptSink : ReceiptSinkPort {
private val receipts = LinkedHashMap<OperationId, OperationReceipt>()
override suspend fun store(receipt: OperationReceipt) {
receipts[receipt.operationId] = receipt
}
override suspend fun findByOperation(operationId: OperationId): OperationReceipt? =
receipts[operationId]
override suspend fun listRecent(limit: Int): List<OperationReceipt> =
receipts.values.toList().takeLast(limit)
}
/**
* Deterministyczny symulator AEAD AES-256-GCM z weryfikacją AAD (stały IV wyłącznie
dla testów JVM;
* kod produkcyjny korzysta z losowego IV w Tink AES256_GCM).
*/
class FakeCryptoEnvelopePort : CryptoEnvelopePort {
private val key = SecretKeySpec(ByteArray(32) { (it + 7).toByte() }, "AES")
var keyInvalidated: Boolean = false
override suspend fun encrypt(plaintext: ByteArray, context: EncryptionContext): ByteArray
{
check(!keyInvalidated) { "INTEGRITY_FAILURE: symulowane unieważnienie klucza
Keystore." }
val iv = ByteArray(12) { 0x11 }
val cipher = Cipher.getInstance("AES/GCM/NoPadding")
cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv))
cipher.updateAAD(context.toAadBytes())
return iv + cipher.doFinal(plaintext)
}
override suspend fun decrypt(ciphertext: ByteArray, context: EncryptionContext):
ByteArray {
check(!keyInvalidated) { "INTEGRITY_FAILURE: symulowane unieważnienie klucza
Keystore." }
val iv = ciphertext.copyOfRange(0, 12)
<PARSED TEXT FOR PAGE: 151 / 164>
val body = ciphertext.copyOfRange(12, ciphertext.size)
val cipher = Cipher.getInstance("AES/GCM/NoPadding")
cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
cipher.updateAAD(context.toAadBytes())
return cipher.doFinal(body)
}
}
