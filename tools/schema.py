import sys, xml.etree.ElementTree as ET, json
ns={'d':'http://schemas.microsoft.com/sqlserver/dac/Serialization/2012/02'}
def schema(path, tables):
    root=ET.parse(path).getroot()
    out={}
    for el in root.iter('{%s}Element'%ns['d']):
        if el.get('Type')!='SqlTable': continue
        name=el.get('Name').split('.')[-1].strip('[]')
        if name not in tables: continue
        cols=[]
        for rel in el.findall('d:Relationship',ns):
            if rel.get('Name')!='Columns': continue
            for c in rel.findall('d:Entry/d:Element',ns):
                cname=c.get('Name').split('.')[-1].strip('[]')
                props={p.get('Name'):p.get('Value') for p in c.findall('d:Property',ns)}
                ts=c.find(".//d:Element[@Type='SqlTypeSpecifier']",ns)
                tprops={p.get('Name'):p.get('Value') for p in ts.findall('d:Property',ns)} if ts is not None else {}
                tref=ts.find(".//d:References",ns).get('Name').strip('[]') if ts is not None else '?'
                cols.append(dict(name=cname,type=tref,null=props.get('IsNullable')!='False',max=tprops.get('IsMax')=='True',len=tprops.get('Length'),prec=tprops.get('Precision'),scale=tprops.get('Scale'),computed=c.get('Type')))
        out[name]=cols
    return out
if __name__=='__main__':
    s=schema(sys.argv[1], sys.argv[2].split(','))
    for t,c in s.items(): print(t,[f"{x['name']}:{x['type']}{'(max)' if x['max'] else ''}{'?' if x['null'] else ''}{'' if x['computed']=='SqlSimpleColumn' else '['+x['computed']+']'}" for x in c])
