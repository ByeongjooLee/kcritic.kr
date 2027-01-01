"""Build KCRITIC's public lineage module from reviewed public records (rdflib 7)."""
from pathlib import Path
import hashlib, json, re, collections, unicodedata
from urllib.parse import quote
from rdflib import Graph, Namespace, URIRef, Literal
from rdflib.namespace import RDF, RDFS, OWL, DCTERMS as DC, FOAF, SKOS, XSD

D = Path(__file__).resolve().parent / "site/data"
ROOT = 'https://kcritic.kr/site/data/'
evidence=json.loads((D/'lineage-evidence.json').read_bytes())
V = Namespace(ROOT+'lineage-schema.ttl#')
I = Namespace(ROOT+'lineage.ttl#')
NL = Namespace('http://lod.nl.go.kr/resource/')
schema, graph = Graph(), Graph()
for graph_ in [schema,graph]:
    for key, ns in [('kl',V), ('li',I), ('nl',NL), ('dcterms',DC), ('marcrel',Namespace('http://id.loc.gov/vocabulary/relators/')), ('foaf',FOAF), ('skos',SKOS)]:
        graph_.bind(key,ns)

def put(s,p,o,store=graph):
    store.add((s,p,o if isinstance(o,URIRef) else Literal(o)))

def ident(kind,*fields):
    digest=hashlib.sha256(json.dumps(fields,ensure_ascii=False).encode()).hexdigest()[:32]
    return I[kind+'-'+digest]

def load(name):
    return json.loads((D/(name+'.json')).read_bytes())

def norm(s):
    return ''.join(c for c in unicodedata.normalize("NFC",str(s)) if c.isalnum())

def institution(name):
    org=ident('org',name)
    put(org,RDF.type,FOAF.Organization)
    put(org,RDFS.label,name)
    return org

def define(key,kind,label,domain=None,rng=None):
    put(V[key],RDF.type,kind,schema)
    put(V[key],RDFS.label,Literal(label,lang='ko'),schema)
    if domain:put(V[key],RDFS.domain,domain,schema)
    if rng:put(V[key],RDFS.range,rng,schema)

put(URIRef(str(V)[:-1]),RDF.type,OWL.Ontology,schema)
put(URIRef(str(V)[:-1]),DC.title,'한국 현대문학의 학맥과 학풍',schema)
for key,label in dict(Thesis='박사학위논문',Supervision='박사논문 지도 관계',Affiliation='교수 소속 기록',
                      Classification='연구 영역 분류',AuthorityLink='국립중앙도서관 전거 연결',
                      Faculty='학맥 자료에서 교수 이력이 확인된 인물').items():
    define(key,OWL.Class,label)
put(V.Faculty,RDFS.subClassOf,FOAF.Person,schema)
put(V.AuthorityLink,RDFS.comment,Literal('자료별 전거 대조 결과이며 owl:sameAs를 함축하지 않는다.',lang='ko'),schema)
put(V.Supervision,RDFS.comment,Literal('한 편을 공동지도한 경우 각 지도교수별로 한 건을 생성한다.',lang='ko'),schema)
put(V.Affiliation,RDFS.comment,Literal('기관과 인물을 연결하는 소속 기록으로, 현직 여부는 status로 구분한다.',lang='ko'),schema)
for k,label,dom,rng in [
 ('advisor','지도교수',V.Supervision,FOAF.Person),('student','학위논문 저자',V.Supervision,FOAF.Person),
 ('thesis','대상 논문',None,V.Thesis),('awardedBy','학위 수여 기관',V.Thesis,FOAF.Organization),
 ('person','연구자',None,FOAF.Person),('organization','재직 기관',V.Affiliation,FOAF.Organization),
 ('area','지도상의 연구 영역',V.Classification,SKOS.Concept),('authority','국중 인물 전거',V.AuthorityLink,None)]:
    define(k,OWL.ObjectProperty,label,dom,rng)
for k,label in dict(status='확인 구분',basis='자료 근거',inAtlas='학교별 지도 수록 여부',sourceId='기존 식별자',
                    year='학위 연도',identityCheck='학위자 동일인 판정',tentative='잠정 분류 여부').items():
    define(k,OWL.DatatypeProperty,label)
