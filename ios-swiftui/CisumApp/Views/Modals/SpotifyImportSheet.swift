import SwiftUI

public struct SpotifyImportSheet: View {
    private static let clientIdKey = "cisum_spotify_client_id"
    private static let clientSecretKey = "cisum_spotify_client_secret"

    public let apiClient: CisumAPIClient

    @EnvironmentObject private var library: LibraryStore
    @EnvironmentObject private var auth: AuthManager
    @Environment(\.dismiss) private var dismiss

    @State private var urlText = ""
    @State private var clientId = ""
    @State private var clientSecret = ""
    @State private var isLoading = false
    @State private var errorMessage: String?
    @State private var preview: SpotifyImportPreview?

    public init(apiClient: CisumAPIClient) {
        self.apiClient = apiClient
    }

    public var body: some View {
        NavigationStack {
            Form {
                Section("Liên kết playlist Spotify công khai") {
                    TextField("https://open.spotify.com/playlist/...", text: $urlText)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .keyboardType(.URL)

                    Button {
                        Task { await fetchPreview() }
                    } label: {
                        HStack {
                            Spacer()
                            if isLoading {
                                ProgressView().tint(CisumTheme.bgDeepest)
                            } else {
                                Text("Lấy bài hát")
                                    .fontWeight(.medium)
                            }
                            Spacer()
                        }
                        .frame(height: 36)
                        .background(urlText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? CisumTheme.bgRaised : CisumTheme.textPrimary)
                        .foregroundColor(urlText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? CisumTheme.textMuted : CisumTheme.bgDeepest)
                        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                    }
                    .disabled(isLoading || urlText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))
                }

                Section {
                    DisclosureGroup("Playlist trên 100 bài? Kết nối Spotify API") {
                        TextField("Client ID", text: $clientId)
                            .autocorrectionDisabled()
                            .textInputAutocapitalization(.never)
                        SecureField("Client Secret", text: $clientSecret)
                            .autocorrectionDisabled()
                            .textInputAutocapitalization(.never)
                    }
                }

                if let errorMessage = errorMessage {
                    Section {
                        Text(errorMessage)
                            .font(.system(size: 13))
                            .foregroundColor(CisumTheme.accent)
                    }
                }

                if let preview = preview {
                    Section("Xem trước") {
                        HStack(spacing: 12) {
                            CachedArtworkView(
                                urlString: preview.coverUrl,
                                maxPixelSize: 200,
                                cornerRadius: CisumTheme.radiusSM
                            )
                            .frame(width: 64, height: 64)

                            VStack(alignment: .leading, spacing: 4) {
                                Text(preview.name)
                                    .font(.system(size: 15, weight: .semibold))
                                    .foregroundColor(CisumTheme.textPrimary)
                                Text("\(preview.total) bài")
                                    .font(.system(size: 12, design: .monospaced))
                                    .foregroundColor(CisumTheme.textSecondary)
                                if preview.isFullList == true {
                                    Text("Đầy đủ")
                                        .font(.system(size: 11, weight: .medium))
                                        .foregroundColor(CisumTheme.positive)
                                } else if preview.hasMoreThan100 == true {
                                    Text("100 bài đầu — Kết nối API để lấy hết")
                                        .font(.system(size: 11))
                                        .foregroundColor(CisumTheme.warning)
                                }
                            }
                        }

                        ForEach(Array(preview.tracks.prefix(15).enumerated()), id: \.element.id) { idx, track in
                            HStack(spacing: 10) {
                                Text("\(idx + 1)")
                                    .font(.system(size: 11, design: .monospaced))
                                    .foregroundColor(CisumTheme.textMuted)
                                    .frame(width: 22)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(track.title)
                                        .font(.system(size: 13))
                                        .foregroundColor(CisumTheme.textPrimary)
                                        .lineLimit(1)
                                    Text(track.artist)
                                        .font(.system(size: 11))
                                        .foregroundColor(CisumTheme.textSecondary)
                                        .lineLimit(1)
                                }
                                Spacer()
                                Text(track.formattedDuration)
                                    .font(.system(size: 11, design: .monospaced))
                                    .foregroundColor(CisumTheme.textMuted)
                            }
                        }

                        if preview.total > 15 {
                            Text("Còn \(preview.total - 15) bài khác")
                                .font(.system(size: 12))
                                .foregroundColor(CisumTheme.textMuted)
                        }

                        Button {
                            confirmImport(preview)
                        } label: {
                            HStack {
                                Spacer()
                                Label("Nhập \(preview.total) bài vào Cisum", systemImage: "checkmark")
                                    .fontWeight(.medium)
                                Spacer()
                            }
                            .frame(height: 38)
                            .background(CisumTheme.accent)
                            .foregroundColor(.white)
                            .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                        }
                        .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(CisumTheme.bgPage)
            .navigationTitle("Nhập Spotify")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Đóng") { dismiss() }
                }
            }
            .onAppear {
                clientId = KeychainStore.loadString(for: Self.clientIdKey) ?? ""
                clientSecret = KeychainStore.loadString(for: Self.clientSecretKey) ?? ""
            }
            .onChange(of: clientId) { newValue in
                KeychainStore.saveString(newValue.trimmingCharacters(in: .whitespacesAndNewlines), for: Self.clientIdKey)
            }
            .onChange(of: clientSecret) { newValue in
                KeychainStore.saveString(newValue.trimmingCharacters(in: .whitespacesAndNewlines), for: Self.clientSecretKey)
            }
        }
        .preferredColorScheme(.dark)
    }

    private func fetchPreview() async {
        let trimmed = urlText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }

        isLoading = true
        errorMessage = nil
        preview = nil
        defer { isLoading = false }

        do {
            preview = try await apiClient.importSpotify(
                url: trimmed,
                clientId: clientId,
                clientSecret: clientSecret
            )
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func confirmImport(_ preview: SpotifyImportPreview) {
        let playlist = Playlist(
            id: "pl-spotify-\(Int(Date().timeIntervalSince1970 * 1000))",
            name: preview.name,
            description: preview.description.isEmpty ? "Đồng bộ từ Spotify (\(preview.tracks.count) bài)" : preview.description,
            coverUrl: preview.coverUrl,
            trackIds: preview.tracks.map { $0.id },
            isSystem: false,
            createdAt: Date().timeIntervalSince1970 * 1000
        )
        library.importPlaylist(playlist, tracks: preview.tracks, auth: auth)
        dismiss()
    }
}
