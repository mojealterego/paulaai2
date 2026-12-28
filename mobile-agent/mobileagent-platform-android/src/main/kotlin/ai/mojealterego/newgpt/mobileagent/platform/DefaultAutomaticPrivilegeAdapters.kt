package ai.mojealterego.newgpt.mobileagent.platform

import ai.mojealterego.newgpt.mobileagent.application.privilege.AutomaticPrivilegeL2L3Adapter
import ai.mojealterego.newgpt.mobileagent.application.privilege.DefaultMobileAgentCommandResolver
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeCommandResolver
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeCommandTransport
import ai.mojealterego.newgpt.mobileagent.application.privilege.PrivilegeChannel
import ai.mojealterego.newgpt.mobileagent.domain.ports.L2L3AdapterPort

/**
 * Creates an executable automatic router while retaining fail-closed handling
 * for every privileged capability that has no implementation yet.
 */
object DefaultAutomaticPrivilegeAdapters {
    fun create(
        commandResolver: PrivilegeCommandResolver = DefaultMobileAgentCommandResolver(),
        shizukuTransport: PrivilegeCommandTransport? = null
    ): List<L2L3AdapterPort> {
        require(shizukuTransport == null || shizukuTransport.channel == PrivilegeChannel.SHIZUKU) {
            "Injected Shizuku transport must identify itself as SHIZUKU."
        }
        val transports = buildList {
            add(AndroidProcessPrivilegeTransport(PrivilegeChannel.SHELL))
            shizukuTransport?.let(::add)
            add(AndroidProcessPrivilegeTransport(PrivilegeChannel.ROOT))
        }
        val router = AutomaticPrivilegeL2L3Adapter(transports, commandResolver)
        val replacedCapabilities = router.capabilities
        return DefaultFailClosedAdapters.all()
            .filterNot { adapter -> adapter.capabilities.any { it in replacedCapabilities } } +
            router
    }
}
