// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "ScanOVH",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "ScanOVH", targets: ["ScanOVH"])
    ],
    targets: [
        .executableTarget(name: "ScanOVH", path: "Sources/ScanOVH")
    ]
)
