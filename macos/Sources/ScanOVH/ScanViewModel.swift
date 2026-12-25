import SwiftUI
import ScanOVHCore

@MainActor
final class ScanViewModel: ObservableObject {
    @Published var report: ScanReport?
    @Published var isScanning = false
    @Published var statusMessage = "Prêt à scanner eco.ovhcloud.com"
    @Published var errorMessage: String?

    private let client: OVHClient

    init(client: OVHClient = OVHClient()) {
        self.client = client
    }

    func scan() async {
        guard !isScanning else {
            return
        }

        isScanning = true
        errorMessage = nil
        report = nil
        statusMessage = "Analyse des offres et des disponibilités…"
        defer {
            isScanning = false
        }

        do {
            let result = try await client.scan()
            report = result
            statusMessage = "\(result.results.count) serveur(s) commandable(s) en France"
        } catch {
            errorMessage = error.localizedDescription
            statusMessage = "Échec du scan"
        }
    }
}
