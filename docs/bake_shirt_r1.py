"""Bake a cylindrical normal map and relative profiles from the shown pose JSON."""
import base64
import json
import math
import sys

with open(sys.argv[1]) as f:
    pose = json.load(f)
shirt = pose['shirt']
p = shirt['pos']
lo, hi = min(v[1] for v in p), max(v[1] for v in p)
centre = (min(v[2] for v in p) + max(v[2] for v in p)) / 2
width, height = 64, 48
bins = [[[0., 0., 0., 0.] for x in range(width)] for y in range(height)]
for tri in shirt['tri']:
    if isinstance(tri, list):
        a, b, c = (p[i] for i in tri)
    else:
        raise ValueError('expected triangle indices')
    u = [b[k]-a[k] for k in range(3)]
    v = [c[k]-a[k] for k in range(3)]
    n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]
    x, y, z = [(a[k]+b[k]+c[k])/3 for k in range(3)]
    angle = math.atan2(x, z-centre)
    col = int((angle/(2*math.pi) % 1)*width) % width
    row = min(height-1, max(0, int((y-lo)/(hi-lo)*height)))
    # Orient consistently outwards, including the double-sided collar edge.
    if n[0]*math.sin(angle)+n[2]*math.cos(angle) < 0:
        n = [-t for t in n]
    q = bins[row][col]
    for k in range(3):
        q[k] += n[k]
    q[3] += 1

def average(y, x, radius):
    total = [0., 0., 0.]
    for dy in range(-radius, radius+1):
        for dx in range(-radius, radius+1):
            q = bins[max(0, min(height-1, y+dy))][(x+dx) % width]
            for k in range(3):
                total[k] += q[k]
    length = math.hypot(*total)
    return [t/length for t in total] if length else None

pixels = bytearray()
for y in range(height):
    for x in range(width):
        fine, coarse = average(y, x, 1), average(y, x, 4)
        angle = 2*math.pi*(x+.5)/width
        tangent = [math.cos(angle), 0, -math.sin(angle)]
        if fine and coarse:
            dx = sum((fine[k]-coarse[k])*tangent[k] for k in range(3))
            dy = fine[1]-coarse[1]
        else:
            dx = dy = 0
        pixels.extend(round(127.5+127.5*max(-1, min(1, t))) for t in (dx, dy))
profile = []
for i in range(17):
    y = lo+(hi-lo)*i/16
    q = [v for v in p if abs(v[1]-y) <= (hi-lo)/32]
    profile.append(max(abs(v[0]) for v in q) if q else 0)
scale = profile[5]
profile = [round(x/scale, 4) for x in profile]
neck = pose['neck']['pos']
bottom, top = min(v[1] for v in neck), max(v[1] for v in neck)
neckprofile = []
for i in range(9):
    q = [v for v in neck if abs(v[1]-(bottom+(top-bottom)*i/8)) <= (top-bottom)/16]
    neckprofile.append(max(abs(v[0]) for v in q))
neckprofile = [round(x/neckprofile[-1], 4) for x in neckprofile]
print('// Frozen shown pose-0 relative profiles and RG tangent normal residuals.')
print('export const shirtProfile='+json.dumps(profile)+';')
print('export const neckProfile='+json.dumps(neckprofile)+';')
mid=(min(v[0] for v in p)+max(v[0] for v in p))/2
pockets=pose['details'][7]['pos']+pose['details'][13]['pos']
px=[abs(v[0]-mid) for v in pockets]
py=[v[1] for v in pockets]
pocket=[min(px)/scale,max(px)/scale,(min(py)-lo)/(hi-lo),(max(py)-lo)/(hi-lo)]
print('export const pocketProfile='+json.dumps([round(v,4) for v in pocket])+';')
print('export const normalRG='+json.dumps(base64.b64encode(pixels).decode())+';')
# The neckline strip has matching columns at the upper fold and turned edge.
# Normalise each meridian by lateral span and fall, independent of rig units.
leaf = pose['details'][5]['pos']
fold, edge = leaf[:33], leaf[-65:-32]
def section(points):
    x0 = points[-1][0]
    half = max(abs(q[0]-x0) for q in points)
    z0 = points[15][2]
    depth = points[0][2]-z0
    drop = points[-1][1]-points[0][1]
    return [[round((points[i][0]-x0)/half, 4), round((points[i][1]-points[0][1])/drop, 4),
             round((points[i][2]-z0)/depth, 4)] for i in [0,1,3,6,10,15,18,22,26,29,32]]
print('export const foldProfile='+json.dumps(section(fold))+';')
print('export const leafProfile='+json.dumps(section(edge))+';')
