package ai.mojealterego.newgpt.mobileagent.ui
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import ai.mojealterego.newgpt.mobileagent.application.runtime.MobileAgentRuntime
import ai.mojealterego.newgpt.mobileagent.application.runtime.PrepareOutcome
import ai.mojealterego.newgpt.mobileagent.application.runtime.RuntimeSnapshot
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
import ai.mojealterego.newgpt.mobileagent.domain.model.IdempotencyKey
import ai.mojealterego.newgpt.mobileagent.domain.model.InitiatorOrigin
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationId
import ai.mojealterego.newgpt.mobileagent.domain.model.PrincipalId
import ai.mojealterego.newgpt.mobileagent.domain.runtime.MobileAgentCapabilityIds
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.util.UUID
enum class MobileAgentTab(val label: String) {
DASHBOARD("Pulpit"),
CAPABILITIES("Zdolności"),
RECEIPTS("Paragony i Audyt")
}
class MobileAgentViewModel(
private val runtime: MobileAgentRuntime,
private val localPrincipal: PrincipalId = PrincipalId("user:local-operator")
) : ViewModel() {
val runtimeState: StateFlow<RuntimeSnapshot> = runtime.state
private val _selectedTab = MutableStateFlow(MobileAgentTab.DASHBOARD)
val selectedTab: StateFlow<MobileAgentTab> = _selectedTab.asStateFlow()
private val _packageInput = MutableStateFlow("")
<PARSED TEXT FOR PAGE: 134 / 164>
val packageInput: StateFlow<String> = _packageInput.asStateFlow()
fun selectTab(tab: MobileAgentTab) {
_selectedTab.value = tab
}
fun updatePackageInput(value: String) {
_packageInput.value = value
}
fun refreshLocalDeviceInventory() {
viewModelScope.launch {
runtime.registerOrRefreshDevice(DeviceId.LOCAL_DEVICE)
}
}
fun requestInventoryOperation() {
viewModelScope.launch {
val outcome = runtime.prepareOperation(
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.DEVICE_INVENTORY_READ,
argumentsJson = "{}",
origin = InitiatorOrigin.LOCAL_USER,
principalId = localPrincipal,
idempotencyKey = IdempotencyKey("ui-inv-${UUID.randomUUID()}")
)
if (outcome is PrepareOutcome.ReadyWithoutConsent) {
runtime.executeApprovedWithoutConsent(outcome.intent.record.operationId)
}
}
}
fun requestOpenApp() {
val pkg = _packageInput.value.trim()
if (pkg.isEmpty()) return
val argsJson = buildJsonObject { put("packageName", pkg) }.toString()
viewModelScope.launch {
runtime.prepareOperation(
deviceId = DeviceId.LOCAL_DEVICE,
capabilityId = MobileAgentCapabilityIds.APP_LAUNCHER_OPEN,
argumentsJson = argsJson,
origin = InitiatorOrigin.LOCAL_USER,
principalId = localPrincipal,
idempotencyKey = IdempotencyKey("ui-open-${UUID.randomUUID()}")
)
}
}
<PARSED TEXT FOR PAGE: 135 / 164>
fun approveConsent(operationId: OperationId, secondGateConfirmed: Boolean) {
viewModelScope.launch {
runtime.approveAndExecute(
operationId = operationId,
principalId = localPrincipal,
secondPlatformGateConfirmed = secondGateConfirmed
)
}
}
fun declineConsent(operationId: OperationId) {
viewModelScope.launch {
runtime.declineConsent(operationId, localPrincipal)
}
}
fun triggerGlobalStop() {
viewModelScope.launch {
runtime.triggerGlobalStop(localPrincipal, "STOP wywołany przyciskiem w MobileAgentCard.")
}
}
fun resumeAfterStop() {
viewModelScope.launch {
runtime.resumeAfterGlobalStop(localPrincipal)
}
}
}
