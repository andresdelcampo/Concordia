"""Voice similarity between an anchor clip and candidates. args: spec.json {name:[anchor,[candidates]]}"""
import os, sys, json
Q = r"D:\Models\Models-Voice\Qwen3-TTS"
os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1"); sys.path.insert(0, Q + r"\packages")
import torch
from qwen_tts import Qwen3TTSModel
m = Qwen3TTSModel.from_pretrained(Q + r"\Qwen3-TTS-12Hz-1.7B-Base", device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa")
emb = lambda f: m.create_voice_clone_prompt(ref_audio=f, x_vector_only_mode=True)[0].ref_spk_embedding.float().flatten()
for n, (a, c) in json.load(open(sys.argv[1])).items():
    e = emb(a); print(n, {f.split("/")[-1]: round(torch.cosine_similarity(e, emb(f), 0).item(), 3) for f in c}, flush=True)
