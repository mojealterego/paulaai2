package ai.mojealterego.newgpt.mobileagent.data.crypto
import android.content.Context
import android.security.keystore.KeyPermanentlyInvalidatedException
import ai.mojealterego.newgpt.mobileagent.domain.model.ErrorCode
import ai.mojealterego.newgpt.mobileagent.domain.ports.CryptoEnvelopePort
import ai.mojealterego.newgpt.mobileagent.domain.ports.EncryptionContext
import com.google.crypto.tink.Aead
import com.google.crypto.tink.KeyTemplates
import com.google.crypto.tink.RegistryConfiguration
import com.google.crypto.tink.aead.AeadConfig
import com.google.crypto.tink.integration.android.AndroidKeysetManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.security.GeneralSecurityException
class CryptoRecoveryRequiredException(
val errorCode: ErrorCode,
message: String,
cause: Throwable? = null
) : RuntimeException(message, cause)
/**
* Implementacja AEAD (AES-256-GCM) oparta o Tink 1.24.0 + Android Keystore.
* Zastępuje wycofane EncryptedSharedPreferences (androidx.security:security-crypto);
* SharedPreferences przechowuje tu wyłącznie zaszyfrowany keyset Tink owinięty kluczem
Keystore.
* AAD wiąże każdy szyfrogram z tabelą, tenantId, deviceId, rowId, schemaVersion oraz
revision.
*/
class AndroidKeystoreTinkEnvelope(
context: Context,
private val keysetName: String = "newgpt_mobileagent_keyset",
private val prefFileName: String = "newgpt_mobileagent_tink_prefs",
<PARSED TEXT FOR PAGE: 82 / 164>
private val masterKeyAlias: String = "newgpt_mobileagent_master_key_v1"
) : CryptoEnvelopePort {
private val appContext = context.applicationContext
@Volatile
private var cachedAead: Aead? = null
private fun getOrInitAead(): Aead {
cachedAead?.let { return it }
synchronized(this) {
cachedAead?.let { return it }
try {
AeadConfig.register()
val handle = AndroidKeysetManager.Builder()
.withSharedPref(appContext, keysetName, prefFileName)
.withKeyTemplate(KeyTemplates.get("AES256_GCM"))
.withMasterKeyUri("android-keystore://$masterKeyAlias")
.build()
.keysetHandle
val primitive = handle.getPrimitive(RegistryConfiguration.get(), Aead::class.java)
cachedAead = primitive
return primitive
} catch (invalidated: KeyPermanentlyInvalidatedException) {
throw CryptoRecoveryRequiredException(
errorCode = ErrorCode.INTEGRITY_FAILURE,
message = "Klucz Android Keystore został unieważniony — wymagane RecoveryRequired.",
cause = invalidated
)
} catch (sec: GeneralSecurityException) {
throw CryptoRecoveryRequiredException(
errorCode = ErrorCode.INTEGRITY_FAILURE,
message = "Błąd inicjalizacji Tink/Keystore — brak obejścia ochrony.",
cause = sec
)
}
}
}
override suspend fun encrypt(plaintext: ByteArray, context: EncryptionContext): ByteArray
=
withContext(Dispatchers.IO) {
try {
getOrInitAead().encrypt(plaintext, context.toAadBytes())
} catch (e: GeneralSecurityException) {
throw CryptoRecoveryRequiredException(ErrorCode.INTEGRITY_FAILURE, "Błąd szyfrowania payloadu.", e)
}
<PARSED TEXT FOR PAGE: 83 / 164>
}
override suspend fun decrypt(ciphertext: ByteArray, context: EncryptionContext):
ByteArray =
withContext(Dispatchers.IO) {
try {
getOrInitAead().decrypt(ciphertext, context.toAadBytes())
} catch (e: GeneralSecurityException) {
throw CryptoRecoveryRequiredException(
errorCode = ErrorCode.INTEGRITY_FAILURE,
"Weryfikacja AEAD/AAD nie powiodła się (możliwa manipulacja rekordem lub utrata klucza).",
e
)
}
}
}
