# Hesaptaki uygulamaların fiyat ve mağaza durumunu yazar (yalnızca okur)
import os, time, json, jwt, requests
API = "https://api.appstoreconnect.apple.com/v1"
def tok():
    return jwt.encode({"iss": os.environ["ISSUER_ID"], "iat": int(time.time()), "exp": int(time.time()) + 1100, "aud": "appstoreconnect-v1"},
                      os.environ["KEY_P8"], algorithm="ES256", headers={"kid": os.environ["KEY_ID"], "typ": "JWT"})
def get(p):
    r = requests.get(p if p.startswith("http") else API + p, headers={"Authorization": "Bearer " + tok()}, timeout=60)
    return r.json() if r.ok else {"hata": r.status_code, "metin": r.text[:300]}
for a in get("/apps?limit=50").get("data", []):
    at = a["attributes"]; print(f"\n== {at['name']} ({at['bundleId']})")
    vs = get(f"/apps/{a['id']}/appStoreVersions?limit=5").get("data", [])
    for v in vs: print("  sürüm", v["attributes"]["versionString"], v["attributes"]["appStoreState"])
    ps = get(f"/appPriceSchedules/{a['id']}/manualPrices?include=appPricePoint&limit=5")
    nok = {i["id"]: i["attributes"] for i in ps.get("included", []) if i["type"] == "appPricePoints"}
    for m in ps.get("data", []):
        pp = (m.get("relationships", {}).get("appPricePoint", {}).get("data") or {}).get("id")
        print("  fiyat:", nok.get(pp, {}).get("customerPrice"), "başlangıç:", m["attributes"].get("startDate"))
    if "hata" in ps: print("  fiyat okunamadı:", ps["hata"])
    iap = get(f"/apps/{a['id']}/inAppPurchasesV2?limit=20")
    for i in iap.get("data", []): print("  uygulama içi satın alma:", i["attributes"].get("name"), i["attributes"].get("state"))
