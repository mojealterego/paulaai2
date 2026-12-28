pluginManagement {
repositories {
google {
content {
includeGroupByRegex("com\\.android.*")
includeGroupByRegex("com\\.google.*")
includeGroupByRegex("androidx.*")
}
}
mavenCentral()
gradleP[span_14](start_span)[span_14]
(end_span)luginPortal()
}
}
dependencyResolutionManagement {
repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
repositories {
google()
mavenCentral()
}
}
rootProject.name = "NewGPT-MobileAgent"
<PARSED TEXT FOR PAGE: 6 / 164>
include(":mobileagent-domain")
include(":mobileagent-application")
include(":mobileagent-data")
include(":mobileagent-platform-android")
include(":mobileagent-mcp")
include(":mobileagent-ui")
include(":mobileagent-testing")
