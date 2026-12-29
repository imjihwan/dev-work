"""Simulates the coffee beans as rigid bodies, so they pour and pile up like real ones.

    blender -b --factory-startup --python art/beans.py -- pour art/beans-pour.npy
    blender -b --factory-startup --python art/beans.py -- weigh art/beans-weigh.npy

Uses the cup, the hopper and the cup's path from scene.py. scene.py plays the result back.
"""
import sys, os, random
KIND, OUT_ = sys.argv[-2:]; here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, 'scene.py'), encoding='utf-8').read().split("if MODE == 'check'")[0]
sys.argv = ['x', '--', '.', 'sim']; exec(compile(src, 'scene.py', 'exec'))
import numpy as np
RATE = 60  # simulation frames a second; scene.py plays every second one
random.seed(4)
def world(frames):
    s = bpy.data.scenes.new('sim'); bpy.context.window.scene = s; s.render.fps = RATE; s.frame_start, s.frame_end = 1, frames; s.use_gravity = True; s.gravity = (0, -981, 0)
    with bpy.context.temp_override(scene=s): bpy.ops.rigidbody.world_add()
    w = s.rigidbody_world; w.collection = bpy.data.collections.new('rb'); w.substeps_per_frame = 12; w.solver_iterations = 20; w.point_cache.frame_start, w.point_cache.frame_end = 1, frames
    return s, w
def body(s, w, name, data, kind, shape, loc=(0, 0, 0), rot=(0, 0, 0), **kw):
    o = bpy.data.objects.new(name, data); o.location = loc; o.rotation_euler = rot; s.collection.objects.link(o); w.collection.objects.link(o); r = o.rigid_body; r.type = kind; r.collision_shape = shape; r.use_margin = True; r.collision_margin = .02
    for k, v in kw.items(): setattr(r, k, v)
    return o
# A plain bean shape to collide with; the detailed one is only for the picture.
v = []
for j in range(1, 5):
    for i in range(8): t, a = j / 5 * pi, i / 8 * 2 * pi; z = sin(t) * sin(a); v.append((cos(t) * .62, sin(t) * cos(a) * .44, z * (.26 if z > 0 else .38)))
v += [(.6, 0, 0), (-.6, 0, 0)]; LOW = bpy.data.meshes.new('low'); LOW.from_pydata(v, [], [(j * 8 + i, j * 8 + (i + 1) % 8, j * 8 + 8 + (i + 1) % 8, j * 8 + 8 + i) for j in range(3) for i in range(8)])
def bean(s, w, i, loc): return body(s, w, 'b%d' % i, LOW, 'ACTIVE', 'CONVEX_HULL', loc, [random.uniform(0, 6.28) for _ in range(3)], mass=.13, friction=.35, restitution=.12, linear_damping=.04, angular_damping=.12, use_deactivation=False)
def walls(s, w, q, data, **kw): return body(s, w, q, data, 'PASSIVE', 'MESH', friction=.22, restitution=.1, mesh_source='BASE', **kw)
def record(s, beans, first, count):
    rows = []
    for f in range(1, s.frame_end + 1):
        s.frame_set(f)
        if f >= first and (f - first) % 2 == 0 and len(rows) < count:
            g = bpy.context.evaluated_depsgraph_get(); rows.append([[*(m := o.evaluated_get(g).matrix_world).translation, *m.to_quaternion()] for o in beans])
    return np.array(rows, np.float32)
FULL = 30
def pour():
    lead = 2 * RATE; n = round(CLIPS['beans'][0] * FULL); s, w = world(lead + n * 2 + 4)
    cup = walls(s, w, 'cup', CUP.data, kinematic=True); hopper = walls(s, w, 'hopper', hop.data, loc=H.location)
    body(s, w, 'floor', box(3.2, .3, 3.2, matte, 0, 0, 0).data, 'PASSIVE', 'BOX', H.location + Vector((0, .6, 0)))
    for f in range(1, s.frame_end + 1):
        p, a = cup_path((f - 1 - lead) / RATE); cup.location = p; cup.rotation_euler = (0, 0, a); cup.keyframe_insert('location', frame=f); cup.keyframe_insert('rotation_euler', frame=f)
    p, _ = cup_path(-2); bs = []
    for i in range(N): a = i * 2.4; r = 2.2 * ((i % 9) / 9) ** .5; bs.append(bean(s, w, i, p + Vector((cos(a) * r, 1.6 + (i // 9) * 1.15, sin(a) * r))))
    return record(s, bs, lead + 1, n)
def weigh():
    n = round(CLIPS['weigh'][0] * FULL); s, w = world(n * 2 + 4); base, turn = CUP_REST; walls(s, w, 'cup', CUP.data, loc=base, rot=turn); bs = []
    for i in range(N):
        t0 = .35 + i / N * 1.9 + random.uniform(0, .08); f0 = max(3, round(t0 * RATE)); a, r = random.uniform(0, 6.28), 1.2 * random.random() ** .5
        x, z, fall = cos(a) * r, sin(a) * r, 70  # carried down in a loose stream, then let go above the cup
        o = bean(s, w, i, base + Vector((x, 22 + fall * (f0 - 1) / RATE, z))); q = o.rigid_body; q.kinematic = True; q.keyframe_insert('kinematic', frame=1); o.keyframe_insert('location', frame=1)
        o.location = base + Vector((x, 22, z)); o.keyframe_insert('location', frame=f0); q.keyframe_insert('kinematic', frame=f0); q.kinematic = False; q.keyframe_insert('kinematic', frame=f0 + 1)
        for c in o.animation_data.action.fcurves:
            for k in c.keyframe_points: k.interpolation = 'CONSTANT' if 'kinematic' in c.data_path else 'LINEAR'
        bs.append(o)
    return record(s, bs, 1, n)
if KIND == 'pour': P_ = pour(); print('POUR', P_.shape, 'in hopper', int(((abs(P_[-1, :, 0] - H.location.x) < 6.2) & (P_[-1, :, 1] > H.location.y)).sum()), 'lowest', round(float(P_[-1, :, 1].min()), 1), flush=True)
else: P_ = weigh(); d = np.linalg.norm(P_[-1][:, [0, 2]] - np.array([CUP_REST[0].x, CUP_REST[0].z]), axis=1); print('WEIGH', P_.shape, 'in cup', int((d < 3.8).sum()), 'top', round(float(P_[-1, :, 1].max()), 1), flush=True)
if KIND == 'weigh': P_ = P_[:, d < 3.8]  # the odd bean that bounced out is left out
np.save(OUT_, P_)
