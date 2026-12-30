# M.E Kargo: İstanbul · iPhone uygulaması

3D kargo oyununun iPhone sürümü. Mac gerekmez: uygulamayı GitHub Actions'ın macOS makineleri derler ve TestFlight'a yükler.

## Klasörler
- `oyun/` · oyunun kaynağı (three.js). `oyun/src` kod, `oyun/assets` modeller, dokular ve sesler, `oyun/blender` araç modelleri, `oyun/tools` yardımcı betikler (`tools/ikon` uygulama ikonunu çizer).
- `www/` · uygulamanın içindeki oyun. `python3 scripts/build_www.py` üretir; GitHub'a gönderilmez, her derlemede yeniden üretilir.
- `ios/` · Xcode projesi (Capacitor). `scripts/configure.py` adı, paket kimliğini, ikonu ve ekran yönünü (yatay + dikey) ayarlar.
- `res/` · ikon (`icon-1024.png`) ve açılış ekranı.
- `magaza/` · App Store ekran görüntüleri ve mağaza metinleri (`MAGAZA.md`).

## Paket kimliği
`com.yaylacigames.mekargoistanbul` · görünen ad: **M.E Kargo**

## Yayına alma adımları
**Senin yapacakların (bir kez, Apple izin vermediği için otomatik olamaz):**
1. **Secrets:** Repo → Settings → Secrets and variables → Actions → New repository secret. Mucid'de (copstik-ios) kullandığın 4 anahtarın aynısı: `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`.
2. **App Store Connect → Uygulamalar → + → Yeni Uygulama:** iOS, ad "M.E Kargo: İstanbul", dil Türkçe, paket kimliği `com.yaylacigames.mekargoistanbul` (listede yoksa önce Actions → Hazırlık), SKU `mekargoistanbul`.
3. **İş (Business) → Ücretli Uygulamalar Sözleşmesi:** kabul et, banka ve vergi bilgilerini gir. Ücretsiz Mucid için gerekmemişti; ücretli satış için şart.
4. **Uygulama Gizliliği:** uygulamanın sayfasında "Uygulama Gizliliği" → Başla → "Hayır, veri toplamıyoruz" → Yayınla. (Apple bunu API ile açmıyor.)

**Gerisi otomatik (Claude da çalıştırabilir):**
- **Actions → Hazırlık:** anahtarları kontrol eder, paket kimliğini oluşturur.
- **Actions → iOS:** imzalı derler, TestFlight'a yükler.
- **Actions → App Store sayfası + inceleme:** açıklama, anahtar kelimeler, kategori, yaş sınırı (4+), 5 ekran görüntüsü, fiyat (2,99 $ / Türkiye'de eşdeğeri), inceleme iletişim bilgisi (Mucid'den), build bağlama. "İncelemeye gönder" işaretlenirse Apple'a gönderir.

## Oyunu güncellemek
Oyunda değişiklik `oyun/` klasörüne yapılır. `main`'e her gönderimde imzasız deneme derlemesi çalışır. Yeni sürüm için `ios-config.json`'daki `version`'ı artır (1.1 gibi) ve **Actions → iOS → Run workflow**.
