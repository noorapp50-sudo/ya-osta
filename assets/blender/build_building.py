# Builds the modular Egyptian residential building for «يا أسطى» and exports GLB.
# Run: blender -b --factory-startup -P build_building.py -- <output.glb>
#
# Footprint 30 x 36 with 6 floors: close to the city's real lot sizes, so the
# model needs only a small stretch to fill a lot (it used to be stretched 4.7x).
# Real geometry only: recessed window openings with frame, mullions, glass and
# sill; shopfronts with shutters, signs and awnings; balconies with a solid
# balustrade and a metal handrail.
import bpy
import math
import sys

out_path = sys.argv[-1] if sys.argv[-1].endswith('.glb') else '/tmp/building.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, colour, roughness=0.9, metallic=0.0, emission=None, alpha=1.0):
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
            bsdf.inputs['Emission Strength'].default_value = 0.85
    if alpha < 1.0:
        bsdf.inputs['Alpha'].default_value = alpha
        mat.blend_method = 'BLEND'
    return mat


plaster = material('plaster', (0.52, 0.47, 0.38), 1.0)
plaster_dark = material('plaster_dark', (0.40, 0.36, 0.29), 0.95)
concrete = material('concrete', (0.40, 0.38, 0.35), 0.97)
glass = material('glass', (0.26, 0.34, 0.40), 0.10, 0.25)
glass_lit = material('glass_lit', (0.72, 0.62, 0.44), 0.4, 0.0, (1.0, 0.82, 0.52))
metal = material('metal', (0.44, 0.47, 0.50), 0.35, 0.85)
wood = material('wood', (0.30, 0.19, 0.10), 0.7)
shutter = material('shutter', (0.28, 0.30, 0.32), 0.55, 0.5)
sign = material('sign', (0.08, 0.08, 0.09), 0.45, 0.0, (1.0, 0.72, 0.28))
awning_a = material('awning_a', (0.62, 0.16, 0.13), 0.85)
awning_b = material('awning_b', (0.14, 0.36, 0.45), 0.85)
shop_lit = material('shop_lit', (0.34, 0.26, 0.17), 0.9, 0.0, (0.85, 0.60, 0.32))

parts = []


def box(name, size, location, mat, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    parts.append(obj)
    return obj


def cylinder(name, radius, depth, location, mat, vertices=12):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, location=location, vertices=vertices)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    parts.append(obj)
    return obj


W, D, FLOORS = 30.0, 36.0, 6
FLOOR_H = 3.0
H = FLOORS * FLOOR_H

# ---- main mass ---------------------------------------------------------
box('mass', (W, D, H), (0, 0, H / 2), plaster)
for f in range(1, FLOORS):
    box(f'band_{f}', (W + 0.26, D + 0.26, 0.22), (0, 0, f * FLOOR_H), plaster_dark)
box('plinth', (W + 0.32, D + 0.32, 0.4), (0, 0, 0.2), concrete)
box('parapet', (W + 0.22, D + 0.22, 0.9), (0, 0, H + 0.45), plaster_dark)
box('parapet_cap', (W + 0.4, D + 0.4, 0.14), (0, 0, H + 0.97), concrete)
# cornice between the shops and the first floor
box('cornice', (W + 0.5, D + 0.5, 0.22), (0, 0, 3.45), plaster_dark)

WIN_W, WIN_H = 1.5, 1.55


