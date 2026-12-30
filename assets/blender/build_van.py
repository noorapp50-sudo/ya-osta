# «يا أسطى» — the Egyptian microbus that fills the city traffic: a boxy van,
# flat nose, tall glass band, no branding.
# Run: blender -b --factory-startup -P build_van.py -- public/assets/vehicles/van.glb
# Axes: nose points -Y, up is +Z (glTF puts the nose at +Z, three.js forward).
# Real proportions: 4.70 m long, 1.72 m wide, 1.98 m tall.
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'public/assets/vehicles/van.glb'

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


BODY = mat('car_body', (0.88, 0.88, 0.85), 0.38, 0.12)
BLACK = mat('trim_black', (0.04, 0.04, 0.045), 0.55, 0.1)
DARK = mat('interior_dark', (0.07, 0.065, 0.06), 0.85)
CHROME = mat('chrome', (0.80, 0.81, 0.82), 0.14, 1.0)
GLASS = mat('glass', (0.045, 0.06, 0.075), 0.28, 0.0, alpha=0.62)
RUBBER = mat('rubber', (0.028, 0.028, 0.03), 0.92)
HEAD = mat('headlight', (0.95, 0.93, 0.82), 0.1, 0.0, emit=(1.0, 0.95, 0.78), emit_str=2.2)
TAIL = mat('taillight', (0.5, 0.05, 0.05), 0.2, 0.0, emit=(0.9, 0.08, 0.05), emit_str=1.6)
AMBER = mat('amber', (0.75, 0.42, 0.03), 0.25, 0.0, emit=(1.0, 0.55, 0.05), emit_str=1.0)
PLATE = mat('plate', (0.92, 0.92, 0.88), 0.4)

parts = []


def newobj(name, bm, material):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(material)
    bpy.context.collection.objects.link(ob)
    for p in ob.data.polygons:
        p.use_smooth = False
    parts.append(ob)
    return ob


def box(name, sx, sy, sz, x, y, z, material, bevel=0.0, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((sx, sy, sz)), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=bevel,
                        segments=2, affect='EDGES', profile=0.6, clamp_overlap=True)
    if rot is not None:
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=rot)
    bmesh.ops.translate(bm, vec=Vector((x, y, z)), verts=bm.verts)
    return newobj(name, bm, material)


