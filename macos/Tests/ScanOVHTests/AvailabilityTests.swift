import XCTest
@testable import ScanOVHCore

final class AvailabilityTests: XCTestCase {
    func testOrderableStatuses() {
        XCTAssertTrue(OVHAvailability.isOrderable("available"))
        XCTAssertTrue(OVHAvailability.isOrderable("1H-low"))
        XCTAssertTrue(OVHAvailability.isOrderable("1H-high"))
        XCTAssertTrue(OVHAvailability.isOrderable("24H"))
        XCTAssertTrue(OVHAvailability.isOrderable("2160H"))

        XCTAssertFalse(OVHAvailability.isOrderable("out-of-stock"))
        XCTAssertFalse(OVHAvailability.isOrderable("out-of-stock-preorder-allowed"))
        XCTAssertFalse(OVHAvailability.isOrderable("unavailable"))
        XCTAssertFalse(OVHAvailability.isOrderable("comingSoon"))
        XCTAssertFalse(OVHAvailability.isOrderable("unknown"))
    }

    func testLabelsAndRanking() {
        XCTAssertEqual(OVHAvailability.label("available"), "Disponible")
        XCTAssertEqual(OVHAvailability.label("1H-low"), "Disponible instantanément")
        XCTAssertEqual(OVHAvailability.label("72H"), "Livraison sous 72 h")
        XCTAssertLessThan(
            OVHAvailability.rank("available"),
            OVHAvailability.rank("1H-low")
        )
        XCTAssertLessThan(
            OVHAvailability.rank("1H-low"),
            OVHAvailability.rank("24H")
        )
    }
}
