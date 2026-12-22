import struct, glob, uuid, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from schema import schema
FIXED={'int':4,'bit':1,'datetime':8,'uniqueidentifier':16,'bigint':8,'decimal':19,'smallint':2,'tinyint':1,'datetime2':8}
def read_table(base, table, cols):
    files=sorted(glob.glob(f'{base}/Data/dbo.{table}/*.BCP'))
    for f in files:
        b=open(f,'rb').read(); p=0; n=len(b)
        while p<n:
            row={}
            for c in cols:
                t=c['type']
                if t in ('nvarchar','varchar','varbinary','nchar'):
                    if c['max']:
                        ln=struct.unpack_from('<q',b,p)[0]; p+=8
                    else:
                        ln=struct.unpack_from('<H',b,p)[0]; p+=2
                        if ln==0xFFFF: ln=-1
                    if ln<0: row[c['name']]=None; continue
                    raw=b[p:p+ln]; p+=ln
                    row[c['name']]=raw.decode('utf-16-le') if t.startswith('n') else raw
                else:
                    size=FIXED[t]
                    if c['null'] or t in ('bit','uniqueidentifier'):
                        ln=b[p]; p+=1
                        if ln==0xFF: row[c['name']]=None; continue
                        size=ln
                    raw=b[p:p+size]; p+=size
                    if t=='int': v=struct.unpack('<i',raw)[0]
                    elif t=='bigint': v=struct.unpack('<q',raw)[0]
                    elif t=='bit': v=raw[0]
                    elif t=='uniqueidentifier': v=str(uuid.UUID(bytes_le=raw))
                    else: v=raw
                    row[c['name']]=v
            yield row
def load(base, table):
    s=schema(f'{base}/model.xml',[table])[table]
    return list(read_table(base, table, s))
if __name__=='__main__':
    rows=load(sys.argv[1], sys.argv[2]); print(len(rows)); print(rows[:3])
