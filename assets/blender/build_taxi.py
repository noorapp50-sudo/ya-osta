# «يا أسطى» — the classic white Egyptian taxi (Fiat 128 / Skoda Felicia silhouette).
# Run: blender -b --factory-startup -P build_taxi.py -- public/assets/vehicles/taxi.glb
# Axes: nose points -Y, up is +Z, so glTF puts the nose at +Z (three.js forward).
# Real proportions: 4.30 m long, 1.70 m wide, 1.45 m tall, cabin ~45% of the length.
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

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

CREAM = mat('body_cream', (0.90, 0.90, 0.87), 0.30, 0.05)
BLACK = mat('trim_black', (0.04, 0.04, 0.045), 0.55, 0.1)
DARK  = mat('interior_dark', (0.07, 0.065, 0.06), 0.85)
CHROME= mat('chrome', (0.80, 0.81, 0.82), 0.14, 1.0)
GLASS = mat('glass', (0.045, 0.06, 0.075), 0.28, 0.0, alpha=0.62)
RUBBER= mat('rubber', (0.028, 0.028, 0.03), 0.92)
HEAD  = mat('headlight', (0.95, 0.93, 0.82), 0.1, 0.0, emit=(1.0, 0.95, 0.78), emit_str=2.2)
TAIL  = mat('taillight', (0.5, 0.05, 0.05), 0.2, 0.0, emit=(0.9, 0.08, 0.05), emit_str=1.6)
AMBER = mat('amber', (0.75, 0.42, 0.03), 0.25, 0.0, emit=(1.0, 0.55, 0.05), emit_str=1.0)
PLATE = mat('plate', (0.92, 0.92, 0.88), 0.4)
SIGN  = mat('roof_sign', (0.93, 0.80, 0.20), 0.4, 0.0, emit=(1.0, 0.85, 0.25), emit_str=0.8)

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

def box(name, sx, sy, sz, x, y, z, material, bevel=0.0, origin=None, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((sx, sy, sz)), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=bevel,
                        segments=2, affect='EDGES', profile=0.6, clamp_overlap=True)
    if rot is not None:
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=rot)
    bmesh.ops.translate(bm, vec=Vector((x, y, z)), verts=bm.verts)
    if origin is not None:
        bmesh.ops.translate(bm, vec=Vector((-origin[0], -origin[1], -origin[2])), verts=bm.verts)
    ob = newobj(name, bm, material)
    if origin is not None:
        ob.location = Vector(origin)
    return ob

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

# ---- lower body: short bonnet, boxy boot ----------------------------------
body = loft('body', [
    (-2.15, 0.66, 0.30, 0.74, 0.07),
    (-2.02, 0.80, 0.26, 0.80, 0.09),
    (-1.35, 0.85, 0.24, 0.86, 0.09),
    (-0.62, 0.85, 0.24, 0.88, 0.09),
    ( 0.60, 0.85, 0.24, 0.88, 0.09),
    ( 1.30, 0.84, 0.25, 0.88, 0.09),
    ( 1.96, 0.80, 0.27, 0.86, 0.09),
    ( 2.15, 0.68, 0.31, 0.80, 0.07),
], CREAM)

# ---- wheel arches cut into the body ---------------------------------------
for wy in (-1.32, 1.30):
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.40, depth=0.40,
                                            location=(sx * 0.82, wy, 0.29),
                                            rotation=(0, math.radians(90), 0))
        cutter = bpy.context.object
        mod = body.modifiers.new('arch', 'BOOLEAN')
        mod.operation = 'DIFFERENCE'
        mod.solver = 'FAST'
        mod.object = cutter
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.modifier_apply(modifier='arch')
        bpy.data.objects.remove(cutter, do_unlink=True)

# ---- greenhouse: 45% of the length, raked pillars, slight roof crown ------
cabin = loft('cabin', [
    (-0.62, 0.78, 0.84, 0.88, 0.04),
    (-0.34, 0.76, 0.84, 1.39, 0.09),
    (-0.16, 0.75, 0.84, 1.44, 0.10),
    ( 0.42, 0.75, 0.84, 1.45, 0.10),
    ( 0.96, 0.75, 0.84, 1.44, 0.10),
    ( 1.16, 0.76, 0.84, 1.36, 0.09),
    ( 1.36, 0.78, 0.84, 0.90, 0.04),
], GLASS)

box('roof', 1.50, 1.06, 0.045, 0, 0.40, 1.455, CREAM, bevel=0.02)
# dark cabin floor: without it the cream body top shows through the glass and the
# whole greenhouse reads as a white box
box('interior_floor', 1.46, 1.94, 0.03, 0, 0.37, 0.875, DARK, bevel=0.01)
box('headliner', 1.44, 1.02, 0.025, 0, 0.40, 1.425, DARK, bevel=0.01)

