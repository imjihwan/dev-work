"""3D model of the coffee corner in our room, for the beginner guide.

  blender -b --factory-startup --python art/scene.py -- OUT still [NAME...]   # review frames
  blender -b --factory-startup --python art/scene.py -- OUT clip NAME...

Lengths are centimetres, x right, y up, z toward the viewer. Nothing here ships
in the app: encode.cjs turns the frames into assets/guide/*.mp4 and *.webp.
"""
import bpy, math, random, sys, os
from mathutils import Quaternion, Euler, Vector
from math import sin, cos, tan, radians, pi, exp
argv = sys.argv[sys.argv.index('--') + 1:]
OUT, MODE, NAMES = argv[0], argv[1], argv[2:]
HERE = os.path.dirname(os.path.abspath(__file__)); FPS = 30
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
root = bpy.data.objects.new('root', None); S.collection.objects.link(root); root.rotation_euler.x = pi / 2
random.seed(7)

# ---------- materials
def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]
def mat(color, rough=.5, metal=0, bump=None, **kw):
    m = bpy.data.materials.new(color); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(color); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    if bump:
        scale, strength, dist = bump; t = n.nodes.new('ShaderNodeTexNoise'); c = n.nodes.new('ShaderNodeTexCoord'); u = n.nodes.new('ShaderNodeBump')
        t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 4; u.inputs['Strength'].default_value = strength; u.inputs['Distance'].default_value = dist
        n.links.new(c.outputs['Object'], t.inputs['Vector']); n.links.new(t.outputs['Fac'], u.inputs['Height']); n.links.new(u.outputs['Normal'], b.inputs['Normal'])
    return m
def clear(color, ior, rough=0., shadow=.86):
    """Glass that lets light through instead of throwing a black shadow."""
    m = mat(color, rough, 0, IOR=ior, Transmission_Weight=1.); n = m.node_tree
    out, b = n.nodes['Material Output'], n.nodes['Principled BSDF']; t = n.nodes.new('ShaderNodeBsdfTransparent'); x = n.nodes.new('ShaderNodeMixShader'); p = n.nodes.new('ShaderNodeLightPath')
    t.inputs[0].default_value = [shadow, shadow, shadow, 1]
    n.links.new(p.outputs['Is Shadow Ray'], x.inputs[0]); n.links.new(b.outputs[0], x.inputs[1]); n.links.new(t.outputs[0], x.inputs[2]); n.links.new(x.outputs[0], out.inputs[0]); return m
def glow(color, power):
    return mat('#000000', .5, 0, Emission_Color=srgb(color), Emission_Strength=power)
fine = (9, .12, .02)
# The whole body is one colour: sides, front, display plate, inner plate and tray.
sage = mat('#90987f', .44, bump=fine); slate = deep = back = sage
panel = mat('#90987f', .16, Coat_Weight=.5, Coat_Roughness=.04); screen = mat('#1c2422', .12, Coat_Weight=.6, Coat_Roughness=.03)
black, matte = mat('#121314', .38), mat('#242426', .62, bump=(14, .2, .02))
white, metal, dark = mat('#ece8df', .36), mat('#c9cdce', .22, 1), mat('#8b8f90', .28, 1)
drip_grey = sage; paper = mat('#f1e8d6', .9, Subsurface_Weight=.25, Subsurface_Radius=[.3, .25, .2])
glass, plastic, cloudy = clear('#ffffff', 1.47), clear('#f6f4fb', 1.45, .02), clear('#eef2f2', 1.45, .18)
smoke = clear('#6d6a62', 1.3, .05, .5); water, ice_m = clear('#d3ecfa', 1.33), clear('#f5fbff', 1.31, .06)
coffee, wet = mat('#1c0a03', .06), mat('#2b1408', .14, bump=(5, .5, .06)); ground = mat('#3c2010', .95, bump=(7, 1., .22)); crumb = mat('#4a2814', .9)
bean_m = mat('#452412', .36, Coat_Weight=.3, Coat_Roughness=.28); binm = mat('#6b7175', .33, .7)
wall_m, counter_m = mat('#dccbab', .9, bump=(2.2, .5, .12)), mat('#d6c8ae', .28, bump=(1, .04, .02))

# ---------- geometry
def add(name, data, m, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, data); S.collection.objects.link(o); o.parent = parent or root; o.location = loc; o.rotation_euler = rot
    if m and hasattr(data, 'materials'): data.materials.append(m)
    return o
def group(loc=(0, 0, 0), rot=(0, 0, 0), parent=None): return add('group', None, None, loc, rot, parent)
def mesh(name, v, f, m, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, sharp=.6, smooth=True):
    d = bpy.data.meshes.new(name); d.from_pydata(v, [], f); d.validate(); d.update()
    if smooth: d.polygons.foreach_set('use_smooth', [True] * len(d.polygons)); d.set_sharp_from_angle(angle=sharp)
    return add(name, d, m, loc, rot, parent)
