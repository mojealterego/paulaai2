package ai.mojealterego.newgpt.mobileagent.platform
import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.SystemClock
import ai.mojealterego.newgpt.mobileagent.domain.model.DeviceId
import ai.mojealterego.newgpt.mobileagent.domain.model.PermissionSnapshot
import ai.mojealterego.newgpt.mobileagent.domain.ports.ClockPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.PermissionSnapshotPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.SecureRandomPort
import java.util.UUID
class AndroidClockPort : ClockPort {
override fun nowEpochMs(): Long = System.currentTimeMillis()
override fun monotonicMs(): Long = SystemClock.elapsedRealtime()
}
<PARSED TEXT FOR PAGE: 114 / 164>
class JvmSecureRandomPort : SecureRandomPort {
override fun nextUuidString(): String = UUID.randomUUID().toString()
}
class AndroidPermissionSnapshotPort(
context: Context,
private val clock: ClockPort
) : PermissionSnapshotPort {
private val appContext = context.applicationContext
private val inspectedPermissions = listOf(
Manifest.permission.INTERNET,
Manifest.permission.ACCESS_NETWORK_STATE,
Manifest.permission.RECORD_AUDIO
)
override suspend fun capture(deviceId: DeviceId): PermissionSnapshot {
val granted = mutableSetOf<String>()
val denied = mutableSetOf<String>()
for (perm in inspectedPermissions) {
val state = appContext.checkSelfPermission(perm)
if (state == PackageManager.PERMISSION_GRANTED) {
granted.add(perm)
} else {
denied.add(perm)
}
}
return PermissionSnapshot(
deviceId = deviceId,
capturedAtEpochMs = clock.nowEpochMs(),
grantedPermissions = granted,
deniedPermissions = denied,
specialServicesActive = emptySet(),
source = "Context.checkSelfPermission"
)
}
}
