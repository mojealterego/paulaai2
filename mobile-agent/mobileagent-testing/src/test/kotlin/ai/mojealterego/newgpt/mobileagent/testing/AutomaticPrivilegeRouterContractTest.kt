package ai.mojealterego.newgpt.mobileagent.testing

import ai.mojealterego.newgpt.mobileagent.application.privilege.AutomaticPrivilegeL2L3Adapter
import ai.mojealterego.newgpt.mobileagent.application.privilege.DefaultMobileAgentCommandResolver
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeChannel
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeCommand
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeCommandResolver
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeCommandTransport
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeProbeResult
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeTransportOutcome
import ai.mojealterego.newgpt.mobileagent.domain.model.AccessLevel
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityDescriptor
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityId
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityStatus
import ai.mojealterego.newgpt.mobileagent.domain.model.ConsentGrant
import ai.mojealterego.newgpt.mobileagent.domain.model.ConsentMode
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
import ai.mojealterego.newgpt.mobileagent.domain.model.ErrorCode
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionRequest
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionResult
import ai.mojealterego.newgpt.mobileagent.domain.model.GrantId
import ai.mojealterego.newgpt.mobileagent.domain.model.IdempotencyKey
import ai.mojealterego.newgpt.mobileagent.domain.model.IdempotencyMode
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationId
import ai.mojealterego.newgpt.mobileagent.domain.model.PermissionSnapshot
import ai.mojealterego.newgpt.mobileagent.domain.model.PrincipalId
import ai.mojealterego.newgpt.mobileagent.domain.model.RiskClass
import ai.mojealterego.newgpt.mobileagent.domain.model.SideEffectClass
import ai.mojealterego.newgpt.mobileagent.domain.model.TenantId
import ai.mojealterego.newgpt.mobileagent.domain.runtime.MobileAgentCapabilityIds
import ai.mojealterego.newgpt.mobileagent.domain.runtime.MobileAgentBuildFingerprint
import ai.mojealterego.newgpt.mobileagent.domain.security.CanonicalHasher
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertTrue

class AutomaticPrivilegeRouterContractTest {
    private val command = PrivilegeCommand("/system/bin/getprop", listOf("ro.build.version.release"), 2_000L)
    private val resolver = PrivilegeCommandResolver { Result.success(command) }

    @Test
    fun shellIsPreferredAndRootIsNotTouchedWhenShellSucceeds() = runTest {
        val shell = FakeTransport(PrivilegeChannel.SHELL, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Succeeded("15"))
        val root = FakeTransport(PrivilegeChannel.ROOT, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Succeeded("uid=0"))
        val fallbackCommand = PrivilegeCommandResolver {
            Result.success(PrivilegeCommand(
                "/system/bin/ls",
                listOf("-la", "/data/data"),
                2_000L,
                fallbackSafeOnPermissionDenied = true
            ))
        }
        val adapter = AutomaticPrivilegeL2L3Adapter(listOf(root, shell), fallbackCommand)
        val result = adapter.invoke(request(MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC, AccessLevel.L3_SYSTEM_CRITICAL, true))
        assertIs<ExecutionResult.Succeeded>(result)
        assertEquals(1, shell.executeCount)
        assertEquals(0, root.executeCount)
    }

    @Test
    fun rootIsSelectedAutomaticallyAfterShellPermissionDenial() = runTest {
        val shell = FakeTransport(PrivilegeChannel.SHELL, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.PermissionDenied("permission denied"))
        val root = FakeTransport(PrivilegeChannel.ROOT, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Succeeded("uid=0"))
        val fallbackResolver = PrivilegeCommandResolver {
            Result.success(PrivilegeCommand(
                "/system/bin/ls",
                listOf("-la", "/data/data"),
                2_000L,
                fallbackSafeOnPermissionDenied = true
            ))
        }
        val adapter = AutomaticPrivilegeL2L3Adapter(listOf(root, shell), fallbackResolver)
        val result = adapter.invoke(request(MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC, AccessLevel.L3_SYSTEM_CRITICAL, true))
        assertIs<ExecutionResult.Succeeded>(result)
        assertEquals(1, shell.executeCount)
        assertEquals(1, root.executeCount)
    }

    @Test
    fun uncertainSideEffectNeverTriggersRetryOnRoot() = runTest {
        val shell = FakeTransport(PrivilegeChannel.SHELL, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Uncertain(ErrorCode.TRANSPORT_TIMEOUT, "unknown outcome"))
        val root = FakeTransport(PrivilegeChannel.ROOT, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Succeeded("uid=0"))
        val result = router(shell, root).invoke(request(MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC, AccessLevel.L3_SYSTEM_CRITICAL, true))
        assertIs<ExecutionResult.Uncertain>(result)
        assertEquals(0, root.executeCount)
    }

