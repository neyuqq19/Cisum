import SwiftUI

public struct SearchView: View {
    private struct Genre: Identifiable {
        let id = UUID()
        let name: String
        let sub: String
        let dotHex: UInt32
        let query: String
    }

    private static let suggestChips = [
        "Sơn Tùng M-TP", "Đen Vâu", "Lofi Chill", "V-Pop", "Taylor Swift", "Acoustic", "Workout", "K-Pop"
    ]

    private static let genres: [Genre] = [
        Genre(name: "V-Pop", sub: "Nhạc Việt thịnh hành", dotHex: 0xE5484D, query: "V-Pop hay nhất"),
        Genre(name: "Lofi & Thư giãn", sub: "Nhịp chậm dễ tập trung", dotHex: 0x8E8E93, query: "Lofi chill beats study"),
        Genre(name: "Acoustic", sub: "Mộc mạc và nhẹ nhàng", dotHex: 0x5EA4B8, query: "Acoustic Việt Nam chill"),
        Genre(name: "Rap & Hip-Hop", sub: "Rap Việt và quốc tế", dotHex: 0xD99B38, query: "Rap Việt thịnh hành"),
        Genre(name: "US-UK", sub: "Bảng xếp hạng quốc tế", dotHex: 0xB07A9B, query: "Billboard Hot 100 songs"),
        Genre(name: "EDM & Dance", sub: "Tiết tấu nhanh sôi động", dotHex: 0x4CC38A, query: "Best EDM festival remix")
    ]

    public let apiClient: CisumAPIClient

    @State private var query = ""
    @State private var results: [Track] = []
    @State private var isLoading = false
    @State private var hasSearched = false
    @State private var searchTask: Task<Void, Never>?

    public init(apiClient: CisumAPIClient) {
        self.apiClient = apiClient
    }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                // Search field
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass")
                        .font(.system(size: 16, weight: .regular))
                        .foregroundColor(CisumTheme.textMuted)
                    TextField("Tìm bài hát hoặc nghệ sĩ", text: $query)
                        .font(.system(size: 14))
                        .foregroundColor(CisumTheme.textPrimary)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .submitLabel(.search)
                        .onSubmit {
                            scheduleSearch(query, immediate: true)
                        }
                    if !query.isEmpty {
                        Button {
                            query = ""
                            results = []
                            hasSearched = false
                            searchTask?.cancel()
                        } label: {
                            Image(systemName: "xmark.circle.fill")
                                .font(.system(size: 16, weight: .regular))
                                .foregroundColor(CisumTheme.textMuted)
                        }
                        .buttonStyle(CisumPressStyle())
                    }
                }
                .padding(.horizontal, 12)
                .frame(height: 44)
                .background(CisumTheme.bgSurface)
                .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                        .stroke(CisumTheme.borderStrong, lineWidth: 1)
                )

                // Chips (control radius, not full capsules)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(Self.suggestChips, id: \.self) { chip in
                            Button {
                                query = chip
                                scheduleSearch(chip, immediate: true)
                            } label: {
                                Text(chip)
                                    .font(.system(size: 13, weight: .medium))
                                    .foregroundColor(query == chip ? CisumTheme.bgDeepest : CisumTheme.textPrimary)
                                    .padding(.horizontal, 12)
                                    .frame(height: 32)
                                    .background(query == chip ? CisumTheme.textPrimary : CisumTheme.bgSurface)
                                    .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                                    .overlay(
                                        RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                                            .stroke(query == chip ? Color.clear : CisumTheme.borderHairline, lineWidth: 1)
                                    )
                            }
                            .buttonStyle(CisumPressStyle())
                        }
                    }
                }

                if isLoading {
                    HStack(spacing: 8) {
                        ProgressView().tint(CisumTheme.accent)
                        Text("Đang tìm trên YouTube")
                            .font(.system(size: 13))
                            .foregroundColor(CisumTheme.textSecondary)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 32)
                } else if hasSearched {
                    VStack(alignment: .leading, spacing: 12) {
                        HStack(alignment: .firstTextBaseline) {
                            Text("Kết quả cho “\(query)”")
                                .font(.system(size: 16, weight: .medium))
                                .foregroundColor(CisumTheme.textPrimary)
                                .lineLimit(1)
                            Spacer()
                            Text("\(results.count) bài")
                                .font(.system(size: 12, weight: .regular, design: .monospaced))
                                .monospacedDigit()
                                .foregroundColor(CisumTheme.textMuted)
                        }

                        if results.isEmpty {
                            VStack(spacing: 8) {
                                Image(systemName: "music.note")
                                    .font(.system(size: 28, weight: .regular))
                                    .foregroundColor(CisumTheme.textMuted)
                                Text("Không tìm thấy bài hát")
                                    .font(.system(size: 15, weight: .medium))
                                    .foregroundColor(CisumTheme.textPrimary)
                                Text("Thử từ khóa khác")
                                    .font(.system(size: 13))
                                    .foregroundColor(CisumTheme.textSecondary)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 40)
                        } else {
                            LazyVStack(spacing: 2) {
                                ForEach(Array(results.enumerated()), id: \.offset) { idx, track in
                                    TrackRowView(track: track, index: idx, trackList: results)
                                }
                            }
                        }
                    }
                } else {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Thể loại")
                            .font(.system(size: 18, weight: .medium))
                            .foregroundColor(CisumTheme.textPrimary)

                        LazyVGrid(
                            columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)],
                            spacing: 12
                        ) {
                            ForEach(Self.genres) { genre in
                                Button {
                                    query = genre.query
                                    scheduleSearch(genre.query, immediate: true)
                                } label: {
                                    VStack(alignment: .leading, spacing: 16) {
                                        Circle()
                                            .fill(Color(hex: genre.dotHex))
                                            .frame(width: 8, height: 8)

                                        VStack(alignment: .leading, spacing: 4) {
                                            Text(genre.name)
                                                .font(.system(size: 14, weight: .medium))
                                                .foregroundColor(CisumTheme.textPrimary)
                                            Text(genre.sub)
                                                .font(.system(size: 12, weight: .regular))
                                                .foregroundColor(CisumTheme.textMuted)
                                                .lineLimit(1)
                                        }
                                    }
                                    .padding(16)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .background(CisumTheme.bgSurface)
                                    .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
                                    .overlay(
                                        RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                                            .stroke(CisumTheme.borderHairline, lineWidth: 1)
                                    )
                                }
                                .buttonStyle(CisumPressStyle())
                            }
                        }
                    }
                    .padding(.top, 8)
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 16)
        }
        .background(CisumTheme.bgPage)
        .navigationTitle("Tìm kiếm")
        .navigationBarTitleDisplayMode(.large)
        .onChange(of: query) { newValue in
            scheduleSearch(newValue, immediate: false)
        }
        .onDisappear {
            searchTask?.cancel()
        }
    }

    private func scheduleSearch(_ text: String, immediate: Bool) {
        searchTask?.cancel()
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            results = []
            isLoading = false
            hasSearched = false
            return
        }

        searchTask = Task {
            if !immediate {
                try? await Task.sleep(nanoseconds: 450_000_000)
                guard !Task.isCancelled else { return }
            }
            isLoading = true
            hasSearched = true
            let found = (try? await apiClient.search(query: trimmed)) ?? []
            guard !Task.isCancelled else { return }
            results = found
            isLoading = false
        }
    }
}
