# Rough-coat pass for the two sculpted dogs.
#   blender --background --factory-startup --python tools/blender/dog_coat.py -- <in dir with *-sculpt-v3.glb> <out dir>
# The loose one-triangle hairs of v3 (white needles) go. A smooth skin with fine directional shading carries
# strand-fur cards lying along the coat; each card is part of the mesh it moves with (no extra draw call) and
# takes its strands from the alpha texture drawn in docs/dog_looks.js. The skin maps to that texture's solid
# strip. Cards carry the surface normal, so they light like the coat under them. Names and origins are kept.
# Coordinates here are Blender's: x forward, y sideways, z up, centimetres.
import bpy, sys, math, random
from mathutils import Vector, Matrix, noise, kdtree

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
# Triangles per dog. v3 drew 17,088 / 17,608 with the runtime fins that these cards replace; 578 of the
# totals below are the harness, hidden until the leash.
BUDGET = {'maji': 18900, 'sara': 19400}
V = Vector

def smooth(a, b, v):
    t = min(1.0, max(0.0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)

def mix(a, b, t):
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))

class Shell:
    def __init__(s, verts, cols, faces):
        s.v, s.c, s.f, s.n = verts, cols, faces, None
    def normals(s):
        n = [V((0, 0, 0)) for _ in s.v]
        for f in s.f:
            a, b, c = (s.v[i] for i in f)
            fn = (b - a).cross(c - a)
            for i in f:
                n[i] += fn
        s.n = [x.normalized() if x.length > 1e-9 else V((0, 0, 1)) for x in n]
        return s.n
    def span(s):
        lo = V([min(p[i] for p in s.v) for i in range(3)])
        hi = V([max(p[i] for p in s.v) for i in range(3)])
        return lo, hi
    def mean(s):
        return tuple(sum(c[i] for c in s.c) / len(s.c) for i in range(3))

def read(obj):
    me = obj.data
    attr = me.color_attributes[0]
    me.calc_loop_triangles()
    weld, pos, acc, remap = {}, [], [], []
    colour_of = {}
    for li, loop in enumerate(me.loops):
        vi = loop.vertex_index
        d = attr.data[li if attr.domain == 'CORNER' else vi].color
        colour_of.setdefault(vi, []).append((d[0], d[1], d[2]))
    for i, v in enumerate(me.vertices):
        key = tuple(round(x * 500) for x in v.co)
        if key not in weld:
            weld[key] = len(pos)
            pos.append(v.co.copy())
            acc.append([])
        remap.append(weld[key])
        acc[weld[key]] += colour_of.get(i, [])
    cols = [tuple(sum(c[i] for c in a) / len(a) for i in range(3)) if a else (1, 1, 1) for a in acc]
    faces, corners = [], []
    for t in me.loop_triangles:
        f = [remap[i] for i in t.vertices]
        if len(set(f)) == 3:
            faces.append(f)
            corners.append([tuple(attr.data[l if attr.domain == 'CORNER' else me.loops[l].vertex_index].color[:3])
                            for l in t.loops])
    parent = list(range(len(pos)))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for a, b, c in faces:
        parent[find(b)] = find(a)
        parent[find(c)] = find(a)
    groups = {}
    for f, cc in zip(faces, corners):
        groups.setdefault(find(f[0]), []).append((f, cc))
    shells = []
    for fs in groups.values():
        ids = sorted({i for f, _ in fs for i in f})
        m = {v: n for n, v in enumerate(ids)}
        shell = Shell([pos[i] for i in ids], [cols[i] for i in ids], [[m[i] for i in f] for f, _ in fs])
        shell.hard = [[(pos[i], c) for i, c in zip(f, cc)] for f, cc in fs]
        shells.append(shell)
    shells.sort(key=lambda s: -len(s.f))
    return shells

def hard_edged(s):
    """The same piece with its own corner colours, so a harness keeps its webbing and trim apart."""
    v, c, f, seen = [], [], [], {}
    for face in s.hard:
        out = []
        for p, col in face:
            key = (tuple(p), tuple(round(x, 4) for x in col))
            if key not in seen:
                seen[key] = len(v)
                v.append(p.copy())
                c.append(col)
            out.append(seen[key])
        f.append(out)
    return Shell(v, c, f)

