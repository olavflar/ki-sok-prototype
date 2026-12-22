import pickle, json, re, sys, html
from html.parser import HTMLParser
portal=sys.argv[1]
o=pickle.load(open(f'{portal}.pkl','rb'))
KINDS={'altinn':{'schemaPage':'Skjema','subsidyPage':'Tilskudd','helpQuestionPage':'Hjelp','helpProcessArticlePage':'Hjelp','helpDrilldownPage':'Hjelp','helpLandingPage':'Hjelp','sectionArticlePage':'Artikkel','articlePage':'Artikkel','newsArticlePage':'Nyhet','subCategoryPage':'Tema','categoryPage':'Tema','themePage':'Tema','industryPage':'Bransje','purposePage':'Formål'},
       'ki':{'artikkel':'Artikkel','veiledningSteg':'Veiledning','stegartikkel':'Veiledning','veiledningGuide':'Veiledning','enkelVeiledning':'Veiledning','eksempel':'Eksempel','kalenderhendelse':'Arrangement','side':'Side','omOss':'Om oss'}}[portal]
SKIP_KEYS={'umbracoUrlName','slug','guideSlug','bakgrunn','seoTittel','seoBeskrivelse','deeplink','resourceId','contentOwners','subjectMatterExperts','providers','subCategories','purposes','artikkelBilde','sektor','kiType'}
BLOCK={'p','li','h1','h2','h3','h4','h5','td','th','dd','dt','blockquote','summary'}
class P(HTMLParser):
    def __init__(s): super().__init__(); s.out=[]; s.cur=[]; s.tag=None
    def flush(s):
        t=re.sub(r'\s+',' ',''.join(s.cur)).strip()
        if t: s.out.append((s.tag or 'p',t))
        s.cur=[]
    def handle_starttag(s,tag,a):
        if tag in BLOCK: s.flush(); s.tag=tag
        if tag=='br': s.cur.append(' ')
    def handle_endtag(s,tag):
        if tag in BLOCK: s.flush(); s.tag=None
    def handle_data(s,d): s.cur.append(d)
def htmlblocks(h):
    p=P(); p.feed(h); p.flush(); return p.out
JUNK=re.compile(r'^(umb://|https?://|#[0-9a-f]{3,8}$|[0-9a-f-]{36}$|\{|\[)')
def walk(v,out):
    if isinstance(v,dict):
        for k,x in v.items():
            if k in ('contentTypeKey','key','editorAlias','culture','segment','alias','mediaKey','udi','contentUdi','settingsData','layout','expose'): 
                if k!='value': continue
            walk(x,out)
    elif isinstance(v,list):
        for x in v: walk(x,out)
    elif isinstance(v,str):
        s=v.strip()
        if s[:1] in '{[':
            try: walk(json.loads(s),out); return
            except Exception: pass
        if '<' in s and re.search(r'</?[a-z][a-z0-9]*[ >]',s):
            out.extend(htmlblocks(s)); return
        if JUNK.match(s) or len(s.split())<4: return
        out.append(('p',re.sub(r'\s+',' ',html.unescape(s))))
def text_of(v):
    out=[]; walk(v,out); return out
def path(i):
    segs=[]
    for pid in o['nodes'][i]['path'].split(',')[2:]:
        pid=int(pid); u=o['urls'].get(pid,{})
        seg=u.get(o['nb']) or u.get(None)
        if seg: segs.append(seg)
    return '/'+'/'.join(segs)+('/' if segs else '')
pages=[]
for i in sorted(o['published']):
    t=o['ctype'][i]
    if t not in KINDS: continue
    pr=o['props'].get(i,{})
    if pr.get('schemaNotInUse')==1: continue
    title=pr.get('tittel') or o['names'].get(i) or o['nodes'][i]['text']
    intro_blocks=text_of(pr.get('ingress') or pr.get('mainIntro') or '')
    intro=' '.join(b for _,b in intro_blocks)
    blocks=[]
    for k,v in pr.items():
        if k in SKIP_KEYS or k in ('ingress','mainIntro','tittel') or not isinstance(v,str): continue
        blocks+=text_of(v)
    # sections: [heading, text]
    secs=[]; head=''
    seen=set()
    for tag,txt in blocks:
        if txt in seen: continue
        seen.add(txt)
        if tag in('h1','h2','h3','h4','h5','summary') or (len(txt)<70 and not txt.endswith('.') and tag!='li'):
            head=txt; continue
        secs.append([head,txt])
    total=0; keep=[]
    for s in secs:
        if total>5000: break
        keep.append(s); total+=len(s[1])
    if not intro and not keep: continue
    page={'t':title.strip(),'u':path(i),'k':KINDS[t],'i':intro[:600],'s':keep}
    # Siste ledd i den ekte URL-en: «slug» på ki.norge.no, umbracoUrlName på Altinn.
    slug=pr.get('slug') or pr.get('umbracoUrlName')
    if isinstance(slug,str) and slug.strip(): page['g']=slug.strip()
    pages.append(page)
# Ingen e-postadresser i kopien: mange er til navngitte personer.
EMAIL=re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}')
def scrub(x):
    if isinstance(x,str): return EMAIL.sub('[e-postadresse]',x)
    if isinstance(x,list): return [scrub(y) for y in x]
    if isinstance(x,dict): return {k:scrub(v) for k,v in x.items()}
    return x
pages=scrub(pages)
json.dump(pages,open(f'{portal}-pages.json','w'),ensure_ascii=False)
import os
dest=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','content',f'{portal}.js')
open(dest,'w').write(f'// Generert fra prod-eksporten av Umbraco ({portal}). Ikke rediger for hånd.\nwindow.PORTAL_CONTENT = window.PORTAL_CONTENT || {{}};\nwindow.PORTAL_CONTENT["{portal}"] = '+json.dumps(pages,ensure_ascii=False)+';\n')
import collections
print(portal,len(pages),'pages', round(len(json.dumps(pages,ensure_ascii=False))/1e6,2),'MB', collections.Counter(p['k'] for p in pages))