def fix(o):  # consistent outward normals; glass needs them
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return o
CUBE = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
def cuboid(w, h, d): return [(x * w / 2, y * h / 2, z * d / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
def bevel(o, r, n=4):
    b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = n; b.limit_method = 'ANGLE'; b.harden_normals = True; return o
def box(w, h, d, m, x, y, z, parent=None, r=.18, rot=(0, 0, 0)):
    o = mesh('box', cuboid(w, h, d), CUBE, m, (x, y, z), rot, parent, 3.2); return bevel(fix(o), min(r, w / 2.1, h / 2.1, d / 2.1))
def lathe(p, m, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, n=112, closed=False, sharp=.6):
    k = len(p); v = [(r * cos(a * 2 * pi / n), y, r * sin(a * 2 * pi / n)) for r, y in p for a in range(n)]
    f = [(i % k * n + a, i % k * n + (a + 1) % n, (i + 1) % k * n + (a + 1) % n, (i + 1) % k * n + a) for i in range(k if closed else k - 1) for a in range(n)]
    if not closed: f += [tuple(range(n)), tuple(range((k - 1) * n, k * n))]
    return fix(mesh('lathe', v, f, m, loc, rot, parent, sharp))
def cyl(a, b, h, m, x, y, z, parent=None, rot=(0, 0, 0), n=72, r=.06):
    return bevel(lathe([(b, -h / 2), (a, h / 2)], m, (x, y, z), rot, parent, n), r, 3)
def tube(pts, r, m, parent=None, flat=1, n=14):
    pts = [Vector(p) for p in pts]; q = [2 * pts[0] - pts[1]] + pts + [2 * pts[-1] - pts[-2]]; path = []
    for i in range(1, len(q) - 2):
        for j in range(n):
            t = j / n; a, b, c, d = q[i - 1:i + 3]; path.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    path.append(pts[-1]); c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 6; c.use_fill_caps = True
    s = c.splines.new('POLY'); s.points.add(len(path) - 1); s.use_smooth = True
    for a, b in zip(s.points, path): a.co = (*b, 1)
    return add('tube', c, m, parent=parent)
def tray(rings, m, parent=None, loc=(0, 0, 0), n=10):
    """Rounded-square shell from (half width, corner radius, height) rings, first and last capped."""
    v, f = [], []; k = 4 * (n + 1)
    for w, r, y in rings:
        for q in range(4):
            for j in range(n + 1):
                a = (q + j / n) * pi / 2; cx, cz = [(1, 1), (-1, 1), (-1, -1), (1, -1)][q]; v.append((cx * (w - r) + r * cos(a), y, cz * (w - r) + r * sin(a)))
    for i in range(len(rings) - 1): f += [(i * k + a, i * k + (a + 1) % k, (i + 1) * k + (a + 1) % k, (i + 1) * k + a) for a in range(k)]
    return fix(mesh('tray', v, f + [tuple(range(k)), tuple(range(len(rings) * k - k, len(rings) * k))], m, loc, parent=parent))

# Room
mesh('counter', [(-300, 0, -60), (300, 0, -60), (300, 0, 200), (-300, 0, 200)], [(0, 3, 2, 1)], counter_m)
mesh('wall', [(-300, 0, -25), (300, 0, -25), (300, 200, -25), (-300, 200, -25)], [(0, 1, 2, 3)], wall_m); box(600, 9, 1.6, counter_m, 0, 4.5, -24.2, r=.3)

# Machine. White riser with two black drawers, then the body.
box(18.6, 4.2, 23, white, 0, 2.1, 1.6, r=.12)
for x in (-4.55, 4.55): box(8.7, 3.1, .5, black, x, 2, 13.1, r=.3)
Y = 4.2; M = group((0, Y, 0)); LX, RX, DZ = -4.3, 4.3, 7.6
box(17.2, 43, 8, sage, 0, 21.5, -3.4, M); box(16.2, 25, .5, back, .2, 11.5, .75, M, .1)
fix(mesh('rear tank', cuboid(16.8, 37, 3.6), CUBE, smoke, (0, 24.3, -9.3), parent=M, sharp=3)); box(16.8, 6, 3.6, sage, 0, 3, -9.3, M); box(16.9, .5, 4, sage, 0, 43, -9.2, M)
# The dripper slides under this block, so its bottom stays above the dripper's rim.
box(8.5, 22.8, 9.6, sage, LX, 31.6, 5.7, M, .1); box(8.46, 22.7, .3, slate, LX, 31.6, 10.52, M, .08); box(8.3, .9, 9.4, deep, LX, 19.8, 5.7, M, .08)
box(.5, 22.6, 1.5, black, -8.42, 31.6, 1.35, M, .1)
for y in (22.6, 39.6): box(.3, 3, .5, matte, -8.75, y, 1.35, M, .22)
box(8.5, 18.6, 9.4, slate, RX, 33.7, 5.6, M, .1); box(8.5, 18.6, .5, panel, RX, 33.7, 10.5, M, .12)
cyl(2.2, 1.9, 1.2, black, RX, 23.9, DZ, M); cyl(.4, .32, .9, dark, RX, 23, DZ, M)
box(12.4, 1.2, .35, black, -.2, 17.05, .95, M, .55)
silver = mat('#e8eaeb', .3, .75)
def knob(x):
    n = 88; p = [(.62 if a % 2 else .7) for a in range(n)]; v = [(p[a] * cos(a * 2 * pi / n), p[a] * sin(a * 2 * pi / n), z) for z in (0, 1.4) for a in range(n)] + [(.56 * cos(a * 2 * pi / n), .56 * sin(a * 2 * pi / n), 1.5) for a in range(n)]
    mesh('knob', v, [(i * n + a, i * n + (a + 1) % n, (i + 1) * n + (a + 1) % n, (i + 1) * n + a) for i in (0, 1) for a in range(n)] + [tuple(range(2 * n, 3 * n))], silver, (x, 26, 10.9), parent=M)
    cyl(.82, .82, .22, black, x, 26, 10.85, M, (pi / 2, 0, 0))
for x in (RX - 2.6, RX, RX + 2.6): knob(x)
# Drip tray: two thin slabs and a square grid
box(16.8, 1, 13, deep, .1, .5, 7.2, M, .1); box(17, 1.3, 13.4, deep, .1, 1.85, 7.3, M, .1); box(15.6, .1, 12, black, .1, 2.52, 7.3, M, .02)
v, f = [], []
for w, d, xs in [(.26, 12.2, [(-7.7 + i * .74, 7.3) for i in range(22)]), (15.8, .26, [(.1, 1.3 + i * .75) for i in range(17)])]:
    for x, z in xs: f += [tuple(i + len(v) for i in q) for q in CUBE]; v += [(a + x, b + 2.72, c + z) for a, b, c in cuboid(w, .46, d)]
bevel(fix(mesh('grid', v, f, deep, parent=M, sharp=3.2)), .05, 2)
# Dot-matrix numbers behind the dark panel
FONT = {'0': '111 101 101 101 111', '1': '010 110 010 010 111', '2': '111 001 111 100 111', '3': '111 001 111 001 111', '4': '101 101 111 001 001', '5': '111 100 111 001 111', '6': '111 100 111 101 111', '7': '111 001 001 001 001', '8': '111 101 111 101 111', '9': '111 101 111 001 111', ':': '0 1 0 1 0', '.': '0 0 0 0 1'}
led = glow('#f4fffb', 9); GLYPH = {}
for ch, rows in FONT.items():
    v, f = [], []
    for j, row in enumerate(rows.split()):
        for i, bit in enumerate(row):
            if bit == '1': f.append(tuple(range(len(v), len(v) + 12))); v += [(i * .27 + .1 * cos(a * pi / 6), -j * .27 + .1 * sin(a * pi / 6), 0) for a in range(12)]
    d = bpy.data.meshes.new('led' + ch); d.from_pydata(v, [], f); d.materials.append(led); GLYPH[ch] = d
SLOTS = [{c: add('led', GLYPH[c], None, (x, 30.1, 10.78), parent=M) for c in chars} for x, chars in [(.8, '01234'), (1.75, ':'), (2.15, '012345'), (3.1, '0123456789'), (5.4, '123'), (6.35, '0123456789'), (7.3, '0123456789')]]

# Black hopper and its lid, hinged at the back
H = group((LX, Y + 43, 4.6))
def ring(k, y): return [(-k, y, -k), (k, y, -k), (k, y, k), (-k, y, k)]
sides = lambda a, b: [(a + i, a + (i + 1) % 4, b + (i + 1) % 4, b + i) for i in range(4)]
hop = fix(mesh('hopper', ring(3.7, 0) + ring(3.9, 1) + ring(6.1, 7.6) + ring(5.75, 7.6) + ring(1.5, .6), sides(0, 4) + sides(4, 8) + sides(8, 12) + sides(12, 16) + [(0, 1, 2, 3), (16, 17, 18, 19)], matte, parent=H, sharp=.3)); bevel(hop, .1, 3)
box(2.6, .1, 2.6, mat('#020202', 1), 0, .68, 0, H, .02); LID = group((0, 7.75, -6.1), parent=H); box(12.4, .45, 12.4, matte, 0, .15, 6.1, LID, .12)
for i in range(5): box(.35, .12, 1.9 if i % 4 else .6, black, -1.6 + i * .85, .36, 7.6, LID, .05)
for x in (-3.6, 1.4): box(1.9, 1.1, 1.2, matte, x, 8, -6.7, H, .35)

# White filter case, the printed "filter holder with cover" on the machine's left:
# a cone leaning forward, never sideways, with a flat lid hinged at the high back edge.
FR = (.86, 0, 0); FC = Vector((-15.2, Y + 26.5, 5)); F = group(FC, FR); LEAN = Euler(FR).to_matrix()
lathe([(.01, -4.4), (3.9, -4.4), (4.15, -4.2), (5.75, 3.6), (5.45, 3.6), (3.85, -4), (.01, -4)], white, parent=F)
FL = group((0, 4.1, -6.4), parent=F)
lathe([(.01, .28), (5.75, .28), (5.9, .15), (5.9, -.3), (5.6, -.3), (5.6, -.1), (.01, -.1)], white, (0, -.15, 6.4), parent=FL); box(4.2, .5, 2.4, white, 0, 0, 12.2, FL, .24)
cyl(.55, .55, 3.4, white, 0, 4.1, -6.5, F, (0, 0, pi / 2)); box(3.2, 1, 1.4, white, 0, 3.4, -5.9, F, .3); cyl(.65, .65, 2.6, white, 6.2, 2.4, 0, F, (0, 0, pi / 2))

def wavy(k=1.):
    A, B, v = 216, 16, []
    for j in range(B + 1):
        t = j / B; amp = .04 + .27 * t
        for i in range(A): a = i / A * 2 * pi; r = (2.0 + 1.62 * t + amp * cos(a * 18)) * k; v.append((r * cos(a), -1.75 + 5.3 * t + .08 * sin(a * 5) * t, r * sin(a)))
    o = mesh('filter', v, [(j * A + i, j * A + (i + 1) % A, (j + 1) * A + (i + 1) % A, (j + 1) * A + i) for j in range(B) for i in range(A)] + [tuple(range(A))], paper, sharp=1.2)
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .035; return o
FILTER = wavy()
for i in range(3): o = wavy(1.16); o.parent = F; o.location.y = -1.2 + i * .3
# Omni Dripper 2: smooth cone, thin "xb" grip in front, long magnet bar at the back,
# clear knurled ring with a spoked plate underneath
D = group(); lathe([(2.72, -2), (2.95, -2), (4.05, 3.3), (4.12, 3.5), (4.05, 3.65), (3.86, 3.65), (3.8, 3.5), (2.7, -1.8)], drip_grey, parent=D, closed=True)
def knurl():
    n = 180; rings = [(2.62, -1.95), (2.98, -1.95), (3.02, -2.05), (3.02, -2.95), (2.9, -3.2), (2.5, -3.3), (2.5, -3.05)]
    v = [((r - (.05 if a % 2 and i in (2, 3) else 0)) * cos(a * 2 * pi / n), y, (r - (.05 if a % 2 and i in (2, 3) else 0)) * sin(a * 2 * pi / n)) for i, (r, y) in enumerate(rings) for a in range(n)]
    k = len(rings); return fix(mesh('ring', v, [(i * n + a, i * n + (a + 1) % n, (i + 1) % k * n + (a + 1) % n, (i + 1) % k * n + a) for i in range(k) for a in range(n)], cloudy, parent=D))
knurl(); lathe([(.01, -2.9), (2.55, -2.9), (2.55, -3.02), (.01, -3.02)], cloudy, parent=D)
for i in range(8): box(1.7, .22, .12, cloudy, 1.6 * cos(i * pi / 4), -3.1, -1.6 * sin(i * pi / 4), D, .03, (0, i * pi / 4, 0))
box(.55, 2.05, 2.1, drip_grey, 0, 1.75, 4.78, D, .12); box(1.55, 1.5, 2.75, drip_grey, 0, 1.55, -5.02, D, .14)
for side in (-1, 1):
    c = bpy.data.curves.new('xb', 'FONT'); c.body = 'xb'; c.size = 1.15; c.extrude = .03; c.align_x = 'CENTER'; c.align_y = 'CENTER'
    add('xb', c, drip_grey, (side * .285, 1.8, 4.95), (0, side * pi / 2, 0), D)
CAR = box(2.1, 1.9, .5, black, 0, 0, 0, r=.15)
def disc(m, amp, r=3.25, n=40):  # slightly uneven surface, unit height
    v = [(0, amp, 0)]; f = []
    for j in range(1, 13):
        for a in range(n): q = j / 12; v.append((r * q * cos(a * 2 * pi / n), amp * (1 - q * q) + random.uniform(-.03, .03) * (q < 1), r * q * sin(a * 2 * pi / n)))
    f = [(0, 1 + (a + 1) % n, 1 + a) for a in range(n)] + [(1 + j * n + a, 1 + j * n + (a + 1) % n, 1 + (j + 1) * n + (a + 1) % n, 1 + (j + 1) * n + a) for j in range(11) for a in range(n)]
    return mesh('disc', v, f, m, sharp=3)
BED, SLURRY = disc(ground, .35), disc(wet, .02)

# Glass server with a black collar and handle
SV = group(); inner = [(.01, .3), (3.9, .3), (4.35, .7), (4.45, 1.6), (4.2, 3.4), (3.6, 5.8), (3.25, 7.2), (3.3, 8.3), (3.85, 9.5)]; outer = [(4.05, 9.55), (3.5, 8.3), (3.45, 7.2), (3.8, 5.8), (4.4, 3.4), (4.65, 1.6), (4.55, .6), (4, .05), (.01, .05)]
def smooth(p, n=6):
    q = [p[0]] + p + [p[-1]]; r = []
    for i in range(1, len(q) - 2):
        for j in range(n):
            t = j / n; r.append(tuple(max(.01, .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)) for a, b, c, d in zip(*q[i - 1:i + 3])))
    return r + [p[-1]]
IN = smooth(inner); lathe(IN + smooth(outer), glass, parent=SV, sharp=1.2)
lathe([(3.52, 6.5), (3.85, 6.5), (3.75, 8.3), (3.55, 8.3)], black, parent=SV, closed=True); HA = -.35; hx = lambda r, y: (r * cos(HA), y, -r * sin(HA))
tube([hx(3.7, 7.7), hx(5, 8.3), hx(6.4, 8.9), hx(7.4, 8.2), hx(7.8, 6.2), hx(8, 4), hx(8.1, 2.4)], .52, black, SV); tube([hx(3.7, 6.9), hx(4.6, 7.4), hx(5.6, 8.4)], .4, black, SV)
def rad(y):
    for (a, b), (c, d) in zip(IN[2:], IN[3:]):
        if b <= y <= d and d > b: return a + (c - a) * (y - b) / (d - b)
    return 3.9
LEVELS = [.32 + i * .5 for i in range(12)]; K = 72; R = 14
def body(top):
    v = []
    for i in range(R):
        y = .3 + (top - .3) * i / (R - 1); r = min(rad(y), 4.4) + .03; v += [(r * cos(a * 2 * pi / K), y, r * sin(a * 2 * pi / K)) for a in range(K)]
    return v
CO = fix(mesh('coffee', body(LEVELS[0]), [(i * K + a, i * K + (a + 1) % K, (i + 1) * K + (a + 1) % K, (i + 1) * K + a) for i in range(R - 1) for a in range(K)] + [tuple(range(K)), tuple(range(R * K - K, R * K))], coffee, parent=SV))
CO.shape_key_add(name='base')
for i, y in enumerate(LEVELS[1:]):
    k = CO.shape_key_add(name=str(i + 1)); k.data.foreach_set('co', [c for p in body(y) for c in p])
KEYS = CO.data.shape_keys.key_blocks
ICE = [box(2.5, 2.5, 2.5, ice_m, x, y, z, SV, .42, (r, r * 1.7, r * .6)) for x, y, z, r in [(-1.7, 1.75, 1, .3), (1.6, 1.8, 1.2, 1.1), (0, 1.8, -1.9, .15), (-1.2, 4, -.6, .9), (1.5, 4.1, -.4, .3), (.1, 4.4, 1.6, 1.3)]]

# Separate water tank: clear pitcher, swinging handle, white lid, white base
TX, TZ = 22, 6; TB = group((TX, 0, TZ)); tray([(4.9, 1.6, 0), (5.2, 1.7, .2), (5.2, 1.7, 1.9), (4.9, 1.6, 2.1)], white, TB); tube([(4.6, .9, -3), (7, .5, -8), (4, .4, -15), (-4, .4, -18), (-12, .5, -18)], .38, white, TB)
def pitcher():
    p = group(); tray([(4.7, 1.4, .1), (4.95, 1.5, .5), (5, 1.5, 21.4), (4.72, 1.25, 21.4), (4.68, 1.25, .75), (4.4, 1.1, .5)], plastic, p); tray([(4.72, 1.3, 0), (4.72, 1.3, 1.1), (4.6, 1.2, 1.15)], white, p, (0, -.02, 0)).scale = (1.02, 1, 1.02)
    tube([(5.15, 18.8, 0), (4.2, 18, 5.2), (0, 16.4, 6.6), (-4.6, 16, 6), (-6.8, 16.6, 0), (-4.6, 16, -6), (0, 16.4, -6.6), (4.2, 18, -5.2), (5.15, 18.8, 0)], .42, plastic, p)
    return p, tray([(4.71, 1.27, 0), (4.71, 1.27, 1)], water, p, (0, .7, 0))
(T, TW), (T2, TW2) = pitcher(), pitcher()
# The purifier keeps its tray flush inside a recess and the tank is taller than that, so its foot stays outside, so the tank is held leaning in. Its water stays level.
TILT = radians(-30); T2.scale = (1.25,) * 3; TW2.shape_key_add(name='Basis'); LEVEL = TW2.shape_key_add(name='level')
for p in LEVEL.data:
    if p.co.y > .5: p.co.y += p.co.z * tan(TILT)
LEVEL.slider_min, LEVEL.slider_max = -5, 5; q = LEVEL.driver_add('value').driver; q.type = 'SCRIPTED'; q.expression = '1 / h'
v = q.variables.new(); v.name = 'h'; v.type = 'SINGLE_PROP'; v.targets[0].id = TW2; v.targets[0].data_path = 'scale[1]'
TL = group(); tray([(4.6, 1.2, -.5), (4.6, 1.2, 0), (5.15, 1.6, .02), (5.15, 1.6, .5), (4.95, 1.5, .62)], white, TL)

# The office water purifier: black, floor standing, away from the machine. Shown in its own shot.
ink, coal = mat('#1a1b1d', .26, Coat_Weight=.3), mat('#2c2e31', .42); FX = group((-10, 0, -4))
box(34.6, 56, 25.2, ink, 0, 28, -6.4, FX, 1.2); box(34, 34, 12, ink, 0, 62, -13, FX, .6); box(29.5, .3, 11, coal, 0, 55.95, -.6, FX, .12)
for i in range(7): box(27.5, .22, .7, screen, 0, 56.1, -5.1 + i * 1.5, FX, .08)
box(31, 28, .4, coal, 0, 63, -6.9, FX, .3); box(35, 50, 25.2, ink, 0, 104, -6.4, FX, 2.4); box(33, 1.6, 22.5, coal, 0, 78.6, -6.4, FX, .5)
for x in (-7.5, 7.5): box(4.2, 9.5, .8, ink, x, 71.5, -6.2, FX, .35); cyl(1.1, .9, 4, dark, x, 76, 2.5, FX)
for i in range(3):
    for j in range(2): cyl(.42, .42, .08, glow('#dfe9f2', 2), 5.5 + i * 3.2, 84 + j * 3.4, 6.25, FX, (pi / 2, 0, 0))
TAP = cyl(.5, .42, 1, water, 0, 0, 0, FX)

# Beans, scale cup, loose grounds
def bean_mesh():
    n, k, v = 28, 18, []
    for j in range(1, k):
        for i in range(n):
            t, a = j / k * pi, i / n * 2 * pi; x, y, z = cos(t), sin(t) * cos(a), sin(t) * sin(a)
            g = exp(-((y - .1 * sin(x * 3)) ** 2) / .014) * .16 * (1 - x ** 4) if z > 0 else 0; v.append((x * .62, y * .44, (z * .26 if z > 0 else z * .38) - g))
    f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(k - 2) for i in range(n)] + [tuple(range(n)), tuple(range((k - 2) * n, (k - 1) * n))]
    o = fix(mesh('bean', v, f, bean_m, sharp=3)); d = o.data; bpy.data.objects.remove(o); return d
