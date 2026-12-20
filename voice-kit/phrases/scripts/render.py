"""Pick the best take of each phrase, apply the radio or bridge sound and write voices.json for pack-voices.py --add.
args: corpus.json raw judged.json outdir. The levels match the 101 lines already in Voices.bin."""
import sys,json,subprocess,collections,pathlib,numpy as np,soundfile as sf
C,RAW,J,OUT=sys.argv[1],pathlib.Path(sys.argv[2]),json.load(open(sys.argv[3],encoding='utf8')),pathlib.Path(sys.argv[4]);OUT.mkdir(exist_ok=True)
corpus=json.load(open(C,encoding='utf8'));SR=24000;DRY={'Costa','Iqbal','Park','Shaw'}
VOICE="acompressor=threshold=-26dB:ratio=8:attack=3:release=90:makeup=6,volume=2.2,asoftclip=type=tanh,highpass=f=380:p=2,highpass=f=300,lowpass=f=3100:p=2,lowpass=f=3400,equalizer=f=1700:t=q:w=1:g=5"
def ff(x,af):
    r=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar','24000','-ac','1','-i','-','-af',af,'-f','f32le','-ar','24000','-ac','1','-'],input=x.astype('f4').tobytes(),capture_output=True,check=True)
    return np.frombuffer(r.stdout,'f4').copy()
def env(x):f=x[:len(x)//240*240].reshape(-1,240);return np.sqrt((f**2).mean(1)+1e-12)
def trim(x,th=.03):
    e=env(x);i=np.flatnonzero(e>th*e.max());a,b=max(0,i[0]*240-480),min(len(x),i[-1]*240+1440);y=x[a:b].copy()
    n=min(240,len(y)//4);y[:n]*=np.linspace(0,1,n);y[-2*n:]*=np.linspace(1,0,2*n);return y
def level(x,db):
    e=env(x);v=e[e>.25*np.percentile(e,95)];x=x*10**(db/20)/np.sqrt((v**2).mean());p=abs(x).max();return np.tanh(x/.85)*.85 if p>.85 else x
by=collections.defaultdict(list)
for k,v in J.items():by[int(k[:3])].append((k,v))
rates=collections.defaultdict(list)
for i,l in by.items():
    for k,v in l:
        if v['match']>=.9:rates[corpus[i]['who']].append(v['rate'])
def score(i,v):
    r=np.median(rates[corpus[i]['who']] or [13]);return v['match']-.12*abs(np.log(max(v['rate'],.1)/r))-(.3 if v['rms']<.01 else 0)
t=np.random.default_rng(7).standard_normal(SR*4)
n=ff(t*.1,'lowpass=f=1500,highpass=f=500,lowpass=f=4200');n=n[SR:];n/=np.sqrt((n**2).mean());g=lambda d:10**(d/20)
op=n[:2880]*g(-59);op[:840]=n[:840]*g(-30);cl=n[SR:SR+7200]*g(-59);cl[:3120]=n[SR:SR+3120]*g(-35)
bed=n[SR:SR*2]*g(-59)
def mark(x):
    # The last word must begin 4.0 s into the finished line, 0.12 s of it key click.
    e=env(x)>.06*env(x).max();runs=[];st=None
    for i,v in enumerate(e):
        if v and st is None:st=i
        if not v and st is not None:runs.append([st,i]);st=None
    if st is not None:runs.append([st,len(e)])
    m=[runs[0]]
    for r in runs[1:]:
        if r[0]-m[-1][1]<9:m[-1][1]=r[1]
        else:m.append(r)
    assert len(m)==5,m
    # A brisker link call, then even beats of 0.62 s up to the mark.
    cut=lambda r:x[max(0,r[0]*240-480):r[1]*240+720]
    out=np.zeros(int(4.6*SR),'f4')
    for at,y in zip([0,2.0,2.62,3.24,3.86],[ff(cut(m[0]),'atempo=1.1')]+[cut(r) for r in m[1:]]):
        a=max(0,int(at*SR)-(480 if at else 0));y=y[:len(out)-a];k=min(240,len(y)//4);y=y.copy();y[:k]*=np.linspace(0,1,k);y[-k:]*=np.linspace(1,0,k);out[a:a+len(y)]+=y
    return trim(out,.01)
index=[];weak=[]
for i,c in enumerate(corpus):
    if not by[i]:weak.append((i,'no take'));continue
    k,v=max(by[i],key=lambda t:score(i,t[1]))
    if score(i,v)<.8:weak.append((i,c['who'],c['say'],v))
    x,sr=sf.read(RAW/(k+'.wav'));assert sr==SR
    x=trim(x)
    if c['who']=='Hobbes':x=ff(x,'asetrate=24000*0.74,aresample=24000,atempo=1.22')
    x=level(ff(x,'highpass=f=70') if c['who'] in DRY else trim(ff(x,VOICE)),-17.5 if c['who'] in DRY else -16)
    if c.get('whole'):
        if c['text'].startswith('ALS'):x=mark(x)
        if c['who'] not in DRY:x=np.r_[op,x+np.resize(bed,len(x)),cl]
    sf.write(OUT/f'{i:03d}.wav',x,SR);index.append({'who':c['who'],'text':c['text'] if c.get('whole') else '+'+c['text'].rstrip('.,?!'),'file':f'{i:03d}.wav','take':k})
for name,x in [('open',op),('bed',bed),('close',cl)]:
    sf.write(OUT/(name+'.wav'),x,SR);index.append({'who':'','text':'+'+name,'file':name+'.wav'})
json.dump(index,open(OUT/'voices.json','w',encoding='utf8'),ensure_ascii=False,indent=1)
json.dump(sorted(w[0] for w in weak),open(OUT/'weak.json','w'))
print(len(index),'rendered',len(weak),'weak');[print(w) for w in weak[:70]]
