import SwiftUI
import Charts

struct ReportDetailView: View {
    @Environment(AppStore.self) private var store
    let entry: ReportEntry
    @State private var report: Report?
    @State private var tab = 0

    var body: some View {
        Group {
            if let report {
                VStack(spacing: 0) {
                    Picker("", selection: $tab) {
                        Text("論文").tag(0)
                        Text("トレンド").tag(1)
                        Text("集計").tag(2)
                    }
                    .pickerStyle(.segmented)
                    .padding()
                    switch tab {
                    case 0: PaperListView(report: report)
                    case 1: TrendView(report: report)
                    default: StatsView(report: report)
                    }
                }
            } else {
                ProgressView()
            }
        }
        .navigationTitle(entry.id)
        .navigationBarTitleDisplayMode(.inline)
        .task { report = await store.report(id: entry.id) }
    }
}

struct PaperListView: View {
    let report: Report

    var body: some View {
        List(Array(report.papers.enumerated()), id: \.element.id) { i, paper in
            NavigationLink {
                PaperDetailView(paper: paper)
            } label: {
                VStack(alignment: .leading, spacing: 4) {
                    Text("\(i + 1). \(paper.displayTitle)").font(.headline)
                    Text("\(paper.journal)・\(paper.published ?? "")・被引用 \(paper.citedBy)")
                        .font(.caption).foregroundStyle(.secondary)
                    if let s = paper.summary {
                        Text(s.summaryJa).font(.subheadline).lineLimit(3)
                    }
                }
                .padding(.vertical, 2)
            }
        }
        .listStyle(.plain)
    }
}

struct PaperDetailView: View {
    let paper: Paper

    var body: some View {
        List {
            Section {
                Text(paper.displayTitle).font(.title3.bold())
                Text(paper.title).font(.subheadline).italic().foregroundStyle(.secondary)
                LabeledContent("雑誌", value: paper.journal)
                LabeledContent("発行日", value: paper.published ?? "不明")
                LabeledContent("被引用数", value: "\(paper.citedBy)")
                if !paper.authors.isEmpty {
                    LabeledContent("著者", value: paper.authors.joined(separator: ", "))
                }
                if let url = URL(string: paper.url) {
                    Link("論文を開く", destination: url)
                }
                if let p = paper.pubmedUrl, let url = URL(string: p) {
                    Link("PubMed で開く", destination: url)
                }
            }
            if let s = paper.summary {
                Section("要約") { Text(s.summaryJa) }
                Section("主な知見") {
                    ForEach(s.keyFindingsJa, id: \.self) { Text("・\($0)") }
                }
                Section("方法") { Text(s.methodJa) }
                Section("意義") { Text(s.significanceJa) }
            } else {
                Section { Text("要約を作成できませんでした。原文をご確認ください。").foregroundStyle(.secondary) }
            }
            if !paper.abstract.isEmpty {
                Section {
                    DisclosureGroup("原文アブストラクト") {
                        Text(paper.abstract).font(.footnote).textSelection(.enabled)
                    }
                }
            }
            Section("選定スコア") {
                LabeledContent("新しさ", value: String(format: "%.2f", paper.scoreDetail.recency))
                LabeledContent("キーワード", value: String(format: "%.2f", paper.scoreDetail.keyword))
                LabeledContent("引用数", value: String(format: "%.2f", paper.scoreDetail.citations))
                Text("一致: " + paper.scoreDetail.matchedKeywords.joined(separator: ", "))
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let url = URL(string: paper.url) {
                ShareLink(item: url)
            }
        }
    }
}

struct TrendView: View {
    let report: Report

    var body: some View {
        List {
            if let t = report.trend {
                Section("概要") { Text(t.overviewJa) }
                Section("主なトレンド") {
                    ForEach(t.trends, id: \.self) { item in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(item.title).font(.headline)
                            Text(item.description)
                        }
                    }
                }
                if !t.emergingTopics.isEmpty {
                    Section("新しく目立ち始めたテーマ") {
                        ForEach(t.emergingTopics, id: \.self) { Text($0) }
                    }
                }
                Section("前月との比較") { Text(t.changeFromLastMonthJa) }
                Section("注意点") { Text(t.caveatsJa).font(.footnote) }
            } else {
                Text("トレンドレポートはありません").foregroundStyle(.secondary)
            }
        }
    }
}

struct StatsView: View {
    let report: Report

    private var keywordRows: [NameCount] {
        report.stats.keywordCounts.map { NameCount(name: $0.key, count: $0.value) }.sorted { $0.count > $1.count }
    }

    var body: some View {
        List {
            Section("対象") {
                LabeledContent("期間", value: "\(report.period.from) 〜 \(report.period.to)")
                LabeledContent("PubMed ヒット", value: "\(report.stats.sourceHits["pubmed"] ?? 0)")
                LabeledContent("OpenAlex ヒット", value: "\(report.stats.sourceHits["openalex"] ?? 0)")
                LabeledContent("分析対象（重複除去後）", value: "\(report.stats.analyzed)")
            }
            if let full = report.stats.full {
                Section("キーワード別の件数（ヒット全件）") {
                    ForEach(report.keywords, id: \.self) { k in
                        LabeledContent(k, value: "PubMed \(full.keywordCountsPubmed?[k] ?? 0) / OpenAlex \(full.keywordCountsOpenalex?[k] ?? 0)")
                    }
                }
                rows("著者の所属国（ヒット全件）", (full.topCountries ?? []).prefix(10))
                rows("掲載誌（ヒット全件）", (full.topJournals ?? []).prefix(10))
                rows("キーワード（ヒット全件）", (full.topKeywords ?? []).prefix(15))
            }
            Section("キーワード別の件数（関連度上位サンプル）") {
                Chart(keywordRows) {
                    BarMark(x: .value("件数", $0.count), y: .value("キーワード", $0.name))
                }
                .frame(height: CGFloat(max(keywordRows.count, 1)) * 32)
            }
            rows("よく出る用語（サンプル）", report.stats.topTerms.prefix(20))
            rows("掲載誌（サンプル）", report.stats.topJournals.prefix(10))
            rows("著者の所属国（サンプル）", report.stats.topCountries.prefix(10))
        }
    }

    private func rows(_ title: String, _ items: ArraySlice<NameCount>) -> some View {
        Section(title) {
            ForEach(Array(items)) { LabeledContent($0.name, value: "\($0.count)") }
        }
    }
}
