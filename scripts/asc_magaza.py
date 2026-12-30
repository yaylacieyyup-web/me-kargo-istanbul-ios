"""App Store Connect: mağaza sayfasını doldur (metinler, kategori, yaş sınırı, ekran görüntüleri, fiyat,
inceleme iletişim bilgisi), build bağla, istenirse incelemeye gönder. Her adım tekrar çalıştırılabilir.
Uygulamanın App Store Connect'te açılmış olması gerekir (Apple, uygulama açmayı API ile izin vermiyor)."""
import os, re, sys, time, json, glob, hashlib, jwt, requests

KEY_ID, ISSUER, P8 = os.environ["KEY_ID"].strip(), os.environ["ISSUER_ID"].strip(), os.environ["KEY_P8"].strip() + "\n"
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = json.load(open(os.path.join(R, "ios-config.json")))
M = json.load(open(os.path.join(R, "magaza", "metin.json")))
BUNDLE, VER = CFG["bundleId"], CFG.get("version", "1.0")
BUILD, SUBMIT = os.environ.get("BUILD", "").strip(), os.environ.get("SUBMIT") == "true"
API = "https://api.appstoreconnect.apple.com/v1"
uyari = []

def tok():
    now = int(time.time())
    return jwt.encode({"iss": ISSUER, "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"},
                      P8, algorithm="ES256", headers={"kid": KEY_ID, "typ": "JWT"})

def req(m, path, body=None, ok=(200, 201, 204), dur=True):
    url = path if path.startswith("http") else API + path
    r = requests.request(m, url, headers={"Authorization": "Bearer " + tok(), "Content-Type": "application/json"},
                         data=json.dumps(body) if body else None, timeout=90)
    if r.status_code not in ok:
        msg = f"HATA {m} {path.split('?')[0]} -> {r.status_code}\n{r.text[:1500]}"
        if dur: print(msg); sys.exit(1)
        print("  (uyarı)", msg); uyari.append(path.split('?')[0]); return None
    return r.json() if r.text else {}

def adim(s): print("\n== " + s)

d = req("GET", f"/apps?filter[bundleId]={BUNDLE}")["data"]
if not d:
    print(f"Uygulama App Store Connect'te yok. Önce aç: Uygulamalar → + → Yeni Uygulama, paket kimliği {BUNDLE}"); sys.exit(1)
APP = d[0]["id"]; print("Uygulama:", d[0]["attributes"]["name"], APP)

adim("İçerik hakları")
req("PATCH", f"/apps/{APP}", {"data": {"type": "apps", "id": APP, "attributes": {
    "contentRightsDeclaration": "USES_THIRD_PARTY_CONTENT"}}}, dur=False)

adim("Uygulama bilgisi: kategori, ad, alt başlık, gizlilik adresi")
infos = req("GET", f"/apps/{APP}/appInfos")["data"]
info = next((i for i in infos if i["attributes"].get("appStoreState") not in ("READY_FOR_SALE", "REPLACED_WITH_NEW_INFO")), infos[0])
IID = info["id"]
cat = lambda c: {"data": {"type": "appCategories", "id": c}} if c else {"data": None}
req("PATCH", f"/appInfos/{IID}", {"data": {"type": "appInfos", "id": IID, "relationships": {
    "primaryCategory": cat(M["category"]), "primarySubcategoryOne": cat(M["sub1"]), "primarySubcategoryTwo": cat(M["sub2"])}}}, dur=False)
for loc in req("GET", f"/appInfos/{IID}/appInfoLocalizations")["data"]:
    req("PATCH", f"/appInfoLocalizations/{loc['id']}", {"data": {"type": "appInfoLocalizations", "id": loc["id"], "attributes": {
        "name": M["name"], "subtitle": M["subtitle"], "privacyPolicyUrl": M["privacyPolicyUrl"]}}}, dur=False)
    print("  yazıldı:", loc["attributes"]["locale"])

