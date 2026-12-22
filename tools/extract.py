import sys, os, json, re, html, collections, pickle
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bcp import load
base=sys.argv[1]
DOC='c66ba18e-eaf3-4cff-8a22-41b16d66a972'
nodes={r['id']:r for r in load(base,'umbracoNode') if r['nodeObjectType']==DOC and not r['trashed']}
content={r['nodeId']:r['contentTypeId'] for r in load(base,'umbracoContent')}
ctypes={r['nodeId']:r['alias'] for r in load(base,'cmsContentType')}
ptypes={r['id']:r['Alias'] for r in load(base,'cmsPropertyType')}
langs={r['id']:r['languageISOCode'] for r in load(base,'umbracoLanguage')}
nb=[k for k,v in langs.items() if v in('nb','nb-NO')]
nb=nb[0] if nb else None
pub={r['id'] for r in load(base,'umbracoDocumentVersion') if r['published']}
ver={}; cur={}
for r in load(base,'umbracoContentVersion'):
    if r['nodeId'] not in nodes: continue
    if r['id'] in pub: ver[r['id']]=r['nodeId']
    if r['current']: cur[r['id']]=r['nodeId']
pubnodes=set(ver.values())
cur={k:v for k,v in cur.items() if v in pubnodes and k not in ver}
props=collections.defaultdict(dict); fallback=collections.defaultdict(dict)
for r in load(base,'umbracoPropertyData'):
    vid=r['versionId']
    if vid in ver: n=ver[vid]; target=props
    elif vid in cur: n=cur[vid]; target=fallback
    else: continue
    if r['languageId'] not in (None,nb) or r['segment']: continue
    v=r['textValue'] if r['textValue'] is not None else r['varcharValue']
    if v is None and r['intValue'] is not None: v=r['intValue']
    if v is not None: target[n][ptypes.get(r['propertyTypeId'],r['propertyTypeId'])]=v
for n,d in fallback.items():
    for k,v in d.items(): props[n].setdefault(k,v)
urls=collections.defaultdict(dict)
uid2id={r['uniqueId']:i for i,r in nodes.items()}
for r in load(base,'umbracoDocumentUrl'):
    if r['isDraft'] or not r['isPrimary']: continue
    i=uid2id.get(r['uniqueId'])
    if i: urls[i][r['languageId']]=r['urlSegment']
names={}
try:
    cv=load(base,'umbracoContentVersionCultureVariation')
    for r in cv:
        if r['languageId']==nb and (r['versionId'] in ver or r['versionId'] in cur): names[(ver.get(r['versionId']) or cur.get(r['versionId']))]=r['name']
except Exception as e: print('no culture names',e)
out=[]
for i,n in nodes.items():
    if not any(v in ver.values() for v in [i]): pass
out={'nodes':nodes,'ctype':{i:ctypes.get(content.get(i)) for i in nodes},'props':dict(props),'urls':dict(urls),'names':names,'nb':nb,'published':set(ver.values())}
pickle.dump(out,open(sys.argv[2],'wb'))
c=collections.Counter(out['ctype'][i] for i in out['published'])
print(len(out['published']),'published docs'); print(c.most_common(40))