# slanted pillars (A and C), upright B
A_ROT = Matrix.Rotation(math.radians(33), 3, 'X')
C_ROT = Matrix.Rotation(math.radians(-27), 3, 'X')
for sx in (-1, 1):
    box('pillar_b_%d' % sx, 0.055, 0.08, 0.60, sx * 0.752, 0.42, 1.15, CREAM, bevel=0.008)
    box('pillar_c_%d' % sx, 0.06, 0.50, 0.08, sx * 0.745, 1.16, 1.13, CREAM, bevel=0.008, rot=C_ROT)
    box('belt_%d' % sx, 0.02, 2.05, 0.03, sx * 0.765, 0.36, 0.865, CHROME)
    # rain gutter along the roof edge
    box('gutter_%d' % sx, 0.025, 1.15, 0.03, sx * 0.755, 0.40, 1.435, CREAM)

# ---- doors (hinge at the front edge, panel runs toward -Z) ----------------
for sx in (-1, 1):
    for (y0, y1, tag) in ((-0.60, 0.40, 'f'), (0.42, 1.32, 'r')):
        side = 'l' if sx > 0 else 'r'
        box('door_%s%s' % (tag, side), 0.035, (y1 - y0) - 0.02, 0.52,
            sx * 0.855, (y0 + y1) / 2, 0.56, CREAM, bevel=0.012,
            origin=(sx * 0.855, y0, 0.56))
        box('handle_%s%s' % (tag, side), 0.03, 0.15, 0.035,
            sx * 0.872, y0 + 0.26, 0.76, CHROME, bevel=0.008)

# ---- checker livery band --------------------------------------------------
bm = bmesh.new()
step, h = 0.105, 0.05
for sx in (-1, 1):
    row, y = 0, -1.30
    while y < 1.45:
        for r in (0, 1):
            if (row + r) % 2 == 0:
                x = sx * 0.857
                vs = [bm.verts.new((x, y, 0.585 + r * h)),
                      bm.verts.new((x, y + step, 0.585 + r * h)),
                      bm.verts.new((x, y + step, 0.585 + (r + 1) * h)),
                      bm.verts.new((x, y, 0.585 + (r + 1) * h))]
                bm.faces.new(vs if sx > 0 else list(reversed(vs)))
        y += step
        row += 1
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
newobj('livery', bm, BLACK)

# ---- front end: chrome bumpers, moustache grille, round lamps -------------
box('bumper_f', 1.66, 0.13, 0.14, 0, -2.17, 0.44, CHROME, bevel=0.03)
box('bumper_r', 1.66, 0.13, 0.14, 0, 2.17, 0.44, CHROME, bevel=0.03)
box('grille', 0.72, 0.05, 0.15, 0, -2.15, 0.60, BLACK, bevel=0.01)
box('moustache', 0.78, 0.05, 0.045, 0, -2.16, 0.66, CHROME, bevel=0.01)
for i in range(2):
    box('grille_slat_%d' % i, 0.70, 0.04, 0.016, 0, -2.16, 0.56 + i * 0.045, CHROME)
for sx in (-1, 1):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=18, radius1=0.10, radius2=0.10, depth=0.05)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
    bmesh.ops.translate(bm, vec=Vector((sx * 0.55, -2.14, 0.64)), verts=bm.verts)
    newobj('head_bezel_%d' % sx, bm, CHROME)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=18, radius1=0.082, radius2=0.082, depth=0.03)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
    bmesh.ops.translate(bm, vec=Vector((sx * 0.55, -2.16, 0.64)), verts=bm.verts)
    newobj('head_lens_%d' % sx, bm, HEAD)
    box('indicator_f_%d' % sx, 0.15, 0.05, 0.06, sx * 0.62, -2.14, 0.50, AMBER, bevel=0.01)
    box('tail_%d' % sx, 0.19, 0.05, 0.20, sx * 0.60, 2.15, 0.62, TAIL, bevel=0.012)
    box('indicator_r_%d' % sx, 0.19, 0.05, 0.055, sx * 0.60, 2.15, 0.50, AMBER, bevel=0.008)
    box('mirror_arm_%d' % sx, 0.09, 0.03, 0.03, sx * 0.81, -0.50, 0.94, BLACK)
    box('mirror_%d' % sx, 0.045, 0.13, 0.085, sx * 0.88, -0.50, 0.97, BLACK, bevel=0.015)

box('plate_f', 0.33, 0.03, 0.10, 0, -2.20, 0.35, PLATE, bevel=0.005)
box('plate_r', 0.33, 0.03, 0.10, 0, 2.20, 0.35, PLATE, bevel=0.005)
box('exhaust', 0.06, 0.16, 0.06, 0.42, 2.20, 0.28, BLACK)