BM = bean_mesh(); N = 130
class Swarm:
    def __init__(s, n, d): s.o = [add('p', d, None) for _ in range(n)]; s.q = [dict(a=random.uniform(0, 6.28), b=random.uniform(0, 6.28), c=random.uniform(0, 6.28), r=random.random() ** .5, d=random.random(), s=random.uniform(.85, 1.15)) for _ in range(n)]
FALL, PILE, CUPB = Swarm(N, BM), Swarm(N, BM), Swarm(N, BM)
o = mesh('crumb', [(.13, 0, 0), (-.06, .12, 0), (-.07, -.1, .05), (0, 0, .13), (0, .02, -.12)], [(0, 1, 3), (1, 2, 3), (2, 0, 3), (1, 0, 4), (2, 1, 4), (0, 2, 4)], crumb, smooth=False); CM = o.data; bpy.data.objects.remove(o); DUST = Swarm(260, CM)
def slant():  # black cup cut on a slope, the lip is on -x
    n, v = 96, []; lip = lambda r, a: 8.6 - 3.1 * cos(a) * r / 3.9
    for r, y in [(3.5, 0), (3.6, .2), (3.95, None), (3.72, None), (3.35, .6)]:
        for i in range(n): a = i / n * 2 * pi; v.append((r * cos(a), lip(r, a) if y is None else y, r * sin(a)))
    return fix(mesh('cup', v, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(4) for i in range(n)] + [tuple(range(n)), tuple(range(4 * n, 5 * n))], black))
