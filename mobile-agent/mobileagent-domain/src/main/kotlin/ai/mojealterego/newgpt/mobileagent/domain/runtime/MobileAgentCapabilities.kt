package ai.mojealterego.newgpt.mobileagent.domain.runtime
import ai.mojealterego.newgpt.mobileagent.domain.model.AccessLevel
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityDescriptor
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityId
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityStatus
import ai.mojealterego.newgpt.mobileagent.domain.model.ConsentMode
import ai.mojealterego.newgpt.mobileagent.domain.model.IdempotencyMode
import ai.mojealterego.newgpt.mobileagent.domain.model.ResourceBudget
import ai.mojealterego.newgpt.mobileagent.domain.model.RiskClass
import ai.mojealterego.newgpt.mobileagent.domain.model.SideEffectClass
import ai.mojealterego.newgpt.mobileagent.domain.ports.CapabilityRegistryPort
object MobileAgentCapabilityIds {
val DEVICE_INVENTORY_READ = CapabilityId("device.inventory.read")
val DEVICE_HEALTH_READ = CapabilityId("device.health.read")
val APP_LAUNCHER_OPEN = CapabilityId("app.launcher.open")
// L2 / L3 — default-deny, executableInCurrentBuild = false
val DEVOPTIONS_GUIDE = CapabilityId("devoptions.status.guide")
val ADB_SESSION_COMMAND = CapabilityId("adb.session.command")
val LOCAL_SHELL_COMMAND = CapabilityId("system.shell.read")
val USB_DEVICE_FRAME = CapabilityId("usb.device.frame")
val ROOT_SHIZUKU_EXEC = CapabilityId("privilege.root_or_shizuku.exec")
val BOOTLOADER_FIRMWARE_ANALYZE = CapabilityId("bootloader.firmware.analyze")
val OS_DEPLOYMENT_APPLY = CapabilityId("os.deployment.apply")
val MULTI_DEVICE_ROUTE = CapabilityId("multi_device.route")
val UI_ACCESSIBILITY_ACTION = CapabilityId("ui.accessibility.action")
val HARDWARE_SENSOR_STREAM = CapabilityId("hardware.sensor.stream")
val NETWORK_CONFIG_PROBE = CapabilityId("network.diagnostics.probe")
val DEVSTUDIO_WORKSPACE_BUILD = CapabilityId("devstudio.workspace.build")
val OMNICORE_SERVICE_CALL = CapabilityId("omnicore.service.call")
}
class StaticCapabilityRegistry(
descriptors: List<CapabilityDescriptor>
) : CapabilityRegistryPort {
private val byKey: Map<Pair<CapabilityId, String>, CapabilityDescriptor> =
descriptors.associateBy { it.id to it.version }
private val latestById: Map<CapabilityId, CapabilityDescriptor> =
descriptors.groupBy { it.id }.mapValues { (_, list) -> list.maxBy { it.version } }
init {
require(byKey.size == descriptors.size) { "Wykryto duplikat capability id+version w rejestrze." }
}
override fun listAll(): List<CapabilityDescriptor> = byKey.values.sortedBy { "${it.maId}:${it.id.value}" }
override fun find(id: CapabilityId, version: String?): CapabilityDescriptor? =
if (version == null) latestById[id] else byKey[id to version]
companion object {
private const val EMPTY_OBJECT_SCHEMA =
"""{"type":"object","properties":{},"additionalProperties":false}"""
        private const val PRIVILEGED_COMMAND_SCHEMA =
            """{"type":"object","required":["commandId"],"properties":{"commandId":{"type":"string","minLength":1,"maxLength":80}},"additionalProperties":false}"""
private const val LAUNCH_APP_SCHEMA =
            """{"type":"object","required":["packageName"],"properties":{"packageName":{"type":"string","minLength":3,"maxLength":128,"pattern":"^[a-zA-Z][a-zA-Z0-9_]*(\\.[a-zA-Z][a-zA-Z0-9_]*)+$"}},"additionalProperties":false}"""
        private const val GENERIC_OBJECT_OUTPUT_SCHEMA =
"""{"type":"object","additionalProperties":true}"""
fun defaultNewGptRegistry(
        nowEpochMs: Long,
        implementationSha: String,
        executablePrivilegeCapabilities: Set<CapabilityId> = emptySet()
    ): StaticCapabilityRegistry {
fun l2l3Disabled(
id: CapabilityId,
maId: String,
title: String,
description: String,
level: AccessLevel,
risk: RiskClass,
sideEffect: SideEffectClass,
destructive: Boolean,
adapterId: String,
reason: String,
            enabled: Boolean = false,
            inputSchemaJson: String = EMPTY_OBJECT_SCHEMA
        ) = CapabilityDescriptor(
id = id,
version = "1.0.0",
title = title,
description = description,
maId = maId,
accessLevel = level,
inputSchemaJson = inputSchemaJson,
outputSchemaJson = GENERIC_OBJECT_OUTPUT_SCHEMA,
requiredPermissions = emptySet(),
preconditions = if (enabled) {
            listOf(
                "Host composition root injected the platform adapter",
                "Permission broker issued the exact one-shot JIT grant",
                "L3 requires a second platform consent gate",
                "Command must resolve from the local executable allowlist"
            )
        } else {
            listOf("Adapter implemented", "Acceptance evidence for $maId PASS", "Platform consent")
        },
riskClass = risk,
sideEffectClass = sideEffect,
destructive = destructive,
consentMode = if (level == AccessLevel.L3_SYSTEM_CRITICAL)
ConsentMode.DUAL_GATE_L3 else ConsentMode.PER_OPERATION_JIT,
timeoutMs = 15_000L,
idempotencyMode = IdempotencyMode.NON_IDEMPOTENT_RECONCILABLE,
minApiLevel = 26,
maxApiLevel = null,
platformAdapterId = adapterId,
executableInCurrentBuild = enabled,
status = if (enabled) CapabilityStatus.EXECUTABLE else CapabilityStatus.DISABLED,
statusReason = if (enabled) "Automatic privilege router configured by host." else reason,
statusChangedAtEpochMs = nowEpochMs,
evidenceRef = "SPEC-37.2-$maId",
implementationSha = implementationSha,
allowRemoteOrigin = false
)
return StaticCapabilityRegistry(
listOf(
CapabilityDescriptor(
id = MobileAgentCapabilityIds.DEVICE_INVENTORY_READ,
version = "1.0.0",
title = "Odczyt inwentarza urządzenia",
description = "Lokalny odczyt RAM, pamięci, ABI, CPU, termiki, baterii i API level.",
maId = "MA-00",
accessLevel = AccessLevel.L0_READ_ONLY,
inputSchemaJson = EMPTY_OBJECT_SCHEMA,
outputSchemaJson = GENERIC_OBJECT_OUTPUT_SCHEMA,
requiredPermissions = emptySet(),
preconditions = listOf("Urządzenie lokalne aktywne"),
riskClass = RiskClass.LOW,
sideEffectClass = SideEffectClass.NONE,
destructive = false,
consentMode = ConsentMode.SESSION_LOCAL,
timeoutMs = 5_000L,
idempotencyMode = IdempotencyMode.PURE_READ_ONLY,
minApiLevel = 26,
maxApiLevel = null,
platformAdapterId = "android-local-device-adapter",
executableInCurrentBuild = true,
status = CapabilityStatus.EXECUTABLE,
statusReason = "Zakres L0 dostępny przez publiczne API Androida.",
statusChangedAtEpochMs = nowEpochMs,
evidenceRef = "SPEC-37.1-L0",
implementationSha = implementationSha,
resourceBudget = ResourceBudget(
minAvailableRamBytes = 32L * 1024L * 1024L,
minFreeStorageBytes = 0L,
minBatteryPercent = 0,
allowOnSevereThermal = true,
maxRuntimeMs = 5_000L
),
allowRemoteOrigin = false
),
CapabilityDescriptor(
id = MobileAgentCapabilityIds.DEVICE_HEALTH_READ,
version = "1.0.0",
title = "Odczyt diagnostyki zdrowia",
description = "Ocena kondycji urządzenia bez modyfikacji ustawień.",
maId = "MA-15",
accessLevel = AccessLevel.L0_READ_ONLY,
inputSchemaJson = EMPTY_OBJECT_SCHEMA,
outputSchemaJson = GENERIC_OBJECT_OUTPUT_SCHEMA,
requiredPermissions = emptySet(),
preconditions = listOf("Urządzenie lokalne aktywne"),
riskClass = RiskClass.LOW,
sideEffectClass = SideEffectClass.NONE,
destructive = false,
consentMode = ConsentMode.SESSION_LOCAL,
timeoutMs = 5_000L,
idempotencyMode = IdempotencyMode.PURE_READ_ONLY,
minApiLevel = 26,
maxApiLevel = null,
platformAdapterId = "android-local-device-adapter",
executableInCurrentBuild = true,
status = CapabilityStatus.EXECUTABLE,
statusReason = "Zakres L0 diagnostyki read-only.",
statusChangedAtEpochMs = nowEpochMs,
evidenceRef = "SPEC-37.1-L0",
implementationSha = implementationSha,
resourceBudget = ResourceBudget(
minAvailableRamBytes = 32L * 1024L * 1024L,
minFreeStorageBytes = 0L,
minBatteryPercent = 0,
allowOnSevereThermal = true,
maxRuntimeMs = 5_000L
),
allowRemoteOrigin = false
),
CapabilityDescriptor(
id = MobileAgentCapabilityIds.APP_LAUNCHER_OPEN,
version = "1.0.0",
title = "Uruchomienie wskazanej aplikacji",
description = "Jawne uruchomienie aktywności launchera dla zweryfikowanej nazwy pakietu.",
maId = "MA-02",
accessLevel = AccessLevel.L1_USER_VISIBLE,
inputSchemaJson = LAUNCH_APP_SCHEMA,
outputSchemaJson = GENERIC_OBJECT_OUTPUT_SCHEMA,
requiredPermissions = emptySet(),
preconditions = listOf("Pakiet widoczny w scoped <queries>", "Zgoda JIT"),
riskClass = RiskClass.MEDIUM,
sideEffectClass = SideEffectClass.REVERSIBLE,
destructive = false,
consentMode = ConsentMode.PER_OPERATION_JIT,
timeoutMs = 8_000L,
idempotencyMode =
IdempotencyMode.NON_IDEMPOTENT_RECONCILABLE,
minApiLevel = 26,
maxApiLevel = null,
platformAdapterId = "android-local-device-adapter",
executableInCurrentBuild = true,
status = CapabilityStatus.EXECUTABLE,
statusReason = "Zakres L1 z walidacją nazwy pakietu i zgodą JIT.",
statusChangedAtEpochMs = nowEpochMs,
evidenceRef = "SPEC-37.1-L1",
implementationSha = implementationSha,
allowRemoteOrigin = false
),
l2l3Disabled(
MobileAgentCapabilityIds.LOCAL_SHELL_COMMAND,
"MA-04-SHELL",
"Lokalny Shell (katalog read-only)",
"Stały katalog poleceń diagnostycznych działających przez lokalny Shell; bez dowolnego tekstu skryptu.",
AccessLevel.L2_PRIVILEGED,
RiskClass.HIGH,
SideEffectClass.NONE,
false,
"android-automatic-privilege-router",
"Aktywny wyłącznie po konfiguracji routera i zgody JIT.",
enabled = MobileAgentCapabilityIds.LOCAL_SHELL_COMMAND in executablePrivilegeCapabilities,
inputSchemaJson = PRIVILEGED_COMMAND_SCHEMA
),
l2l3Disabled(MobileAgentCapabilityIds.DEVOPTIONS_GUIDE, "MA-03", "Opcje programistyczne", "Przewodnik i walidacja stanu opcji programistycznych.",
AccessLevel.L2_PRIVILEGED, RiskClass.HIGH, SideEffectClass.NONE, false, "android-devoptions-failclosed", "executableInCurrentBuild=false — wymaga odbioru MA-03."),
l2l3Disabled(MobileAgentCapabilityIds.ADB_SESSION_COMMAND, "MA-04",
"Silnik ADB", "Autoryzowane polecenia ADB USB/Wireless.", AccessLevel.L2_PRIVILEGED,
RiskClass.HIGH, SideEffectClass.DESTRUCTIVE, true, "android-adb-failclosed",
"executableInCurrentBuild=false — brak aktywnego pairing i odbioru MA-04.",
            enabled = MobileAgentCapabilityIds.ADB_SESSION_COMMAND in executablePrivilegeCapabilities,
            inputSchemaJson = PRIVILEGED_COMMAND_SCHEMA),
l2l3Disabled(MobileAgentCapabilityIds.USB_DEVICE_FRAME, "MA-05", "Most USB Host", "Ramkowana komunikacja z akcesoriami USB.", AccessLevel.L2_PRIVILEGED,
RiskClass.HIGH, SideEffectClass.REVERSIBLE, false, "android-usb-failclosed",
"executableInCurrentBuild=false — wymaga odbioru MA-05."),
l2l3Disabled(MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC, "MA-06",
"Root i Shizuku", "Broker uprzywilejowanych poleceń.",
AccessLevel.L3_SYSTEM_CRITICAL, RiskClass.CRITICAL,
SideEffectClass.IRREVERSIBLE_SYSTEM, true, "android-privilege-failclosed",
"executableInCurrentBuild=false — L3 zablokowane.",
            enabled = MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC in executablePrivilegeCapabilities,
            inputSchemaJson = PRIVILEGED_COMMAND_SCHEMA),
l2l3Disabled(MobileAgentCapabilityIds.BOOTLOADER_FIRMWARE_ANALYZE, "MA-07",
"Analiza Bootloader/Firmware", "Weryfikacja manifestów, AVB, SHA-256 i podpisów.",
AccessLevel.L3_SYSTEM_CRITICAL, RiskClass.CRITICAL, SideEffectClass.NONE, false,
"android-bootloader-failclosed", "executableInCurrentBuild=false — wymaga odbioru MA-07."),
l2l3Disabled(MobileAgentCapabilityIds.OS_DEPLOYMENT_APPLY, "MA-08",
"Wdrożenie OS", "Kontrolowany przepływ instalacji firmware/OS.",
AccessLevel.L3_SYSTEM_CRITICAL, RiskClass.CRITICAL,
SideEffectClass.IRREVERSIBLE_SYSTEM, true, "android-osdeploy-failclosed",
"executableInCurrentBuild=false — L3 zablokowane."),
l2l3Disabled(MobileAgentCapabilityIds.MULTI_DEVICE_ROUTE, "MA-09",
"Routing wielu urządzeń", "Zdalne delegowanie zadań między sparowanymi urządzeniami.",
AccessLevel.L2_PRIVILEGED, RiskClass.HIGH, SideEffectClass.REVERSIBLE, false,
"android-multidevice-failclosed", "executableInCurrentBuild=false — aktywne tylko local-device."),
l2l3Disabled(MobileAgentCapabilityIds.UI_ACCESSIBILITY_ACTION, "MA-10",
"Automatyzacja UI", "Akcje przez AccessibilityService / OCR.",
AccessLevel.L2_PRIVILEGED, RiskClass.HIGH, SideEffectClass.DESTRUCTIVE, true,
"android-accessibility-failclosed", "executableInCurrentBuild=false — brak deklaracji AccessibilityService."),
l2l3Disabled(MobileAgentCapabilityIds.HARDWARE_SENSOR_STREAM,
"MA-11", "Strumień sensorów", "Kontrolowany odczyt SensorManager z budżetem baterii.",
AccessLevel.L2_PRIVILEGED, RiskClass.MEDIUM, SideEffectClass.NONE, false, "android-sensors-failclosed", "executableInCurrentBuild=false — aktywna kontrola sensorów wstrzymana."),
l2l3Disabled(MobileAgentCapabilityIds.NETWORK_CONFIG_PROBE, "MA-12",
"Sieć i łączność", "Diagnostyka i przepływy systemowe sieci.",
AccessLevel.L2_PRIVILEGED, RiskClass.MEDIUM, SideEffectClass.NONE, false, "android-network-failclosed", "executableInCurrentBuild=false — aktywna konfiguracja sieci wstrzymana."),
l2l3Disabled(MobileAgentCapabilityIds.DEVSTUDIO_WORKSPACE_BUILD,
"MA-13", "Development Studio", "Ograniczony runner buildów SDK/NDK/Rust.",
AccessLevel.L2_PRIVILEGED, RiskClass.HIGH, SideEffectClass.DESTRUCTIVE, false,
"android-devstudio-failclosed", "executableInCurrentBuild=false — wymaga odbioru MA-13."),
l2l3Disabled(MobileAgentCapabilityIds.OMNICORE_SERVICE_CALL, "MA-14",
"Integracja OmniCore", "Wersjonowane kontrakty 7.1/8/17 PRO (UniFFI/Zenoh).",
AccessLevel.L2_PRIVILEGED, RiskClass.HIGH, SideEffectClass.REVERSIBLE, false,
"omnicore-bridge-failclosed", "executableInCurrentBuild=false — brak żywych adapterów OmniCore.")
)
)
}
}
}