def ring(half_w, z_bot, z_top, r):
    pts = []
    r = min(r, half_w * 0.9, (z_top - z_bot) * 0.45)
    for cx, cz, a0 in ((half_w - r, z_top - r, 0), (-half_w + r, z_top - r, 90),
                       (-half_w + r, z_bot + r, 180), (half_w - r, z_bot + r, 270)):
        for k in range(4):
            a = math.radians(a0 + k * 30)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def loft(name, stations, material):
    bm = bmesh.new()
    rings = [[bm.verts.new((x, y, z)) for (x, z) in ring(hw, zb, zt, r)]
             for (y, hw, zb, zt, r) in stations]
    n = len(rings[0])
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for k in range(n):
            k2 = (k + 1) % n
            bm.faces.new((a[k], a[k2], b[k2], b[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return newobj(name, bm, material)


# ---- one tall boxy shell: flat nose, upright sides, near-vertical tail -----
body = loft('body', [
    (-2.35, 0.80, 0.30, 1.86, 0.10),
    (-2.30, 0.85, 0.26, 1.92, 0.10),
    (-2.10, 0.86, 0.26, 1.96, 0.10),
    (-0.90, 0.86, 0.26, 1.98, 0.10),
    ( 0.90, 0.86, 0.26, 1.98, 0.10),
    ( 2.10, 0.86, 0.26, 1.96, 0.10),
    ( 2.30, 0.84, 0.28, 1.90, 0.10),
    ( 2.35, 0.79, 0.32, 1.84, 0.09),
], BODY)

# ---- wheel arches ---------------------------------------------------------
for wy in (-1.52, 1.50):
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.40, depth=0.42,
                                            location=(sx * 0.82, wy, 0.32),
                                            rotation=(0, math.radians(90), 0))
        cutter = bpy.context.object
        mod = body.modifiers.new('arch', 'BOOLEAN')
        mod.operation = 'DIFFERENCE'
        mod.solver = 'FAST'
        mod.object = cutter
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.modifier_apply(modifier='arch')
        bpy.data.objects.remove(cutter, do_unlink=True)

# ---- glass: a tall band down each side, a raked screen, a flat tail window -
for sx in (-1, 1):
    for (y0, y1, tag) in ((-0.95, 0.35, 'front'), (0.45, 1.05, 'slide'), (1.10, 2.05, 'rear')):
        box('glass_%s_%d' % (tag, sx), 0.03, (y1 - y0), 0.72,
            sx * 0.862, (y0 + y1) / 2, 1.52, GLASS, bevel=0.008)
    box('pillar_a_%d' % sx, 0.05, 0.10, 0.80, sx * 0.855, -1.02, 1.50, BODY, bevel=0.008)
    box('pillar_b_%d' % sx, 0.05, 0.10, 0.80, sx * 0.855, 0.40, 1.50, BODY, bevel=0.008)
    box('pillar_c_%d' % sx, 0.05, 0.10, 0.80, sx * 0.855, 1.08, 1.50, BODY, bevel=0.008)
    box('waist_%d' % sx, 0.02, 3.05, 0.05, sx * 0.868, 0.55, 1.12, CHROME)
    # sliding-door seam and handle
    box('seam_%d' % sx, 0.02, 0.04, 1.30, sx * 0.868, 0.42, 1.00, BLACK)
    box('handle_%d' % sx, 0.03, 0.16, 0.04, sx * 0.872, 0.60, 1.02, CHROME, bevel=0.008)
    box('mirror_arm_%d' % sx, 0.10, 0.04, 0.04, sx * 0.88, -1.30, 1.30, BLACK)
    box('mirror_%d' % sx, 0.05, 0.13, 0.22, sx * 0.95, -1.30, 1.30, BLACK, bevel=0.02)

# windscreen: raked back from the nose
box('windscreen', 1.60, 0.06, 0.80, 0, -2.26, 1.52, GLASS,
    rot=Matrix.Rotation(math.radians(12), 3, 'X'))
box('windscreen_frame', 1.64, 0.05, 0.06, 0, -2.32, 1.12, BODY, bevel=0.008)
box('tail_glass', 1.42, 0.05, 0.62, 0, 2.34, 1.50, GLASS)
box('roof', 1.64, 4.40, 0.05, 0, 0.0, 1.985, BODY, bevel=0.02)

# ---- front end: flat nose, square lamps, simple bumper --------------------
box('bumper_f', 1.70, 0.12, 0.20, 0, -2.40, 0.52, BODY, bevel=0.03)
box('grille', 1.10, 0.05, 0.16, 0, -2.36, 0.86, BLACK, bevel=0.01)
box('grille_bar', 1.14, 0.05, 0.04, 0, -2.37, 0.95, CHROME)
for sx in (-1, 1):
    box('head_%d' % sx, 0.30, 0.05, 0.18, sx * 0.60, -2.37, 0.86, HEAD, bevel=0.01)
    box('indicator_f_%d' % sx, 0.16, 0.05, 0.08, sx * 0.60, -2.37, 0.70, AMBER, bevel=0.008)
    box('tail_%d' % sx, 0.16, 0.05, 0.40, sx * 0.70, 2.37, 1.00, TAIL, bevel=0.01)
    box('indicator_r_%d' % sx, 0.16, 0.05, 0.10, sx * 0.70, 2.37, 0.74, AMBER, bevel=0.008)
box('bumper_r', 1.70, 0.12, 0.20, 0, 2.40, 0.52, BODY, bevel=0.03)
box('plate_f', 0.33, 0.03, 0.10, 0, -2.43, 0.42, PLATE, bevel=0.005)
box('plate_r', 0.33, 0.03, 0.10, 0, 2.43, 0.42, PLATE, bevel=0.005)

# ---- interior: seats in two rows, dash, wheel ----------------------------
box('interior_floor', 1.62, 4.30, 0.04, 0, 0.0, 0.60, DARK, bevel=0.01)
box('dash', 1.56, 0.34, 0.26, 0, -2.02, 1.05, DARK, bevel=0.02)
box('seat_d', 0.52, 0.46, 0.12, 0.34, -1.45, 0.86, DARK, bevel=0.02)
box('seat_d_back', 0.52, 0.12, 0.62, 0.34, -1.20, 1.20, DARK, bevel=0.02)
box('seat_p', 0.52, 0.46, 0.12, -0.34, -1.45, 0.86, DARK, bevel=0.02)
box('seat_p_back', 0.52, 0.12, 0.62, -0.34, -1.20, 1.20, DARK, bevel=0.02)
box('bench_1', 1.50, 0.44, 0.12, 0, 0.05, 0.86, DARK, bevel=0.02)
box('bench_1_back', 1.50, 0.12, 0.58, 0, 0.30, 1.18, DARK, bevel=0.02)
box('bench_2', 1.50, 0.44, 0.12, 0, 1.30, 0.86, DARK, bevel=0.02)
box('bench_2_back', 1.50, 0.12, 0.58, 0, 1.55, 1.18, DARK, bevel=0.02)
bm = bmesh.new()
bmesh.ops.create_circle(bm, cap_ends=False, segments=18, radius=0.19)
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(70), 3, 'X'))
wheel_ring = newobj('steering_wheel', bm, BLACK)
wheel_ring.location = (0.34, -1.90, 1.10)

# ---- wheels ---------------------------------------------------------------
def wheel(name, x, y):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.32, radius2=0.32, depth=0.20)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
    bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=0.028, segments=2,
                    affect='EDGES', clamp_overlap=True)
    ob = newobj(name, bm, RUBBER)
    ob.location = (x, y, 0.32)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.19, radius2=0.19, depth=0.206)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
    rim = newobj(name + '_rim', bm, CHROME)
    rim.parent = ob
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.07, radius2=0.07, depth=0.215)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
    hub = newobj(name + '_hub', bm, BLACK)
    hub.parent = ob
    return ob


wheel('wheel_fl', 0.74, -1.52)
wheel('wheel_fr', -0.74, -1.52)
wheel('wheel_rl', 0.74, 1.50)
wheel('wheel_rr', -0.74, 1.50)

bpy.ops.object.select_all(action='SELECT')
tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
print('VAN_TRIANGLES', tris)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False,
                          export_apply=True, export_yup=True, export_materials='EXPORT')
print('VAN_EXPORTED', OUT)

if '--render' in sys.argv:
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.device = 'CPU'
    scene.render.resolution_x = 720
    scene.render.resolution_y = 540
    world = bpy.data.worlds.new('W')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.45, 0.55, 0.7, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 1.2
    scene.world = world
    bpy.ops.object.light_add(type='SUN', location=(6, -8, 12))
    sun = bpy.context.object
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(50), 0, math.radians(35))
    bpy.ops.object.camera_add(location=(0, -9, 2))
    cam = bpy.context.object
    scene.camera = cam
    views = {'front34': (5.6, -7.0, 2.6), 'side': (9.5, 0.2, 1.8)}
    for name, loc in views.items():
        cam.location = Vector(loc)
        d = Vector((0, 0, 1.0)) - Vector(loc)
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = '/tmp/van_%s.png' % name
        bpy.ops.render.render(write_still=True)
        print('RENDERED', scene.render.filepath)
