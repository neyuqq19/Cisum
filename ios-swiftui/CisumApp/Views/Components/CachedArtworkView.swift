import SwiftUI
import UIKit

public struct CachedArtworkView: View {
    public let urlString: String
    public var maxPixelSize: CGFloat = 120
    public var cornerRadius: CGFloat = CisumTheme.radiusSM

    @State private var image: UIImage?

    public init(urlString: String, maxPixelSize: CGFloat = 120, cornerRadius: CGFloat = CisumTheme.radiusSM) {
        self.urlString = urlString
        self.maxPixelSize = maxPixelSize
        self.cornerRadius = cornerRadius
    }

    public var body: some View {
        ZStack {
            CisumTheme.bgRaised
            if let image = image {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
            } else {
                Image(systemName: "music.note")
                    .font(.system(size: 16, weight: .regular))
                    .foregroundColor(CisumTheme.textMuted)
            }
        }
        .clipped()
        .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                .stroke(CisumTheme.borderHairline, lineWidth: 1)
        )
        .task(id: "\(urlString)#\(Int(maxPixelSize))") {
            let loaded = await ArtworkCache.shared.loadImage(urlString: urlString, maxPixelSize: maxPixelSize)
            if !Task.isCancelled {
                image = loaded
            }
        }
    }
}
