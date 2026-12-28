fn main() {
    println!("cargo:rerun-if-changed=src/omnicore_bridge.udl");
    uniffi::generate_scaffolding("./src/omnicore_bridge.udl")
        .expect("Nie udalo sie wygenerowac scaffolding UniFFI dla omnicore_bridge.udl");
}
