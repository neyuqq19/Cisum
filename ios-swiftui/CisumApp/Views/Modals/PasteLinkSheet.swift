import SwiftUI

public struct PasteLinkSheet: View {
    public let apiClient: CisumAPIClient

    @EnvironmentObject private var library: LibraryStore
    @EnvironmentObject private var audio: AudioPlayerManager
    @EnvironmentObject private var auth: AuthManager
    @Environment(\.dismiss) private var dismiss

    @State private var urlText = ""
    @State private var isLoading = false
    @State private var errorMessage: String?
    @State private var previewTrack: Track?
    @State private var selectedPlaylistId = "liked-songs"

    public init(apiClient: CisumAPIClient) {
        self.apiClient = apiClient
    }

    public var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Liên kết YouTube")
                            .font(.system(size: 12, weight: .medium))
                            .foregroundColor(CisumTheme.textSecondary)

                        TextField("https://youtube.com/watch?v=", text: $urlText)
                            .autocorrectionDisabled()
                            .textInputAutocapitalization(.never)
                            .keyboardType(.URL)
                            .cisumField()

                        Button {
                            Task { await fetchInfo() }
                        } label: {
                            if isLoading {
                                ProgressView().tint(CisumTheme.bgDeepest)
                            } else {
                                Text("Lấy thông tin")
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

                    if let preview = previewTrack {
                        VStack(alignment: .leading, spacing: 16) {
                            HStack(spacing: 12) {
                                CachedArtworkView(
                                    urlString: ThumbnailURL.compact(preview.thumbnail),
                                    maxPixelSize: 160,
                                    cornerRadius: CisumTheme.radiusSM
                                )
                                .frame(width: 56, height: 56)

                                VStack(alignment: .leading, spacing: 4) {
                                    Text(preview.title)
                                        .font(.system(size: 14, weight: .medium))
                                        .foregroundColor(CisumTheme.textPrimary)
                                        .lineLimit(2)
                                    Text(preview.artist)
                                        .font(.system(size: 12))
                                        .foregroundColor(CisumTheme.textSecondary)
                                    Text(preview.formattedDuration)
                                        .font(.system(size: 12, design: .monospaced))
                                        .monospacedDigit()
                                        .foregroundColor(CisumTheme.textMuted)
                                }
                            }

                            HStack {
                                Text("Thêm vào")
                                    .font(.system(size: 13))
                                    .foregroundColor(CisumTheme.textSecondary)
                                Spacer()
                                Picker("Thêm vào danh sách", selection: $selectedPlaylistId) {
                                    Text("Bài hát đã thích").tag("liked-songs")
                                    ForEach(library.userPlaylists) { pl in
                                        Text(pl.name).tag(pl.id)
                                    }
                                }
                                .tint(CisumTheme.textPrimary)
                            }

                            HStack(spacing: 8) {
                                Button {
                                    audio.playTrack(preview)
                                    library.addTrack(preview, to: selectedPlaylistId, auth: auth)
                                    dismiss()
                                } label: {
                                    Label("Phát ngay", systemImage: "play.fill")
                                }
                                .buttonStyle(CisumSecondaryButtonStyle(height: 40, fullWidth: true))

                                Button {
                                    library.addTrack(preview, to: selectedPlaylistId, auth: auth)
                                    dismiss()
                                } label: {
                                    Label("Thêm", systemImage: "checkmark")
                                }
                                .buttonStyle(CisumPrimaryButtonStyle(height: 40, fullWidth: true))
                            }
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
            .navigationTitle("Dán link YouTube")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Đóng") { dismiss() }
                }
            }
            .onAppear {
                if let firstUserPl = library.userPlaylists.first {
                    selectedPlaylistId = firstUserPl.id
                }
            }
        }
        .preferredColorScheme(.dark)
    }

    private func fetchInfo() async {
        let trimmed = urlText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }

        isLoading = true
        errorMessage = nil
        previewTrack = nil
        defer { isLoading = false }

        do {
            let track = try await apiClient.resolve(url: trimmed)
            previewTrack = track
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
