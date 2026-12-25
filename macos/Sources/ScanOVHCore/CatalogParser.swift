import Foundation

public enum CatalogParser {
    public static func parse(_ html: String) -> [ServerOffer] {
        guard let cardRegex = try? NSRegularExpression(
            pattern: #"<div class="ods-card--all-server"[^>]*>"#
        ) else {
            return []
        }

        let matches = cardRegex.matches(
            in: html,
            range: NSRange(html.startIndex..., in: html)
        )
        var offers: [ServerOffer] = []

        for (index, match) in matches.enumerated() {
            guard let startRange = Range(match.range, in: html) else {
                continue
            }
            let endIndex: String.Index
            if index + 1 < matches.count,
               let nextRange = Range(matches[index + 1].range, in: html) {
                endIndex = nextRange.lowerBound
            } else {
                endIndex = html.endIndex
            }
            let block = String(html[startRange.lowerBound..<endIndex])
            if let offer = parseCard(block) {
                offers.append(offer)
            }
        }

        return offers
    }

    private static func parseCard(_ block: String) -> ServerOffer? {
        guard let openingEnd = block.firstIndex(of: ">") else {
            return nil
        }
        let openingTag = String(block[..<openingEnd])
        guard let productID = attribute("data-product-id", in: openingTag) else {
            return nil
        }

        let text = htmlToText(block)
        let cpuPattern = "(\\d+)\\s*c\\s*/\\s*(\\d+)\\s*t"
        guard let cores = capture(cpuPattern, in: text, group: 1, options: .caseInsensitive),
              let threads = capture(cpuPattern, in: text, group: 2, options: .caseInsensitive),
              cores == "8",
              threads == "16" else {
            return nil
        }

        guard let pageURLString = capture(
            #"href="?(https://eco\.ovhcloud\.com/fr/[^\s">]+)"#,
            in: block
        ),
        let pageURL = URL(string: decodeEntities(pageURLString)) else {
            return nil
        }

        let productParts = productID.components(separatedBy: "-|-")
        let name = productParts.first ?? productID
        let cpuModel = productParts.count > 1
            ? productParts[1].replacingOccurrences(of: "-", with: " ")
            : ""

        var planCodes: [String] = []
        if let planRegex = try? NSRegularExpression(
            pattern: "data-product-id=\"([^\"]+)\"[^>]*data-product-plancode="
        ) {
            let matches = planRegex.matches(
                in: block,
                range: NSRange(block.startIndex..., in: block)
            )
            for match in matches {
                guard let range = Range(match.range(at: 1), in: block) else {
                    continue
                }
                let code = String(block[range])
                if !code.contains("|-") && !planCodes.contains(code) {
                    planCodes.append(code)
                }
            }
        }

        let price = capture(
            "<span class=\"price-value\">\\s*([^<]+?)\\s*</span>",
            in: block
        )
        .map {
            decodeEntities($0).trimmingCharacters(in: .whitespacesAndNewlines)
        } ?? ""

        return ServerOffer(
            id: productID,
            name: name,
            cpuModel: cpuModel,
            price: price,
            pageURL: pageURL,
            planCodes: planCodes
        )
    }

    private static func attribute(_ name: String, in tag: String) -> String? {
        capture("\(name)=\"([^\"]*)\"", in: tag)
    }

    private static func capture(
        _ pattern: String,
        in text: String,
        group: Int = 1,
        options: NSRegularExpression.Options = []
    ) -> String? {
        guard let regex = try? NSRegularExpression(pattern: pattern, options: options),
              let match = regex.firstMatch(
                in: text,
                range: NSRange(text.startIndex..., in: text)
              ),
              let range = Range(match.range(at: group), in: text) else {
            return nil
        }
        return String(text[range])
    }

    private static func htmlToText(_ html: String) -> String {
        var text = html
        if let regex = try? NSRegularExpression(pattern: "<[^>]+>") {
            text = regex.stringByReplacingMatches(
                in: text,
                range: NSRange(text.startIndex..., in: text),
                withTemplate: " "
            )
        }
        text = decodeEntities(text)
        return text
            .split(whereSeparator: { $0.isWhitespace })
            .map { String($0) }
            .joined(separator: " ")
    }

    private static func decodeEntities(_ text: String) -> String {
        var result = text
        let namedEntities = [
            "&amp;": "&",
            "&nbsp;": " ",
            "&quot;": "\"",
            "&#39;": "'",
            "&lt;": "<",
            "&gt;": ">"
        ]
        for (entity, replacement) in namedEntities {
            result = result.replacingOccurrences(of: entity, with: replacement)
        }

        if let regex = try? NSRegularExpression(pattern: "&#(x[0-9a-fA-F]+|[0-9]+);") {
            let matches = regex.matches(
                in: result,
                range: NSRange(result.startIndex..., in: result)
            )
            for match in matches.reversed() {
                guard let range = Range(match.range, in: result),
                      let valueRange = Range(match.range(at: 1), in: result) else {
                    continue
                }
                let value = String(result[valueRange])
                let number: UInt32?
                if value.hasPrefix("x") || value.hasPrefix("X") {
                    number = UInt32(value.dropFirst(2), radix: 16)
                } else {
                    number = UInt32(value, radix: 10)
                }
                guard let number, let scalar = UnicodeScalar(number) else {
                    continue
                }
                result.replaceSubrange(range, with: String(Character(scalar)))
            }
        }

        return result
    }
}
