"""Draw the home3d app icon (isometric floor plan) as SVG.

Usage: python3 tools/make_icon.py docs/icons/icon.svg [--maskable]
The icon is full-bleed (iOS/macOS apply their own rounded mask); --maskable shrinks
the drawing into the 80 % safe zone for Android/Chrome maskable icons.
"""
import math
import sys

out = sys.argv[1]
maskable = "--maskable" in sys.argv
S = 1024
k = 0.78 if maskable else 1.0   # drawing scale inside the safe zone

C30, S30 = math.cos(math.radians(30)), math.sin(math.radians(30))
U = 330 * k            # one plan unit in px
OX, OY = S / 2, S / 2 - 30 * k


def P(x, y, z=0.0):
    """plan (x, y in 0..1.4 / 0..1) + height z -> isometric screen point."""
    return (OX + (x - y) * C30 * U - 0.2 * C30 * U, OY + (x + y) * S30 * U - z * U - 0.6 * S30 * U)


def poly(pts, fill, stroke="none", sw=0, op=1):
    d = " ".join(f"{px:.1f},{py:.1f}" for px, py in pts)
    return f"<polygon points='{d}' fill='{fill}' stroke='{stroke}' stroke-width='{sw}' stroke-linejoin='round' opacity='{op}'/>"


W, D = 1.4, 1.0        # unit footprint (wide like the real 945 x 683)
HW = 0.34              # wall height
T = 0.045              # wall thickness

el = [f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {S} {S}' width='{S}' height='{S}'>",
      "<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'>"
      "<stop offset='0' stop-color='#3a7bd5'/><stop offset='1' stop-color='#1e3c72'/></linearGradient>"
      "<radialGradient id='glow' cx='0.5' cy='0.42' r='0.6'><stop offset='0' stop-color='#ffffff' stop-opacity='0.22'/>"
      "<stop offset='1' stop-color='#ffffff' stop-opacity='0'/></radialGradient></defs>",
      f"<rect width='{S}' height='{S}' fill='url(#bg)'/>",
      f"<rect width='{S}' height='{S}' fill='url(#glow)'/>"]

# soft shadow under the floor
el.append(poly([P(0.06, 0.08, -0.02), P(W + 0.08, 0.08, -0.02), P(W + 0.08, D + 0.1, -0.02), P(0.06, D + 0.1, -0.02)],
               "#0b1f44", op=0.35))

# floor slab (thickness)
f0 = [P(0, 0), P(W, 0), P(W, D), P(0, D)]
el.append(poly([P(W, 0), P(W, D), P(W, D, -0.05), P(W, 0, -0.05)], "#c9d6ea"))
el.append(poly([P(0, D), P(W, D), P(W, D, -0.05), P(0, D, -0.05)], "#aebfdc"))
el.append(poly(f0, "#f4f1ea"))

# rooms (pastel floors), plan layout echoes the unit: bedrooms top, living right, kitchen bottom
rooms = [((0.0, 0.0, 0.5, 0.45), "#e7dcf5"),   # bedroom 1
         ((0.5, 0.0, 0.9, 0.55), "#dccff0"),   # bedroom 2
         ((0.9, 0.0, 1.4, 0.55), "#fbe1d6"),   # living
         ((0.0, 0.45, 0.5, 1.0), "#d6e9f7"),   # bath / balcony
         ((0.5, 0.55, 0.9, 1.0), "#fff0cc"),   # kitchen
         ((0.9, 0.55, 1.4, 1.0), "#f8d6c8")]   # dining
for (x0, y0, x1, y1), c in rooms:
    el.append(poly([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], c))


def wall(x0, y0, x1, y1, h=HW, top="#ffffff", side="#e3e8f0", front="#cfd8e6"):
    """box wall along x or y, drawn back-to-front."""
    if abs(y1 - y0) < 1e-6:   # along x
        a, b = (x0, y0 - T / 2), (x1, y0 + T / 2)
    else:
        a, b = (x0 - T / 2, y0), (x0 + T / 2, y1)
    (ax, ay), (bx, by) = a, b
    out = []
    out.append(poly([P(bx, ay), P(bx, by), P(bx, by, h), P(bx, ay, h)], side))      # +x face
    out.append(poly([P(ax, by), P(bx, by), P(bx, by, h), P(ax, by, h)], front))     # +y face
    out.append(poly([P(ax, ay, h), P(bx, ay, h), P(bx, by, h), P(ax, by, h)], top))
    return out


# back exterior walls first (street side y=0 and left x=0), then interior, then nothing in front
for w in [wall(0, 0, W, 0), wall(0, 0, 0, D)]:
    el += w
for w in [wall(0.5, 0, 0.5, 0.55, 0.26), wall(0.9, 0, 0.9, 0.42, 0.26), wall(0, 0.45, 0.32, 0.45, 0.26),
          wall(0.5, 0.55, 0.78, 0.55, 0.26), wall(0.9, 0.55, 0.9, 1.0, 0.26)]:
    el += w

# window on the street-side wall (living room) and a sofa block for scale
wx0, wx1 = 1.0, 1.3
el.append(poly([P(wx0, -T / 2 + 0.001, 0.1), P(wx1, -T / 2 + 0.001, 0.1), P(wx1, T / 2, 0.1), P(wx0, T / 2, 0.1)], "#9cc8f5"))
el.append(poly([P(wx0, T / 2, 0.1), P(wx1, T / 2, 0.1), P(wx1, T / 2, 0.27), P(wx0, T / 2, 0.27)], "#8fc3f7"))
for (x0, y0, x1, y1, h, c) in [(1.0, 0.2, 1.32, 0.34, 0.08, "#ff9f68"), (0.62, 0.12, 0.84, 0.36, 0.06, "#b9a3e3")]:
    el.append(poly([P(x1, y0), P(x1, y1), P(x1, y1, h), P(x1, y0, h)], c, op=0.75))
    el.append(poly([P(x0, y1), P(x1, y1), P(x1, y1, h), P(x0, y1, h)], c, op=0.9))
    el.append(poly([P(x0, y0, h), P(x1, y0, h), P(x1, y1, h), P(x0, y1, h)], c))

# small "3D" badge
bx, by, r = S - 190 * k - (0 if not maskable else 60), 190 * k + (0 if not maskable else 60), 92 * k
el.append(f"<circle cx='{bx}' cy='{by}' r='{r}' fill='#ffffff' opacity='0.95'/>")
el.append(f"<text x='{bx}' y='{by + 34 * k}' font-family='-apple-system, Helvetica, Arial, sans-serif' font-size='{98 * k}' "
          f"font-weight='800' fill='#1e3c72' text-anchor='middle'>3D</text>")
el.append("</svg>")
open(out, "w", encoding="utf-8").write("\n".join(el))
print(out)
