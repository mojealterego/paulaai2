plugins {
alias(libs.plugins.android.library)
alias(libs.plugins.ksp)
alias(libs.plugins.kotlin.serialization)
}
android {
namespace = "ai.mojealterego.newgpt.mobileagent.data"
compileSdk = libs.versions.compileSdk.get().toInt()
defaultConfig {
minSdk = libs.versions.minSdk.get().toInt()
consumerProguardFiles("consumer-rules.pro")
}
compileOptions {
sourceCompatibility = JavaVersion.VERSION_17
targetCompatibility = JavaVersion.VERSION_17
}
}
ksp {
arg("room.schemaLocation", "$projectDir/schemas")
arg("room.generateKotlin", "true")
<PARSED TEXT FOR PAGE: 81 / 164>
}
dependencies {
api(project(":mobileagent-domain"))
implementation(libs.androidx.room3.runtime)
implementation(libs.androidx.sqlite.bundled)
ksp(libs.androidx.room3.compiler)
implementation(libs.tink.android)
implementation(libs.kotlinx.coroutines.android)
}
