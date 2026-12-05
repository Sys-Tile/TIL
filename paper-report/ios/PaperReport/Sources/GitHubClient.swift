import Foundation

/// GitHub の Contents API と Actions API だけを使う最小クライアント。
/// サーバーは持たず、レポートは GitHub リポジトリから直接読みます。
struct GitHubClient {
    var owner: String
    var repo: String
    var branch: String
    var token: String?

    static let basePath = "paper-report"
    static let workflowFile = "paper-report.yml"

    enum ClientError: LocalizedError {
        case http(Int, String)
        case missingToken
        var errorDescription: String? {
            switch self {
            case .http(let code, let body): return "GitHub API エラー (\(code)): \(body.prefix(200))"
            case .missingToken: return "この操作には GitHub のアクセストークンが必要です（設定画面で登録してください）"
            }
        }
    }

    private func request(_ path: String, method: String = "GET", accept: String = "application/vnd.github+json",
                         body: Data? = nil, query: [URLQueryItem] = []) throws -> URLRequest {
        var comps = URLComponents(string: "https://api.github.com\(path)")!
        if !query.isEmpty { comps.queryItems = query }
        var req = URLRequest(url: comps.url!)
        req.httpMethod = method
        req.setValue(accept, forHTTPHeaderField: "Accept")
        req.setValue("2022-11-28", forHTTPHeaderField: "X-GitHub-Api-Version")
        req.cachePolicy = .reloadIgnoringLocalCacheData
        if let token, !token.isEmpty {
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        if let body {
            req.httpBody = body
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        return req
    }

    private func send(_ req: URLRequest) async throws -> Data {
        let (data, resp) = try await URLSession.shared.data(for: req)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code) else {
            throw ClientError.http(code, String(data: data, encoding: .utf8) ?? "")
        }
        return data
    }

    /// branch が空ならリポジトリの既定ブランチを使います
    private var refQuery: [URLQueryItem] {
        branch.isEmpty ? [] : [URLQueryItem(name: "ref", value: branch)]
    }

    private func resolvedBranch() async throws -> String {
        if !branch.isEmpty { return branch }
        struct Repo: Decodable { let defaultBranch: String }
        let data = try await send(try request("/repos/\(owner)/\(repo)"))
        return try JSON.decoder.decode(Repo.self, from: data).defaultBranch
    }

    private func contentsPath(_ file: String) -> String {
        "/repos/\(owner)/\(repo)/contents/\(Self.basePath)/\(file)"
    }

    /// ファイルの中身をそのまま取得
    func fetchRaw(_ file: String) async throws -> Data {
        let req = try request(contentsPath(file), accept: "application/vnd.github.raw+json",
                              query: refQuery)
        return try await send(req)
    }

    func fetchIndex() async throws -> ReportIndex {
        try JSON.decoder.decode(ReportIndex.self, from: try await fetchRaw("reports/index.json"))
    }

    func fetchReport(id: String) async throws -> (Report, Data) {
        let data = try await fetchRaw("reports/\(id).json")
        return (try JSON.decoder.decode(Report.self, from: data), data)
    }

    func fetchConfig() async throws -> (ReportConfig, String) {
        struct Meta: Decodable { let sha: String; let content: String }
        let req = try request(contentsPath("config.json"), query: refQuery)
        let meta = try JSON.decoder.decode(Meta.self, from: try await send(req))
        let raw = Data(base64Encoded: meta.content.replacingOccurrences(of: "\n", with: "")) ?? Data()
        return (try JSON.decoder.decode(ReportConfig.self, from: raw), meta.sha)
    }

    func saveConfig(_ config: ReportConfig, sha: String) async throws {
        guard token?.isEmpty == false else { throw ClientError.missingToken }
        let targetBranch = try await resolvedBranch()
        var data = try JSON.encoder.encode(config)
        data.append(0x0A)
        let body = try JSONSerialization.data(withJSONObject: [
            "message": "Update paper report keywords",
            "content": data.base64EncodedString(),
            "sha": sha,
            "branch": targetBranch,
        ])
        _ = try await send(try request(contentsPath("config.json"), method: "PUT", body: body))
    }

    /// 月1回を待たずにレポート作成を走らせる
    func runWorkflowNow() async throws {
        guard token?.isEmpty == false else { throw ClientError.missingToken }
        let targetBranch = try await resolvedBranch()
        let body = try JSONSerialization.data(withJSONObject: ["ref": targetBranch])
        _ = try await send(try request("/repos/\(owner)/\(repo)/actions/workflows/\(Self.workflowFile)/dispatches",
                                       method: "POST", body: body))
    }
}
