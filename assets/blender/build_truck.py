# «يا أسطى» — the small flatbed truck that shares the city traffic: a square cab
# and an open bed with low side boards.
# Run: blender -b --factory-startup -P build_truck.py -- public/assets/vehicles/truck.glb
# Axes: nose points -Y, up is +Z (glTF puts the nose at +Z, three.js forward).
# Real proportions: 5.10 m long, 1.78 m wide, 2.05 m tall.
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'public/assets/vehicles/truck.glb'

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



# ---- chassis rail that the cab and the bed both sit on -------------------
box('chassis', 1.56, 4.95, 0.22, 0, 0.0, 0.62, DARK, bevel=0.02)

# ---- cab: square, upright, windscreen raked a little ---------------------
cab = loft('cab', [
    (-2.50, 0.82, 0.28, 1.86, 0.09),
    (-2.44, 0.87, 0.26, 1.94, 0.09),
    (-1.90, 0.88, 0.26, 1.98, 0.09),
    (-0.62, 0.88, 0.26, 1.98, 0.09),
    (-0.52, 0.87, 0.26, 1.94, 0.09),
    (-0.46, 0.82, 0.28, 1.86, 0.09),
], BODY)

for wy in (-1.62, 1.58):
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.40, depth=0.44,
                                            location=(sx * 0.84, wy, 0.34),
                                            rotation=(0, math.radians(90), 0))
        cutter = bpy.context.object
        mod = cab.modifiers.new('arch', 'BOOLEAN')
        mod.operation = 'DIFFERENCE'
        mod.solver = 'FAST'
        mod.object = cutter
        bpy.context.view_layer.objects.active = cab
        bpy.ops.object.modifier_apply(modifier='arch')
        bpy.data.objects.remove(cutter, do_unlink=True)

for sx in (-1, 1):
    box('door_glass_%d' % sx, 0.03, 1.05, 0.66, sx * 0.882, -1.28, 1.52, GLASS, bevel=0.008)
    box('door_seam_%d' % sx, 0.02, 0.04, 1.24, sx * 0.888, -0.70, 0.98, BLACK)
    box('handle_%d' % sx, 0.03, 0.16, 0.04, sx * 0.892, -0.95, 1.02, CHROME, bevel=0.008)
    box('mirror_arm_%d' % sx, 0.11, 0.04, 0.04, sx * 0.90, -1.86, 1.34, BLACK)
    box('mirror_%d' % sx, 0.05, 0.13, 0.24, sx * 0.97, -1.86, 1.34, BLACK, bevel=0.02)

box('windscreen', 1.66, 0.06, 0.74, 0, -2.40, 1.54, GLASS,
    rot=Matrix.Rotation(math.radians(10), 3, 'X'))
box('cab_roof', 1.74, 2.00, 0.06, 0, -1.50, 1.995, BODY, bevel=0.02)
box('cab_back', 1.70, 0.06, 0.70, 0, -0.50, 1.52, GLASS)

# ---- bed: floor, side boards, tailgate, wheel tubs ----------------------
box('bed_floor', 1.70, 2.90, 0.10, 0, 1.00, 0.76, BODY, bevel=0.01)
for sx in (-1, 1):
    box('bed_side_%d' % sx, 0.07, 2.90, 0.52, sx * 0.855, 1.00, 1.05, BODY, bevel=0.015)
    box('bed_rail_%d' % sx, 0.10, 2.92, 0.06, sx * 0.855, 1.00, 1.33, CHROME)
box('tailgate', 1.72, 0.08, 0.52, 0, 2.44, 1.05, BODY, bevel=0.015)
box('bed_head', 1.70, 0.08, 0.62, 0, -0.46, 1.10, BODY, bevel=0.015)
for sx in (-1, 1):
    box('tub_%d' % sx, 0.30, 1.05, 0.30, sx * 0.70, 1.55, 0.92, BODY, bevel=0.02)

# ---- front end ----------------------------------------------------------
box('bumper_f', 1.74, 0.12, 0.20, 0, -2.56, 0.52, BODY, bevel=0.03)
box('grille', 1.14, 0.05, 0.16, 0, -2.52, 0.88, BLACK, bevel=0.01)
box('grille_bar', 1.18, 0.05, 0.04, 0, -2.53, 0.97, CHROME)
for sx in (-1, 1):
    box('head_%d' % sx, 0.30, 0.05, 0.18, sx * 0.62, -2.53, 0.88, HEAD, bevel=0.01)
    box('indicator_f_%d' % sx, 0.16, 0.05, 0.08, sx * 0.62, -2.53, 0.72, AMBER, bevel=0.008)
    box('tail_%d' % sx, 0.16, 0.05, 0.26, sx * 0.72, 2.48, 1.00, TAIL, bevel=0.01)
box('bumper_r', 1.74, 0.10, 0.16, 0, 2.49, 0.50, BODY, bevel=0.03)
box('plate_f', 0.33, 0.03, 0.10, 0, -2.59, 0.42, PLATE, bevel=0.005)
box('plate_r', 0.33, 0.03, 0.10, 0, 2.52, 0.42, PLATE, bevel=0.005)

# ---- interior: dash, two seats, wheel ----------------------------------
box('dash', 1.60, 0.32, 0.24, 0, -2.16, 1.06, DARK, bevel=0.02)
box('seat_d', 0.52, 0.46, 0.12, 0.34, -1.55, 0.86, DARK, bevel=0.02)
box('seat_d_back', 0.52, 0.12, 0.62, 0.34, -1.30, 1.20, DARK, bevel=0.02)
box('seat_p', 0.52, 0.46, 0.12, -0.34, -1.55, 0.86, DARK, bevel=0.02)
box('seat_p_back', 0.52, 0.12, 0.62, -0.34, -1.30, 1.20, DARK, bevel=0.02)
bm = bmesh.new()
bmesh.ops.create_circle(bm, cap_ends=False, segments=18, radius=0.19)
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(70), 3, 'X'))
wheel_ring = newobj('steering_wheel', bm, BLACK)
wheel_ring.location = (0.34, -2.04, 1.12)

# ---- wheels -------------------------------------------------------------
def wheel(name, x, y):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.36, radius2=0.36, depth=0.22)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
    bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=0.028, segments=2,
                    affect='EDGES', clamp_overlap=True)
    ob = newobj(name, bm, RUBBER)
    ob.location = (x, y, 0.36)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.20, radius2=0.20, depth=0.226)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
    rim = newobj(name + '_rim', bm, CHROME)
    rim.parent = ob
    return ob

wheel('wheel_fl', 0.76, -1.62)
wheel('wheel_fr', -0.76, -1.62)
wheel('wheel_rl', 0.76, 1.58)
wheel('wheel_rr', -0.76, 1.58)

bpy.ops.object.select_all(action='SELECT')
tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
print('TRUCK_TRIANGLES', tris)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False,
                          export_apply=True, export_yup=True, export_materials='EXPORT')
print('TRUCK_EXPORTED', OUT)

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
    for name, loc in {'front34': (6.0, -7.4, 2.8), 'side': (10.0, 0.2, 2.0)}.items():
        cam.location = Vector(loc)
        d = Vector((0, 0, 1.0)) - Vector(loc)
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = '/tmp/truck_%s.png' % name
        bpy.ops.render.render(write_still=True)
        print('RENDERED', scene.render.filepath)
