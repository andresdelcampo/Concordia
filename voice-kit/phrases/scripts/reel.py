"""Join rendered phrases as voices.js does, for listening and checking. args: final out.wav"""
import sys,json,numpy as np,soundfile as sf
F=sys.argv[1];ix={(x['who'],x['text']):F+'/'+x['file'] for x in json.load(open(F+'/voices.json',encoding='utf8'))}
rd=lambda k:sf.read(ix[k])[0]
def comp(who,t):
    ends=[len(t)]+[i for i in range(len(t)-1,0,-1) if t[i]==' ']
    for e in ends:
        p=t[:e];k=(who,'+'+p.rstrip('.,?!'))
        if k not in ix:continue
        if e==len(t):return [(k,0)]
        r=comp(who,t[e+1:])
        if r:return [(k,.17 if p[-1] in '.?!' else .05)]+r
def join(who,t):
    x=np.concatenate([np.r_[rd(k),np.zeros(int(p*24000))] for k,p in comp(who,t)])
    if who in('Costa','Iqbal','Park','Shaw'):return x
    b=np.resize(rd(('','+bed')),len(x));return np.r_[rd(('','+open')),x+b,rd(('','+close'))]
L=[('Tolwyn','Resume relief operations in Pembroke.'),('Tolwyn','Proceed to Tesla. Their relief allocation takes priority.'),
('Shaw','Waiting for Hobbes, Spirit. Reserve the approach lane.'),('Park','Rendezvous complete. Holding near Kestrel.'),
('Mistral','Transfer complete. Mistral convoy jumping out. Thank you, Concordia.'),('Aster','Cargo received at Pelican Terminal. Thank you, Concordia.'),
('Kestrel','Concordia, our tender has lost its navigation fix. Request immediate escort.'),('Caernarvon Station','Mistral convoy secured at Caernarvon Station. Beginning transfer.'),('Pelican Terminal','Aster convoy secured at Pelican Terminal. Beginning transfer.'),
('Angel','Hobbes and Spirit, convoy escort. Hobbes prefers this assignment.'),('Major Edmond','Gwynedd. 4 ready on deck. Alpha on Contact check.'),
('Costa','Plotting an intercept with Seabird.'),('Iqbal','Routing power to deck operations.'),
('Hobbes','Spirit. You held your place beside me. I will remember that.'),('Jazz','Hobbes, that makes 3 together. See you on the Observation Deck.'),('Maverick','At Nav One. Beginning sweep.')]
if __name__=='__main__':
    out=[]
    for i,(w,t) in enumerate(L):
        x=join(w,t);sf.write(f'{F}/../join-{i:02d}.wav',x,24000);out+=[x,np.zeros(16800)]
    sf.write(sys.argv[2],np.concatenate(out),24000)
