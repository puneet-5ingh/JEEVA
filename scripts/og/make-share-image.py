import math, random, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, S = 1200, 630, 2           # output size, supersample factor
OUT = sys.argv[1]
FR = 24                          # frames per loop
random.seed(7)

def font(path, size, weight):
    f = ImageFont.truetype(path, size * S)
    try: f.set_variation_by_axes([weight])
    except Exception: pass
    return f

corm = lambda s, w=500: font(f"{__import__('os').environ['HOME']}/ogw/corm.woff2", s, w)
cormi = lambda s, w=400: font(f"{__import__('os').environ['HOME']}/ogw/corm-i.woff2", s, w)
inst = lambda s, w=500: font(f"{__import__('os').environ['HOME']}/ogw/inst.woff2", s, w)

def spaced(draw, xy, text, f, fill, tracking):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=f, fill=fill)
        x += draw.textlength(ch, font=f) + tracking * S
    return x

def spaced_width(draw, text, f, tracking):
    return sum(draw.textlength(c, font=f) for c in text) + tracking * S * (len(text) - 1)

# ---------- static background (text, frame, glow) ----------
def background():
    img = Image.new("RGB", (W * S, H * S), (10, 10, 10))
    d = ImageDraw.Draw(img)
    # hairline frame
    m = 26 * S
    d.rectangle((m, m, W * S - m, H * S - m), outline=(58, 58, 58), width=S)
    # corner ticks
    for (x, y, sx, sy) in [(m, m, 1, 1), (W * S - m, m, -1, 1), (m, H * S - m, 1, -1), (W * S - m, H * S - m, -1, -1)]:
        d.line((x, y, x + sx * 34 * S, y), fill=(190, 190, 190), width=S * 2)
        d.line((x, y, x, y + sy * 34 * S), fill=(190, 190, 190), width=S * 2)
    L = 84 * S
    # eyebrow
    d.line((L, 104 * S, L + 46 * S, 104 * S), fill=(200, 200, 200), width=S)
    spaced(d, (L + 60 * S, 95 * S), "THE CURATED MARKETPLACE  ·  INDIA", inst(14, 600), (205, 205, 205), 4.2)
    # wordmark + promise
    spaced(d, (L - 5 * S, 118 * S), "JEEVA", corm(132, 500), (245, 245, 245), 16)
    d.text((L, 282 * S), "Many sellers. One trusted store.", font=cormi(38, 400), fill=(222, 222, 222))
    # category chips: what you can actually shop here
    rows = [["Fashion", "Electronics", "Home & Living"], ["Beauty", "Bags & Luggage", "Jewellery"]]
    f = inst(15, 500)
    y = 350 * S
    for row in rows:
        x = L
        for label in row:
            w = d.textlength(label, font=f) + 34 * S
            d.rounded_rectangle((x, y, x + w, y + 38 * S), radius=19 * S, outline=(96, 96, 96), width=S, fill=(18, 18, 18))
            d.text((x + 17 * S, y + 9 * S), label, font=f, fill=(236, 236, 236))
            x += w + 10 * S
        y += 48 * S
    # rule + trust line + address
    d.line((L, 466 * S, L + 470 * S, 466 * S), fill=(70, 70, 70), width=S)
    tx = L
    for i, part in enumerate(["VERIFIED SELLERS", "CASH ON DELIVERY", "EASY RETURNS"]):
        if i: 
            d.ellipse((tx + 8 * S, 496 * S, tx + 13 * S, 501 * S), fill=(30, 123, 79) if i == 1 else (120, 120, 120))
            tx += 22 * S
        tx = spaced(d, (tx, 489 * S), part, inst(13, 600), (170, 170, 170), 2.6) + 6 * S
    spaced(d, (L, 528 * S), "THE-JEEVA.IN", inst(15, 600), (245, 245, 245), 5)
    return img

# ---------- chrome sphere sprite (the tube is built from these) ----------
def sphere(r):
    size = r * 2 + 2
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = im.load()
    for y in range(size):
        for x in range(size):
            dx, dy = (x - r) / r, (y - r) / r
            q = dx * dx + dy * dy
            if q > 1: continue
            nz = math.sqrt(1 - q)
            # chrome: sky above the horizon, dark band, floor reflection below
            ry = dy * 0.9 - 0.15 * nz
            if ry < -0.05: base = 150 + 105 * min(1, -ry * 1.4) ** 0.7
            elif ry < 0.22: base = 26 + 30 * (ry + 0.05) / 0.27
            else: base = 60 + 120 * min(1, (ry - 0.22) / 0.65)
            # key light, top-left
            lx, ly, lz = -0.45, -0.6, 0.66
            spec = 0
            rim = (1 - nz) ** 3 * 60
            v = max(0, min(255, base * (0.55 + 0.45 * nz) + spec * 230 + rim))
            a = 255 if q < 0.92 else int(255 * (1 - (q - 0.92) / 0.08))
            px[x, y] = (int(v), int(v), int(min(255, v * 1.02)), a)
    return im

