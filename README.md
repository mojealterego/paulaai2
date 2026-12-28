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

## Własny głos Pauli przez ElevenLabs

Klucz API ElevenLabs wprowadza się w samej aplikacji: **Ustawienia → Głos Pauli → Klucz API ElevenLabs → Zapisz klucz API**. Frontend przekazuje go wyłącznie do uwierzytelnionej funkcji `saveElevenLabsCredential`; klucz nie trafia do `paula_settings`, logów ani repozytorium.

Funkcja szyfruje klucz AES-256-GCM z unikalnym 96-bitowym nonce i wiąże go z identyfikatorem właściciela przez authenticated additional data. Zaszyfrowany rekord jest zapisywany w encji `ProviderCredential`. Odczyt i deszyfrowanie odbywa się wyłącznie w funkcjach backendowych. Upsert jest ograniczony do jednego rekordu `owner_id + provider`.

Przed użyciem formularza administrator musi jednorazowo dodać w **Base44 Dashboard → Secrets**:
- `PAULA_CREDENTIAL_ENCRYPTION_KEY` — losowy sekret o długości co najmniej 32 znaków. Wygeneruj go poleceniem `openssl rand -base64 32`. Utrata lub zmiana tego sekretu bez migracji oznacza utratę możliwości odszyfrowania zapisanych kluczy.
- `ELEVENLABS_VOICE_ID` — identyfikator autoryzowanego głosu Pauli.

Nie dodawaj `ELEVENLABS_API_KEY` do Base44 Secrets. Każdy użytkownik zapisuje własny klucz w formularzu aplikacji.

Funkcje Base44:
- `saveElevenLabsCredential` — waliduje, szyfruje i zapisuje klucz;
- `deleteElevenLabsCredential` — usuwa zapisany klucz użytkownika;
- `checkPaulaVoice` — sprawdza połączenie i dostępność wskazanego głosu;
- `generatePaulaSpeech` — generuje MP3 po stronie serwera.

Po konfiguracji opublikuj aplikację i funkcje, następnie otwórz **Ustawienia → Głos Pauli** i sprawdź połączenie. Formularz czyści pole po udanym zapisie; nie ma endpointu odczytującego klucz z powrotem.

Zakres bieżący: własny głos jest wykorzystywany przez TTS odpowiedzi tekstowych. Rozmowa realtime nadal korzysta z osobnego Base44 Live Sessions; podłączenie tego samego głosu do rozmowy realtime pozostaje osobnym zadaniem.


## NewGPT Mobile Agent — punkt 4.12

Natywny projekt Android Mobile Agent znajduje się w katalogu [mobile-agent](./mobile-agent/README.md). Został wydzielony jako osobny projekt Gradle, aby nie naruszyć istniejącego builda Vite/React. Routing kanałów uprzywilejowanych wybiera automatycznie Shell -> Shizuku -> Root. Root wymaga wcześniej autoryzowanego dostępu oraz drugiej bramki dla L3.
