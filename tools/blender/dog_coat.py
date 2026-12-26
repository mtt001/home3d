# Rough-coat pass for the two sculpted dogs.
#   blender --background --factory-startup --python tools/blender/dog_coat.py -- <in dir with *-sculpt-v3.glb> <out dir>
# The loose one-triangle hairs of v3 (white needles) go; the triangles they cost buy a finer coat surface,
# clumped relief and shading baked into position and vertex colour, and tapered locks that break the outline
# and carry the surface normal, so they light like coat. Node names, origins and materials are kept.
# Coordinates here are Blender's: x forward, y sideways, z up, centimetres.
import bpy, sys, math, random
from mathutils import Vector, noise, kdtree

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
# Triangles per dog: at most 9 % above v3.
GROWTH = 1.09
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

def relief(part, s, origin, amp, keep):
    """Clumps of coat: ridges along the lie of the hair, the creases between them a shade darker."""
    n = s.normals()
    for i, p in enumerate(s.v):
        w = p + origin
        f = flow_at(part, p, n[i])
        side = n[i].cross(f)
        warp = noise.noise(w * .31) * 1.1
        big = noise.noise(V((w.x * .34 + warp, w.y * .62, w.z * .62 + warp)))
        fine = noise.noise(V((w.x * .75, w.y * 1.45 + warp, w.z * 1.45)))
        k = max(-1.0, min(1.0, big * 1.5 + fine * .9))
        d = k * amp(w, n[i]) * keep(w)
        s.v[i] = p + n[i] * d + side * noise.noise(w * .9) * .12 * keep(w)
        shade = 1 + .17 * min(0.0, k) + .045 * max(0.0, k)
        r, g, b = s.c[i]
        warm = max(0.0, -k)
        s.c[i] = (min(1, r * shade), min(1, g * shade * (1 - .012 * warm)), min(1, b * shade * (1 - .035 * warm)))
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

class Locks:
    """Three-triangle tufts: a root edge, a lifted middle and a point that droops with the hair."""
    def __init__(s):
        s.v, s.c, s.f, s.nn = [], [], [], []
    def add(s, p, n, flow, col, length, width, lift, rng, tip=1.04, droop=None):
        f = (flow + V((rng.uniform(-.25, .25), rng.uniform(-.25, .25), rng.uniform(-.2, .2)))).normalized()
        side = n.cross(f)
        if side.length < 1e-4:
            side = f.orthogonal()
        side.normalize()
        root = p - n * .12
        m = root + f * length * .55 + n * length * lift
        end = root + f * length + n * length * lift * (.9 if droop is None else droop)
        pts = [root - side * width * .55, root + side * width * .55,
               m - side * width * .42, m + side * width * .42, end]
        base = len(s.v)
        s.v += pts
        dim = tuple(x * .93 for x in col)
        lit = tuple(min(1, x * tip) for x in col)
        s.c += [dim, dim, col, col, lit]
        tilt = (n - f * .18).normalized()
        s.nn += [n, n, tilt, tilt, tilt]
        for tri in ([0, 1, 3], [0, 3, 2], [2, 3, 4]):
            a, b, c = (pts[i] for i in tri)
            if (b - a).cross(c - a).dot(n) < 0:
                tri = [tri[0], tri[2], tri[1]]
            s.f.append([base + i for i in tri])

def build(obj, shells, locks):
    verts, cols, faces, normals = [], [], [], []
    for s in shells:
        base = len(verts)
        n = s.normals()
        verts += s.v
        cols += s.c
        normals += n
        faces += [[base + i for i in f] for f in s.f]
    base = len(verts)
    verts += locks.v
    cols += locks.c
    normals += locks.nn
    faces += [[base + i for i in f] for f in locks.f]
    old = obj.data
    me = bpy.data.meshes.new(obj.name)
    me.from_pydata(verts, [], faces)
    assert len(me.polygons) == len(faces)
    a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(cols):
        a.data[i].color = (*c, 1)
    me.color_attributes.active_color = a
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

