package ai.mojealterego.newgpt.mobileagent.application.planning
import ai.mojealterego.newgpt.mobileagent.domain.model.TaskDefinition
import ai.mojealterego.newgpt.mobileagent.domain.model.TaskStep
import ai.mojealterego.newgpt.mobileagent.domain.ports.CapabilityRegistryPort
data class ExecutionPlan(
val task: TaskDefinition,
val orderedSteps: List<TaskStep>,
val maxDepth: Int
)
class MobileAgentPlanner(
private val registry: CapabilityRegistryPort,
private val maxSteps: Int = 64,
private val maxDagDepth: Int = 16
) {
fun buildPlan(task: TaskDefinition): Result<ExecutionPlan> = runCatching {
require(task.steps.isNotEmpty()) { "Zadanie musi zawierać co najmniej jeden krok." }
require(task.steps.size <= maxSteps) { "Liczba kroków przekracza limit $maxSteps." }
val byId = HashMap<String, TaskStep>()
for (step in task.steps) {
require(step.stepId.isNotBlank()) { "stepId nie może być pusty." }
require(byId.put(step.stepId, step) == null) { "Zduplikowany stepId: '${step.stepId}'." }
require(registry.find(step.capabilityId, step.capabilityVersion) != null) {
"Nieznana zdolność w planie: ${step.capabilityId.value}@$
{step.capabilityVersion}."
}
}
val inDegree = HashMap<String, Int>()
val adjacency = HashMap<String, MutableList<String>>()
val depth = HashMap<String, Int>()
for (step in task.steps) {
inDegree[step.stepId] = step.dependsOnStepIds.size
depth[step.stepId] = 0
for (dep in step.dependsOnStepIds) {
<PARSED TEXT FOR PAGE: 54 / 164>
require(byId.containsKey(dep)) { "Krok '${step.stepId}' zależy od nieistniejącego
kroku '$dep'." }
require(dep != step.stepId) { "Krok '${step.stepId}' nie może zależeć od samego
siebie." }
adjacency.getOrPut(dep) { mutableListOf() }.add(step.stepId)
}
}
val queue = ArrayDeque<String>()
task.steps.filter { (inDegree[it.stepId] ?: 0) == 0 }
.sortedByDescending { it.priority }
.forEach { queue.addLast(it.stepId) }
val ordered = mutableListOf<TaskStep>()
var observedMaxDepth = 0
while (queue.isNotEmpty()) {
val currentId = queue.removeFirst()
val currentStep = byId.getValue(currentId)
val currentDepth = depth[currentId] ?: 0
observedMaxDepth = maxOf(observedMaxDepth, currentDepth)
require(observedMaxDepth <= maxDagDepth) { "Głębokość DAG przekracza limit
$maxDagDepth." }
ordered.add(currentStep)
for (nextId in adjacency[currentId].orEmpty()) {
depth[nextId] = maxOf(depth[nextId] ?: 0, currentDepth + 1)
val updated = (inDegree[nextId] ?: 1) - 1
inDegree[nextId] = updated
if (updated == 0) {
queue.addLast(nextId)
}
}
}
require(ordered.size == task.steps.size) { "Wykryto cykl w grafie zależności DAG." }
ExecutionPlan(task = task, orderedSteps = ordered, maxDepth = observedMaxDepth)
}
}