    @Test
    fun l2CapabilityCannotSilentlyEscalateToRoot() = runTest {
        val shell = FakeTransport(PrivilegeChannel.SHELL, PrivilegeProbeResult.Unavailable("shell unavailable"),
            PrivilegeTransportOutcome.Succeeded("must not run"))
        val root = FakeTransport(PrivilegeChannel.ROOT, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Succeeded("uid=0"))
        val result = router(shell, root).invoke(request(MobileAgentCapabilityIds.LOCAL_SHELL_COMMAND, AccessLevel.L2_PRIVILEGED, false))
        assertIs<ExecutionResult.Unsupported>(result)
        assertEquals(0, root.executeCount)
    }

    @Test
    fun adbSessionCapabilityRemainsDisabledUntilPairingTransportExists() = runTest {
        val shell = FakeTransport(PrivilegeChannel.SHELL, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Succeeded("must not run"))
        val root = FakeTransport(PrivilegeChannel.ROOT, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Succeeded("must not run"))
        val result = AutomaticPrivilegeL2L3Adapter(listOf(shell, root), resolver).invoke(
            request(MobileAgentCapabilityIds.ADB_SESSION_COMMAND, AccessLevel.L2_PRIVILEGED, false)
        )
        assertIs<ExecutionResult.Unsupported>(result)
        assertEquals(0, shell.executeCount)
        assertEquals(0, root.executeCount)
    }

    @Test
    fun nonFallbackSafeCommandStopsOnShellPermissionDenial() = runTest {
        val shell = FakeTransport(PrivilegeChannel.SHELL, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.PermissionDenied("permission denied"))
        val root = FakeTransport(PrivilegeChannel.ROOT, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Succeeded("must not run"))
        val adapter = AutomaticPrivilegeL2L3Adapter(listOf(shell, root), resolver)
        val result = adapter.invoke(request(
            MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC,
            AccessLevel.L3_SYSTEM_CRITICAL,
            true
        ))
        assertIs<ExecutionResult.Failed>(result)
        assertEquals(ErrorCode.PERMISSION_DENIED, (result as ExecutionResult.Failed).errorCode)
        assertEquals(0, root.executeCount)
    }

    @Test
    fun l3RequiresSecondPlatformGateBeforeAnyTransportRuns() = runTest {
        val shell = FakeTransport(PrivilegeChannel.SHELL, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Succeeded("must not run"))
        val root = FakeTransport(PrivilegeChannel.ROOT, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Succeeded("must not run"))
        val result = router(shell, root).invoke(request(MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC, AccessLevel.L3_SYSTEM_CRITICAL, false))
        assertIs<ExecutionResult.Failed>(result)
        assertEquals(ErrorCode.PERMISSION_DENIED, (result as ExecutionResult.Failed).errorCode)
        assertEquals(0, shell.executeCount)
        assertEquals(0, root.executeCount)
    }

    @Test
    fun commandResolverFailureDoesNotReachTransport() = runTest {
        val shell = FakeTransport(PrivilegeChannel.SHELL, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Succeeded("must not run"))
        val adapter = AutomaticPrivilegeL2L3Adapter(listOf(shell),
            PrivilegeCommandResolver { Result.failure(IllegalArgumentException("bad command id")) })
        val result = adapter.invoke(request(MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC, AccessLevel.L3_SYSTEM_CRITICAL, true))
        assertIs<ExecutionResult.Failed>(result)
        assertEquals(0, shell.executeCount)
    }

    @Test
    fun nonAllowlistedExecutableIsRejectedBeforeTransport() = runTest {
        val shell = FakeTransport(PrivilegeChannel.SHELL, PrivilegeProbeResult.Available,
            PrivilegeTransportOutcome.Succeeded("must not run"))
        val adapter = AutomaticPrivilegeL2L3Adapter(listOf(shell),
            PrivilegeCommandResolver { Result.success(PrivilegeCommand("/system/bin/sh", listOf("-c", "id"), 1000L)) })
        val result = adapter.invoke(request(MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC, AccessLevel.L3_SYSTEM_CRITICAL, true))
        assertIs<ExecutionResult.Failed>(result)
        assertEquals(ErrorCode.SECURITY_VIOLATION, (result as ExecutionResult.Failed).errorCode)
        assertEquals(0, shell.executeCount)
    }


    @Test
    fun defaultResolverMapsAndroidReleaseToFixedArgv() {
        val input = request(
            MobileAgentCapabilityIds.LOCAL_SHELL_COMMAND,
            AccessLevel.L2_PRIVILEGED,
            false,
            argumentsJson = """{"commandId":"android.release"}"""
        )
        val resolved = DefaultMobileAgentCommandResolver().resolve(input).getOrThrow()
        assertEquals("/system/bin/getprop", resolved.executable)
        assertEquals(listOf("ro.build.version.release"), resolved.arguments)
    }

    @Test
    fun defaultResolverRejectsUnknownCommandId() {
        val input = request(
            MobileAgentCapabilityIds.LOCAL_SHELL_COMMAND,
            AccessLevel.L2_PRIVILEGED,
            false,
            argumentsJson = """{"commandId":"custom.shell","command":"/system/bin/sh -c id"}"""
        )
        assertIs<IllegalArgumentException>(DefaultMobileAgentCommandResolver().resolve(input).exceptionOrNull())
    }