def window(tag, x, y, z, facing, lit=False):
    pane = glass_lit if lit else glass
    if facing == 'z':
        s = 1.0 if y > 0 else -1.0
        box(f'recess_{tag}', (WIN_W + 0.32, 0.26, WIN_H + 0.32), (x, y - s * 0.09, z), plaster_dark)
        box(f'glass_{tag}', (WIN_W, 0.06, WIN_H), (x, y + s * 0.02, z), pane)
        box(f'mullionv_{tag}', (0.07, 0.1, WIN_H), (x, y + s * 0.05, z), metal)
        box(f'mullionh_{tag}', (WIN_W, 0.1, 0.07), (x, y + s * 0.05, z), metal)
        box(f'sill_{tag}', (WIN_W + 0.44, 0.36, 0.11), (x, y + s * 0.15, z - WIN_H / 2 - 0.08), concrete)
        box(f'lintel_{tag}', (WIN_W + 0.32, 0.15, 0.13), (x, y + s * 0.07, z + WIN_H / 2 + 0.1), concrete)
    else:
        s = 1.0 if x > 0 else -1.0
        box(f'recess_{tag}', (0.26, WIN_W + 0.32, WIN_H + 0.32), (x - s * 0.09, y, z), plaster_dark)
        box(f'glass_{tag}', (0.06, WIN_W, WIN_H), (x + s * 0.02, y, z), pane)
        box(f'mullionv_{tag}', (0.1, 0.07, WIN_H), (x + s * 0.05, y, z), metal)
        box(f'mullionh_{tag}', (0.1, WIN_W, 0.07), (x + s * 0.05, y, z), metal)
        box(f'sill_{tag}', (0.36, WIN_W + 0.44, 0.11), (x + s * 0.15, y, z - WIN_H / 2 - 0.08), concrete)
        box(f'lintel_{tag}', (0.15, WIN_W + 0.32, 0.13), (x + s * 0.07, y, z + WIN_H / 2 + 0.1), concrete)


# ---- upper floors: windows on all four faces ---------------------------
for f in range(1, FLOORS):
    z = f * FLOOR_H + 1.5
    for i in (-2, -1, 0, 1, 2):
        x = i * 5.6
        window(f'f{f}_n{i}', x, D / 2, z, 'z', lit=(i + f) % 3 == 0)
        window(f'f{f}_s{i}', x, -D / 2, z, 'z', lit=(i + f) % 4 == 1)
    for j in (-3, -2, -1, 1, 2, 3):
        y = j * 4.6
        window(f'f{f}_e{j}', W / 2, y, z, 'x', lit=(j + f) % 4 == 2)
        window(f'f{f}_w{j}', -W / 2, y, z, 'x', lit=(j + f) % 5 == 0)

# ---- balconies on the street face -------------------------------------
for f in range(2, FLOORS):
    z = f * FLOOR_H
    for i in (-1, 0, 1):
        x = i * 9.0
        box(f'balcony_{f}_{i}', (6.2, 1.6, 0.26), (x, D / 2 + 0.8, z + 0.13), concrete)
        box(f'balc_under_{f}_{i}', (5.9, 1.4, 0.06), (x, D / 2 + 0.8, z - 0.02), plaster_dark)
        box(f'balc_front_{f}_{i}', (6.2, 0.14, 0.95), (x, D / 2 + 1.54, z + 0.6), plaster)
        box(f'balc_side_l_{f}_{i}', (0.14, 1.5, 0.95), (x - 3.03, D / 2 + 0.8, z + 0.6), plaster)
        box(f'balc_side_r_{f}_{i}', (0.14, 1.5, 0.95), (x + 3.03, D / 2 + 0.8, z + 0.6), plaster)
        box(f'rail_top_{f}_{i}', (6.34, 0.18, 0.1), (x, D / 2 + 1.54, z + 1.12), metal)
        box(f'rail_side_l_{f}_{i}', (0.18, 1.54, 0.1), (x - 3.03, D / 2 + 0.8, z + 1.12), metal)
        box(f'rail_side_r_{f}_{i}', (0.18, 1.54, 0.1), (x + 3.03, D / 2 + 0.8, z + 1.12), metal)
        for k in range(6):
            box(f'balc_slot_{f}_{i}_{k}', (0.38, 0.06, 0.36), (x - 2.4 + k * 0.96, D / 2 + 1.62, z + 0.62), plaster_dark)

