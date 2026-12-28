import AuthenticationServices
import Combine
import Foundation
import UIKit

public enum CisumAuthError: LocalizedError, Sendable {
    case invalidURL
    case cancelled
    case missingCallback
    case invalidState
    case missingIdToken
    case serverError(String)

    public var errorDescription: String? {
        switch self {
        case .invalidURL:
            return "Đường dẫn xác thực không hợp lệ."
        case .cancelled:
            return "Người dùng đã hủy đăng nhập."
        case .missingCallback:
            return "Không nhận được phản hồi từ Google."
        case .invalidState:
            return "Phiên xác thực không hợp lệ. Vui lòng thử lại."
        case .missingIdToken:
            return "Không nhận được mã đăng nhập Google (idToken)."
        case .serverError(let msg):
            return msg
        }
    }
}

@MainActor
public final class AuthManager: NSObject, ObservableObject, ASWebAuthenticationPresentationContextProviding {
    private static let sessionKeychainKey = "cisum_firebase_user_session"

    @Published public private(set) var currentUser: CisumUserSession?
    @Published public private(set) var isAuthenticating: Bool = false
    @Published public var authError: String?

    public let config: CisumFirebaseConfig
    private let session: URLSession
    private var authSession: ASWebAuthenticationSession?

    public init(config: CisumFirebaseConfig = .default, session: URLSession = .shared) {
        self.config = config
        self.session = session
        super.init()
        restoreSession()
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        if let keyWindow = scenes.flatMap({ $0.windows }).first(where: { $0.isKeyWindow }) {
            return keyWindow
        }
        if let first = scenes.flatMap({ $0.windows }).first {
            return first
        }
        return ASPresentationAnchor()
    }

    public func signInWithGoogle() async {
        authError = nil
        isAuthenticating = true
        defer { isAuthenticating = false }

        do {
            let state = UUID().uuidString
            guard var components = URLComponents(string: "\(config.authOrigin)/auth-login.html") else {
                throw CisumAuthError.invalidURL
            }
            components.queryItems = [
                URLQueryItem(name: "platform", value: "ios"),
                URLQueryItem(name: "state", value: state)
            ]
            guard let authURL = components.url else {
                throw CisumAuthError.invalidURL
            }

            let callbackURL = try await startWebAuth(url: authURL, callbackScheme: "cisum")
            let queryItems = URLComponents(url: callbackURL, resolvingAgainstBaseURL: false)?.queryItems ?? []
            let returnedState = queryItems.first(where: { $0.name == "state" })?.value ?? ""
            guard !returnedState.isEmpty, returnedState == state else {
                throw CisumAuthError.invalidState
            }
            guard let googleIdToken = queryItems.first(where: { $0.name == "idToken" })?.value,
                  !googleIdToken.isEmpty else {
                throw CisumAuthError.missingIdToken
            }

            let user = try await exchangeGoogleIdToken(googleIdToken)
            saveSession(user)
        } catch let error as CisumAuthError {
            if case .cancelled = error { return }
            authError = error.localizedDescription
        } catch {
            authError = error.localizedDescription
        }
    }