dataset=URIRef(str(I)[:-1])
put(dataset,RDF.type,URIRef('http://www.w3.org/ns/dcat#Dataset'))
put(dataset,DC.title,'한국 현대문학 학맥·학풍 공개 자료')
put(dataset,DC.conformsTo,URIRef(str(V)[:-1]))
for f in ['genealogy-library','faculty-affiliations-public','school-scopes','school-areas16','school-map','research-public','lineage-books']:
    put(dataset,DC.source,URIRef(ROOT+f+'.json'))
G=load('genealogy-library')
F=load('faculty-affiliations-public')['people']
S=load('school-scopes')
A=load('school-areas16')
M=load('school-map')
R=load('research-public')['theses']
nodes={x['id']:x for x in G['nodes']}
people={}
for x in [*nodes.values(),*F]:
    key=x['id']
    p=people.setdefault(key,ident('person',key))
    put(p,RDF.type,FOAF.Person)
    if key in nodes:
        put(p,RDFS.seeAlso,URIRef('https://kcritic.kr/lineage?person='+quote(key,safe='')))
    if x.get('kind')=='professor':put(p,RDF.type,V.Faculty)
    put(p,FOAF.name,x['name'])
    put(p,RDFS.label,x['name'])
cats=dict(load('faculty-affiliations-public')['categories'])
for f in F:
    for org,_,category in f['aff']:
        subject=ident('aff',f['id'],org,category)
        put(subject,RDF.type,V.Affiliation)
        put(subject,V.person,people[f['id']])
        put(subject,V.organization,institution(org))
        put(subject,V.status,cats[category])
        put(subject,DC.source,URIRef(ROOT+'faculty-affiliations-public.json'))
for n in nodes.values():
    if n['kind']=='professor' and not any(f['id']==n['id'] for f in F):
        for org in n['affiliations']:
            subject=ident('aff',n['id'],org)
            put(subject,RDF.type,V.Affiliation)
            put(subject,V.person,people[n['id']])
            put(subject,V.organization,institution(org))
            put(subject,V.status,'학맥 자료 기재·시점 미확인')
            put(subject,DC.source,URIRef(ROOT+'genealogy-library.json'))
assert len(R)==S['n']==len(A['rows'])-1
doc_indices={d[3]:i for i,d in enumerate(S['docs']) if d[3]}
pair_indices={(i,key) for i,key,_ in S['links']}
mapped={}
for edge in G['edges']:
    tid,key=edge['thesis_id'],edge['source']
    ix=doc_indices.get(tid)
    if ix is None:
        ix,=[i for i,k in pair_indices if k==key and
             norm(S['docs'][i][0])==norm(edge['title']) and
             S['docs'][i][1:3]==[edge['university'],edge['year']] and
             (i>=len(R) or norm(R[i]['author'])==norm(nodes[edge['target']]['name']))]
    assert (ix,key) in pair_indices
    assert mapped.setdefault(ix,edge['target'])==edge['target']
    t=ident('thesis',S['docs'][ix][3] or tid)
    rel=ident('supervision',tid,key)
    put(rel,RDF.type,V.Supervision)
    put(rel,V.advisor,people[key])
    put(t,URIRef('http://id.loc.gov/vocabulary/relators/ths'),people[key])
    put(rel,V.student,people[edge['target']])
    put(rel,V.thesis,t)
    put(rel,V.identityCheck,edge['student_identity']['status'])
    put(rel,DC.source,URIRef(ROOT+'genealogy-library.json'))
    put(t,V.sourceId,tid)
    put(t,DC.creator,people[edge['target']])
    if ix>=len(R):
        put(t,RDF.type,V.Thesis)
        put(t,DC.title,edge['title'])
        put(t,V.awardedBy,institution(edge['university']))
        put(t,V.year,Literal(edge['year'],datatype=XSD.gYear))
        put(t,V.inAtlas,False)
for k,label in enumerate(A['labels']):
    area=I['area-'+str(k)]
    put(area,RDF.type,SKOS.Concept)
    put(area,SKOS.prefLabel,Literal(label,lang="ko"))
    put(area,SKOS.inScheme,I.areas16)
