import XCTest
@testable import ScanOVHCore

final class CatalogParserTests: XCTestCase {
    private let html = """
    <div class="ods-card--all-server" data-product="true" data-product-id="KS-2-|-Intel-Xeon-D-1540">
      <a href=https://eco.ovhcloud.com/fr/kimsufi/ks-2/>Configurer</a>
      <span class="price-value">18,99&nbsp;€</span>
      <span class="spec-tech"><span class="font-weight-bold">Intel Xeon-D 1540</span><br><span class="font-weight-bold">8</span> c / <span class="font-weight-bold">16</span> t</span>
      <div data-product-id="24sk202-sgp" data-product-plancode=""></div>
      <div data-product-id="24sk202" data-product-plancode=""></div>
    </div>
    <div class="ods-card--all-server" data-product="true" data-product-id="KS-A-|-Intel-i7-6700k">
      <a href="https://eco.ovhcloud.com/fr/kimsufi/ks-a/">Configurer</a>
      <span class="price-value">54,99&nbsp;€</span>
      <span class="spec-tech"><span class="font-weight-bold">Intel i7-6700k</span><br><span class="font-weight-bold">4</span> c / <span class="font-weight-bold">8</span> t</span>
      <div data-product-id="24hci-a2" data-product-plancode=""></div>
    </div>
    """

    func testParsesOnly8C16TOffers() throws {
        let offers = CatalogParser.parse(html)
        XCTAssertEqual(offers.count, 1)

        let offer = try XCTUnwrap(offers.first)
        XCTAssertEqual(offer.name, "KS-2")
        XCTAssertEqual(offer.cpuModel, "Intel Xeon D 1540")
        XCTAssertEqual(offer.price, "18,99 €")
        XCTAssertEqual(offer.planCodes, ["24sk202-sgp", "24sk202"])
        XCTAssertEqual(
            offer.pageURL.absoluteString,
            "https://eco.ovhcloud.com/fr/kimsufi/ks-2/"
        )
    }
}