CUP = slant()
# The Subscale's numbers sit on the inside of its high wall.
GRAM = []
for z, chars in ((2.05, '12'), (.8, '0123456789'), (-.45, '.'), (-1.0, '0123456789')):  # one flat row, read straight on
    GRAM.append({c: add('gram', GLYPH[c], None, (-2.88, 9.3, z), (0, pi / 2, 0), CUP) for c in chars})
    for o in GRAM[-1].values(): o.scale = (1.25, 1.25, 1.25); o.visible_glossy = False  # no ghost numbers on the black wall
def weight(v):
    text = '%4.1f' % v if v is not None else '    '
    for slot, c in zip(GRAM, text):
        for k, o in slot.items(): o.hide_render = k != c
SP = group(); lathe([(.01, -1.5), (1.3, -1.3), (2.2, 0), (2.08, .02), (1.2, -1.15), (.01, -1.35)], metal, parent=SP); box(10, .28, 1, metal, 6.8, .1, 0, SP, .12); HEAP = lathe([(2, -.3), (1.7, .1), (1, .55), (.01, .7)], ground, parent=SP)
JET, DROP = cyl(.17, .13, 1, water, 0, 0, 0, r=.01), cyl(.13, .1, 1, coffee, 0, 0, 0, r=.01)
BIN = lathe([(.01, .1), (6, .1), (6.2, .4), (7.4, 18), (7.8, 18.1), (7.8, 18.6), (7.2, 18.6), (5.9, .8), (.01, .7)], binm, (-28, 0, 18))
def on_bin(pts):  # flat (x, y) to just above the bin's front
    out = []
    for x, y in pts: q = 6.2 + (y - .4) * 1.2 / 17.6 + .05; out.append((q * sin(x / q), y, q * cos(x / q)))
    return out
