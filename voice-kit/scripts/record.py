"""Clone every line in a locked voice, n takes as one batch. jobs: [{id, ref, ref_text, text}]"""
import os, sys, time, json, pathlib
Q = r"D:\Models\Models-Voice\Qwen3-TTS"
os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1"); sys.path.insert(0, Q + r"\packages")
import torch, numpy as np, soundfile as sf
from qwen_tts import Qwen3TTSModel
jobs = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf8")); out = pathlib.Path(sys.argv[2]); out.mkdir(exist_ok=True)
lo, n = int(sys.argv[3]), int(sys.argv[4]); t = time.time()
m = Qwen3TTSModel.from_pretrained(Q + r"\Qwen3-TTS-12Hz-1.7B-Base", device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa")
cache = {}
for i, j in enumerate(jobs):
    if (out / f"{j['id']}-{lo+n-1}.wav").exists(): continue
    if j["ref"] not in cache: cache[j["ref"]] = m.create_voice_clone_prompt(ref_audio=j["ref"], ref_text=j["ref_text"])[0]
    torch.manual_seed(700 + lo)
    a, sr = m.generate_voice_clone(text=[j["text"]] * n, language=["English"] * n, voice_clone_prompt=[cache[j["ref"]]] * n, max_new_tokens=120)
    for k, w in enumerate(a): sf.write(out / f"{j['id']}-{lo+k}.wav", np.asarray(w).squeeze(), sr)
    print(i + 1, len(jobs), j["id"], round(time.time() - t, 1), flush=True)
print("finished", flush=True)
