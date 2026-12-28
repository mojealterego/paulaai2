# NewGPT Mobile Agent — punkt 4.12

Ten katalog zawiera natywny projekt Android Mobile Agent oparty na PDF punktu 4.12.
Główny projekt repozytorium pozostaje aplikacją webową Vite/React; jego root build i
istniejące kontrakty Base44/P17 nie są zastępowane.

Projekt Gradle zawiera siedem modułów: mobileagent-domain, mobileagent-application,
mobileagent-data, mobileagent-platform-android, mobileagent-mcp, mobileagent-ui
i mobileagent-testing. Kod referencyjny 42 plików znajduje się w katalogu mobile-agent/.
Host Android znajduje się w module app/. Uruchamia composition root, odzyskuje zadania
po restarcie i osadza MobileAgentCard w Compose. Główny frontend Vite/React/Base44/P17
pozostaje bez zmian.

## Automatyczny routing Shell -> Shizuku -> Root

Dla lokalnej capability MA-04-SHELL aplikacja udostępnia wyłącznie stały katalog read-only.
Capability ADB_SESSION_COMMAND pozostaje wyłączona do czasu implementacji rzeczywistego
ADB pairing/Wireless debugging. AutomaticPrivilegeL2L3Adapter wybiera kanał bez ręcznego wskazywania transportu:
Shell, następnie Shizuku, a następnie Root. Root jest dopuszczany wyłącznie dla MA-06/L3,
gdy grant potwierdza drugą bramkę platformową.

Fallback działa tylko po wykryciu niedostępnego kanału albo odmowie uprawnień bez
wykonanego side-effect. Timeout, błąd polecenia i stan UNCERTAIN kończą próbę:
operacja nie jest automatycznie uruchamiana ponownie w innym kanale.

AndroidProcessPrivilegeTransport uruchamia proces bezpośrednio przez argv. Root używa
su -c z cytowaniem POSIX każdego argumentu, ograniczoną allowlistą programów,
limitem wyjścia i timeoutem. Nie ma sh -c z niezweryfikowanym tekstem użytkownika.
Dostawca poleceń mapuje commandId na PrivilegedCommand z dozwolonym programem.

Root nie jest uzyskiwany przez exploit ani obchodzenie autoryzacji menedżera root.
su -c id -u może wywołać systemowy prompt przy pierwszym nadaniu dostępu; bez
wcześniejszej zgody menedżera nie da się zagwarantować całkowicie cichego root.
Po wcześniejszym autoryzowaniu kanału wybór Root odbywa się automatycznie.

## Włączenie kanałów

AndroidMobileAgentRuntimeFactory tworzy rejestr MA-04-SHELL/MA-06, stały resolver commandId i
DefaultAutomaticPrivilegeAdapters. MA-04-SHELL/MA-06 trafiają do routera Shell -> Shizuku -> Root. ADB_SESSION_COMMAND
pozostaje fail-closed, dopóki nie będzie rzeczywistego pairing ADB USB/Wireless.
Shizuku jest opcjonalnym transportem Binder i musi zostać wstrzyknięte przez hosta.
Rejestr otrzymuje fingerprint SHA-256 źródeł rejestru capability, routera, resolvera, transportu Android, composition root i mostu OmniCore.
Jeżeli kanały nie zostały skonfigurowane, MA-04-SHELL/MA-06 pozostają nieaktywne i polityka
default-deny je odrzuca. Nie deklarujemy dostępności Root na podstawie samej obecności su.

## Testy i ograniczenia

Testy kontraktowe używają transportów symulowanych — nie uruchamiają su, nie wymagają
root ani nie modyfikują urządzenia. Testują kolejność, fallback tylko dla jawnie oznaczonego read-only polecenia, bramkę L3,
blokadę ADB bez pairing, zakaz eskalacji z lokalnego Shell do Root, walidację programu i brak retry po wyniku niepewnym.

Z katalogu mobile-agent/ uruchom lokalnie:
    ./gradlew :mobileagent-testing:test
    ./gradlew :mobileagent-platform-android:compileDebugKotlin :mobileagent-ui:compileDebugKotlin
    node scripts/verify-source-integrity.mjs

PDF oznacza testy i build jako NOT RUN. Samo umieszczenie kodu nie jest dowodem
kompilacji, testów na urządzeniu ani integracji z działającym hostem.
Room 3 używa BundledSQLiteDriver i fabryki MobileAgentDatabaseFactory. Pierwsze nadanie
uprawnień su nadal wymaga decyzji menedżera Root; późniejszy wybór kanału jest automatyczny.
Fingerprint rejestru jest wyliczany z kanonicznego zestawu plików warstwy privilege i OmniCore.

APK/AAB pozostaje poza zakresem do nadrzędnego punktu 8 roadmapy.
