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

## Yayına alma adımları (bir kez)
1. **Secrets:** Repo → Settings → Secrets and variables → Actions. Kargo Simülatör'de kullandığın 4 anahtarın aynısını ekle: `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`.
2. **Actions → Hazırlık → Run workflow:** anahtarları kontrol eder, paket kimliğini Apple'da oluşturur.
3. **App Store Connect → Uygulamalar → + → Yeni Uygulama:** platform iOS, ad "M.E Kargo: İstanbul", dil Türkçe, paket kimliği `com.yaylacigames.mekargoistanbul`, SKU `mekargoistanbul`.
4. **Actions → iOS → Run workflow:** imzalı derler, TestFlight'a yükler (yaklaşık 20 dakika). iPhone'daki TestFlight uygulamasından dene.
5. **Ücretli satış için:** App Store Connect → İş (Business) → **Ücretli Uygulamalar Sözleşmesi**'ni kabul et, banka ve vergi bilgilerini gir. Bu olmadan ücretli uygulama satılamaz.
6. `magaza/MAGAZA.md`'deki metinleri ve ekran görüntülerini gir, fiyatı seç, yapıyı (build) seç, **İncelemeye Gönder**.

## Oyunu güncellemek
Oyunda değişiklik `oyun/` klasörüne yapılır. `main`'e her gönderimde imzasız deneme derlemesi çalışır. Yeni sürüm için `ios-config.json`'daki `version`'ı artır (1.1 gibi) ve **Actions → iOS → Run workflow**.
