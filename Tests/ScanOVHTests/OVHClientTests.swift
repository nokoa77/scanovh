import XCTest
@testable import ScanOVHCore

final class OVHClientTests: XCTestCase {
    func testScanReturnsOnlyVerifiedOrderableOffers() async throws {
        let catalogHTML = """
        <div class="ods-card--all-server" data-product="true" data-product-id="KS-2-|-Intel-Xeon-D-1540">
          <a href=https://eco.ovhcloud.com/fr/kimsufi/ks-2/>Configurer</a>
          <span class="price-value">18,99&nbsp;€</span>
          <span class="spec-tech">8 c / 16 t</span>
          <div data-product-id="24sk202" data-product-plancode=""></div>
        </div>
        """
        let planJSON = #"""
        [
            {
                "fqn":"24sk202.ram-32g.softraid",
                "planCode":"24sk202",
                "datacenters":[
                    {"availability":"available","datacenter":"gra"},
                    {"availability":"out-of-stock","datacenter":"rbx"},
                    {"availability":"out-of-stock-preorder-allowed","datacenter":"sbg"}
                ]
            },
            {
                "fqn":"24sk202.ram-64g.softraid",
                "planCode":"24sk202",
                "datacenters":[
                    {"availability":"1H-low","datacenter":"gra"}
                ]
            }
        ]
        """#
        let catalogURL = URL(string: "https://eco.ovhcloud.com/fr/")!
        let apiBaseURL = URL(string: "https://www.ovh.com/engine/api/")!
        let loader: OVHDataLoader = { request in
            guard let url = request.url?.absoluteString else {
                throw OVHClientError.invalidResponse
            }
            if url == catalogURL.absoluteString {
                return (Data(catalogHTML.utf8), 200)
            }
            if url.contains("datacenter/availabilities") {
                return (Data(planJSON.utf8), 200)
            }
            if url.contains("24sk202.ram-32g") {
                return (Data(#"[{"availability":"available","quantity":1}]"#.utf8), 200)
            }
            if url.contains("24sk202.ram-64g") {
                return (Data(#"[{"availability":"72H","quantity":1}]"#.utf8), 200)
            }
            throw OVHClientError.invalidResponse
        }
        let client = OVHClient(
            catalogURL: catalogURL,
            apiBaseURL: apiBaseURL,
            dataLoader: loader
        )

        let report = try await client.scan()

        XCTAssertEqual(report.results.count, 1)
        XCTAssertTrue(report.warnings.isEmpty)
        let result = try XCTUnwrap(report.results.first)
        XCTAssertEqual(result.serverName, "KS-2")
        XCTAssertEqual(result.location, .gravelines)
        XCTAssertEqual(result.availability, "available")
    }
}
