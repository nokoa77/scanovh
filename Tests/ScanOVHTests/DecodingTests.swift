import XCTest
@testable import ScanOVHCore

final class DecodingTests: XCTestCase {
    func testDecodesPlanAvailabilities() throws {
        let json = #"[{"fqn":"24sys03-v3.ram-32g-ecc-2666.softraid-3x1920nvme","planCode":"24sys03-v3","datacenters":[{"availability":"1H-low","datacenter":"rbx"}]}]"#
        let decoded = try JSONDecoder().decode(
            [PlanAvailability].self,
            from: Data(json.utf8)
        )

        XCTAssertEqual(decoded.count, 1)
        XCTAssertEqual(decoded[0].planCode, "24sys03-v3")
        XCTAssertEqual(decoded[0].datacenters[0].availability, "1H-low")
        XCTAssertEqual(decoded[0].datacenters[0].datacenter, "rbx")
    }

    func testDecodesQuantityAvailabilities() throws {
        let json = #"[{"availability":"1H-low","quantity":1}]"#
        let decoded = try JSONDecoder().decode(
            [QuantityAvailability].self,
            from: Data(json.utf8)
        )

        XCTAssertEqual(decoded.count, 1)
        XCTAssertEqual(decoded[0].availability, "1H-low")
        XCTAssertEqual(decoded[0].quantity, 1)
    }
}
