# radio.sh in.wav out.wav [noise level]: key click, band-passed voice, static bed, squelch tail
d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"); n=${3:-.02}
e=$(awk "BEGIN{print $d+.12}"); t=$(awk "BEGIN{print $d+.42}")
ffmpeg -v error -y -i "$1" -f lavfi -t $t -i "anoisesrc=r=24000:a=1:c=pink:seed=7" -filter_complex "
[0:a]aresample=24000,silenceremove=start_periods=1:start_threshold=-45dB,acompressor=threshold=-26dB:ratio=8:attack=3:release=90:makeup=6,volume=2.2,asoftclip=type=tanh,highpass=f=380:p=2,highpass=f=300,lowpass=f=3100:p=2,lowpass=f=3400,equalizer=f=1700:t=q:w=1:g=5,adelay=120:all=1,apad=pad_dur=0.5[v];
[1:a]highpass=f=500,lowpass=f=4200,volume='if(lt(t,.035),.5,if(between(t,$e,$e+.13),.32,$n))':eval=frame[s];
[v][s]amix=inputs=2:duration=shortest:normalize=0,alimiter=limit=.85,loudnorm=I=-17:TP=-1.5" -ar 24000 -ac 1 "$2"
