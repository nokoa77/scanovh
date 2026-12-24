import SwiftUI
import ScanOVHCore

struct ContentView: View {
    @StateObject private var viewModel = ScanViewModel()

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            header
            controls

            if let errorMessage = viewModel.errorMessage {
                Label(errorMessage, systemImage: "exclamationmark.triangle")
                    .foregroundStyle(.red)
            }

            content
            Spacer(minLength: 0)

            Text("Disponibilité et quantité vérifiées sur les pages de configuration OVHcloud.")
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .padding()
        .frame(minWidth: 960, minHeight: 640)
    }

    private var header: some View {
        HStack(spacing: 12) {
            Image(systemName: "cpu")
                .font(.largeTitle)
            VStack(alignment: .leading, spacing: 4) {
                Text("Scan OVH")
                    .font(.title2)
                    .bold()
                Text("Serveurs 8 cœurs / 16 threads en France")
                    .foregroundStyle(.secondary)
            }
        }
    }

    private var controls: some View {
        HStack(spacing: 12) {
            Button(action: {
                Task {
                    await viewModel.scan()
                }
            }) {
                Label(
                    viewModel.isScanning ? "Scan en cours…" : "Lancer le scan",
                    systemImage: "arrow.clockwise"
                )
            }
            .buttonStyle(.borderedProminent)
            .disabled(viewModel.isScanning)

            if viewModel.isScanning {
                ProgressView()
            }

            Spacer()
            Text(viewModel.statusMessage)
                .foregroundStyle(.secondary)
                .lineLimit(2)
        }
    }

    @ViewBuilder
    private var content: some View {
        if let report = viewModel.report {
            if report.results.isEmpty {
                emptyState
            } else {
                resultsTable(results: report.results)
            }

            if !report.warnings.isEmpty {
                warningsView(warnings: report.warnings)
            }
        } else if !viewModel.isScanning {
            Text("Lancez un scan pour actualiser les disponibilités.")
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    private func resultsTable(results: [ServerResult]) -> some View {
        Table(results) {
            TableColumn("Serveur") {
                Text($0.serverName)
            }
            TableColumn("Processeur") {
                Text($0.cpuModel)
            }
            TableColumn("Ville") {
                Text($0.location.city)
            }
            TableColumn("Disponibilité") {
                Text($0.availabilityLabel)
            }
            TableColumn("Prix") {
                Text($0.price)
            }
            TableColumn("Lien") {
                Link("Ouvrir", destination: $0.pageURL)
            }
        }
    }

    private var emptyState: some View {
        VStack(spacing: 8) {
            Image(systemName: "checkmark.seal")
                .font(.largeTitle)
            Text("Aucun serveur commandable pour le moment")
                .font(.headline)
            Text("Les offres en rupture, précommandées ou avec rappel sont exclues.")
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .foregroundStyle(.secondary)
    }

    private func warningsView(warnings: [String]) -> some View {
        DisclosureGroup("Avertissements (\(warnings.count))") {
            ForEach(warnings, id: \.self) { warning in
                Text(warning)
                    .font(.caption)
            }
        }
        .foregroundStyle(.secondary)
    }
}
