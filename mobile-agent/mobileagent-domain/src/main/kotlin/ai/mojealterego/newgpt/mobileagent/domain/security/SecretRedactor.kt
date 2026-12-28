package ai.mojealterego.newgpt.mobileagent.domain.security
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlin.math.ln
object SecretRedactor {
private const val REDACTED = "[REDACTED]"
private const val MAX_LOG_LENGTH = 2_048
<PARSED TEXT FOR PAGE: 28 / 164>
private val sensitiveKeyFragments = listOf(
"password", "passwd", "pwd", "secret", "token", "bearer", "authorization",
"cookie", "session", "api_key", "apikey", "private_key", "privatekey",
"otp", "pin", "totp", "recovery_code", "credential", "keystore",
"fingerprint", "imei", "imsi", "android_id", "serial"
)
private val secretValuePatterns = listOf(
Regex("(?i)bearer\\s+[a-z0-9._\\-+/=]{8,}"),
Regex("eyJ[a-zA-Z0-9_-]{8,}\\.[a-zA-Z0-9_-]{8,}\\.[a-zA-Z0-9_-]{8,}"),
Regex("(?i)(?:sk|pk|ghp|glpat|xoxb|AIza)[-_a-zA-Z0-9]{12,}"),
Regex("-----BEGIN [A-Z0-9 ]+PRIVATE KEY-----[\\s\\S]*?-----END [A-Z0-9 ]+PRIVATE
KEY-----"),
Regex("(?i)(?:otp|pin|code)\\s*[:=]\\s*\\d{4,8}")
)
private val candidateBlobPattern = Regex("[A-Za-z0-9+/=_-]{24,}")
fun isSensitiveKey(key: String): Boolean {
val normalized = key.lowercase().replace('-', '_')
return sensitiveKeyFragments.any { normalized.contains(it) }
}
fun redactText(input: String): String {
if (input.isEmpty()) return input
var sanitized = input
for (pattern in secretValuePatterns) {
sanitized = pattern.replace(sanitized, REDACTED)
}
sanitized = candidateBlobPattern.replace(sanitized) { match ->
val candidate = match.value
if (isHighEntropySecretCandidate(candidate)) REDACTED else candidate
}
return if (sanitized.length > MAX_LOG_LENGTH) {
sanitized.take(MAX_LOG_LENGTH) + "...[TRUNCATED]"
} else {
sanitized
}
}
fun redactMap(input: Map<String, String>): Map<String, String> =
input.entries.associate { (k, v) ->
k to if (isSensitiveKey(k)) REDACTED else redactText(v)
}
fun redactJson(element: JsonElement, depth: Int = 0): JsonElement {
if (depth > 16) return JsonPrimitive("[MAX_DEPTH_REDACTED]")
<PARSED TEXT FOR PAGE: 29 / 164>
return when (element) {
is JsonNull -> element
is JsonPrimitive -> {
if (element.isString) JsonPrimitive(redactText(element.content)) else element
}
is JsonArray -> buildJsonArray {
element.forEach { add(redactJson(it, depth + 1)) }
}
is JsonObject -> buildJsonObject {
element.forEach { (key, value) ->
if (isSensitiveKey(key)) {
put(key, JsonPrimitive(REDACTED))
} else {
put(key, redactJson(value, depth + 1))
}
}
}
}
}
private fun isHighEntropySecretCandidate(value: String): Boolean {
if (value.length < 24) return false
val hasLetter = value.any { it.isLetter() }
val hasDigit = value.any { it.isDigit() }
if (!hasLetter || !hasDigit) return false
// Zachowuje 64-znakowe skróty hex SHA-256 używane jako bezpieczne referencje
integrity.
if (value.length == 64 && value.all { it in '0'..'9' || it in 'a'..'f' }) return false
return shannonEntropyBitsPerChar(value) >= 3.8
}
private fun shannonEntropyBitsPerChar(value: String): Double {
val counts = HashMap<Char, Int>()
for (ch in value) {
counts[ch] = (counts[ch] ?: 0) + 1
}
val length = value.length.toDouble()
var entropy = 0.0
for (count in counts.values) {
val p = count / length
entropy -= p * (ln(p) / ln(2.0))
}
return entropy
}
}
