#!/usr/bin/env python3
"""iOS projesini ayarlar: Info.plist (ad, dil, tam ekran), yalnızca iPhone, yatay + dikey ekran, ikon ve açılış ekranı.
`npx cap sync ios` sonrasında (yerelde ve GitHub Actions'ta) çalıştırılır. Tekrar çalıştırmak güvenlidir."""
import json, os, plistlib, re, shutil
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cfg = json.load(open(os.path.join(R, 'ios-config.json')))
app = os.path.join(R, 'ios', 'App', 'App')

p = os.path.join(app, 'Info.plist')
d = plistlib.load(open(p, 'rb'))
d['CFBundleDisplayName'] = cfg['displayName']
d['CFBundleDevelopmentRegion'] = 'tr'
d['CFBundleLocalizations'] = ['tr']
d['ITSAppUsesNonExemptEncryption'] = False
d['UIRequiredDeviceCapabilities'] = ['arm64']
d['UIStatusBarHidden'] = True
d['UIViewControllerBasedStatusBarAppearance'] = False
d['UIRequiresFullScreen'] = True
d['UIApplicationSupportsIndirectInputEvents'] = True
d['UIFileSharingEnabled'] = False
d['LSApplicationCategoryType'] = 'public.app-category.simulation-games'
d['UISupportedInterfaceOrientations'] = ['UIInterfaceOrientationLandscapeRight', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationPortrait']
d.pop('UISupportedInterfaceOrientations~ipad', None)
for k in ('GADApplicationIdentifier', 'NSUserTrackingUsageDescription', 'SKAdNetworkItems'):
    d.pop(k, None)  # reklam yok (ilk sürüm)
plistlib.dump(d, open(p, 'wb'))

plistlib.dump({}, open(os.path.join(app, 'App.entitlements'), 'wb'))

pb = os.path.join(R, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj')
s = open(pb).read()
s = re.sub(r'PRODUCT_BUNDLE_IDENTIFIER = [^;]+;', 'PRODUCT_BUNDLE_IDENTIFIER = %s;' % cfg['bundleId'], s)
s = re.sub(r'MARKETING_VERSION = [^;]+;', 'MARKETING_VERSION = %s;' % cfg.get('version', '1.0'), s)
s = re.sub(r'IPHONEOS_DEPLOYMENT_TARGET = [^;]+;', 'IPHONEOS_DEPLOYMENT_TARGET = 15.0;', s)
s = re.sub(r'TARGETED_DEVICE_FAMILY = [^;]+;', 'TARGETED_DEVICE_FAMILY = 1;', s)
open(pb, 'w').write(s)

ic = os.path.join(app, 'Assets.xcassets', 'AppIcon.appiconset')
shutil.copy(os.path.join(R, 'res', 'icon-1024.png'), os.path.join(ic, 'AppIcon-512@2x.png'))
sp = os.path.join(app, 'Assets.xcassets', 'Splash.imageset')
for f in os.listdir(sp):
    if f.endswith('.png'):
        shutil.copy(os.path.join(R, 'res', 'splash-2732.png'), os.path.join(sp, f))
print('iOS ayarları uygulandı ·', cfg['bundleId'], '· reklam yok')
