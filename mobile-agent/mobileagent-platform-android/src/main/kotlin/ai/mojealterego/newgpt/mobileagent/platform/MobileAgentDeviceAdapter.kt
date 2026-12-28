package ai.mojealterego.newgpt.mobileagent.platform
import android.app.ActivityManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.os.StatFs
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityId
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityStatus
import ai.mojealterego.newgpt.mobileagent.domain.model.ConnectionState
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceRecord
import ai.mojealterego.newgpt.mobileagent.domain.model.ErrorCode
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionRequest
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionResult
import ai.mojealterego.newgpt.mobileagent.domain.model.HealthState
import ai.mojealterego.newgpt.mobileagent.domain.model.OperationId
import ai.mojealterego.newgpt.mobileagent.domain.model.ThermalState
import ai.mojealterego.newgpt.mobileagent.domain.model.TransportType
import ai.mojealterego.newgpt.mobileagent.domain.ports.CapabilityRegistryPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.ClockPort
<PARSED TEXT FOR PAGE: 106 / 164>
import ai.mojealterego.newgpt.mobileagent.domain.ports.DevicePort
import ai.mojealterego.newgpt.mobileagent.domain.ports.L2L3AdapterPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.PermissionSnapshotPort
import ai.mojealterego.newgpt.mobileagent.domain.runtime.MobileAgentCapabilityIds
import ai.mojealterego.newgpt.mobileagent.domain.security.CanonicalHasher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
class MobileAgentDeviceAdapter(
context: Context,
private val permissionSnapshotPort: PermissionSnapshotPort,
private val registry: CapabilityRegistryPort,
private val clock: ClockPort,
private val l2l3Adapters: List<L2L3AdapterPort> = DefaultFailClosedAdapters.all()
) : DevicePort {
private val appContext = context.applicationContext
private val json = Json { ignoreUnknownKeys = false }
override val adapterId: String = "android-local-device-adapter"
override val supportedCapabilities: Set<CapabilityId> = setOf(
        MobileAgentCapabilityIds.DEVICE_INVENTORY_READ,
        MobileAgentCapabilityIds.DEVICE_HEALTH_READ,
        MobileAgentCapabilityIds.APP_LAUNCHER_OPEN
    ) + l2l3Adapters.filter { it.executableInCurrentBuild }.flatMap { it.capabilities }.toSet()
override suspend fun inspectDevice(deviceId: DeviceId): DeviceRecord =
withContext(Dispatchers.IO) {
require(deviceId == DeviceId.LOCAL_DEVICE) {
"Bieżący adapter obsługuje wyłącznie ${DeviceId.LOCAL_DEVICE.value}."
}
val now = clock.nowEpochMs()
val memInfo = readMemoryInfo()
val freeStorage = readFreeStorageBytes()
val thermal = readThermalState()
val (batteryPct, charging) = readBatteryState()
val snapshot = permissionSnapshotPort.capture(deviceId)
val advertised = registry.listAll().map { it.id }.toSet()
val executable = registry.listAll()
.filter { it.executableInCurrentBuild && it.status == CapabilityStatus.EXECUTABLE
&& it.id in supportedCapabilities }
.map { it.id }
.toSet()
<PARSED TEXT FOR PAGE: 107 / 164>
val fpHash = CanonicalHasher.sha256Hex("${Build.MANUFACTURER}|$
{Build.MODEL}|${Build.FINGERPRINT}")
DeviceRecord(
deviceId = deviceId,
platform = "Android",
manufacturer = Build.MANUFACTURER.orEmpty().ifBlank { "UNKNOWN" },
model = Build.MODEL.orEmpty().ifBlank { "UNKNOWN" },
product = Build.PRODUCT.orEmpty().ifBlank { "UNKNOWN" },
minimalFingerprintHash = fpHash,
apiLevel = Build.VERSION.SDK_INT,
buildId = Build.ID.orEmpty().ifBlank { "UNKNOWN" },
securityPatchLevel = Build.VERSION.SECURITY_PATCH?.ifBlank { null },
supportedAbis = Build.SUPPORTED_ABIS?.toList().orEmpty(),
cpuCores = Runtime.getRuntime().availableProcessors().takeIf { it > 0 },
totalRamBytes = memInfo?.totalMem,
availableRamBytes = memInfo?.availMem,
freeStorageBytes = freeStorage,
thermalState = thermal,
batteryPercent = batteryPct,
isCharging = charging,
advertisedCapabilities = advertised,
executableCapabilities = executable,
connectionState = ConnectionState.ONLINE,
transport = TransportType.LOCAL,
permissionSnapshot = snapshot,
lastSeenAtEpochMs = now,
lastHealthCheckAtEpochMs = now,
provenanceSource =
"android.os.Build+ActivityManager+StatFs+PowerManager+BatteryManager"
)
}
override suspend fun execute(request: ExecutionRequest): ExecutionResult =
withContext(Dispatchers.Main.immediate) {
if (request.deviceId != DeviceId.LOCAL_DEVICE) {
return@withContext ExecutionResult.Failed(
ErrorCode.UNSUPPORTED_CAPABILITY,
"Nieobsługiwany identyfikator urządzenia.",
adapterId,
sideEffectPossible = false
)
}
when (request.capability.id) {
MobileAgentCapabilityIds.DEVICE_INVENTORY_READ ->
handleInventoryRead(request.deviceId)
MobileAgentCapabilityIds.DEVICE_HEALTH_READ ->
handleHealthRead(request.deviceId)
<PARSED TEXT FOR PAGE: 108 / 164>
MobileAgentCapabilityIds.APP_LAUNCHER_OPEN ->
handleAppLauncherOpen(request.canonicalArgumentsJson)
else -> {
val failClosed = l2l3Adapters.firstOrNull { request.capability.id in it.capabilities }
failClosed?.invoke(request) ?: ExecutionResult.Unsupported(
maId = request.capability.maId,
reason = "Brak wykonywalnego adaptera dla ${request.capability.id.value}.",
adapterId = adapterId
)
}
}
}
override suspend fun cancel(operationId: OperationId, sideEffectPossible: Boolean):
Boolean =
!sideEffectPossible
private suspend fun handleInventoryRead(deviceId: DeviceId): ExecutionResult {
val device = inspectDevice(deviceId)
val payload = buildJsonObject {
put("deviceId", device.deviceId.value)
put("manufacturer", device.manufacturer)
put("model", device.model)
put("apiLevel", device.apiLevel ?: -1)
put("supportedAbis", device.supportedAbis.joinToString(","))
put("cpuCores", device.cpuCores ?: -1)
put("totalRamBytes", device.totalRamBytes?.toString() ?: "UNKNOWN")
put("availableRamBytes", device.availableRamBytes?.toString() ?: "UNKNOWN")
put("freeStorageBytes", device.freeStorageBytes?.toString() ?: "UNKNOWN")
put("thermalState", device.thermalState.name)
put("batteryPercent", device.batteryPercent?.toString() ?: "UNKNOWN")
put("isCharging", device.isCharging?.toString() ?: "UNKNOWN")
put("executableCapabilitiesCount", device.executableCapabilities.size)
put("provenance", device.provenanceSource)
}.toString()
return ExecutionResult.Succeeded(
outputJsonRedacted = payload,
resultHash = CanonicalHasher.sha256Hex(payload),
adapterId = adapterId
)
}
private suspend fun handleHealthRead(deviceId: DeviceId): ExecutionResult {
val device = inspectDevice(deviceId)
val health = when {
device.thermalState == ThermalState.CRITICAL || device.thermalState ==
ThermalState.EMERGENCY ->
HealthState.CRITICAL
<PARSED TEXT FOR PAGE: 109 / 164>
device.thermalState == ThermalState.SEVERE -> HealthState.WARNING
device.availableRamBytes != null && device.availableRamBytes < 128L * 1024L *
1024L ->
HealthState.DEGRADED
device.freeStorageBytes != null && device.freeStorageBytes < 256L * 1024L * 1024L
->
HealthState.WARNING
device.apiLevel == null -> HealthState.UNKNOWN
else -> HealthState.HEALTHY
}
val payload = buildJsonObject {
put("healthState", health.name)
put("signalType", "FACT_FROM_PLATFORM_API")
put("thermalState", device.thermalState.name)
put("availableRamBytes", device.availableRamBytes?.toString() ?: "UNKNOWN")
put("freeStorageBytes", device.freeStorageBytes?.toString() ?: "UNKNOWN")
put("batteryPercent", device.batteryPercent?.toString() ?: "UNKNOWN")
put("autoRepairPerformed", false)
}.toString()
return ExecutionResult.Succeeded(
outputJsonRedacted = payload,
resultHash = CanonicalHasher.sha256Hex(payload),
adapterId = adapterId
)
}
private fun handleAppLauncherOpen(canonicalArgumentsJson: String): ExecutionResult {
val pkgName = runCatching {
json.parseToJsonElement(canonicalArgumentsJson).jsonObject["packageName"]?.jsonPrimi
tive?.content
}.getOrNull() ?: return ExecutionResult.Failed(
ErrorCode.INVALID_ARGUMENT,
"Brak pola packageName.",
adapterId,
sideEffectPossible = false
)
if (!PACKAGE_NAME_REGEX.matches(pkgName)) {
return ExecutionResult.Failed(
ErrorCode.INVALID_ARGUMENT,
"Nazwa pakietu nie przeszła walidacji.",
adapterId,
sideEffectPossible = false
)
}
val launchIntent =
appContext.packageManager.getLaunchIntentForPackage(pkgName)
?: return ExecutionResult.NeedsUserAction(
<PARSED TEXT FOR PAGE: 110 / 164>
errorCode = ErrorCode.UNSUPPORTED_CAPABILITY,
userInstruction = "Aplikacja '$pkgName' nie posiada widocznej aktywności
launchera w scoped <queries> lub nie jest zainstalowana.",
adapterId = adapterId
)
launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
return try {
appContext.startActivity(launchIntent)
val payload = buildJsonObject {
put("launchedPackage", pkgName)
put("mode", "EXPLICIT_LAUNCHER_INTENT")
}.toString()
ExecutionResult.Succeeded(
outputJsonRedacted = payload,
resultHash = CanonicalHasher.sha256Hex(payload),
adapterId = adapterId
)
} catch (sec: SecurityException) {
ExecutionResult.Failed(
ErrorCode.PERMISSION_DENIED,
"System odmówił uruchomienia aktywności: ${sec.javaClass.simpleName}.",
adapterId,
sideEffectPossible = false
)
} catch (_: ActivityNotFoundException) {
ExecutionResult.NeedsUserAction(
ErrorCode.UNSUPPORTED_CAPABILITY,
"Nie znaleziono docelowej aktywności dla '$pkgName'.",
adapterId
)
}
}
private fun readMemoryInfo(): ActivityManager.MemoryInfo? = runCatching {
val am = appContext.getSystemService(Context.ACTIVITY_SERVICE) as?
ActivityManager ?: return null
ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
}.getOrNull()
private fun readFreeStorageBytes(): Long? = runCatching {
val stat = StatFs(Environment.getDataDirectory().path)
stat.availableBytes
}.getOrNull()
private fun readThermalState(): ThermalState {
if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
ThermalState.UNKNOWN
<PARSED TEXT FOR PAGE: 111 / 164>
val pm = appContext.getSystemService(Context.POWER_SERVICE) as?
PowerManager ?: return ThermalState.UNKNOWN
return when (pm.currentThermalStatus) {
PowerManager.THERMAL_STATUS_NONE -> ThermalState.NONE
PowerManager.THERMAL_STATUS_LIGHT -> ThermalState.LIGHT
PowerManager.THERMAL_STATUS_MODERATE -> ThermalState.MODERATE
PowerManager.THERMAL_STATUS_SEVERE -> ThermalState.SEVERE
PowerManager.THERMAL_STATUS_CRITICAL -> ThermalState.CRITICAL
PowerManager.THERMAL_STATUS_EMERGENCY -> ThermalState.EMERGENCY
PowerManager.THERMAL_STATUS_SHUTDOWN -> ThermalState.SHUTDOWN
else -> ThermalState.UNKNOWN
}
}
private fun readBatteryState(): Pair<Int?, Boolean?> = runCatching {
val sticky = appContext.registerReceiver(null,
IntentFilter(Intent.ACTION_BATTERY_CHANGED))
?: return null to null
val level = sticky.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
val scale = sticky.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
val pct = if (level >= 0 && scale > 0) (level * 100) / scale else null
val status = sticky.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
val charging = when (status) {
BatteryManager.BATTERY_STATUS_CHARGING,
BatteryManager.BATTERY_STATUS_FULL -> true
BatteryManager.BATTERY_STATUS_DISCHARGING,
BatteryManager.BATTERY_STATUS_NOT_CHARGING -> false
else -> null
}
pct to charging
}.getOrDefault(null to null)
companion object {
private val PACKAGE_NAME_REGEX = Regex("^[a-zA-Z][a-zA-Z0-9_]*(\\.[a-zA-Z][a-zA-Z0-9_]*)+$")
}
}