# ---- AC units ----------------------------------------------------------
for f in range(1, FLOORS):
    z = f * FLOOR_H + 0.8
    for i in (-2, 2):
        # flush to the wall: the old centre left an 11 cm gap, so the unit read
        # as a grey board hanging in front of the facade
        box(f'ac_f{f}_{i}', (0.9, 0.5, 0.62), (i * 5.6 + 1.4, D / 2 + 0.24, z), metal)
        box(f'ac_br_l{f}_{i}', (0.07, 0.42, 0.34), (i * 5.6 + 1.4 - 0.33, D / 2 + 0.2, z - 0.44), metal)
        box(f'ac_br_r{f}_{i}', (0.07, 0.42, 0.34), (i * 5.6 + 1.4 + 0.33, D / 2 + 0.2, z - 0.44), metal)
        box(f'ac_pipe{f}_{i}', (0.09, 0.09, 0.9), (i * 5.6 + 1.4 + 0.52, D / 2 + 0.12, z - 0.85), metal)
    box(f'ac_side_f{f}', (0.5, 0.9, 0.62), (W / 2 + 0.36, 1.0, z), metal)

# ---- ground floor: shops on the street face ---------------------------
for s in range(4):
    x = -10.5 + s * 7.0
    # open shopfront: a lit back wall, a ceiling and shelves, so the opening
    # reads as depth instead of a glowing panel
    box(f'shop_back_{s}', (6.0, 0.25, 2.6), (x, D / 2 - 1.6, 1.35), shop_lit)
    box(f'shop_ceiling_{s}', (6.0, 1.5, 0.12), (x, D / 2 - 0.85, 2.6), plaster_dark)
    box(f'shop_floor_{s}', (6.0, 1.5, 0.1), (x, D / 2 - 0.85, 0.1), concrete)
    box(f'shop_counter_{s}', (3.4, 0.5, 0.9), (x, D / 2 - 0.9, 0.45), wood)
    box(f'shop_shelf_a_{s}', (4.6, 0.4, 0.1), (x, D / 2 - 1.35, 1.5), wood)
    box(f'shop_shelf_b_{s}', (4.6, 0.4, 0.1), (x, D / 2 - 1.35, 2.15), wood)
    box(f'shop_frame_l_{s}', (0.12, 0.14, 2.15), (x - 2.85, D / 2 + 0.08, 1.35), metal)
    box(f'shop_frame_r_{s}', (0.12, 0.14, 2.15), (x + 2.85, D / 2 + 0.08, 1.35), metal)
    box(f'shop_sign_{s}', (6.2, 0.32, 0.85), (x, D / 2 + 0.19, 3.05), sign)
    awning = awning_a if s % 2 == 0 else awning_b
    box(f'awning_{s}', (6.0, 1.8, 0.09), (x, D / 2 + 0.9, 3.62), awning, rotation=(math.radians(7), 0, 0))
    box(f'awning_valance_{s}', (6.0, 0.08, 0.34), (x, D / 2 + 1.78, 3.46), awning)

box('shutter_closed', (2.2, 0.1, 2.35), (7.0, D / 2 + 0.06, 1.25), shutter)

# ---- back entrance + side door ----------------------------------------
box('back_door', (1.9, 0.14, 2.5), (0, -D / 2 - 0.06, 1.3), wood)
box('back_door_frame', (2.2, 0.1, 2.7), (0, -D / 2 - 0.02, 1.33), concrete)
box('side_door', (0.14, 1.8, 2.4), (-W / 2 - 0.06, -1.0, 1.25), wood)

# ---- roof: tanks and stair bulkhead -----------------------------------
box('bulkhead', (4.0, 3.6, 2.6), (-8.0, -8.0, H + 1.3), plaster)
box('bulkhead_door', (1.1, 0.12, 2.0), (-8.0, -9.86, H + 1.0), wood)
for i, (x, y) in enumerate([(6.0, -8.0), (9.0, -8.0), (6.0, -4.6), (11.5, -12.0)]):
    cylinder(f'tank_{i}', 0.9, 1.7, (x, y, H + 1.65), metal)
    box(f'tank_base_{i}', (2.0, 2.0, 0.12), (x, y, H + 0.8), concrete)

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
