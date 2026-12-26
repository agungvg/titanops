#!/usr/bin/env python3
"""Render logo PNG, gallery stills and demo video frames from real engine replay data.
No browser on this VM, so visuals are drawn from replay.json (actual simulation output),
not mock numbers. Video assembled with ffmpeg by the caller / this script if available."""
import json, math, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INK=(11,18,32); PANEL=(17,26,46); LINE=(34,49,79); AMBER=(255,178,36)
TEAL=(45,212,167); RED=(255,77,94); BLUE=(77,163,255); TEXT=(238,243,251); MUTED=(147,164,192)

def font(size, bold=True):
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else
              "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
              "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"]:
        if os.path.exists(p): return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def mono(size):
    p="/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
    return ImageFont.truetype(p,size) if os.path.exists(p) else font(size)

def cylinder(d, cx, cy, r, color, fill):
    ry=int(r*0.34)
    d.rectangle([cx-r,cy-r*0.55,cx+r,cy+r*0.55], fill=fill)
    d.line([cx-r,cy-r*0.55,cx-r,cy+r*0.55], fill=color, width=max(3,r//14))
    d.line([cx+r,cy-r*0.55,cx+r,cy+r*0.55], fill=color, width=max(3,r//14))
    d.ellipse([cx-r,cy-r*0.55-ry,cx+r,cy-r*0.55+ry], fill=fill, outline=color, width=max(3,r//14))
    d.arc([cx-r,cy+r*0.55-ry,cx+r,cy+r*0.55+ry], 0, 180, fill=color, width=max(3,r//14))
    d.arc([cx-r,cy-ry,cx+r,cy+ry], 0, 180, fill=color, width=max(2,r//20))

def logo():
    S=1024; img=Image.new("RGB",(S,S),INK); d=ImageDraw.Draw(img)
    for x in range(0,S,64):
        for y in range(0,S,64): d.ellipse([x+30,y+30,x+36,y+36], fill=(28,42,71))
    d.rounded_rectangle([70,70,S-70,S-70], radius=150, outline=LINE, width=6)
    cylinder(d, S//2, 430, 230, AMBER, (19,35,63))
    # lightning bolt through the cylinder = the storm you survive
    bolt=[(545,215),(415,470),(505,470),(460,665),(640,395),(540,395),(610,215)]
    d.polygon(bolt, fill=AMBER, outline=(26,18,0))
    d.text((S//2,790),"TITANOPS",font=font(104),fill=TEXT,anchor="mm")
    d.text((S//2,880),"KEEP IT ALIVE",font=mono(44),fill=AMBER,anchor="mm")
    img.save(os.path.join(ROOT,"assets","logo.png"))
    print("assets/logo.png")

def frame(f, hist, W=1280, H=720, title=None):
    img=Image.new("RGB",(W,H),INK); d=ImageDraw.Draw(img)
    for x in range(0,W,44):
        for y in range(0,H,44): d.ellipse([x+20,y+20,x+24,y+24], fill=(24,36,61))
    d.rectangle([0,0,W,8], fill=AMBER)
    d.text((48,34),"TITANOPS",font=font(40),fill=TEXT)
    d.text((300,48),"CLAIM STORM · operator bot replay (seed 42)",font=mono(21),fill=MUTED)
    d.text((W-48,34),f"T-{max(0,90-f['tick']//2)}s",font=mono(34),fill=AMBER,anchor="ra")
    d.text((W-48,80),f"score {f['score']:,}",font=mono(24),fill=TEXT,anchor="ra")
    # cluster
    n=1+f["replicas"]; px,py=W//2,300
    pos=[(px,py)]
    for i in range(f["replicas"]):
        spread=min(0.72,0.24*f["replicas"])
        x=0.5 if f["replicas"]==1 else 0.5-spread/2+spread*(i/max(1,f["replicas"]-1))
        pos.append((int(W*x),545))
    for (x,y) in pos[1:]: d.line([px,py,x,y],fill=LINE,width=4)
    d.text((W//2,162),f"CLIENTS · {f['demand']:,} qps",font=mono(24),fill=MUTED,anchor="mm")
    # packets (deterministic pseudo-random from tick)
    for i in range(42):
        t=((i*37+f["tick"]*13)%100)/100; lane=((i*53)%100)/100
        sx=90+lane*(W-180)
        if t<0.55: k=t/0.55; x=sx+(px-sx)*k; y=175+(py-175)*k
        else:
            k=(t-0.55)/0.45; tx,ty=pos[1+(i%max(1,n-1))]
            x=px+(tx-px)*k; y=py+(ty-py)*k
        col=RED if f["demand"]>f["capacity"] and i%3==0 else TEAL
        d.ellipse([x-5,y-5,x+5,y+5],fill=col)
    for i,(x,y) in enumerate(pos):
        down = i==0 and f["nodeDown"]; r=86 if i==0 else 62
        cylinder(d,x,y,r, RED if down else (AMBER if i==0 else BLUE), (58,20,32) if down else (19,35,63))
        d.text((x,y+6),"DOWN" if down else ("PRIMARY" if i==0 else f"REPLICA {i}"),
               font=mono(21 if i==0 else 17),fill=(255,143,154) if down else TEXT,anchor="mm")
    # gauges left / right
    def gauge(x,y,label,val,frac,color):
        d.text((x,y),label,font=mono(19),fill=MUTED)
        d.text((x,y+28),val,font=font(38),fill=TEXT)
        d.rounded_rectangle([x,y+82,x+250,y+96],radius=7,fill=(22,35,61))
        d.rounded_rectangle([x,y+82,x+max(22,250*max(0,min(1,frac))),y+96],radius=6,fill=color)
    hc=TEAL if f["health"]>55 else (AMBER if f["health"]>28 else RED)
    gauge(48,190,"HEALTH",f"{f['health']:.0f}/100",f["health"]/100,hc)
    gauge(48,340,"BUDGET",f"${f['budget']}",f["budget"]/900,BLUE)
    gauge(W-298,190,"CAPACITY",f"{f['capacity']:,} qps",f["capacity"]/4200,TEAL)
    gauge(W-298,340,"P95 LATENCY",f"{f['latencyMs']} ms",min(1,f["latencyMs"]/900),
          RED if f["latencyMs"]>400 else AMBER)
    d.text((48,618),f"cache {f['cacheHit']*100:.0f}% · bloat {f['bloat']*100:.0f}% · "
           f"slow {f['slowQueries']} · index L{f['indexLevel']} · dropped {f['dropped']:,}",
           font=mono(21),fill=MUTED)
    # demand vs capacity chart strip
    if len(hist)>1:
        mx=max(max(p["demand"],p["capacity"]) for p in hist)*1.1
        for key,col in [("capacity",TEAL),("demand",AMBER)]:
            pts=[(48+i/179*(W-96), 706-(p[key]/mx)*40) for i,p in enumerate(hist)]
            d.line(pts,fill=col,width=3)
    # latest log line
    if f.get("log"):
        l=f["log"][0]; col=RED if l["kind"]=="incident" else TEAL
        d.rounded_rectangle([330,96,950,140],radius=10,fill=PANEL,outline=col,width=2)
        d.text((640,118),l["text"][:62],font=mono(19),fill=col,anchor="mm")
    if title:
        d.rectangle([0,0,W,H],fill=(11,18,32))
        d.rectangle([0,0,W,10],fill=AMBER)
        for i,(txt,sz,col) in enumerate(title):
            d.text((W//2,250+i*92),txt,font=font(sz),fill=col,anchor="mm")
    return img

def main():
    logo()
    replay=json.load(open(os.path.join(ROOT,"replay.json")))
    frames=replay["frames"]
    os.makedirs(os.path.join(ROOT,"assets","frames"),exist_ok=True)
    intro=[("KEEP IT ALIVE.",92,AMBER),("90 seconds. One database. A claim storm.",36,TEXT),
           ("TitanOps — playable DevOps for HackTitan",30,MUTED)]
    outro=[(replay["grade"],64,AMBER),(f"{replay['score']:,} points · operated, not abandoned",38,TEXT),
           ("Play it in your browser — no signup",32,MUTED)]
    seq=[]
    for _ in range(18): seq.append(frame(frames[0],frames[:1],title=intro))
    for i,f in enumerate(frames):
        if i%2==0: seq.append(frame(f,frames[:i+1]))
    for _ in range(22): seq.append(frame(frames[-1],frames,title=outro))
    for i,im in enumerate(seq):
        im.save(os.path.join(ROOT,"assets","frames",f"f{i:04d}.png"))
    # gallery stills: mid-storm + final
    mid=max(frames,key=lambda f:f["demand"])
    frame(mid,frames[:mid["tick"]]).save(os.path.join(ROOT,"assets","gallery-storm.png"))
    frame(frames[-1],frames).save(os.path.join(ROOT,"assets","gallery-final.png"))
    print(f"{len(seq)} video frames, gallery stills done")
    out=os.path.join(ROOT,"assets","demo.mp4")
    r=subprocess.run(["ffmpeg","-y","-framerate","10","-i",
        os.path.join(ROOT,"assets","frames","f%04d.png"),
        "-c:v","libx264","-pix_fmt","yuv420p","-r","30",out],
        capture_output=True,text=True)
    print("ffmpeg rc",r.returncode, out if r.returncode==0 else r.stderr[-500:])

if __name__=="__main__": main()
