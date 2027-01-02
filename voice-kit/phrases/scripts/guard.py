"""Record with perform.py without taking the PC down. args: PYTHON corpus.json voices.json outdir pass [engine]
PYTHON is VoiceStudio's python.exe; run this script itself with any other Python (standard library only).
One speaker and at most 24 lines per process, so the model and its memory are released between steps.
A step is stopped when free memory gets low, no take arrives in time, or the process never starts.
The first such stop ends the whole run. Finished takes stay, and the next run continues from there."""
import json, os, pathlib, subprocess, sys, threading, time
LINES=24
# Free memory in GB to start a step, and to go on with one. The second pair counts the page file.
START,GOON=(32,32),(16,16)
LAUNCH,LOAD,TAKE=60,300,180  # seconds to start, until the first take, and between takes


def free():
    if os.name!='nt':
        m=dict(x.split(':') for x in open('/proc/meminfo'));gb=lambda k:int(m[k].split()[0])/2**20
        return gb('MemAvailable'),gb('MemAvailable')+gb('SwapFree')
    import ctypes
    class Status(ctypes.Structure):
        _fields_=[('size',ctypes.c_ulong),('load',ctypes.c_ulong)]+[(n,ctypes.c_ulonglong) for n in ('ram','ramfree','commit','commitfree','virtual','virtualfree','extended')]
    s=Status();s.size=ctypes.sizeof(s)
    if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(s)):raise ctypes.WinError()
    return s.ramfree/2**30,s.commitfree/2**30


def low(need):
    now=free()
    return now if any(a<b for a,b in zip(now,need)) else None


def main():
    python,corpus,voices,out,k=sys.argv[1:6];engine=sys.argv[6] if len(sys.argv)>6 else 'qwen'
    out=pathlib.Path(out);out.mkdir(parents=True,exist_ok=True);book=open(out/'guard.log','a',encoding='utf8')
    def log(*a):
        line=' '.join([time.strftime('%H:%M:%S'),*map(str,a)]);print(line,flush=True)
        # Written through to the disk: a freeze must not take the log with it.
        book.write(line+'\n');book.flush();os.fsync(book.fileno())
    lines,cast=json.load(open(corpus,encoding='utf8')),json.load(open(voices,encoding='utf8'))
    def missing(who):return [i for i,c in enumerate(lines) if c['who']==who and not (out/f'{i:03d}-{k}.wav').exists()]
    def step(who):
        before=missing(who);todo=min(LINES,len(before))
        short=low(START)
        if short:return 'memory too low to start: %.1f GB free, %.1f with page file'%short
        log(who,todo,'lines, free %.1f / %.1f GB'%free())
        child=[];name=who.replace(' ','-')
        def launch():
            with open(out/f'{name}.log','a',encoding='utf8') as o:
                child.append(subprocess.Popen([python,str(pathlib.Path(__file__).with_name('perform.py')),corpus,voices,str(out),k,str(none),engine],stdin=subprocess.DEVNULL,stdout=o,stderr=o,env={**os.environ,'WHO':who,'LINES':str(LINES)}))
        # A virus scanner can hold a program while it starts, so the clock must not wait for it.
        threading.Thread(target=launch,daemon=True).start()
        began=news=time.time();left=len(before);least=free()
        while True:
            time.sleep(1);now=time.time();least=tuple(map(min,least,free()))
            if not child:
                if now-began>LAUNCH:return 'the recorder did not start within %d s'%LAUNCH
                continue
            p=child[0];code=p.poll()
            if code is not None:
                log(who,'lowest free %.1f / %.1f GB'%least)
                if code:return f'the recorder ended with code {code}, see {name}.log'
                return None if len(missing(who))==len(before)-todo else 'takes are missing although the recorder finished'
            count=len(missing(who))
            if count<left:left,news=count,now
            short=low(GOON);why=None
            if short:why='memory low: %.1f GB free, %.1f with page file'%short
            elif now-news>(LOAD if left==len(before) else TAKE):why='no new take for %d s'%(now-news)
            if why:
                # Only our own process and its children.
                if os.name=='nt':subprocess.Popen(['taskkill','/PID',str(p.pid),'/T','/F'],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
                else:p.kill()
                try:p.wait(20)
                except subprocess.TimeoutExpired:why+=f', and process {p.pid} did not end'
                return why
    none=out/'none.json';none.write_text('[]')
    for who,v in cast.items():
        if v['engine']!=engine:continue
        while missing(who):
            why=step(who)
            if why:
                log('STOPPED at',who+':',why)
                # Leave at once, even if the launching thread still hangs.
                os._exit(3)
            log(who,'step done')
            time.sleep(5)
    log('finished')


main()
