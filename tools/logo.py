#!/usr/bin/env python3
"""Draws Terra Nova's logo: a glass with purple sand running through it, melting into the Earth behind it.
Needs Pillow and numpy.

    python tools/logo.py OUTFOLDER

The sand is the timer's own (web/img/sand.webp) and so is the shape of the glass (web/hourglass.js), without the
frame and closed at both ends. The Earth is from NASA's Blue Marble.
"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
here = os.path.dirname(os.path.abspath(__file__))
S = 1024
R = [.04, .047, .0576, .0724, .0911, .1133, .1382, .1647, .192, .2193, .246, .2719, .2964, .3192, .3404, .3597, .3774, .3935, .4079, .4207, .4321, .4421, .4507, .4577, .4627, .466, .4679, .4688, .4692, .4689, .4676, .4646, .4593, .4516, .4416, .4294, .4152, .3992, .3818, .3636, .345]
step = lambda a, b, x: (lambda q: q*q*(3-2*q))(np.clip((x-a)/(b-a), 0, 1))
blur = lambda m, r: np.asarray(Image.fromarray((np.clip(m, 0, 1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255

def draw(tall=.93, wide=1.16, sand_light=1.0, rim=1.0, fade=.5):
    """tall and wide: how far the glass is stretched, 1 being the Earth's own radius. fade: how far it melts into the Earth."""
    e = Image.open(os.path.join(here, "logo", "earth.webp")).convert("RGBA"); e = e.crop(e.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox())
    n = int(S*.985); pic = Image.new("RGBA", (S, S)); pic.alpha_composite(e.resize((n, n), Image.LANCZOS), ((S-n)//2,)*2)
    base = np.asarray(pic).astype(np.float32)/255; rgb, alpha = base[..., :3].copy(), base[..., 3]
    v, u = np.mgrid[0:S, 0:S].astype(np.float32); v, u = (v+.5)/S*2-1, (u+.5)/S*2-1
    z, x = -v/(tall*.985), u/(tall*.985*wide); a = np.abs(z)
    w = np.interp(a, np.linspace(0, 1, 41), R); w = np.where(a > .80, w*np.sqrt(np.clip(1-(np.maximum(a-.80, 0)/.20)**2.6, 0, 1)), w)   # closed and round at the ends
    # how deep inside the glass, measured straight to its wall
    gy = np.gradient(w, axis=0)*S/2*(tall*.985); d = (w-np.abs(x))*wide/np.sqrt(1+np.minimum(np.abs(gy)*wide/(tall), 9)**2); d = np.where((a < 1) & (w > 0), d, -1)
    inside = step(-.002, .003, d); k = 2/S
    # clouds stay a little in front of it, and night falls over it as it does over the Earth
    light = rgb.mean(-1); grey = 1-(rgb.max(-1)-rgb.min(-1))/np.maximum(rgb.max(-1), .05); cloud = blur(step(.50, .85, light)*step(.45, .8, grey), S*.0022)
    dusk = 1-.42*step(.15, .85, u*.80+v*.60); ends = step(.55, 1.0, a)
    over = lambda c, m: rgb.__setitem__(slice(None), rgb*(1-m[..., None])+np.array(c, np.float32)*m[..., None] if np.ndim(c) == 1 else rgb*(1-m[..., None])+c*m[..., None])
    # shade behind it, so that it stands off from the clouds
    over([.01, .02, .06], np.maximum(blur(inside, S*.028)*.34, inside*.30))
    # the sand: above, with a hollow where it sinks, running down, and in a heap
    t = Image.open(os.path.join(here, "..", "web", "img", "sand.webp")).convert("RGBA"); W, H = t.size; t = np.asarray(t).astype(np.float32)/255
    px, py = np.clip((W/2+x*.97*H/2.56).astype(int), 0, W-1), np.clip((H/2-np.clip(z, -.985, .985)*H/2.56).astype(int), 0, H-1); grain = t[py, px, :3]
    heap, high = -.40, .47; slope = .42*(np.sqrt(x*x+.004)-.0632); hollow = high-.05*(1-np.clip(x/.47, -1, 1)**2)
    in_ = step(.010, .016, d); up = step(-.003, .003, hollow-z)*(z > 0); low = step(-.003, .003, heap-slope-z)*(z < 0); thread = step(.0125, .008, np.abs(x))*(z <= .02)*(z > heap-.01)
    sand = np.clip(np.maximum(up, low)*in_+thread*.9, 0, 1)
    round_ = .62+.55*np.sqrt(np.clip(1-(x/np.maximum(w, .02))**2, 0, 1))-.16*x/np.maximum(w, .02)          # it's round, lit from the left
    c = np.clip(grain*1.50*sand_light, 0, 1); c = np.clip((c-c.mean(-1, keepdims=True))*1.22+c.mean(-1, keepdims=True), 0, 1)*round_[..., None]
    crest = np.exp(-np.abs(hollow-z)/.010)*up+np.exp(-np.abs(heap-slope-z)/.010)*low; c = c+crest[..., None]*np.array([.42, .32, .55], np.float32)
    glow = blur(sand, S*.03); rgb[:] = 1-(1-rgb)*(1-glow[..., None]*np.array([.16, .06, .34], np.float32))
    m = sand*(1-fade*(.44+.16*ends))*(1-fade*cloud*(.18+.42*ends)); over(np.clip(c*dusk[..., None], 0, 1), m)
    # the glass: thick and bright where one looks along its wall, with the window's light on it
    wall = (np.exp(-np.abs(d-.012)/.0055)*.80+np.exp(-np.maximum(d, 0)/.030)*.34)*inside
    s = x/np.maximum(w, .02); body = step(.10, .34, a)*(1-step(.80, .93, a))
    shine = np.exp(-((s+.70)/.055)**2)*body*.62+np.exp(-((s+.56)/.022)**2)*body*.24+np.exp(-((s-.76)/.035)**2)*body*.26
    cap = np.exp(-((a-.925)/.012)**2)*np.exp(-(x/.17)**2)*.22
    over([.90, .95, 1.0], np.clip((wall+shine+cap)*rim*(.45+.55*dusk)*(1-fade*.30*ends)*(1-fade*cloud*.22), 0, .92)*inside)
    return Image.fromarray((np.clip(np.dstack([rgb, alpha]), 0, 1)*255+.5).astype(np.uint8), "RGBA")

full, mid, small = draw(), draw(wide=1.22, sand_light=1.15, rim=1.15, fade=.35), draw(wide=1.32, sand_light=1.35, rim=1.35, fade=.15)
fit = lambda m, n: m.resize((n, n), Image.LANCZOS)
pics = {n: fit(full, n) for n in (1024, 512, 256, 128)}
pics.update({n: fit(mid, n).filter(ImageFilter.UnsharpMask(.6, 60, 0)) for n in (64, 48)}); pics.update({n: fit(small, n).filter(ImageFilter.UnsharpMask(.6, 90, 0)) for n in (32, 24, 16)})
for n, m in pics.items(): m.save(os.path.join(out, f"Terra Nova {n}.png"))
pics[256].save(os.path.join(out, "terranova.ico"), sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)], append_images=[pics[n] for n in (16, 24, 32, 48, 64, 128)])
bg = Image.new("RGB", (1500, 1060), (7, 7, 9)); bg.paste(pics[1024], (10, 18), pics[1024]); y = 30
for n in (256, 128, 64, 48, 32, 24, 16): bg.paste(pics[n], (1100, y), pics[n]); y += n+24
light = Image.new("RGB", (110, 400), (235, 238, 244)); y = 20
for n in (64, 48, 32, 24, 16): light.paste(pics[n], (20, y), pics[n]); y += n+20
bg.paste(light, (1380, 330)); bg.save(os.path.join(out, "preview.png"))