def subdivide(s):
    """Each triangle into four; the new edge points lie on the curve the two end normals describe."""
    n = s.normals()
    mids = {}
    def mid(a, b):
        k = (a, b) if a < b else (b, a)
        if k not in mids:
            p, q = s.v[a], s.v[b]
            m = (p + q) * .5
            bend = ((m - n[a] * (m - p).dot(n[a])) + (m - n[b] * (m - q).dot(n[b]))) * .5
            mids[k] = len(s.v)
            s.v.append(m.lerp(bend, .75))
            s.c.append(mix(s.c[a], s.c[b], .5))
        return mids[k]
    out = []
    for a, b, c in s.f:
        ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
        out += [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]
    s.f = out
    s.n = None
    return s

def decimate(s, target):
    if len(s.f) <= target:
        return s
    me = bpy.data.meshes.new('tmp')
    me.from_pydata(s.v, [], s.f)
    a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(s.c):
        a.data[i].color = (*c, 1)
    ob = bpy.data.objects.new('tmp', me)
    bpy.context.collection.objects.link(ob)
    mod = ob.modifiers.new('d', 'DECIMATE')
    mod.ratio = target / len(s.f)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    m2 = ev.to_mesh()
    m2.calc_loop_triangles()
    att = m2.color_attributes[0]
    v = [x.co.copy() for x in m2.vertices]
    c = [tuple(att.data[i].color[:3]) for i in range(len(v))]
    f = [list(t.vertices) for t in m2.loop_triangles]
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return Shell(v, c, f)

def flow_at(part, p, n):
    """The way the hair lies: back along the body, down the legs and chest, up the tail to its tip."""
    if part == 'tail':
        f = V((.25, 0, 1))
    elif 'hip' in part:
        f = V((-.25, 0, -1))
    elif part == 'head':
        f = V((-1, 0, -.35)) if p.x < 12 else V((.15, 0, -1))
    else:
        chest = smooth(6, 16, p.x)
        f = V((-1, 0, -.4)).lerp(V((-.25, 0, -1)), chest)
    f = f - n * f.dot(n)
    return f.normalized() if f.length > 1e-4 else V((0, 0, -1))

def relief(part, s, origin, keep):
    """Fine streaks along the lie of the hair: barely any relief, a soft change of shade."""
    n = s.normals()
    for i, p in enumerate(s.v):
        w = p + origin
        f = flow_at(part, p, n[i])
        side = n[i].cross(f)
        k = noise.noise(V((w.dot(f) * .28, w.dot(side) * 1.6, w.dot(n[i]) * .5)))
        s.v[i] = p + n[i] * k * .1 * keep(w)
        shade = 1 + .09 * min(0.0, k) + .03 * max(0.0, k)
        r, g, b = s.c[i]
        s.c[i] = (min(1, r * shade), min(1, g * shade), min(1, b * shade))
    s.n = None

def surface_samples(shells, weight, count, rng, spacing):
    """count points spread over the shells by area times weight, none closer together than spacing."""
    tris, acc, total = [], [], 0.0
    for part_origin, s in shells:
        n = s.normals()
        for f in s.f:
            a, b, c = (s.v[i] for i in f)
            area = (b - a).cross(c - a).length * .5
            mid = (a + b + c) / 3 + part_origin
            fn = (n[f[0]] + n[f[1]] + n[f[2]]).normalized()
            w = area * weight(mid, fn)
            if w > 0:
                total += w
                acc.append(total)
                tris.append((s, f))
    import bisect
    out, cells = [], {}
    tries = 0
    while len(out) < count and tries < count * 60:
        tries += 1
        s, f = tris[bisect.bisect_left(acc, rng.random() * total)]
        u = math.sqrt(rng.random())
        v = rng.random() * u
        wa, wb, wc = 1 - u, u - v, v
        p = s.v[f[0]] * wa + s.v[f[1]] * wb + s.v[f[2]] * wc
        key = tuple(int(math.floor(x / spacing)) for x in p)
        near = False
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    for q in cells.get((key[0] + dx, key[1] + dy, key[2] + dz), []):
                        if (q - p).length < spacing:
                            near = True
        if near:
            continue
        cells.setdefault(key, []).append(p)
        nn = (s.n[f[0]] * wa + s.n[f[1]] * wb + s.n[f[2]] * wc).normalized()
        col = tuple(s.c[f[0]][i] * wa + s.c[f[1]][i] * wb + s.c[f[2]][i] * wc for i in range(3))
        out.append((p, nn, col))
    return out

