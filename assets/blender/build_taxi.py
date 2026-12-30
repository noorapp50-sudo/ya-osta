# «يا أسطى» — classic Egyptian taxi, built procedurally in Blender.
# Run: blender -b --factory-startup -P build_taxi.py -- public/assets/vehicles/taxi.glb
# Axes: nose points -Y in Blender, so glTF export puts the nose at +Z (three.js forward).
import bpy, bmesh, math, sys
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'public/assets/vehicles/taxi.glb'

for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob, do_unlink=True)
for m in list(bpy.data.materials):
    bpy.data.materials.remove(m)

def mat(name, color, rough=0.5, metal=0.0, emit=None, emit_str=1.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if 'Alpha' in b.inputs:
        b.inputs['Alpha'].default_value = alpha
    if alpha < 1.0:
        m.blend_method = 'BLEND'
    if emit:
        key = 'Emission Color' if 'Emission Color' in b.inputs else 'Emission'
        b.inputs[key].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = emit_str
    return m

CREAM = mat('body_cream', (0.87, 0.85, 0.78), 0.35, 0.0)
BLACK = mat('trim_black', (0.045, 0.045, 0.05), 0.55, 0.1)
DARK  = mat('interior_dark', (0.08, 0.075, 0.07), 0.85)
CHROME= mat('chrome', (0.78, 0.79, 0.8), 0.16, 1.0)
GLASS = mat('glass', (0.13, 0.18, 0.2), 0.06, 0.0, alpha=0.45)
RUBBER= mat('rubber', (0.03, 0.03, 0.03), 0.92)
HEAD  = mat('headlight', (0.95, 0.93, 0.82), 0.1, 0.0, emit=(1.0, 0.95, 0.78), emit_str=2.5)
TAIL  = mat('taillight', (0.55, 0.05, 0.05), 0.2, 0.0, emit=(0.9, 0.08, 0.05), emit_str=2.0)
AMBER = mat('amber', (0.75, 0.42, 0.03), 0.25, 0.0, emit=(1.0, 0.55, 0.05), emit_str=1.2)
PLATE = mat('plate', (0.9, 0.9, 0.86), 0.4)
SIGN  = mat('roof_sign', (0.92, 0.76, 0.16), 0.4, 0.0, emit=(1.0, 0.82, 0.2), emit_str=0.7)

def newobj(name, bm, material):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(material)
    bpy.context.collection.objects.link(ob)
    for p in ob.data.polygons:
        p.use_smooth = False
    return ob

def box(name, sx, sy, sz, x, y, z, material, bevel=0.0, origin=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((sx, sy, sz)), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=bevel,
                        segments=2, affect='EDGES', profile=0.6, clamp_overlap=True)
    bmesh.ops.translate(bm, vec=Vector((x, y, z)), verts=bm.verts)
    if origin is not None:
        bmesh.ops.translate(bm, vec=Vector((-origin[0], -origin[1], -origin[2])), verts=bm.verts)
    ob = newobj(name, bm, material)
    if origin is not None:
        ob.location = Vector(origin)
    return ob

def ring(half_w, z_bot, z_top, r):
    """Rounded rectangle in the X-Z plane, clockwise seen from -Y."""
    pts = []
    r = min(r, half_w * 0.9, (z_top - z_bot) * 0.45)
    for cx, cz, a0 in ((half_w - r, z_top - r, 0), (-half_w + r, z_top - r, 90),
                       (-half_w + r, z_bot + r, 180), (half_w - r, z_bot + r, 270)):
        for k in range(4):
            a = math.radians(a0 + k * 30)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts

def loft(name, stations, material, cap_front=True, cap_back=True):
    """stations: list of (y, half_w, z_bot, z_top, r)"""
    bm = bmesh.new()
    rings = []
    for (y, hw, zb, zt, r) in stations:
        rings.append([bm.verts.new((x, y, z)) for (x, z) in ring(hw, zb, zt, r)])
    n = len(rings[0])
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for k in range(n):
            k2 = (k + 1) % n
            bm.faces.new((a[k], a[k2], b[k2], b[k]))
    if cap_front:
        bm.faces.new(list(reversed(rings[0])))
    if cap_back:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return newobj(name, bm, material)

# ---- lower body -----------------------------------------------------------
body = loft('body', [
    (-2.05, 0.60, 0.36, 0.62, 0.10),
    (-1.86, 0.74, 0.30, 0.71, 0.12),
    (-1.30, 0.79, 0.27, 0.80, 0.13),
    (-0.60, 0.79, 0.26, 0.845, 0.13),
    ( 0.60, 0.79, 0.26, 0.845, 0.13),
    ( 1.30, 0.78, 0.28, 0.83, 0.13),
    ( 1.90, 0.72, 0.31, 0.76, 0.12),
    ( 2.05, 0.58, 0.36, 0.70, 0.10),
], CREAM)

# rocker / sill shadow line
for sx in (-1, 1):
    box('sill_%d' % sx, 0.03, 3.2, 0.10, sx * 0.795, 0.1, 0.30, BLACK, bevel=0.01)

# ---- greenhouse -----------------------------------------------------------
cabin = loft('cabin', [
    (-0.80, 0.70, 0.83, 0.90, 0.06),
    (-0.34, 0.69, 0.83, 1.30, 0.09),
    ( 0.90, 0.69, 0.83, 1.30, 0.09),
    ( 1.44, 0.70, 0.83, 0.92, 0.06),
], GLASS)

# roof panel + pillars in body colour
box('roof', 1.34, 1.20, 0.05, 0, 0.28, 1.315, CREAM, bevel=0.02)
for sx in (-1, 1):
    # A pillar (windshield rake)
    box('pillar_a_%d' % sx, 0.075, 0.10, 0.62, sx * 0.665, -0.58, 1.06, CREAM, bevel=0.01)
    # B pillar
    box('pillar_b_%d' % sx, 0.07, 0.09, 0.50, sx * 0.685, 0.30, 1.06, CREAM, bevel=0.01)
    # C pillar
    box('pillar_c_%d' % sx, 0.075, 0.12, 0.56, sx * 0.665, 1.18, 1.06, CREAM, bevel=0.01)
    # chrome belt line under the windows
    box('belt_%d' % sx, 0.02, 2.20, 0.035, sx * 0.70, 0.30, 0.865, CHROME)

# ---- doors (separate, hinge at the front edge) ----------------------------
DOOR_Z = 0.56
doors = []
for sx in (-1, 1):
    for (y0, y1, tag) in ((-0.42, 0.55, 'f'), (0.55, 1.46, 'r')):
        hinge_y = y0
        cy = (y0 + y1) / 2
        panel = box('door_%s%s' % (tag, 'l' if sx > 0 else 'r'),
                    0.035, (y1 - y0) - 0.03, 0.46, sx * 0.80, cy, DOOR_Z, CREAM,
                    bevel=0.012, origin=(sx * 0.80, hinge_y, DOOR_Z))
        doors.append(panel)
        # handle
        box('handle_%s%s' % (tag, 'l' if sx > 0 else 'r'), 0.03, 0.16, 0.04,
            sx * 0.815, y0 + 0.30, 0.72, CHROME, bevel=0.008)

# ---- checker livery band --------------------------------------------------
bm = bmesh.new()
step, h = 0.11, 0.055
for sx in (-1, 1):
    row = 0
    y = -1.45
    while y < 1.55:
        for r in (0, 1):
            if (row + r) % 2 == 0:
                x = sx * 0.797
                vs = [bm.verts.new((x, y, 0.575 + r * h)),
                      bm.verts.new((x, y + step, 0.575 + r * h)),
                      bm.verts.new((x, y + step, 0.575 + (r + 1) * h)),
                      bm.verts.new((x, y, 0.575 + (r + 1) * h))]
                bm.faces.new(vs if sx > 0 else list(reversed(vs)))
        y += step
        row += 1
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
newobj('livery', bm, BLACK)

# ---- front end ------------------------------------------------------------
box('bumper_f', 1.56, 0.14, 0.15, 0, -2.07, 0.44, CHROME, bevel=0.03)
box('bumper_r', 1.56, 0.14, 0.15, 0, 2.07, 0.44, CHROME, bevel=0.03)
box('grille', 0.86, 0.05, 0.20, 0, -2.06, 0.63, BLACK, bevel=0.01)
for i in range(3):
    box('grille_slat_%d' % i, 0.84, 0.03, 0.018, 0, -2.08, 0.57 + i * 0.06, CHROME)
for sx in (-1, 1):
    # headlight: chrome bezel + lens
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.105, radius2=0.105, depth=0.05)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(math.radians(90), 3, 'X'))
    bmesh.ops.translate(bm, vec=Vector((sx * 0.52, -2.05, 0.63)), verts=bm.verts)
    newobj('head_bezel_%d' % sx, bm, CHROME)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.085, radius2=0.085, depth=0.03)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(math.radians(90), 3, 'X'))
    bmesh.ops.translate(bm, vec=Vector((sx * 0.52, -2.07, 0.63)), verts=bm.verts)
    newobj('head_lens_%d' % sx, bm, HEAD)
    box('indicator_f_%d' % sx, 0.16, 0.05, 0.07, sx * 0.60, -2.05, 0.52, AMBER, bevel=0.01)
    # rear lights
    box('tail_%d' % sx, 0.20, 0.05, 0.16, sx * 0.55, 2.06, 0.62, TAIL, bevel=0.012)
    box('indicator_r_%d' % sx, 0.20, 0.05, 0.06, sx * 0.55, 2.06, 0.51, AMBER, bevel=0.01)
    # mirrors
    box('mirror_arm_%d' % sx, 0.10, 0.03, 0.03, sx * 0.76, -0.62, 0.92, BLACK)
    box('mirror_%d' % sx, 0.05, 0.14, 0.09, sx * 0.83, -0.62, 0.95, BLACK, bevel=0.015)

