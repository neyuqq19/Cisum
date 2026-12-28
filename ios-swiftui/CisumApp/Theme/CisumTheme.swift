import SwiftUI

public enum CisumTheme {
    // Dark Graphite Ramp — anodized studio deck (mirrors src/index.css)
    public static let bgDeepest = Color(hex: 0x0F0F10)
    public static let bgPage = Color(hex: 0x141415)
    public static let bgSurface = Color(hex: 0x19191B)
    public static let bgSurfaceHover = Color(hex: 0x1F1F22)
    public static let bgRaised = Color(hex: 0x232325)

    // Hairlines & top-edge specular
    public static let borderHairline = Color(white: 0.93, opacity: 0.08)
    public static let borderStrong = Color(white: 0.93, opacity: 0.14)
    public static let highlightTop = Color.white.opacity(0.08)

    // Three Text Roles
    public static let textPrimary = Color(hex: 0xEDEDED)
    public static let textSecondary = Color(hex: 0xA1A1A6)
    public static let textMuted = Color(hex: 0x85858B)

    // Single Accent & Semantics
    public static let accent = Color(hex: 0xE5484D)
    public static let accentMuted = Color(hex: 0xE5484D, opacity: 0.14)
    public static let positive = Color(hex: 0x4CC38A)
    public static let warning = Color(hex: 0xD99B38)

    // Nested Radii (inner = outer - padding, min 4)
    public static let radiusXS: CGFloat = 4
    public static let radiusSM: CGFloat = 8
    public static let radiusMD: CGFloat = 12
    public static let radiusLG: CGFloat = 16

    // Single Easing Curve
    public static let easeOut = Animation.timingCurve(0.22, 1, 0.36, 1, duration: 0.16)
    public static let sheetEase = Animation.timingCurve(0.22, 1, 0.36, 1, duration: 0.32)
}

public extension Color {
    init(hex: UInt32, opacity: Double = 1.0) {
        let r = Double((hex >> 16) & 0xFF) / 255.0
        let g = Double((hex >> 8) & 0xFF) / 255.0
        let b = Double(hex & 0xFF) / 255.0
        self.init(.sRGB, red: r, green: g, blue: b, opacity: opacity)
    }
}

public struct CisumPressStyle: ButtonStyle {
    public init() {}

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.98 : 1.0)
            .opacity(configuration.isPressed ? 0.88 : 1.0)
            .animation(CisumTheme.easeOut, value: configuration.isPressed)
    }
}

public struct CisumPrimaryButtonStyle: ButtonStyle {
    public var height: CGFloat = 40
    public var fullWidth: Bool = false

    public init(height: CGFloat = 40, fullWidth: Bool = false) {
        self.height = height
        self.fullWidth = fullWidth
    }

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 14, weight: .medium))
            .foregroundColor(CisumTheme.bgDeepest)
            .padding(.horizontal, 16)
            .frame(maxWidth: fullWidth ? .infinity : nil, minHeight: height, maxHeight: height)
            .background(CisumTheme.textPrimary)
            .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
            .scaleEffect(configuration.isPressed ? 0.98 : 1.0)
            .opacity(configuration.isPressed ? 0.88 : 1.0)
            .animation(CisumTheme.easeOut, value: configuration.isPressed)
    }
}

public struct CisumSecondaryButtonStyle: ButtonStyle {
    public var height: CGFloat = 40
    public var fullWidth: Bool = false

    public init(height: CGFloat = 40, fullWidth: Bool = false) {
        self.height = height
        self.fullWidth = fullWidth
    }

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 14, weight: .medium))
            .foregroundColor(CisumTheme.textPrimary)
            .padding(.horizontal, 16)
            .frame(maxWidth: fullWidth ? .infinity : nil, minHeight: height, maxHeight: height)
            .background(CisumTheme.bgRaised)
            .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                    .stroke(CisumTheme.borderHairline, lineWidth: 1)
            )
            .overlay(alignment: .top) {
                Rectangle()
                    .fill(CisumTheme.highlightTop)
                    .frame(height: 1)
                    .padding(.horizontal, 8)
            }
            .scaleEffect(configuration.isPressed ? 0.98 : 1.0)
            .opacity(configuration.isPressed ? 0.88 : 1.0)
            .animation(CisumTheme.easeOut, value: configuration.isPressed)
    }
}

public struct CisumFieldModifier: ViewModifier {
    public init() {}

    public func body(content: Content) -> some View {
        content
            .font(.system(size: 14))
            .foregroundColor(CisumTheme.textPrimary)
            .padding(.horizontal, 12)
            .frame(height: 44)
            .background(CisumTheme.bgRaised)
            .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                    .stroke(CisumTheme.borderHairline, lineWidth: 1)
            )
    }
}

public extension View {
    func cisumField() -> some View {
        modifier(CisumFieldModifier())
    }
}

public enum ThumbnailURL {
    private static let youtubeRegex = try? NSRegularExpression(
        pattern: #"^(https?://i\.ytimg\.com/vi/[^/]+)/(hq720|maxresdefault|sddefault|hqdefault)\.jpg"#,
        options: [.caseInsensitive]
    )

    private static let unsplashRegex = try? NSRegularExpression(
        pattern: #"([?&])w=400(&|$)"#
    )

    public static func compact(_ urlString: String) -> String {
        guard !urlString.isEmpty else { return urlString }

        // Rewrite high-res YouTube thumbnails to mqdefault (320x180)
        if let regex = youtubeRegex {
            let range = NSRange(location: 0, length: (urlString as NSString).length)
            if regex.firstMatch(in: urlString, options: [], range: range) != nil {
                return regex.stringByReplacingMatches(
                    in: urlString,
                    options: [],
                    range: range,
                    withTemplate: "$1/mqdefault.jpg"
                )
            }
        }

        // Rewrite Unsplash w=400 thumbnails to w=160 for compact rows/tiles
        if urlString.contains("images.unsplash.com"),
           let regex = unsplashRegex {
            let range = NSRange(location: 0, length: (urlString as NSString).length)
            return regex.stringByReplacingMatches(
                in: urlString,
                options: [],
                range: range,
                withTemplate: "$1w=160$2"
            )
        }

        return urlString
    }
}

public enum TimeFormatter {
    public static func mmss(_ seconds: Double) -> String {
        guard seconds.isFinite && seconds >= 0 else { return "0:00" }
        let total = Int(seconds)
        let m = total / 60
        let s = total % 60
        return String(format: "%d:%02d", m, s)
    }
}
