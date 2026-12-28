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
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Liên kết playlist Spotify công khai")
                            .font(.system(size: 12, weight: .medium))
                            .foregroundColor(CisumTheme.textSecondary)

                        TextField("https://open.spotify.com/playlist/", text: $urlText)
                            .autocorrectionDisabled()
                            .textInputAutocapitalization(.never)
                            .keyboardType(.URL)
                            .cisumField()

                        Button {
                            Task { await fetchPreview() }
                        } label: {
                            if isLoading {
                                ProgressView().tint(CisumTheme.bgDeepest)
                            } else {
                                Text("Lấy bài hát")
                            }
                        }
                        .buttonStyle(CisumPrimaryButtonStyle(height: 40, fullWidth: true))
                        .disabled(isLoading || urlText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                        .opacity(urlText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? 0.5 : 1)
                    }
                    .padding(16)
                    .background(CisumTheme.bgSurface)
                    .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                            .stroke(CisumTheme.borderHairline, lineWidth: 1)
                    )

                    DisclosureGroup {
                        VStack(spacing: 12) {
                            TextField("Client ID", text: $clientId)
                                .autocorrectionDisabled()
                                .textInputAutocapitalization(.never)
                                .cisumField()
                            SecureField("Client Secret", text: $clientSecret)
                                .autocorrectionDisabled()
                                .textInputAutocapitalization(.never)
                                .cisumField()
                        }
                        .padding(.top, 12)
                    } label: {
                        Text("Kết nối Spotify API (trên 100 bài)")
                            .font(.system(size: 13, weight: .medium))
                            .foregroundColor(CisumTheme.textSecondary)
                    }
                    .padding(16)
                    .background(CisumTheme.bgSurface)
                    .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                            .stroke(CisumTheme.borderHairline, lineWidth: 1)
                    )

                    if let errorMessage = errorMessage {
                        Text(errorMessage)
                            .font(.system(size: 13))
                            .foregroundColor(CisumTheme.accent)
                            .padding(12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(CisumTheme.bgSurface)
                            .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                                    .stroke(CisumTheme.accent.opacity(0.4), lineWidth: 1)
                            )
                    }

                    if let preview = preview {
                        VStack(alignment: .leading, spacing: 16) {
                            HStack(spacing: 12) {
                                CachedArtworkView(
                                    urlString: preview.coverUrl,
                                    maxPixelSize: 200,
                                    cornerRadius: CisumTheme.radiusSM
                                )
                                .frame(width: 64, height: 64)

                                VStack(alignment: .leading, spacing: 4) {
                                    Text(preview.name)
                                        .font(.system(size: 15, weight: .medium))
                                        .foregroundColor(CisumTheme.textPrimary)
                                    Text("\(preview.total) bài")
                                        .font(.system(size: 12, design: .monospaced))
                                        .monospacedDigit()
                                        .foregroundColor(CisumTheme.textSecondary)
                                    if preview.isFullList == true {
                                        Text("Đầy đủ")
                                            .font(.system(size: 12))
                                            .foregroundColor(CisumTheme.positive)
                                    } else if preview.hasMoreThan100 == true {
                                        Text("Giới hạn 100 bài đầu")
                                            .font(.system(size: 12))
                                            .foregroundColor(CisumTheme.warning)
                                    }
                                }
                            }

                            VStack(spacing: 8) {
                                ForEach(Array(preview.tracks.prefix(15).enumerated()), id: \.offset) { idx, track in
                                    HStack(spacing: 12) {
                                        Text("\(idx + 1)")
                                            .font(.system(size: 12, design: .monospaced))
                                            .monospacedDigit()
                                            .foregroundColor(CisumTheme.textMuted)
                                            .frame(width: 24, alignment: .trailing)
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(track.title)
                                                .font(.system(size: 13, weight: .medium))
                                                .foregroundColor(CisumTheme.textPrimary)
                                                .lineLimit(1)
                                            Text(track.artist)
                                                .font(.system(size: 12))
                                                .foregroundColor(CisumTheme.textSecondary)
                                                .lineLimit(1)
                                        }
                                        Spacer()
                                        Text(track.formattedDuration)
                                            .font(.system(size: 12, design: .monospaced))
                                            .monospacedDigit()
                                            .foregroundColor(CisumTheme.textMuted)
                                    }
                                }
                            }

                            if preview.total > 15 {
                                Text("Còn \(preview.total - 15) bài khác")
                                    .font(.system(size: 12, design: .monospaced))
                                    .monospacedDigit()
                                    .foregroundColor(CisumTheme.textMuted)
                            }

                            Button {
                                confirmImport(preview)
                            } label: {
                                Label("Nhập \(preview.total) bài vào Cisum", systemImage: "checkmark")
                            }
                            .buttonStyle(CisumPrimaryButtonStyle(height: 40, fullWidth: true))
                        }
                        .padding(16)
                        .background(CisumTheme.bgSurface)
                        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                                .stroke(CisumTheme.borderHairline, lineWidth: 1)
                        )
                    }
                }
                .padding(16)
            }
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
