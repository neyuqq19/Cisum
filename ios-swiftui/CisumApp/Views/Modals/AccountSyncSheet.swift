import SwiftUI

public struct AccountSyncSheet: View {
    @EnvironmentObject private var auth: AuthManager
    @EnvironmentObject private var library: LibraryStore
    @Environment(\.dismiss) private var dismiss

    @State private var statusMessage: String?

    public init() {}

    public var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let error = auth.authError ?? library.syncError {
                        Text(error)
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

                    if let statusMessage = statusMessage {
                        Text(statusMessage)
                            .font(.system(size: 13))
                            .foregroundColor(CisumTheme.positive)
                            .padding(12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(CisumTheme.bgSurface)
                            .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                                    .stroke(CisumTheme.positive.opacity(0.35), lineWidth: 1)
                            )
                    }

                    if let user = auth.currentUser {
                        HStack(spacing: 12) {
                            if !user.photoURL.isEmpty {
                                CachedArtworkView(
                                    urlString: user.photoURL,
                                    maxPixelSize: 120,
                                    cornerRadius: 24
                                )
                                .frame(width: 48, height: 48)
                            } else {
                                Circle()
                                    .fill(CisumTheme.bgRaised)
                                    .frame(width: 48, height: 48)
                                    .overlay(
                                        Circle().stroke(CisumTheme.borderHairline, lineWidth: 1)
                                    )
                                    .overlay(
                                        Text(String(user.displayName.first ?? user.email.first ?? "U").uppercased())
                                            .font(.system(size: 18, weight: .medium))
                                            .foregroundColor(CisumTheme.textPrimary)
                                    )
                            }

                            VStack(alignment: .leading, spacing: 2) {
                                Text(user.displayName.isEmpty ? "Người dùng Cisum" : user.displayName)
                                    .font(.system(size: 15, weight: .medium))
                                    .foregroundColor(CisumTheme.textPrimary)
                                Text(user.email.isEmpty ? "Đã liên kết thiết bị" : user.email)
                                    .font(.system(size: 12))
                                    .foregroundColor(CisumTheme.textSecondary)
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

                        VStack(spacing: 8) {
                            Button {
                                Task {
                                    statusMessage = nil
                                    await library.syncWithCloud(auth: auth)
                                    if library.syncError == nil {
                                        statusMessage = "Đã đồng bộ từ Cloud"
                                    }
                                }
                            } label: {
                                if library.isSyncing {
                                    ProgressView().tint(CisumTheme.bgDeepest)
                                } else {
                                    Label("Tải lại từ Cloud", systemImage: "arrow.triangle.2.circlepath")
                                }
                            }
                            .buttonStyle(CisumPrimaryButtonStyle(height: 40, fullWidth: true))
                            .disabled(library.isSyncing)

                            Button {
                                Task {
                                    statusMessage = nil
                                    do {
                                        try await library.uploadLocalToCloud(auth: auth)
                                        statusMessage = "Đã đẩy thư viện lên Cloud"
                                    } catch {
                                        statusMessage = "Lỗi đồng bộ: \(error.localizedDescription)"
                                    }
                                }
                            } label: {
                                Label("Đẩy thư viện lên Cloud", systemImage: "icloud.and.arrow.up")
                            }
                            .buttonStyle(CisumSecondaryButtonStyle(height: 40, fullWidth: true))
                            .disabled(library.isSyncing)

                            Button(role: .destructive) {
                                auth.signOut()
                                statusMessage = nil
                            } label: {
                                Label("Đăng xuất", systemImage: "rectangle.portrait.and.arrow.right")
                                    .font(.system(size: 14, weight: .medium))
                                    .foregroundColor(CisumTheme.accent)
                                    .frame(maxWidth: .infinity, minHeight: 40)
                            }
                            .buttonStyle(CisumPressStyle())
                        }
                        .padding(16)
                        .background(CisumTheme.bgSurface)
                        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                                .stroke(CisumTheme.borderHairline, lineWidth: 1)
                        )
                    } else {
                        VStack(alignment: .leading, spacing: 12) {
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Đăng nhập để đồng bộ")
                                    .font(.system(size: 16, weight: .medium))
                                    .foregroundColor(CisumTheme.textPrimary)
                                Text("Playlist và bài hát yêu thích đồng bộ hai chiều với Web và Desktop")
                                    .font(.system(size: 13))
                                    .foregroundColor(CisumTheme.textSecondary)
                            }

                            Button {
                                Task {
                                    await auth.signInWithGoogle()
                                    if auth.currentUser != nil {
                                        await library.syncWithCloud(auth: auth)
                                    }
                                }
                            } label: {
                                if auth.isAuthenticating {
                                    ProgressView().tint(CisumTheme.bgDeepest)
                                } else {
                                    Text("Tiếp tục với Google")
                                }
                            }
                            .buttonStyle(CisumPrimaryButtonStyle(height: 44, fullWidth: true))
                            .disabled(auth.isAuthenticating)

                            Button {
                                Task {
                                    await auth.signInAnonymously()
                                    if auth.currentUser != nil {
                                        await library.syncWithCloud(auth: auth)
                                    }
                                }
                            } label: {
                                Text("Dùng chế độ ẩn danh")
                            }
                            .buttonStyle(CisumSecondaryButtonStyle(height: 40, fullWidth: true))
                            .disabled(auth.isAuthenticating)
                        }
                        .padding(20)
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
            .navigationTitle("Đồng bộ đám mây")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Đóng") { dismiss() }
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}
