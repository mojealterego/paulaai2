**Welcome to your Base44 project** 

**About**

View and Edit  your app on [Base44.com](http://Base44.com) 

This project contains everything you need to run your app locally.

**Edit the code in your local development environment**

Any change pushed to the repo will also be reflected in the Base44 Builder.

**Prerequisites:** 

1. Clone the repository using the project's Git URL 
2. Navigate to the project directory
3. Install dependencies: `npm install`
4. Create an `.env.local` file and set the right environment variables

```
VITE_BASE44_APP_ID=your_app_id
VITE_BASE44_APP_BASE_URL=your_backend_url

e.g.
VITE_BASE44_APP_ID=cbef744a8545c389ef439ea6
VITE_BASE44_APP_BASE_URL=https://my-to-do-list-81bfaad7.base44.app
```

Run the app: `npm run dev`

**Publish your changes**

Open [Base44.com](http://Base44.com) and click on Publish.

**Docs & Support**

Documentation: [https://docs.base44.com/Integrations/Using-GitHub](https://docs.base44.com/Integrations/Using-GitHub)

Support: [https://app.base44.com/support](https://app.base44.com/support)


## PaulaAI ↔ P17 model gateway

The PaulaAI text-chat path now supports server-side routing through the existing P17 Adaptive Model Router. The browser invokes the authenticated Base44 function `chatWithP17`; it never receives the P17 gateway token or NVIDIA provider key.

### Routing contract

| PaulaAI route | P17 model | Path |
| --- | --- | --- |
| Fast / Auto | `nvidia/nemotron-3.5-lightning-30b-a3b` | `chatWithP17` |
| Deep analysis | `nvidia/nemotron-3-ultra-550b-a55b` | `chatWithP17` |
| Current information | Existing Base44 web-search integration | Not routed through P17 |
| Image understanding | Existing Base44 vision integration | Not routed through P17 |
| Image/video generation and speech | Existing media integrations | Not routed through P17 |

The task names `fast` and `deep` are public logical aliases. The backend owns the model allowlist; a browser request cannot select an arbitrary provider model ID. P17 is not silently bypassed when its route is unavailable.

### Explicit consent and privacy boundary

Before the first Fast/Deep request, PaulaAI explains that the current message, up to 10 previous conversation turns, system instructions and selected memory context will be sent to the NVIDIA model through P17. The user must explicitly accept. The choice is saved in `user.paula_settings.p17_external_processing_consent` with an acceptance timestamp, can be revoked using **Wyłącz P17**, and is checked again by the backend on every request. A missing consent produces `403 p17_consent_required` before conversation lookup or provider access. Web search, image understanding, and media generation continue through their existing paths and are not sent through this P17 bridge.

Do not send credentials, API keys, or confidential material in a P17 conversation. The connected NVIDIA endpoint is a trial/evaluation route, not a production availability commitment.

### Koszty i limity

Nie jest potrzebny osobny płatny abonament na backend Base44: dokumentacja Base44 wskazuje, że backend functions są dostępne także w planie Free. Plan Free ma obecnie 100 integration credits miesięcznie i 25 message credits; wywołania funkcji/integracji zużywają pulę integracji. Po wyczerpaniu limitu nie podbijaj automatycznie planu i nie przełączaj ruchu na płatne modele — P17 nie ma płatnego fallbacku. Zobacz [limity planu Free](https://docs.base44.com/Account-and-billing/Billing-and-plans).

### Required server configuration

Configure these as **Base44 backend secrets**, not Vite variables, not `.env.local`, and not source-code constants:

- `P17_BASE_URL`: HTTPS URL ending in `/v1`, for example `https://p17.example.net/v1`.
- `P17_API_KEY`: the private bearer token configured as `P17_HTTP_API_KEY` on the P17 HTTP facade. This is not the NVIDIA provider key.

Use the Base44 CLI secret manager:

    base44 secrets set P17_BASE_URL=https://YOUR-P17-HOST/v1 P17_API_KEY=YOUR_RANDOM_P17_GATEWAY_TOKEN

Replace the two values with the actual deployment endpoint and a random token of at least 32 characters. Do not commit the token or put it in any variable prefixed with `VITE_`.

The P17 endpoint must be reachable over HTTPS from the Base44 backend runtime. A loopback address such as `127.0.0.1` or `localhost` will not work from a separately hosted Base44 function. Keep the P17 endpoint behind TLS, bearer authentication and network restrictions wherever the hosting topology permits. The NVIDIA `NVIDIA_API_KEY` remains only on the P17 server.

Deploy the server function after configuring secrets:

    base44 functions deploy chatWithP17

### Request and failure boundaries

- Base44 user authentication is required.
- The function verifies that the supplied conversation belongs to the authenticated user.
- Tasks and models are allowlisted server-side.
- System prompt is limited to 32,000 characters, each chat message to 16,000 characters, and the complete request context to 64,000 characters; history is limited to 10 previous turns plus the current user message. The request body is capped at 256 KiB and the upstream response at 4 MiB.
- The P17 request has a 45-second timeout. Redirects are rejected and provider response bodies are not returned to the browser on failure.
- The P17 token is read per request from Base44 Secrets and is never logged or returned.
- There is no automatic paid fallback and no retry of an inference POST.
- Fast/deep chat requires the P17 secrets and a reachable P17 service. If these are missing, PaulaAI shows a controlled error instead of silently switching providers.

### Local tests

Run the dependency-free contract and routing tests with:

    npm test

The tests use Node's built-in test runner and do not call Base44, P17 or NVIDIA. A successful local test run does not prove that the deployed Base44 function can reach the P17 host.

### Verification status — 2026-12-28

- 32 offline Node.js tests passed in an isolated local harness built from the exact read-back copies of `p17Protocol.js`, `p17Gateway.js`, `modelRouter.js` and their three test files from `main`.
- The same harness type-checked the Base44 function wrapper and its shared JavaScript modules using local TypeScript shims for Base44 runtime imports.
- This is not a full checkout build: `npm test`, Vite production build, real Base44 deploy, browser E2E and real P17/NVIDIA calls were **not run**.
- Regression tests cover authentication, persistent consent enforcement, ownership, model allowlists, malformed input, HTTPS endpoint validation, secret handling, redirects, provider error mapping, body limits and timeouts (including stalled response-body reads).

### Integration status

The repository contains the server bridge and the frontend call path. The Base44 secrets, function deployment, reachable HTTPS P17 endpoint and live authenticated end-to-end call still require deployment-side configuration and verification. NVIDIA trial access remains evaluation-only; do not treat this integration as production-approved without the applicable terms and privacy review.

The current Base44 Free plan includes backend functions, but the personal Free workspace is limited to 100 integration credits per month. This design does not require a separate paid P17 proxy service; calls still depend on that Base44 allowance and on the P17 service being hosted at a reachable HTTPS endpoint.


## App MCP — secure two-way connection

The published Base44 App MCP is the authenticated tool interface for external assistants. The MCP config explicitly disables direct entity access for all nine app entities and exposes only two custom tools:

- `paula_list_llm_models` → `getP17Status`: checks P17 readiness and returns only approved chat-completion trial routes.
- `paula_chat_with_llm` → `chatWithP17`: calls the existing authenticated P17 bridge. It still enforces the app user's consent, conversation ownership, fixed `fast/deep` task allowlist and server-side provider model mapping.

The App MCP URL must be copied from the Base44 editor's Dashboard → MCP page. Do not assume a URL such as `/api/mcp`. Connect with Streamable HTTP and OAuth, then publish the app to activate the updated tool list. See https://base44.mintlify.app/Integrations/app-mcp.

The App MCP connection is separate from the Base44 platform developer MCP and from GitHub source control. Source-code changes continue through this repository's `main` branch. The app MCP does not expose GitHub write operations or raw entity access.

Run tests with `npm test`. The P17 status handler tests use fake readiness/model responses and never contact NVIDIA.

## Własny głos i awatar Pauli przez ElevenLabs

### Konfiguracja klucza i głosu

W aplikacji otwórz **Ustawienia → Głos Pauli** i wprowadź:
- klucz API ElevenLabs;
- Voice ID głosu Pauli utworzonego w workspace ElevenLabs;
- osobną zgodę na przekazywanie tekstu do TTS oraz audio/transkrypcji do rozmowy realtime.

Klucz jest przesyłany tylko do uwierzytelnionej funkcji backendowej, szyfrowany AES-256-GCM z unikalnym 96-bitowym nonce i wiązany z identyfikatorem właściciela przez authenticated additional data. W encji `ProviderCredential` przechowywany jest szyfrogram, Voice ID i identyfikator prywatnego agenta; nie ma endpointu zwracającego klucz do przeglądarki. Dane są przypisane do konta użytkownika.

Administrator musi jednorazowo dodać w **Base44 Dashboard → Secrets**:
- `PAULA_CREDENTIAL_ENCRYPTION_KEY` — losowy sekret o długości co najmniej 32 znaków. Wygeneruj go poleceniem `openssl rand -base64 32`. Zachowaj kopię zapasową. Utrata lub zmiana sekretu bez migracji uniemożliwi odszyfrowanie zapisanych kluczy.

Nie dodawaj `ELEVENLABS_API_KEY` ani `ELEVENLABS_VOICE_ID` do Base44 Secrets. Użytkownik podaje obie wartości w swoim formularzu.

### Text-to-Speech

`generatePaulaSpeech` odczytuje klucz i Voice ID z zaszyfrowanego rekordu użytkownika, generuje polskie MP3 po stronie serwera i zwraca wyłącznie dane audio. Wymaga:
- uwierzytelnionego użytkownika;
- zapisanej konfiguracji ElevenLabs;
- `elevenlabs_external_processing_consent === true`.

### Rozmowa realtime

Tor live voice używa `@elevenlabs/client` w wersji przypiętej do `1.45.0` i WebRTC:
1. `startPaulaRealtimeSession` sprawdza uwierzytelnienie, osobną zgodę ElevenLabs i właściciela rozmowy;
2. backend odczytuje klucz/Voice ID z zaszyfrowanego rekordu;
3. jeśli agent użytkownika jeszcze nie istnieje, backend tworzy prywatnego agenta z jego Voice ID i zapisuje `agent_id`;
4. backend pobiera krótkotrwały conversation token;
5. przeglądarka używa tokenu przez SDK, bez otrzymywania klucza API;
6. `endPaulaRealtimeSession` usuwa rekord sesji po sprawdzeniu właściciela.

Agent realtime działa na konfiguracji LLM ElevenLabs ustawionej w `buildPaulaAgentPayload` (obecnie `gpt-4o-mini`). To odrębny tor od tekstowego P17/NVIDIA; nie deklaruj, że rozmowa realtime korzysta z P17.

### Usuwanie danych

Funkcja `deleteElevenLabsCredential` próbuje usunąć prywatnego agenta ElevenLabs użytkownika, a następnie usuwa zaszyfrowany klucz i konfigurację z Paula AI. Nie unieważnia to samego klucza API u dostawcy. Jeśli provider jest niedostępny lub odrzuci żądanie usunięcia agenta, lokalny klucz nadal jest usuwany, a UI informuje, że prywatny agent może pozostać na koncie ElevenLabs i trzeba go usunąć w panelu dostawcy.

### Awatar

**Ustawienia → Awatar Pauli** umożliwia wgranie:
- portretu JPG/PNG/WebP do 8 MB;
- klipu MP4 do 25 MB.

Adresy mediów zapisywane są w `paula_settings` użytkownika. LiveVoice wyświetla portret oraz bibliotekę do 10 klipów MP4. Klipy są przechowywane jako lista URL-i w `paula_settings.paula_avatar_video_urls`; pojedyncze starsze pole `paula_avatar_video_url` pozostaje obsługiwane dla migracji wstecznej. Podczas rozmowy realtime odtwarzanie przechodzi do kolejnego klipu po zakończeniu bieżącego. Wgranie plików nie klonuje głosu ani nie tworzy automatycznie lip-syncu; klipy pozostają wizualnym awatarem bez synchronizacji ust z dźwiękiem.

### Zgoda i prywatność

Przełącznik ElevenLabs jest odrębny od zgody P17. Bez zgody backend blokuje zarówno TTS, jak i tworzenie sesji realtime przed wysłaniem tekstu/audio do ElevenLabs. Wycofanie zgody blokuje kolejne wywołania. Historia rozmowy, jeśli dołączana, jest ograniczona do 10 ostatnich wiadomości user/assistant, oczyszczana z znaków kontrolnych i wysyłana jako kontekst, nie jako instrukcja systemowa.

### Funkcje Base44

- `saveElevenLabsCredential` — waliduje, szyfruje i zapisuje per-user key + Voice ID;
- `deleteElevenLabsCredential` — sprząta prywatnego agenta i usuwa zapisany credential;
- `checkPaulaVoice` — sprawdza klucz/Voice ID i raportuje, czy prywatny agent jest już utworzony;
- `generatePaulaSpeech` — TTS;
- `startPaulaRealtimeSession` — prywatny agent + krótkotrwały token WebRTC;
- `endPaulaRealtimeSession` — owner-scoped cleanup.

### Weryfikacja i ograniczenia

- Testy modułów: `tests/elevenLabs.test.js`, `tests/elevenLabsRealtime.test.js`, `tests/voiceSessions.test.js`.
- Testy korzystają z lokalnych, deterministycznych adapterów i nie wymagają prawdziwego klucza ElevenLabs.
- `package.json` zawiera `@elevenlabs/client@1.45.0`. `package-lock.json` wymaga synchronizacji poleceniem `npm install --package-lock-only` w środowisku z dostępem do npm registry, a następnie pełnego `npm ci`.
- Do chwili publikacji funkcji Base44 i skonfigurowania `PAULA_CREDENTIAL_ENCRYPTION_KEY` backend nie jest gotowy do użycia w produkcji.
- Tworzenie/klonowanie docelowego głosu wymaga dodania go do workspace ElevenLabs oraz praw i zgody do użycia próbki. Sama konfiguracja Voice ID nie tworzy klonu.

## NewGPT Mobile Agent — punkt 4.12

Natywny projekt Android Mobile Agent znajduje się w katalogu [mobile-agent](./mobile-agent/README.md). Został wydzielony jako osobny projekt Gradle, aby nie naruszyć istniejącego builda Vite/React. Routing kanałów uprzywilejowanych wybiera automatycznie Shell -> Shizuku -> Root. Root wymaga wcześniej autoryzowanego dostępu oraz drugiej bramki dla L3.


## Rejestr w Knowledge-projects

Opis architektury, mapa źródeł i kryteria odbioru integracji P17 są utrzymywane również w repozytorium wiedzy: [Knowledge-projects/projekty/Aplikacje/PaulaAI](https://github.com/mojealterego/Knowledge-projects/tree/main/projekty/Aplikacje/PaulaAI). Kod wykonywalny pozostaje w tym repozytorium; wpis w Knowledge-projects jest dokumentacją synchronizacyjną i rejestrem dowodów.
