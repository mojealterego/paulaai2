package ai.mojealterego.newgpt.mobileagent.domain.model
import kotlinx.serialization.Serializable
@JvmInline
@Serializable
value class DeviceId(val value: String) {
init {
<PARSED TEXT FOR PAGE: 9 / 164>
require(value.isNotBlank() && value.length <= 128 &&
SAFE_ID_REGEX.matches(value)) {
"Nieprawidłowy identyfikator DeviceId."
}
}
companion object {
val LOCAL_DEVICE = DeviceId("local-device")
private val SAFE_ID_REGEX = Regex("^[a-zA-Z0-9._:-]+$")
}
}
@JvmInline
@Serializable
value class OperationId(val value: String) {
init {
require(value.isNotBlank() && value.length <= 128) { "OperationId nie może być
pusty." }
}
}
@JvmInline
@Serializable
value class TaskId(val value: String) {
init {
require(value.isNotBlank() && value.length <= 128) { "TaskId nie może być pusty." }
}
}
@JvmInline
@Serializable
value class GrantId(val value: String) {
init {
require(value.isNotBlank() && value.length <= 128) { "GrantId nie może być pusty." }
}
}
@JvmInline
@Serializable
value class CapabilityId(val value: String) {
init {
require(CAPABILITY_REGEX.matches(value) && value.length <= 128) {
"Nieprawidłowy identyfikator CapabilityId: '$value'."
}
}
companion object {
private val CAPABILITY_REGEX = Regex("^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$")
<PARSED TEXT FOR PAGE: 10 / 164>
}
}
@JvmInline
@Serializable
value class IdempotencyKey(val value: String) {
init {
require(value.isNotBlank() && value.length <= 192) { "Nieprawidłowy
IdempotencyKey." }
}
}
@JvmInline
@Serializable
value class Sha256Hex(val value: String) {
init {
require(HEX_64.matches(value)) { "Oczekiwano 64-znakowego skrótu SHA-256 hex." }
}
companion object {
private val HEX_64 = Regex("^[0-9a-f]{64}$")
}
}
@JvmInline
@Serializable
value class PrincipalId(val value: String) {
init {
require(value.isNotBlank() && value.length <= 128) { "PrincipalId nie może być pusty." }
}
}
@JvmInline
@Serializable
value class TenantId(val value: String) {
init {
require(value.isNotBlank() && value.length <= 64) { "TenantId nie może być pusty." }
}
companion object {
val DEFAULT_LOCAL = TenantId("local-tenant")
}
}
@JvmInline
@Serializable
value class FencingToken(val value: Long) {
init {
<PARSED TEXT FOR PAGE: 11 / 164>
require(value >= 0L) { "FencingToken nie może być ujemny." }
}
fun next(): FencingToken = FencingToken(value + 1L)
}
@JvmInline
@Serializable
value class CheckpointId(val value: String) {
init {
require(value.isNotBlank() && value.length <= 128) { "CheckpointId nie może być
pusty." }
}
}
@JvmInline
@Serializable
value class ReceiptId(val value: String) {
init {
require(value.isNotBlank() && value.length <= 128) { "ReceiptId nie może być pusty." }
}
}
@JvmInline
@Serializable
value class AuditEventId(val value: String) {
init {
require(value.isNotBlank() && value.length <= 128) { "AuditEventId nie może być
pusty." }
}
}
@Serializable
enum class AccessLevel(val rank: Int) {
L0_READ_ONLY(0),
L1_USER_VISIBLE(1),
L2_PRIVILEGED(2),
L3_SYSTEM_CRITICAL(3)
}
@Serializable
enum class RiskClass {
LOW,
MEDIUM,
HIGH,
CRITICAL
}
<PARSED TEXT FOR PAGE: 12 / 164>
@Serializable
enum class ConsentMode {
NONE,
SESSION_LOCAL,
PER_OPERATION_JIT,
DUAL_GATE_L3
}
@Serializable
enum class IdempotencyMode {
PURE_READ_ONLY,
IDEMPOTENT_KEYED,
NON_IDEMPOTENT_RECONCILABLE
}
@Serializable
enum class SideEffectClass {
NONE,
REVERSIBLE,
DESTRUCTIVE,
IRREVERSIBLE_SYSTEM
}
@Serializable
enum class CapabilityStatus {
ADVERTISED,
AVAILABLE,
EXECUTABLE,
DENIED,
DISABLED,
REVOKED,
UNSUPPORTED
}
@Serializable
enum class ConnectionState {
ONLINE,
OFFLINE,
BUSY,
PERMISSION_DENIED,
UNKNOWN
}
@Serializable
enum class TransportType {
LOCAL,
USB,
WIRELESS_ADB,
<PARSED TEXT FOR PAGE: 13 / 164>
HOST_BRIDGE,
ZENOH,
MCP
}
@Serializable
enum class ThermalState {
NONE,
LIGHT,
MODERATE,
SEVERE,
CRITICAL,
EMERGENCY,
SHUTDOWN,
UNKNOWN;
fun blocksHighCostOperation(): Boolean =
this == SEVERE || this == CRITICAL || this == EMERGENCY || this == SHUTDOWN
}
@Serializable
enum class HealthState {
HEALTHY,
DEGRADED,
WARNING,
CRITICAL,
UNKNOWN
}
@Serializable
enum class EvidenceStatus {
WDROZONE,
CZESCIOWE,
NIEWDROZONE,
NIEPRACUJA,
SYMULACJA_INZYNIERSKA,
WSTRZYMAJ
}
@Serializable
enum class InitiatorOrigin {
LOCAL_USER,
LOCAL_WORK,
LOCAL_CHAT,
LOCAL_NEWDEX,
REMOTE_MCP,
REMOTE_ZENOH,
RECOVERY_WORKER
<PARSED TEXT FOR PAGE: 14 / 164>
}
@Serializable
enum class ErrorCode {
INVALID_ARGUMENT,
UNSUPPORTED_CAPABILITY,
PERMISSION_DENIED,
CONSENT_EXPIRED,
POLICY_DENIED,
DEVICE_OFFLINE,
TRANSPORT_TIMEOUT,
TRANSPORT_DISCONNECTED,
INVALID_RESPONSE,
RESOURCE_EXHAUSTED,
THERMAL_LIMIT,
STORAGE_FULL,
INTEGRITY_FAILURE,
AUTH_EXPIRED,
SECURITY_VIOLATION,
CANCELLED,
UNCERTAIN,
NEEDS_USER_INPUT
}
@Serializable
enum class OperationState {
CREATED,
VALIDATING,
WAITING_FOR_CONSENT,
REJECTED,
APPROVED,
QUEUED,
RUNNING,
CANCEL_REQUESTED,
PAUSED,
RESUMABLE,
NEEDS_USER_REVIEW,
SUCCEEDED,
FAILED,
CANCELLED,
UNCERTAIN,
RECONCILIATION_REQUIRED,
MANUAL_REVIEW;
val isTerminal: Boolean
get() = this == REJECTED || this == SUCCEEDED || this == FAILED ||
this == CANCELLED || this == MANUAL_REVIEW
}
<PARSED TEXT FOR PAGE: 15 / 164>
object OperationStateMachine {
private val allowedTransitions: Map<OperationState, Set<OperationState>> = mapOf(
OperationState.CREATED to setOf(OperationState.VALIDATING,
OperationState.CANCELLED),
OperationState.VALIDATING to setOf(
OperationState.WAITING_FOR_CONSENT,
OperationState.APPROVED,
OperationState.REJECTED,
OperationState.CANCELLED
),
OperationState.WAITING_FOR_CONSENT to setOf(
OperationState.APPROVED,
OperationState.CANCELLED,
OperationState.REJECTED
),
OperationState.APPROVED to setOf(
OperationState.QUEUED,
OperationState.RUNNING,
OperationState.CANCELLED
),
OperationState.QUEUED to setOf(
OperationState.RUNNING,
OperationState.CANCELLED,
OperationState.PAUSED
),
OperationState.RUNNING to setOf(
OperationState.SUCCEEDED,
OperationState.FAILED,
OperationState.CANCEL_REQUESTED,
OperationState.UNCERTAIN,
OperationState.PAUSED
),
OperationState.CANCEL_REQUESTED to setOf(
OperationState.CANCELLED,
OperationState.UNCERTAIN
),
OperationState.PAUSED to setOf(
OperationState.RESUMABLE,
OperationState.NEEDS_USER_REVIEW,
OperationState.CANCELLED
),
OperationState.RESUMABLE to setOf(
OperationState.WAITING_FOR_CONSENT,
OperationState.QUEUED,
OperationState.CANCELLED
),
OperationState.NEEDS_USER_REVIEW to setOf(
<PARSED TEXT FOR PAGE: 16 / 164>
OperationState.MANUAL_REVIEW,
OperationState.CANCELLED,
OperationState.WAITING_FOR_CONSENT
),
OperationState.UNCERTAIN to setOf(OperationState.RECONCILIATION_REQUIRED),
OperationState.RECONCILIATION_REQUIRED to setOf(
OperationState.SUCCEEDED,
OperationState.FAILED,
OperationState.MANUAL_REVIEW
),
OperationState.REJECTED to emptySet(),
OperationState.SUCCEEDED to emptySet(),
OperationState.FAILED to emptySet(),
OperationState.CANCELLED to emptySet(),
OperationState.MANUAL_REVIEW to emptySet()
)
fun canTransition(from: OperationState, to: OperationState): Boolean =
allowedTransitions[from]?.contains(to) == true
fun requireTransition(from: OperationState, to: OperationState) {
check(canTransition(from, to)) {
"Niedozwolone przejście stanu operacji: $from -> $to (ciche ponowienie z FAILED
jest zabronione)."
}
}
}
@Serializable
sealed interface UiScreenState {
@Serializable
data object Idle : UiScreenState
@Serializable
data class Loading(val message: String, val diagnosticCode: String = "LOADING") :
UiScreenState
@Serializable
data class Success(val message: String, val diagnosticCode: String = "OK") :
UiScreenState
@Serializable
data class Empty(val message: String, val diagnosticCode: String = "EMPTY") :
UiScreenState
@Serializable
data class Error(
val message: String,
<PARSED TEXT FOR PAGE: 17 / 164>
val errorCode: ErrorCode,
val recoverable: Boolean
) : UiScreenState
@Serializable
data class Stopped(val reason: String, val stoppedAtEpochMs: Long) : UiScreenState
@Serializable
data class WaitingForConsent(val prompt: ConsentPrompt) : UiScreenState
@Serializable
data class WaitingForDevice(val deviceId: DeviceId, val message: String) : UiScreenState
@Serializable
data class Offline(val queuedCount: Int, val message: String) : UiScreenState
@Serializable
data class Paused(val operationId: OperationId, val reason: String) : UiScreenState
@Serializable
data class NeedsUserReview(val operationId: OperationId, val reason: String) :
UiScreenState
@Serializable
data class Uncertain(val operationId: OperationId, val reason: String) : UiScreenState
@Serializable
data class Unsupported(val capabilityId: CapabilityId?, val reason: String) : UiScreenState
}
@Serializable
data class ResourceBudget(
val minAvailableRamBytes: Long = 128L * 1024L * 1024L,
val minFreeStorageBytes: Long = 64L * 1024L * 1024L,
val minBatteryPercent: Int = 10,
val allowOnSevereThermal: Boolean = false,
val maxRuntimeMs: Long = 30_000L
)
@Serializable
data class PermissionSnapshot(
val deviceId: DeviceId,
val capturedAtEpochMs: Long,
val grantedPermissions: Set<String>,
val deniedPermissions: Set<String>,
val specialServicesActive: Set<String>,
val source: String
)
<PARSED TEXT FOR PAGE: 18 / 164>
@Serializable
data class DeviceRecord(
val deviceId: DeviceId,
val tenantId: TenantId = TenantId.DEFAULT_LOCAL,
val platform: String,
val manufacturer: String,
val model: String,
val product: String,
val minimalFingerprintHash: Sha256Hex,
val apiLevel: Int?,
val buildId: String,
val securityPatchLevel: String?,
val supportedAbis: List<String>,
val cpuCores: Int?,
val totalRamBytes: Long?,
val availableRamBytes: Long?,
val freeStorageBytes: Long?,
val thermalState: ThermalState,
val batteryPercent: Int?,
val isCharging: Boolean?,
val advertisedCapabilities: Set<CapabilityId>,
val executableCapabilities: Set<CapabilityId>,
val connectionState: ConnectionState,
val transport: TransportType,
val permissionSnapshot: PermissionSnapshot,
val lastSeenAtEpochMs: Long,
val lastHealthCheckAtEpochMs: Long?,
val provenanceSource: String
)
@Serializable
data class CapabilityDescriptor(
val id: CapabilityId,
val version: String,
val title: String,
val description: String,
val maId: String,
val accessLevel: AccessLevel,
val inputSchemaJson: String,
val outputSchemaJson: String,
val requiredPermissions: Set<String>,
val requiredSpecialServices: Set<String> = emptySet(),
val preconditions: List<String>,
val riskClass: RiskClass,
val sideEffectClass: SideEffectClass,
val destructive: Boolean,
val consentMode: ConsentMode,
<PARSED TEXT FOR PAGE: 19 / 164>
val timeoutMs: Long,
val idempotencyMode: IdempotencyMode,
val minApiLevel: Int,
val maxApiLevel: Int?,
val platformAdapterId: String,
val executableInCurrentBuild: Boolean,
val status: CapabilityStatus,
val statusReason: String,
val statusChangedAtEpochMs: Long,
val evidenceRef: String,
val implementationSha: String,
val resourceBudget: ResourceBudget = ResourceBudget(),
val allowRemoteOrigin: Boolean = false
)
@Serializable
data class OperationRecord(
val operationId: OperationId,
val tenantId: TenantId,
val deviceId: DeviceId,
val taskId: TaskId? = null,
val parentOperationId: OperationId? = null,
val capabilityId: CapabilityId,
val capabilityVersion: String,
val canonicalArgumentsHash: Sha256Hex,
val origin: InitiatorOrigin,
val initiatingPrincipal: PrincipalId,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val deadlineEpochMs: Long,
val startedAtEpochMs: Long? = null,
val finishedAtEpochMs: Long? = null,
val state: OperationState,
val consentGrantId: GrantId? = null,
val idempotencyKey: IdempotencyKey,
val sideEffectClass: SideEffectClass,
val checkpointId: CheckpointId? = null,
val resultRef: String? = null,
val errorCode: ErrorCode? = null,
val errorMessageRedacted: String? = null,
val auditEventIds: List<AuditEventId> = emptyList(),
val revision: Long = 0L,
val leaseOwner: String? = null,
val leaseExpiresAtEpochMs: Long? = null,
val fencingToken: FencingToken = FencingToken(0L),
val priority: Int = 50
)
<PARSED TEXT FOR PAGE: 20 / 164>
@Serializable
data class ConsentGrant(
val grantId: GrantId,
val operationId: OperationId,
val deviceId: DeviceId,
val capabilityId: CapabilityId,
val capabilityVersion: String,
val canonicalArgumentsHash: Sha256Hex,
val principalId: PrincipalId,
val issuedAtEpochMs: Long,
val expiresAtEpochMs: Long,
val maxUsageCount: Int = 1,
val usedCount: Int = 0,
val singleUse: Boolean = true,
val revoked: Boolean = false,
val revokeReason: String? = null,
val secondPlatformGateConfirmed: Boolean = false,
val stopEpochAtIssue: Long
) {
fun isUsableAt(nowEpochMs: Long, currentStopEpoch: Long): Boolean =
!revoked &&
stopEpochAtIssue == currentStopEpoch &&
nowEpochMs <= expiresAtEpochMs &&
nowEpochMs >= issuedAtEpochMs &&
usedCount < maxUsageCount
}
@Serializable
data class ConsentPrompt(
val operationId: OperationId,
val deviceId: DeviceId,
val deviceModelLabel: String,
val capabilityId: CapabilityId,
val capabilityTitle: String,
val capabilityVersion: String,
val accessLevel: AccessLevel,
val riskClass: RiskClass,
val destructive: Boolean,
val canonicalArgumentsHash: Sha256Hex,
val summaryForUser: String,
val dataReadOrChanged: String,
val requiresSecondPlatformGate: Boolean,
val expiresInMs: Long,
val rollbackSupported: Boolean,
val defaultPreselected: Boolean = false
) {
init {
<PARSED TEXT FOR PAGE: 21 / 164>
require(!defaultPreselected) { "Domyślnie zaznaczone zgody są zabronione (sekcja
36)." }
}
}
@Serializable
data class TaskStep(
val stepId: String,
val deviceId: DeviceId,
val capabilityId: CapabilityId,
val capabilityVersion: String,
val argumentsJson: String,
val dependsOnStepIds: Set<String> = emptySet(),
val priority: Int = 50,
val deadlineOffsetMs: Long = 60_000L
)
@Serializable
data class TaskDefinition(
val taskId: TaskId,
val tenantId: TenantId,
val title: String,
val origin: InitiatorOrigin,
val initiatingPrincipal: PrincipalId,
val steps: List<TaskStep>,
val createdAtEpochMs: Long
)
@Serializable
data class CheckpointRecord(
val checkpointId: CheckpointId,
val tenantId: TenantId,
val taskId: TaskId?,
val operationId: OperationId,
val deviceId: DeviceId,
val version: Int,
val revision: Long,
val completedStepIds: Set<String>,
val payloadHash: Sha256Hex,
val idempotencyKey: IdempotencyKey,
val artifactRef: String?,
val stateSnapshot: OperationState,
val updatedAtEpochMs: Long
)
@Serializable
data class OperationReceipt(
val receiptId: ReceiptId,
<PARSED TEXT FOR PAGE: 22 / 164>
val tenantId: TenantId = TenantId.DEFAULT_LOCAL,
val operationId: OperationId,
val deviceId: DeviceId,
val capabilityId: CapabilityId,
val capabilityVersion: String,
val requestHash: Sha256Hex,
val resultHash: Sha256Hex,
val timestampEpochMs: Long,
val sourceAdapterId: String,
val finalState: OperationState,
val errorCode: ErrorCode? = null,
val externallySigned: Boolean = false,
val signatureRef: String? = null
)
@Serializable
data class AuditEvent(
val eventId: AuditEventId,
val tenantId: TenantId,
val timestampEpochMs: Long,
val actor: PrincipalId,
val origin: InitiatorOrigin,
val action: String,
val targetDeviceId: DeviceId?,
val targetCapabilityId: CapabilityId?,
val correlationOperationId: OperationId?,
val policyDecision: String,
val policyReason: String,
val consentGrantId: GrantId?,
val status: String,
val errorCode: ErrorCode? = null,
val redactedDetails: Map<String, String> = emptyMap()
)
@Serializable
data class ExecutionRequest(
val operationId: OperationId,
val tenantId: TenantId,
val deviceId: DeviceId,
val capability: CapabilityDescriptor,
val canonicalArgumentsJson: String,
val canonicalArgumentsHash: Sha256Hex,
val idempotencyKey: IdempotencyKey,
val grant: ConsentGrant?,
val timeoutMs: Long,
val permissionSnapshot: PermissionSnapshot
)
<PARSED TEXT FOR PAGE: 23 / 164>
@Serializable
sealed interface ExecutionResult {
@Serializable
data class Succeeded(
val outputJsonRedacted: String,
val resultHash: Sha256Hex,
val adapterId: String
) : ExecutionResult
@Serializable
data class Failed(
val errorCode: ErrorCode,
val messageRedacted: String,
val adapterId: String,
val sideEffectPossible: Boolean
) : ExecutionResult
@Serializable
data class Uncertain(
val errorCode: ErrorCode,
val reasonRedacted: String,
val adapterId: String
) : ExecutionResult
@Serializable
data class NeedsUserAction(
val errorCode: ErrorCode,
val userInstruction: String,
val adapterId: String
) : ExecutionResult
@Serializable
data class Unsupported(
val maId: String,
val reason: String,
val adapterId: String
) : ExecutionResult
}
@Serializable
sealed interface PolicyDecision {
val reason: String
@Serializable
data class Allow(override val reason: String) : PolicyDecision
@Serializable
data class RequireConsent(
<PARSED TEXT FOR PAGE: 24 / 164>
override val reason: String,
val mode: ConsentMode,
val requiresSecondPlatformGate: Boolean
) : PolicyDecision
@Serializable
data class Deny(
override val reason: String,
val errorCode: ErrorCode
) : PolicyDecision
}
