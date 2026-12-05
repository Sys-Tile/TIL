import Foundation

struct ReportIndex: Codable {
    var reports: [ReportEntry]
}

struct ReportEntry: Codable, Identifiable, Hashable {
    let id: String
    let theme: String
    let generatedAt: String
    let paperCount: Int
    let analyzed: Int
    let headline: String
}

struct Report: Codable {
    struct Period: Codable { let from: String; let to: String }
    let id: String
    let theme: String
    let keywords: [String]
    let generatedAt: String
    let period: Period
    let model: String
    let stats: Stats
    let papers: [Paper]
    let trend: Trend?
}

/// JSON 上は ["term", 12] という配列なので、手書きでデコードします。
struct NameCount: Codable, Hashable, Identifiable {
    let name: String
    let count: Int
    var id: String { name }

    init(name: String, count: Int) { self.name = name; self.count = count }

    init(from decoder: Decoder) throws {
        var c = try decoder.unkeyedContainer()
        name = try c.decode(String.self)
        count = try c.decode(Int.self)
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.unkeyedContainer()
        try c.encode(name)
        try c.encode(count)
    }
}

/// ヒット全件についての集計（API の件数・集計機能から）
struct FullStats: Codable {
    let keywordCountsPubmed: [String: Int]?
    let keywordCountsOpenalex: [String: Int]?
    let topCountries: [NameCount]?
    let topJournals: [NameCount]?
    let topKeywords: [NameCount]?
}

struct Stats: Codable {
    let full: FullStats?
    let sourceHits: [String: Int]
    let analyzed: Int
    let keywordCounts: [String: Int]
    let topTerms: [NameCount]
    let topJournals: [NameCount]
    let topCountries: [NameCount]
}

struct ScoreDetail: Codable, Hashable {
    let recency: Double
    let keyword: Double
    let citations: Double
    let matchedKeywords: [String]
}

struct PaperSummary: Codable, Hashable {
    let titleJa: String
    let summaryJa: String
    let keyFindingsJa: [String]
    let methodJa: String
    let significanceJa: String
}

struct Paper: Codable, Identifiable, Hashable {
    let key: String
    let title: String
    let abstract: String
    let doi: String?
    let pmid: String?
    let journal: String
    let published: String?
    let citedBy: Int
    let authors: [String]
    let countries: [String]
    let sources: [String]
    let score: Double
    let scoreDetail: ScoreDetail
    let url: String
    let pubmedUrl: String?
    let summary: PaperSummary?

    var id: String { key }
    var displayTitle: String { summary?.titleJa ?? title }
}

struct Trend: Codable {
    struct Item: Codable, Hashable { let title: String; let description: String }
    let overviewJa: String
    let trends: [Item]
    let emergingTopics: [String]
    let changeFromLastMonthJa: String
    let caveatsJa: String
}

/// paper-report/config.json と同じ形
struct ReportConfig: Codable {
    struct Weights: Codable { var recency: Double; var keyword: Double; var citations: Double }
    var theme: String
    var keywords: [String]
    var lookbackDays: Int
    var maxCandidatesPerSource: Int
    var topN: Int
    var weights: Weights
    var model: String
}

enum JSON {
    static let decoder: JSONDecoder = {
        let d = JSONDecoder()
        d.keyDecodingStrategy = .convertFromSnakeCase
        return d
    }()
    static let encoder: JSONEncoder = {
        let e = JSONEncoder()
        e.keyEncodingStrategy = .convertToSnakeCase
        e.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        return e
    }()
}