def sign():
    """A bin pictogram over the word TRASH."""
    v, f = [], []
    def slab(x0, x1, y0, y1, lean=0, n=10):  # lean widens the top
        for i in range(n):
            a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; m = 1 + lean; f.append(tuple(range(len(v), len(v) + 4))); v.extend([(a, y0), (b, y0), (b * m, y1), (a * m, y1)])
    slab(-2.3, 2.3, 13.7, 14.15); slab(-.85, .85, 14.6, 14.9); slab(-.85, -.55, 14.15, 14.6, 0, 2); slab(.55, .85, 14.15, 14.6, 0, 2); slab(-1.7, 1.7, 9.2, 9.6)
    for a, b in ((-1.7, -1.25), (-.75, -.35), (.35, .75), (1.25, 1.7)): slab(a, b, 9.6 if abs(a) > 1.5 or b > 1.5 else 10.1, 13.4 if abs(a) > 1.5 or b > 1.5 else 13, .12, 3)
    ink_ = mat('#f3f1ea', .5); mesh('bin mark', on_bin(v), f, ink_, parent=BIN, smooth=False)
    c = bpy.data.curves.new('trash', 'FONT'); c.body = 'TRASH'; c.size = 2.7; c.align_x = 'CENTER'; c.space_character = 1.12; c.offset = .035; o = add('trash', c, None)
    bpy.context.view_layer.update(); d = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    mesh('bin word', on_bin([(p.co.x, p.co.y + 5.9) for p in d.vertices]), [tuple(p.vertices) for p in d.polygons], ink_, parent=BIN, smooth=False)
sign(); BIN.rotation_euler.y = -.02

# ---------- motion
clamp = lambda v: min(1, max(0, v))
# A hand sets off quickly and settles gently.
def ease(v): v = clamp(v) ** .86; return v * v * (3 - 2 * v)
span = lambda t, a, b: ease((t - a) / (b - a)); mix = lambda a, b, k: a + (b - a) * k
DX = RX; DY = Y + 15.5; SV.scale = (1, .95, 1); HOME = Vector((DX, DY, DZ)); SY = Y + 2.95
def at(o, *p): o.location = p
def swarm(s, fn):
    for i, (o, q) in enumerate(zip(s.o, s.q)):
        r = fn(q, i) if fn else None
        o.hide_render = not r
        if r: spin = r[3] if len(r) > 3 else 0; o.location = r[:3]; o.rotation_euler = (q['a'] + spin, q['b'] + spin * .7, q['c']); o.scale = [q['s'] * (r[4] if len(r) > 4 else 1)] * 3
