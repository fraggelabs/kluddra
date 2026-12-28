package app.kluddra.android

import android.app.Application
import android.os.StrictMode
import androidx.compose.runtime.Stable
import androidx.compose.ui.AndroidComposeUiFlags
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.work.Configuration
import app.kluddra.android.data.export.LocalExporter
import app.kluddra.android.data.local.KluddraDatabase
import app.kluddra.android.data.prefs.KeystoreCryptoManager
import app.kluddra.android.data.prefs.KluddraPreferences
import app.kluddra.android.data.remote.KluddraApiClient
import app.kluddra.android.data.repo.AuthRepository
import app.kluddra.android.data.repo.NoteRepository
import app.kluddra.android.data.repo.ShoppingRepository
import app.kluddra.android.sync.KluddraWorkerFactory
import app.kluddra.android.sync.SyncEngine
import app.kluddra.android.sync.SyncScheduler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

@Stable
class AppContainer(application: Application) {
    val applicationScope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    val database: KluddraDatabase by lazy { KluddraDatabase.create(application) }
    val cryptoManager: KeystoreCryptoManager by lazy { KeystoreCryptoManager() }
    val preferences: KluddraPreferences by lazy { KluddraPreferences(application, cryptoManager) }
    val apiClient: KluddraApiClient by lazy { KluddraApiClient(preferences) }
    val syncEngine: SyncEngine by lazy { SyncEngine(database, apiClient, preferences) }
    val syncScheduler: SyncScheduler by lazy { SyncScheduler(application) }
    val noteRepository: NoteRepository by lazy { NoteRepository(database, syncScheduler, preferences) }
    val shoppingRepository: ShoppingRepository by lazy { ShoppingRepository(database, syncScheduler, preferences) }
    val authRepository: AuthRepository by lazy {
        AuthRepository(
            api = apiClient,
            preferences = preferences,
            db = database,
            syncEngine = syncEngine,
            syncScheduler = syncScheduler,
            noteRepository = noteRepository,
            shoppingRepository = shoppingRepository,
            applicationScope = applicationScope
        )
    }
    val localExporter: LocalExporter by lazy { LocalExporter(database.noteDao(), database.shoppingDao()) }
}

class KluddraApp : Application(), Configuration.Provider {
    lateinit var container: AppContainer
        private set

    @OptIn(ExperimentalComposeUiApi::class)
    override fun onCreate() {
        // Use Android's native Framework VelocityTracker (matching RecyclerView / Google Keep)
        // for crisp 120 Hz touch responsiveness and fling physics on high-refresh-rate screens.
        AndroidComposeUiFlags.isFrameworkVelocityTrackerEnabled = true
        super.onCreate()
        if (BuildConfig.DEBUG) {
            StrictMode.setThreadPolicy(
                StrictMode.ThreadPolicy.Builder()
                    .detectDiskReads()
                    .detectDiskWrites()
                    .detectNetwork()
                    .detectCustomSlowCalls()
                    .penaltyLog()
                    .build()
            )
        }
        container = AppContainer(this)
    }

    override val workManagerConfiguration: Configuration
        get() = Configuration.Builder()
            .setWorkerFactory(KluddraWorkerFactory { container.syncEngine })
            .build()
}
