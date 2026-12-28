package ai.mojealterego.newgpt.mobileagent.ui
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
<PARSED TEXT FOR PAGE: 136 / 164>
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SecondaryTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import ai.mojealterego.newgpt.mobileagent.application.runtime.RuntimeSnapshot
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityDescriptor
import ai.mojealterego.newgpt.mobileagent.domain.model.ConsentPrompt
import ai.mojealterego.newgpt.mobileagent.domain.model.UiScreenState
@Composable
fun MobileAgentCard(
viewModel: MobileAgentViewModel,
modifier: Modifier = Modifier
) {
val snapshot by viewModel.runtimeState.collectAsStateWithLifecycle()
val selectedTab by viewModel.selectedTab.collectAsStateWithLifecycle()
val packageInput by viewModel.packageInput.collectAsStateWithLifecycle()
Card(
modifier = modifier.fillMaxWidth(),
colors = CardDefaults.cardColors(containerColor =
MaterialTheme.colorScheme.surfaceContainerLow)
) {
Column(modifier = Modifier.padding(16.dp)) {
HeaderWithGlobalStop(
isStopped = snapshot.isGlobalStopped,
onStop = viewModel::triggerGlobalStop,
onResume = viewModel::resumeAfterStop
)
Spacer(Modifier.height(12.dp))
StatusBanner(uiState = snapshot.uiState)
Spacer(Modifier.height(12.dp))
<PARSED TEXT FOR PAGE: 137 / 164>
val waiting = snapshot.uiState as? UiScreenState.WaitingForConsent
if (waiting != null) {
ConsentPromptCard(
prompt = waiting.prompt,
onApprove = { secondGate ->
viewModel.approveConsent(waiting.prompt.operationId, secondGate) },
onDecline = { viewModel.declineConsent(waiting.prompt.operationId) }
)
Spacer(Modifier.height(12.dp))
}
SecondaryTabRow(selectedTabIndex = selectedTab.ordinal) {
MobileAgentTab.entries.forEach { tab ->
Tab(
selected = tab == selectedTab,
onClick = { viewModel.selectTab(tab) },
text = { Text(tab.label) }
)
}
}
Spacer(Modifier.height(12.dp))
when (selectedTab) {
MobileAgentTab.DASHBOARD -> DashboardSection(
snapshot = snapshot,
packageInput = packageInput,
onPackageChange = viewModel::updatePackageInput,
onInspect = viewModel::refreshLocalDeviceInventory,
onReadInventoryOp = viewModel::requestInventoryOperation,
onLaunchApp = viewModel::requestOpenApp
)
MobileAgentTab.CAPABILITIES -> CapabilitiesSection(snapshot.capabilities)
MobileAgentTab.RECEIPTS -> ReceiptsAndAuditSection(snapshot)
}
}
}
}
@Composable
private fun HeaderWithGlobalStop(
isStopped: Boolean,
onStop: () -> Unit,
onResume: () -> Unit
) {
Row(
modifier = Modifier.fillMaxWidth(),
horizontalArrangement = Arrangement.SpaceBetween,
<PARSED TEXT FOR PAGE: 138 / 164>
verticalAlignment = Alignment.CenterVertically
) {
Column(modifier = Modifier.weight(1f)) {
Text("NewGPT Mobile Agent", style = MaterialTheme.typography.titleLarge)
Text(
text = if (isStopped) "Stan: GLOBAL STOP" else "Tryb: L0/L1 aktywne • L2/L3 fail-closed",
style = MaterialTheme.typography.bodySmall,
color = if (isStopped) MaterialTheme.colorScheme.error else
MaterialTheme.colorScheme.onSurfaceVariant
)
}
if (isStopped) {
Button(onClick = onResume) {
Text("Wznów po STOP")
}
} else {
Button(
onClick = onStop,
colors = ButtonDefaults.buttonColors(containerColor =
MaterialTheme.colorScheme.error)
) {
Text("STOP")
}
}
}
}
@Composable
private fun StatusBanner(uiState: UiScreenState) {
val (label, code) = when (uiState) {
UiScreenState.Idle -> "Gotowy (Idle)" to "IDLE"
is UiScreenState.Loading -> uiState.message to uiState.diagnosticCode
is UiScreenState.Success -> uiState.message to uiState.diagnosticCode
is UiScreenState.Empty -> uiState.message to uiState.diagnosticCode
is UiScreenState.Error -> uiState.message to uiState.errorCode.name
is UiScreenState.Stopped -> "Zatrzymano: ${uiState.reason}" to "STOPPED"
is UiScreenState.WaitingForConsent -> "Oczekuje na zgodę JIT użytkownika" to
"WAITING_FOR_CONSENT"
is UiScreenState.WaitingForDevice -> "Oczekuje na urządzenie $
{uiState.deviceId.value}" to "WAITING_FOR_DEVICE"
is UiScreenState.Offline -> "Offline (kolejka: ${uiState.queuedCount})" to "OFFLINE"
is UiScreenState.Paused -> "Wstrzymano: ${uiState.reason}" to "PAUSED"
is UiScreenState.NeedsUserReview -> "Wymaga decyzji: ${uiState.reason}" to
"NEEDS_USER_REVIEW"
is UiScreenState.Uncertain -> "Wynik niepewny (reconciliation): ${uiState.reason}" to
"UNCERTAIN"
<PARSED TEXT FOR PAGE: 139 / 164>
is UiScreenState.Unsupported -> "Nieobsługiwane: ${uiState.reason}" to
"UNSUPPORTED"
}
Surface(
modifier = Modifier.fillMaxWidth(),
color = MaterialTheme.colorScheme.surfaceContainerHighest,
shape = MaterialTheme.shapes.small
) {
Column(modifier = Modifier.padding(12.dp)) {
Text(label, style = MaterialTheme.typography.bodyMedium)
Text("Kod diagnostyczny: $code", style = MaterialTheme.typography.labelSmall,
fontFamily = FontFamily.Monospace)
}
}
}
@Composable
private fun ConsentPromptCard(
prompt: ConsentPrompt,
onApprove: (Boolean) -> Unit,
onDecline: () -> Unit
) {
var explicitAck by remember(prompt.operationId) { mutableStateOf(false) }
var secondGateAck by remember(prompt.operationId) { mutableStateOf(false) }
Card(
modifier = Modifier.fillMaxWidth(),
colors = CardDefaults.cardColors(containerColor =
MaterialTheme.colorScheme.tertiaryContainer)
) {
Column(modifier = Modifier.padding(12.dp), verticalArrangement =
Arrangement.spacedBy(6.dp)) {
Text("Zgoda JIT (${prompt.accessLevel.name} • ryzyko ${prompt.riskClass.name})",
style = MaterialTheme.typography.titleMedium)
Text(prompt.summaryForUser, style = MaterialTheme.typography.bodyMedium)
Text("Zakres: ${prompt.dataReadOrChanged}", style =
MaterialTheme.typography.bodySmall)
Text("Hash argumentów: ${prompt.canonicalArgumentsHash.value.take(16)}...", style
= MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace)
Text(
text = if (prompt.rollbackSupported) "Rollback wspierany: zależny od akcji" else
"Rollback: NIEZWERYFIKOWANY / NIEDOSTĘPNY",
style = MaterialTheme.typography.labelSmall
)
Row(verticalAlignment = Alignment.CenterVertically) {
Checkbox(checked = explicitAck, onCheckedChange = { explicitAck = it })
Text("Potwierdzam zakres operacji na ${prompt.deviceModelLabel}", style =
MaterialTheme.typography.bodySmall)
<PARSED TEXT FOR PAGE: 140 / 164>
}
if (prompt.requiresSecondPlatformGate) {
Row(verticalAlignment = Alignment.CenterVertically) {
Checkbox(checked = secondGateAck, onCheckedChange = { secondGateAck =
it })
Text("Potwierdzam drugą bramkę platformową (L3)", style =
MaterialTheme.typography.bodySmall)
}
}
Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
Button(
onClick = { onApprove(secondGateAck) },
enabled = explicitAck && (!prompt.requiresSecondPlatformGate ||
secondGateAck) && !prompt.defaultPreselected
) {
Text("Zezwól (jednorazowo)")
}
OutlinedButton(onClick = onDecline) {
Text("Odmów")
}
}
}
}
}
@Composable
private fun DashboardSection(
snapshot: RuntimeSnapshot,
packageInput: String,
onPackageChange: (String) -> Unit,
onInspect: () -> Unit,
onReadInventoryOp: () -> Unit,
onLaunchApp: () -> Unit
) {
Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
val local = snapshot.devices.firstOrNull()
if (local == null) {
Text("Brak załadowanego profilu urządzenia.", style =
MaterialTheme.typography.bodyMedium)
} else {
Text("Urządzenie: ${local.manufacturer} ${local.model} (API ${local.apiLevel ?:
"UNKNOWN"})", style = MaterialTheme.typography.bodyMedium)
Text(
"RAM wolny: ${local.availableRamBytes?.let { "${it / (1024 * 1024)} MiB" } ?:
"UNKNOWN"} • " +
"Storage: ${local.freeStorageBytes?.let { "${it / (1024 * 1024)} MiB" } ?:
"UNKNOWN"}",
style = MaterialTheme.typography.bodySmall
<PARSED TEXT FOR PAGE: 141 / 164>
)
Text(
"Termika: ${local.thermalState.name} • Bateria: ${local.batteryPercent?.let
{ "$it%" } ?: "UNKNOWN"}",
style = MaterialTheme.typography.bodySmall
)
}
snapshot.metrics?.let { m ->
Text(
"Opóźnienia p50/p95/p99: " +
"${m.operationLatency.p50Ms ?: "UNKNOWN"}/" +
"${m.operationLatency.p95Ms ?: "UNKNOWN"}/" +
"${m.operationLatency.p99Ms ?: "UNKNOWN"} ms (n=$
{m.operationLatency.sampleCount})",
style = MaterialTheme.typography.labelSmall,
fontFamily = FontFamily.Monospace
)
}
Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
Button(onClick = onInspect, enabled = !snapshot.isGlobalStopped) { Text("Odśwież
L0") }
OutlinedButton(onClick = onReadInventoryOp, enabled = !
snapshot.isGlobalStopped) { Text("Test L0 z paragonem") }
}
OutlinedTextField(
value = packageInput,
onValueChange = onPackageChange,
label = { Text("Pakiet L1 (np. com.example.demo)") },
singleLine = true,
modifier = Modifier.fillMaxWidth()
)
OutlinedButton(
onClick = onLaunchApp,
enabled = !snapshot.isGlobalStopped && packageInput.isNotBlank()
) {
Text("Poproś o uruchomienie L1 (wymaga zgody JIT)")
}
}
}
@Composable
private fun CapabilitiesSection(capabilities: List<CapabilityDescriptor>) {
LazyColumn(
modifier = Modifier
.fillMaxWidth()
.height(260.dp),
verticalArrangement = Arrangement.spacedBy(6.dp)
) {
<PARSED TEXT FOR PAGE: 142 / 164>
items(capabilities, key = { "${it.id.value}@${it.version}" }) { cap ->
Surface(
modifier = Modifier.fillMaxWidth(),
color = if (cap.executableInCurrentBuild) {
MaterialTheme.colorScheme.secondaryContainer
} else {
MaterialTheme.colorScheme.surfaceContainerHighest
},
shape = MaterialTheme.shapes.small
) {
Column(modifier = Modifier.padding(10.dp)) {
Text("${cap.maId} • ${cap.title} (${cap.accessLevel.name})", style =
MaterialTheme.typography.labelLarge)
Text(
if (cap.executableInCurrentBuild) "STATUS: WYKONALNE" else "STATUS:
NIEDOSTĘPNE (${cap.status.name})",
style = MaterialTheme.typography.labelSmall
)
Text(cap.statusReason, style = MaterialTheme.typography.bodySmall)
}
}
}
}
}
@Composable
private fun ReceiptsAndAuditSection(snapshot: RuntimeSnapshot) {
Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
Text("Ostatnie paragony (${snapshot.recentReceipts.size})", style =
MaterialTheme.typography.titleSmall)
if (snapshot.recentReceipts.isEmpty()) {
Text("Brak zarejestrowanych paragonów.", style =
MaterialTheme.typography.bodySmall)
} else {
snapshot.recentReceipts.take(5).forEach { r ->
Text(
"${r.receiptId.value.take(14)} • ${r.capabilityId.value} • ${r.finalState.name}",
style = MaterialTheme.typography.labelSmall,
fontFamily = FontFamily.Monospace
)
}
}
HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))
Text("Ostatnie zdarzenia audytu (${snapshot.recentAuditEvents.size})", style =
MaterialTheme.typography.titleSmall)
snapshot.recentAuditEvents.take(5).forEach { e ->
Text(
"${e.action} • ${e.policyDecision} • ${e.status}",
<PARSED TEXT FOR PAGE: 143 / 164>
style = MaterialTheme.typography.labelSmall,
fontFamily = FontFamily.Monospace
)
}
}
}
