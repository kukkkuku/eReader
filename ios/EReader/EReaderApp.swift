import SwiftUI

@main
struct EReaderApp: App {
    var body: some Scene {
        WindowGroup {
            WebScreen()
                .ignoresSafeArea()
                .background(Color(red: 0.973, green: 0.965, blue: 0.945).ignoresSafeArea())
        }
    }
}
