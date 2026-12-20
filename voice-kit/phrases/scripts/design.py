"""Qwen3-TTS VoiceDesign in batches. jobs.json: [{out, instruct, text, n}]"""
import os, sys, time, json, pathlib
Q = r"D:\Models\Models-Voice\Qwen3-TTS"
os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1")
sys.path.insert(0, Q + r"\packages")
import torch, numpy as np, soundfile as sf
from qwen_tts import Qwen3TTSModel
jobs = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf8")); out = pathlib.Path(sys.argv[2]); out.mkdir(exist_ok=True)
t = time.time()
m = Qwen3TTSModel.from_pretrained(Q + r"\Qwen3-TTS-12Hz-1.7B-VoiceDesign", device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa")
st=m.model.speech_tokenizer;st.model.to("cpu",torch.float32);st.device=torch.device("cpu")
for j in jobs:
    n = j.get("n", 4)
    if (out / f"{j['out']}-{n-1}.wav").exists(): continue
    torch.manual_seed(j.get("seed", 90))
    a, sr = m.generate_voice_design(text=[j["text"]] * n, language=[j.get("lang", "English")] * n, instruct=[j["instruct"]] * n, max_new_tokens=160)
    for k, w in enumerate(a): sf.write(out / f"{j['out']}-{k}.wav", np.asarray(w).squeeze(), sr)
    print(j["out"], round(time.time() - t, 1), flush=True)
