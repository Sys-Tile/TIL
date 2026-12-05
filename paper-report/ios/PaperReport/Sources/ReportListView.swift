import SwiftUI

struct ReportListView: View {
    @Environment(AppStore.self) private var store
    @State private var showSettings = false

    var body: some View {
        NavigationStack {
            List {
                if let error = store.errorMessage {
                    Text(error).font(.footnote).foregroundStyle(.red)
                }
                ForEach(store.index?.reports ?? []) { entry in
                    NavigationLink(value: entry) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(entry.id) \(entry.theme)").font(.headline)
                            Text("注目論文 \(entry.paperCount) 本 / 分析 \(entry.analyzed) 件")
                                .font(.caption).foregroundStyle(.secondary)
                            if !entry.headline.isEmpty {
                                Text(entry.headline).font(.subheadline).lineLimit(2)
                            }
                        }
                        .padding(.vertical, 2)
                    }
                }
            }
            .overlay {
                if store.index == nil && store.isLoading {
                    ProgressView()
                } else if store.index?.reports.isEmpty ?? true, !store.isLoading {
                    ContentUnavailableView("レポートはまだありません", systemImage: "doc.text.magnifyingglass",
                                           description: Text("毎月1日に自動で作成されます。設定画面から今すぐ作成することもできます。"))
                }
            }
            .navigationTitle("論文レポート")
            .navigationDestination(for: ReportEntry.self) { ReportDetailView(entry: $0) }
            .toolbar {
                Button { showSettings = true } label: { Image(systemName: "gearshape") }
            }
            .sheet(isPresented: $showSettings) { SettingsView() }
            .refreshable { await store.refreshIndex() }
            .task { await store.refreshIndex() }
        }
    }
}
