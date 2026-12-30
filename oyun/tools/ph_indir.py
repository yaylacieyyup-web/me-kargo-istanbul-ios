import json,sys,os,urllib.request
import urllib.request as _u
_o=_u.build_opener();_o.addheaders=[("User-Agent","oyun-varlik-indirici/1.0")];_u.install_opener(_o)
os.chdir(sys.argv[1])
for id in sys.argv[2:]:
    d=json.load(urllib.request.urlopen('https://api.polyhaven.com/files/'+id))
    g=d['gltf']['1k']['gltf'];os.makedirs(id,exist_ok=True)
    urllib.request.urlretrieve(g['url'],os.path.join(id,os.path.basename(g['url'])))
    for rel,v in g['include'].items():
        p=os.path.join(id,rel);os.makedirs(os.path.dirname(p),exist_ok=True);urllib.request.urlretrieve(v['url'],p)
    print('ok',id)
