// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "ScanOVH",
    platforms: [.macOS(.v13)],
    products: [
        .library(name: "ScanOVHCore", targets: ["ScanOVHCore"]),
        .executable(name: "ScanOVH", targets: ["ScanOVH"])
    ],
    targets: [
        .target(name: "ScanOVHCore", path: "Sources/ScanOVHCore"),
        .executableTarget(
            name: "ScanOVH",
            dependencies: ["ScanOVHCore"],
            path: "Sources/ScanOVH"
        ),
        .testTarget(
            name: "ScanOVHTests",
            dependencies: ["ScanOVHCore"],
            path: "Tests/ScanOVHTests"
        )
    ]
)
