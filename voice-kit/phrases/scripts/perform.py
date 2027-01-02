"""Perform the corpus in the locked voices, one take per line and pass. args: corpus.json voices.json outdir pass [done.json]
Qwen voices in batches; 'engine':'omni' voices with OmniVoice. Skips lines already accepted in done.json.
On the PC, start it through guard.py, which sets WHO (one speaker per run) and LINES (most lines per run)."""
import os, sys, time, json, pathlib
Q=r"D:\Models\Models-Voice\Qwen3-TTS"; R=r"D:\Models\Models-Voice\VoiceStudio"
corpus,voices,out,k=json.load(open(sys.argv[1],encoding='utf8')),json.load(open(sys.argv[2],encoding='utf8')),pathlib.Path(sys.argv[3]),int(sys.argv[4])
done=set(json.load(open(sys.argv[5]))) if len(sys.argv)>5 else set()
engine=sys.argv[6] if len(sys.argv)>6 else 'qwen'
os.environ.update(HF_HUB_OFFLINE="1",TRANSFORMERS_OFFLINE="1")
if engine=='omni':os.environ["HF_HUB_CACHE"]=R+r"\runtimes\VoiceStudio\models";sys.path.insert(0,R+r"\resources")
else:sys.path.insert(0,Q+r"\packages")
import torch,numpy as np,soundfile as sf
jobs={}
for i,c in enumerate(corpus):
    v=voices.get(c['who'])
    if v and v['engine']==engine and str(i) not in done and not (out/f"{i:03d}-{k}.wav").exists():jobs.setdefault(c['who'],[]).append((i,c['say']))
if os.environ.get('WHO'):jobs={w:x for w,x in jobs.items() if w==os.environ['WHO']}
if os.environ.get('LINES'):jobs={w:x[:int(os.environ['LINES'])] for w,x in jobs.items()}
if not jobs:sys.exit(print('finished',flush=True))
t=time.time()
if engine=='qwen':
    from qwen_tts import Qwen3TTSModel
    m=Qwen3TTSModel.from_pretrained(Q+r"\Qwen3-TTS-12Hz-1.7B-Base",device_map="cuda:0",dtype=torch.bfloat16,attn_implementation="sdpa")
    # This card compiles a kernel for every new clip length, so decode on the CPU.
    st=m.model.speech_tokenizer;st_cpu=lambda:(st.model.to("cpu",torch.float32),setattr(st,"device",torch.device("cpu")))
else:
    from omnivoice.models.omnivoice import OmniVoice
    m=OmniVoice.from_pretrained(R+r"\runtimes\VoiceStudio\models\models--k2-fsa--OmniVoice\snapshots\c5fdb5ccb189668d56333f77ba2629f4cd7535f4",device_map="cuda",dtype=torch.float16)
# Reference paths in voices.json are relative to that file.
home=pathlib.Path(sys.argv[2]).resolve().parent
prompts={w:m.create_voice_clone_prompt(ref_audio=str(home/voices[w]['ref']),ref_text=voices[w]['ref_text']) for w in jobs}
if engine=='qwen':st_cpu()
print('loaded',round(time.time()-t,1),flush=True)
for who,lines in jobs.items():
    v=voices[who];lines.sort(key=lambda x:len(x[1]));n=v.get('batch',8)
    p=prompts[who]
    if engine=='qwen':p=p[0]
    for b in range(0,len(lines),n):
        part=lines[b:b+n];texts=[x[1] for x in part];seed=7000+97*k+b
        torch.manual_seed(seed)
        if engine=='qwen':
            a,sr=m.generate_voice_clone(text=texts,language=["English"]*len(part),voice_clone_prompt=[p]*len(part),max_new_tokens=max(30,int(max(map(len,texts))*1.6)+20))
        else:a,sr=m.generate(text=texts,language=["English"]*len(part),voice_clone_prompt=[p]*len(part)),m.sampling_rate
        for (i,_),w in zip(part,a):
            w=w.detach().float().cpu().numpy() if hasattr(w,'detach') else np.asarray(w)
            sf.write(out/f"{i:03d}-{k}.wav",w.squeeze(),sr)
        print(who,b+len(part),len(lines),round(time.time()-t,1),flush=True)
print('finished',flush=True)
