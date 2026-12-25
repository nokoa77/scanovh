import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public enum OVHClientError: Error, LocalizedError {
    case invalidResponse
    case httpStatus(Int)
    case invalidData
    case noOffers

    public var errorDescription: String? {
        switch self {
        case .invalidResponse:
            return "Réponse invalide du serveur OVHcloud."
        case .httpStatus(let status):
            return "Erreur HTTP \(status) du serveur OVHcloud."
        case .invalidData:
            return "Données invalides reçues du serveur OVHcloud."
        case .noOffers:
            return "Aucune offre 8 cœurs / 16 threads détectée."
        }
    }
}

public struct PlanAvailability: Decodable {
    public let fqn: String
    public let planCode: String
    public let datacenters: [DatacenterAvailability]
}

public struct DatacenterAvailability: Decodable {
    public let availability: String
    public let datacenter: String
}

public struct QuantityAvailability: Decodable {
    public let availability: String
    public let quantity: Int?
}

public typealias OVHDataLoader = (URLRequest) async throws -> (Data, Int)

public final class OVHClient {
    private let catalogURL: URL
    private let apiBaseURL: URL
    private let dataLoader: OVHDataLoader

    public convenience init() {
        self.init(
            catalogURL: URL(string: "https://eco.ovhcloud.com/fr/")!,
            apiBaseURL: URL(string: "https://www.ovh.com/engine/api/")!,
            dataLoader: { request in
                let (data, response) = try await URLSession.shared.data(for: request)
                guard let httpResponse = response as? HTTPURLResponse else {
                    throw OVHClientError.invalidResponse
                }
                return (data, httpResponse.statusCode)
            }
        )
    }

    public init(
        catalogURL: URL,
        apiBaseURL: URL,
        dataLoader: @escaping OVHDataLoader
    ) {
        self.catalogURL = catalogURL
        self.apiBaseURL = apiBaseURL
        self.dataLoader = dataLoader
    }

    public func scan() async throws -> ScanReport {
        let data = try await fetchData(from: catalogURL, accept: "text/html")
        guard let html = String(data: data, encoding: .utf8) else {
            throw OVHClientError.invalidData
        }

        let offers = CatalogParser.parse(html).filter { !$0.planCodes.isEmpty }
        guard !offers.isEmpty else {
            throw OVHClientError.noOffers
        }

        var warnings: [String] = []
        var bestResults: [String: ServerResult] = [:]
        var quantityCache: [String: QuantityAvailability] = [:]

        for offer in offers {
            for planCode in offer.planCodes {
                let configurations: [PlanAvailability]
                do {
                    configurations = try await fetchPlanAvailabilities(planCode: planCode)
                } catch {
                    warnings.append("\(planCode) : \(error.localizedDescription)")
                    continue
                }

                for configuration in configurations {
                    for datacenter in configuration.datacenters {
                        guard let location = OVHLocation.from(code: datacenter.datacenter),
                              OVHAvailability.isOrderable(datacenter.availability) else {
                            continue
                        }

                        let key = "\(configuration.fqn)|\(datacenter.datacenter)"
                        let quantity: QuantityAvailability
                        if let cached = quantityCache[key] {
                            quantity = cached
                        } else {
                            do {
                                quantity = try await fetchQuantityAvailability(
                                    configuration: configuration,
                                    datacenter: datacenter.datacenter
                                )
                                quantityCache[key] = quantity
                            } catch {
                                warnings.append(
                                    "\(configuration.fqn) / \(datacenter.datacenter) : \(error.localizedDescription)"
                                )
                                continue
                            }
                        }

                        guard (quantity.quantity ?? 0) > 0,
                              OVHAvailability.isOrderable(quantity.availability) else {
                            continue
                        }

                        let result = ServerResult(
                            offer: offer,
                            location: location,
                            availability: quantity.availability,
                            planCode: planCode,
                            configuration: configuration.fqn
                        )
                        if let existing = bestResults[result.id],
                           OVHAvailability.rank(existing.availability)
                            <= OVHAvailability.rank(result.availability) {
                            continue
                        }
                        bestResults[result.id] = result
                    }
                }
            }
        }

        let results = bestResults.values.sorted { left, right in
            let leftRank = OVHAvailability.rank(left.availability)
            let rightRank = OVHAvailability.rank(right.availability)
            if leftRank != rightRank {
                return leftRank < rightRank
            }
            if left.location.city != right.location.city {
                return left.location.city < right.location.city
            }
            return left.serverName < right.serverName
        }

        return ScanReport(results: results, warnings: warnings)
    }

    private func fetchPlanAvailabilities(planCode: String) async throws -> [PlanAvailability] {
        guard let baseURL = apiURL("dedicated/server/datacenter/availabilities"),
              var components = URLComponents(url: baseURL, resolvingAgainstBaseURL: false) else {
            throw OVHClientError.invalidResponse
        }
        components.queryItems = [
            URLQueryItem(name: "excludeDatacenters", value: "false"),
            URLQueryItem(name: "planCode", value: planCode)
        ]
        guard let url = components.url else {
            throw OVHClientError.invalidResponse
        }
        let data = try await fetchData(from: url, accept: "application/json")
        return try JSONDecoder().decode([PlanAvailability].self, from: data)
    }

    private func fetchQuantityAvailability(
        configuration: PlanAvailability,
        datacenter: String
    ) async throws -> QuantityAvailability {
        let allowedCharacters = CharacterSet.urlPathAllowed
        let encodedConfiguration = configuration.fqn.addingPercentEncoding(
            withAllowedCharacters: allowedCharacters
        ) ?? configuration.fqn
        let encodedDatacenter = datacenter.addingPercentEncoding(
            withAllowedCharacters: allowedCharacters
        ) ?? datacenter
        let path = "dedicated/server/availabilities/fqn/\(encodedConfiguration)/datacenter/\(encodedDatacenter)"
        guard let baseURL = apiURL(path),
              var components = URLComponents(url: baseURL, resolvingAgainstBaseURL: false) else {
            throw OVHClientError.invalidResponse
        }
        components.queryItems = [URLQueryItem(name: "quantity", value: "1")]
        guard let url = components.url else {
            throw OVHClientError.invalidResponse
        }
        let data = try await fetchData(from: url, accept: "application/json")
        let availabilities = try JSONDecoder().decode([QuantityAvailability].self, from: data)
        guard let first = availabilities.first else {
            throw OVHClientError.invalidData
        }
        return first
    }

    private func apiURL(_ path: String) -> URL? {
        URL(string: path, relativeTo: apiBaseURL)?.absoluteURL
    }

    private func fetchData(from url: URL, accept: String) async throws -> Data {
        var request = URLRequest(url: url)
        request.timeoutInterval = 30
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.setValue("ScanOVH/1.0", forHTTPHeaderField: "User-Agent")
        request.setValue(accept, forHTTPHeaderField: "Accept")

        let (data, statusCode) = try await dataLoader(request)
        guard (200..<300).contains(statusCode) else {
            throw OVHClientError.httpStatus(statusCode)
        }
        return data
    }
}
