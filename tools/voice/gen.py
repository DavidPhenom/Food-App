import json, re, sys, numpy as np, onnxruntime as ort, subprocess, os
vocab=json.load(open('kk/src/kokoro_onnx/config.json'))['vocab']
gold=json.load(open('misaki/misaki/data/us_gold.json')); silver=json.load(open('misaki/misaki/data/us_silver.json'))
V=np.load('voices.bin',allow_pickle=True)
S=ort.InferenceSession('kokoro.onnx',providers=['CPUExecutionProvider'])
OVR={'delivered':'dəlˈɪvəɹd','arrived':'ɐɹˈIvd','foodverse':'fˈudvɜɹs'}
def ph(w):
    w=w.lower()
    if w in OVR: return OVR[w]
    for d in (gold,silver):
        v=d.get(w)
        if v is None: continue
        if isinstance(v,dict): v=v.get('DEFAULT') or next(iter(v.values()))
        return v
    raise KeyError(w)
def phon(text):
    out=[]
    for tok in re.findall(r"[A-Za-z']+|[.,!?]",text):
        out.append(tok if tok in '.,!?' else ph(tok))
    return re.sub(r' ([.,!?])',r'\1',' '.join(out))
def synth(text,voice,speed=1.0):
    p=phon(text); ids=[vocab[c] for c in p if c in vocab]
    style=V[voice][len(ids)].astype(np.float32).reshape(1,256)
    a=S.run(None,{'tokens':np.array([[0]+ids+[0]],dtype=np.int64),'style':style,'speed':np.array([speed],dtype=np.float32)})[0].reshape(-1)
    return a
def trim(a,sr=24000):
    m=np.abs(a)>0.01; idx=np.where(m)[0]
    if not len(idx): return a
    return a[max(0,idx[0]-int(.02*sr)):idx[-1]+int(.12*sr)]
LINES=json.load(open('lines.json'))
VOICES={'female':sys.argv[1],'male':sys.argv[2]}
os.makedirs('out',exist_ok=True)
import wave
for g,vn in VOICES.items():
    for k,t in LINES.items():
        a=trim(synth(t,vn,1.0)); a=a/ max(1e-6,np.abs(a).max())*0.89
        w=wave.open(f'out/{g}_{k}.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes((a*32767).astype(np.int16).tobytes()); w.close()
        print(g,k,round(len(a)/24000,2),'s',phon(t)[:50])
