package ai.mojealterego.newgpt.mobileagent.data.db
import androidx.room3.Entity
import androidx.room3.Index
import androidx.room3.PrimaryKey
@Entity(tableName = "devices", indices = [Index("tenantId")])
data class DeviceEntity(
@PrimaryKey val deviceId: String,
val tenantId: String,
val platform: String,
val manufacturer: String,
val model: String,
val product: String,
val minimalFingerprintHash: String,
val apiLevel: Int?,
val buildId: String,
val securityPatchLevel: String?,
val supportedAbisCsv: String,
val cpuCores: Int?,
val totalRamBytes: Long?,
val availableRamBytes: Long?,
val freeStorageBytes: Long?,
val thermalState: String,
val batteryPercent: Int?,
val isCharging: Boolean?,
<PARSED TEXT FOR PAGE: 84 / 164>
val connectionState: String,
val transport: String,
val provenanceSource: String,
val lastSeenAtEpochMs: Long,
val lastHealthCheckAtEpochMs: Long?,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "device_capabilities", primaryKeys = ["deviceId", "capabilityId",
"version"])
data class DeviceCapabilityEntity(
val tenantId: String,
val deviceId: String,
val capabilityId: String,
val version: String,
val accessLevel: String,
val status: String,
val statusReason: String,
val executableInCurrentBuild: Boolean,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "device_permissions", primaryKeys = ["deviceId", "permissionName"])
data class DevicePermissionEntity(
val tenantId: String,
val deviceId: String,
val permissionName: String,
val granted: Boolean,
val source: String,
val capturedAtEpochMs: Long,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(
tableName = "operations",
indices = [
Index(value = ["tenantId", "deviceId", "idempotencyKey"], unique = true),
Index(value = ["state"]),
Index(value = ["deviceId", "updatedAtEpochMs"])
]
)
data class OperationEntity(
<PARSED TEXT FOR PAGE: 85 / 164>
@PrimaryKey val operationId: String,
val tenantId: String,
val deviceId: String,
val taskId: String?,
val parentOperationId: String?,
val capabilityId: String,
val capabilityVersion: String,
val canonicalArgumentsHash: String,
val origin: String,
val initiatingPrincipal: String,
val deadlineEpochMs: Long,
val startedAtEpochMs: Long?,
val finishedAtEpochMs: Long?,
val state: String,
val consentGrantId: String?,
val idempotencyKey: String,
val sideEffectClass: String,
val checkpointId: String?,
val resultRef: String?,
val errorCode: String?,
val errorMessageRedacted: String?,
val revision: Long,
val leaseOwner: String?,
val leaseExpiresAtEpochMs: Long?,
val fencingToken: Long,
val priority: Int,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "operation_events", indices = [Index("operationId"),
Index("timestampEpochMs")])
data class OperationEventEntity(
@PrimaryKey val eventId: String,
val tenantId: String,
val deviceId: String?,
val operationId: String?,
val actor: String,
val origin: String,
val action: String,
val capabilityId: String?,
val policyDecision: String,
val policyReason: String,
val consentGrantId: String?,
val status: String,
val errorCode: String?,
val redactedDetailsJson: String,
<PARSED TEXT FOR PAGE: 86 / 164>
val timestampEpochMs: Long,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "tasks", indices = [Index("tenantId"), Index("status")])
data class TaskEntity(
@PrimaryKey val taskId: String,
val tenantId: String,
val deviceId: String,
val title: String,
val origin: String,
val initiatingPrincipal: String,
val status: String,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "task_steps", primaryKeys = ["taskId", "stepId"])
data class TaskStepEntity(
val tenantId: String,
val deviceId: String,
val taskId: String,
val stepId: String,
val capabilityId: String,
val capabilityVersion: String,
val dependsOnCsv: String,
val status: String,
val operationId: String?,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "checkpoints", indices = [Index("operationId"), Index("taskId")])
data class CheckpointEntity(
@PrimaryKey val checkpointId: String,
val tenantId: String,
val taskId: String?,
val operationId: String,
val deviceId: String,
val version: Int,
val revision: Long,
val completedStepIdsCsv: String,
val payloadHash: String,
val encryptedMetadata: ByteArray,
<PARSED TEXT FOR PAGE: 87 / 164>
val idempotencyKey: String,
val artifactRef: String?,
val stateSnapshot: String,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(
tableName = "idempotency_ledger",
indices = [Index(value = ["tenantId", "deviceId", "idempotencyKey"], unique = true)]
)
data class IdempotencyLedgerEntity(
@PrimaryKey(autoGenerate = true) val rowId: Long = 0L,
val tenantId: String,
val deviceId: String,
val idempotencyKey: String,
val operationId: String,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "receipts", indices = [Index(value = ["operationId"], unique = true)])
data class ReceiptEntity(
@PrimaryKey val receiptId: String,
val tenantId: String,
val operationId: String,
val deviceId: String,
val capabilityId: String,
val capabilityVersion: String,
val requestHash: String,
val resultHash: String,
val timestampEpochMs: Long,
val sourceAdapterId: String,
val finalState: String,
val errorCode: String?,
val externallySigned: Boolean,
val signatureRef: String?,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "consent_audit", indices = [Index("operationId"), Index("deviceId")])
data class ConsentAuditEntity(
@PrimaryKey val consentAuditId: String,
val tenantId: String,
<PARSED TEXT FOR PAGE: 88 / 164>
val grantId: String?,
val operationId: String,
val deviceId: String,
val capabilityId: String,
val canonicalArgumentsHash: String,
val principalId: String,
val decision: String,
val reason: String,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "security_events", indices = [Index("severity"),
Index("timestampEpochMs")])
data class SecurityEventEntity(
@PrimaryKey val securityEventId: String,
val tenantId: String,
val deviceId: String?,
val severity: String,
val category: String,
val policyReason: String,
val redactedSummary: String,
val timestampEpochMs: Long,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "transport_sessions", indices = [Index("deviceId")])
data class TransportSessionEntity(
@PrimaryKey val sessionId: String,
val tenantId: String,
val deviceId: String,
val transportType: String,
val peerIdentity: String?,
val state: String,
val lastHeartbeatEpochMs: Long?,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "adapter_health", primaryKeys = ["adapterId", "deviceId"])
data class AdapterHealthEntity(
val tenantId: String,
val adapterId: String,
val deviceId: String,
<PARSED TEXT FOR PAGE: 89 / 164>
val healthState: String,
val lastErrorCode: String?,
val lastCheckEpochMs: Long,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "artifact_manifests", indices = [Index("sha256Hex")])
data class ArtifactManifestEntity(
@PrimaryKey val artifactId: String,
val tenantId: String,
val deviceId: String?,
val version: String,
val sha256Hex: String,
val provenanceSource: String,
val signatureVerified: Boolean,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "firmware_analysis", indices = [Index("deviceId"), Index("artifactId")])
data class FirmwareAnalysisEntity(
@PrimaryKey val analysisId: String,
val tenantId: String,
val deviceId: String,
val artifactId: String,
val modelVariant: String,
val avbState: String,
val bootloaderState: String,
val compatibilityVerdict: String,
val antiRollbackIndex: Long?,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
@Entity(tableName = "metrics_rollups", indices = [Index("metricSource"),
Index("windowEndEpochMs")])
data class MetricsRollupEntity(
@PrimaryKey val rollupId: String,
val tenantId: String,
val deviceId: String?,
val metricSource: String,
val unit: String,
val sampleCount: Int,
val p50Ms: Long?,
<PARSED TEXT FOR PAGE: 90 / 164>
val p95Ms: Long?,
val p99Ms: Long?,
val windowStartEpochMs: Long,
val windowEndEpochMs: Long,
val createdAtEpochMs: Long,
val updatedAtEpochMs: Long,
val schemaVersion: Int = 1
)
