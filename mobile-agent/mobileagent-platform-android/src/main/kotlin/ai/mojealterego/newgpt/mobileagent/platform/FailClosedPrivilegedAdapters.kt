package ai.mojealterego.newgpt.mobileagent.platform
import android.content.Context
import android.content.Intent
import android.provider.Settings
import ai.mojealterego.newgpt.mobileagent.domain.model.CapabilityId
<PARSED TEXT FOR PAGE: 112 / 164>
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionRequest
import ai.mojealterego.newgpt.mobileagent.domain.model.ExecutionResult
import ai.mojealterego.newgpt.mobileagent.domain.ports.L2L3AdapterPort
import ai.mojealterego.newgpt.mobileagent.domain.runtime.MobileAgentCapabilityIds
class FailClosedL2L3Adapter(
override val adapterId: String,
override val maId: String,
override val capabilities: Set<CapabilityId>,
private val holdReason: String
) : L2L3AdapterPort {
override val executableInCurrentBuild: Boolean = false
override suspend fun invoke(request: ExecutionRequest): ExecutionResult =
ExecutionResult.Unsupported(
maId = maId,
reason = "$holdReason (executableInCurrentBuild=false)",
adapterId = adapterId
)
}
object DeveloperOptionsSettingsHelper {
/**
* Jawny intent otwierający ekran Opcji programistycznych (MA-03) —
* użytkownik samodzielnie wykonuje ewentualną zmianę systemową.
*/
fun buildOpenDeveloperSettingsIntent(context: Context): Intent? {
val intent = Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS)
.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
return intent.takeIf { it.resolveActivity(context.packageManager) != null }
}
}
object DefaultFailClosedAdapters {
fun all(): List<FailClosedL2L3Adapter> = listOf(
FailClosedL2L3Adapter("android-devoptions-failclosed", "MA-03",
setOf(MobileAgentCapabilityIds.DEVOPTIONS_GUIDE), "Wymaga ręcznej aktywacji i
odbioru MA-03"),
FailClosedL2L3Adapter("android-adb-failclosed", "MA-04",
setOf(MobileAgentCapabilityIds.ADB_SESSION_COMMAND), "Brak autoryzowanej sesji
ADB i odbioru MA-04"),
FailClosedL2L3Adapter("android-usb-failclosed", "MA-05",
setOf(MobileAgentCapabilityIds.USB_DEVICE_FRAME), "Brak wdrożonego mostu USB
Host (MA-05)"),
FailClosedL2L3Adapter("android-privilege-failclosed", "MA-06",
setOf(MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC), "Operacja L3 Shizuku/root
zablokowana"),
<PARSED TEXT FOR PAGE: 113 / 164>
FailClosedL2L3Adapter("android-bootloader-failclosed", "MA-07",
setOf(MobileAgentCapabilityIds.BOOTLOADER_FIRMWARE_ANALYZE), "Brak adaptera
analizy bootloadera/AVB (MA-07)"),
FailClosedL2L3Adapter("android-osdeploy-failclosed", "MA-08",
setOf(MobileAgentCapabilityIds.OS_DEPLOYMENT_APPLY), "Flashowanie/wdrażanie OS
(L3) zablokowane"),
FailClosedL2L3Adapter("android-multidevice-failclosed", "MA-09",
setOf(MobileAgentCapabilityIds.MULTI_DEVICE_ROUTE), "Aktywny wyłącznie local-device"),
FailClosedL2L3Adapter("android-accessibility-failclosed", "MA-10",
setOf(MobileAgentCapabilityIds.UI_ACCESSIBILITY_ACTION), "Brak deklaracji i zgody
AccessibilityService"),
FailClosedL2L3Adapter("android-sensors-failclosed", "MA-11",
setOf(MobileAgentCapabilityIds.HARDWARE_SENSOR_STREAM), "Aktywna kontrola
sensorów wstrzymana (MA-11)"),
FailClosedL2L3Adapter("android-network-failclosed", "MA-12",
setOf(MobileAgentCapabilityIds.NETWORK_CONFIG_PROBE), "Aktywna zmiana sieci
wstrzymana (MA-12)"),
FailClosedL2L3Adapter("android-devstudio-failclosed", "MA-13",
setOf(MobileAgentCapabilityIds.DEVSTUDIO_WORKSPACE_BUILD), "Runner buildów
wstrzymany (MA-13)"),
FailClosedL2L3Adapter("omnicore-bridge-failclosed", "MA-14",
setOf(MobileAgentCapabilityIds.OMNICORE_SERVICE_CALL), "Brak zweryfikowanych
adapterów OmniCore 7.1/8/17 PRO")
)
}