# The atlas: four tufts across 0..0.75 of u; u = .9 is solid. There v says what the vertex is, for the
# shader in docs/dog_looks.js: skin with the lie head to tail, skin with the lie downward, harness, hair.
ALONG, DOWN, HARNESS, HAIR = (.9, .125), (.9, .375), (.9, .625), (.9, .875)

class Cards:
    """Hair lying on the coat. Every vertex takes the skin's normal and colour under the root, so only the
    edges of the strands show against it."""
    def __init__(s):
        s.v, s.c, s.f, s.nn, s.uv = [], [], [], [], []
    def _put(s, points, n, col, tip, uvs, tris):
        base = len(s.v)
        s.v += points
        s.c += [col] * (len(points) - tip[0]) + [tip[1]] * tip[0]
        s.nn += [n] * len(points)
        s.uv += uvs
        for t in tris:
            a, b, c = (points[i] for i in t)
            if (b - a).cross(c - a).dot(n) < 0:
                t = [t[0], t[2], t[1]]
            s.f.append([base + i for i in t])
    def add(s, p, n, flow, col, length, width, lift, rng, floor=None):
        """Two quads carrying a tuft of the atlas."""
        f = (flow + V((rng.uniform(-.2, .2), rng.uniform(-.2, .2), rng.uniform(-.15, .15)))).normalized()
        side = n.cross(f)
        if side.length < 1e-4:
            side = f.orthogonal()
        side.normalize()
        length *= rng.uniform(.75, 1.25)
        tone = rng.uniform(.94, 1.06)
        u = rng.randrange(4) * .1875
        points, uvs = [], []
        for k, (along, up, wide) in enumerate(((0, .03, 1.0), (.55, lift, 1.0), (1, lift * 1.15, .85))):
            q = p + f * length * along + n * (up * length if k else up)
            for e, du in ((-1, .004), (1, .184)):
                c = q + side * e * width * wide * .5
                if floor is not None and c.z < floor:
                    c.z = floor
                points.append(c)
                uvs.append((u + du, along * .996 + .002))
        s._put(points, n, col, (2, tuple(min(1, x * tone) for x in col)), uvs,
               ([0, 1, 3], [0, 3, 2], [2, 3, 5], [2, 5, 4]))
    def strand(s, p, n, d, col, length, width, lift, rng):
        """One pointed hair that stands clear of the skin and hangs a little at its end."""
        side = d.cross(n)
        if side.length < 1e-4:
            side = d.orthogonal()
        side.normalize()
        root = p + n * .03
        m = root + d * length * .5 + n * length * lift
        end = root + d * length + n * length * lift * .9 - V((0, 0, .08 * length))
        s._put([root - side * width * .5, root + side * width * .5, m - side * width * .34, m + side * width * .34, end],
               n, col, (1, tuple(min(1, x * rng.uniform(.95, 1.06)) for x in col)), [HAIR] * 5,
               ([0, 1, 3], [0, 3, 2], [2, 3, 4]))
    def clump(s, p, n, d, col, length, rng, lift=.12, width=.3):
        """Three hairs from nearly one root: lengths differ by 40 %, directions by 20 degrees."""
        for i in range(3):
            turn = Matrix.Rotation(math.radians(rng.uniform(-20, 20)), 3, n)
            dd = turn @ d
            q = p + V((rng.uniform(-.25, .25), rng.uniform(-.25, .25), rng.uniform(-.2, .2)))
            s.strand(q, n, dd.normalized(), col, length * rng.uniform(.6, 1.4), width * rng.uniform(.8, 1.15), lift, rng)