    @Test
    fun rootAppDataCommandIsMarkedSafeForPermissionFallback() {
        val input = request(
            MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC,
            AccessLevel.L3_SYSTEM_CRITICAL,
            true,
            argumentsJson = """{"commandId":"root.app-data.list"}"""
        )
        val resolved = DefaultMobileAgentCommandResolver().resolve(input).getOrThrow()
        assertEquals(true, resolved.fallbackSafeOnPermissionDenied)
    }

    @Test
    fun rootAppDataCommandRequiresL3Capability() {
        val input = request(
            MobileAgentCapabilityIds.LOCAL_SHELL_COMMAND,
            AccessLevel.L2_PRIVILEGED,
            false,
            argumentsJson = """{"commandId":"root.app-data.list"}"""
        )
        assertIs<IllegalArgumentException>(DefaultMobileAgentCommandResolver().resolve(input).exceptionOrNull())
    }

    @Test
    fun implementationFingerprintIsPinnedSha256() {
        assertEquals(64, MobileAgentBuildFingerprint.SHA256.length)
        assertTrue(MobileAgentBuildFingerprint.SHA256.all { it in "0123456789abcdef" })
    }

    private fun router(shell: FakeTransport, root: FakeTransport) =
        AutomaticPrivilegeL2L3Adapter(listOf(root, shell), resolver)

    private fun request(
        capabilityId: CapabilityId,
        level: AccessLevel,
        secondGate: Boolean,
        argumentsJson: String = """{"commandId":"identity"}"""
    ): ExecutionRequest {
        val operationId = OperationId("op-router")
        val deviceId = DeviceId.LOCAL_DEVICE
        val args = argumentsJson
        val hash = CanonicalHasher.sha256Hex(args)
        val isRoot = level == AccessLevel.L3_SYSTEM_CRITICAL
        val capability = CapabilityDescriptor(
            id = capabilityId, version = "1.0.0", title = "Router test", description = "Contract test",
            maId = if (isRoot) "MA-06" else "MA-04", accessLevel = level,
            inputSchemaJson = """{"type":"object"}""", outputSchemaJson = """{"type":"object"}""",
            requiredPermissions = emptySet(), requiredSpecialServices = emptySet(), preconditions = emptyList(),
            riskClass = if (isRoot) RiskClass.CRITICAL else RiskClass.HIGH,
            sideEffectClass = if (isRoot) SideEffectClass.IRREVERSIBLE_SYSTEM else SideEffectClass.DESTRUCTIVE,
            destructive = true, consentMode = if (isRoot) ConsentMode.DUAL_GATE_L3 else ConsentMode.PER_OPERATION_JIT,
            timeoutMs = 5_000L, idempotencyMode = IdempotencyMode.NON_IDEMPOTENT_RECONCILABLE,
            minApiLevel = 26, maxApiLevel = null, platformAdapterId = "test-router",
            executableInCurrentBuild = true, status = CapabilityStatus.EXECUTABLE, statusReason = "test",
            statusChangedAtEpochMs = 1000L, evidenceRef = "test", implementationSha = "test",
            allowRemoteOrigin = false
        )
        val grant = ConsentGrant(
            grantId = GrantId("grant-router"), operationId = operationId, deviceId = deviceId,
            capabilityId = capabilityId, capabilityVersion = capability.version, canonicalArgumentsHash = hash,
            principalId = PrincipalId("user:test"), issuedAtEpochMs = 0L, expiresAtEpochMs = 60_000L,
            maxUsageCount = 1, usedCount = 1, singleUse = true, revoked = false,
            secondPlatformGateConfirmed = secondGate, stopEpochAtIssue = 0L
        )
        return ExecutionRequest(
            operationId = operationId, tenantId = TenantId.DEFAULT_LOCAL, deviceId = deviceId,
            capability = capability, canonicalArgumentsJson = args, canonicalArgumentsHash = hash,
            idempotencyKey = IdempotencyKey("idem-router"), grant = grant, timeoutMs = 5_000L,
            permissionSnapshot = PermissionSnapshot(
                deviceId = deviceId, capturedAtEpochMs = 1_000L, grantedPermissions = emptySet(),
                deniedPermissions = emptySet(), specialServicesActive = emptySet(), source = "test"
            )
        )
    }

    private class FakeTransport(
        override val channel: PrivilegeChannel,
        private val probeResult: PrivilegeProbeResult,
        private val executeResult: PrivilegeTransportOutcome
    ) : PrivilegeCommandTransport {
        var executeCount = 0
            private set
        override suspend fun probe() = probeResult
        override suspend fun execute(command: PrivilegedCommand): PrivilegeTransportOutcome {
            executeCount += 1
            return executeResult
        }
    }
}