R = 27 * S
SPR = sphere(R)
SPR_DARK = {}
def sprite(shade):
    k = round(shade, 2)
    if k not in SPR_DARK:
        s = SPR.copy()
        r, g, b, a = s.split()
        f = lambda c: c.point(lambda v: int(v * k))
        SPR_DARK[k] = Image.merge("RGBA", (f(r), f(g), f(b), a))
    return SPR_DARK[k]

def lemniscate(n=1600, a=178):
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        den = 1 + math.sin(t) ** 2
        pts.append((a * math.cos(t) / den, a * math.sin(t) * math.cos(t) / den, i))
    return pts

PTS = lemniscate()

def mark(img, theta):
    cx, cy = 940 * S, 318 * S
    tilt = math.radians(-12)
    items = []
    for x, y, i in PTS:
        # small crossing lift so the two loops pass over and under, like a real ribbon
        t = 2 * math.pi * i / len(PTS)
        z0 = 22 * math.sin(t)
        X = x * math.cos(theta) + z0 * math.sin(theta)
        Z = -x * math.sin(theta) + z0 * math.cos(theta)
        Yr = y * math.cos(tilt) - Z * math.sin(tilt) * 0.25
        items.append((Z, X, Yr))
    items.sort(key=lambda p: p[0])
    for Z, X, Y in items:
        shade = 0.82 + 0.18 * (Z + 180) / 360
        sp = sprite(max(0.45, min(1.0, shade)))
        img.paste(sp, (int(cx + X * S - R), int(cy + Y * S - R)), sp)

# ---------- sparkles ----------
def star(d, x, y, r, col, alpha):
    if alpha <= 0.02 or r < 1: return
    c = tuple(int(10 + (v - 10) * alpha) for v in col)
    w = max(1, int(r * 0.22))
    d.polygon([(x, y - r), (x + w, y - w), (x + r, y), (x + w, y + w), (x, y + r), (x - w, y + w), (x - r, y), (x - w, y - w)], fill=c)

STARS = []
for k in range(16):
    ang = random.uniform(0, 2 * math.pi)
    dist = random.uniform(215, 270)
    STARS.append(dict(x=940 + math.cos(ang) * dist * 0.92, y=318 + math.sin(ang) * dist * 0.70, ph=random.random(), size=random.uniform(6, 13),
                      col=random.choice([(232, 200, 120), (236, 236, 240), (236, 236, 240)])))

def sparkles(img, f):
    d = ImageDraw.Draw(img)
    for s in STARS:
        p = (f / FR + s["ph"]) % 1
        a = max(0, math.sin(p * math.pi)) ** 2
        if f == 0: a = max(a, 0.35 if s["ph"] > 0.5 else 0.8)   # first frame shows a full, settled sky
        star(d, s["x"] * S, s["y"] * S, s["size"] * S * (0.55 + 0.45 * a), s["col"], a)

bg = background()
frames = []
for f in range(FR):
    # clockwise spin with ease: lingers face-on, turns quickly through edge-on
    u = f / FR
    theta = 2 * math.pi * (u - math.sin(2 * math.pi * u) / (2 * math.pi) * 0.9)
    im = bg.copy()
    mark(im, theta)
    sparkles(im, f)
    frames.append(im.resize((W, H), Image.LANCZOS))

frames[0].save(OUT.replace(".gif", ".png"), optimize=True)
# one shared grey palette keeps the GIF small and steady (no colour flicker)
pal_src = Image.new("RGB", (W, H * 2)); pal_src.paste(frames[0], (0, 0)); pal_src.paste(frames[FR // 4], (0, H))
pal = pal_src.quantize(colors=72, method=Image.MEDIANCUT)
q = [fr.quantize(palette=pal, dither=Image.Dither.NONE) for fr in frames]
q[0].save(OUT, save_all=True, append_images=q[1:], duration=[900] + [80] * (FR - 1), loop=0, optimize=True, disposal=1)
print("done")
