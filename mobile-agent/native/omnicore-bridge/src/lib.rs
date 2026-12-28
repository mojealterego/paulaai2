use std::error::Error;
use std::fmt;

uniffi::include_scaffolding!("omnicore_bridge");

const SUPPORTED_PROTOCOL_VERSION: u32 = 1;
const MAX_PAYLOAD_BYTES: usize = 32 * 1024;
const ALLOWED_NAMESPACE_PREFIX: &str = "newgpt/omnicore/";
const SUPPORTED_CAPABILITY_ID: &str = "omnicore.service.call";
const CONTRACT_SHA256: &str = "e7548796d3269fbd106aef1b8866f6b0e545513193c0067818e38bc731674351";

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
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let message = match self {
            Self::UnsupportedProtocolVersion => "Nieobslugiwana wersja protokolu mostu natywnego.",
            Self::UnsupportedOmniCoreVersion => "Nieznana lub nieobslugiwana wersja systemu OmniCore.",
            Self::InvalidPeerIdentity => "Nieprawidlowa tozsamosc peera.",
            Self::NamespaceViolation => "Naruszenie przestrzeni nazw Zenoh.",
            Self::PayloadTooLarge => "Rozmiar ladunku przekracza limit 32 KiB.",
            Self::AdapterNotBound => "Adapter OmniCore nie jest powiazany; wykonanie pozostaje fail-closed.",
        };
        formatter.write_str(message)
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
        && peer.bytes().all(|byte| {
            byte.is_ascii_alphanumeric()
                || matches!(byte, b'-' | b'_' | b'.' | b':')
        })
}

fn validate_namespace(namespace: &str) -> bool {
    let Some(suffix) = namespace.strip_prefix(ALLOWED_NAMESPACE_PREFIX) else {
        return false;
    };
    if namespace.len() > 160 || suffix.is_empty() || suffix.ends_with('/') {
        return false;
    }
    suffix.split('/').all(|segment| {
        !segment.is_empty()
            && segment != "."
            && segment != ".."
            && segment.bytes().all(|byte| {
                byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.')
            })
    })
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
            omnicore_version: resolved.to_owned(),
            contract_sha: CONTRACT_SHA256.to_owned(),
            adapter_bound: false,
            status: "ADAPTER_NOT_BOUND_FAIL_CLOSED".to_owned(),
        },
        None => CompatibilityManifest {
            omnicore_version: "UNKNOWN".to_owned(),
            contract_sha: CONTRACT_SHA256.to_owned(),
            adapter_bound: false,
            status: "UNKNOWN_VERSION_FAIL_CLOSED".to_owned(),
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
    let resolved = resolve_known_version(&request.omnicore_version)
        .ok_or(BridgeError::UnsupportedOmniCoreVersion)?;
    if request.capability_id != SUPPORTED_CAPABILITY_ID {
        return Err(BridgeError::AdapterNotBound);
    }

    // The source PDF defines the version/contract shell but does not bind a live
    // OmniCore 7.1/8/17 PRO transport. Never report success without that adapter.
    Err(BridgeError::AdapterNotBound)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn base_request(version: &str) -> BridgeRequest {
        BridgeRequest {
            protocol_version: SUPPORTED_PROTOCOL_VERSION,
            omnicore_version: version.to_owned(),
            peer_identity: "peer-local-01".to_owned(),
            topic_namespace: "newgpt/omnicore/health".to_owned(),
            capability_id: SUPPORTED_CAPABILITY_ID.to_owned(),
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
        let mut request = base_request("17 PRO");
        request.topic_namespace = "newgpt/omnicore/../root".to_owned();
        assert_eq!(
            invoke_contract(request).unwrap_err(),
            BridgeError::NamespaceViolation
        );
    }

    #[test]
    fn rejects_oversized_payload() {
        let mut request = base_request("8");
        request.payload = vec![0_u8; MAX_PAYLOAD_BYTES + 1];
        assert_eq!(
            invoke_contract(request).unwrap_err(),
            BridgeError::PayloadTooLarge
        );
    }

    #[test]
    fn rejects_invalid_peer_identity() {
        let mut request = base_request("8");
        request.peer_identity = "peer/../../root".to_owned();
        assert_eq!(
            invoke_contract(request).unwrap_err(),
            BridgeError::InvalidPeerIdentity
        );
    }

    #[test]
    fn rejects_unknown_capability() {
        let mut request = base_request("8");
        request.capability_id = "root.execute".to_owned();
        assert_eq!(
            invoke_contract(request).unwrap_err(),
            BridgeError::AdapterNotBound
        );
    }

    #[test]
    fn known_versions_remain_unbound_and_report_contract_hash() {
        for version in ["7.1", "8", "17 PRO"] {
            let manifest = get_manifest_for_version(version.to_owned());
            assert!(!manifest.adapter_bound);
            assert_eq!(manifest.contract_sha, CONTRACT_SHA256);
            assert_eq!(manifest.status, "ADAPTER_NOT_BOUND_FAIL_CLOSED");
            assert_eq!(
                invoke_contract(base_request(version)).unwrap_err(),
                BridgeError::AdapterNotBound
            );
        }
    }

    #[test]
    fn contract_hash_is_a_pinned_sha256_value() {
        assert_eq!(CONTRACT_SHA256.len(), 64);
        assert!(CONTRACT_SHA256.bytes().all(|byte| byte.is_ascii_hexdigit()));
        assert!(CONTRACT_SHA256.bytes().any(|byte| byte != b'0'));
    }
}
