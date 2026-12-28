package ai.mojealterego.newgpt.mobileagent.application.scheduling
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationId
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
<PARSED TEXT FOR PAGE: 55 / 164>
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
data class ScheduledPermit(
val operationId: OperationId,
val deviceId: DeviceId,
val priority: Int,
val deadlineEpochMs: Long
)
class MobileAgentScheduler(
private val maxGlobalConcurrency: Int = 4,
private val maxPerDeviceConcurrency: Int = 1
) {
private val mutex = Mutex()
private val activeOperations = HashSet<OperationId>()
private val activePerDevice = HashMap<DeviceId, Int>()
private val activeJobs = HashMap<OperationId, Job>()
suspend fun tryAcquireSlot(permit: ScheduledPermit, nowEpochMs: Long): Boolean =
mutex.withLock {
if (nowEpochMs > permit.deadlineEpochMs) return false
if (activeOperations.contains(permit.operationId)) return false
if (activeOperations.size >= maxGlobalConcurrency) return false
val deviceLoad = activePerDevice[permit.deviceId] ?: 0
if (deviceLoad >= maxPerDeviceConcurrency) return false
activeOperations.add(permit.operationId)
activePerDevice[permit.deviceId] = deviceLoad + 1
true
}
suspend fun registerJob(operationId: OperationId, job: Job) = mutex.withLock {
activeJobs[operationId] = job
}
suspend fun releaseSlot(operationId: OperationId, deviceId: DeviceId) = mutex.withLock {
if (activeOperations.remove(operationId)) {
activeJobs.remove(operationId)
val remaining = (activePerDevice[deviceId] ?: 1) - 1
if (remaining <= 0) activePerDevice.remove(deviceId) else activePerDevice[deviceId]
= remaining
}
}
suspend fun cancelOperation(operationId: OperationId): Boolean = mutex.withLock {
val job = activeJobs[operationId] ?: return false
job.cancel(CancellationException("Operacja anulowana przez użytkownika."))
true
<PARSED TEXT FOR PAGE: 56 / 164>
}
suspend fun cancelAllActive(reason: String): Int = mutex.withLock {
val jobs = activeJobs.values.toList()
jobs.forEach { it.cancel(CancellationException(reason)) }
jobs.size
}
suspend fun activeCount(): Int = mutex.withLock { activeOperations.size }
}
