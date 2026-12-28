import Foundation

public struct CisumFirebaseConfig: Codable, Equatable, Sendable {
    public let apiKey: String
    public let projectId: String
    public let authOrigin: String

    public static let `default` = CisumFirebaseConfig(
        apiKey: "AIzaSyB63-9WCBlX5XowXq6AwyeIfmghb9QSn8s",
        projectId: "cisum-5707d",
        authOrigin: "https://cisum-music.vercel.app"
    )

    public init(apiKey: String, projectId: String, authOrigin: String = "https://cisum-music.vercel.app") {
        self.apiKey = apiKey
        self.projectId = projectId
        self.authOrigin = authOrigin
    }

    public var firestoreBaseURL: URL {
        URL(string: "https://firestore.googleapis.com/v1/projects/\(projectId)/databases/(default)/documents")!
    }

    public var firestoreCommitURL: URL {
        URL(string: "https://firestore.googleapis.com/v1/projects/\(projectId)/databases/(default)/documents:commit")!
    }

    public func documentResourceName(relativePath: String) -> String {
        "projects/\(projectId)/databases/(default)/documents/\(relativePath)"
    }
}
