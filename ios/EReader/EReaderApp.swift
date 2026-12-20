import SwiftUI

@main
struct EReaderApp: App {
    var body: some Scene {
        WindowGroup {
            WebScreen()
                .ignoresSafeArea()
                .background(Color(uiColor: Scheme.paper).ignoresSafeArea())
                .onAppear { Scheme.apply(); DispatchQueue.main.async { Scheme.apply() } } // 화면 색 설정(기기 따라가기 · 밝게 · 어둡게)
        }
    }
}
