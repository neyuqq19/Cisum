import AVFoundation
import SwiftUI

@main
struct CisumApp: App {
    @StateObject private var authManager: AuthManager
    @StateObject private var libraryStore: LibraryStore
    @StateObject private var audioManager: AudioPlayerManager
    @Environment(\.scenePhase) private var scenePhase

    private let apiClient: CisumAPIClient

    init() {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [])
        let client = CisumAPIClient()
        self.apiClient = client
        _authManager = StateObject(wrappedValue: AuthManager())
        _libraryStore = StateObject(wrappedValue: LibraryStore())
        _audioManager = StateObject(wrappedValue: AudioPlayerManager(apiClient: client))
    }

    var body: some Scene {
        WindowGroup {
            RootTabView(apiClient: apiClient)
                .environmentObject(authManager)
                .environmentObject(libraryStore)
                .environmentObject(audioManager)
                .preferredColorScheme(.dark)
                .tint(CisumTheme.accent)
                .task(id: authManager.currentUser?.uid) {
                    if authManager.currentUser != nil {
                        await libraryStore.syncWithCloud(auth: authManager)
                    }
                }
                .onChange(of: scenePhase) { phase in
                    if phase == .active, authManager.currentUser != nil {
                        Task {
                            await libraryStore.syncWithCloud(auth: authManager)
                        }
                    }
                }
        }
    }
}
