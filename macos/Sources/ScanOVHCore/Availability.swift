import Foundation

public enum OVHAvailability {
    public static func isOrderable(_ rawValue: String) -> Bool {
        rawValue.lowercased() == "available" || hours(rawValue) != nil
    }

    public static func label(_ rawValue: String) -> String {
        let value = rawValue.lowercased()
        if value == "available" {
            return "Disponible"
        }
        if value == "1h-low" || value == "1h-high" {
            return "Disponible instantanément"
        }
        if let hours = hours(rawValue) {
            return "Livraison sous \(hours) h"
        }
        return rawValue
    }

    public static func rank(_ rawValue: String) -> Int {
        let value = rawValue.lowercased()
        if value == "available" {
            return 0
        }
        if value == "1h-low" {
            return 1
        }
        if value == "1h-high" {
            return 2
        }
        if let hours = hours(rawValue) {
            return hours + 2
        }
        return Int.max
    }

    private static func hours(_ rawValue: String) -> Int? {
        let pattern = #"^(\d+)h(?:-(?:low|high))?$"#
        guard let regex = try? NSRegularExpression(pattern: pattern, options: .caseInsensitive),
              let match = regex.firstMatch(
                in: rawValue,
                range: NSRange(rawValue.startIndex..., in: rawValue)
              ),
              let range = Range(match.range(at: 1), in: rawValue),
              let hours = Int(rawValue[range]) else {
            return nil
        }
        return hours
    }
}
