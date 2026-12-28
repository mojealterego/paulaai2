plugins {
alias(libs.plugins.kotlin.jvm)
}
java {
sourceCompatibility = JavaVersion.VERSION_17
targetCompatibility = JavaVersion.VERSION_17
}
kotlin {
jvmToolchain(17)
}
dependencies {
api(project(":mobileagent-domain"))
api(project(":mobileagent-application"))
api(project(":mobileagent-mcp"))
testImplementation(libs.kotlin.test)
testImplementation(libs.kotlinx.coroutines.test)
}
tasks.test {
useJUnit()
}