box('plate_f', 0.34, 0.03, 0.11, 0, -2.09, 0.36, PLATE, bevel=0.005)
box('plate_r', 0.34, 0.03, 0.11, 0, 2.09, 0.36, PLATE, bevel=0.005)

# ---- roof sign ------------------------------------------------------------
box('sign_base', 0.42, 0.30, 0.04, 0, 0.20, 1.35, BLACK, bevel=0.01)
box('sign', 0.40, 0.26, 0.15, 0, 0.20, 1.44, SIGN, bevel=0.02)

# ---- wheels ---------------------------------------------------------------
def wheel(name, x, y, front):
    objs = []
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.31, radius2=0.31, depth=0.20)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(math.radians(90), 3, 'Y'))
    bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=0.03, segments=2, affect='EDGES', clamp_overlap=True)
    ob = newobj(name, bm, RUBBER)
    ob.location = (x, y, 0.31)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.19, radius2=0.19, depth=0.205)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(math.radians(90), 3, 'Y'))
    rim = newobj(name + '_rim', bm, CHROME)
    rim.parent = ob
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.07, radius2=0.07, depth=0.215)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(math.radians(90), 3, 'Y'))
    hub = newobj(name + '_hub', bm, BLACK)
    hub.parent = ob
    return ob

wheel('wheel_fl', 0.72, -1.32, True)
wheel('wheel_fr', -0.72, -1.32, True)
wheel('wheel_rl', 0.72, 1.33, False)
wheel('wheel_rr', -0.72, 1.33, False)


