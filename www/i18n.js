// Kimmiş? · dil desteği (Türkçe / English)
// Oyunun kaynak metinleri Türkçedir. İngilizce seçiliyse ekrana gelen her metin (sohbetteki
// sistem mesajları dahil) burada çevrilir. Böylece oda sahibi Türkçe, oyuncu İngilizce oynayabilir.
// Oyuncuların yazdığı sohbet mesajları ve isimler çevrilmez ([data-no-i18n]).
(function () {
  "use strict";
  let lang = "tr";
  try {
    const q = new URLSearchParams(location.search).get("lang");
    const saved = localStorage.getItem("kimmis-lang");
    const nav = (navigator.languages && navigator.languages[0]) || navigator.language || "tr";
    lang = q === "en" || q === "tr" ? q : saved === "en" || saved === "tr" ? saved : /^tr\b/i.test(nav) ? "tr" : "en";
  } catch {}
  window.KIMMIS_LANG = lang;
  document.documentElement.lang = lang; // büyük harf dönüşümünde i/İ doğru olsun

  window.kimmisSetLang = function (l) {
    try { localStorage.setItem("kimmis-lang", l); } catch {}
    const u = new URL(location.href); u.searchParams.delete("lang");
    location.replace(u.toString());
  };
  document.addEventListener("DOMContentLoaded", () => {
    const b = document.getElementById("langToggle");
    if (!b) return;
    b.textContent = lang === "tr" ? "EN" : "TR";
    b.title = lang === "tr" ? "Switch to English" : "Türkçeye geç";
    b.addEventListener("click", () => window.kimmisSetLang(lang === "tr" ? "en" : "tr"));
  });
  if (lang === "tr") { window.kimmisT = (x) => x; return; }

  // ---------------------------------------------------------------
  // Takım adları (ekli hâlleriyle)
  // ---------------------------------------------------------------
  const TEAM = "(Pembe Takım|Mavi Takım|Pembe|Mavi)(?:['’](?:ın|nın|ın|da|ta|a|ya|dan|tan|e))?";
  const team = (s) => ({ "Pembe Takım": "Pink Team", "Mavi Takım": "Blue Team", Pembe: "Pink", Mavi: "Blue" }[s] || s);
  const dur = (s) => s.replace(/(\d+),5 dk/g, "$1.5 min").replace(/(\d+) dk/g, "$1 min").replace("Süresiz", "No limit");

  // ---------------------------------------------------------------
  // Birebir çeviriler
  // ---------------------------------------------------------------
  const D = {
    // Genel
    "Kimmiş? – Arkadaşlarınla ücretsiz online tahmin oyunu": "Kimmiş? – Free online guessing game with friends",
    "Tamam": "OK", "Vazgeç": "Cancel", "Kapat": "Close", "Çık": "Leave", "Sen": "You", "Evet": "Yes", "Hayır": "No",
    "Evet ✅": "Yes ✅", "Hayır ❌": "No ❌", "Sor": "Ask", "Gönder": "Send", "Katıl": "Join", "Mikrofon": "Microphone",
    "Destek": "Support", "Gizlilik": "Privacy", "İletişim": "Contact", "Oyuncu": "Player", "vs": "vs",
    "Pembe Takım": "Pink Team", "Mavi Takım": "Blue Team", "Pembe": "Pink", "Mavi": "Blue", "🩷 Pembe Takım": "🩷 Pink Team", "💙 Mavi Takım": "💙 Blue Team",
    "Müziği kapat": "Turn music off", "Müziği aç": "Turn music on", "Arka plan müziği": "Background music",
    "Ses efektlerini aç/kapat": "Sound effects on/off", "Ses efektleri": "Sound effects",
    "Karanlık/aydınlık mod": "Dark/light mode", "Karanlık mod": "Dark mode", "Ayarlar": "Settings", "Müzik": "Music",
    // Giriş
    "Gizli karakteri soru sorarak ilk sen tahmin et!": "Ask questions and be the first to guess the secret character!",
    "KMS-001 · TAKIMLI TAHMİN": "KMS-001 · TEAM GUESSING",
    "1. Profilini Oluştur": "1. Create your profile", "Önceki avatar": "Previous avatar", "Sonraki avatar": "Next avatar",
    "Oyuncu adın...": "Your name...", "KİMMİŞ? · VOL. 1 · KMS-001": "KİMMİŞ? · VOL. 1 · KMS-001", "Rastgele isim üret": "Random name", "Oda Kur": "Create Room", "Odaya Katıl": "Join Room",
    "Tur Sayısı": "Rounds", "Tur sayısını azalt": "Fewer rounds", "Tur sayısını artır": "More rounds",
    "Oyuncu Limiti": "Player limit", "Oyuncu limitini azalt": "Lower player limit", "Oyuncu limitini artır": "Raise player limit",
    "Odayı Oluştur": "Create Room", "5 Haneli Oda Kodunu Gir": "Enter the 5-letter room code",
    "Nasıl Oynanır?": "How to Play?", "Anladım, Oyuna Başla!": "Got it, let's play!",
    "İçerik kaldırma talepleri, hata bildirimi ve öneriler için:": "For content removal requests, bug reports and suggestions:",
    "Oda kur, takımını seç": "Create a room, pick your team",
    "Biri oda kurar, diğerleri kodla katılır. Oda sahibi başlatınca herkes solda Pembe ya da sağda Mavi takıma geçer (1'e 1 de olur).":
      "One player creates a room and the others join with the code. When the host starts, everyone joins Pink on the left or Blue on the right (1-on-1 works too).",
    "Anlatıcını seç": "Choose your narrator",
    "Her turun başında takımdan gönüllü olan ilk kişi 🎙 anlatıcı olur ve tur boyunca soruları o sorar. 15 sn'de kimse çıkmazsa rastgele seçilir.":
      "At the start of each round, the first volunteer becomes the 🎙 narrator and asks the questions for that round. If nobody volunteers in 15 s, one is picked at random.",
    "Kartlar gelir, gizli kartı oylayın": "Cards are dealt, vote for your secret card",
    "Kartlar dağıtılınca her takım 30 saniyede gizli kartını oylar; en çok oy alan kart seçilir.":
      "Each team has 30 seconds to vote for its secret card; the card with the most votes wins.",
    "Evet / Hayır soruları sor": "Ask yes / no questions",
    "Sıra takımına gelince anlatıcı soru sorar (ör. “Kız mı?”, “CRUSH üyesi mi?”): yazarak, 🎤 söyleyerek ya da sesli sohbette sorup 🎙 Sesli sordum’a basarak. Rakip takım cevaplar.":
      "On your team's turn the narrator asks a question (e.g. “Is it a girl?”, “Is it a CRUSH member?”): by typing, by 🎤 speaking, or by asking in voice chat and tapping 🎙 I asked out loud. The other team answers.",
    "Konuşun, kartları indirin": "Talk it over, flip cards down",
    "Cevaptan sonra takımınla 🔒 sohbette konuşup elenen kartları indirin. Tahta takımda ortaktır.":
      "After the answer, talk with your team in 🔒 chat and flip down the eliminated cards. The board is shared by the team.",
    "Tahmin et, turu kazan!": "Guess and win the round!",
    "Emin olunca 🎯 Tahmin Et. Doğruysa tur sizin, yanlışsa rakibin. Turların çoğunu alan takım maçı kazanır!":
      "When you're sure, tap 🎯 Guess. Right: the round is yours. Wrong: it goes to the other team. The team that wins most rounds wins the match!",
    // Oda
    "Oda kodu:": "Room code:", "Bu kodu ya da bağlantıyı arkadaşlarına gönder.": "Send this code or link to your friends.",
    "Daveti Paylaş": "Share Invite", "Kodu Kopyala": "Copy Code", "Odadakiler": "In the room",
    "Takımlar, oda sahibi oyunu başlatınca seçilir.": "Teams are picked when the host starts the game.",
    "Kart seti": "Card set", "TR Pop": "TR Pop", "Ünlü kartlar": "Celebrity cards", "Türk pop grupları": "Turkish pop groups", "＋ Yeni set oluştur": "＋ Create new set", "Şimdilik 1 kendi set oluşturabilirsin": "For now you can create 1 set of your own", "Şimdilik 1 kendi set oluşturabilirsin. Mevcut setini düzenleyebilirsin.": "For now you can create 1 set of your own. You can edit your existing set.",
    "Hazır setler": "Ready-made sets", "Kendi setlerim": "My sets", "Henüz kendi setin yok.": "You don't have your own set yet.",
    "Düzenle": "Edit", "Sesli sohbet": "Voice chat", "Kim kimi duysun": "Who hears whom", "Herkes": "Everyone",
    "Sadece takım": "Team only", "Kapalı": "Off", "Soru süresi": "Question time", "Cevap sonrası süre": "Time after answer",
    "Süresiz": "No limit", "▶ Oyunu Başlat": "▶ Start Game", "Oyunu Başlat": "Start Game", "Odadan çık": "Leave room", "Odayı kapat": "Close room",
    "Herkes geldiyse başlat; takımlar bir sonraki adımda seçilecek.": "Start when everyone's here; teams are picked in the next step.",
    // Takım seçimi
    "1. ADIM · TAKIM SEÇİMİ": "STEP 1 · TEAM SELECTION", "Takımını seç!": "Pick your team!", "Anlatıcılar seçiliyor": "Choosing narrators",
    "Sola ya da sağa dokunarak takımına geç. İsmin o takımın altında görünecek.": "Tap left or right to join a team. Your name will appear under that team.",
    "Soruları tur boyunca anlatıcı soracak. Gönüllü olan ilk kişi anlatıcı olur.": "The narrator asks the questions for the whole round. The first volunteer becomes the narrator.",
    "Takımlar anlatıcısını seçiyor; kartlar birazdan gelecek.": "Teams are choosing narrators; cards are coming soon.",
    "Pembe'ye geç": "Join Pink", "Mavi'ye geç": "Join Blue", "🎙 Anlatıcı ben olayım": "🎙 I'll be narrator",
    "Takım seçmeyenler": "No team yet", "İzleyiciler": "Spectators", "↺ Ortaya dön": "↺ Back to middle", "Ortaya dön": "Back to middle",
    "Takımlar hazır ▶": "Teams ready ▶", "Henüz kimse yok": "Nobody yet", "Herkes takımını seçti 🎉": "Everyone picked a team 🎉",
    "Herkes hazır!": "Everyone's ready!", "İki takımda da en az 1 kişi olmalı.": "Both teams need at least 1 player.",
    "İki takımda da en az bir oyuncu olmalı.": "Both teams need at least one player.",
    "Oda sahibi takımlar hazır olunca devam edecek.": "The host will continue when the teams are ready.",
    "Kartlar, iki takım da anlatıcısını seçince gelecek.": "Cards will come once both teams pick a narrator.",
    "🎙 Anlatıcı bekleniyor…": "🎙 Waiting for a narrator…", "🎙 Yeni anlatıcı bekleniyor…": "🎙 Waiting for a new narrator…", "🎙 Anlatıcı: —": "🎙 Narrator: —",
    "🎙 Anlatıcı:": "🎙 Narrator:", "Anlatıcı:": "Narrator:",
    // Oyun
    "Bağlantı": "Connection", "Takımınızın gizli kartı": "Your team's secret card", "Takım": "Team", "kartı": "card", "Takım kartı": "Team card",
    "Oyuncuları göster": "Show players", "Oyuncuları gizle": "Hide players", "Tahmin Et": "Guess", "Tahmin et": "Guess", "Vazgeç ": "Cancel",
    "Tahta": "Board", "Sohbet": "Chat", "Rakip": "Opponent", "'ın tahtası": "'s board", "Senin tahtan": "Your board",
    "Kapattığın kartları geri aç": "Flip your cards back up", "↺ Hepsini aç": "↺ Flip all up", "Hepsini aç": "Flip all up",
    "🎙 Sıradaki anlatıcı ben": "🎙 I'll narrate next", "Tur devam ediyor": "Round in progress",
    "Bu tur bitince oyuna katılacaksın. O zamana kadar sohbetten ve sesli sohbetten takılabilirsin.": "You'll join the game when this round ends. Until then you can hang out in chat and voice chat.",
    "Oyun Sohbeti": "Game Chat", "Mesaj kimlere gitsin?": "Who should get the message?", "Mesaj kimlere gitsin": "Who should get the message",
    "Sohbet mesajı": "Chat message", "Herkese mesaj…": "Message everyone…", "Sadece takımına mesaj…": "Message your team only…",
    "Evet/hayır sorusu olarak sor": "Ask as a yes/no question", "Sohbet mesajı gönder": "Send chat message",
    "Takımınızın kartı": "Your team's card", "Rakip takımın kartı": "Other team's card", "❌ Tahmin edilen": "❌ Guessed",
    "🔁 Yeni tur": "🔁 New round", "🔁 Yeni maç": "🔁 New match", "🔁 Sonraki tur": "🔁 Next round", "👥 Takımlar": "👥 Teams", "Takımlar": "Teams",
    "Sonuç": "Result", "Takımınızın gizli kartı — rakip takım bunu bulmaya çalışıyor 🤫": "Your team's secret card — the other team is trying to find it 🤫",
    "⏳ Bağlantı kuruluyor…": "⏳ Connecting…", "🃏 Gizli kartını seç: tahtadan bir kişiye dokun": "🃏 Pick your secret card: tap someone on the board",
    "🗳 Takımınızın gizli kartını oylayın: bir karta dokunun": "🗳 Vote for your team's secret card: tap a card",
    "🎲 Rastgele oy": "🎲 Random vote", "🎲 Rastgele": "🎲 Random", "Rastgele": "Random",
    "🏆 Turu kazandınız!": "🏆 You won the round!", "😢 Turu kaybettiniz.": "😢 You lost the round.", "Tur bitti.": "Round over.",
    "Rakibin kartı:": "Their card:", "❌ Tahmin:": "❌ Guess:", "Skor": "Score", "Maç berabere!": "Match drawn!",
    "🏆 Maçı kazandınız!": "🏆 You won the match!", "😢 Maçı kaybettiniz": "😢 You lost the match", "🤝 Maç berabere!": "🤝 Match drawn!",
    "🏆 Takımınız kazandı!": "🏆 Your team won!", "😢 Takımınız kaybetti": "😢 Your team lost",
    "Oda sahibi yeni turu başlatacak.": "The host will start the next round.",
    "🎯 Tahmin modundasın — bir karta dokun": "🎯 Guess mode — tap a card", "✅ Sırayı geçir": "✅ Pass the turn",
    "✨ Sıra sende! Soru sor ya da 🎯 tahmin et.": "✨ Your turn! Ask a question or 🎯 guess.",
    "🎙 Anlatıcı sensin! Soru sor ya da 🎯 tahmin et.": "🎙 You're the narrator! Ask a question or 🎯 guess.",
    "Evet/hayır sorusu yaz… (ör. Kız mı?)": "Type a yes/no question… (e.g. Is it a girl?)",
    "Söyle, yazsın": "Speak to type", "Rastgele soru öner": "Suggest a random question", "Soruyu sesle yaz": "Type the question by voice", "❓ Sor": "❓ Ask",
    "Soruyu sesli sohbette söyledikten sonra bas": "Tap after asking the question in voice chat", "🎙 Sesli sordum": "🎙 I asked out loud",
    "Sesli sordum": "I asked out loud", "🎙 Sesli soru": "🎙 Voice question", "🎙 Sorusunu sesli sordu": "🎙 Asked the question out loud",
    "Rakip takım bağlı": "Other team connected", "Rakip takımdan bağlı kimse yok": "Nobody from the other team is connected",
    "Gizli kart oylaması": "Secret card vote", "Değerlendirme süreniz": "Your discussion time", "Soru süreniz": "Your question time", "🏁 Yeni maç!": "🏁 New match!", "Cevap süreniz": "Your time to answer",
    "Gizli kartın bu olsun mu?": "Make this your secret card?", "✅ Evet, seç": "✅ Yes, pick it", "Tahmin gönderildi…": "Guess sent…",
    "Tahmin ettiğin kişinin kartına dokun.": "Tap the card of the person you're guessing.",
    "Takımınızın kartı seçildi, rakip takım bekleniyor.": "Your team's card is picked, waiting for the other team.",
    "Şikâyet et / engelle": "Report / block",
    // Oyuncu menüsü
    "Bu oyuncuyla ilgili ne yapmak istersin?": "What would you like to do about this player?",
    "🚩 Şikâyet et": "🚩 Report", "🔇 Engelle": "🔇 Block", "🔊 Engeli kaldır": "🔊 Unblock", "🚫 Odadan çıkar": "🚫 Remove from room",
    "Bu kişi odadan atılır ve aynı cihazdan bu odaya geri giremez.": "This person will be removed and can't rejoin this room from the same device.",
    // Kendi set
    "Kendi setin": "Your set", "Yeni set": "New set", "Seti düzenle": "Edit set", "Set adı (ör. Sınıfımız)": "Set name (e.g. Our Class)", "Set adı": "Set name",
    "En az 12, en fazla 40 kart. Fotoğraf yükleyebilir ya da isim ve emoji yazarak kart ekleyebilirsin. Set yalnızca bu cihazda saklanır ve sadece odandaki oyunculara gönderilir.":
      "12 to 40 cards. Upload photos or add cards with a name and an emoji. The set is stored only on this device and only sent to players in your room.",
    "Fotoğraf ekle": "Add photos", "✍️ İsimle ekle": "✍️ Add by name", "Kartlar": "Cards", "Dosyaya kaydet": "Save to file",
    "Dosyadan yükle": "Load from file", "Seti sil": "Delete set", "Kaydet ve kullan": "Save and use",
    "İsim": "Name", "İpucu (isteğe bağlı)": "Hint (optional)", "Kartı sil": "Delete card",
    "Henüz kart yok. Fotoğraf ekleyerek ya da isimle başla.": "No cards yet. Start by adding photos or names.",
    "Her kartın bir ismi olmalı.": "Every card needs a name.", "Kaydedilecek kart yok.": "No cards to save.",
    "Bu dosya bir Kimmiş? kart seti değil.": "This file is not a Kimmiş? card set.",
    "Set bu cihaza kaydedilemedi, ama bu odada kullanılacak.": "The set couldn't be saved on this device, but it will be used in this room.",
    "Bu set bu cihazdan kalıcı olarak silinir. İstersen önce “Dosyaya kaydet” ile yedek alabilirsin.": "This set will be permanently deleted from this device. You can back it up first with “Save to file”.",
    "Bu cihazda yer kalmadı; set kaydedilemedi. Eski bir seti silip tekrar dene.": "No space left on this device; the set couldn't be saved. Delete an old set and try again.",
    "Sil": "Delete",
    // Hazır setler
    "İstanbul Kedileri": "Istanbul Cats", "Tekir mi, sarman mı, tasması var mı?": "Tabby? Ginger? Wearing a collar?",
    "Ülkeler ve Bayraklar": "Countries & Flags", "Bayrağında kırmızı var mı? Avrupa'da mı?": "Is there red on the flag? Is it in Europe?",
    "K-pop": "K-pop", "Klasik": "Classic", "Gözlüklü mü, şapkalı mı, sakalı var mı?": "Glasses? A hat? A beard?",
    "Türkiye": "Türkiye", "Azerbaycan": "Azerbaijan", "Japonya": "Japan", "Fransa": "France", "İtalya": "Italy", "İrlanda": "Ireland",
    "Almanya": "Germany", "Rusya": "Russia", "Hollanda": "Netherlands", "Ukrayna": "Ukraine", "Polonya": "Poland", "Yunanistan": "Greece",
    "İsveç": "Sweden", "Finlandiya": "Finland", "Norveç": "Norway", "İsviçre": "Switzerland", "Kanada": "Canada", "Brezilya": "Brazil",
    "Hindistan": "India", "Çin": "China", "Amerika Birleşik Devletleri": "United States", "Birleşik Krallık": "United Kingdom",
    "Pakistan": "Pakistan", "Bangladeş": "Bangladesh",
    "Avrupa": "Europe", "Asya": "Asia", "Avrupa ve Asya": "Europe & Asia", "Kuzey Amerika": "North America", "Güney Amerika": "South America",
    // Yayıncı modu
    "🎥 Yayıncı modu": "🎥 Streamer mode", "Yayıncı modu": "Streamer mode", "Kur": "Set up",
    "Twitch ya da Kick sohbetin oyuna katılır. Oda kodu ekranda gizlenir, izleyiciler odaya dalamaz.": "Your Twitch or Kick chat joins the game. The room code is hidden on screen so viewers can't jump into the room.",
    "Kanal adın (ör. kanaladi)": "Your channel name (e.g. mychannel)", "Kanal adı": "Channel name", "Sohbet ne yapsın?": "What should chat do?",
    "Takımıma yardım etsin": "Help my team", "Kartımı bulsun": "Find my card",
    "Bağlan": "Connect", "Yeniden bağlan": "Reconnect", "Yayıncı modunu kapat": "Turn off streamer mode",
    "🔴 Bağlı: sohbet okunuyor": "🔴 Connected: reading chat", "⏳ Bağlanıyor…": "⏳ Connecting…",
    "Kanal adı geçersiz.": "Invalid channel name.", "Bağlanılamadı.": "Couldn't connect.", "Kick bağlantısı kurulamadı.": "Couldn't connect to Kick.",
    "Sen bir kart seçersin, sohbet bulmaya çalışır: her sırada 3 soru çıkar, izleyiciler 1-2-3 yazar, sen cevaplarsın. İzleyiciler !tahmin isim yazarak tahmin eder. (Sadece oda sahibi, oyun başlamadan seçer.)":
      "You pick a card and chat tries to find it: each turn shows 3 questions, viewers type 1-2-3 and you answer. Viewers guess with !guess name. (Host only, chosen before the game starts.)",
    "Arkadaşlarınla oynarken: rakip soru sorunca sohbet evet / hayır önerir, gizli kart (!kart isim) ve tahmin (!tahmin isim) önerir. Son kararı her zaman sen verirsin.":
      "For playing with friends: when the other team asks, chat suggests yes / no, a secret card (!card name) and guesses (!guess name). You always make the final call.",
    "Sohbete yaz: evet / hayır": "Type in chat: yes / no", "Sohbete yaz: !kart isim": "Type in chat: !card name",
    "Sohbete yaz: 1 / 2 / 3 · tahmin için !tahmin isim": "Type in chat: 1 / 2 / 3 · to guess: !guess name",
    "Sohbete yaz: !tahmin isim": "Type in chat: !guess name", "Sohbetin tahmini": "Chat's guess", "Sohbetin kart önerisi": "Chat's card pick", "öneri": "suggestion", "Sohbetin sorusu": "Chat's question",
    "Takımımızın gizli kartı": "Our team's secret card", "Henüz oy yok": "No votes yet", "Tahmin": "Guess", "oy": "votes",
    "Sohbet oy vermedi; cevabı sen ver.": "Chat didn't vote; answer it yourself.", "Bu mod oyun başlamadan seçilmeli.": "This mode must be chosen before the game starts.",
    "💬 Yayıncı modu: sohbet, yayıncının kartını bulmaya çalışacak!": "💬 Streamer mode: chat will try to find the streamer's card!",
    "Sohbet 💬": "Chat 💬",
    "⚙️ Oyun ayarları": "⚙️ Game settings", "Ses kapalı": "Voice off",
    "🔔 Biri gelince haber ver": "🔔 Notify me when someone joins", "Başka sekmedeyken de ses ve bildirim gelir": "Sound and notification even in another tab",
    "🔔 Tamam! Biri gelince haber vereceğiz.": "🔔 Got it! We'll let you know when someone joins.", "🔔 Rakip geldi!": "🔔 Someone joined!", "Davet": "Invite",
    // Herkese açık odalar
    "🌍 Herkese açık oda": "🌍 Public room", "Rastgele oyuncular da katılabilir": "Random players can join too",
    "⚡ Rastgele oyuna katıl": "⚡ Join a random game", "🌍 Herkese açık": "🌍 Public", "Açık": "On",
    "Açık odada sesli sohbet kapalı, sadece hazır setler oynanır ve küfürler gizlenir.": "In public rooms voice chat is off, only ready-made sets are used and swear words are hidden.",
    "Açık odalar": "Public rooms", "Bekliyor": "Waiting", "Takım seçiyor": "Picking teams", "Oyunda": "In game", "Tur arası": "Between rounds",
    "🌍 Şu an açık oda yok, ilk sen kur!": "🌍 No public rooms right now, be the first!", "⚡ Açık oda aranıyor…": "⚡ Looking for a public room…",
    "Açık oda bulunamadı; senin için herkese açık bir oda kuruldu. Oyuncular gelince başlat!": "No public room found, so we made one for you. Start when players arrive!",
    "Herkese açık odalarda sadece hazır setler oynanır.": "Public rooms only use ready-made sets.",
    "🌍 Oda herkese açıldı: sesli sohbet kapalı, sadece hazır setler.": "🌍 The room is now public: voice chat off, ready-made sets only.",
    "🔒 Oda artık sadece kodu bilenlere açık.": "🔒 The room is now only open to people with the code.",
    // Uyarılar
    "Önce adını yaz 🙂": "Type your name first 🙂", "Oda kodu 5 karakter olmalı.": "The room code must be 5 characters.",
    "Odaya bağlanılıyor…": "Connecting to the room…", "Odayı kapatırsan herkesin oyunu biter.": "If you close the room, the game ends for everyone.",
    "Takımın sensiz devam eder.": "Your team will continue without you.", "Oda kapatılsın mı?": "Close the room?", "Odadan çıkılsın mı?": "Leave the room?",
    "Soru olarak gönderildi. Cevaptan sonra sıra rakip takıma geçer.": "Sent as a question. After the answer, the turn goes to the other team.",
    "Sıra takımında değil.": "It's not your team's turn.", "Oyun şu an aktif değil.": "The game isn't active right now.",
    "Bu sırada soruyu anlatıcı soruyor. Takımına 🔒 sohbetten öner!": "The narrator asks this turn's question. Suggest one in 🔒 team chat!",
    "Şu an cevabı değerlendirme zamanı. Yeni soru bir sonraki sıranızda.": "It's time to discuss the answer now. Ask a new question on your next turn.",
    "Önce sorunun cevaplanmasını bekle.": "Wait for the question to be answered first.", "Önce sorunu yaz. Örn: “Kız mı?”": "Type your question first. E.g. “Is it a girl?”",
    "Ses anlaşılamadı, tekrar dene.": "Couldn't understand that, try again.", "🎤 Dinliyorum… sorunu söyle.": "🎤 Listening… say your question.",
    "Mikrofon izni verilmedi.": "Microphone permission denied.",
    "Tahmin için sıranın takımına gelmesini bekle.": "Wait for your team's turn to guess.", "Tahmini anlatıcı yapar.": "The narrator makes the guess.",
    "Oda yeniden açılamadı.": "Couldn't reopen the room.", "Sunucuya bağlanılamadı, tekrar deneniyor…": "Couldn't reach the server, retrying…",
    "Tarayıcın WebRTC desteklemiyor. Chrome, Safari veya Firefox dene.": "Your browser doesn't support WebRTC. Try Chrome, Safari or Firefox.",
    "Bu kodla bir oda bulunamadı. Kodu kontrol et.": "No room found with this code. Check the code.",
    "Bağlantı koptu. Yeniden bağlanılıyor…": "Connection lost. Reconnecting…",
    "⚠️ Oda sahibi doğrulanamadı; güvenliğin için bağlantı kesildi. Oda sahibinden yeni kod iste.": "⚠️ The host couldn't be verified; you were disconnected for your safety. Ask the host for a new code.",
    "Bu odaya bağlanılamadı (oyuncu kimliği doğrulanamadı).": "Couldn't join this room (player identity couldn't be verified).",
    "Oda sahibi odayı kapattı.": "The host closed the room.", "🚫 Oda sahibi seni bu odadan çıkardı.": "🚫 The host removed you from this room.",
    "Bağlantı yok, tekrar deneniyor…": "No connection, retrying…", "🔇 Oda sahibi sesli sohbeti kapattı.": "🔇 The host turned off voice chat.",
    "Bu cihaz ya da tarayıcı mikrofonu desteklemiyor.": "This device or browser doesn't support the microphone.", "Mikrofon açılamadı.": "Couldn't turn on the microphone.",
    "🎧 Sesli sohbete katıldın. Kulaklık kullanman yankıyı önler.": "🎧 You joined voice chat. Headphones prevent echo.",
    "Sesi duymak için ekrana bir kez dokun.": "Tap the screen once to hear audio.", "Sesli sohbet bu odada kapalı": "Voice chat is off in this room",
    "Sesli sohbete katıl": "Join voice chat", "Mikrofonu aç": "Unmute", "Mikrofonu kapat": "Mute", "Sesli sohbetten çık": "Leave voice chat",
    "Davet kopyalandı!": "Invite copied!", "Aşağıdakini kopyalayıp arkadaşlarına gönder.": "Copy this and send it to your friends.",
    "Oda kodu": "Room code", "Kodu kopyalayıp arkadaşlarına gönder.": "Copy the code and send it to your friends.",
    "🔒 Mesajların sadece takımına gidecek.": "🔒 Your messages will go to your team only.", "👥 Mesajların herkese gidecek.": "👥 Your messages will go to everyone.",
    "Davet bağlantısı algılandı — “Katıl”a bas.": "Invite link detected — tap “Join”.",
    "Arkadaşının odasına katılmak için adını yaz ve “Katıl”a bas.": "To join your friend's room, type your name and tap “Join”.",
    "Bağlantı kütüphanesi yüklenemedi. İnternetini kontrol et.": "Couldn't load the connection library. Check your internet.",
    "Başlamak için en az 2 kişi gerekli.": "At least 2 players are needed to start.", "Oda sahibi takımları düzenliyor…": "The host is arranging the teams…",
    "🔇 Sesli sohbet kapatıldı.": "🔇 Voice chat turned off.",
    "🎙 Anlatıcılar takımlarına döndü; sonraki turda yeni anlatıcı seçilecek.": "🎙 Narrators are back with their teams; new narrators are chosen next round.",
    "kimse oy vermedi, rastgele seçildi": "nobody voted, picked at random",
    "🃏 Kart seti: TR Pop": "🃏 Card set: TR Pop",
    "Ece odaya katıldı.": "Ece joined the room.",
    "- (sohbet mesajı yok)": "- (no chat messages)",
    "Şarkı": "Song",
  };

  // ---------------------------------------------------------------
  // Kalıplar (değişken içeren metinler) — tüm metne tam eşleşir
  // ---------------------------------------------------------------
  const P = [
    [/^(\d+) Tur$/, (m, n) => `${n} Round${n === "1" ? "" : "s"}`],
    [/^(\d+) Kişi$/, (m, n) => `${n} Player${n === "1" ? "" : "s"}`],
    [/^(\d+) kart$/, (m, n) => `${n} card${n === "1" ? "" : "s"}`],
    [/^(\d+) kart · en az (\d+) gerekli$/, (m, n, k) => `${n} cards · at least ${k} needed`],
    [/^(\d+) kart · en fazla (\d+)$/, (m, n, k) => `${n} cards · at most ${k}`],
    [/^(.+) · (\d+) kart$/, (m, a, n) => `${tr(a)} · ${n} cards`],
    [/^(\d+) kart ayakta$/, (m, n) => `${n} cards standing`],
    [/^Kalan: (\d+)\/(\d+)$/, (m, a, b) => `Left: ${a}/${b}`],
    [/^((?:\d+,)?\d+ dk|Süresiz)$/, (m, a) => dur(a)],
    [/^(\d+)\/(\d+) oyuncu$/, (m, a, b) => `${a}/${b} players`],
    [/^· (\d+) turluk maç$/, (m, n) => `· ${n}-round match`],
    [/^Oyuncular bekleniyor$/, () => "Waiting for players"],
    [/^\(en az 2 kişi\)$/, () => "(at least 2 players)"],
    [/^Oda sahibinin oyunu başlatması bekleniyor$/, () => "Waiting for the host to start the game"],
    [/^(\d+)\. TUR · ANLATICI SEÇİMİ$/, (m, n) => `ROUND ${n} · NARRATOR SELECTION`],
    [/^\. TUR · ANLATICI SEÇİMİ$/, () => "NARRATOR SELECTION"],
    [/^(\d+) kişi takım seçmedi; devam edersen az kişili takıma yerleşecek\.$/, (m, n) => `${n} player(s) haven't picked a team; if you continue they'll join the smaller team.`],
    [new RegExp(`^${TEAM}'ın tahtası$`), (m, t) => `${team(t)}'s board`],
    [/^Tur (\d+)\/(\d+) · (\d+) tur alan maçı kazanır$/, (m, a, b, c) => `Round ${a}/${b} · first to ${c} wins the match`],
    [/^Takımınızın gizli kartı: (.+)$/, (m, a) => `Your team's secret card: ${a}`],
    [/^✅ Takımınızın kartı seçildi: $/, () => "✅ Your team's card is picked: "],
    [new RegExp(`^\\. ${TEAM} bekleniyor…$`), (m, t) => `. Waiting for ${team(t)}…`],
    [/^\((\d+)\/(\d+) oy verdi · senin oyun: $/, (m, a, b) => `(${a}/${b} voted · your vote: `],
    [/^\((\d+)\/(\d+) oy verdi(.*)\)$/, (m, a, b, rest) => `(${a}/${b} voted${rest.replace(" · senin oyun: ", " · your vote: ")})`],
    [/^🏁 Tur bitti! Kazanan: (.+)\. Yeni turda sen de oynayacaksın\.$/, (m, t) => `🏁 Round over! Winner: ${team(t)}. You'll play in the next round.`],
    [/^(🏆 Maçı kazandınız!|Maçı (.+) kazandı\.|Maç berabere!|Skor) (\d+) – (\d+) · (\d+)\/(\d+)\. tur$/, (m, head, champ, a, b, r, rs) =>
      `${head.startsWith("🏆") ? "🏆 You won the match!" : champ ? `${team(champ)} won the match.` : head === "Skor" ? "Score" : "Match drawn!"} ${a} – ${b} · round ${r}/${rs}`],
    [/^(.+) \((.+)\) soruyor: $/, (m, n, t) => `${n} (${team(t)}) asks: `],
    [/^(.+) \((.+)\) soruyor:$/, (m, n, t) => `${n} (${team(t)}) asks:`],
    [/^🎙 (.+) \((.+)\) sorusunu sesli sordu\. Dinleyip cevapla:$/, (m, n, t) => `🎙 ${n} (${team(t)}) asked out loud. Listen and answer:`],
    [new RegExp(`^⏳ (Sorunu sordun|(.+) sordu), ${TEAM} cevaplıyor…$`), (m, a, who, t) => `⏳ ${who ? who + " asked" : "You asked"}, ${team(t)} is answering…`],
    [/^💬 Cevabı (takımınla )?değerlendir, kartları indir\. İstersen 🎯 tahmin et\.$/, (m, t) => `💬 Discuss the answer${t ? " with your team" : ""}, flip cards down. Or 🎯 guess.`],
    [/^💬 Cevabı 🔒 takım sohbetinde konuşun, kartları indirin\. Sırayı anlatıcı \((.+)\) geçirecek\.$/, (m, n) => `💬 Discuss the answer in 🔒 team chat and flip cards down. The narrator (${n}) will pass the turn.`],
    [new RegExp(`^⏳ ${TEAM} cevabı değerlendiriyor…$`), (m, t) => `⏳ ${team(t)} is discussing the answer…`],
    [/^ — soruyu o soracak\. Takımınla 🔒 sohbetten konuş, kartları birlikte indirin\.$/, () => " — they'll ask the question. Talk with your team in 🔒 chat and flip cards down together."],
    [new RegExp(`^⏳ Sıra ${TEAM} — sorusunu bekleyin\\.$`), (m, t) => `⏳ It's ${team(t)}'s turn — wait for their question.`],
    [new RegExp(`^👀 İzleyicisin\\. (Takımlar gizli kartını seçiyor\\.|Sıra ${TEAM}\\.) Tur bitince oyuna katılacaksın\\.$`), (m, a, t) =>
      `👀 You're spectating. ${t ? `It's ${team(t)}'s turn.` : "Teams are picking their secret cards."} You'll join when the round ends.`],
    [/^👀 İzleyiciler: (.*)$/, (m, a) => `👀 Spectators: ${a}`],
    [new RegExp(`^${TEAM} değerlendiriyor$`), (m, t) => `${team(t)} is discussing`],
    [new RegExp(`^${TEAM} cevaplıyor$`), (m, t) => `${team(t)} is answering`],
    [new RegExp(`^${TEAM}'ın soru süresi$`), (m, t) => `${team(t)}'s question time`],
    [/^(.+) odadan çıkar$/, (m, n) => `Remove ${n} from the room`],
    [/^(.+): şikâyet et \/ engelle$/, (m, n) => `${n}: report / block`],
    [/^(.+) odadan çıkarılsın mı\?$/, (m, n) => `Remove ${n} from the room?`],
    [/^(.+) setini düzenle$/, (m, n) => `Edit set ${n}`],
    [/^Kart (\d+) (ismi|ipucu|emojisi)$/, (m, n, k) => `Card ${n} ${{ ismi: "name", ipucu: "hint", emojisi: "emoji" }[k]}`],
    [/^“(.+)” silinsin mi\?$/, (m, n) => `Delete “${n}”?`],
    [/^🗑 “(.+)” silindi\.$/, (m, n) => `🗑 “${n}” deleted.`],
    [/^(\d+) fotoğraf eklenemedi \(en fazla (\d+) kart, HEIC açılmayabilir\)\.$/, (m, a, b) => `${a} photo(s) couldn't be added (max ${b} cards, HEIC may not open).`],
    [/^En fazla (\d+) kart\.$/, (m, n) => `At most ${n} cards.`],
    [/^En az (\d+) kart gerekli\.$/, (m, n) => `At least ${n} cards needed.`],
    [/^📥 (\d+) kart yüklendi\.$/, (m, n) => `📥 ${n} cards loaded.`],
    [/^Oda kodu kopyalandı: (.+)$/, (m, c) => `Room code copied: ${c}`],
    [/^Kimmiş\? oynayalım! Oda kodu: (.+)$/, (m, c) => `Let's play Kimmiş?! Room code: ${c}`],
    [/^Oda dolu \(en fazla (\d+) kişi\)\.$/, (m, n) => `The room is full (max ${n} players).`],
    [/^📮 Şikâyetin (.+) adresine e-postayla gönderilecek\.$/, (m, a) => `📮 Your report will be emailed to ${a}.`],
    [/^🔇 (.+) engellendi: mesajlarını görmeyecek, sesini duymayacaksın\.$/, (m, n) => `🔇 ${n} blocked: you won't see their messages or hear them.`],
    [/^🔊 (.+) engeli kaldırıldı\.$/, (m, n) => `🔊 ${n} unblocked.`],
    [/^🗳 Oyun: (.+) \(süre bitene kadar değiştirebilirsin\)$/, (m, n) => `🗳 Your vote: ${n} (you can change it until time runs out)`],
    [/^(.+) — rakip takım bu kişiyi bulmaya çalışacak\.$/, (m, n) => `${n} — the other team will try to find this person.`],
    [/^Rakip takımın kartı (.+) mı\? Yanlışsa takımınız kaybeder!$/, (m, n) => `Is the other team's card ${n}? If you're wrong, your team loses!`],
    [/^(.+) doğru tahmin etti: (.+)$/, (m, a, b) => `${a} guessed right: ${b}`],
    [/^(.+) “(.+)” dedi ama yanlıştı\.$/, (m, a, b) => `${a} said “${b}” but was wrong.`],
    [new RegExp(`^${TEAM} “(.+)” dedi ama yanıldı!$`), (m, t, b) => `${team(t)} said “${b}” but was wrong!`],
    [new RegExp(`^${TEAM} kartınızı buldu: (.+)$`), (m, t, b) => `${team(t)} found your card: ${b}`],
    [/^(.+) · Skor (\d+) – (\d+) \((\d+)\/(\d+)\. tur\)$/, (m, a, x, y, r, rs) => `${tr(a)} · Score ${x} – ${y} (round ${r}/${rs})`],
    [new RegExp(`^(.+) “(.+)” dedi\\. Yeni turda sen de ${TEAM}sın!$`), (m, a, b, t) => `${a} said “${b}”. Next round you're on ${team(t)}!`],
    [new RegExp(`^(.+) “(.+)” dedi\\. Yeni turda sen de ${TEAM}!$`), (m, a, b, t) => `${a} said “${b}”. Next round you're on ${team(t)}!`],
    [/^🏁 Kazanan: (.+)$/, (m, t) => `🏁 Winner: ${team(t)}`],
    [new RegExp(`^${TEAM}: (.+)$`), (m, t, n) => `${team(t)}: ${n}`],
    [/^✅ Doğrusu \((.+)\)$/, (m, t) => `✅ Correct one (${team(t)})`],
    [new RegExp(`^🎯 ${TEAM} yanlış tahmin etti$`), (m, t) => `🎯 ${team(t)} guessed wrong`],
    // Sohbetteki sistem mesajları (oda sahibinin cihazında üretilir)
    [/^👀 (.+) odaya katıldı; bu tur bitince oyuna girecek\.$/, (m, n) => `👀 ${n} joined; they'll play when this round ends.`],
    [/^(.+) odaya katıldı\.$/, (m, n) => `${n} joined the room.`],
    [new RegExp(`^(.+) ${TEAM} katıldı\\.$`), (m, n, t) => `${n} joined ${team(t)}.`],
    [new RegExp(`^🎙 ${TEAM} anlatıcısının bağlantısı koptu; yeni anlatıcı: (.+)$`), (m, t, n) => `🎙 ${team(t)}'s narrator disconnected; new narrator: ${n}`],
    [new RegExp(`^⏱ Değerlendirme süresi bitti, sıra ${TEAM} geçti\\.$`), (m, t) => `⏱ Discussion time's up, turn passes to ${team(t)}.`],
    [new RegExp(`^⏱ ${TEAM} (\\d+) saniyede cevap vermedi\\. Soru cevapsız sayıldı, ${TEAM} yeniden sorabilir\\.$`), (m, a, n, b) => `⏱ ${team(a)} didn't answer within ${n} seconds. The question was skipped; ${team(b)} can ask again.`],
    [new RegExp(`^▶ Oyun başladı! İlk soru ${TEAM}\\.$`), (m, t) => `▶ Game on! ${team(t)} asks first.`],
    [/^🔔 (\d+)\. tur$/, (m, n) => `🔔 Round ${n}`],
    [new RegExp(`^⏱ Süre bitti, sıra ${TEAM}\\.$`), (m, t) => `⏱ Time's up, ${team(t)}'s turn.`],
    [new RegExp(`^⏱ Süre doldu, sıra ${TEAM}\\.$`), (m, t) => `⏱ Time's up, ${team(t)}'s turn.`],
    [new RegExp(`^➡️ Sıra ${TEAM}\\.$`), (m, t) => `➡️ ${team(t)}'s turn.`],
    [new RegExp(`^⏱ Cevap gelmedi, ${TEAM} yeniden sorabilir\\.$`), (m, t) => `⏱ No answer, ${team(t)} can ask again.`],
    [new RegExp(`^⏱ Süre doldu! ${TEAM} soru soramadı, sıra ${TEAM} geçti\\.$`), (m, a, b) => `⏱ Time's up! ${team(a)} didn't ask, turn passes to ${team(b)}.`],
    [/^oylar eşitti \((\d+)'er oy\), kurayla seçildi$/, (m, n) => `votes tied (${n} each), picked by lot`],
    [/^🗳 Oylama bitti! Takımınızın gizli kartı: (.+) \((.+)\)$/, (m, a, b) => `🗳 Voting over! Your team's secret card: ${a} (${tr(b)})`],
    [/^🗳 Oylama bitti! Takımınızın gizli kartı: (.+)$/, (m, a) => `🗳 Voting over! Your team's secret card: ${a}`],
    [/^🗳 Gizli kartınız: (.+)$/, (m, a) => `🗳 Your secret card: ${a}`],
    [new RegExp(`^${TEAM} gizli kartını seçti\\.$`), (m, t) => `${team(t)} picked its secret card.`],
    [new RegExp(`^İki takım da kartını seçti, oyun başladı! İlk soru ${TEAM}\\.(.*)$`), (m, t, rest) =>
      `Both teams picked their cards, the game is on! ${team(t)} asks first.${rest ? " " + rest.trim().replace(/^Her sıra için süre: (.+)\.$/, (x, d) => `Time per turn: ${dur(d)}.`) : ""}`],
    [/^(🏁 Yeni maç! )?Takımlarınızı seçin: sola Pembe, sağa Mavi\.$/, (m, n) => `${n ? "🏁 New match! " : ""}Pick your teams: Pink on the left, Blue on the right.`],
    [/^(\d+)\. tur(?: \/ (\d+))?: önce her takım anlatıcısını seçsin!$/, (m, a, b) => `Round ${a}${b ? `/${b}` : ""}: first, each team picks a narrator!`],
    [/^(\d+)\. tur(.*): önce her takım anlatıcısını seçsin!$/, (m, a) => `Round ${a}: first, each team picks a narrator!`],
    [new RegExp(`^🎙 (.+), ${TEAM} anlatıcısı oldu\\.$`), (m, n, t) => `🎙 ${n} is now ${team(t)}'s narrator.`],
    [new RegExp(`^🎲 Kimse gönüllü olmadı; ${TEAM} anlatıcısı (.+)\\.$`), (m, t, n) => `🎲 Nobody volunteered; ${team(t)}'s narrator is ${n}.`],
    [/^🃏 Kartlar dağıtıldı! Her takım (\d+) saniye içinde gizli kartını oylasın\.$/, (m, n) => `🃏 Cards dealt! Each team votes for its secret card within ${n} seconds.`],
    [/^🚫 (.+) oda sahibi tarafından odadan çıkarıldı\.$/, (m, n) => `🚫 ${n} was removed from the room by the host.`],
    [new RegExp(`^${TEAM} kimse kalmadı; takımlar yeniden seçilecek\\.$`), (m, t) => `${team(t)} has no players left; teams will be picked again.`],
    [new RegExp(`^🎙 ${TEAM} yeni anlatıcısı: (.+)$`), (m, t, n) => `🎙 ${team(t)}'s new narrator: ${n}`],
    [/^💬 Cevap sonrası süre: (.+)$/, (m, d) => `💬 Time after answer: ${dur(d)}`],
    [/^⏱ Soru süresi: (.+)$/, (m, d) => `⏱ Question time: ${dur(d)}`],
    [/^🎧 Sesli sohbet: sadece takım arkadaşları birbirini duyar$/, () => "🎧 Voice chat: only teammates hear each other"],
    [/^🎧 Sesli sohbet: herkes birbirini duyar$/, () => "🎧 Voice chat: everyone hears everyone"],
    [new RegExp(`^✅ (.+) sırayı geçirdi, sıra ${TEAM} geçti\\.$`), (m, n, t) => `✅ ${n} passed the turn to ${team(t)}.`],
    [new RegExp(`^(.+) \\(${TEAM}\\) “(.+)” dedi — (doğru!|yanlış! Doğrusu: (.+)\\.) Kazanan: ${TEAM}$`), (m, n, t, g, res, right, w) =>
      `${n} (${team(t)}) said “${g}” — ${right ? `wrong! It was ${right}.` : "correct!"} Winner: ${team(w)}`],
    [new RegExp(`^🃏 Gizli kartlar: ${TEAM} (.+) · ${TEAM} (.+)$`), (m, t1, a, t2, b) => `🃏 Secret cards: ${team(t1)} ${a} · ${team(t2)} ${b}`],
    [new RegExp(`^🏆 Maç bitti! ${TEAM} (\\d+)–(\\d+) kazandı!$`), (m, t, a, b) => `🏆 Match over! ${team(t)} won ${a}–${b}!`],
    [/^🏁 Maç berabere bitti \((\d+)–(\d+)\)\.$/, (m, a, b) => `🏁 The match ended in a draw (${a}–${b}).`],
    [new RegExp(`^Skor: ${TEAM} (\\d+) – (\\d+) ${TEAM} \\((\\d+)\\/(\\d+)\\. tur\\)$`), (m, t1, a, b, t2, r, rs) => `Score: ${team(t1)} ${a} – ${b} ${team(t2)} (round ${r}/${rs})`],
    [/^👋 (.+) odadan ayrıldı\.$/, (m, n) => `👋 ${n} left the room.`],
    [/^👋 (.+) bağlantısı koptuğu için odadan çıktı\.$/, (m, n) => `👋 ${n} was disconnected and left the room.`],
    [/^🃏 Kart seti: (.+) \((\d+) kart\)$/, (m, n, c) => `🃏 Card set: ${tr(n)} (${c} cards)`],
    [/^🃏 Kart seti: (.+)$/, (m, n) => `🃏 Card set: ${tr(n)}`],
    [/^bağlantı koptu$/, () => "disconnected"],
    [/^🔔 (.+) odaya geldi!$/, (m, n) => `🔔 ${n} joined the room!`],
    [/^⏱ (.+) · 💬 (.+) · 🔈 (.+)$/, (m, a, b, c) => `⏱ ${dur(a)} · 💬 ${dur(b)} · 🔈 ${tr(c)}`],
    [/^🌍 Şu an (\d+) açık oda · (\d+) oyuncu$/, (m, a, b) => `🌍 ${a} public room${a === "1" ? "" : "s"} now · ${b} player${b === "1" ? "" : "s"}`],
    [/^🎙 Anlatıcı: (.+)$/, (m, n) => `🎙 Narrator: ${n}`],
    [/^(\d+) oyla$/, (m, n) => `${n} vote${n === "1" ? "" : "s"}`],
    [/^(\S* ?\d+:\d\d · )(.+)$/u, (m, a, b) => a + tr(b)],
    [/^\(sen\)$/, () => "(you)"],
    [/^(.+) · (Pembe Takım|Mavi Takım)$/, (m, n, t) => `${n.replace(/(^|\s)Sen$/, "$1You")} · ${team(t)}`],
  ];

  // ---------------------------------------------------------------
  // Çevirici
  // ---------------------------------------------------------------
  const cache = new Map();
  function core(t) {
    if (Object.prototype.hasOwnProperty.call(D, t)) return D[t];
    for (const [re, fn] of P) { const m = t.match(re); if (m) return fn(...m); }
    return null;
  }
  function tr(text) {
    if (!text || !/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(text)) return text;
    if (cache.has(text)) return cache.get(text);
    const lead = text.match(/^\s*/)[0], trail = text.match(/\s*$/)[0];
    const t = text.trim().replace(/\s+/g, " ");
    let out = core(t);
    if (out == null && t.startsWith("🔒 ")) { const c = tr(t.slice(3)); if (c !== t.slice(3)) out = "🔒 " + c; }
    if (out == null) {
      // Baştaki emoji / işaretleri ayırıp tekrar dene ("🔗 Daveti Paylaş" → "Daveti Paylaş")
      const m = t.match(/^([^\p{L}\p{N}“"(]+)(.+)$/u);
      if (m) { const c = core(m[2]); if (c != null) out = m[1] + c; }
    }
    if (out == null) {
      const m = t.match(/^(.+?)([\s.…:!?]+)$/u);
      if (m) { const c = core(m[1]); if (c != null) out = c + m[2]; }
    }
    const res = out == null ? text : lead + out + trail;
    if (cache.size > 4000) cache.clear();
    cache.set(text, res);
    return res;
  }
  window.kimmisT = tr;

  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "SELECT", "OPTION", "svg"]);
  const ATTRS = ["placeholder", "title", "aria-label", "data-short"];
  const skipEl = (el) => !el || SKIP.has(el.nodeName) || (el.closest && el.closest("[data-no-i18n], .msg:not(.sys) > .txt"));
  function doText(n) {
    const p = n.parentElement;
    if (skipEl(p)) return;
    const v = n.nodeValue, w = tr(v);
    if (w !== v) n.nodeValue = w;
  }
  function doEl(el) {
    if (!el || !el.getAttribute || (el.closest && el.closest("[data-no-i18n]"))) return;
    for (const a of ATTRS) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v) { const w = tr(v); if (w !== v) el.setAttribute(a, w); }
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    doEl(root);
    const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n;
    while ((n = it.nextNode())) { if (n.nodeType === 3) doText(n); else doEl(n); }
  }
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "characterData") doText(m.target);
      else if (m.type === "attributes") doEl(m.target);
      else m.addedNodes.forEach(walk);
    }
  });
  function start() {
    const st = document.createElement("style");
    st.textContent = '.msg.q::before{content:"❓ Question"}.tb.mine .tb-name::after{content:" (you)"}#lobby.k2 .room-panel > p.muted:first-child::after{content:" · catalog no"}';
    document.head.appendChild(st);
    document.querySelectorAll('a[href="gizlilik.html"]').forEach((a) => (a.href = "privacy.html"));
    document.querySelectorAll('a[href="destek.html"]').forEach((a) => (a.href = "support.html"));
    walk(document.body);
    document.title = tr(document.title);
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
