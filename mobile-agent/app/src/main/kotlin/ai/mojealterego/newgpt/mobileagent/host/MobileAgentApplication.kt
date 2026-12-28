package ai.mojealterego.newgpt.mobileagent.host

import android.app.Application
import ai.mojealterego.newgpt.mobileagent.application.runtime.MobileAgentRuntime
import ai.mojealterego.newgpt.mobileagent.domain.security.SecretRedactor
import ai.mojealterego.newgpt.mobileagent.platform.AndroidMobileAgentRuntimeFactory
import ai.mojealterego.newgpt.mobileagent.platform.AndroidMobileAgentRuntimeGraph
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed interface MobileAgentBootState {
    data object Booting : MobileAgentBootState
    data class Ready(val runtime: MobileAgentRuntime) : MobileAgentBootState
    data class Failed(val message: String) : MobileAgentBootState
}

class MobileAgentApplication : Application() {
    private val applicationScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val mutableBootState = MutableStateFlow<MobileAgentBootState>(MobileAgentBootState.Booting)
    val bootState: StateFlow<MobileAgentBootState> = mutableBootState.asStateFlow()

    @Volatile
    private var runtimeGraph: AndroidMobileAgentRuntimeGraph? = null

    override fun onCreate() {
        super.onCreate()
        applicationScope.launch {
            try {
                val graph = AndroidMobileAgentRuntimeFactory.create(this@MobileAgentApplication)
                graph.initialize()
                runtimeGraph = graph
                mutableBootState.value = MobileAgentBootState.Ready(graph.runtime)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                mutableBootState.value = MobileAgentBootState.Failed(
                    SecretRedactor.redactText(error.message ?: "Mobile Agent startup failed.")
                )
            }
        }
    }

    override fun onTerminate() {
        applicationScope.cancel()
        runtimeGraph?.close()
        runtimeGraph = null
        super.onTerminate()
    }
}
