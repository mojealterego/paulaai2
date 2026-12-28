use std::error::Error;
use std::fmt;
uniffi::include_scaffolding!("omnicore_bridge");
const SUPPORTED_PROTOCOL_VERSION: u32 = 1;
const MAX_PAYLOAD_BYTES: usize = 32 * 1024;
const ALLOWED_NAMESPACE_PREFIX: &str = "newgpt/omnicore/";
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum BridgeError {
UnsupportedProtocolVersion,
UnsupportedOmniCoreVersion,
InvalidPeerIdentity,
NamespaceViolation,
PayloadTooLarge,
AdapterNotBound,
}
impl fmt::Display for BridgeError {
fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
let msg = match self {
BridgeError::UnsupportedProtocolVersion => "Nieobsługiwana wersja protokołu
mostu natywnego.",
BridgeError::UnsupportedOmniCoreVersion => "Nieznana lub nieobsługiwana wersja
systemu OmniCore.",
BridgeError::InvalidPeerIdentity => "Nieprawidłowa tożsamość peera.",
BridgeError::NamespaceViolation => "Naruszenie przestrzeni nazw Zenoh.",
<PARSED TEXT FOR PAGE: 129 / 164>
BridgeError::PayloadTooLarge => "Rozmiar ładunku przekracza limit 32 KiB.",
BridgeError::AdapterNotBound => "Adapter dla tej wersji OmniCore nie jest
powiązany (fail-closed).",
};
f.write_str(msg)
}
}
impl Error for BridgeError {}
#[derive(Debug, Clone)]
pub struct BridgeRequest {
pub protocol_version: u32,
pub omnicore_version: String,
pub peer_identity: String,
pub topic_namespace: String,
pub capability_id: String,
pub payload: Vec<u8>,
}
#[derive(Debug, Clone)]
pub struct BridgeResponse {
pub protocol_version: u32,
pub resolved_version: String,
pub executable_in_current_build: bool,
pub status: String,
pub message: String,
}
#[derive(Debug, Clone)]
pub struct CompatibilityManifest {
pub omnicore_version: String,
pub contract_sha: String,
pub adapter_bound: bool,
pub status: String,
}
fn validate_peer_identity(peer: &str) -> bool {
!peer.is_empty()
&& peer.len() <= 128
&& peer
.bytes()
.all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.' || b == b':')
}
fn validate_namespace(ns: &str) -> bool {
if !ns.starts_with(ALLOWED_NAMESPACE_PREFIX) || ns.len() > 160 {
return false;
<PARSED TEXT FOR PAGE: 130 / 164>
}
!ns.contains("..") && !ns.contains('*') && !ns.contains('?') && !ns.contains('\\')
}
fn resolve_known_version(version_tag: &str) -> Option<&'static str> {
match version_tag.trim() {
"7.1" => Some("OmniCore-7.1"),
"8" => Some("OmniCore-8"),
"17 PRO" | "17PRO" => Some("OmniCore-17-PRO"),
_ => None,
}
}
pub fn get_manifest_for_version(version_tag: String) -> CompatibilityManifest {
match resolve_known_version(&version_tag) {
Some(resolved) => CompatibilityManifest {
omnicore_version: resolved.to_string(),
contract_sha: "UNPINNED_PLACEHOLDER_MA14".to_string(),
adapter_bound: false,
status: "UNSUPPORTED_IN_CURRENT_BUILD".to_string(),
},
None => CompatibilityManifest {
omnicore_version: "UNKNOWN".to_string(),
contract_sha: "NONE".to_string(),
adapter_bound: false,
status: "UNKNOWN_VERSION_FAIL_CLOSED".to_string(),
},
}
}
pub fn invoke_contract(request: BridgeRequest) -> Result<BridgeResponse, BridgeError> {
if request.protocol_version != SUPPORTED_PROTOCOL_VERSION {
return Err(BridgeError::UnsupportedProtocolVersion);
}
if request.payload.len() > MAX_PAYLOAD_BYTES {
return Err(BridgeError::PayloadTooLarge);
}
if !validate_peer_identity(&request.peer_identity) {
return Err(BridgeError::InvalidPeerIdentity);
}
if !validate_namespace(&request.topic_namespace) {
return Err(BridgeError::NamespaceViolation);
}
let _resolved = resolve_known_version(&request.omnicore_version)
.ok_or(BridgeError::UnsupportedOmniCoreVersion)?;
Err(BridgeError::AdapterNotBound)
}
<PARSED TEXT FOR PAGE: 131 / 164>
#[cfg(test)]
mod tests {
use super::*;
fn base_request(version: &str) -> BridgeRequest {
BridgeRequest {
protocol_version: 1,
omnicore_version: version.to_string(),
peer_identity: "peer-local-01".to_string(),
topic_namespace: "newgpt/omnicore/health".to_string(),
capability_id: "omnicore.service.call".to_string(),
payload: b"{}".to_vec(),
}
}
#[test]
fn rejects_unknown_version_fail_closed() {
assert_eq!(
invoke_contract(base_request("99.0")).unwrap_err(),
BridgeError::UnsupportedOmniCoreVersion
);
}
#[test]
fn rejects_namespace_escape() {
let mut req = base_request("17 PRO");
req.topic_namespace = "newgpt/omnicore/../root".to_string();
assert_eq!(
invoke_contract(req).unwrap_err(),
BridgeError::NamespaceViolation
);
}
#[test]
fn rejects_oversized_payload() {
let mut req = base_request("8");
req.payload = vec![0u8; MAX_PAYLOAD_BYTES + 1];
assert_eq!(
invoke_contract(req).unwrap_err(),
BridgeError::PayloadTooLarge
);
}
#[test]
fn known_versions_return_adapter_not_bound() {
for ver in ["7.1", "8", "17 PRO"] {
assert_eq!(
<PARSED TEXT FOR PAGE: 132 / 164>
invoke_contract(base_request(ver)).unwrap_err(),
BridgeError::AdapterNotBound
);
}
}
}
