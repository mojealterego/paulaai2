#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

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

for (const [path, content] of contents) {
  if (/<PARSED(?: TEXT FOR)? PAGE:\s*\d+\s*\/\s*164>/i.test(content)) {
    fail("PDF page marker remains in " + path);
  }
  if (/\[span_\d+\]\((?:start|end)_span\)/.test(content)) {
    fail("PDF span marker remains in " + path);
  }
  if (/UNPINNED_LOCAL|UNPINNED_PLACEHOLDER|TODO|FIXME/.test(content)) {
    fail("Unpinned value or unresolved marker remains in " + path);
  }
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
