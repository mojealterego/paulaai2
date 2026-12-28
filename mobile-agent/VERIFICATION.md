# Punkt 4.12 — weryfikacja implementacji

## Zakres zapisany w repozytorium

- 42 źródłowe pliki kodu z dokumentu 4.12 znajdują się w osobnym projekcie Gradle mobile-agent/.
- Projekt zawiera siedem modułów Clean Architecture, natywny host Android app/ oraz most Rust/UniFFI.
- Host tworzy Room 3 z Bundled SQLite, inicjalizuje runtime, odzyskuje operacje po restarcie i osadza UI Compose.
- Rejestr MA-04-SHELL i MA-06 jest podłączony do automatycznego routera Shell -> Shizuku -> Root.
- Komendy są wybierane z katalogu commandId; wejście użytkownika nie może dostarczyć ścieżki wykonywalnej ani skryptu shell.
- ADB pairing/Wireless pozostaje wyłączony; nie jest podszywany pod lokalny Shell.
- Kontrakt OmniCore 7.1/8/17 PRO ma przypięty SHA-256 UDL, ale adapter transportowy pozostaje AdapterNotBound.

## Testy dodane

- Testy kontraktowe routingu Shell/Root, JIT, L3 dual-gate, ADB fail-closed, allowlisty, błędów i braku retry po niepewnym skutku.
- Testy resolvera stałego katalogu commandId.
- Testy Rust dla wersji, namespace, tożsamości peera, rozmiaru payloadu i braku adaptera.
- Skrypt scripts/verify-source-integrity.mjs sprawdza markery ekstrakcji, moduły Gradle, ADB fail-closed oraz oba SHA-256.

## Status wykonania

**Testy i kompilacja nie zostały uruchomione.** Środowisko tej sesji ma JDK, ale nie ma dostępnego Gradle, Android SDK ani Cargo, a pobranie dystrybucji Gradle nie jest możliwe. Dlatego żaden wynik testu nie ma statusu PASS. Skrypt integralności jest lokalną kontrolą źródeł i fingerprintu; nie zastępuje kompilacji.

## Otwarte bramki

1. Uruchomienie Gradle/JVM tests i kompilacji Android hosta na środowisku z Android SDK.
2. Uruchomienie Cargo tests i budowy UniFFI.
3. Rzeczywisty Shizuku Binder transport z autoryzacją usługi.
4. Rzeczywisty ADB USB/Wireless pairing i fencing sesji.
5. Adaptery i testy HIL dla OmniCore 7.1/8/17 PRO.
6. Odbiór Room migration i testy na fizycznym urządzeniu.

APK/AAB nie jest generowany na tym etapie; pozostaje zgodnie z kolejnością roadmapy poza zakresem punktu 4.12.
