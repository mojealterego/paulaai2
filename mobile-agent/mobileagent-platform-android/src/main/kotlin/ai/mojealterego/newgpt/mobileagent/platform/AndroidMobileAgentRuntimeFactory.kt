package ai.mojealterego.newgpt.mobileagent.platform

import android.content.Context
import ai.mojealterego.newgpt.mobileagent.application.metrics.MobileAgentMetrics
import ai.mojealterego.newgpt.mobileagent.application.planning.MobileAgentPlanner
import ai.mojealterego.newgpt.mobileagent.application.privilege.DefaultMobileAgentCommandResolver
import ai.mojealterego.newgpt.mobileagent.application.runtime.MobileAgentRuntime
import ai.mojealterego.newgpt.mobileagent.application.scheduling.MobileAgentScheduler
import ai.mojealterego.newgpt.mobileagent.data.crypto.AndroidKeystoreTinkEnvelope
import ai.mojealterego.newgpt.mobileagent.data.db.MobileAgentDatabase
import ai.mojealterego.newgpt.mobileagent.data.db.MobileAgentDatabaseFactory
import ai.mojealterego.newgpt.mobileagent.data.store.RoomIdempotencyLedger
import ai.mojealterego.newgpt.mobileagent.data.store.RoomMobileAgentCheckpointStore
import ai.mojealterego.newgpt.mobileagent.data.store.RoomMobileAgentOperationStore
import ai.mojealterego.newgpt.mobileagent.data.store.RoomReceiptSink
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
import ai.mojealterego.newgpt.mobileagent.domain.policy.MobileAgentPermissionBroker
import ai.mojealterego.newgpt.mobileagent.domain.policy.MobileAgentPolicy
import ai.mojealterego.newgpt.mobileagent.domain.runtime.MobileAgentCapabilityIds
import ai.mojealterego.newgpt.mobileagent.domain.runtime.MobileAgentBuildFingerprint
import ai.mojealterego.newgpt.mobileagent.domain.runtime.StaticCapabilityRegistry
import ai.mojealterego.newgpt.mobileagent.domain.security.StrictJsonSchemaValidator

data class AndroidMobileAgentRuntimeGraph(
    val runtime: MobileAgentRuntime,
    val database: MobileAgentDatabase
) : AutoCloseable {
    suspend fun initialize() {
        runtime.recoverAfterProcessDeath()
        runtime.registerOrRefreshDevice(DeviceId.LOCAL_DEVICE).getOrThrow()
    }

    override fun close() {
        database.close()
    }
}

/**
 * Composition root for the Android host. L2/L3 are advertised only because the
 * automatic local Shell/Root transport adapters are installed in the device port.
 * The command catalogue remains fixed; no chat-provided shell text is executed.
 */
object AndroidMobileAgentRuntimeFactory {
    fun create(context: Context): AndroidMobileAgentRuntimeGraph {
        val appContext = context.applicationContext
        val clock = AndroidClockPort()
        val random = JvmSecureRandomPort()
        val executablePrivilegeCapabilities = setOf(
            MobileAgentCapabilityIds.LOCAL_SHELL_COMMAND,
            MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC
        )
        val registry = StaticCapabilityRegistry.defaultNewGptRegistry(
            nowEpochMs = clock.nowEpochMs(),
            implementationSha = MobileAgentBuildFingerprint.SHA256,
            executablePrivilegeCapabilities = executablePrivilegeCapabilities
        )
        val database = MobileAgentDatabaseFactory.create(appContext)
        val permissionSnapshotPort = AndroidPermissionSnapshotPort(appContext, clock)
        val operationStore = RoomMobileAgentOperationStore(database)
        val crypto = AndroidKeystoreTinkEnvelope(appContext)
        val deviceAdapter = MobileAgentDeviceAdapter(
            context = appContext,
            permissionSnapshotPort = permissionSnapshotPort,
            registry = registry,
            clock = clock,
            l2l3Adapters = DefaultAutomaticPrivilegeAdapters.create(DefaultMobileAgentCommandResolver())
        )
        val runtime = MobileAgentRuntime(
            deviceAdapters = mapOf(DeviceId.LOCAL_DEVICE to deviceAdapter),
            permissionSnapshotPort = permissionSnapshotPort,
            registry = registry,
            policy = MobileAgentPolicy(StrictJsonSchemaValidator()),
            permissionBroker = MobileAgentPermissionBroker(clock, random),
            planner = MobileAgentPlanner(registry),
            scheduler = MobileAgentScheduler(),
            operationStore = operationStore,
            checkpointStore = RoomMobileAgentCheckpointStore(database, crypto),
            idempotencyLedger = RoomIdempotencyLedger(database),
            auditSink = operationStore,
            receiptSink = RoomReceiptSink(database),
            metrics = MobileAgentMetrics(clock),
            clock = clock,
            random = random
        )
        return AndroidMobileAgentRuntimeGraph(runtime, database)
    }
}
