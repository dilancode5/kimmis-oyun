import SwiftUI

@main
struct KimmisApp: App {
    // Oyunun kendi açık/karanlık teması; durum çubuğu ve arka plan buna uyar
    @State private var dark = UserDefaults.standard.object(forKey: "kimmisDark") as? Bool ?? false

    var body: some Scene {
        WindowGroup {
            GameWebView()
                .ignoresSafeArea()
                .background(dark ? Color(red: 0x0F / 255, green: 0x09 / 255, blue: 0x20 / 255)
                                 : Color(red: 0xF5 / 255, green: 0xF0 / 255, blue: 0xFF / 255))
                .preferredColorScheme(dark ? .dark : .light)
                .onReceive(NotificationCenter.default.publisher(for: .kimmisTheme)) { note in
                    if let d = note.object as? Bool { dark = d; UserDefaults.standard.set(d, forKey: "kimmisDark") }
                }
        }
    }
}