def show(sec, grams):
    text = ['%d' % (sec // 60), ':', str(sec % 60 // 10), str(sec % 10)] + [c.strip() for c in '%3d' % grams]
    for slot, c in zip(SLOTS, text):
        for k, o in slot.items(): o.hide_render = k != c
def fill(y):
    CO.hide_render = y < .35
    for i, y0 in enumerate(LEVELS[1:]): KEYS[i + 1].value = clamp(1 - abs(y - y0) / .5)
def hang(o, y0, y1, x, z, w=1.): h = y1 - y0; o.scale = (w, h, w); at(o, x, y0 + h / 2, z)
def dripper(p, rot=(0, 0, 0), have=True, bed=0.):
    """Dripper with its paper and grounds, moved as one piece."""
    D.location = p; D.rotation_euler = rot; e = Euler(rot).to_matrix(); FILTER.hide_render = not have; at(FILTER, *p); FILTER.rotation_euler = rot; FILTER.scale = (1, 1, 1)
    BED.hide_render = bed <= 0; at(BED, *(Vector(p) + e @ Vector((0, mix(-1.2, .8, bed), 0)))); BED.rotation_euler = rot; k = mix(.45, .95, bed); BED.scale = (k, 1, k); SLURRY.hide_render = True
def parts(o): return [o] + [q for c in o.children for q in parts(c)]
def hide(*os):
    for o in os:
        for q in parts(o): q.hide_render = True
def reset():
    global SHOT; SHOT = None
    for o in RISER: o.hide_render = False
    for o in [M, H, F, D, SV, TB, T, T2, TL, FX, SP, CUP, BIN, CAR, JET, DROP, TAP]:
        for q in parts(o): q.hide_render = False
    hide(FX, T2, SP, CUP, BIN, JET, DROP, EMPTY_B, EMPTY_W, *ICE); show(0, 0); fill(0); dripper(HOME); at(CAR, DX, DY + 1.55, 1.05); at(SV, DX, SY, DZ + .1); LID.rotation_euler.x = 0; FL.rotation_euler.x = 0
    at(T, TX, 2.1, TZ); at(TL, TX, 23.6, TZ); TL.rotation_euler.z = 0; TW.scale.y = 14; swarm(FALL, None); swarm(PILE, None); swarm(CUPB, None); swarm(DUST, None)
    CUP.rotation_euler = (0, 0, 0); weight(None)
def c_water(t, o):
    """Three shots: lift the tank off, fill it at the purifier, put it back."""
    global SHOT
    if 1.8 <= t < 5.0:
        hide(M, H, F, D, SV, TB, T, TL, CAR, FILTER, *RISER); SHOT = ((-72, 78, 62), (-6, 65, 2), 48)
        for q in parts(FX) + parts(T2): q.hide_render = False
        at(T2, -2.5, 51.8, 11.9); T2.rotation_euler = (TILT, 0, 0); k = ease((t - 2.2) / 2.2); TW2.scale.y = mix(11.5, 16, k); on = 2.05 < t < 4.5; TAP.hide_render = not on
        if on: hang(TAP, 51.8 + (TW2.scale.y + .7) * 1.25 * cos(TILT), 74.2, 7.5, 2.5)
        return
    up = span(t, .5, 1.8) if t < 3 else 1 - span(t, 5.0, 6.2); at(T, TX, 2.1 + up * 15, TZ); at(TL, TX, 23.6 + up * 15, TZ); TW.scale.y = (o or 3.5) if t < 3 else 15
def c_filter(t, o):
    hide(SV); u = t - 1.5; lid = span(u, .3, 1.1) - span(u, 2.9, 3.7); FL.rotation_euler.x = -lid * 1.75
    p = HOME + Vector((0, 0, 14 * (span(t, .4, 1.8) - span(u, 4.7, 5.9)))); dripper(p); a, b, c = span(u, 1.1, 2.1), span(u, 2.0, 3.5), span(u, 3.5, 4.3); start = FC + LEAN @ Vector((0, -.3, 0)); out = FC + LEAN @ Vector((0, 11, 0))
    pos = start.lerp(out, a).lerp(p + Vector((0, 9.5, 0)), b).lerp(p, c); pos.y += sin(b * pi) * 3; FILTER.location = pos; FILTER.rotation_euler = [v * (1 - b) for v in FR]; FILTER.hide_render = u < 1.05
def cup_path(t):
    """Where the scale cup is while it brings the beans and tips them out."""
    go = span(t, .3, 1.1) - span(t, 3, 3.8); tip = span(t, .9, 2.2) - span(t, 2.75, 3.35)
    return Vector((mix(26, 10.2, go), mix(50, 63.5, go), mix(16, 5, go))), tip * 1.98
CUP_REST = Vector((-14, 0, 42)), (0, -pi / 2 - .12, 0)
BEANS = {}
def replay(kind, t):
    """Beans from the simulation in beans.py."""
    if not BEANS:
        import numpy; BEANS.update({k: numpy.load(os.path.join(HERE, 'beans-%s.npy' % k)) for k in ('pour', 'weigh')})
    rows = BEANS[kind]; row = rows[max(0, min(len(rows) - 1, round(t * 30)))]
    for o, q, p in zip(PILE.o, PILE.q, row):
        o.hide_render = abs(p[0]) > 60; o.location = p[:3].tolist(); o.scale = (1, 1, 1); o.rotation_euler = Quaternion(p[3:].tolist()).to_euler('XYZ', o.rotation_euler)
def c_beans(t, o):
    lid = span(t, .05, .6) - span(t, 3.4, 4); LID.rotation_euler.x = -lid * 1.85; CUP.hide_render = False
    p, a = cup_path(t); at(CUP, *p); CUP.rotation_euler = (0, 0, a); replay('pour', t)
def c_weigh(t, o):
    CUP.hide_render = False; at(CUP, *CUP_REST[0]); CUP.rotation_euler = CUP_REST[1]
    if o: weight(o * clamp((t - .65) / 1.9))
    replay('weigh', t)
def c_ground(t, o):
    hide(SV)
    for q in parts(SP): q.hide_render = False
    p = HOME + Vector((0, 0, 11)); k = span(t, .2, 1.3) - span(t, 3.7, 4.7); r = span(t, 1.4, 2.2) - span(t, 3.1, 3.7); g = clamp((t - 1.8) / 1.2); dripper(p, bed=g if t < 4.9 else 0)
    at(SP, p.x + mix(16, 1.4, k), p.y + mix(12, 7.4, k), p.z); SP.rotation_euler.z = r * 1.25; HEAP.hide_render = g > .9; HEAP.scale = (1 - g * .5, 1 - g * .9, 1 - g * .5)
    def d(q, i):
        f = (q['d'] + t * 1.7) % 1
        if 1.8 < t < 3: return (p.x - .3 + cos(q['a']) * q['r'] * 1.1, p.y + 5.8 - f * 5.6, p.z + sin(q['a']) * q['r'] * 1.1, f * 8, sin(f * pi))
    swarm(DUST, d)
def ice(on):
    for q in ICE: q.hide_render = not on
def c_cup(t, o):
    ice(o); k = span(t, .2, 1.7); at(SV, DX, SY + sin(clamp(k * 1.7) * pi) * 1.4, mix(30, DZ + .1, k)); x = mix(DX, LX, span(t, 2.4, 3.4) - span(t, 4, 5)); dripper((x, DY, DZ)); CAR.location.x = x
def brew(t, grind, iced):
    ice(iced)
    if not grind: t += 4.2
    x = mix(DX, LX, span(t, .4, 1.4) - span(t, 4, 5)) if grind else DX; g = clamp((t - 1.7) / 2.1) if grind else 1; dripper((x, DY, DZ), bed=g); CAR.location.x = x
    def d(q, i):
        f = (q['d'] + t * 2.4) % 1
        if 1.6 < t < 3.9: return (LX + cos(q['a']) * q['r'] * 1.5, Y + 18.4 - f * 2.8, DZ + sin(q['a']) * q['r'] * 1.5, f * 9, sin(f * pi))
    if grind: swarm(DUST, d)
    w = clamp((t - 5.3) / .8) * (1 - clamp((t - 10.8) / .9) * .6)
    if t > 5.35: BED.hide_render = True; SLURRY.hide_render = False; at(SLURRY, DX, DY + mix(.1, 1.5, w), DZ); k = mix(.84, 1.0, w); SLURRY.scale = (k, 1, k)
    on = 5.25 < t < 6.6 or 7.2 < t < 8.7 or 9.2 < t < 10.6; JET.hide_render = not on
    if on: a = t * 5; r = 1.2; jx, jz = cos(a) * r, sin(a) * r; y0 = DY + mix(.1, 1.5, w); h = Y + 22.6 - y0; JET.scale = (1, h, 1); at(JET, DX + jx / 2, y0 + h / 2, DZ + jz / 2); JET.rotation_euler = (-jz / h, 0, jx / h)
    k = clamp((t - 6) / 5.1); top = mix(.3, 4.6 if iced else 5.4, k); fill(top); on = 6 < t < 11.1; DROP.hide_render = not on
    if on: hang(DROP, SY + top, DY - 3.2, DX, DZ + .1, 1 + .2 * sin(t * 25))
    show(int(max(0, t - 5.2) * 22), k * (160 if iced else 240))
def c_clean(t, o):
    for q in parts(BIN): q.hide_render = False
    fill(5.4); c = span(t, .2, 1.3) - span(t, 7.4, 8.2); at(SV, DX, SY + sin(clamp((c - .4) / .6) * pi) * 1, mix(DZ + .1, 46, c)); p = span(t, 1.3, 2.3) - span(t, 6.7, 7.5); g = span(t, 2.2, 3.3) - span(t, 5.9, 6.9); n = span(t, 3.2, 3.9) - span(t, 5.3, 6.0)
    pos = Vector((mix(DX, -25.6, g), mix(DY, 33, g), mix(DZ + p * 14, 18, g))); dripper(pos, (0, 0, n * 2.5), bed=1)
    # The used paper slides out with its grounds, turns its open side to us and drops into the bin.
    f = clamp((t - 3.85) / 1.35)
    if f > 0:
        s = f * f * 32; go = pos.lerp(Vector((-25.6, 33, 18)), 1) + Vector((max(-2.6, -.6 * s), -.8 * s, 0)); rot = Euler((span(f, .3, .62) * 1.0, 0, 2.5))
        at(FILTER, *go); FILTER.rotation_euler = rot; at(BED, *(go + rot.to_matrix() @ Vector((0, 1.5, 0)))); BED.rotation_euler = rot; BED.scale = (.92, 1, .92)
amber = glow('#ff7a10', 2.2)
def outline(half, y, x, z, w=.32):
    g = group((x, y, z)); [box(2 * half + w, w, w, amber, 0, 0, s * half, g, .1) for s in (-1, 1)]; [box(w, w, 2 * half, amber, s * half, 0, 0, g, .1) for s in (-1, 1)]; return g
EMPTY_B, EMPTY_W = outline(6.1, Y + 43 + 7.85, LX, 4.6), outline(5.25, 5.4, TX, TZ)
def blink(g, on, t):
    for q in parts(g): q.hide_render = not (on and t % .6 < .38)
def c_no_beans(t, o):
    """Look into the empty hopper, then pour the missing beans in."""
    global SHOT
    if t < 1.8: LID.rotation_euler.x = -span(t, .1, .6) * 1.85; blink(EMPTY_B, t > .5, t - .5); SHOT = ((-17, 88, 34), (LX + .6, 51, 4.2), 50)
    else: c_beans(t - 1.2, 0)
def c_no_water(t, o):
    """Look at the nearly empty tank, then fill it."""
    global SHOT
    if t < 2.4: TW.scale.y = o; blink(EMPTY_W, t > .3, t - .3); SHOT = ((44, 27, 58), (TX - 3, 11.5, 6), 50)
    else: c_water(t - 2.1, o)
RISER = [o for o in root.children if o.type == 'MESH' and o.name.startswith('box') and abs(o.location.x) < 12 and o.location.y < 40 and o is not CAR and o.location.z > -20]
SHOT = None; EYE = (-22, 38, 68)
CLIPS = {  # name: seconds, motion, option, camera, target, lens
 'water': (7.2, c_water, 0, (46, 42, 80), (10, 22.5, 4), 44), 'filter': (8, c_filter, 0, (-30, 46, 76), (-3.6, 26.5, 6), 46),
 'weigh': (3.8, c_weigh, 0, (-19, 33, 72), (-13.8, 7.6, 42), 74), 'beans': (4.4, c_beans, 0, (-24, 87, 44), (1.4, 57.6, 4), 47), 'ground': (5.2, c_ground, 0, (-20, 46, 58), (2.4, 23, 10), 50),
 'no-beans': (5.6, c_no_beans, 0, (-24, 87, 44), (1.4, 57.6, 4), 47), 'no-water': (9.3, c_no_water, 1.3, (46, 42, 80), (10, 22.5, 4), 44),
 'cup': (5.6, c_cup, 0, EYE, (.6, 16, 6), 50), 'cup-ice': (5.6, c_cup, 1, EYE, (.6, 16, 6), 50), 'grind': (5.4, lambda t, o: brew(t, True, 0), 0, (-13, 31, 62), (-.2, 21.6, 6), 62), 'clean': (8.4, c_clean, 0, (-30, 44, 88), (-11, 18, 6), 46)}
for g in (15, 18, 20): CLIPS['weigh-%d' % g] = (3.8, c_weigh, g) + CLIPS['weigh'][3:]
# Everything done by hand plays faster than it was drawn. The beans already move at real speed.
def faster(k, f): return lambda t, o: f(t * k, o)
for n, k in dict(water=1.45, filter=1.7, ground=1.4, cup=1.45, grind=1.25, clean=1.5).items(): s, f, *rest = CLIPS[n]; CLIPS[n] = (round(s / k, 1), faster(s / round(s / k, 1), f), *rest)
for n, k in {'cup-ice': 1.45, 'no-water': 1.45}.items(): s, f, *rest = CLIPS[n]; CLIPS[n] = (round(s / k, 1), faster(s / round(s / k, 1), f), *rest)
# ---------- light and camera
def area(loc, target, size, power, color, sy=None):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = power; l.color = color; l.size = size; l.shape = 'RECTANGLE'; l.size_y = sy or size; o = bpy.data.objects.new('l', l); S.collection.objects.link(o)
    a, b = root.matrix_basis @ Vector(loc), root.matrix_basis @ Vector(target); o.location = a; o.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler(); return o
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.92, .95, 1, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .32
bpy.context.view_layer.update()
area((-70, 95, 75), (-5, 20, 0), 60, 115000, (1, .96, .9)); area((75, 60, 60), (0, 20, 0), 50, 30000, (.86, .93, 1)); area((-5, 105, -14), (-5, 0, -20), 200, 60000, (1, .82, .58), 6)
C = bpy.data.cameras.new('c'); CAM = bpy.data.objects.new('c', C); S.collection.objects.link(CAM); S.camera = CAM; C.sensor_width = 36; C.clip_end = 1000
def view(p, q, lens): a, b = root.matrix_basis @ Vector(p), root.matrix_basis @ Vector(q); CAM.location = a; CAM.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler(); C.lens = lens
S.render.engine = 'CYCLES'; P = bpy.context.preferences.addons['cycles'].preferences; P.compute_device_type = 'OPTIX'; P.get_devices()
for q in P.devices: q.use = q.type == 'OPTIX'
Y_ = S.cycles; Y_.device = 'GPU'; Y_.use_denoising = True; Y_.denoiser = 'OPTIX'; Y_.use_adaptive_sampling = True; Y_.adaptive_threshold = .03; Y_.max_bounces = 14; Y_.transmission_bounces = 12; Y_.transparent_max_bounces = 12; Y_.caustics_reflective = Y_.caustics_refractive = False; Y_.sample_clamp_indirect = 4
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = float(os.environ.get('EXPOSURE', .45)); S.render.image_settings.file_format = 'PNG'; S.render.image_settings.compression = 15; S.render.resolution_x, S.render.resolution_y = 800, 700; S.render.use_persistent_data = True
ANIM = [o for o in S.objects if o is not root and o.type in ('MESH', 'EMPTY', 'CURVE', 'FONT')]
def pose(name, t): s, f, opt, *cam = CLIPS[name]; reset(); f(t % s, opt); view(*(SHOT or cam)); C.dof.use_dof = name.startswith('weigh'); C.dof.focus_distance = (Vector(cam[0]) - Vector(cam[1])).length; C.dof.aperture_fstop = .035; S.render.resolution_x, S.render.resolution_y = (600, 600) if name == 'grind' else (800, 700)
def clears(names):
    """Nothing may pass through anything else, in any clip."""
    from mathutils.bvhtree import BVHTree
    solid = lambda *g: [o for q in g for o in parts(q) if o.type == 'MESH' and o not in (TW, TW2, TAP, CAR)]
    pairs = [('dripper', solid(D, FILTER), 'body', solid(M)), ('dripper', solid(D), 'carafe', solid(SV)), ('dripper', solid(D, FILTER), 'tank', solid(T, TL)), ('dripper', solid(D), 'filter case', solid(F)), ('dripper', solid(D), 'bin', solid(BIN)),
             ('carafe', solid(SV), 'tank', solid(T, TL)), ('cup', solid(CUP), 'tank', solid(T, TL)), ('carafe', solid(SV), 'body', solid(M) + RISER), ('cup', solid(CUP), 'hopper', solid(H)), ('cup', solid(CUP), 'body', solid(M)), ('tank', solid(T, TL), 'body', solid(M) + RISER), ('tank', solid(T, TL), 'filter case', solid(F)), ('tank', solid(T2), 'purifier', solid(FX))]
    local = {}; bad = {}
    for n in names:
        for i in range(0, round(CLIPS[n][0] * FPS), 2):
            pose(n, i / FPS); bpy.context.view_layer.update(); g = bpy.context.evaluated_depsgraph_get(); trees = {}
            def tree(o):
                if o not in trees:
                    if o not in local: e = o.evaluated_get(g).data; local[o] = [v.co.copy() for v in e.vertices], [tuple(p.vertices) for p in e.polygons]
                    v, f = local[o]; w = o.matrix_world; trees[o] = BVHTree.FromPolygons([w @ c for c in v], f)
                return trees[o]
            def box_(o): b = [o.matrix_world @ Vector(c) for c in o.bound_box]; return [(min(c[k] for c in b), max(c[k] for c in b)) for k in range(3)]
            for an, a, bn, b in pairs:
                for p in a:
                    if p.hide_render: continue
                    pb = box_(p)
                    for q in b:
                        if q.hide_render or any(x[1] < y[0] or y[1] < x[0] for x, y in zip(pb, box_(q))): continue
                        if tree(p).overlap(tree(q)): bad.setdefault((n, an, p.name, bn, q.name, tuple(round(x, 1) for x in q.location)), []).append(round(i / FPS, 1))
    for k, v in bad.items(): print('HIT', k, v[0], '-', v[-1])
    return not bad
if MODE == 'check': print('SIZE filter', max((v.co.y for v in FILTER.data.vertices)), 'carafe', max(((SV.matrix_world.inverted() @ o.matrix_world @ v.co).y for o in parts(SV) if o.type == 'MESH' for v in o.data.vertices))); ok = clears(NAMES or list(CLIPS)); print('CLEAR' if ok else 'BLOCKED'); sys.exit(0 if ok else 4)
if MODE == 'still':
    Y_.samples = 48; S.render.resolution_percentage = 60
    for n in NAMES or CLIPS:
        for i, k in enumerate((.06, .3, .45, .6, .8) if NAMES else (.28, .5, .66)): pose(n, CLIPS[n][0] * k); S.render.filepath = f'{OUT}/{n}-{i}.png'; bpy.ops.render.render(write_still=True)
else:
    Y_.samples = 96; S.render.fps = FPS; S.render.use_motion_blur = True; S.render.motion_blur_shutter = .4; S.render.motion_blur_position = 'START'; S.render.use_persistent_data = False
    for n in NAMES:  # find mistakes before hours of rendering
        for i in range(round(CLIPS[n][0] * FPS)): pose(n, i / FPS)
    for n in NAMES:
        for q in list(bpy.data.actions): bpy.data.actions.remove(q)
        frames = round(CLIPS[n][0] * FPS); S.frame_start, S.frame_end = 0, frames - 1; rows = []
        socks = []; keys = list(KEYS)[1:]
        CAM.animation_data_clear()
        for i in range(-1, frames + 1): pose(n, i / FPS); CAM.keyframe_insert('location', frame=i); CAM.keyframe_insert('rotation_euler', frame=i); rows.append(([(tuple(o.location) + tuple(o.rotation_euler) + tuple(o.scale), o.hide_render) for o in ANIM], [q.default_value for q in socks], [k.value for k in keys]))
        for c in CAM.animation_data.action.fcurves:
            for q in c.keyframe_points: q.interpolation = 'CONSTANT'  # shots cut, they never pan
        for j, o in enumerate(ANIM):
            pos, hid = [r[0][j][0] for r in rows], [r[0][j][1] for r in rows]
            if len(set(hid)) > 1:
                for i, h in enumerate(hid): o.hide_render = h; o.keyframe_insert('hide_render', frame=i - 1)
            else: o.hide_render = hid[0]
            if all(hid): continue
            for part, a in (('location', 0), ('rotation_euler', 3), ('scale', 6)):
                vals = [p[a:a + 3] for p in pos]
                if len(set(vals)) > 1:
                    for i, v in enumerate(vals): setattr(o, part, v); o.keyframe_insert(part, frame=i - 1)
                else: setattr(o, part, vals[0])
        for o in ANIM:  # what jumps between shots must not smear
            for c in (o.animation_data.action.fcurves if o.animation_data and o.animation_data.action else ()):
                ks = c.keyframe_points
                if c.data_path == 'location':
                    for p, q in zip(ks, ks[1:]):
                        if abs(p.co.y - q.co.y) > 12: p.interpolation = 'CONSTANT'
        for items, col, attr in ((socks, 1, 'default_value'), (keys, 2, 'value')):
            for j, q in enumerate(items):
                vals = [r[col][j] for r in rows]
                if len(set(vals)) > 1:
                    for i, v in enumerate(vals): setattr(q, attr, v); q.keyframe_insert(attr, frame=i - 1)
                else: setattr(q, attr, vals[0])
        S.render.filepath = f'{OUT}/{n}/'; bpy.ops.render.render(animation=True); print('CLIP', n, frames, flush=True)