    public func signInAnonymously() async {
        authError = nil
        isAuthenticating = true
        defer { isAuthenticating = false }

        do {
            guard let url = URL(string: "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=\(config.apiKey)") else {
                throw CisumAuthError.invalidURL
            }
            var request = URLRequest(url: url)
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: ["returnSecureToken": true])

            let (data, response) = try await session.data(for: request)
            guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                throw CisumAuthError.serverError("Phản hồi Firebase Auth không hợp lệ.")
            }
            if let http = response as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
                throw CisumAuthError.serverError(extractFirebaseError(from: json) ?? "Không thể đăng nhập ẩn danh.")
            }
            guard let uid = json["localId"] as? String,
                  let idToken = json["idToken"] as? String,
                  let refreshToken = json["refreshToken"] as? String else {
                throw CisumAuthError.serverError("Thiếu token đăng nhập ẩn danh.")
            }
            let expiresIn = Double((json["expiresIn"] as? String) ?? "3600") ?? 3600
            let user = CisumUserSession(
                uid: uid,
                email: "",
                displayName: "Người dùng ẩn danh",
                photoURL: "",
                idToken: idToken,
                refreshToken: refreshToken,
                expiresAt: Date().timeIntervalSince1970 + expiresIn,
                isAnonymous: true
            )
            saveSession(user)
        } catch {
            authError = error.localizedDescription
        }
    }

    public func signOut() {
        KeychainStore.delete(Self.sessionKeychainKey)
        currentUser = nil
        authError = nil
    }

    public func validIdToken() async throws -> String {
        guard let user = currentUser else {
            throw CisumAuthError.serverError("Chưa đăng nhập.")
        }
        if !user.isExpiringSoon {
            return user.idToken
        }
        let refreshed = try await refreshToken(for: user)
        saveSession(refreshed)
        return refreshed.idToken
    }

    // MARK: - Private

    private func startWebAuth(url: URL, callbackScheme: String) async throws -> URL {
        try await withCheckedThrowingContinuation { continuation in
            let webSession = ASWebAuthenticationSession(
                url: url,
                callbackURLScheme: callbackScheme
            ) { [weak self] callbackURL, error in
                Task { @MainActor [weak self] in
                    self?.authSession = nil
                    if let error = error {
                        let nsError = error as NSError
                        if nsError.domain == ASWebAuthenticationSessionErrorDomain &&
                            nsError.code == ASWebAuthenticationSessionError.canceledLogin.rawValue {
                            continuation.resume(throwing: CisumAuthError.cancelled)
                        } else {
                            continuation.resume(throwing: error)
                        }
                        return
                    }
                    guard let callbackURL = callbackURL else {
                        continuation.resume(throwing: CisumAuthError.missingCallback)
                        return
                    }
                    continuation.resume(returning: callbackURL)
                }
            }
            webSession.presentationContextProvider = self
            webSession.prefersEphemeralWebBrowserSession = false
            self.authSession = webSession
            if !webSession.start() {
                self.authSession = nil
                continuation.resume(throwing: CisumAuthError.serverError("Không thể mở cửa sổ xác thực."))
            }
        }
    }

    private func exchangeGoogleIdToken(_ googleIdToken: String) async throws -> CisumUserSession {
        guard let url = URL(string: "https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=\(config.apiKey)") else {
            throw CisumAuthError.invalidURL
        }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")

        let postBody = "id_token=\(googleIdToken.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? googleIdToken)&providerId=google.com"
        let payload: [String: Any] = [
            "postBody": postBody,
            "requestUri": "\(config.authOrigin)/",
            "returnIdpCredential": true,
            "returnSecureToken": true
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: payload)

        let (data, response) = try await session.data(for: request)
        guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw CisumAuthError.serverError("Phản hồi Firebase Auth không hợp lệ.")
        }
        if let http = response as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
            throw CisumAuthError.serverError(extractFirebaseError(from: json) ?? "Đăng nhập Google thất bại.")
        }
        guard let uid = json["localId"] as? String,
              let idToken = json["idToken"] as? String,
              let refreshToken = json["refreshToken"] as? String else {
            throw CisumAuthError.serverError("Thiếu thông tin phiên đăng nhập từ Firebase.")
        }
        let expiresIn = Double((json["expiresIn"] as? String) ?? "3600") ?? 3600
        return CisumUserSession(
            uid: uid,
            email: (json["email"] as? String) ?? "",
            displayName: (json["displayName"] as? String) ?? "",
            photoURL: (json["photoUrl"] as? String) ?? "",
            idToken: idToken,
            refreshToken: refreshToken,
            expiresAt: Date().timeIntervalSince1970 + expiresIn,
            isAnonymous: false
        )
    }

    private func refreshToken(for user: CisumUserSession) async throws -> CisumUserSession {
        guard let url = URL(string: "https://securetoken.googleapis.com/v1/token?key=\(config.apiKey)") else {
            throw CisumAuthError.invalidURL
        }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        let encoded = user.refreshToken.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? user.refreshToken
        request.httpBody = "grant_type=refresh_token&refresh_token=\(encoded)".data(using: .utf8)

        let (data, response) = try await session.data(for: request)
        guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw CisumAuthError.serverError("Không thể làm mới phiên đăng nhập.")
        }
        if let http = response as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
            throw CisumAuthError.serverError(extractFirebaseError(from: json) ?? "Phiên đăng nhập đã hết hạn.")
        }
        guard let newIdToken = json["id_token"] as? String,
              let newRefreshToken = json["refresh_token"] as? String else {
            throw CisumAuthError.serverError("Thiếu token sau khi làm mới.")
        }
        let expiresIn = Double((json["expires_in"] as? String) ?? "3600") ?? 3600
        var updated = user
        updated.idToken = newIdToken
        updated.refreshToken = newRefreshToken
        updated.expiresAt = Date().timeIntervalSince1970 + expiresIn
        return updated
    }

    private func saveSession(_ user: CisumUserSession) {
        currentUser = user
        if let data = try? JSONEncoder().encode(user) {
            KeychainStore.save(data, for: Self.sessionKeychainKey)
        }
    }

    private func restoreSession() {
        guard let data = KeychainStore.load(for: Self.sessionKeychainKey),
              let saved = try? JSONDecoder().decode(CisumUserSession.self, from: data) else {
            return
        }
        currentUser = saved
    }

    private func extractFirebaseError(from json: [String: Any]) -> String? {
        if let errObj = json["error"] as? [String: Any], let msg = errObj["message"] as? String {
            return msg
        }
        return nil
    }
}
