import sys,glob,re,warnings,numpy as np,soundfile as sf
warnings.filterwarnings("ignore")
from faster_whisper import WhisperModel
m=WhisperModel("small",device="cpu",compute_type="int8",local_files_only=True)
def f0(x,sr):
    r=[]
    n=int(.04*sr)
    for i in range(0,len(x)-n,n//2):
        w=x[i:i+n]*np.hanning(n)
        if np.sqrt((w**2).mean())<.02: continue
        c=np.fft.irfft(abs(np.fft.rfft(w,4*n))**2); lo,hi=int(sr/500),int(sr/75)
        k=lo+c[lo:hi].argmax()
        if c[k]>.45*c[0]: r.append(sr/k)
    r=np.array(r); return (np.median(r),12*np.log2(np.percentile(r,90)/np.percentile(r,10))) if len(r)>4 else (0,0)
for f in sorted(sum((glob.glob(a) for a in sys.argv[1:]),[])):
    x,sr=sf.read(f); s,_=m.transcribe(f,language="en" if "ref_angel" not in f else "fr")
    p,r=f0(x,sr); print(f.split('\\')[-1].split('/')[-1],f"{len(x)/sr:.1f}s f0={p:.0f} range={r:.1f}st rms={20*np.log10(np.sqrt((x**2).mean())+1e-9):.0f}",' '.join(t.text.strip() for t in s))
