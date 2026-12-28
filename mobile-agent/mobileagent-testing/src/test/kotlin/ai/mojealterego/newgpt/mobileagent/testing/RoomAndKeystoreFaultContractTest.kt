package ai.mojealterego.newgpt.mobileagent.testing
import ai.mojealterego.newgpt.mobileagent.domain.model.AuditEvent
import ai.mojealterego.newgpt.mobileagent.domain.model.AuditEventId
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
<PARSED TEXT FOR PAGE: 161 / 164>
import ai.mojealterego.newgpt.mobileagent.domain.model.IdempotencyKey
import ai.mojealterego.newgpt.mobileagent.domain.model.InitiatorOrigin
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationId
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationRecord
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationState
import ai.mojealterego.newgpt.mobileagent.domain.model.PrincipalId
import ai.mojealterego.newgpt.mobileagent.domain.model.SideEffectClass
import ai.mojealterego.newgpt.mobileagent.domain.model.TenantId
import ai.mojealterego.newgpt.mobileagent.domain.ports.EncryptionContext
import ai.mojealterego.newgpt.mobileagent.domain.runtime.MobileAgentCapabilityIds
import ai.mojealterego.newgpt.mobileagent.domain.security.CanonicalHasher
import kotlinx.coroutines.test.runTest
import javax.crypto.AEADBadTagException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue
class RoomAndKeystoreFaultContractTest {
@Test
fun aeadContextPreventsRowSwapAndDetectsKeyInvalidation() = runTest {
val crypto = FakeCryptoEnvelopePort()
val ctxRow1 = EncryptionContext("checkpoints", TenantId.DEFAULT_LOCAL,
DeviceId.LOCAL_DEVICE, "chk-1", 1, 1L)
val ctxRow2 = EncryptionContext("checkpoints", TenantId.DEFAULT_LOCAL,
DeviceId.LOCAL_DEVICE, "chk-2", 1, 1L)
val ct = crypto.encrypt("safe-meta".encodeToByteArray(), ctxRow1)
assertEquals("safe-meta", crypto.decrypt(ct, ctxRow1).decodeToString())
assertFailsWith<AEADBadTagException> {
crypto.decrypt(ct, ctxRow2)
}
crypto.keyInvalidated = true
assertFailsWith<IllegalStateException> {
crypto.decrypt(ct, ctxRow1)
}
}
@Test
fun staleWorkerWithOldFencingTokenCannotOverwriteNewLease() = runTest {
val store = InMemoryOperationStore()
val clock = FakeClock()
val opId = OperationId("op-fence")
val audit = AuditEvent(
eventId = AuditEventId("aud-1"),
tenantId = TenantId.DEFAULT_LOCAL,
timestampEpochMs = clock.nowEpochMs(),
actor = PrincipalId("w1"),
<PARSED TEXT FOR PAGE: 162 / 164>
origin = InitiatorOrigin.LOCAL_USER,
action = "DISPATCH_STARTED",
targetDeviceId = DeviceId.LOCAL_DEVICE,
targetCapabilityId = MobileAgentCapabilityIds.DEVICE_INVENTORY_READ,
correlationOperationId = opId,
policyDecision = "ALLOW",
policyReason = "test",
consentGrantId = null,
status = "RUNNING"
)
store.insert(
OperationRecord(
operationId = opId,
tenantId = TenantId.DEFAULT_LOCAL,
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.DEVICE_INVENTORY_READ,
capabilityVersion = "1.0.0",
canonicalArgumentsHash = CanonicalHasher.sha256Hex("{}"),
origin = InitiatorOrigin.LOCAL_USER,
initiatingPrincipal = PrincipalId("w1"),
createdAtEpochMs = clock.nowEpochMs(),
updatedAtEpochMs = clock.nowEpochMs(),
deadlineEpochMs = clock.nowEpochMs() + 10_000L,
state = OperationState.RUNNING,
idempotencyKey = IdempotencyKey("k-fence"),
sideEffectClass = SideEffectClass.NONE
),
audit
)
val lease1 = store.acquireLease(opId, "worker-1", clock.nowEpochMs(), 1_000L)
assertTrue(lease1.acquired)
clock.advanceMs(2_000L)
val lease2 = store.acquireLease(opId, "worker-2", clock.nowEpochMs(), 1_000L)
assertTrue(lease2.acquired)
assertTrue(lease2.fencingToken.value > lease1.fencingToken.value)
val staleWrite = store.releaseOrCompleteWithFence(
opId, lease1.fencingToken, OperationState.SUCCEEDED, null, null, "rcpt-stale",
clock.nowEpochMs(), audit
)
assertFalse(staleWrite)
val freshWrite = store.releaseOrCompleteWithFence(
opId, lease2.fencingToken, OperationState.SUCCEEDED, null, null, "rcpt-fresh",
clock.nowEpochMs(), audit
)
assertTrue(freshWrite)
}
}
<PARSED TEXT FOR PAGE: 163 / 164>
