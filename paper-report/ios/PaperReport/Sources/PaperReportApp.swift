import SwiftUI

@main
struct PaperReportApp: App {
    @State private var store = AppStore()

    var body: some Scene {
        WindowGroup {
            ReportListView()
                .environment(store)
        }
    }
}
