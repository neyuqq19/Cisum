import Foundation
import ImageIO
import UIKit

public final class ArtworkCache: @unchecked Sendable {
    public static let shared = ArtworkCache()

    private let memoryCache = NSCache<NSString, UIImage>()
    private let session: URLSession

    public init(session: URLSession? = nil) {
        memoryCache.countLimit = 80
        memoryCache.totalCostLimit = 16 * 1024 * 1024

        if let session = session {
            self.session = session
        } else {
            let config = URLSessionConfiguration.default
            config.urlCache = URLCache(
                memoryCapacity: 10 * 1024 * 1024,
                diskCapacity: 50 * 1024 * 1024,
                diskPath: "cisum_artwork_cache"
            )
            config.requestCachePolicy = .returnCacheDataElseLoad
            self.session = URLSession(configuration: config)
        }
    }

    public func loadImage(urlString: String, maxPixelSize: CGFloat = 512) async -> UIImage? {
        guard !urlString.isEmpty, let url = URL(string: urlString) else {
            return nil
        }

        let key = "\(urlString)#\(Int(maxPixelSize))" as NSString
        if let cached = memoryCache.object(forKey: key) {
            return cached
        }

        do {
            let (data, response) = try await session.data(from: url)
            try Task.checkCancellation()
            if let http = response as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
                return nil
            }
            guard let image = Self.downsample(data: data, maxPixelSize: maxPixelSize) else {
                return nil
            }
            let cost = Int(image.size.width * image.size.height * image.scale * image.scale * 4)
            memoryCache.setObject(image, forKey: key, cost: cost)
            return image
        } catch {
            return nil
        }
    }

    public static func downsample(data: Data, maxPixelSize: CGFloat) -> UIImage? {
        let sourceOptions = [kCGImageSourceShouldCache: false] as CFDictionary
        guard let source = CGImageSourceCreateWithData(data as CFData, sourceOptions) else {
            return nil
        }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixelSize
        ]
        guard let cgImage = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
            return nil
        }
        return UIImage(cgImage: cgImage)
    }
}
