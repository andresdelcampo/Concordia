"""Check takes with Whisper. args: corpus.json raw judged.json. Adds new takes: words heard, match, length, rms, pitch."""
import sys,glob,json,os,re,warnings,difflib,numpy as np,soundfile as sf
warnings.filterwarnings("ignore")
from faster_whisper import WhisperModel
corpus=json.load(open(sys.argv[1],encoding='utf8'));J=sys.argv[3]
seen=json.load(open(J,encoding='utf8')) if os.path.exists(J) else {}
m=WhisperModel("small",device="cpu",compute_type="int8",local_files_only=True)
names="Concordia, Tolwyn, Sparks, Hobbes, Spirit, Stingray, Jazz, Doomsday, Downtown, Shadow, Maverick, Gwynedd, Niven, Ghorah Khar, Pembroke, Tesla, Mistral, Aster, Kestrel, Seabird, Argo, Harrier, Caernarvon, Lark, Pelican, Mirage, Halo, Keel, Aurora, Alpha, Bravo, Gold."
num=dict(zip('0 1 2 3 4 5 6 7 11 15 19 23 27 31 35 36 39'.split(),'zero one two three four five six seven eleven fifteen nineteen twentythree twentyseven thirtyone thirtyfive thirtysix thirtynine'.split()))
num.update(zip('10 20 30 40 50 60 70 80 90 100'.split(),'ten twenty thirty forty fifty sixty seventy eighty ninety onehundred'.split()))
def norm(t):
    t=re.sub(r'(twenty|thirty)[- ](\w+)',r'\1\2',t.lower().replace('’',"'").replace('%',' percent'));t=re.sub(r'\d+',lambda x:num.get(x[0],x[0]),t)
    return re.sub(r'[^a-z]','',t)
for f in sorted(glob.glob(sys.argv[2]+'/*.wav')):
    k=os.path.basename(f)[:-4]
    if k in seen:continue
    try:x,sr=sf.read(f)
    except Exception:continue
    c=corpus[int(k.split('-')[0])]
    y=np.concatenate([np.zeros(sr//3),x,np.zeros(sr//2)]).astype('float32')
    y=np.interp(np.arange(0,len(y),sr/16000),np.arange(len(y)),y).astype('float32')
    s,_=m.transcribe(y,language='en',initial_prompt=names,condition_on_previous_text=False);h=' '.join(t.text.strip() for t in s)
    loud=np.abs(x)>.02;i=np.flatnonzero(loud);d=(i[-1]-i[0])/sr if len(i) else 0
    seen[k]={'heard':h,'match':round(difflib.SequenceMatcher(None,norm(c['say']),norm(h)).ratio(),3),'len':round(d,2),'rate':round(len(norm(c['say']))/max(d,.05),1),'rms':round(float(np.sqrt((x**2).mean())),4)}
    if len(seen)%40==0:json.dump(seen,open(J,'w',encoding='utf8'),ensure_ascii=False)
json.dump(seen,open(J,'w',encoding='utf8'),ensure_ascii=False);print(len(seen))

sys.stdout.flush();os._exit(0)
