import Foundation
import Observation

@MainActor
@Observable
final class AppStore {
    var owner: String
    var repo: String
    var branch: String
    var token: String

    var index: ReportIndex?
    var reports: [String: Report] = [:]
    var isLoading = false
    var errorMessage: String?

    init() {
        let d = UserDefaults.standard
        owner = d.string(forKey: "owner") ?? "Sys-Tile"
        repo = d.string(forKey: "repo") ?? "TIL"
        branch = d.string(forKey: "branch") ?? ""  // 空 = リポジトリの既定ブランチ
        token = Keychain.load() ?? ""
        index = Self.loadCache("index.json").flatMap { try? JSON.decoder.decode(ReportIndex.self, from: $0) }
    }

    func saveSettings() {
        let d = UserDefaults.standard
        d.set(owner, forKey: "owner")
        d.set(repo, forKey: "repo")
        d.set(branch, forKey: "branch")
        Keychain.save(token)
        reports = [:]
    }

    var client: GitHubClient {
        GitHubClient(owner: owner, repo: repo, branch: branch, token: token.isEmpty ? nil : token)
    }

    func refreshIndex() async {
        isLoading = true
        defer { isLoading = false }
        do {
            let data = try await client.fetchRaw("reports/index.json")
            index = try JSON.decoder.decode(ReportIndex.self, from: data)
            Self.saveCache("index.json", data)
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func report(id: String) async -> Report? {
        if let r = reports[id] { return r }
        do {
            let (r, data) = try await client.fetchReport(id: id)
            reports[id] = r
            Self.saveCache("\(id).json", data)
            return r
        } catch {
            // オフライン時はキャッシュを使う
            if let data = Self.loadCache("\(id).json"), let r = try? JSON.decoder.decode(Report.self, from: data) {
                reports[id] = r
                return r
            }
            errorMessage = error.localizedDescription
            return nil
        }
    }

    // MARK: - キャッシュ

    private static var cacheDir: URL {
        let url = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("reports", isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    private static func saveCache(_ name: String, _ data: Data) {
        try? data.write(to: cacheDir.appendingPathComponent(name))
    }

    private static func loadCache(_ name: String) -> Data? {
        try? Data(contentsOf: cacheDir.appendingPathComponent(name))
    }
}
