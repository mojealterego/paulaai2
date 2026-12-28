package ai.mojealterego.newgpt.mobileagent.testing
import ai.mojealterego.newgpt.mobileagent.application.metrics.MobileAgentMetrics
import ai.mojealterego.newgpt.mobileagent.application.planning.MobileAgentPlanner
import ai.mojealterego.newgpt.mobileagent.application.runtime.MobileAgentRuntime
import ai.mojealterego.newgpt.mobileagent.application.runtime.PrepareOutcome
import ai.mojealterego.newgpt.mobileagent.application.scheduling.MobileAgentScheduler
import ai.mojealterego.newgpt.mobileagent.domain.model.AccessLevel
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
import ai.mojealterego.newgpt.mobileagent.domain.model.ErrorCode
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionResult
import ai.mojealterego.newgpt.mobileagent.domain.model.IdempotencyKey
import ai.mojealterego.newgpt.mobileagent.domain.model.InitiatorOrigin
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationId
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationState
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationStateMachine
import ai.mojealterego.newgpt.mobileagent.domain.model.PrincipalId
import ai.mojealterego.newgpt.mobileagent.domain.model.SideEffectClass
import ai.mojealterego.newgpt.mobileagent.domain.model.TaskDefinition
import ai.mojealterego.newgpt.mobileagent.domain.model.TaskId
import ai.mojealterego.newgpt.mobileagent.domain.model.TaskStep
import ai.mojealterego.newgpt.mobileagent.domain.model.TenantId
import ai.mojealterego.newgpt.mobileagent.domain.model.ThermalState
import ai.mojealterego.newgpt.mobileagent.domain.policy.GrantConsumptionResult
import ai.mojealterego.newgpt.mobileagent.domain.policy.MobileAgentPermissionBroker
import ai.mojealterego.newgpt.mobileagent.domain.policy.MobileAgentPolicy
import ai.mojealterego.newgpt.mobileagent.domain.runtime.MobileAgentCapabilityIds
import ai.mojealterego.newgpt.mobileagent.domain.runtime.StaticCapabilityRegistry
import ai.mojealterego.newgpt.mobileagent.domain.security.CanonicalHasher
import ai.mojealterego.newgpt.mobileagent.domain.security.SecretRedactor
import ai.mojealterego.newgpt.mobileagent.domain.security.StrictJsonSchemaValidator
import ai.mojealterego.newgpt.mobileagent.mcp.EgressCheckResult
import ai.mojealterego.newgpt.mobileagent.mcp.EgressSsrfGuard
import ai.mojealterego.newgpt.mobileagent.mcp.ElicitationFormRequest
import ai.mojealterego.newgpt.mobileagent.mcp.ElicitationUserAction
import ai.mojealterego.newgpt.mobileagent.mcp.McpBridgeResponse
<PARSED TEXT FOR PAGE: 152 / 164>
import ai.mojealterego.newgpt.mobileagent.mcp.McpMobileAgentBridge
import ai.mojealterego.newgpt.mobileagent.mcp.McpRequestMeta
import ai.mojealterego.newgpt.mobileagent.mcp.McpServerManifest
import ai.mojealterego.newgpt.mobileagent.mcp.McpSpecConstants
import ai.mojealterego.newgpt.mobileagent.mcp.McpTaskStatus
import ai.mojealterego.newgpt.mobileagent.mcp.McpToolCallEnvelope
import ai.mojealterego.newgpt.mobileagent.mcp.McpToolManifest
import kotlinx.coroutines.test.runTest
import java.net.InetAddress
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
class MobileAgentCoreContractAndAdversarialTest {
private data class Harness(
val clock: FakeClock,
val deviceA: FakeDevicePort,
val deviceB: FakeDevicePort,
val permissions: FakePermissionSnapshotPort,
val broker: MobileAgentPermissionBroker,
val store: InMemoryOperationStore,
val receipts: InMemoryReceiptSink,
val metrics: MobileAgentMetrics,
val runtime: MobileAgentRuntime
)
private fun createHarness(): Harness {
val clock = FakeClock()
val random = DeterministicRandom()
val permissions = FakePermissionSnapshotPort(clock)
val deviceA = FakeDevicePort(DeviceId.LOCAL_DEVICE, permissions, clock)
val deviceB = FakeDevicePort(DeviceId("device-b"), permissions, clock)
val registry = StaticCapabilityRegistry.defaultNewGptRegistry(clock.nowEpochMs(),
"TEST_SHA")
val validator = StrictJsonSchemaValidator()
val policy = MobileAgentPolicy(validator)
val broker = MobileAgentPermissionBroker(clock, random)
val store = InMemoryOperationStore()
val receipts = InMemoryReceiptSink()
val metrics = MobileAgentMetrics(clock)
val runtime = MobileAgentRuntime(
deviceAdapters = mapOf(DeviceId.LOCAL_DEVICE to deviceA, DeviceId("device-b")
to deviceB),
permissionSnapshotPort = permissions,
<PARSED TEXT FOR PAGE: 153 / 164>
registry = registry,
policy = policy,
permissionBroker = broker,
planner = MobileAgentPlanner(registry),
scheduler = MobileAgentScheduler(maxGlobalConcurrency = 4,
maxPerDeviceConcurrency = 1),
operationStore = store,
checkpointStore = store,
idempotencyLedger = store,
auditSink = store,
receiptSink = receipts,
metrics = metrics,
clock = clock,
random = random
)
return Harness(clock, deviceA, deviceB, permissions, broker, store, receipts, metrics,
runtime)
}
@Test
fun happyPathL0ProducesReceiptAuditAndMetrics() = runTest {
val h = createHarness()
assertNull(h.metrics.snapshot().operationLatency.p50Ms)
h.runtime.registerOrRefreshDevice(DeviceId.LOCAL_DEVICE)
val prep = h.runtime.prepareOperation(
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.DEVICE_INVENTORY_READ,
origin = InitiatorOrigin.LOCAL_USER,
principalId = PrincipalId("user:1"),
idempotencyKey = IdempotencyKey("k-l0-1")
)
val ready = assertIs<PrepareOutcome.ReadyWithoutConsent>(prep)
val exec = h.runtime.executeApprovedWithoutConsent(ready.intent.record.operationId)
assertIs<ExecutionResult.Succeeded>(exec)
assertNotNull(h.receipts.findByOperation(ready.intent.record.operationId))
assertEquals(1, h.deviceA.executionCount.get())
assertNotNull(h.metrics.snapshot().operationLatency.p95Ms)
}
@Test
fun l1RequiresJitConsentAndBlocksDuplicateIdempotencyKey() = runTest {
val h = createHarness()
h.runtime.registerOrRefreshDevice(DeviceId.LOCAL_DEVICE)
val prep = h.runtime.prepareOperation(
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.APP_LAUNCHER_OPEN,
argumentsJson = """{"packageName":"com.example.demo"}""",
origin = InitiatorOrigin.LOCAL_USER,
<PARSED TEXT FOR PAGE: 154 / 164>
principalId = PrincipalId("user:1"),
idempotencyKey = IdempotencyKey("k-l1-dup")
)
val waiting = assertIs<PrepareOutcome.WaitingForConsent>(prep)
assertFalse(waiting.prompt.defaultPreselected)
val dup = h.runtime.prepareOperation(
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.APP_LAUNCHER_OPEN,
argumentsJson = """{"packageName":"com.example.demo"}""",
origin = InitiatorOrigin.LOCAL_USER,
principalId = PrincipalId("user:1"),
idempotencyKey = IdempotencyKey("k-l1-dup")
)
assertIs<PrepareOutcome.Deduplicated>(dup)
val exec = h.runtime.approveAndExecute(waiting.intent.record.operationId,
PrincipalId("user:1"))
assertIs<ExecutionResult.Succeeded>(exec)
assertEquals(1, h.deviceA.executionCount.get())
}
@Test
fun l2AndL3AreRejectedDefaultDeny() = runTest {
val h = createHarness()
h.runtime.registerOrRefreshDevice(DeviceId.LOCAL_DEVICE)
for (cap in listOf(
MobileAgentCapabilityIds.ADB_SESSION_COMMAND,
MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC,
MobileAgentCapabilityIds.OS_DEPLOYMENT_APPLY,
MobileAgentCapabilityIds.UI_ACCESSIBILITY_ACTION,
MobileAgentCapabilityIds.OMNICORE_SERVICE_CALL
)) {
val outcome = h.runtime.prepareOperation(
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = cap,
origin = InitiatorOrigin.LOCAL_USER,
principalId = PrincipalId("user:1"),
idempotencyKey = IdempotencyKey("k-${cap.value}")
)
val rejected = assertIs<PrepareOutcome.Rejected>(outcome)
assertEquals(ErrorCode.UNSUPPORTED_CAPABILITY, rejected.errorCode)
}
assertEquals(0, h.deviceA.executionCount.get())
}
@Test
fun consentBrokerBlocksReplayArgTamperCrossDeviceAndExpiry() = runTest {
val h = createHarness()
val argsHash = CanonicalHasher.sha256Hex("""{"packageName":"com.example.a"}""")
<PARSED TEXT FOR PAGE: 155 / 164>
val otherArgsHash =
CanonicalHasher.sha256Hex("""{"packageName":"com.example.b"}""")
val grant = h.broker.issueGrant(
operationId = OperationId("op-1"),
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.APP_LAUNCHER_OPEN,
capabilityVersion = "1.0.0",
canonicalArgumentsHash = argsHash,
principalId = PrincipalId("user:1"),
ttlMs = 5_000L
).getOrThrow()
assertIs<GrantConsumptionResult.Denied>(
h.broker.consumeForDispatch(grant.grantId, grant.operationId, DeviceId("device-b"),
grant.capabilityId, "1.0.0", argsHash, false)
)
assertIs<GrantConsumptionResult.Denied>(
h.broker.consumeForDispatch(grant.grantId, grant.operationId,
DeviceId.LOCAL_DEVICE, grant.capabilityId, "1.0.0", otherArgsHash, false)
)
assertIs<GrantConsumptionResult.Granted>(
h.broker.consumeForDispatch(grant.grantId, grant.operationId,
DeviceId.LOCAL_DEVICE, grant.capabilityId, "1.0.0", argsHash, false)
)
assertIs<GrantConsumptionResult.Denied>(
h.broker.consumeForDispatch(grant.grantId, grant.operationId,
DeviceId.LOCAL_DEVICE, grant.capabilityId, "1.0.0", argsHash, false)
)
val expiring = h.broker.issueGrant(
operationId = OperationId("op-2"),
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.APP_LAUNCHER_OPEN,
capabilityVersion = "1.0.0",
canonicalArgumentsHash = argsHash,
principalId = PrincipalId("user:1"),
ttlMs = 2_000L
).getOrThrow()
h.clock.advanceMs(3_000L)
assertIs<GrantConsumptionResult.Denied>(
h.broker.consumeForDispatch(expiring.grantId, expiring.operationId,
DeviceId.LOCAL_DEVICE, expiring.capabilityId, "1.0.0", argsHash, false)
)
}
@Test
fun globalStopInvalidatesGrantsAndResumeDoesNotRestoreThem() = runTest {
val h = createHarness()
<PARSED TEXT FOR PAGE: 156 / 164>
val argsHash = CanonicalHasher.sha256Hex("{}")
val grant = h.broker.issueGrant(
operationId = OperationId("op-stop"),
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.APP_LAUNCHER_OPEN,
capabilityVersion = "1.0.0",
canonicalArgumentsHash = argsHash,
principalId = PrincipalId("user:1")
).getOrThrow()
h.runtime.triggerGlobalStop(PrincipalId("user:1"))
assertTrue(h.broker.isGlobalStopped())
h.runtime.resumeAfterGlobalStop(PrincipalId("user:1"))
assertFalse(h.broker.isGlobalStopped())
assertIs<GrantConsumptionResult.Denied>(
h.broker.consumeForDispatch(grant.grantId, grant.operationId,
DeviceId.LOCAL_DEVICE, grant.capabilityId, "1.0.0", argsHash, false)
)
}
@Test
fun disconnectAfterSideEffectBecomesUncertainAndRecoveryRequiresReconciliation() =
runTest {
val h = createHarness()
h.runtime.registerOrRefreshDevice(DeviceId.LOCAL_DEVICE)
h.deviceA.faultMode = FaultMode.DisconnectAfterSideEffect
val prep = h.runtime.prepareOperation(
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.APP_LAUNCHER_OPEN,
argumentsJson = """{"packageName":"com.example.demo"}""",
origin = InitiatorOrigin.LOCAL_USER,
principalId = PrincipalId("user:1"),
idempotencyKey = IdempotencyKey("k-disconnect")
)
val waiting = assertIs<PrepareOutcome.WaitingForConsent>(prep)
val exec = h.runtime.approveAndExecute(waiting.intent.record.operationId,
PrincipalId("user:1"))
assertIs<ExecutionResult.Uncertain>(exec)
assertNull(h.receipts.findByOperation(waiting.intent.record.operationId))
assertEquals(OperationState.UNCERTAIN,
h.store.findById(waiting.intent.record.operationId)?.state)
val recovery = h.runtime.recoverAfterProcessDeath()
assertTrue(waiting.intent.record.operationId in recovery.uncertainOperationIds)
assertEquals(OperationState.RECONCILIATION_REQUIRED,
h.store.findById(waiting.intent.record.operationId)?.state)
}
@Test
fun stateMachineForbidsSilentRetryFromFailedToRunning() {
<PARSED TEXT FOR PAGE: 157 / 164>
assertFalse(OperationStateMachine.canTransition(OperationState.FAILED,
OperationState.RUNNING))
assertTrue(OperationStateMachine.canTransition(OperationState.RUNNING,
OperationState.CANCEL_REQUESTED))
assertTrue(OperationStateMachine.canTransition(OperationState.CANCEL_REQUESTED,
OperationState.CANCELLED))
assertTrue(OperationStateMachine.canTransition(OperationState.UNCERTAIN,
OperationState.RECONCILIATION_REQUIRED))
}
@Test
fun plannerDetectsDagCycle() {
val h = createHarness()
val task = TaskDefinition(
taskId = TaskId("t-cycle"),
tenantId = TenantId.DEFAULT_LOCAL,
title = "Cykl",
origin = InitiatorOrigin.LOCAL_USER,
initiatingPrincipal = PrincipalId("user:1"),
createdAtEpochMs = h.clock.nowEpochMs(),
steps = listOf(
TaskStep("a", DeviceId.LOCAL_DEVICE,
MobileAgentCapabilityIds.DEVICE_INVENTORY_READ, "1.0.0", "{}", setOf("b")),
TaskStep("b", DeviceId.LOCAL_DEVICE,
MobileAgentCapabilityIds.DEVICE_HEALTH_READ, "1.0.0", "{}", setOf("a"))
)
)
assertTrue(h.runtime.planTask(task).isFailure)
}
@Test
fun packageInjectionAndThermalBlockAreDenied() = runTest {
val h = createHarness()
h.runtime.registerOrRefreshDevice(DeviceId.LOCAL_DEVICE)
val inj = h.runtime.prepareOperation(
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.APP_LAUNCHER_OPEN,
argumentsJson = """{"packageName":"com.app;rm -rf /"}""",
origin = InitiatorOrigin.LOCAL_USER,
principalId = PrincipalId("user:1"),
idempotencyKey = IdempotencyKey("k-inj")
)
assertEquals(ErrorCode.INVALID_ARGUMENT,
assertIs<PrepareOutcome.Rejected>(inj).errorCode)
h.deviceA.thermalState = ThermalState.SEVERE
h.runtime.registerOrRefreshDevice(DeviceId.LOCAL_DEVICE)
<PARSED TEXT FOR PAGE: 158 / 164>
val hot = h.runtime.prepareOperation(
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.APP_LAUNCHER_OPEN,
argumentsJson = """{"packageName":"com.example.demo"}""",
origin = InitiatorOrigin.LOCAL_USER,
principalId = PrincipalId("user:1"),
idempotencyKey = IdempotencyKey("k-hot")
)
assertEquals(ErrorCode.THERMAL_LIMIT,
assertIs<PrepareOutcome.Rejected>(hot).errorCode)
}
@Test
fun secretRedactorMasksSensitiveKeysTokensAndPreservesSha256() {
val fakeJwt =
"eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcDEF123456_sig"
val sha = "a".repeat(64)
val redacted = SecretRedactor.redactMap(
mapOf("api_key" to "super-secret-val", "note" to "Bearer $fakeJwt", "hash" to sha)
)
assertEquals("[REDACTED]", redacted["api_key"])
assertFalse(redacted["note"]!!.contains("eyJhbG"))
assertEquals(sha, redacted["hash"])
}
@Test
fun ssrfGuardBlocksPrivateLoopbackMetadataAndHttp() {
val guard = EgressSsrfGuard(
allowedHosts = setOf("api.example.com", "localhost"),
dnsResolver = { host ->
when (host) {
"api.example.com" -> arrayOf(InetAddress.getByName("93.184.216.34"))
else -> arrayOf(InetAddress.getByName("169.254.169.254"))
}
}
)
assertIs<EgressCheckResult.Allowed>(guard.validateUrl("https://api.example.com/
mcp"))
assertIs<EgressCheckResult.Blocked>(guard.validateUrl("http://api.example.com/
mcp"))
assertIs<EgressCheckResult.Blocked>(guard.validateUrl("https://localhost/mcp"))
assertIs<EgressCheckResult.Blocked>(guard.validateUrl("https://evil.example.com/
mcp"))
val rebindGuard = EgressSsrfGuard(
allowedHosts = setOf("api.example.com"),
dnsResolver = { arrayOf(InetAddress.getByName("10.0.0.5")) }
)
<PARSED TEXT FOR PAGE: 159 / 164>
assertIs<EgressCheckResult.Blocked>(rebindGuard.validateUrl("https://
api.example.com/mcp"))
}
@Test
fun mcpBridgeBlocksRemotePrivilegeAndEnforcesPollFencingAndMrtrFailClosed() =
runTest {
val h = createHarness()
val validator = StrictJsonSchemaValidator()
val server = McpServerManifest(
serverId = "srv-1",
owner = "test",
endpointUrl = "https://api.example.com/mcp",
protocolVersion = McpSpecConstants.PROTOCOL_VERSION,
authScheme = "oauth2.1-pkce",
serverCertPinSha256 = null,
dataClassification = "internal",
allowedHosts = setOf("api.example.com"),
timeoutMs = 5_000L,
maxConcurrency = 2,
sourceSha = "TEST_SHA",
enabled = true,
tools = listOf(
McpToolManifest(
toolId = "try_root",
version = "1.0.0",
description = "Próba eskalacji",
inputSchemaJson = """{"type":"object","additionalProperties":false}""",
outputSchemaJson = """{"type":"object"}""",
requiredScopes = emptySet(),
minimumAccessLevel = AccessLevel.L3_SYSTEM_CRITICAL,
consentRequired = true,
sideEffectClass = SideEffectClass.IRREVERSIBLE_SYSTEM,
timeoutMs = 5_000L,
mappedCapabilityId = MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC
)
)
)
val bridge = McpMobileAgentBridge(h.runtime, validator, h.clock, listOf(server))
val res = bridge.handleToolCall(
McpToolCallEnvelope(
callId = "call-1",
serverId = "srv-1",
toolId = "try_root",
targetDeviceId = DeviceId.LOCAL_DEVICE,
argumentsJson = "{}",
idempotencyKey = "idem-1",
meta = McpRequestMeta(callerPrincipal = "remote-agent")
<PARSED TEXT FOR PAGE: 160 / 164>
)
)
assertIs<McpBridgeResponse.Rejected>(res)
bridge.recordTaskPollMetadata("task-1", "srv-1", "call-1", "op-1", "local-device",
McpTaskStatus.working, 5_000L, 60_000L)
assertFalse(bridge.canPollTaskNow("task-1"))
h.clock.advanceMs(5_000L)
assertTrue(bridge.canPollTaskNow("task-1"))
val mrtr = bridge.handleMrtrInputRequired("call-1", "task-1", "srv-1", "{}")
assertEquals("WAITING_FOR_INPUT", mrtr.continuation.state)
val elicitation = bridge.validateElicitationResponse(
ElicitationFormRequest("req-1", "task-1", "srv-1", "Potwierdź",
"""{"type":"object","required":["ok"],"properties":{"ok":
{"type":"boolean"}},"additionalProperties":false}"""),
ElicitationUserAction.Accept("""{"ok":true}""", explicitlyConfirmedByUser = false)
)
assertIs<McpBridgeResponse.Rejected>(elicitation)
}
@Test
fun clockRollbackInvalidatesPermissionSnapshot() = runTest {
val h = createHarness()
h.runtime.registerOrRefreshDevice(DeviceId.LOCAL_DEVICE)
h.permissions.snapshotTimestampOverride = h.clock.nowEpochMs() + 5_000L
val prep = h.runtime.prepareOperation(
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.DEVICE_INVENTORY_READ,
origin = InitiatorOrigin.LOCAL_USER,
principalId = PrincipalId("user:1"),
idempotencyKey = IdempotencyKey("k-clock-skew")
)
assertEquals(ErrorCode.PERMISSION_DENIED,
assertIs<PrepareOutcome.Rejected>(prep).errorCode)
}
}
