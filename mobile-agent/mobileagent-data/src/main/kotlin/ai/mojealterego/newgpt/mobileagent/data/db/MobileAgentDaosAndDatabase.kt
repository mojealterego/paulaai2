package ai.mojealterego.newgpt.mobileagent.data.db
import androidx.room3.Dao
import androidx.room3.Database
import androidx.room3.Insert
import androidx.room3.OnConflictStrategy
import androidx.room3.Query
import androidx.room3.RoomDatabase
import androidx.room3.Transaction
import androidx.room3.migration.Migration
import androidx.sqlite.SQLiteConnection
import androidx.sqlite.execSQL
@Dao
interface OperationDao {
@Insert(onConflict = OnConflictStrategy.ABORT)
suspend fun insertOperation(entity: OperationEntity)
@Insert(onConflict = OnConflictStrategy.ABORT)
suspend fun insertEvent(entity: OperationEventEntity)
@Transaction
suspend fun insertOperationWithEvent(op: OperationEntity, event: OperationEventEntity) {
insertOperation(op)
insertEvent(event)
}
@Query("SELECT * FROM operations WHERE operationId = :operationId LIMIT 1")
suspend fun findById(operationId: String): OperationEntity?
@Query("SELECT * FROM operations WHERE state IN (:states) ORDER BY priority DESC, createdAtEpochMs ASC")
suspend fun listByStates(states: List<String>): List<OperationEntity>
<PARSED TEXT FOR PAGE: 91 / 164>
@Query("SELECT * FROM operations ORDER BY updatedAtEpochMs DESC LIMIT :limit")
suspend fun listRecent(limit: Int): List<OperationEntity>
@Query(
"""
UPDATE operations
SET state = :targetState,
consentGrantId = COALESCE(:consentGrantId, consentGrantId),
errorCode = :errorCode,
errorMessageRedacted = :errorMessageRedacted,
resultRef = COALESCE(:resultRef, resultRef),
startedAtEpochMs = COALESCE(:startedAtEpochMs, startedAtEpochMs),
finishedAtEpochMs = COALESCE(:finishedAtEpochMs, finishedAtEpochMs),
revision = revision + 1,
updatedAtEpochMs = :updatedAtEpochMs
WHERE operationId = :operationId AND revision = :expectedRevision
"""
)
suspend fun updateStateCas(
operationId: String,
expectedRevision: Long,
targetState: String,
consentGrantId: String?,
errorCode: String?,
errorMessageRedacted: String?,
resultRef: String?,
startedAtEpochMs: Long?,
finishedAtEpochMs: Long?,
updatedAtEpochMs: Long
): Int
@Transaction
suspend fun transitionWithEvent(
operationId: String,
expectedRevision: Long,
targetState: String,
consentGrantId: String?,
errorCode: String?,
errorMessageRedacted: String?,
resultRef: String?,
startedAtEpochMs: Long?,
finishedAtEpochMs: Long?,
updatedAtEpochMs: Long,
event: OperationEventEntity
): Boolean {
val rows = updateStateCas(
operationId = operationId,
<PARSED TEXT FOR PAGE: 92 / 164>
expectedRevision = expectedRevision,
targetState = targetState,
consentGrantId = consentGrantId,
errorCode = errorCode,
errorMessageRedacted = errorMessageRedacted,
resultRef = resultRef,
startedAtEpochMs = startedAtEpochMs,
finishedAtEpochMs = finishedAtEpochMs,
updatedAtEpochMs = updatedAtEpochMs
)
if (rows == 1) {
insertEvent(event)
return true
}
return false
}
@Query(
"""
UPDATE operations
SET leaseOwner = :workerId,
leaseExpiresAtEpochMs = :leaseExpiresAt,
fencingToken = fencingToken + 1,
revision = revision + 1,
updatedAtEpochMs = :nowEpochMs
WHERE operationId = :operationId
AND (leaseOwner IS NULL OR leaseExpiresAtEpochMs IS NULL OR
leaseExpiresAtEpochMs < :nowEpochMs)
"""
)
suspend fun acquireLeaseCas(
operationId: String,
workerId: String,
nowEpochMs: Long,
leaseExpiresAt: Long
): Int
@Query(
"""
UPDATE operations
SET state = :targetState,
errorCode = :errorCode,
errorMessageRedacted = :errorMessageRedacted,
resultRef = COALESCE(:resultRef, resultRef),
finishedAtEpochMs = COALESCE(:finishedAtEpochMs, finishedAtEpochMs),
leaseOwner = NULL,
leaseExpiresAtEpochMs = NULL,
revision = revision + 1,
<PARSED TEXT FOR PAGE: 93 / 164>
updatedAtEpochMs = :updatedAtEpochMs
WHERE operationId = :operationId AND fencingToken = :fencingToken
"""
)
suspend fun completeWithFence(
operationId: String,
fencingToken: Long,
targetState: String,
errorCode: String?,
errorMessageRedacted: String?,
resultRef: String?,
finishedAtEpochMs: Long?,
updatedAtEpochMs: Long
): Int
@Transaction
suspend fun completeWithFenceAndEvent(
operationId: String,
fencingToken: Long,
targetState: String,
errorCode: String?,
errorMessageRedacted: String?,
resultRef: String?,
finishedAtEpochMs: Long?,
updatedAtEpochMs: Long,
event: OperationEventEntity
): Boolean {
val rows = completeWithFence(
operationId = operationId,
fencingToken = fencingToken,
targetState = targetState,
errorCode = errorCode,
errorMessageRedacted = errorMessageRedacted,
resultRef = resultRef,
finishedAtEpochMs = finishedAtEpochMs,
updatedAtEpochMs = updatedAtEpochMs
)
if (rows == 1) {
insertEvent(event)
return true
}
return false
}
@Query("SELECT * FROM operation_events ORDER BY timestampEpochMs DESC LIMIT :limit")
suspend fun listRecentEvents(limit: Int): List<OperationEventEntity>
<PARSED TEXT FOR PAGE: 94 / 164>
// Retencja obejmuje metryki; operation_events i consent_audit nie są kasowane.
@Query("DELETE FROM metrics_rollups WHERE windowEndEpochMs < :cutoffEpochMs")
suspend fun pruneOldMetrics(cutoffEpochMs: Long): Int
}
@Dao
interface IdempotencyDao {
@Query(
"SELECT operationId FROM idempotency_ledger WHERE tenantId = :tenantId AND deviceId = :deviceId AND idempotencyKey = :key LIMIT 1"
)
suspend fun findOperationId(tenantId: String, deviceId: String, key: String): String?
@Insert(onConflict = OnConflictStrategy.IGNORE)
suspend fun insertIgnore(entity: IdempotencyLedgerEntity): Long
}
@Dao
interface CheckpointDao {
@Insert(onConflict = OnConflictStrategy.REPLACE)
suspend fun upsert(entity: CheckpointEntity)
@Query("SELECT * FROM checkpoints WHERE operationId = :operationId ORDER BY revision DESC LIMIT 1")
suspend fun findLatest(operationId: String): CheckpointEntity?
}
@Dao
interface ReceiptDao {
@Insert(onConflict = OnConflictStrategy.ABORT)
suspend fun insert(entity: ReceiptEntity)
@Query("SELECT * FROM receipts WHERE operationId = :operationId LIMIT 1")
suspend fun findByOperation(operationId: String): ReceiptEntity?
@Query("SELECT * FROM receipts ORDER BY timestampEpochMs DESC LIMIT :limit")
suspend fun listRecent(limit: Int): List<ReceiptEntity>
}
@Database(
entities = [
DeviceEntity::class,
DeviceCapabilityEntity::class,
DevicePermissionEntity::class,
OperationEntity::class,
OperationEventEntity::class,
TaskEntity::class,
<PARSED TEXT FOR PAGE: 95 / 164>
TaskStepEntity::class,
CheckpointEntity::class,
IdempotencyLedgerEntity::class,
ReceiptEntity::class,
ConsentAuditEntity::class,
SecurityEventEntity::class,
TransportSessionEntity::class,
AdapterHealthEntity::class,
ArtifactManifestEntity::class,
FirmwareAnalysisEntity::class,
MetricsRollupEntity::class
],
version = 1,
exportSchema = true
)
abstract class MobileAgentDatabase : RoomDatabase() {
abstract fun operationDao(): OperationDao
abstract fun idempotencyDao(): IdempotencyDao
abstract fun checkpointDao(): CheckpointDao
abstract fun receiptDao(): ReceiptDao
companion object {
// Wzorzec migracji Room 3.0 oparty o androidx.sqlite.SQLiteConnection.
// Room 3 migration callback is suspending and uses the SQLiteDriver connection API.
val MIGRATION_1_TO_2_TEMPLATE = object : Migration(1, 2) {
override suspend fun migrate(connection: SQLiteConnection) {
connection.execSQL(
"CREATE INDEX IF NOT EXISTS index_operations_device_state ON operations(deviceId, state)"
)
}
}
}
}
