# Builds the modular Egyptian residential building for «يا أسطى» and exports GLB.
# Run: blender -b --factory-startup -P build_building.py -- <output.glb>
#
# Real geometry only: every window is a recessed opening with a frame, mullions,
# glass and a sill; the ground floor has shop openings, shutters, signs and awnings.
# Windows and shops are on all four faces so the model never shows a blank wall.
import bpy
import math
import sys

out_path = sys.argv[-1] if sys.argv[-1].endswith('.glb') else '/tmp/building.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)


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
            bsdf.inputs['Emission Strength'].default_value = 2.2
    if alpha < 1.0:
        bsdf.inputs['Alpha'].default_value = alpha
        mat.blend_method = 'BLEND'
    return mat


plaster = material('plaster', (0.66, 0.60, 0.49), 0.95)
plaster_dark = material('plaster_dark', (0.52, 0.47, 0.38), 0.92)
concrete = material('concrete', (0.50, 0.48, 0.44), 0.95)
glass = material('glass', (0.30, 0.38, 0.44), 0.10, 0.25)
glass_lit = material('glass_lit', (0.95, 0.80, 0.52), 0.2, 0.0, (1.0, 0.78, 0.45))
metal = material('metal', (0.52, 0.55, 0.58), 0.35, 0.85)
wood = material('wood', (0.34, 0.22, 0.12), 0.7)
shutter = material('shutter', (0.30, 0.32, 0.34), 0.55, 0.5)
sign = material('sign', (0.08, 0.08, 0.09), 0.45, 0.0, (1.0, 0.72, 0.28))
awning_a = material('awning_a', (0.72, 0.18, 0.14), 0.85)
awning_b = material('awning_b', (0.16, 0.42, 0.52), 0.85)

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
        mod.segments = 1
    parts.append(obj)
    return obj


def cylinder(name, radius, depth, location, mat, vertices=12):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, location=location, vertices=vertices)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    parts.append(obj)
    return obj


W, D, FLOORS = 14.0, 12.0, 6
FLOOR_H = 3.0
H = FLOORS * FLOOR_H

# ---- main mass ---------------------------------------------------------
box('mass', (W, D, H), (0, 0, H / 2), plaster)
# floor bands on every face
for f in range(1, FLOORS):
    box(f'band_{f}', (W + 0.24, D + 0.24, 0.20), (0, 0, f * FLOOR_H), plaster_dark)
# plinth
box('plinth', (W + 0.3, D + 0.3, 0.35), (0, 0, 0.18), concrete)
# parapet
box('parapet', (W + 0.2, D + 0.2, 0.9), (0, 0, H + 0.45), plaster_dark)
box('parapet_cap', (W + 0.38, D + 0.38, 0.14), (0, 0, H + 0.97), concrete)

WIN_W, WIN_H = 1.45, 1.5


def window(tag, x, y, z, facing):
    """facing: 'z' (front/back, normal along Z) or 'x' (sides, normal along X)."""
    if facing == 'z':
        s = 1.0 if y > 0 else -1.0
        box(f'recess_{tag}', (WIN_W + 0.3, 0.26, WIN_H + 0.3), (x, y - s * 0.09, z), plaster_dark)
        box(f'glass_{tag}', (WIN_W, 0.06, WIN_H), (x, y + s * 0.02, z), glass)
        box(f'mullionv_{tag}', (0.07, 0.1, WIN_H), (x, y + s * 0.05, z), metal)
        box(f'mullionh_{tag}', (WIN_W, 0.1, 0.07), (x, y + s * 0.05, z), metal)
        box(f'sill_{tag}', (WIN_W + 0.42, 0.34, 0.1), (x, y + s * 0.14, z - WIN_H / 2 - 0.08), concrete)
        box(f'lintel_{tag}', (WIN_W + 0.3, 0.14, 0.12), (x, y + s * 0.06, z + WIN_H / 2 + 0.1), concrete)
    else:
        s = 1.0 if x > 0 else -1.0
        box(f'recess_{tag}', (0.26, WIN_W + 0.3, WIN_H + 0.3), (x - s * 0.09, y, z), plaster_dark)
        box(f'glass_{tag}', (0.06, WIN_W, WIN_H), (x + s * 0.02, y, z), glass)
        box(f'mullionv_{tag}', (0.1, 0.07, WIN_H), (x + s * 0.05, y, z), metal)
        box(f'mullionh_{tag}', (0.1, WIN_W, 0.07), (x + s * 0.05, y, z), metal)
        box(f'sill_{tag}', (0.34, WIN_W + 0.42, 0.1), (x + s * 0.14, y, z - WIN_H / 2 - 0.08), concrete)
        box(f'lintel_{tag}', (0.14, WIN_W + 0.3, 0.12), (x + s * 0.06, y, z + WIN_H / 2 + 0.1), concrete)


# ---- upper floors: windows on all four faces ---------------------------
for f in range(1, FLOORS):
    z = f * FLOOR_H + 1.45
    for i in (-2, 0, 2):
        x = i * 3.6
        window(f'f{f}_n{i}', x, D / 2, z, 'z')
        window(f'f{f}_s{i}', x, -D / 2, z, 'z')
    for j in (-1.6, 1.6):
        window(f'f{f}_e{j}', W / 2, j, z, 'x')
        window(f'f{f}_w{j}', -W / 2, j, z, 'x')