def build(obj, shells, kinds, cards):
    verts, cols, faces, normals, uvs = [], [], [], [], []
    for s, kind in zip(shells, kinds):
        base = len(verts)
        n = s.normals()
        verts += s.v
        cols += s.c
        normals += n
        uvs += [kind] * len(s.v)
        faces += [[base + i for i in f] for f in s.f]
    base = len(verts)
    verts += cards.v
    cols += cards.c
    normals += cards.nn
    uvs += cards.uv
    faces += [[base + i for i in f] for f in cards.f]
    old = obj.data
    me = bpy.data.meshes.new(obj.name)
    me.from_pydata(verts, [], faces)
    assert len(me.polygons) == len(faces)
    a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(cols):
        a.data[i].color = (*c, 1)
    me.color_attributes.active_color = a
    # Blender's v runs the other way from the file's.
    layer = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices:
            u, v = uvs[me.loops[li].vertex_index]
            layer.data[li].uv = (u, 1 - v)
    for p in me.polygons:
        p.use_smooth = True
    me.normals_split_custom_set_from_vertices([tuple(n) for n in normals])
    for m in old.materials:
        me.materials.append(m)
    name = old.name
    obj.data = me
    bpy.data.meshes.remove(old)
    me.name = name
    return len(faces)

PARTS = ['body', 'head', 'tail', 'front-near-hip', 'front-far-hip', 'rear-near-hip', 'rear-far-hip']

class Skin:
    """Nearest point, normal and colour on some shells, in dog space."""
    def __init__(s, pairs):
        s.items = []
        for origin, shell in pairs:
            n = shell.normals()
            s.items += [(p + origin, n[i], shell.c[i]) for i, p in enumerate(shell.v)]
        s.tree = kdtree.KDTree(len(s.items))
        for i, (p, _, _) in enumerate(s.items):
            s.tree.insert(p, i)
        s.tree.balance()
    def near(s, q):
        _, i, d = s.tree.find(q)
        return s.items[i] + (d,)

def shape_leg(name, s):
    """A straight column of an even thickness under the coat, and a wide foot. The sole stays where it was."""
    bins = {}
    for p in s.v:
        bins.setdefault(int(math.floor(p.z)), []).append(p.copy())
    def ring(z):
        pts = [q for k in (-1, 0, 1) for q in bins.get(int(math.floor(z)) + k, [])]
        c = V((sum(q.x for q in pts) / len(pts), sum(q.y for q in pts) / len(pts), z))
        return c, sum(math.hypot(q.x - c.x, q.y - c.y) for q in pts) / len(pts)
    top, low = ring(-3), ring(-12.5)
    foot = [p for p in s.v if p.z < -14]
    fx, fy = sum(p.x for p in foot) / len(foot), sum(p.y for p in foot) / len(foot)
    rings = {}
    for i, p in enumerate(s.v):
        if -13 < p.z < -2:
            t = (-3 - p.z) / 9.5
            t = min(1, max(0, t))
            c, r = rings.setdefault(int(p.z * 2), ring(p.z))
            if name.startswith('front'):
                line = top[0].lerp(low[0], t)
            else:
                line = c
            want = max(1.55, top[1] + (low[1] - top[1]) * t)
            dx, dy = p.x - c.x, p.y - c.y
            d = math.hypot(dx, dy)
            if d > .2:
                w = smooth(-13, -11, p.z) * (1 - smooth(-4, -2, p.z))
                nd = d + (want - d) * .75 * w
                q = V((line.x + dx / d * nd, line.y + dy / d * nd, p.z))
                s.v[i] = p.lerp(q, w)
        elif p.z <= -13:
            w = 1 - smooth(-14.5, -13, p.z)
            s.v[i] = V((fx + (p.x - fx) * (1 + .14 * w), fy + (p.y - fy) * (1 + .2 * w), p.z))
    s.n = None

