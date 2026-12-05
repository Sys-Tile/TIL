import SwiftUI

struct SettingsView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var config: ReportConfig?
    @State private var configSHA = ""
    @State private var newKeyword = ""
    @State private var message: String?
    @State private var busy = false

    var body: some View {
        @Bindable var store = store
        NavigationStack {
            Form {
                Section {
                    TextField("オーナー", text: $store.owner).textInputAutocapitalization(.never)
                    TextField("リポジトリ", text: $store.repo).textInputAutocapitalization(.never)
                    TextField("ブランチ（空欄で既定ブランチ）", text: $store.branch).textInputAutocapitalization(.never)
                    SecureField("GitHub トークン（キーワード変更・手動実行に使用）", text: $store.token)
                } header: {
                    Text("リポジトリ")
                } footer: {
                    Text("トークンは Fine-grained token で、このリポジトリの Contents と Actions に Read and write 権限を付けたものを使ってください。端末のキーチェーンにだけ保存されます。")
                }

                if let config {
                    Section("テーマとキーワード") {
                        TextField("テーマ", text: Binding(get: { config.theme }, set: { self.config?.theme = $0 }))
                        ForEach(config.keywords, id: \.self) { Text($0) }
                            .onDelete { self.config?.keywords.remove(atOffsets: $0) }
                        HStack {
                            TextField("キーワードを追加（英語推奨）", text: $newKeyword)
                                .textInputAutocapitalization(.never)
                            Button("追加") {
                                let k = newKeyword.trimmingCharacters(in: .whitespaces)
                                if !k.isEmpty, !(self.config?.keywords.contains(k) ?? true) {
                                    self.config?.keywords.append(k)
                                }
                                newKeyword = ""
                            }
                        }
                        Stepper("要約する本数: \(config.topN)",
                                value: Binding(get: { config.topN }, set: { self.config?.topN = $0 }), in: 1...20)
                        Button("キーワードを保存") { Task { await saveConfig() } }
                            .disabled(busy)
                    }
                }

                Section {
                    Button("今すぐレポートを作成") { Task { await runNow() } }
                        .disabled(busy)
                } footer: {
                    Text("GitHub Actions で実行され、数分後に一覧に表示されます。")
                }

                if let message {
                    Section { Text(message).font(.footnote) }
                }
            }
            .navigationTitle("設定")
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("閉じる") {
                        store.saveSettings()
                        Task { await store.refreshIndex() }
                        dismiss()
                    }
                }
            }
            .task { await loadConfig() }
        }
    }

    private func loadConfig() async {
        do {
            let (loaded, sha) = try await store.client.fetchConfig()
            config = loaded
            configSHA = sha
        } catch {
            message = "設定を読み込めませんでした: \(error.localizedDescription)"
        }
    }

    private func saveConfig() async {
        guard let config else { return }
        busy = true
        defer { busy = false }
        store.saveSettings()
        do {
            try await store.client.saveConfig(config, sha: configSHA)
            message = "保存しました。次回のレポートから反映されます。"
            await loadConfig()
        } catch {
            message = error.localizedDescription
        }
    }

    private func runNow() async {
        busy = true
        defer { busy = false }
        store.saveSettings()
        do {
            try await store.client.runWorkflowNow()
            message = "レポート作成を開始しました。数分後に一覧を更新してください。"
        } catch {
            message = error.localizedDescription
        }
    }
}
