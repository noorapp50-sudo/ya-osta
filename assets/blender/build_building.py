# Builds the modular Egyptian residential building for «يا أسطى» and exports GLB.
# Run: blender -b -P build_building.py -- <output.glb>
import bpy
import bmesh
import math
import sys
from mathutils import Vector

out_path = sys.argv[-1] if sys.argv[-1].endswith('.glb') else '/tmp/building.glb'

# ---- clean scene -------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.engine = 'BLENDER_EEVEE'


def material(name, colour, roughness=0.85, metallic=0.0, emission=None, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*colour, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if emission is not None:
        key = 'Emission Color' if 'Emission Color' in bsdf.inputs else 'Emission'
        bsdf.inputs[key].default_value = (*emission, 1.0)
        if 'Emission Strength' in bsdf.inputs:
            bsdf.inputs['Emission Strength'].default_value = 3.0
    if alpha < 1.0:
        bsdf.inputs['Alpha'].default_value = alpha
        mat.blend_method = 'BLEND'
    return mat


plaster = material('plaster', (0.82, 0.74, 0.60), 0.92)
plaster_dark = material('plaster_dark', (0.62, 0.55, 0.44), 0.9)
concrete = material('concrete', (0.55, 0.53, 0.50), 0.95)
glass = material('glass', (0.35, 0.45, 0.5), 0.08, 0.0, None, 0.45)
metal = material('metal', (0.45, 0.47, 0.5), 0.35, 0.9)
wood = material('wood', (0.32, 0.2, 0.11), 0.7)
sign = material('sign', (0.05, 0.05, 0.06), 0.4, 0.0, (1.0, 0.75, 0.25))

parts = []


def box(name, size, location, mat, rotation=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel > 0:
        mod = obj.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
    parts.append(obj)
    return obj


def cylinder(name, radius, depth, location, mat, rotation=(0, 0, 0), vertices=16):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, location=location, rotation=rotation, vertices=vertices)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    parts.append(obj)
    return obj


W, D, FLOORS = 14.0, 12.0, 6
FLOOR_H = 3.0
H = FLOORS * FLOOR_H

# ---- main mass ---------------------------------------------------------
box('mass', (W, D, H), (0, 0, H / 2), plaster, bevel=0.06)
# floor bands
for f in range(1, FLOORS):
    box(f'band_{f}', (W + 0.22, D + 0.22, 0.18), (0, 0, f * FLOOR_H), plaster_dark)
# parapet
box('parapet', (W + 0.2, D + 0.2, 0.9), (0, 0, H + 0.45), plaster_dark)
box('parapet_cap', (W + 0.35, D + 0.35, 0.12), (0, 0, H + 0.95), concrete)

# ---- windows -----------------------------------------------------------
win_w, win_h = 1.5, 1.5
for f in range(1, FLOORS):
    z = f * FLOOR_H + 1.45
    for i in range(-2, 3):
        x = i * 2.5
        # recess
        box(f'recess_f{f}_{i}', (win_w + 0.16, 0.22, win_h + 0.16), (x, D / 2 - 0.02, z), concrete)
        # glass
        box(f'glass_f{f}_{i}', (win_w, 0.06, win_h), (x, D / 2 + 0.06, z), glass)
        # frame
        box(f'frame_f{f}_{i}', (win_w + 0.1, 0.08, 0.08), (x, D / 2 + 0.1, z + win_h / 2), plaster_dark)
        box(f'sill_f{f}_{i}', (win_w + 0.24, 0.2, 0.1), (x, D / 2 + 0.12, z - win_h / 2 - 0.05), concrete)
        # side windows on the end walls
    for j in range(-1, 2):
        y = j * 3.4
        box(f'recess_side_f{f}_{j}', (0.22, win_w + 0.16, win_h + 0.16), (W / 2 - 0.02, y, z), concrete)
        box(f'glass_side_f{f}_{j}', (0.06, win_w, win_h), (W / 2 + 0.06, y, z), glass)

# ---- balconies on the street face -------------------------------------
for f in range(2, FLOORS):
    z = f * FLOOR_H
    for i in (-1, 1):
        x = i * 4.6
        box(f'balcony_f{f}_{i}', (3.6, 1.4, 0.16), (x, D / 2 + 0.7, z + 0.1), concrete)
        # railing
        box(f'rail_top_f{f}_{i}', (3.6, 0.08, 0.08), (x, D / 2 + 1.38, z + 1.1), metal)
        for k in range(7):
            box(f'rail_bar_f{f}_{i}_{k}', (0.05, 0.05, 1.0), (x - 1.65 + k * 0.55, D / 2 + 1.38, z + 0.6), metal)

# ---- AC units ----------------------------------------------------------
for f in range(1, FLOORS):
    z = f * FLOOR_H + 0.75
    for i in (-2, 0, 2):
        box(f'ac_f{f}_{i}', (0.85, 0.45, 0.6), (i * 2.5 + 1.1, D / 2 + 0.35, z), metal)

# ---- ground floor shop -------------------------------------------------
box('shop_recess', (W - 1.2, 0.5, 2.6), (0, D / 2 - 0.1, 1.45), plaster_dark)
box('shop_glass', (W - 2.0, 0.1, 2.0), (0, D / 2 + 0.18, 1.35), glass)
box('shop_door', (1.6, 0.12, 2.3), (-2.2, D / 2 + 0.2, 1.2), wood)
box('shop_sign', (W - 2.4, 0.35, 0.8), (0, D / 2 + 0.3, 3.0), sign)
box('awning', (W - 2.2, 1.6, 0.1), (0, D / 2 + 0.9, 3.5), material('awning_cloth', (0.65, 0.16, 0.12), 0.85))

# ---- roof: tanks and stair bulkhead -----------------------------------
box('bulkhead', (3.2, 3.0, 2.4), (-3.4, -2.2, H + 1.2), concrete)
for i, (x, y) in enumerate([(2.6, -2.4), (4.6, -2.4), (2.6, -0.2)]):
    cylinder(f'tank_{i}', 0.85, 1.6, (x, y, H + 1.6), metal, vertices=16)
    box(f'tank_base_{i}', (1.9, 1.9, 0.12), (x, y, H + 0.78), concrete)

# ---- join by material to keep draw calls low ---------------------------
bpy.ops.object.select_all(action='DESELECT')
for obj in parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.convert(target='MESH')
bpy.ops.object.select_all(action='DESELECT')

# group objects per material and join
by_material = {}
for obj in bpy.context.scene.objects:
    if obj.type != 'MESH':
        continue
    mat = obj.data.materials[0] if obj.data.materials else None
    key = mat.name if mat else 'none'
    by_material.setdefault(key, []).append(obj)

joined = []
for key, objs in by_material.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    joined.append(bpy.context.object)

tris = sum(len(o.data.loop_triangles) for o in joined if o.data.loop_triangles or o.data.calc_loop_triangles() is None)
print('MESHES', len(joined), 'TRIS', tris)

bpy.ops.export_scene.gltf(filepath=out_path, export_format='GLB', export_apply=True, export_yup=True)
print('EXPORTED', out_path)
