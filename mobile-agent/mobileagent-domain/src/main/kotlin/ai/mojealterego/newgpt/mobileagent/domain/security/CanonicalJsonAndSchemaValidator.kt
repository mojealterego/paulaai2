package ai.mojealterego.newgpt.mobileagent.domain.security
import ai.mojealterego.newgpt.mobileagent.domain.model.Sha256Hex
import ai.mojealterego.newgpt.mobileagent.domain.ports.JsonSchemaValidatorPort
import ai.mojealterego.newgpt.mobileagent.domain.ports.SchemaValidationOutcome
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import java.security.MessageDigest
object CanonicalHasher {
private val strictJson = Json {
ignoreUnknownKeys = false
isLenient = false
allowTrailingComma = false
allowComments = false
}
const val MAX_JSON_BYTES = 64 * 1024
const val MAX_JSON_DEPTH = 16
private data class ContainerState(
val isObject: Boolean,
val seenKeys: MutableSet<String> = HashSet(),
var expectingKey: Boolean = isObject
)
fun sha256Hex(bytes: ByteArray): Sha256Hex {
val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
val hex = buildString(digest.size * 2) {
for (b in digest) {
val v = b.toInt() and 0xFF
append(HEX_DIGITS[v ushr 4])
append(HEX_DIGITS[v and 0x0F])
}
}
<PARSED TEXT FOR PAGE: 31 / 164>
return Sha256Hex(hex)
}
fun sha256Hex(text: String): Sha256Hex = sha256Hex(text.encodeToByteArray())
fun parseAndCanonicalize(rawJson: String): Result<Pair<String, Sha256Hex>> {
val bytes = rawJson.encodeToByteArray()
if (bytes.size > MAX_JSON_BYTES) {
return Result.failure(IllegalArgumentException("Payload JSON przekracza limit $MAX_JSON_BYTES B."))
}
if (rawJson.any { it.code < 0x20 && it != '\n' && it != '\r' && it != '\t' }) {
return Result.failure(IllegalArgumentException("Payload JSON zawiera niedozwolone znaki sterujące."))
}
return runCatching {
checkNoDuplicateKeysAndDepth(rawJson, MAX_JSON_DEPTH)
val parsed = strictJson.parseToJsonElement(rawJson)
val canonical = renderCanonical(parsed)
canonical to sha256Hex(canonical)
}
}
private fun renderCanonical(element: JsonElement): String = when (element) {
is JsonNull -> "null"
is JsonPrimitive -> element.toString()
is JsonArray -> element.joinToString(prefix = "[", postfix = "]", separator = ",") {
renderCanonical(it)
}
is JsonObject -> element.entries
.sortedBy { it.key }
.joinToString(prefix = "{", postfix = "}", separator = ",") { (k, v) ->
"${JsonPrimitive(k)}:${renderCanonical(v)}"
}
}
private fun checkNoDuplicateKeysAndDepth(input: String, maxDepth: Int) {
var i = 0
var depth = 0
val stack = ArrayDeque<ContainerState>()
fun skipWs() {
while (i < input.length && input[i].isWhitespace()) i++
}
fun readString(): String {
require(i < input.length && input[i] == '"') { "Oczekiwano ciągu JSON." } i++ <PARSED TEXT FOR PAGE: 32 / 164> val sb = StringBuilder() while (i < input.length) { val c = input[i++] when (c) { '"' -> return sb.toString()
'\\' -> {
require(i < input.length) { "Niekompletna sekwencja ucieczki JSON." }
val esc = input[i++]
when (esc) {
'"', '\\', '/' -> sb.append(esc) 'b' -> sb.append('\b') 'f' -> sb.append('\u000C') 'n' -> sb.append('\n') 'r' -> sb.append('\r') 't' -> sb.append('\t') 'u' -> { require(i + 4 <= input.length) { "Niekompletny znak \\uXXXX." } val code = input.substring(i, i + 4).toInt(16) sb.append(code.toChar()) i += 4 } else -> throw IllegalArgumentException("Nieznana sekwencja ucieczki: \\
$esc") } } else -> sb.append(c) } } throw IllegalArgumentException("Niezamknięty ciąg JSON.") } while (i < input.length) { skipWs() if (i >= input.length) break when (input[i]) { '{' -> { depth++ require(depth <= maxDepth) { "Przekroczono maksymalną głębokość JSON
($maxDepth)." } stack.addLast(ContainerState(isObject = true)) i++ } '}' -> { val top = stack.lastOrNull() require(top != null && top.isObject) { "Niezbalansowany nawias '}'." } stack.removeLast() depth-- i++ <PARSED TEXT FOR PAGE: 33 / 164> } '[' -> { depth++ require(depth <= maxDepth) { "Przekroczono maksymalną głębokość JSON
($maxDepth)." } stack.addLast(ContainerState(isObject = false)) i++ } ']' -> { val top = stack.lastOrNull() require(top != null && !top.isObject) { "Niezbalansowany nawias ']'." } stack.removeLast() depth-- i++ } ':' -> { stack.lastOrNull()?.let { if (it.isObject) it.expectingKey = false } i++ } ',' -> { stack.lastOrNull()?.let { if (it.isObject) it.expectingKey = true } i++ } '"' -> {
val str = readString()
val top = stack.lastOrNull()
if (top != null && top.isObject && top.expectingKey) {
skipWs()
require(i < input.length && input[i] == ':') {
"Oczekiwano ':' po kluczu JSON '$str'."
}
require(top.seenKeys.add(str)) { "Zduplikowany klucz JSON: '$str'." }
}
}
else -> i++
}
}
require(depth == 0 && stack.isEmpty()) { "Niezamknięta struktura JSON." }
}
private const val HEX_DIGITS = "0123456789abcdef"
}
/**
* Deterministyczny, bezpieczny podzbiór JSON Schema Draft 2020-12 bez sieciowego
* rozwiązywania $ref. W razie potrzeby pełnej specyfikacji (np. oneOf/allOf/$ref)
* może być zastąpiony adapterem com.networknt:json-schema-validator:3.0.9.
*/
<PARSED TEXT FOR PAGE: 34 / 164>
class StrictJsonSchemaValidator : JsonSchemaValidatorPort {
private val json = Json {
ignoreUnknownKeys = false
isLenient = false
}
override fun validate(schemaJson: String, payloadJson: String):
SchemaValidationOutcome {
val canonicalPayload = CanonicalHasher.parseAndCanonicalize(payloadJson)
.getOrElse { return SchemaValidationOutcome.Invalid(listOf(it.message ?: "Błędny JSON payload.")) }
val schemaElement = runCatching
{ json.parseToJsonElement(schemaJson).jsonObject }
.getOrElse { return SchemaValidationOutcome.Invalid(listOf("Nieprawidłowy JSON Schema.")) }
val payloadElement = runCatching { json.parseToJsonElement(canonicalPayload.first) }
.getOrElse { return SchemaValidationOutcome.Invalid(listOf("Błąd parsowania kanonicznego JSON.")) }
val errors = mutableListOf<String>()
validateNode(schemaElement, payloadElement, path = "$", errors = errors, depth = 0)
return if (errors.isEmpty()) {
SchemaValidationOutcome.Valid
} else {
SchemaValidationOutcome.Invalid(errors)
}
}
private fun validateNode(
schema: JsonObject,
value: JsonElement,
path: String,
errors: MutableList<String>,
depth: Int
) {
if (depth > CanonicalHasher.MAX_JSON_DEPTH) {
errors.add("$path: przekroczono maksymalną głębokość walidacji.")
return
}
val expectedType = schema["type"]?.jsonPrimitive?.content
if (expectedType != null && !matchesType(expectedType, value)) {
errors.add("$path: oczekiwano typu '$expectedType'.")
return
}
schema["enum"]?.let { enumEl ->
if (enumEl is JsonArray && value !in enumEl) {
errors.add("$path: wartość spoza dozwolonego zbioru enum.")
}
<PARSED TEXT FOR PAGE: 35 / 164>
}
when (value) {
is JsonPrimitive -> {
if (value.isString) {
val str = value.content
schema["minLength"]?.jsonPrimitive?.intOrNull?.let { min ->
if (str.length < min) errors.add("$path: długość < $min.")
}
schema["maxLength"]?.jsonPrimitive?.intOrNull?.let { max ->
if (str.length > max) errors.add("$path: długość > $max.")
}
schema["pattern"]?.jsonPrimitive?.content?.let { patternStr ->
if (patternStr.length > 256) {
errors.add("$path: wzorzec regex przekracza bezpieczny limit.")
} else {
val regex = runCatching { Regex(patternStr) }.getOrNull()
if (regex == null) {
errors.add("$path: nieprawidłowy wzorzec regex w schemacie.")
} else if (!regex.matches(str)) {
errors.add("$path: wartość nie spełnia wzorca '$patternStr'.")
}
}
}
} else {
val num = value.doubleOrNull
if (num != null) {
schema["minimum"]?.jsonPrimitive?.doubleOrNull?.let { min ->
if (num < min) errors.add("$path: wartość < $min.")
}
schema["maximum"]?.jsonPrimitive?.doubleOrNull?.let { max ->
if (num > max) errors.add("$path: wartość > $max.")
}
}
}
}
is JsonObject -> {
val props = schema["properties"] as? JsonObject ?: JsonObject(emptyMap())
val required = (schema["required"] as? JsonArray)
?.mapNotNull { (it as? JsonPrimitive)?.content }
.orEmpty()
for (req in required) {
if (!value.containsKey(req)) {
errors.add("$path.$req: pole wymagane jest nieobecne.")
}
}
val allowAdditional = (schema["additionalProperties"] as? JsonPrimitive)
?.booleanOrNull ?: true
for ((k, v) in value) {
<PARSED TEXT FOR PAGE: 36 / 164>
val propSchema = props[k] as? JsonObject
if (propSchema != null) {
validateNode(propSchema, v, "$path.$k", errors, depth + 1)
} else if (!allowAdditional) {
errors.add("$path.$k: niedozwolone pole dodatkowe.")
}
}
}
is JsonArray -> {
schema["maxItems"]?.jsonPrimitive?.intOrNull?.let { max ->
if (value.size > max) errors.add("$path: liczba elementów > $max.")
}
val itemSchema = schema["items"] as? JsonObject
if (itemSchema != null) {
value.forEachIndexed { idx, item ->
validateNode(itemSchema, item, "$path[$idx]", errors, depth + 1)
}
}
}
}
}
private fun matchesType(expected: String, value: JsonElement): Boolean = when
(expected) {
"object" -> value is JsonObject
"array" -> value is JsonArray
"string" -> value is JsonPrimitive && value.isString
"boolean" -> value is JsonPrimitive && !value.isString && value.booleanOrNull != null
"integer" -> value is JsonPrimitive && !value.isString &&
value.longOrNull != null &&
!value.content.contains('.') &&
!value.content.contains('e', ignoreCase = true)
"number" -> value is JsonPrimitive && !value.isString && value.doubleOrNull != null
"null" -> value is JsonNull
else -> false
}
}
