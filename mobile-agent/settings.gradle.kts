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
        gradlePluginPortal()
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

include(":mobileagent-domain")
include(":mobileagent-application")
include(":mobileagent-data")
include(":mobileagent-platform-android")
include(":mobileagent-mcp")
include(":mobileagent-ui")
include(":mobileagent-testing")

include(":app")
