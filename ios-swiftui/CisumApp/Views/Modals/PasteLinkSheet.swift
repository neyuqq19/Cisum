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
            Form {
                Section("Liên kết YouTube") {
                    TextField("https://www.youtube.com/watch?v=...", text: $urlText)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .keyboardType(.URL)

                    Button {
                        Task { await fetchInfo() }
                    } label: {
                        HStack {
                            Spacer()
                            if isLoading {
                                ProgressView().tint(CisumTheme.bgDeepest)
                            } else {
                                Text("Lấy thông tin")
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

                if let errorMessage = errorMessage {
                    Section {
                        Text(errorMessage)
                            .font(.system(size: 13))
                            .foregroundColor(CisumTheme.accent)
                    }
                }

                if let preview = previewTrack {
                    Section("Xem trước") {
                        HStack(spacing: 12) {
                            CachedArtworkView(
                                urlString: ThumbnailURL.compact(preview.thumbnail),
                                maxPixelSize: 160,
                                cornerRadius: CisumTheme.radiusSM
                            )
                            .frame(width: 56, height: 56)

                            VStack(alignment: .leading, spacing: 3) {
                                Text(preview.title)
                                    .font(.system(size: 14, weight: .medium))
                                    .foregroundColor(CisumTheme.textPrimary)
                                    .lineLimit(2)
                                Text(preview.artist)
                                    .font(.system(size: 12))
                                    .foregroundColor(CisumTheme.textSecondary)
                                Text(preview.formattedDuration)
                                    .font(.system(size: 11, design: .monospaced))
                                    .foregroundColor(CisumTheme.textMuted)
                            }
                        }

                        Picker("Thêm vào danh sách", selection: $selectedPlaylistId) {
                            Text("Bài hát đã thích").tag("liked-songs")
                            ForEach(library.userPlaylists) { pl in
                                Text(pl.name).tag(pl.id)
                            }
                        }

                        HStack(spacing: 10) {
                            Button {
                                audio.playTrack(preview)
                                library.addTrack(preview, to: selectedPlaylistId, auth: auth)
                                dismiss()
                            } label: {
                                Label("Phát ngay", systemImage: "play.fill")
                                    .frame(maxWidth: .infinity, minHeight: 38)
                            }
                            .buttonStyle(.bordered)

                            Button {
                                library.addTrack(preview, to: selectedPlaylistId, auth: auth)
                                dismiss()
                            } label: {
                                Label("Thêm", systemImage: "checkmark")
                                    .frame(maxWidth: .infinity, minHeight: 38)
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(CisumTheme.accent)
                        }
                    }
                }
            }
            .scrollContentBackground(.hidden)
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
