import SwiftUI

public struct AccountSyncSheet: View {
    @EnvironmentObject private var auth: AuthManager
    @EnvironmentObject private var library: LibraryStore
    @Environment(\.dismiss) private var dismiss

    @State private var statusMessage: String?

    public init() {}

    public var body: some View {
        NavigationStack {
            Form {
                if let error = auth.authError ?? library.syncError {
                    Section {
                        Text(error)
                            .font(.system(size: 13))
                            .foregroundColor(CisumTheme.accent)
                    }
                }

                if let statusMessage = statusMessage {
                    Section {
                        Text(statusMessage)
                            .font(.system(size: 13))
                            .foregroundColor(CisumTheme.positive)
                    }
                }

                if let user = auth.currentUser {
                    Section("Tài khoản") {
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
                                        Text(String(user.displayName.first ?? user.email.first ?? "U").uppercased())
                                            .font(.system(size: 18, weight: .semibold))
                                            .foregroundColor(CisumTheme.textPrimary)
                                    )
                            }

                            VStack(alignment: .leading, spacing: 3) {
                                Text(user.displayName.isEmpty ? "Người dùng Cisum" : user.displayName)
                                    .font(.system(size: 15, weight: .medium))
                                    .foregroundColor(CisumTheme.textPrimary)
                                Text(user.email.isEmpty ? "Đã liên kết thiết bị" : user.email)
                                    .font(.system(size: 12))
                                    .foregroundColor(CisumTheme.textSecondary)
                            }
                        }
                    }

                    Section("Đồng bộ Firestore") {
                        Button {
                            Task {
                                statusMessage = nil
                                await library.syncWithCloud(auth: auth)
                                if library.syncError == nil {
                                    statusMessage = "Đã đồng bộ dữ liệu từ Cloud."
                                }
                            }
                        } label: {
                            HStack {
                                Label("Tải lại từ Cloud", systemImage: "arrow.triangle.2.circlepath")
                                Spacer()
                                if library.isSyncing {
                                    ProgressView()
                                }
                            }
                        }
                        .disabled(library.isSyncing)

                        Button {
                            Task {
                                statusMessage = nil
                                do {
                                    try await library.uploadLocalToCloud(auth: auth)
                                    statusMessage = "Đã đẩy thư viện lên Cloud."
                                } catch {
                                    statusMessage = "Lỗi đồng bộ: \(error.localizedDescription)"
                                }
                            }
                        } label: {
                            Label("Đẩy thư viện lên Cloud", systemImage: "icloud.and.arrow.up")
                        }
                        .disabled(library.isSyncing)

                        Button(role: .destructive) {
                            auth.signOut()
                            statusMessage = nil
                        } label: {
                            Label("Đăng xuất", systemImage: "rectangle.portrait.and.arrow.right")
                        }
                    }
                } else {
                    Section {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Đăng nhập để đồng bộ")
                                .font(.system(size: 16, weight: .semibold))
                                .foregroundColor(CisumTheme.textPrimary)
                            Text("Playlist và bài hát yêu thích sẽ tự động đồng bộ hai chiều với bản Web và Desktop.")
                                .font(.system(size: 13))
                                .foregroundColor(CisumTheme.textSecondary)
                        }
                        .padding(.vertical, 4)

                        Button {
                            Task {
                                await auth.signInWithGoogle()
                                if auth.currentUser != nil {
                                    await library.syncWithCloud(auth: auth)
                                }
                            }
                        } label: {
                            HStack {
                                Spacer()
                                if auth.isAuthenticating {
                                    ProgressView().tint(CisumTheme.bgDeepest)
                                } else {
                                    Text("Tiếp tục với Google")
                                        .fontWeight(.medium)
                                }
                                Spacer()
                            }
                            .frame(height: 40)
                            .background(CisumTheme.textPrimary)
                            .foregroundColor(CisumTheme.bgDeepest)
                            .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                        }
                        .disabled(auth.isAuthenticating)
                        .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))

                        Button {
                            Task {
                                await auth.signInAnonymously()
                                if auth.currentUser != nil {
                                    await library.syncWithCloud(auth: auth)
                                }
                            }
                        } label: {
                            HStack {
                                Spacer()
                                Text("Dùng chế độ ẩn danh")
                                Spacer()
                            }
                        }
                        .disabled(auth.isAuthenticating)
                    }
                }
            }
            .scrollContentBackground(.hidden)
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
