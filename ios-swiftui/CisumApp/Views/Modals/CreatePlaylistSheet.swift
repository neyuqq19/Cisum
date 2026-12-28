import SwiftUI

public struct CreatePlaylistSheet: View {
    @EnvironmentObject private var library: LibraryStore
    @EnvironmentObject private var auth: AuthManager
    @Environment(\.dismiss) private var dismiss

    @State private var name = ""
    @State private var descriptionText = ""
    @State private var coverUrl = DefaultLibraryData.coverPresets[0]

    public init() {}

    public var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack {
                        Spacer()
                        CachedArtworkView(
                            urlString: coverUrl,
                            maxPixelSize: 320,
                            cornerRadius: CisumTheme.radiusMD
                        )
                        .frame(width: 120, height: 120)
                        Spacer()
                    }
                    .listRowBackground(Color.clear)

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 10) {
                            ForEach(DefaultLibraryData.coverPresets, id: \.self) { preset in
                                CachedArtworkView(
                                    urlString: ThumbnailURL.compact(preset),
                                    maxPixelSize: 120,
                                    cornerRadius: CisumTheme.radiusXS
                                )
                                .frame(width: 52, height: 52)
                                .overlay(
                                    RoundedRectangle(cornerRadius: CisumTheme.radiusXS, style: .continuous)
                                        .stroke(coverUrl == preset ? CisumTheme.accent : Color.clear, lineWidth: 2)
                                )
                                .onTapGesture {
                                    coverUrl = preset
                                }
                            }
                        }
                        .padding(.vertical, 4)
                    }
                }

                Section("Thông tin danh sách phát") {
                    TextField("Tên danh sách phát", text: $name)
                    TextField("Mô tả (tùy chọn)", text: $descriptionText)
                    TextField("URL ảnh bìa", text: $coverUrl)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .keyboardType(.URL)
                }
            }
            .scrollContentBackground(.hidden)
            .background(CisumTheme.bgPage)
            .navigationTitle("Tạo danh sách phát")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Hủy") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Tạo") {
                        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !trimmed.isEmpty else { return }
                        _ = library.createPlaylist(
                            name: trimmed,
                            description: descriptionText.trimmingCharacters(in: .whitespacesAndNewlines),
                            coverUrl: coverUrl.trimmingCharacters(in: .whitespacesAndNewlines),
                            auth: auth
                        )
                        dismiss()
                    }
                    .disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}