def is_eye(s):
    r, g, b = s.mean()
    return len(s.f) in (20, 80, 320, 36, 24)

def run(who):
    sara = who == 'sara'
    rng = random.Random(77 if sara else 41)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/{who}-sculpt-v3.glb')
    objs = {name: bpy.data.objects[name] for name in PARTS}
    origin = {name: objs[name].matrix_world.translation.copy() for name in PARTS}
    data = {name: read(objs[name]) for name in PARTS}
    before = 0
    for name in PARTS:
        objs[name].data.calc_loop_triangles()
        before += len(objs[name].data.loop_triangles)
        data[name] = [s for s in data[name] if len(s.f) > 2]
    budget = int(before * GROWTH)

    # ---- body: finer surface, relief; the harness pieces stay exactly as they were.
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
    subdivide(body)
    def body_amp(w, n):
        chest = smooth(5, 13, w.x) * (1 - smooth(27, 33, w.z))
        rump = smooth(10, 17, -w.x)
        belly = smooth(.2, .8, -n.z)
        return .24 + .42 * max(chest, rump, belly)
    relief('body', body, origin['body'], body_amp, lambda w: .15 + .85 * free(w))
    body = decimate(body, 2900 if sara else 2700)

    # ---- tail: the coarse tube becomes a smooth, ragged plume.
    tail = data['tail'][0]
    subdivide(tail)
    relief('tail', tail, origin['tail'], lambda w, n: .42, lambda w: 1.0)

    # ---- legs
    legs = {}
    for name in PARTS[3:]:
        s = data[name][0]
        subdivide(s)
        relief(name, s, origin[name], lambda w, n: .24, lambda w: smooth(2.5, 6, w.z))
        s = decimate(s, 900)
        legs[name] = s

    # ---- head
    head = []
    skin = data['head'][0]
    for k, s in enumerate(data['head']):
        lo, hi = s.span()
        c = (lo + hi) / 2
        # v3's thin brow plates and the strands hanging beside the eyes and cheeks.
        if len(s.f) in (12, 18) and c.x < 12.6:
            continue
        head.append(s)
    ears = [s for s in head if len(s.f) in (126, 162)]
    for s in ears:
        subdivide(s)
        relief('head', s, origin['head'], lambda w, n: .13, lambda w: 1.0)
        lo, hi = s.span()
        sign = 1 if (lo.y + hi.y) > 0 else -1
        for i, p in enumerate(s.v):
            h = (p.z - lo.z) / (hi.z - lo.z)
            front = smooth(lo.x + (hi.x - lo.x) * .45, hi.x, p.x)
            # A button ear: a rolled ridge where it folds at the top, the flap dropping forward to a soft point.
            ridge = smooth(.62, .92, h) * (1 - smooth(.92, 1.0, h))
            p.y += sign * ridge * .7
            p.z += ridge * .35
            flap = (1 - smooth(.15, .6, h)) * front
            p.x += flap * .7
            p.y -= sign * flap * .25
            # Darker toward the edge and tip, paler at the fold.
            edge = 1 - smooth(.05, .5, h)
            r, g, b = s.c[i]
            d = (.28 if sara else .2) * edge - .1 * ridge
            s.c[i] = (min(1, r * (1 - d)), min(1, g * (1 - d * 1.18)), min(1, b * (1 - d * 1.35)))
        s.n = None
    # Break the marking edges and shade the face: eye rims, the stop under the brows, muzzle clumps.
    eyes = [V((9.9, sy * 4.35, (6.93 if sara else 5.15))) for sy in (-1, 1)]
    n = skin.normals()
    for i, p in enumerate(skin.v):
        near = min((V((p.y - e.y, (p.z - e.z) * 1.25)).length if p.x > 7 else 99) for e in eyes) \
            if False else min((math.hypot(p.y - e.y, (p.z - e.z) * 1.25) if p.x > 7 else 99) for e in eyes)
        r, g, b = skin.c[i]
        tan = smooth(.05, .3, 1 - b / max(r, .01))
        rim = 1 - smooth(1.6, 2.9, near)
        d = (.34 if tan > .3 else .2) * rim
        r, g, b = r * (1 - d * .8), g * (1 - d), b * (1 - d * 1.1)
        k = noise.noise(V((p.x * .9, p.y * 1.1, p.z * 1.1)))
        away = smooth(1.8, 3.2, near) * (1 - smooth(13.5, 16, p.x))
        shade = 1 + .13 * min(0.0, k) * away
        skin.c[i] = (min(1, r * shade), min(1, g * shade), min(1, b * shade))
        skin.v[i] = p + n[i] * k * .32 * away
    skin.n = None

    # ---- locks, within the triangle budget
    fixed = len(body.f) + sum(len(s.f) for s in harness) + len(tail.f) + sum(len(s.f) for s in legs.values()) \
        + sum(len(s.f) for s in head)
    room = (budget - fixed) // 3
    lk = {name: Locks() for name in PARTS}

    # Face furniture first: brows, moustache and beard are what make it a rough-coated terrier.
    skin.normals()
    bvh_pts = list(zip(skin.v, skin.n, skin.c))
    kd = kdtree.KDTree(len(bvh_pts))
    for i, (p, _, _) in enumerate(bvh_pts):
        kd.insert(p, i)
    kd.balance()
    def on_skin(q):
        p, n, c = bvh_pts[kd.find(q)[1]]
        return p, n, c
    eye_z = 6.93 if sara else 5.15
    face = 0
    for sy in (-1, 1):
        # Brows: a tuft over each eye that juts forward and sweeps out.
        for j in range(13):
            t = j / 12
            q = V((10.6 - 1.5 * t, sy * (2.6 + 3.3 * t), eye_z + 2.1 + .5 * math.sin(t * 3.1) + rng.uniform(-.25, .25)))
            p, nn, col = on_skin(q)
            tone = mix(col, (.8, .68, .5), .2 if sara else .45)
            lk['head'].add(p, nn, V((.75, sy * (.15 + .7 * t), .12)), tone, rng.uniform(1.3, 2.1), .5,
                           .2, rng, tip=1.12, droop=.1)
            face += 1
        # Moustache: from the bridge of the muzzle out and down over the lips.
        for j in range(20):
            t = (j % 10) / 9
            row = j // 10
            lift = 1.6 if sara else 0
            q = V((12.3 + 4.6 * t, sy * (2.9 - .9 * t + .8 * (1 - row)), lift + (.7 if row else -.5) + rng.uniform(-.3, .3)))
            p, nn, col = on_skin(q)
            if p.z - origin['head'].z < (.6 if sara else -1.0) and p.x - origin['head'].x > 13:
                continue  # nothing hanging over the lips
            lk['head'].add(p, nn, V((-.45, sy * .75, -.5)), mix(col, (.92, .88, .8), .45),
                           rng.uniform(1.2, 2.2) * (1 - .2 * t), .85, .2, rng, tip=.97, droop=.08)
            face += 1
        # Beard under the chin.
        for j in range(14):
            t = (j % 7) / 6
            q = V((11.8 + 4.4 * t, sy * (.5 + 1.9 * (j // 7)), (-.6 if sara else -2.6)))
            p, nn, col = on_skin(q)
            lk['head'].add(p, V((0, sy * .5, -.6)).normalized(), V((-.85, sy * .25, -.45)), mix(col, (.91, .87, .79), .6),
                           rng.uniform(1.0, 1.8), 1.0, .08, rng, tip=.95, droop=.0)
            face += 1

    def head_weight(p, n):
        q = p - origin['head']
        if q.x > 12:
            return 0
        if min(math.hypot(abs(q.y) - 4.35, (q.z - eye_z)) for _ in (0,)) < 3.0 and q.x > 6.5:
            return 0
        return .5 + 2.2 * smooth(-1, 3, -q.z) * (1 - smooth(9, 12, q.x)) + 1.2 * smooth(9, 12, q.z)

    def body_weight(p, n):
        if free(p) < .6:
            return 0
        chest = smooth(6, 13, p.x) * (1 - smooth(27, 32, p.z))
        rump = smooth(11, 18, -p.x)
        belly = smooth(.15, .7, -n.z)
        ridge = smooth(.5, .9, n.z)
        return .45 + 3.2 * chest + 2.6 * rump + 2.2 * belly + .6 * ridge

    def leg_weight(p, n):
        if p.z < -13 or p.z > 1:
            return 0
        rear = p.x < 0 and abs(n.y) < .95
        back = smooth(.1, .8, -n.x)
        return .25 + (3.2 if rear else 1.5) * back

    room -= face
    share = {'body': int(room * .42), 'legs': int(room * .28), 'tail': int(room * .1)}
    share['head'] = room - sum(share.values())

    for p, n, col in surface_samples([(origin['body'], body)], body_weight, share['body'], rng, .75):
        w = p + origin['body']
        chest = smooth(6, 13, w.x) * (1 - smooth(27, 32, w.z))
        rump = smooth(11, 18, -w.x)
        belly = smooth(.15, .7, -n.z)
        long = max(chest, rump, belly)
        lk['body'].add(p, n, flow_at('body', p, n), col, rng.uniform(1.0, 1.6) + .9 * long, .85 + .25 * long,
                       rng.uniform(.1, .18) + .1 * long, rng, tip=rng.uniform(.9, 1.03))
    ear_locks = 44
    for p, n, col in surface_samples([(origin['head'], skin)], head_weight, share['head'] - ear_locks, rng, .55):
        lk['head'].add(p, n, flow_at('head', p, n), col, rng.uniform(.7, 1.4), .65, rng.uniform(.08, .16), rng,
                       tip=rng.uniform(.9, 1.0))
    # A soft fringe along the lower half of each ear flap.
    for p, n, col in surface_samples([(origin['head'], e) for e in ears],
                                     lambda p, n: 1 - smooth(origin['head'].z + (8.5 if sara else 6.5),
                                                             origin['head'].z + (11 if sara else 9), p.z),
                                     ear_locks, rng, .5):
        lk['head'].add(p, n, V((.3, 0, -1)), col, rng.uniform(.9, 1.6), .65, .12, rng, tip=.95)
    for name, s in legs.items():
        for p, n, col in surface_samples([(origin[name], s)], leg_weight, share['legs'] // 4, rng, .65):
            rear = name.startswith('rear') and n.x < -.2
            lk[name].add(p, n, flow_at(name, p, n), col, rng.uniform(1.1, 1.8) + (.8 if rear else 0), .7,
                         rng.uniform(.14, .26), rng, tip=rng.uniform(.92, 1.03))
    def tail_weight(p, n):
        # Long hair on the underside and back of the plume.
        return .5 + 2 * smooth(0, .7, -n.x)
    for p, n, col in surface_samples([(origin['tail'], tail)], tail_weight, share['tail'], rng, .6):
        flow = flow_at('tail', p, n)
        lk['tail'].add(p, n, flow, col, rng.uniform(1.8, 3.4), .65, rng.uniform(.2, .38), rng)

    after = 0
    out = {'body': [body] + harness, 'head': head, 'tail': [tail]}
    for name in PARTS:
        after += build(objs[name], out.get(name) or [legs[name]], lk[name])
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{who}-sculpt-v4.glb', export_format='GLB', export_yup=True,
                              export_normals=True, export_texcoords=False, export_animations=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    print('COUNT', who, 'before', before, 'after', after, 'budget', budget)

for who in ('maji', 'sara'):
    run(who)
