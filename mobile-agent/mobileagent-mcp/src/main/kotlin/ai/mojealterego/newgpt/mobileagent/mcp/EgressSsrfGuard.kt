package ai.mojealterego.newgpt.mobileagent.mcp
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetAddress
import java.net.URI
sealed interface EgressCheckResult {
data class Allowed(val uri: URI, val pinnedAddresses: List<InetAddress>) :
EgressCheckResult
data class Blocked(val reason: String) : EgressCheckResult
}
/**
* Ochrona egress i anty-SSRF / anty-DNS-rebinding (sekcja 28.7 specyfikacji).
* Klient HTTP musi przypinać połączenie gniazda do zwróconych pinnedAddresses,
* aby wyeliminować TOCTOU DNS rebinding między walidacją a nawiązaniem TCP/TLS.
*/
class EgressSsrfGuard(
private val allowedHosts: Set<String>,
private val allowedPorts: Set<Int> = setOf(443),
private val maxRedirects: Int = 3,
private val dnsResolver: (String) -> Array<InetAddress> =
{ InetAddress.getAllByName(it) }
) {
private val normalizedAllowedHosts = allowedHosts.map
{ it.lowercase().trimEnd('.') }.toSet()
<PARSED TEXT FOR PAGE: 119 / 164>
fun validateUrl(rawUrl: String): EgressCheckResult {
val uri = runCatching { URI(rawUrl.trim()) }.getOrElse {
return EgressCheckResult.Blocked("Nieprawidłowy URL.")
}
val scheme = uri.scheme?.lowercase()
if (scheme != "https") {
return EgressCheckResult.Blocked("Dozwolony wyłącznie schemat https
(otrzymano: '$scheme').")
}
if (uri.userInfo != null) {
return EgressCheckResult.Blocked("URL z userInfo jest zabroniony.")
}
val host = uri.host?.lowercase()?.trimEnd('.')
?: return EgressCheckResult.Blocked("Brak nazwy hosta w URL.")
if (host !in normalizedAllowedHosts) {
return EgressCheckResult.Blocked("Host '$host' spoza allowlisty egress.")
}
val port = if (uri.port == -1) 443 else uri.port
if (port !in allowedPorts) {
return EgressCheckResult.Blocked("Port $port spoza dozwolonego zbioru.")
}
if (isLiteralLocalOrMetadataHost(host)) {
return EgressCheckResult.Blocked("Bezpośrednie odwołanie do localhost/metadata
jest zabronione.")
}
val resolved = runCatching { dnsResolver(host) }.getOrElse {
return EgressCheckResult.Blocked("Błąd rozwiązywania DNS dla '$host'.")
}
if (resolved.isEmpty()) {
return EgressCheckResult.Blocked("Brak rekordów DNS dla '$host'.")
}
for (addr in resolved) {
if (isDisallowedIp(addr)) {
return EgressCheckResult.Blocked("DNS zwrócił zablokowany adres prywatny/
lokalny/metadata: ${addr.hostAddress}.")
}
}
return EgressCheckResult.Allowed(uri, resolved.toList())
}
fun validateRedirectHop(redirectUrl: String, hopIndex: Int): EgressCheckResult {
if (hopIndex > maxRedirects) {
return EgressCheckResult.Blocked("Przekroczono limit przekierowań
($maxRedirects).")
}
return validateUrl(redirectUrl)
}
<PARSED TEXT FOR PAGE: 120 / 164>
private fun isLiteralLocalOrMetadataHost(host: String): Boolean =
host == "localhost" || host.endsWith(".localhost") || host == "metadata.google.internal"
private fun isDisallowedIp(address: InetAddress): Boolean {
if (address.isAnyLocalAddress ||
address.isLoopbackAddress ||
address.isLinkLocalAddress ||
address.isSiteLocalAddress ||
address.isMulticastAddress
) {
return true
}
return when (address) {
is Inet4Address -> {
val b = address.address.map { it.toInt() and 0xFF }
b[0] == 0 ||
b[0] == 10 ||
(b[0] == 100 && b[1] in 64..127) ||
b[0] == 127 ||
(b[0] == 169 && b[1] == 254) ||
(b[0] == 172 && b[1] in 16..31) ||
(b[0] == 192 && b[1] == 168)
}
is Inet6Address -> {
val bytes = address.address
val first = bytes[0].toInt() and 0xFF
val isUla = (first and 0xFE) == 0xFC
val isV4Mapped = (0..9).all { bytes[it] == 0.toByte() } &&
bytes[10] == 0xFF.toByte() && bytes[11] == 0xFF.toByte()
val mappedBlocked = if (isV4Mapped) {
val v4 = InetAddress.getByAddress(bytes.copyOfRange(12, 16))
isDisallowedIp(v4)
} else {
false
}
isUla || mappedBlocked
}
else -> true
}
}
}
