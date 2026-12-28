package ai.mojealterego.newgpt.mobileagent.domain.policy
import ai.mojealterego.newgpt.mobileagent.domain.model.AccessLevel
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityDescriptor
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityStatus
import ai.mojealterego.newgpt.mobileagent.domain.model.ConnectionState
<PARSED TEXT FOR PAGE: 37 / 164>
import ai.mojealterego.newgpt.mobileagent.domain.model.ConsentMode
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceRecord
import ai.mojealterego.newgpt.mobileagent.domain.model.ErrorCode
import ai.mojealterego.newgpt.mobileagent.domain.model.InitiatorOrigin
import ai.mojealterego.newgpt.mobileagent.domain.model.PermissionSnapshot
import ai.mojealterego.newgpt.mobileagent.domain.model.PolicyDecision
import ai.mojealterego.newgpt.mobileagent.domain.ports.JsonSchemaValidatorPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.SchemaValidationOutcome
data class PolicyEvaluationInput(
val origin: InitiatorOrigin,
val device: DeviceRecord?,
val capability: CapabilityDescriptor?,
val requestedVersion: String,
val argumentsJson: String,
val permissionSnapshot: PermissionSnapshot?,
val nowEpochMs: Long,
val isGlobalStopped: Boolean,
val isOffline: Boolean,
val snapshotMaxAgeMs: Long = 30_000L
)
class MobileAgentPolicy(
private val schemaValidator: JsonSchemaValidatorPort
) {
fun evaluate(input: PolicyEvaluationInput): PolicyDecision {
if (input.isGlobalStopped) {
return PolicyDecision.Deny("Aktywny Global STOP — wszystkie operacje
zablokowane.", ErrorCode.POLICY_DENIED)
}
val device = input.device
?: return PolicyDecision.Deny("Brak zarejestrowanego urządzenia docelowego.",
ErrorCode.DEVICE_OFFLINE)
val capability = input.capability
?: return PolicyDecision.Deny("Nieznana zdolność (default-deny).",
ErrorCode.UNSUPPORTED_CAPABILITY)
if (capability.version != input.requestedVersion) {
return PolicyDecision.Deny(
"Niezgodna wersja capability: żądano ${input.requestedVersion}, zarejestrowano $
{capability.version}.",
ErrorCode.UNSUPPORTED_CAPABILITY
)
}
if (!capability.executableInCurrentBuild || capability.status !=
CapabilityStatus.EXECUTABLE) {
return PolicyDecision.Deny(
"Zdolność ${capability.id.value} (${capability.maId}) nie jest wykonywalna w
bieżącym buildzie (status=${capability.status}).",
<PARSED TEXT FOR PAGE: 38 / 164>
ErrorCode.UNSUPPORTED_CAPABILITY
)
}
// Granica zaufania dla źródeł zdalnych (ochrona przed confused-deputy).
val isRemote = input.origin == InitiatorOrigin.REMOTE_MCP || input.origin ==
InitiatorOrigin.REMOTE_ZENOH
if (isRemote && !capability.allowRemoteOrigin) {
return PolicyDecision.Deny(
"Zdalne źródło ${input.origin} nie może inicjować zdolności ${capability.id.value}.",
ErrorCode.SECURITY_VIOLATION
)
}
if (isRemote && capability.accessLevel.rank >= AccessLevel.L2_PRIVILEGED.rank) {
return PolicyDecision.Deny(
"Zdalny kanał nie może wywoływać operacji L2/L3.",
ErrorCode.SECURITY_VIOLATION
)
}
when (val validation = schemaValidator.validate(capability.inputSchemaJson,
input.argumentsJson)) {
SchemaValidationOutcome.Valid -> Unit
is SchemaValidationOutcome.Invalid -> {
return PolicyDecision.Deny(
"Nieprawidłowe argumenty: ${validation.errors.joinToString("; ")}",
ErrorCode.INVALID_ARGUMENT
)
}
}
val apiLevel = device.apiLevel
?: return PolicyDecision.Deny("Nieznany poziom API urządzenia.",
ErrorCode.UNSUPPORTED_CAPABILITY)
if (apiLevel < capability.minApiLevel) {
return PolicyDecision.Deny(
"Urządzenie API $apiLevel < wymagane ${capability.minApiLevel}.",
ErrorCode.UNSUPPORTED_CAPABILITY
)
}
capability.maxApiLevel?.let { max ->
if (apiLevel > max) {
return PolicyDecision.Deny(
"Urządzenie API $apiLevel > maksymalne wspierane $max.",
ErrorCode.UNSUPPORTED_CAPABILITY
)
}
}
<PARSED TEXT FOR PAGE: 39 / 164>
if (input.isOffline && capability.id.value.startsWith("network.")) {
return PolicyDecision.Deny("Urządzenie jest offline.", ErrorCode.DEVICE_OFFLINE)
}
if (device.connectionState == ConnectionState.OFFLINE) {
return PolicyDecision.Deny("Urządzenie docelowe jest offline.",
ErrorCode.DEVICE_OFFLINE)
}
val snapshot = input.permissionSnapshot
?: return PolicyDecision.Deny("Brak aktualnego PermissionSnapshot.",
ErrorCode.PERMISSION_DENIED)
if (snapshot.deviceId != device.deviceId) {
return PolicyDecision.Deny("PermissionSnapshot należy do innego urządzenia.",
ErrorCode.SECURITY_VIOLATION)
}
val snapshotAge = input.nowEpochMs - snapshot.capturedAtEpochMs
if (snapshotAge < 0L || snapshotAge > input.snapshotMaxAgeMs) {
return PolicyDecision.Deny("Nieaktualny lub niespójny czasowo
PermissionSnapshot.", ErrorCode.PERMISSION_DENIED)
}
val missingPermissions = capability.requiredPermissions -
snapshot.grantedPermissions
if (missingPermissions.isNotEmpty()) {
return PolicyDecision.Deny(
"Brak wymaganych uprawnień: ${missingPermissions.joinToString()}",
ErrorCode.PERMISSION_DENIED
)
}
val missingServices = capability.requiredSpecialServices -
snapshot.specialServicesActive
if (missingServices.isNotEmpty()) {
return PolicyDecision.Deny(
"Wymagane usługi systemowe nie są aktywne: ${missingServices.joinToString()}",
ErrorCode.PERMISSION_DENIED
)
}
val budget = capability.resourceBudget
if (!budget.allowOnSevereThermal && device.thermalState.blocksHighCostOperation())
{
return PolicyDecision.Deny(
"Stan termiczny ${device.thermalState} blokuje wykonanie.",
ErrorCode.THERMAL_LIMIT
)
}
if (device.availableRamBytes != null && device.availableRamBytes <
budget.minAvailableRamBytes) {
<PARSED TEXT FOR PAGE: 40 / 164>
return PolicyDecision.Deny("Niewystarczająca wolna pamięć RAM.",
ErrorCode.RESOURCE_EXHAUSTED)
}
if (device.freeStorageBytes != null && device.freeStorageBytes <
budget.minFreeStorageBytes) {
return PolicyDecision.Deny("Niewystarczająca wolna pamięć masowa.",
ErrorCode.STORAGE_FULL)
}
if (device.batteryPercent != null &&
device.isCharging != true &&
device.batteryPercent < budget.minBatteryPercent &&
capability.accessLevel.rank >= AccessLevel.L1_USER_VISIBLE.rank
) {
return PolicyDecision.Deny("Zbyt niski poziom naładowania baterii.",
ErrorCode.RESOURCE_EXHAUSTED)
}
if (capability.accessLevel == AccessLevel.L3_SYSTEM_CRITICAL ||
capability.consentMode == ConsentMode.DUAL_GATE_L3
) {
return PolicyDecision.RequireConsent(
reason = "Operacja L3 wymaga podwójnej bramki zgody (NewGPT + platforma).",
mode = ConsentMode.DUAL_GATE_L3,
requiresSecondPlatformGate = true
)
}
if (capability.destructive ||
capability.accessLevel.rank >= AccessLevel.L1_USER_VISIBLE.rank ||
capability.consentMode == ConsentMode.PER_OPERATION_JIT
) {
return PolicyDecision.RequireConsent(
reason = "Wymagana jednorazowa zgoda JIT dla operacji ${capability.id.value}.",
mode = ConsentMode.PER_OPERATION_JIT,
requiresSecondPlatformGate = false
)
}
return PolicyDecision.Allow("L0 read-only autoryzowane lokalnie.")
}
}
