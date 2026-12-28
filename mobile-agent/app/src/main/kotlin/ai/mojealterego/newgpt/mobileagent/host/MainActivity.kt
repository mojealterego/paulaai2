package ai.mojealterego.newgpt.mobileagent.host

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import ai.mojealterego.newgpt.mobileagent.ui.MobileAgentCard
import ai.mojealterego.newgpt.mobileagent.ui.MobileAgentViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val hostApplication = application as MobileAgentApplication
        val composeView = ComposeView(this).apply {
            setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed)
            setContent {
                MaterialTheme {
                    val bootState by hostApplication.bootState.collectAsState()
                    when (val state = bootState) {
                        MobileAgentBootState.Booting -> BootScreen("Uruchamianie Mobile Agent i odzyskiwanie zadań…")
                        is MobileAgentBootState.Failed -> BootScreen("Błąd uruchomienia: ${state.message}")
                        is MobileAgentBootState.Ready -> {
                            val factory = remember(state.runtime) {
                                object : ViewModelProvider.Factory {
                                    override fun <T : ViewModel> create(modelClass: Class<T>): T {
                                        if (!modelClass.isAssignableFrom(MobileAgentViewModel::class.java)) {
                                            throw IllegalArgumentException("Unsupported ViewModel type: ${modelClass.name}")
                                        }
                                        @Suppress("UNCHECKED_CAST")
                                        return MobileAgentViewModel(state.runtime) as T
                                    }
                                }
                            }
                            val viewModel = remember(state.runtime) {
                                ViewModelProvider(this@MainActivity, factory)[MobileAgentViewModel::class.java]
                            }
                            MobileAgentCard(viewModel = viewModel, modifier = Modifier.fillMaxSize())
                        }
                    }
                }
            }
        }
        setContentView(composeView)
    }
}

@Composable
private fun BootScreen(message: String) {
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier.fillMaxSize().padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            CircularProgressIndicator()
            Text(message, modifier = Modifier.padding(top = 16.dp), style = MaterialTheme.typography.bodyMedium)
        }
    }
}
