# NewGPT Mobile Agent — punkt 4.12

Ten katalog zawiera natywny projekt Android Mobile Agent oparty na PDF punktu 4.12.
Główny projekt repozytorium pozostaje aplikacją webową Vite/React; jego root build i
istniejące kontrakty Base44/P17 nie są zastępowane.

## Moduły i host

Projekt Gradle zawiera siedem modułów Clean Architecture:
mobileagent-domain, mobileagent-application, mobileagent-data,
mobileagent-platform-android, mobileagent-mcp, mobileagent-ui i mobileagent-testing.
Kod referencyjny 42 plików znajduje się w katalogu mobile-agent/.

Host Android znajduje się w module app/. Uruchamia composition root, tworzy bazę Room 3,
odzyskuje operacje po restarcie i osadza MobileAgentCard w Compose. Główny frontend
Vite/React/Base44/P17 pozostaje bez zmian.

## Automatyczny routing Shell -> Shizuku -> Root

Dla lokalnej capability MA-04-SHELL aplikacja udostępnia wyłącznie stały katalog
poleceń diagnostycznych read-only. Capability ADB_SESSION_COMMAND pozostaje wyłączona
do czasu implementacji rzeczywistego ADB USB/Wireless pairing i fencing sesji.

AutomaticPrivilegeL2L3Adapter wybiera kanał bez ręcznego wskazywania transportu:
Shell, następnie Shizuku (tylko po wstrzyknięciu autoryzowanego transportu Binder),
a następnie Root. Root jest dopuszczany wyłącznie dla MA-06/L3, gdy grant potwierdza
drugą bramkę platformową.

Fallback po odmowie uprawnień jest włączony wyłącznie dla jawnie oznaczonego polecenia
read-only root.app-data.list. Pozostałe polecenia kończą się błędem bez przejścia do Root.
Timeout, błąd polecenia i stan UNCERTAIN nigdy nie uruchamiają operacji ponownie w
innym kanale.

AndroidProcessPrivilegeTransport uruchamia proces bezpośrednio przez argv. Root używa
su -c z cytowaniem POSIX każdego argumentu, ograniczoną allowlistą programów,
limitem wyjścia i timeoutem. Nie ma sh -c z niezweryfikowanym tekstem użytkownika.
Dostawca poleceń mapuje commandId na PrivilegedCommand z dozwolonym programem.

Root nie jest uzyskiwany przez exploit ani obchodzenie autoryzacji menedżera Root.
Pierwsze nadanie uprawnień może wymagać decyzji menedżera; po wcześniejszej autoryzacji
wybór kanału odbywa się automatycznie. Nie można zagwarantować cichego pierwszego
nadania zgody przez systemowy menedżer Root.

## Room, OmniCore i fingerprint

Room 3 używa BundledSQLiteDriver i fabryki MobileAgentDatabaseFactory. Most OmniCore
zna kontrakty wersji 7.1/8/17 PRO, ale pozostaje AdapterNotBound, dopóki rzeczywisty
transport urządzenia nie zostanie wdrożony i zweryfikowany. MA-14 nie jest oznaczane
jako executable.

Rejestr otrzymuje fingerprint SHA-256 źródeł capability registry, routera, resolvera,
transportu Android, composition root i mostu OmniCore. Zakres tych plików i sposób
wyliczenia są sprawdzane przez skrypt integralności.

## Lokalna weryfikacja

Uruchom z katalogu mobile-agent/:

    ./gradlew :mobileagent-testing:test
    ./gradlew :mobileagent-platform-android:compileDebugKotlin :mobileagent-ui:compileDebugKotlin
    node scripts/verify-source-integrity.mjs

Skrypt integralności jest lokalnym testem strukturalnym i fingerprintu; nie zastępuje
kompilacji ani testów Android/Rust. Testy Gradle/Cargo i odbiór fizycznego urządzenia
nie zostały jeszcze uruchomione. APK/AAB pozostaje poza zakresem do punktu 8 roadmapy.