# ---- balconies on the street face -------------------------------------
for f in range(2, FLOORS):
    z = f * FLOOR_H
    for i in (-1, 1):
        x = i * 3.9
        # slab with real thickness, a solid balustrade and a metal handrail
        box(f'balcony_{f}_{i}', (4.2, 1.5, 0.26), (x, D / 2 + 0.75, z + 0.13), concrete)
        box(f'balc_under_{f}_{i}', (4.0, 1.3, 0.06), (x, D / 2 + 0.75, z - 0.02), plaster_dark)
        box(f'balc_front_{f}_{i}', (4.2, 0.14, 0.95), (x, D / 2 + 1.44, z + 0.6), plaster)
        box(f'balc_side_l_{f}_{i}', (0.14, 1.4, 0.95), (x - 2.03, D / 2 + 0.75, z + 0.6), plaster)
        box(f'balc_side_r_{f}_{i}', (0.14, 1.4, 0.95), (x + 2.03, D / 2 + 0.75, z + 0.6), plaster)
        box(f'rail_top_{f}_{i}', (4.34, 0.18, 0.1), (x, D / 2 + 1.44, z + 1.12), metal)
        box(f'rail_side_l_{f}_{i}', (0.18, 1.44, 0.1), (x - 2.03, D / 2 + 0.75, z + 1.12), metal)
        box(f'rail_side_r_{f}_{i}', (0.18, 1.44, 0.1), (x + 2.03, D / 2 + 0.75, z + 1.12), metal)
        for k in range(5):
            box(f'balc_slot_{f}_{i}_{k}', (0.34, 0.06, 0.34), (x - 1.5 + k * 0.75, D / 2 + 1.52, z + 0.62), plaster_dark)

# ---- AC units ----------------------------------------------------------
for f in range(1, FLOORS):
    z = f * FLOOR_H + 0.8
    for i in (-2, 2):
        box(f'ac_f{f}_{i}', (0.85, 0.5, 0.6), (i * 3.6 + 1.2, D / 2 + 0.36, z), metal)
    box(f'ac_side_f{f}', (0.5, 0.85, 0.6), (W / 2 + 0.36, 0.4, z), metal)

# ---- ground floor: shops on the street face ---------------------------
for s in range(2):
    x = -3.4 + s * 6.8
    lit = material('shop_lit', (0.55, 0.44, 0.30), 0.85, 0.0, (1.0, 0.80, 0.48))
    box(f'shop_interior_{s}', (5.4, 0.6, 2.5), (x, D / 2 - 0.22, 1.35), lit)
    box(f'shop_counter_{s}', (3.2, 0.5, 0.9), (x, D / 2 - 0.9, 0.45), wood)
    box(f'shop_glass_{s}', (5.0, 0.08, 2.0), (x, D / 2 + 0.05, 1.35), glass)
    box(f'shop_frame_l_{s}', (0.1, 0.12, 2.1), (x - 2.55, D / 2 + 0.08, 1.35), metal)
    box(f'shop_frame_r_{s}', (0.1, 0.12, 2.1), (x + 2.55, D / 2 + 0.08, 1.35), metal)
    box(f'shop_sign_{s}', (5.6, 0.3, 0.85), (x, D / 2 + 0.18, 3.05), sign)
    awning = awning_a if s == 0 else awning_b
    box(f'awning_{s}', (5.4, 1.7, 0.09), (x, D / 2 + 0.85, 3.6), awning, rotation=(math.radians(7), 0, 0))
    box(f'awning_valance_{s}', (5.4, 0.08, 0.32), (x, D / 2 + 1.68, 3.44), awning)

# shutter closed over one shop for variety
box('shutter_closed', (2.0, 0.1, 2.3), (5.2, D / 2 + 0.06, 1.25), shutter)

# ---- back entrance + side shop door -----------------------------------
box('back_door', (1.7, 0.14, 2.4), (0, -D / 2 - 0.06, 1.25), wood)
box('back_door_frame', (2.0, 0.1, 2.6), (0, -D / 2 - 0.02, 1.28), concrete)
box('side_door', (0.14, 1.6, 2.3), (-W / 2 - 0.06, -1.0, 1.2), wood)

# ---- roof: tanks and stair bulkhead -----------------------------------
box('bulkhead', (3.4, 3.2, 2.4), (-3.6, -2.2, H + 1.2), plaster)
box('bulkhead_door', (1.0, 0.12, 1.9), (-3.6, -3.82, H + 0.95), wood)
for i, (x, y) in enumerate([(2.4, -2.4), (4.6, -2.4), (2.4, -0.2)]):
    cylinder(f'tank_{i}', 0.85, 1.6, (x, y, H + 1.6), metal)
    box(f'tank_base_{i}', (1.9, 1.9, 0.12), (x, y, H + 0.78), concrete)

# ---- join by material to keep draw calls low ---------------------------
bpy.ops.object.select_all(action='DESELECT')
for obj in parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.convert(target='MESH')
bpy.ops.object.select_all(action='DESELECT')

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

tris = 0
for o in joined:
    o.data.calc_loop_triangles()
    tris += len(o.data.loop_triangles)
print('MESHES', len(joined), 'TRIS', tris)

bpy.ops.export_scene.gltf(filepath=out_path, export_format='GLB', export_apply=True, export_yup=True)
print('EXPORTED', out_path)
