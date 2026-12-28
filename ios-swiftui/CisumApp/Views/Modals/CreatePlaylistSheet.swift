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
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    // Cover preview & preset row
                    VStack(spacing: 16) {
                        CachedArtworkView(
                            urlString: coverUrl,
                            maxPixelSize: 320,
                            cornerRadius: CisumTheme.radiusMD
                        )
                        .frame(width: 120, height: 120)

                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(DefaultLibraryData.coverPresets, id: \.self) { preset in
                                    CachedArtworkView(
                                        urlString: ThumbnailURL.compact(preset),
                                        maxPixelSize: 120,
                                        cornerRadius: CisumTheme.radiusXS
                                    )
                                    .frame(width: 48, height: 48)
                                    .overlay(
                                        RoundedRectangle(cornerRadius: CisumTheme.radiusXS, style: .continuous)
                                            .stroke(coverUrl == preset ? CisumTheme.accent : Color.clear, lineWidth: 2)
                                    )
                                    .onTapGesture {
                                        coverUrl = preset
                                    }
                                }
                            }
                        }
                    }
                    .frame(maxWidth: .infinity)
                    .padding(16)
                    .background(CisumTheme.bgSurface)
                    .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                            .stroke(CisumTheme.borderHairline, lineWidth: 1)
                    )

                    // Fields
                    VStack(alignment: .leading, spacing: 12) {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Tên danh sách phát")
                                .font(.system(size: 12, weight: .medium))
                                .foregroundColor(CisumTheme.textSecondary)
                            TextField("Nhạc buổi tối", text: $name)
                                .cisumField()
                        }

                        VStack(alignment: .leading, spacing: 6) {
                            Text("Mô tả (tùy chọn)")
                                .font(.system(size: 12, weight: .medium))
                                .foregroundColor(CisumTheme.textSecondary)
                            TextField("Ghi chú ngắn", text: $descriptionText)
                                .cisumField()
                        }

                        VStack(alignment: .leading, spacing: 6) {
                            Text("URL ảnh bìa")
                                .font(.system(size: 12, weight: .medium))
                                .foregroundColor(CisumTheme.textSecondary)
                            TextField("https://", text: $coverUrl)
                                .autocorrectionDisabled()
                                .textInputAutocapitalization(.never)
                                .keyboardType(.URL)
                                .cisumField()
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
                .padding(16)
            }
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
