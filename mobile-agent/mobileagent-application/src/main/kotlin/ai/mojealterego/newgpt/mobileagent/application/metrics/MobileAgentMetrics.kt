package ai.mojealterego.newgpt.mobileagent.application.metrics
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationState
import ai.mojealterego.newgpt.mobileagent.domain.ports.ClockPort
import kotlinx.serialization.Serializable
<PARSED TEXT FOR PAGE: 51 / 164>
import kotlin.math.ceil
@Serializable
data class LatencyPercentiles(
val source: String,
val unit: String = "ms",
val windowCapacity: Int,
val sampleCount: Int,
val p50Ms: Long?,
val p95Ms: Long?,
val p99Ms: Long?,
val measuredAtEpochMs: Long
)
@Serializable
data class MobileAgentMetricsSnapshot(
val operationLatency: LatencyPercentiles,
val consentDecisionLatency: LatencyPercentiles,
val stateCounts: Map<OperationState, Int>,
val uncertainCount: Int,
val totalRecordedOperations: Long
)
class MobileAgentMetrics(
private val clock: ClockPort,
private val maxSamples: Int = 256
) {
private val lock = Any()
private val opSamples = ArrayDeque<Long>(maxSamples)
private val consentSamples = ArrayDeque<Long>(maxSamples)
private val stateCounters = HashMap<OperationState, Int>()
private var totalRecorded = 0L
fun recordOperationDuration(durationMs: Long) = synchronized(lock) {
appendBounded(opSamples, durationMs.coerceAtLeast(0L))
totalRecorded++
}
fun recordConsentDecisionLatency(durationMs: Long) = synchronized(lock) {
appendBounded(consentSamples, durationMs.coerceAtLeast(0L))
}
fun recordStateTransition(from: OperationState?, to: OperationState) = synchronized(lock)
{
if (from != null) {
val prev = stateCounters[from] ?: 0
if (prev <= 1) stateCounters.remove(from) else stateCounters[from] = prev - 1
}
<PARSED TEXT FOR PAGE: 52 / 164>
stateCounters[to] = (stateCounters[to] ?: 0) + 1
}
fun snapshot(): MobileAgentMetricsSnapshot = synchronized(lock) {
val now = clock.nowEpochMs()
MobileAgentMetricsSnapshot(
operationLatency = computePercentiles("runtime.operation", opSamples, now),
consentDecisionLatency = computePercentiles("broker.consent", consentSamples,
now),
stateCounts = stateCounters.toMap(),
uncertainCount = (stateCounters[OperationState.UNCERTAIN] ?: 0) +
(stateCounters[OperationState.RECONCILIATION_REQUIRED] ?: 0),
totalRecordedOperations = totalRecorded
)
}
private fun appendBounded(deque: ArrayDeque<Long>, value: Long) {
if (deque.size >= maxSamples) deque.removeFirst()
deque.addLast(value)
}
private fun computePercentiles(source: String, deque: ArrayDeque<Long>, now: Long):
LatencyPercentiles {
if (deque.isEmpty()) {
// Brak próbek oznacza UNKNOWN (null), nigdy 0.
return LatencyPercentiles(
source = source,
windowCapacity = maxSamples,
sampleCount = 0,
p50Ms = null,
p95Ms = null,
p99Ms = null,
measuredAtEpochMs = now
)
}
val sorted = deque.sorted()
fun pct(p: Double): Long {
val idx = (ceil(p * sorted.size).toInt() - 1).coerceIn(0, sorted.lastIndex)
return sorted[idx]
}
return LatencyPercentiles(
source = source,
windowCapacity = maxSamples,
sampleCount = sorted.size,
p50Ms = pct(0.50),
p95Ms = pct(0.95),
p99Ms = pct(0.99),
measuredAtEpochMs = now
<PARSED TEXT FOR PAGE: 53 / 164>
)
}
}
