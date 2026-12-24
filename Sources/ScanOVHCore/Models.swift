import Foundation

public struct ServerOffer: Identifiable, Equatable {
    public let id: String
    public let name: String
    public let cpuModel: String
    public let price: String
    public let pageURL: URL
    public let planCodes: [String]

    public init(
        id: String,
        name: String,
        cpuModel: String,
        price: String,
        pageURL: URL,
        planCodes: [String]
    ) {
        self.id = id
        self.name = name
        self.cpuModel = cpuModel
        self.price = price
        self.pageURL = pageURL
        self.planCodes = planCodes
    }
}

public enum OVHLocation: String, CaseIterable, Hashable {
    case gravelines = "gra"
    case roubaix = "rbx"
    case strasbourg = "sbg"
    case paris = "par"
    case parisMultiAZ = "eu-west-par-a"

    public var city: String {
        switch self {
        case .gravelines:
            return "Gravelines"
        case .roubaix:
            return "Roubaix"
        case .strasbourg:
            return "Strasbourg"
        case .paris, .parisMultiAZ:
            return "Paris"
        }
    }

    public static func from(code: String) -> OVHLocation? {
        OVHLocation(rawValue: code.lowercased())
    }
}

public struct ServerResult: Identifiable, Equatable {
    public let id: String
    public let offer: ServerOffer
    public let location: OVHLocation
    public let availability: String
    public let planCode: String
    public let configuration: String

    public init(
        offer: ServerOffer,
        location: OVHLocation,
        availability: String,
        planCode: String,
        configuration: String
    ) {
        self.id = "\(offer.id)-\(location.rawValue)"
        self.offer = offer
        self.location = location
        self.availability = availability
        self.planCode = planCode
        self.configuration = configuration
    }

    public var serverName: String {
        offer.name
    }

    public var cpuModel: String {
        offer.cpuModel
    }

    public var price: String {
        offer.price
    }

    public var pageURL: URL {
        offer.pageURL
    }

    public var availabilityLabel: String {
        OVHAvailability.label(availability)
    }
}

public struct ScanReport: Equatable {
    public let results: [ServerResult]
    public let warnings: [String]

    public init(results: [ServerResult], warnings: [String]) {
        self.results = results
        self.warnings = warnings
    }
}