adim("Yaş sınırı (4+)")
ar = req("GET", f"/appInfos/{IID}/ageRatingDeclaration", dur=False)
if ar:
    a = ar["data"]["attributes"]; yeni = {}
    for k, v in a.items():
        if isinstance(v, bool) or k in ("gambling", "unrestrictedWebAccess", "seventeenPlus", "lootBox", "advertising",
                                       "messagingAndChat", "userGeneratedContent", "parentalControls", "ageAssurance", "healthOrWellnessTopics"):
            yeni[k] = False
        elif k in ("kidsAgeBand", "ageRatingOverride", "ageRatingOverrideV2", "koreaAgeRatingOverride", "developerAgeRatingInfoUrl") or "grac" in k.lower() or "korea" in k.lower():
            continue
        else:
            yeni[k] = "NONE"
    # Apple yeni sorular ekledikçe tipler değişiyor: hatadan doğru tipi öğrenip yeniden dene
    for deneme in range(4):
        r = requests.patch(API + f"/ageRatingDeclarations/{ar['data']['id']}", headers={"Authorization": "Bearer " + tok(), "Content-Type": "application/json"},
                           data=json.dumps({"data": {"type": "ageRatingDeclarations", "id": ar["data"]["id"], "attributes": yeni}}), timeout=90)
        if r.ok: print("  tüm sorular: yok / hayır"); break
        degisti = False
        for e in r.json().get("errors", []):
            det = e.get("detail", ""); alan = (e.get("source") or {}).get("pointer", "").split("/")[-1]
            if not alan: mm = re.search(r"attribute '(\w+)'", det); alan = mm.group(1) if mm else ""
            if alan in yeni and "Expected a BOOLEAN" in det: yeni[alan] = False; degisti = True
            elif alan in yeni and "Expected a STRING" in det: yeni[alan] = "NONE"; degisti = True
            elif alan in yeni and ("not allowed" in det or "cannot" in det.lower() or "invalid" in det.lower()): yeni.pop(alan); degisti = True
        if not degisti: print("  (uyarı) yaş sınırı:", r.status_code, r.text[:800]); uyari.append("yas"); break

adim("Sürüm " + VER)
vs = req("GET", f"/apps/{APP}/appStoreVersions?filter[platform]=IOS&limit=20")["data"]
cur = next((v for v in vs if v["attributes"]["versionString"] == VER), None) or \
      next((v for v in vs if v["attributes"]["appStoreState"] in ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED")), None)
if not cur:
    cur = req("POST", "/appStoreVersions", {"data": {"type": "appStoreVersions", "attributes": {"platform": "IOS", "versionString": VER, "releaseType": "AFTER_APPROVAL"},
              "relationships": {"app": {"data": {"type": "apps", "id": APP}}}}})["data"]
VID = cur["id"]
st = cur["attributes"]["appStoreState"]; print("  durum:", st)
if st not in ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED"):
    print("  Bu sürüm düzenlenemez durumda; duruyorum."); sys.exit(0)
req("PATCH", f"/appStoreVersions/{VID}", {"data": {"type": "appStoreVersions", "id": VID, "attributes": {
    "versionString": VER, "copyright": M["copyright"], "releaseType": "AFTER_APPROVAL"}}}, dur=False)

adim("Açıklama, anahtar kelimeler, tanıtım metni, adresler")
locs = req("GET", f"/appStoreVersions/{VID}/appStoreVersionLocalizations")["data"]
for loc in locs:
    req("PATCH", f"/appStoreVersionLocalizations/{loc['id']}", {"data": {"type": "appStoreVersionLocalizations", "id": loc["id"], "attributes": {
        "description": M["description"], "keywords": M["keywords"], "promotionalText": M["promotionalText"],
        "supportUrl": M["supportUrl"], "marketingUrl": M["marketingUrl"]}}}, dur=False)
    print("  yazıldı:", loc["attributes"]["locale"])

adim("Ekran görüntüleri (6,9 inç)")
files = sorted(glob.glob(os.path.join(R, "magaza", "*.jpg")))
for loc in locs:
    sets = req("GET", f"/appStoreVersionLocalizations/{loc['id']}/appScreenshotSets")["data"]
    s = next((x for x in sets if x["attributes"]["screenshotDisplayType"] == "APP_IPHONE_67"), None)
    if not s:
        s = req("POST", "/appScreenshotSets", {"data": {"type": "appScreenshotSets", "attributes": {"screenshotDisplayType": "APP_IPHONE_67"},
                "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": loc["id"]}}}}})["data"]
    var = req("GET", f"/appScreenshotSets/{s['id']}/appScreenshots")["data"]
    tamam = {x["attributes"]["fileName"] for x in var if (x["attributes"].get("assetDeliveryState") or {}).get("state") in ("COMPLETE", "UPLOAD_COMPLETE")}
    for x in var:  # yarım kalmış yüklemeleri temizle
        if x["attributes"]["fileName"] not in tamam: req("DELETE", f"/appScreenshots/{x['id']}", dur=False)
    for f in files:
        ad = os.path.basename(f)
        if ad in tamam: print("  zaten var:", ad); continue
        data = open(f, "rb").read()
        sc = req("POST", "/appScreenshots", {"data": {"type": "appScreenshots", "attributes": {"fileName": ad, "fileSize": len(data)},
                 "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": s["id"]}}}}})["data"]
        for op in sc["attributes"]["uploadOperations"]:
            h = {x["name"]: x["value"] for x in op.get("requestHeaders", [])}
            part = data[op["offset"]:op["offset"] + op["length"]]
            r = requests.request(op["method"], op["url"], headers=h, data=part, timeout=120)
            if r.status_code >= 300: print("  parça yüklenemedi", r.status_code); sys.exit(1)
        req("PATCH", f"/appScreenshots/{sc['id']}", {"data": {"type": "appScreenshots", "id": sc["id"], "attributes": {
            "uploaded": True, "sourceFileChecksum": hashlib.md5(data).hexdigest()}}})
        print("  yüklendi:", ad)

