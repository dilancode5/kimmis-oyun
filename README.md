# Kimmiş?

**A team-based "guess who" party game you play online with friends: on the web, iPhone and Android.**

[Play in the browser](https://kimmis.birileriuretiyor.com) · [App Store](https://apps.apple.com/app/id6839998316)

<p>
  <img src="docs/screen-1.jpg" width="170" alt="Lobby">
  <img src="docs/screen-2.jpg" width="170" alt="Card sets">
  <img src="docs/screen-3.jpg" width="170" alt="Game board">
  <img src="docs/screen-4.jpg" width="170" alt="Team chat">
  <img src="docs/screen-6.jpg" width="170" alt="Win screen">
</p>

Two teams, Pink and Blue, each pick a secret card. On your turn your team's narrator asks yes/no questions ("Glasses?", "Wearing a hat?"), everyone flips down the cards that no longer fit, and the first team to guess the other team's card wins the round.

## Features

- **Rooms with a 5-letter code**, up to 10 players, no accounts
- **Card sets:** Classic (24 original characters), TR Pop, K-pop, Istanbul Cats, Countries & Flags, or build your own set from photos or names
- **Team chat and voice chat** (WebRTC), with a host-chosen mode: everyone, team only, or off
- **Timers:** question time, answer time (30 s) and discussion time
- **Public rooms** and a one-tap "join a random game"
- **Streamer mode:** a Twitch or Kick chat joins the game, either helping the streamer or playing against them
- **English and Turkish:** each player picks their own language in the same room
- Light and dark theme, works on phones, tablets and desktops

## How it works

- **No game server.** The device that creates a room is the source of truth. Other players connect to it peer-to-peer with WebRTC (PeerJS) and send intents. The host validates every move and broadcasts a per-player view, so nobody receives the other team's secret card.
- **Player identity** uses a small HMAC challenge–response handshake, so a reconnecting player can prove who they are and cannot be impersonated.
- **A Cloudflare Worker** (`worker/`) does only the jobs that need a server:
  - a public room directory with rate limits (Durable Object)
  - short-lived TURN credentials for players behind strict NATs
  - a bridge that verifies signed Kick webhooks and forwards chat messages over WebSocket
- **Backward compatibility:** when a newer host uses a card set an older app version doesn't know, the host sends that set's cards, with images, as a custom set.
- **Native apps** are thin wrappers around the same `www/` files: SwiftUI + WKWebView on iOS, a WebView on Android.
- **Plain HTML, CSS and JavaScript**, with no framework and no build step. A strict Content-Security-Policy and security headers are in `www/index.html` and `www/_headers`.

## Project layout

```
www/        The game (HTML/CSS/JS), shared by the website and both apps
  app.js      Game logic, networking, UI
  style.css   All styles
  i18n.js     English translation layer
  sets.js     Built-in card sets
worker/     Cloudflare Worker: room list, TURN credentials, Kick bridge
ios/        Xcode project (SwiftUI + WKWebView)
android/    Android Studio project (Java + WebView)
```

## Run locally

```bash
cd www
python3 -m http.server 8765
```

Open `http://localhost:8765` in two browser tabs. Create a room in one and join with the code in the other.

---

## Türkçe

**Kimmiş?**, arkadaşlarınla online oynanan takımlı bir tahmin oyunu. Tarayıcıdan, iPhone'dan ve Android'den oynanır.

Pembe ve Mavi takım birer gizli kart seçer. Sırası gelen takımın anlatıcısı evet/hayır soruları sorar, takım cevaba göre kartları indirir. Rakibin gizli kartını ilk bulan takım turu kazanır.

- Ayrı bir oyun sunucusu yok: odayı kuran cihaz oyunu yönetir, oyuncular ona doğrudan (WebRTC) bağlanır.
- Cloudflare Worker sadece herkese açık oda listesini, TURN bağlantı anahtarlarını ve Kick sohbet köprüsünü yönetir.
- iOS ve Android uygulamaları aynı `www/` dosyalarını açan ince kabuklar.

---

© Birileri Üretiyor. All rights reserved. The code is published here as a portfolio piece; please don't redistribute or republish the game.