def run(who):
    sara = who == 'sara'
    rng = random.Random(77 if sara else 41)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/{who}-sculpt-v3.glb')
    objs = {name: bpy.data.objects[name] for name in PARTS}
    origin = {name: objs[name].matrix_world.translation.copy() for name in PARTS}
    data = {name: read(objs[name]) for name in PARTS}
    for name in PARTS:
        data[name] = [s for s in data[name] if len(s.f) > 2]
    eye_z = 6.93 if sara else 5.15
    mouth = .1 if sara else -1.6
    tan_hair = (.40, .215, .105) if sara else (.66, .43, .24)

    def tanness(c):
        r, g, b = c
        return 0 if r < .2 or g >= r else smooth(.1, .32, 1 - b / r)

    def warm(s):
        """莎拉's patches are a warm tan brown in the photos."""
        if sara:
            for i, c in enumerate(s.c):
                t = tanness(c)
                if t:
                    s.c[i] = mix(c, tan_hair, .6 * t)

    # ---- body: smooth skin, the harness pieces exactly as they were.
    body = data['body'][0]
    harness = [hard_edged(s) for s in data['body'][1:]]
    tree = kdtree.KDTree(sum(len(s.v) for s in harness))
    i = 0
    for s in harness:
        for p in s.v:
            tree.insert(p, i)
            i += 1
    tree.balance()
    def free(w):
        return smooth(.5, 2.2, tree.find(w)[2])
    warm(body)
    subdivide(body)
    body = decimate(body, 2200)
    relief('body', body, origin['body'], free)
    # Decimating drew the flanks in; put them back where a hand holding her expects them.
    n = body.normals()
    body.v = [p + n[i] * .3 * free(p + origin['body']) * smooth(.3, .8, abs(n[i].y)) for i, p in enumerate(body.v)]

    # ---- tail
    tail = data['tail'][0]
    warm(tail)
    subdivide(tail)
    relief('tail', tail, origin['tail'], lambda w: 1.0)
    if sara:
        # Brown spots at the root and half way up, on top and on one side.
        for i, p in enumerate(tail.v):
            k = noise.noise(p * .8) * 1.1
            for centre, size in ((V((-.6, 0, 1.2)), 2.7), (V((-1.2, 1.0, 7.2)), 2.3)):
                t = 1 - smooth(size * .6, size, (p - centre).length + k)
                if t:
                    tail.c[i] = mix(tail.c[i], tan_hair, t)

    # ---- legs
    legs = {}
    for name in PARTS[3:]:
        s = data[name][0]
        warm(s)
        subdivide(s)
        shape_leg(name, s)
        s = decimate(s, 800)
        relief(name, s, origin[name], lambda w: smooth(2.5, 6, w.z))
        if name.startswith('front'):
            # A full forearm: a hand holding her on his lap rests against it.
            n = s.normals()
            s.v = [p + n[i] * .45 * smooth(3, 6, (p + origin[name]).z) for i, p in enumerate(s.v)]
        legs[name] = s

    # ---- head: no thin plates or shards (every 12 and 18 triangle piece), a shorter, broader muzzle,
    # a slighter lower jaw, a rounder skull and smaller ears folded high.
    head = [s for s in data['head'] if len(s.f) not in (12, 18)]
    skin = head[0]
    ears = [s for s in head if len(s.f) in (126, 162)]
    warm(skin)
    for s in ears:
        warm(s)
        lo, hi = s.span()
        sign = 1 if lo.y + hi.y > 0 else -1
        pivot = V(((lo.x + hi.x) / 2, sign * min(abs(lo.y), abs(hi.y)) + sign * .6, hi.z - .8))
        subdivide(s)
        relief('head', s, origin['head'], lambda w: 1.0)
        for i, p in enumerate(s.v):
            q = pivot + (p - pivot) * .84
            h = (p.z - lo.z) / (hi.z - lo.z)
            ridge = smooth(.62, .92, h) * (1 - smooth(.92, 1.0, h))
            flap = (1 - smooth(.15, .6, h)) * smooth(lo.x + (hi.x - lo.x) * .45, hi.x, p.x)
            q.y += sign * (ridge * .6 - flap * .2)
            q.z += .5 + ridge * .3
            q.x += flap * .6
            s.v[i] = q
            edge = 1 - smooth(.05, .5, h)
            r, g, b = s.c[i]
            d = .2 * edge if sara else .06 * edge
            s.c[i] = (r * (1 - d), g * (1 - d * 1.15), b * (1 - d * 1.3))
        s.n = None
    for k, s in enumerate(head):
        if s in ears:
            continue
        lo, hi = s.span()
        c = (lo + hi) / 2
        eye = len(s.f) in (80, 20) and 8 < c.x < 12 and abs(abs(c.y) - 4.35) < .6 and abs(c.z - eye_z) < 1.2
        for i, p in enumerate(s.v):
            x, y, z = p
            if not eye:
                low = 1 - smooth(eye_z - 2.4, eye_z - .8, z)
                y *= 1 + .2 * smooth(10, 13.5, x) * low
                if k == 0:
                    under = 1 - smooth(mouth - .9, mouth, z)
                    if x > 10:
                        z = mouth + (z - mouth) * (1 - .3 * under)
                        x -= .5 * under * smooth(12, 16, x)
                    round_ = 1 - smooth(8, 11.5, x)
                    y *= 1 + .05 * round_
                    z = 3 + (z - 3) * (1 + .03 * round_)
            if x > 11:
                x = 11 + (x - 11) * .8
            s.v[i] = V((x, y, z))
        s.n = None
    # The mouth rests nearly closed: the chin and what lines the lower lip come up under the upper one.
    for s in head:
        if s in ears:
            continue
        for p in s.v:
            if p.x > 10.5 and p.z < mouth - .1:
                p.z += .65 * smooth(10.5, 13, p.x) * smooth(0, .6, mouth - .1 - p.z)
    # The lips are a soft dusky line under the moustache, not a black slot.
    for s in head[1:]:
        r, g, b = s.mean()
        lo, hi = s.span()
        if len(s.f) in (36, 80) and r < .25 and r > g * 1.3 and hi.z < mouth + 1.6:
            s.c = [(.36, .24, .22)] * len(s.c)
    eyes = [V((9.9, sy * 4.35, eye_z)) for sy in (-1, 1)]
    def eye_far(p):
        return min(math.hypot(p.y - e.y, (p.z - e.z) * 1.2) if p.x > 7 else 99 for e in eyes)
    for i, p in enumerate(skin.v):
        near = eye_far(p)
        k = noise.noise(p * .9)
        if not sara and p.x < 12.5:
            patch = (1 - smooth(2.6, 4.6, near + k * 1.4)) * smooth(eye_z - 2.6, eye_z - .8, p.z)
            skin.c[i] = mix(skin.c[i], tan_hair, .55 * patch)
        rim = 1 - smooth(1.6, 2.6, near)
        d = (.34 if tanness(skin.c[i]) > .3 else .16) * rim
        r, g, b = skin.c[i]
        skin.c[i] = (r * (1 - d * .8), g * (1 - d), b * (1 - d * 1.1))

    # The skin sits a shade under its hair, so the strands read against it.
    for s in [body, tail] + list(legs.values()):
        s.c = [tuple(x * .95 for x in c) for c in s.c]

    # ---- fur cards
    cards = {name: Cards() for name in PARTS}
    head_o = origin['head']
    headskin = Skin([(head_o, s) for s in [skin] + ears])
    bodyskin = Skin([(origin['body'], body)])

    hk = cards['head']
    skin.normals()
    local = Skin([(V((0, 0, 0)), skin)])
    def on_skin(q):
        p, n, c, _ = local.near(q)
        return p, n, c
    def unit(x, y, z):
        return V((x, y, z)).normalized()
    for sy in (-1, 1):
        # Shaggy brows.
        for j in range(11):
            t = j / 10
            p, n, col = on_skin(V((10.8 - 1.7 * t, sy * (2.3 + 3.6 * t), eye_z + 1.9 + .4 * math.sin(t * 3.1) + rng.uniform(-.3, .3))))
            hk.clump(p, n, unit(.75, sy * (.25 + .7 * t), -.15), col, 1.6, rng, lift=.14)
        # Short layer: all over the sides of the muzzle, from well above the lip.
        for j in range(38):
            x = rng.uniform(11.2, 16.2)
            p, n, col = on_skin(V((x, sy * rng.uniform(.8, 3.8), mouth + rng.uniform(.5, 2.6))))
            hk.clump(p, n, unit(-.45, sy * .35, -.8), col, 1.5, rng, lift=.1, width=.26)
        # The moustache over the lip line, under the nose and along the sides.
        for j in range(30):
            x = rng.uniform(12.0, 16.4)
            p, n, col = on_skin(V((x, sy * rng.uniform(.2, 3.2), mouth + rng.uniform(.2, 1.2))))
            hk.clump(p + n * .2, n, unit(-.15, sy * .4, -1), col, 2.5, rng, lift=.2, width=.32)
        # Long layer below the chin.
        for j in range(24):
            p, n, col = on_skin(V((rng.uniform(11, 15.6), sy * rng.uniform(.2, 2.6), mouth - rng.uniform(1.2, 3))))
            hk.clump(p, n, unit(-.3, sy * .2, -1), col, 2.7, rng, lift=.1, width=.32)

    def head_weight(w, n):
        q = w - head_o
        if eye_far(q) < 2.3 and q.x > 6.5:
            return 0
        if q.x > 14.2:
            return 0
        return 1.0 if q.x < 10.5 else .8

    def head_flow(q, n):
        sy = 1 if q.y >= 0 else -1
        f = V((-1, sy * .35, -.55)) if q.x > 8 else V((-1, sy * .25, -.35))
        f = f - n * f.dot(n)
        return f.normalized() if f.length > 1e-4 else V((0, 0, -1))

    # The head's back edge and the neck under it: long hair over the join.
    def seam_head(w, n):
        return 1 - smooth(1.0, 2.8, bodyskin.near(w)[3]) if (w - head_o).x < 7 else 0
    for w, n, col in surface_samples([(V((0, 0, 0)), Shell([p + head_o for p in skin.v], skin.c, skin.f))], seam_head, 150, rng, .55):
        hk.add(w - head_o, n, V((-1, 0, -.45)), col, rng.uniform(2.3, 3.4), 1.15, .1, rng)
    def seam_body(w, n):
        return (1 - smooth(1.2, 3.2, headskin.near(w)[3])) if free(w) > .6 else 0
    for w, n, col in surface_samples([(V((0, 0, 0)), Shell([p + origin['body'] for p in body.v], body.c, body.f))], seam_body, 130, rng, .55):
        p = w - origin['body']
        cards['body'].add(p, n, flow_at('body', p, n), col, rng.uniform(2.2, 3.2), 1.15, .1, rng)

    # The ears: soft along the lower edge and over the fold.
    for e in ears:
        lo, hi = e.span()
        def ear_weight(w, n, low=(lo + head_o).z, high=(hi + head_o).z):
            h = (w.z - low) / (high - low)
            return (1 - smooth(.15, .45, h)) * 1.6 + smooth(.72, .9, h) + .04
        for p, n, col in surface_samples([(head_o, e)], ear_weight, 42, rng, .3):
            low = (p.z - lo.z) / (hi.z - lo.z) < .55
            f = V((.2, 0, -1)) if low else V((.7, 0, -.5))
            f = (f - n * f.dot(n)).normalized()
            hk.add(p, n, f, col, rng.uniform(.9, 1.6), .65, .14, rng)
    for p, n, col in surface_samples([(head_o, skin)], head_weight, 330, rng, .5):
        muzzle = p.x > 10.5
        hk.add(p, n, head_flow(p, n), col, rng.uniform(1.0, 1.5) if muzzle else rng.uniform(1.2, 2.0),
               .8 if muzzle else .95, rng.uniform(.05, .13), rng)

    # ---- body, legs and tail take what is left of the budget.
    fixed = len(body.f) + sum(len(s.f) for s in harness) + len(tail.f) + sum(len(s.f) for s in legs.values()) \
        + sum(len(s.f) for s in head)
    used = sum(len(c.f) for c in cards.values())
    room = max(0, BUDGET[who] - fixed - used) // 4
    n_legs, n_tail = int(room * .28), int(room * .12)
    n_body = room - n_legs - n_tail

    def long_at(w, n):
        chest = smooth(5, 13, w.x) * (1 - smooth(27, 32, w.z))
        rump = smooth(11, 18, -w.x)
        belly = smooth(.15, .7, -n.z)
        return max(chest, rump, belly)

    def outline(w, n):
        """Chest, belly line, rump and the backs of the thighs: where hair breaks the silhouette."""
        chest = smooth(6, 14, w.x) * (1 - smooth(29, 33, w.z))
        belly = smooth(.2, .65, -n.z)
        rump = smooth(12, 18, -w.x)
        ridge = smooth(.85, .97, n.z) * .25
        return .08 + 2.2 * max(chest, belly, rump) + ridge
    for p, n, col in surface_samples([(origin['body'], body)], lambda w, n: outline(w, n) if free(w) > .6 else 0,
                                     n_body, rng, .55):
        long = long_at(p + origin['body'], n)
        cards['body'].add(p, n, flow_at('body', p, n), col, rng.uniform(1.6, 2.4) + 1.3 * long, 1.1,
                          rng.uniform(.14, .24) + .08 * long, rng)

    for name, s in legs.items():
        rear = name.startswith('rear')
        def leg_weight(w, n, rear=rear, o=origin[name]):
            q = w - o
            if q.z > 1 or q.z < -15.8:
                return 0
            behind = smooth(.35, .85, -n.x)
            if q.z < -12.5:
                return 1.0 + 1.6 * smooth(.3, .8, max(abs(n.x), abs(n.y)))   # the edges of the feet
            if rear:
                return .15 + 2.4 * behind * smooth(-11, -6, q.z)
            return .15 + 2.4 * behind * smooth(-9, -4, q.z)                  # elbows
        for p, n, col in surface_samples([(origin[name], s)], leg_weight, n_legs // 4, rng, .5):
            foot = p.z < -12.5
            back = not foot and n.x < -.25
            f = V((.55, 0, -1)) if foot else V((-.35 if back else 0, 0, -1))
            f = (f - n * f.dot(n)).normalized()
            cards[name].add(p, n, f, col, rng.uniform(.9, 1.4) if foot else rng.uniform(1.5, 2.3) + (.8 if back else 0),
                            .95, rng.uniform(.12, .22), rng, floor=-15.9)

    for p, n, col in surface_samples([(origin['tail'], tail)], lambda w, n: .6 + 1.6 * smooth(0, .7, -n.x), n_tail, rng, .5):
        cards['tail'].add(p, n, flow_at('tail', p, n), col, rng.uniform(2.3, 3.9), 1.1, rng.uniform(.14, .3), rng)

    total = 0
    out = {'body': [body] + harness, 'head': head, 'tail': [tail]}
    for name in PARTS:
        shells = out.get(name) or [legs[name]]
        if name == 'body':
            kinds = [ALONG] + [HARNESS] * len(harness)
        elif name == 'head':
            # Eyes, nose, mouth and tongue are not coat.
            kinds = [ALONG if s is skin or s in ears else HARNESS for s in shells]
        else:
            kinds = [DOWN] * len(shells)
        total += build(objs[name], shells, kinds, cards[name])
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{who}-sculpt-v4.glb', export_format='GLB', export_yup=True,
                              export_normals=True, export_texcoords=True, export_animations=False,
                              export_vertex_color='MATERIAL', export_all_vertex_colors=False)
    hair = sum(len(c.f) for c in cards.values())
    print('COUNT', who, 'triangles', total, 'hair', hair, 'skin and harness', total - hair)

for who in ('maji', 'sara'):
    run(who)
