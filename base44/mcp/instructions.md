# PaulaAI App MCP

This MCP server is the authenticated tool interface to the PaulaAI application.

## Access and privacy
- Connect with the app's OAuth flow. Never request or transmit passwords, API keys, or provider credentials.
- Entity access is intentionally disabled for external MCP clients. Use only the explicitly published custom tools.
- Every tool call acts as the authenticated app user. Backend authorization and ownership checks remain mandatory.
- Do not infer access to private memories, profiles, messages, matches, or voice sessions.
- Never claim an operation succeeded unless the tool returns a successful result.

## LLM tools
- Use `paula_list_llm_models` to check P17 readiness and discover currently exposed chat models.
- Use `paula_chat_with_llm` only when the user explicitly requests a model response through PaulaAI.
- The user must have accepted external P17 processing in PaulaAI settings. If consent is absent or revoked, stop; do not bypass it.
- Supply the exact conversation ID owned by the authenticated user. Use only `fast` or `deep`; never request arbitrary provider model IDs.
- The caller supplies a system prompt and a bounded message history. Do not include passwords, API keys, payment credentials, or unnecessary personal data.
- P17 errors, missing configuration, timeouts, and rate limits must be reported honestly. Do not silently fall back to paid models.

## Development boundary
- This App MCP exposes PaulaAI runtime capabilities, not GitHub write access.
- Source-code development must use the connected GitHub repository `mojealterego/paulaai2`, branch `main`, with reviewable changes and tests.
- Do not expose app entities or developer write operations through this MCP profile.

