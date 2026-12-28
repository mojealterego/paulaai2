fn main() {
uniffi::generate_scaffolding("./src/omnicore_bridge.udl")
.expect("Nie udało się wygenerować scaffolding UniFFI dla omnicore_bridge.udl");
}