# ---- roof taxi sign -------------------------------------------------------
box('sign_base', 0.34, 0.22, 0.03, 0, 0.30, 1.475, BLACK, bevel=0.008)
box('sign', 0.36, 0.24, 0.15, 0, 0.30, 1.565, SIGN, bevel=0.02)
def sign_text(body, y, face_back):
    """Flat lettering on the roof sign. Blender's built-in font is Latin only."""
    bpy.ops.object.text_add(location=(0, y, 1.545))
    txt = bpy.context.object
    txt.data.body = body
    txt.data.size = 0.105
    txt.data.align_x = 'CENTER'
    txt.data.align_y = 'CENTER'
    txt.data.extrude = 0.004
    rot = Matrix.Rotation(math.radians(-90 if face_back else 90), 3, 'X')
    if face_back:
        # the rear face reads mirrored without this: seen from +Y the text's
        # local +X runs the other way round the screen
        rot = rot @ Matrix.Rotation(math.radians(180), 3, 'Z')
    txt.rotation_euler = rot.to_euler()
    bpy.context.view_layer.objects.active = txt
    bpy.ops.object.convert(target='MESH')
    ob = bpy.context.object
    ob.name = 'sign_text_back' if face_back else 'sign_text_front'
    ob.data.materials.clear()
    ob.data.materials.append(BLACK)
    return ob

sign_text('TAXI', 0.30 - 0.121, False)
sign_text('TAXI', 0.30 + 0.121, True)

# ---- interior -------------------------------------------------------------
box('dash', 1.42, 0.24, 0.15, 0, -0.50, 0.86, DARK, bevel=0.02)
box('dash_top', 1.40, 0.18, 0.03, 0, -0.46, 0.94, BLACK, bevel=0.01)
box('seat_driver', 0.48, 0.42, 0.10, 0.34, 0.18, 0.60, DARK, bevel=0.02)
box('seat_driver_back', 0.48, 0.10, 0.46, 0.34, 0.40, 0.84, DARK, bevel=0.02)
box('seat_pass', 0.48, 0.42, 0.10, -0.34, 0.18, 0.60, DARK, bevel=0.02)
box('seat_pass_back', 0.48, 0.10, 0.46, -0.34, 0.40, 0.84, DARK, bevel=0.02)
box('bench_rear', 1.34, 0.42, 0.10, 0, 1.02, 0.60, DARK, bevel=0.02)
box('bench_rear_back', 1.34, 0.10, 0.42, 0, 1.20, 0.82, DARK, bevel=0.02)
box('mirror_rear_view', 0.24, 0.03, 0.07, 0, -0.48, 1.28, BLACK, bevel=0.01)
bm = bmesh.new()
bmesh.ops.create_circle(bm, cap_ends=False, segments=18, radius=0.18)
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(68), 3, 'X'))
ring_ob = newobj('steering_wheel', bm, BLACK)
ring_ob.location = (0.34, -0.34, 0.92)
for (dx, dz) in ((0, 0.09), (-0.09, -0.02), (0.09, -0.02)):
    box('spoke_%d_%d' % (int(dx * 100), int(dz * 100)), 0.018, 0.018, abs(dz) * 2 + 0.035,
        dx * 0.5, -0.34, 0.92 + dz * 0.5, BLACK, bevel=0.003)
box('column', 0.05, 0.22, 0.05, 0.34, -0.44, 0.87, BLACK)

# ---- wheels ---------------------------------------------------------------
def wheel(name, x, y):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.29, radius2=0.29, depth=0.19)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
    bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=0.028, segments=2,
                    affect='EDGES', clamp_overlap=True)
    ob = newobj(name, bm, RUBBER)
    ob.location = (x, y, 0.29)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.175, radius2=0.175, depth=0.196)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
    rim = newobj(name + '_rim', bm, CHROME)
    rim.parent = ob
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.062, radius2=0.062, depth=0.205)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
    hub = newobj(name + '_hub', bm, BLACK)
    hub.parent = ob
    return ob

wheel('wheel_fl', 0.74, -1.32)
wheel('wheel_fr', -0.74, -1.32)
wheel('wheel_rl', 0.74, 1.30)
wheel('wheel_rr', -0.74, 1.30)

# ---- export ---------------------------------------------------------------
bpy.ops.object.select_all(action='SELECT')
tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
print('TAXI_TRIANGLES', tris)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False,
                          export_apply=True, export_yup=True, export_materials='EXPORT')
print('TAXI_EXPORTED', OUT)

# ---- optional preview renders (for eyeballing the model without the browser) --
if '--render' in sys.argv:
    import os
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
    views = {'front34': (5.2, -6.4, 2.2), 'side': (9.0, 0.2, 1.6), 'rear34': (-5.0, 6.6, 2.2)}
    for name, loc in views.items():
        cam.location = Vector(loc)
        d = Vector((0, 0, 0.75)) - Vector(loc)
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = '/tmp/taxi_%s.png' % name
        bpy.ops.render.render(write_still=True)
        print('RENDERED', scene.render.filepath)
