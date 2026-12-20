"""Design one voice per character, then perform each line several times. Offline."""
import os, sys, json, time, pathlib
R = r"D:\Models\Models-Voice\VoiceStudio"
os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1",
                  HF_HUB_CACHE=R + r"\runtimes\VoiceStudio\models")
sys.path.insert(0, R + r"\resources")
import torch, numpy as np, soundfile as sf
from omnivoice.models.omnivoice import OmniVoice

out = pathlib.Path(sys.argv[1]); out.mkdir(exist_ok=True)
snap = pathlib.Path(R) / "runtimes/VoiceStudio/models/models--k2-fsa--OmniVoice"
path = snap / "snapshots" / "c5fdb5ccb189668d56333f77ba2629f4cd7535f4"
print(path, torch.cuda.is_available(), flush=True)
t = time.time()
m = OmniVoice.from_pretrained(str(path), device_map="cuda", dtype=torch.float16)
print("loaded", round(time.time() - t, 1), flush=True)


def arr(a):
    a = a.detach().float().cpu().numpy() if hasattr(a, "detach") else np.asarray(a)
    return a.squeeze()
sr = m.sampling_rate
EN = "All hands, this is not a drill! Enemy fighters are closing fast! Get those pilots to their ships, now!"
FR = "Attention, tous les pilotes! L'ennemi approche, vite, à vos chasseurs! Je ne perdrai personne aujourd'hui!"
MAY = "I'm hit! I'm hit! She's coming apart on me! Somebody get him off my tail, I can't shake him!"
cast = {
 "edmondA": ("English", "female, middle-aged, low pitch", EN), "edmondB": ("English", "female, middle-aged, low pitch, british accent", EN),
 "sparksA": ("English", "female, young adult, moderate pitch", EN), "sparksB": ("English", "female, young adult, low pitch", EN),
 "pilotA": ("English", "male, young adult, low pitch", MAY), "pilotB": ("English", "male, middle-aged, moderate pitch", MAY), "pilotC": ("French", "male, young adult, low pitch", FR),
}
meta = {}
for who, (lang, ins, text) in cast.items():
    for k in range(8):
        torch.manual_seed(2000 + k)
        sf.write(out / f"ref_{who}_{k}.wav", arr(m.generate(text=text, language=lang, instruct=ins)[0]), sr)
    meta[who] = text
    print(who, round(time.time() - t, 1), flush=True)
(out / "meta.json").write_text(json.dumps(meta))
