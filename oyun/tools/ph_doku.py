import json,sys,os,urllib.request as u
o=u.build_opener();o.addheaders=[("User-Agent","oyun-varlik-indirici/1.0")];u.install_opener(o)
os.chdir(sys.argv[1])
for id in sys.argv[2:]:
    d=json.load(u.urlopen('https://api.polyhaven.com/files/'+id))
    for key,suf in [('Diffuse','d'),('nor_gl','n'),('Rough','r')]:
        if key in d: u.urlretrieve(d[key]['1k']['jpg']['url'],'%s_%s.jpg'%(id,suf))
    print('ok',id)
