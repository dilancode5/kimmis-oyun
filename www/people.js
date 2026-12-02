// Yeni nesil Türk pop grupları.
// Fotoğraf: foto/<id>/foto.jpg dosyası varsa otomatik kullanılır (ör. foto/sueda/foto.jpg).
// İstersen "img" alanına doğrudan bir resim adresi de yazabilirsin.
// g: k = kadın, e = erkek
const GROUPS = {
  manifest: { name: "Manifest", color: "#e11d74" },
  crush:    { name: "CRUSH",    color: "#2563eb" },
  perma:    { name: "Perma",    color: "#059669" },
  aura:     { name: "AURA",     color: "#9333ea" },
  karm6:    { name: "KARM6",    color: "#ea580c" },
  mantra:   { name: "Mantra",   color: "#0891b2" },
  radikal:  { name: "Radikal",  color: "#a16207" },
};

// Bu grupların tüm üyeleri her tahtada bulunur, kalan yerler diğer gruplardan dolar.
const CORE_GROUPS = ["crush", "manifest", "perma"];

const PEOPLE = [
  // Manifest
  { id: "sueda",    name: "Sueda",    full: "Sueda Uluca",            g: "k", grp: "manifest" },
  { id: "hilal",    name: "Hilal",    full: "Hilal Yelekçi",          g: "k", grp: "manifest" },
  { id: "lidya",    name: "Lidya",    full: "Lidya Pınar",            g: "k", grp: "manifest" },
  { id: "mina",     name: "Mina",     full: "Mina Solak",             g: "k", grp: "manifest" },
  { id: "zeynep",   name: "Zeynep",   full: "Zeynep Sude Oktay",      g: "k", grp: "manifest" },
  { id: "esin",     name: "Esin",     full: "Esin Bahat",             g: "k", grp: "manifest" },

  // CRUSH
  { id: "arda",     name: "Arda",     full: "Arda Soydoğan",          g: "e", grp: "crush" },
  { id: "efe",      name: "Efe",      full: "Efe Şan",                g: "e", grp: "crush" },
  { id: "mirac",    name: "Miraç",    full: "Miraç Fırat",            g: "e", grp: "crush" },
  { id: "milan",    name: "Milan",    full: "Milan Önder",            g: "e", grp: "crush" },
  { id: "batu",     name: "Batu",     full: "Batu Cengiz",            g: "e", grp: "crush" },
  { id: "baris",    name: "Barış",    full: "Barış Çağan Yüksekkaya", g: "e", grp: "crush" },
  { id: "oguzhan",  name: "Oğuzhan",  full: "Oğuzhan Çifçi",          g: "e", grp: "crush" },

  // Perma
  { id: "can",      name: "Can",      full: "Can Kesiktaş",           g: "e", grp: "perma" },
  { id: "alperen",  name: "Alperen",  full: "Alperen Tarık Balkın",   g: "e", grp: "perma" },
  { id: "emre",     name: "Emre",     full: "Ahmet Emre Doğaner",     g: "e", grp: "perma" },

  // AURA
  { id: "asli",     name: "Aslı",     full: "Aslı Göztaşı",           g: "k", grp: "aura" },
  { id: "suzy",     name: "Suzy",     full: "Suzy Roumenov",          g: "k", grp: "aura" },
  { id: "meri",     name: "Meri",     full: "Meri Aslan",             g: "k", grp: "aura" },
  { id: "aylin",    name: "Aylin",    full: "Aylin Esra Mutlu",       g: "k", grp: "aura" },

  // KARM6
  { id: "ada",      name: "Ada",      full: "Ada Atılgan",            g: "k", grp: "karm6" },
  { id: "ezgi",     name: "Ezgi",     full: "Ezgi Akliman",           g: "k", grp: "karm6" },
  { id: "ozlem",    name: "Özlem",    full: "Özlem Naz Gözcü",        g: "k", grp: "karm6" },
  { id: "adilcan",  name: "Adilcan",  full: "Adilcan Bilgin",         g: "e", grp: "karm6" },
  { id: "cem",      name: "Cem",      full: "Cem Suha Kurt",          g: "e", grp: "karm6" },
  { id: "erdeniz",  name: "Erdeniz",  full: "Erdeniz Telli",          g: "e", grp: "karm6" },

  // Mantra
  { id: "delfin",   name: "Delfin",   full: "Delfin Kayra Uraz",      g: "k", grp: "mantra" },
  { id: "doga",     name: "Doğa",     full: "Doğa Bezek",             g: "k", grp: "mantra" },
  { id: "guniz",    name: "Güniz",    full: "Güniz Ok",               g: "k", grp: "mantra" },
  { id: "sila",     name: "Sıla",     full: "Sıla Nisa Bozkurt",      g: "k", grp: "mantra" },
  { id: "seyma",    name: "Şeyma",    full: "Şeyma Akso",             g: "k", grp: "mantra" },

  // Radikal
  { id: "vedat",    name: "Vedat",    full: "Vedat Çelik",            g: "e", grp: "radikal" },
  { id: "yusuf",    name: "Yusuf",    full: "Yusuf Emre Akbıyık",     g: "e", grp: "radikal" },
  { id: "yusa",     name: "Yuşa",     full: "Yuşa Akbıyık",           g: "e", grp: "radikal" },
  { id: "ibrahim",  name: "İbrahim",  full: "İbrahim Can Kaya",       g: "e", grp: "radikal" },
];
