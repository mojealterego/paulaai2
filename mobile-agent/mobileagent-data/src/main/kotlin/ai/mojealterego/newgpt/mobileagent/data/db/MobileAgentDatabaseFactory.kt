package ai.mojealterego.newgpt.mobileagent.data.db

import android.content.Context
import androidx.room3.Room
import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import kotlinx.coroutines.Dispatchers
import java.io.File

/**
 * Room 3 requires a SQLiteDriver. The bundled driver gives the app a fixed
 * SQLite implementation instead of relying on an implicit platform backend.
 */
object MobileAgentDatabaseFactory {
    const val DATABASE_NAME = "newgpt_mobileagent.db"

    fun create(
        context: Context,
        driver: androidx.sqlite.SQLiteDriver = BundledSQLiteDriver()
    ): MobileAgentDatabase {
        val appContext = context.applicationContext
        val databaseFile: File = appContext.getDatabasePath(DATABASE_NAME)
        databaseFile.parentFile?.let { parent ->
            check(parent.exists() || parent.mkdirs()) {
                "Unable to create the Mobile Agent database directory."
            }
        }
        return Room.databaseBuilder<MobileAgentDatabase>(
            context = appContext,
            name = databaseFile.absolutePath
        )
            .setDriver(driver)
            .setQueryCoroutineContext(Dispatchers.IO)
            .build()
    }
}