adim("Fiyat (ABD " + M["usdPrice"] + " $, diğer ülkeler Apple'ın eşdeğeri)")
pp = None; url = f"/apps/{APP}/appPricePoints?filter[territory]=USA&limit=200"
while url and not pp:
    r = req("GET", url)
    pp = next((p for p in r["data"] if p["attributes"]["customerPrice"] == M["usdPrice"]), None)
    url = r.get("links", {}).get("next")
if pp:
    req("POST", "/appPriceSchedules", {"data": {"type": "appPriceSchedules", "relationships": {
            "app": {"data": {"type": "apps", "id": APP}},
            "baseTerritory": {"data": {"type": "territories", "id": "USA"}},
            "manualPrices": {"data": [{"type": "appPrices", "id": "${fiyat}"}]}}},
         "included": [{"type": "appPrices", "id": "${fiyat}", "attributes": {"startDate": None},
                       "relationships": {"appPricePoint": {"data": {"type": "appPricePoints", "id": pp["id"]}}}}]}, dur=False)
    print("  fiyat ayarlandı")
else:
    print("  fiyat noktası bulunamadı"); uyari.append("fiyat")

adim("İnceleme bilgisi (iletişim, Mucid'deki ile aynı)")
kaynak = req("GET", f"/apps?filter[bundleId]={M['contactFromBundle']}")["data"]
kisi = None
if kaynak:
    for v in req("GET", f"/apps/{kaynak[0]['id']}/appStoreVersions?limit=10")["data"]:
        rd = req("GET", f"/appStoreVersions/{v['id']}/appStoreReviewDetail", ok=(200, 404), dur=False)
        if rd and rd.get("data") and rd["data"]["attributes"].get("contactEmail"):
            kisi = rd["data"]["attributes"]; break
at = {"notes": M["reviewNotes"], "demoAccountRequired": False}
if kisi:
    at.update({k: kisi.get(k) for k in ("contactFirstName", "contactLastName", "contactPhone", "contactEmail")})
var = req("GET", f"/appStoreVersions/{VID}/appStoreReviewDetail", ok=(200, 404), dur=False)
if var and var.get("data"):
    req("PATCH", f"/appStoreReviewDetails/{var['data']['id']}", {"data": {"type": "appStoreReviewDetails", "id": var["data"]["id"], "attributes": at}}, dur=False)
else:
    req("POST", "/appStoreReviewDetails", {"data": {"type": "appStoreReviewDetails", "attributes": at,
        "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": VID}}}}}, dur=False)
print("  iletişim:", "Mucid'den alındı" if kisi else "BULUNAMADI (App Store Connect'te elle gir)")

adim("Build")
q = f"/builds?filter[app]={APP}&sort=-uploadedDate&limit=5" + (f"&filter[version]={BUILD}" if BUILD else "")
b = None
for _ in range(40):
    d = req("GET", q)["data"]
    if d and d[0]["attributes"]["processingState"] == "VALID": b = d[0]; break
    print("  build bekleniyor:", d[0]["attributes"]["processingState"] if d else "henüz yok"); time.sleep(30)
if not b:
    print("  Build yok. Önce Actions → iOS → Run workflow."); sys.exit(1)
if b["attributes"].get("usesNonExemptEncryption") is None:
    req("PATCH", f"/builds/{b['id']}", {"data": {"type": "builds", "id": b["id"], "attributes": {"usesNonExemptEncryption": False}}}, dur=False)
req("PATCH", f"/appStoreVersions/{VID}/relationships/build", {"data": {"type": "builds", "id": b["id"]}})
print("  bağlandı:", b["attributes"]["version"])

if uyari: print("\nUyarılar:", ", ".join(uyari))
if not SUBMIT:
    print("\nHazır. İncelemeye göndermek için bu işi 'İncelemeye gönder' işaretli tekrar çalıştır."); sys.exit(0)

adim("İncelemeye gönder")
rs = req("POST", "/reviewSubmissions", {"data": {"type": "reviewSubmissions", "attributes": {"platform": "IOS"},
         "relationships": {"app": {"data": {"type": "apps", "id": APP}}}}})["data"]
req("POST", "/reviewSubmissionItems", {"data": {"type": "reviewSubmissionItems",
     "relationships": {"reviewSubmission": {"data": {"type": "reviewSubmissions", "id": rs["id"]}},
                       "appStoreVersion": {"data": {"type": "appStoreVersions", "id": VID}}}}})
req("PATCH", f"/reviewSubmissions/{rs['id']}", {"data": {"type": "reviewSubmissions", "id": rs["id"], "attributes": {"submitted": True}}})
time.sleep(10)
print("İncelemeye gönderildi. Durum:", req("GET", f"/appStoreVersions/{VID}")["data"]["attributes"]["appStoreState"])
