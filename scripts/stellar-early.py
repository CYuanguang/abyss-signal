"""Extract early solar-age MIST nodes from the same verified EEP source."""
import argparse, hashlib, json, tarfile
from pathlib import Path

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('archive',type=Path)
args=p.parse_args()
root=Path(__file__).resolve().parents[1]
compiled=json.loads((root/'data/stellar-nodes.json').read_text('utf-8'))
columns=compiled['metadata']['mistColumns']
name='MIST_v1.2_feh_p0.00_afe_p0.0_vvcrit0.0_EEPS'
with tarfile.open(args.archive,'r|xz') as archive:
    for member in archive:
        if member.name==name+'/00100M.track.eep':
            raw=archive.extractfile(member).read()
            break
    else:
        raise ValueError('The source track was not found')
assert hashlib.sha256(raw).hexdigest()==compiled['metadata']['mistMemberSHA256']
lines=raw.decode('ascii').splitlines()
header=next(x for x in lines if x.lstrip().startswith('#') and ' star_age ' in x)
indices=[header.lstrip('# ').split().index(k) for k in columns]
first_today=compiled['metadata']['firstEEP']
rows=[]
for line in lines:
    if not line.strip() or line.startswith('#'):continue
    if len(rows)==first_today:break
    items=line.split()
    rows.append([float(items[k]) for k in indices])
assert len(rows)==first_today and 0<rows[0][0]<1e7 and rows[-1][0]<=4.57e9
out={'firstEEP':1,'zamsEEP':202,'lastEEP':first_today,'source':compiled['metadata']['mistSource'],'rows':rows}
(root/'data/stellar-early.json').write_text(json.dumps(out,separators=(',',':')),'utf-8')
print(len(rows),rows[0][0],rows[201][0],rows[-1][0])