# ---- interior (visible from the cockpit camera) ---------------------------
box('dash', 1.30, 0.26, 0.16, 0, -0.72, 0.86, DARK, bevel=0.02)
box('dash_top', 1.28, 0.20, 0.03, 0, -0.66, 0.95, BLACK, bevel=0.01)
box('seat_driver', 0.46, 0.44, 0.10, 0.36, 0.12, 0.60, DARK, bevel=0.02)
box('seat_driver_back', 0.46, 0.10, 0.46, 0.36, 0.34, 0.84, DARK, bevel=0.02)
box('seat_pass', 0.46, 0.44, 0.10, -0.36, 0.12, 0.60, DARK, bevel=0.02)
box('seat_pass_back', 0.46, 0.10, 0.46, -0.36, 0.34, 0.84, DARK, bevel=0.02)
box('bench_rear', 1.24, 0.44, 0.10, 0, 1.02, 0.60, DARK, bevel=0.02)
box('bench_rear_back', 1.24, 0.10, 0.44, 0, 1.22, 0.82, DARK, bevel=0.02)
box('mirror_rear_view', 0.24, 0.03, 0.07, 0, -0.70, 1.24, BLACK, bevel=0.01)
# steering wheel: torus-ish ring + spokes, origin at the hub so it can spin
bm = bmesh.new()
bmesh.ops.create_circle(bm, cap_ends=False, segments=18, radius=0.19)
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(math.radians(70), 3, 'X'))
ring_ob = newobj('steering_wheel', bm, BLACK)
ring_ob.location = (0.36, -0.52, 0.92)
ring_ob.scale = (1, 1, 1)
for (dx, dz, sy) in ((0, 0.10, 0.03), (-0.10, -0.02, 0.03), (0.10, -0.02, 0.03)):
    box('spoke_%d_%d' % (int(dx * 100), int(dz * 100)), 0.02, 0.02, abs(dz) * 2 + 0.04,
        dx * 0.5, -0.52, 0.92 + dz * 0.5, BLACK, bevel=0.004)
box('column', 0.05, 0.24, 0.05, 0.36, -0.62, 0.86, BLACK)

# ---- export ---------------------------------------------------------------
bpy.ops.object.select_all(action='SELECT')
tris = sum(len(o.data.loop_triangles) for o in bpy.data.objects if o.type == 'MESH' and (o.data.calc_loop_triangles() or True))
print('TAXI_TRIANGLES', tris)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False,
                          export_apply=True, export_yup=True, export_materials='EXPORT')
print('TAXI_EXPORTED', OUT)
