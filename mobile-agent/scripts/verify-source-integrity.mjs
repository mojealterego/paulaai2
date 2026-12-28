#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";

const root = process.cwd();
const paths = [
  "mobileagent-domain/src/main/kotlin/ai/mojealterego/newgpt/mobileagent/domain/runtime/MobileAgentCapabilities.kt",
  "mobileagent-application/src/main/kotlin/ai/mojealterego/newgpt/mobileagent/application/privilege/AutomaticPrivilegeRouter.kt",
  "mobileagent-application/src/main/kotlin/ai/mojealterego/newgpt/mobileagent/application/privilege/DefaultMobileAgentCommandResolver.kt",
  "mobileagent-platform-android/src/main/kotlin/ai/mojealterego/newgpt/mobileagent/platform/AndroidProcessPrivilegeTransport.kt",
  "mobileagent-platform-android/src/main/kotlin/ai/mojealterego/newgpt/mobileagent/platform/AndroidMobileAgentRuntimeFactory.kt",
  "mobileagent-platform-android/src/main/kotlin/ai/mojealterego/newgpt/mobileagent/platform/DefaultAutomaticPrivilegeAdapters.kt",
  "native/omnicore-bridge/src/lib.rs",
  "native/omnicore-bridge/src/omnicore_bridge.udl"
];

function fail(message) {
  throw new Error(message);
}

async function source(path) {
  try {
    return (await readFile(resolve(root, path), "utf8")).replace(/\r\n/g, "\n");
  } catch (error) {
    fail("Missing or unreadable source " + path + ": " + error.message);
  }
}

const contents = new Map();
for (const path of paths) contents.set(path, await source(path));

async function collectSourceFiles(relativeDirectory = ".") {
  const directoryEntries = await readdir(resolve(root, relativeDirectory), { withFileTypes: true });
  const result = [];
  for (const entry of directoryEntries) {
    if (entry.isDirectory()) {
      if ([".git", ".gradle", "build", "out"].includes(entry.name)) continue;
      result.push(...await collectSourceFiles(join(relativeDirectory, entry.name)));
    } else if (entry.isFile() && /\.(kt|kts|rs|udl|toml|xml|properties)$/.test(entry.name)) {
      result.push(join(relativeDirectory, entry.name));
    }
  }
  return result;
}

const sourceFiles = await collectSourceFiles();
const staleMarkers = [
  "PARSED TEXT FOR PAGE",
  "PARSED PAGE:",
  "[span_",
  "UNPINNED_LOCAL",
  "UNPINNED_" + "PLACEHOLDER",
  "TODO",
  "FIXME"
];
for (const relativePath of sourceFiles) {
  const content = await source(relativePath);
  const marker = staleMarkers.find(value => content.includes(value));
  if (marker) fail("Source marker " + marker + " remains in " + relativePath);
}

const wrapperProperties = await source("gradle/wrapper/gradle-wrapper.properties");
const distributionUrlLine = wrapperProperties.split("\n").find(line => line.startsWith("distributionUrl="));
const checksumLine = wrapperProperties.split("\n").find(line => line.startsWith("distributionSha256Sum="));
if (!distributionUrlLine ||
    distributionUrlLine.startsWith("distributionUrl=https\\\\://") ||
    !distributionUrlLine.startsWith("distributionUrl=https\\://")) {
  fail("Gradle Wrapper distributionUrl must use one escaped colon separator.");
}
if (!checksumLine || !/^distributionSha256Sum=[0-9a-f]{64}$/.test(checksumLine)) {
  fail("Gradle Wrapper distribution SHA-256 is missing or malformed.");
}

const catalog = await source("gradle/libs.versions.toml");
for (const requiredVersion of [
  'agp = "9.6.0"',
  'kotlin = "2.5.0"',
  'ksp = "2.3.16"',
  'serialization = "1.13.0"',
  'room3 = "3.0.3"',
  'composeBom = "2026.08.00"'
]) {
  if (!catalog.includes(requiredVersion)) {
    fail("Version catalog is missing required compatible pin: " + requiredVersion);
  }
}

