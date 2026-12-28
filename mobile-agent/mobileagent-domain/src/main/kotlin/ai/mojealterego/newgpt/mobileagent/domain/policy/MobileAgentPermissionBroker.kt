package ai.mojealterego.newgpt.mobileagent.domain.policy
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityId
import ai.mojealterego.newgpt.mobileagent.domain.model.ConsentGrant
<PARSED TEXT FOR PAGE: 41 / 164>
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
import ai.mojealterego.newgpt.mobileagent.domain.model.ErrorCode
import ai.mojealterego.newgpt.mobileagent.domain.model.GrantId
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationId
import ai.mojealterego.newgpt.mobileagent.domain.model.PrincipalId
import ai.mojealterego.newgpt.mobileagent.domain.model.Sha256Hex
import ai.mojealterego.newgpt.mobileagent.domain.ports.ClockPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.SecureRandomPort
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
sealed interface GrantConsumptionResult {
data class Granted(val grant: ConsentGrant) : GrantConsumptionResult
data class Denied(val errorCode: ErrorCode, val reason: String) :
GrantConsumptionResult
}
/**
* Broker zgód JIT działający wyłącznie w pamięci operacyjnej (po restarcie procesu
* granty są unieważniane zgodnie z sekcjami 4.4 i 7.2 specyfikacji).
*/
class MobileAgentPermissionBroker(
private val clock: ClockPort,
private val random: SecureRandomPort,
private val defaultTtlMs: Long = 60_000L
) {
private val mutex = Mutex()
private val grants = HashMap<GrantId, ConsentGrant>()
private var globalStopped = false
private var stopEpoch = 0L
suspend fun isGlobalStopped(): Boolean = mutex.withLock { globalStopped }
suspend fun currentStopEpoch(): Long = mutex.withLock { stopEpoch }
suspend fun issueGrant(
operationId: OperationId,
deviceId: DeviceId,
capabilityId: CapabilityId,
capabilityVersion: String,
canonicalArgumentsHash: Sha256Hex,
principalId: PrincipalId,
ttlMs: Long = defaultTtlMs,
singleUse: Boolean = true,
maxUsageCount: Int = 1,
secondPlatformGateConfirmed: Boolean = false
): Result<ConsentGrant> = mutex.withLock {
if (globalStopped) {
<PARSED TEXT FOR PAGE: 42 / 164>
return Result.failure(IllegalStateException("Global STOP aktywny — wydawanie grantów zablokowane."))
}
require(ttlMs in 1_000L..300_000L) { "TTL grantu musi mieścić się w przedziale 1–300 s." }
val boundedMax = if (singleUse) 1 else maxUsageCount.coerceIn(1, 5)
val now = clock.nowEpochMs()
val grant = ConsentGrant(
grantId = GrantId("grant-${random.nextUuidString()}"),
operationId = operationId,
deviceId = deviceId,
capabilityId = capabilityId,
capabilityVersion = capabilityVersion,
canonicalArgumentsHash = canonicalArgumentsHash,
principalId = principalId,
issuedAtEpochMs = now,
expiresAtEpochMs = now + ttlMs,
maxUsageCount = boundedMax,
usedCount = 0,
singleUse = singleUse,
revoked = false,
secondPlatformGateConfirmed = secondPlatformGateConfirmed,
stopEpochAtIssue = stopEpoch
)
grants[grant.grantId] = grant
Result.success(grant)
}
suspend fun consumeForDispatch(
grantId: GrantId,
operationId: OperationId,
deviceId: DeviceId,
capabilityId: CapabilityId,
capabilityVersion: String,
canonicalArgumentsHash: Sha256Hex,
requiresSecondPlatformGate: Boolean
): GrantConsumptionResult = mutex.withLock {
if (globalStopped) {
return GrantConsumptionResult.Denied(ErrorCode.POLICY_DENIED, "Global STOP aktywny.")
}
val grant = grants[grantId]
?: return GrantConsumptionResult.Denied(ErrorCode.CONSENT_EXPIRED, "Grant nie istnieje lub wygasł po restarcie.")
val now = clock.nowEpochMs()
if (grant.revoked) {
return GrantConsumptionResult.Denied(ErrorCode.CONSENT_EXPIRED, "Grant został odwołany.")
<PARSED TEXT FOR PAGE: 43 / 164>
}
if (grant.stopEpochAtIssue != stopEpoch) {
return GrantConsumptionResult.Denied(ErrorCode.CONSENT_EXPIRED, "Grant unieważniony przez poprzedni STOP.")
}
if (now < grant.issuedAtEpochMs || now > grant.expiresAtEpochMs) {
grants[grantId] = grant.copy(revoked = true, revokeReason = "EXPIRED")
return GrantConsumptionResult.Denied(ErrorCode.CONSENT_EXPIRED, "Grant wygasł.")
}
if (grant.usedCount >= grant.maxUsageCount) {
return GrantConsumptionResult.Denied(ErrorCode.SECURITY_VIOLATION, "Próba ponownego użycia (replay) grantu.")
}
if (grant.operationId != operationId) {
return GrantConsumptionResult.Denied(ErrorCode.SECURITY_VIOLATION, "Grant powiązany z inną operacją.")
}
if (grant.deviceId != deviceId) {
return GrantConsumptionResult.Denied(ErrorCode.SECURITY_VIOLATION, "Grant urządzenia A odrzucony dla urządzenia B.")
}
if (grant.capabilityId != capabilityId || grant.capabilityVersion != capabilityVersion) {
return GrantConsumptionResult.Denied(ErrorCode.SECURITY_VIOLATION, "Grant dotyczy innej zdolności lub wersji.")
}
if (grant.canonicalArgumentsHash != canonicalArgumentsHash) {
return GrantConsumptionResult.Denied(ErrorCode.SECURITY_VIOLATION,
"Zmieniono argumenty po akceptacji zgody.")
}
if (requiresSecondPlatformGate && !grant.secondPlatformGateConfirmed) {
return GrantConsumptionResult.Denied(ErrorCode.PERMISSION_DENIED, "Brak potwierdzenia drugiej bramki platformowej L3.")
}
val consumed = grant.copy(usedCount = grant.usedCount + 1)
grants[grantId] = consumed
GrantConsumptionResult.Granted(consumed)
}
suspend fun revoke(grantId: GrantId, reason: String) = mutex.withLock {
val current = grants[grantId] ?: return@withLock
grants[grantId] = current.copy(revoked = true, revokeReason = reason)
}
suspend fun invalidateAllOnStop(reason: String): Int = mutex.withLock {
globalStopped = true
stopEpoch += 1L
var count = 0
<PARSED TEXT FOR PAGE: 44 / 164>
for ((id, grant) in grants) {
if (!grant.revoked && grant.usedCount < grant.maxUsageCount) {
grants[id] = grant.copy(revoked = true, revokeReason = reason)
count++
}
}
count
}
suspend fun resumeAfterStop() = mutex.withLock {
// Stare granty pozostają unieważnione (podniesiony stopEpoch).
globalStopped = false
}
suspend fun clearAllOnProcessRestart() = mutex.withLock {
grants.clear()
stopEpoch += 1L
}
}