put(I.areas16,RDF.type,SKOS.ConceptScheme)
put(I.areas16,DC.title,'학교별 연구 지도 16영역')
for ix,r in enumerate(R):
    assert r['id']==S['docs'][ix][3] and r['id']
    t=ident('thesis',r['id'])
    put(t,RDF.type,V.Thesis)
    put(t,V.inAtlas,True)
    put(t,DC.title,r['title'])
    put(t,V.sourceId,r['id'])
    if r['university'] not in ('','미상','None',None):
        put(t,V.awardedBy,institution(r['university']))
    if re.fullmatch('[0-9]{4}',str(r['year'])):put(t,V.year,Literal(r['year'],datatype=XSD.gYear))
    if ix not in mapped:
        author=ident('author',r['id'])
        put(author,RDF.type,FOAF.Person)
        put(author,FOAF.name,r['author'])
        put(t,DC.creator,author)
    if r.get('riss_url','').startswith('https://www.riss.kr/') and not re.search(r'[\s<>"]',r['riss_url']):
        put(t,RDFS.seeAlso,URIRef(r['riss_url']))
    k,strong,_=A['rows'][ix]
    assert 0<=k<16
    c=ident('assignment',r['id'])
    put(c,RDF.type,V.Classification)
    put(c,V.thesis,t)
    put(c,V.area,I['area-'+str(k)])
    put(c,V.tentative,not strong)
    put(c,V.basis,['본문','초록','제목'][M['points'][ix][3]])
    put(c,DC.source,URIRef(ROOT+'school-areas16.json'))

links=load('lineage-authorities')
assert len(links)==len({v[0] for v in links.values()})
theses=dict((str(i),s)for s,i in graph.subject_objects(V.sourceId))
for tid,book in load('lineage-books').items():
    if tid in theses:
        put(theses[tid],RDFS.seeAlso,NL[book])
for uid,(k,book,tid,live) in links.items():
    assert re.fullmatch('KAC[A-Z0-9]{9}',k)
    link=ident('authority',uid,k)
    put(link,RDF.type,V.AuthorityLink)
    put(link,V.person,people[uid])
    put(link,V.authority,NL[k])
    if uid in evidence:
        if 'workCheck' in evidence[uid]:put(link,DC.source,URIRef(evidence[uid]['workCheck']))
        assert k==evidence[uid]['kac']
        put(link,V.basis,('박사서지·' if book else '')+'전거 표목·소속 대학 및 학과·교수 직함')
        put(link,DC.source,URIRef(ROOT+'lineage-evidence.json'))
    elif k=='KAC202204959':
        put(link,V.basis,'한국학대학원 약력·김명순 문학전집 공편 기록·전거 표목')
        put(link,DC.source,URIRef('https://grad.aks.ac.kr/cms/usr/wap/selectAplctnDataList.do?menuNo=1010140000&siteAplctnId=professorUks'))
        put(link,DC.source,URIRef('https://www.yes24.com/product/goods/196268941'))
    else:
        put(link,V.basis,'박사서지·전거 표목' if book else '기존 인물 검수·전거 표목')
    put(link,V.status,'국중 RDF 표목 재대조' if live else '보관 전거 표목 대조')
    put(link,DC.source,URIRef(ROOT+'lineage-authorities.json'))
    put(NL[k],RDFS.seeAlso,URIRef('https://lod.nl.go.kr/data/'+k))
    if book:
        assert tid in nodes[uid]['thesis_ids'] and re.fullmatch('[A-Z0-9-]+',book)
        put(link,DC.source,NL[book])
        if tid in theses:
            put(theses[tid],RDFS.seeAlso,NL[book])
            assert (theses[tid],DC.creator,people[uid]) in graph
assert len(set(graph.subject_objects(URIRef('http://id.loc.gov/vocabulary/relators/ths'))))==len(G['edges'])
counts={key:len(set(graph.subjects(RDF.type,V[key]))) for key in
        ['Thesis','Supervision','Faculty','Affiliation','Classification','AuthorityLink']}
assert counts['Supervision']==len(pair_indices)==len(G['edges'])
assert counts['Thesis']==len(R)+1 and counts['Faculty']==G['summary']['faculty_nodes']
assert counts['Classification']==len(R) and len(mapped)==2236
for t in graph.subjects(RDF.type,V.Thesis):
    assert len(set(graph.objects(t,DC.creator)))==1
for filename,obj in [('lineage-schema',schema),('lineage',graph)]:
    ttl=obj.serialize(format='turtle').rstrip()+'\n'
    check=Graph().parse(data=ttl,format='turtle')
    assert len(obj)==len(check) and all(triple in check for triple in obj)
    (D/(filename+'.ttl')).write_text(ttl,encoding='utf8',newline='\n')
print(counts,len(graph))