const databaseSource = await source(
  "mobileagent-data/src/main/kotlin/ai/mojealterego/newgpt/mobileagent/data/db/MobileAgentDaosAndDatabase.kt"
);
if (!databaseSource.includes("Migration(1, 2) { connection ->") ||
    databaseSource.includes("object : Migration(")) {
  fail("Room 3 migration must use its suspending SQLiteConnection lambda API.");
}
const databaseFactory = await source(
  "mobileagent-data/src/main/kotlin/ai/mojealterego/newgpt/mobileagent/data/db/MobileAgentDatabaseFactory.kt"
);
if (!databaseFactory.includes("BundledSQLiteDriver()") ||
    !databaseFactory.includes(".setDriver(driver)") ||
    !databaseFactory.includes(".setQueryCoroutineContext(Dispatchers.IO)")) {
  fail("Room 3 database factory is missing the bundled SQLite driver configuration.");
}

const settings = await source("settings.gradle.kts");
for (const module of [
  "mobileagent-domain",
  "mobileagent-application",
  "mobileagent-data",
  "mobileagent-platform-android",
  "mobileagent-mcp",
  "mobileagent-ui",
  "mobileagent-testing",
  "app"
]) {
  if (!settings.includes('include(":' + module + '")')) {
    fail("Gradle settings do not include module " + module);
  }
}

const factory = contents.get(
  "mobileagent-platform-android/src/main/kotlin/ai/mojealterego/newgpt/mobileagent/platform/AndroidMobileAgentRuntimeFactory.kt"
);
if (!factory.includes("MobileAgentCapabilityIds.LOCAL_SHELL_COMMAND") ||
    !factory.includes("MobileAgentCapabilityIds.ROOT_SHIZUKU_EXEC") ||
    factory.includes("MobileAgentCapabilityIds.ADB_SESSION_COMMAND")) {
  fail("Runtime host must enable Local Shell and Root only; ADB pairing remains disabled.");
}

const router = contents.get(
  "mobileagent-application/src/main/kotlin/ai/mojealterego/newgpt/mobileagent/application/privilege/AutomaticPrivilegeRouter.kt"
);
if (!router.includes("PrivilegeChannel.SHELL -> 0") ||
    !router.includes("PrivilegeChannel.SHIZUKU -> 1") ||
    !router.includes("PrivilegeChannel.ROOT -> 2") ||
    !router.includes("fallbackSafeOnPermissionDenied")) {
  fail("Privilege router channel order or permission fallback contract is missing.");
}

const udl = contents.get("native/omnicore-bridge/src/omnicore_bridge.udl");
const rust = contents.get("native/omnicore-bridge/src/lib.rs");
const udlHash = createHash("sha256").update(udl.trimEnd() + "\n", "utf8").digest("hex");
const contractConstant = rust.match(/const CONTRACT_SHA256: &str = "([0-9a-f]{64})";/);
if (!contractConstant || contractConstant[1] !== udlHash) {
  fail("Rust CONTRACT_SHA256 does not match the canonical UDL file.");
}

const canonicalFingerprint = paths
  .slice()
  .sort((a, b) => a.localeCompare(b))
  .map(path => path + "\n" + contents.get(path).trimEnd() + "\n")
  .join("");
const actualFingerprint = createHash("sha256").update(canonicalFingerprint, "utf8").digest("hex");
const fingerprintSource = await source(
  "mobileagent-domain/src/main/kotlin/ai/mojealterego/newgpt/mobileagent/domain/runtime/MobileAgentBuildFingerprint.kt"
);
const expectedFingerprint = fingerprintSource.match(/SHA256:\s*String\s*=\s*"([0-9a-f]{64})"/);
if (!expectedFingerprint || expectedFingerprint[1] !== actualFingerprint) {
  fail("MobileAgentBuildFingerprint does not match the canonical privileged source set.");
}

console.log(JSON.stringify({
  status: "SOURCE_INTEGRITY_PASS",
  sourceFiles: paths.length,
  udlSha256: udlHash,
  buildFingerprint: actualFingerprint,
  enabledCapabilities: ["system.shell.read", "privilege.root_or_shizuku.exec"],
  disabledUntilImplemented: ["adb.session.command", "omnicore.service.call"]
}, null, 2));
