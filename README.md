# Sulama teklif (telefon ve bilgisayar uygulaması)

Sulama malzemesi teklif programı. Tarayıcıda çalışır, telefona ve bilgisayara uygulama olarak kurulur (PWA).
Giriş, veritabanı ve kurallar Firebase'de durur.

## Dosyalar
- `index.html` — program
- `shim.js` — Firebase bağlantısı (giriş, veritabanı, indirme, kurulum, isteğe bağlı yapay zeka)
- `yonetim.js` — yönetici ekranı: kullanıcılar, yedekten aktarma, yapay zeka anahtarı
- `firebase-config.js` — Firebase proje bilgileri (gizli değildir)
- `firestore.rules` — erişim kuralları (Firebase konsolunda Firestore > Kurallar'a yapıştırılır)
- `manifest.webmanifest`, `sw.js`, `icons/` — uygulama olarak kurulum
- `lib/` — Firebase kütüphaneleri (13.4.0, compat)

## Kim neyi görür
- Yönetici: programa ilk giriş yapan hesap (config/admin). Her şeyi görür ve düzenler.
- Pazarlamacı: yöneticinin Kur ve ayarlar > Kullanıcılar'dan açtığı hesap. Ürün, müşteri ve fiyatları görür; yalnız kendi tekliflerini görür.
- Kendiliğinden kayıt olan biri hiçbir veriye erişemez.

## Veri düzeni
- `katalog/p00..p15` — ürünler 16 parçada (okuma kotasını korumak için)
- `customers/{id}`, `settings/main`, `settings/kg`, `arsiv/{id}` + `arsiv/{id}/parca/{n}`
- `teklif/{uid}/items/{id}` — her kişinin teklifleri
- `users/{uid}` — ad, e-posta, rol, aktif
- `gizli/ai` — isteğe bağlı Anthropic API anahtarı (boşsa yapay zeka okuma kapalı, ücret yok)
