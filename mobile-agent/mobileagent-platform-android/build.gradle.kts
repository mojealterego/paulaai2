plugins {
alias(libs.plugins.android.library)
alias(libs.plugins.kotlin.serialization)
}
android {
namespace = "ai.mojealterego.newgpt.mobileagent.platform"
compileSdk = libs.versions.compileSdk.get().toInt()
defaultConfig {
minSdk = libs.versions.minSdk.get().toInt()
}
compileOptions {
sourceCompatibility = JavaVersion.VERSION_17
targetCompatibility = JavaVersion.VERSION_17
}
}
dependencies {
api(project(":mobileagent-domain"))
implementation(project(":mobileagent-application"))
implementation(project(":mobileagent-data"))
implementation(libs.kotlinx.coroutines.android)
}
