# Builds shiftwing/models/shiftwing.glb and shiftwing-ao (baked shading) with Blender's Python module: pip install bpy; python3 tools/shiftwing-model.py out.glb --bake
# Build the Shiftwing jet in Blender (headless) and export a GLB.
import bpy, bmesh, math, sys
from mathutils import Vector
OUT = sys.argv[-1] if sys.argv[-1].endswith('.glb') else '/home/user/model/shiftwing.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene

def sm(a, b, v):
    t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t)
SPAN = 6.4
zLE = lambda a: -5.3 + 8.1 * a ** 1.45
zTE = lambda a: 3.05 - 6.6 * a * (1 - a) ** 1.45 + 0.05 * a
thick = lambda a: min(0.42, 1.55 * (1 - a) ** 2.6) + 0.045   # the fuselage carries the middle, so the wing stays slim there
tipUp = lambda a: 2.9 * sm(0.6, 1, a) ** 1.5
def foil(v):
    v = min(1, max(0, v)); return 1.4 * (0.2969 * math.sqrt(v) - 0.126 * v - 0.3516 * v * v + 0.2843 * v ** 3 - 0.1036 * v ** 4)
def surf(u, w):
    a = abs(u); top = w < 0.5; vl = 1 - w * 2 if top else w * 2 - 1; v = 0.5 - 0.5 * math.cos(math.pi * vl)
    z0, z1 = zLE(a), zTE(a); f = foil(v) / 0.14; T = thick(a)
    hump = 0.0
    x = u * SPAN; z = z0 + (z1 - z0) * v
    y = tipUp(a) + ((T * 0.62 + hump) * f if top else -T * 0.36 * f) + 0.1 * a
    return (x, -z, y)   # Blender: x right, y forward (nose +y), z up

def grid_obj(name, NU, NW, fn, wrapW=True):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); vs = []
    for i in range(NU + 1):
        row = []
        for j in range(NW + (0 if wrapW else 1)):
            row.append(bm.verts.new(fn(i / NU, j / NW)))
        vs.append(row)
    NWc = NW if wrapW else NW
    for i in range(NU):
        for j in range(NW if wrapW else NW):
            j2 = (j + 1) % NW if wrapW else j + 1
            if not wrapW and j2 > NW: continue
            try: bm.faces.new((vs[i][j], vs[i + 1][j], vs[i + 1][j2], vs[i][j2]))
            except Exception: pass
    # caps at both ends
    for i in (0, NU):
        try: f = bm.faces.new(vs[i]); 
        except Exception: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); S.collection.objects.link(ob); return ob

# wing: u across the span, w round the section (wraps)
def wingfn(t, w):
    u = -0.995 + 1.99 * t; us = math.copysign(abs(u) ** 0.85, u); return surf(us, w)
wing = grid_obj('wing', 90, 72, wingfn)
# fuselage: rounded boxy body, broad back for the engines
FZ0, FZ1, N, YC = -5.3, 3.2, 2.6, 0.1
def fuse(t, th):
    w = 2.4 * math.sin(min(1, t * 1.35) * math.pi / 2) ** 0.85 + 0.02
    ht = 0.12 + 0.92 * sm(0, 0.75, t); hb = 0.1 + 0.68 * sm(0, 0.65, t)
    c, s = math.cos(th), math.sin(th); e = 2 / N
    x = w * math.copysign(abs(c) ** e, c); y = YC + (ht if s > 0 else hb) * math.copysign(abs(s) ** e, s); z = FZ0 + (FZ1 - FZ0) * t
    return (x, -z, y)
fus = grid_obj('fuse', 50, 64, lambda t, w: fuse(max(0.004, t ** 0.8), w * 2 * math.pi))
# engine pods: cylinders along the body's back
pods = []
for sx in (-1, 1):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.9, depth=4.2, location=(sx * 1.24, -(3.2 - 2.1), 0.16), rotation=(math.pi / 2, 0, 0))
    pods.append(bpy.context.object)
# join and remesh into one smooth sculpted hull
# the body (fuselage and engine pods) is remeshed into one smooth sculpted shape; the thin wing keeps its own clean surface
for o in S.objects: o.select_set(False)
for o in [fus] + pods: o.select_set(True)
bpy.context.view_layer.objects.active = fus
bpy.ops.object.join()
hull = bpy.context.object; hull.name = 'Hull'
m = hull.modifiers.new('rm', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.04; m.adaptivity = 0
bpy.ops.object.modifier_apply(modifier='rm')
m = hull.modifiers.new('cs', 'CORRECTIVE_SMOOTH'); m.iterations = 8; m.factor = 0.5
bpy.ops.object.modifier_apply(modifier='cs')

def cutter(kind, loc, scale, rot=(0, 0, 0)):
    if kind == 'cyl': bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=1, depth=1, location=loc, rotation=rot)
    else: bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = scale; return o
cuts = []
for sx in (-1, 1):
    cuts.append(cutter('cyl', (sx * 1.24, -3.2, 0.16), (0.74, 0.74, 0.9), (math.pi / 2, 0, 0)))   # exhaust bores
    cuts.append(cutter('sph', (sx * 1.05, 3.15, -0.02), (0.52, 1.05, 0.42), (0, 0, sx * 0.3)))      # intake scoops
for c in cuts:
    b = hull.modifiers.new('b', 'BOOLEAN'); b.operation = 'DIFFERENCE'; b.object = c; b.solver = 'EXACT'
    bpy.context.view_layer.objects.active = hull; bpy.ops.object.modifier_apply(modifier='b')
for c in cuts: bpy.data.objects.remove(c, do_unlink=True)
m = hull.modifiers.new('d', 'DECIMATE'); m.ratio = 0.2
bpy.context.view_layer.objects.active = hull; bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.shade_smooth()
for o in S.objects: o.select_set(False)
wing.select_set(True); bpy.context.view_layer.objects.active = wing; bpy.ops.object.shade_smooth()
hull.select_set(True); bpy.context.view_layer.objects.active = hull; bpy.ops.object.join()
print('hull tris', sum(len(p.vertices) - 2 for p in hull.data.polygons))
# planar UV from above (uv0: livery and skins) and a non-overlapping UV (uv1: baked shading)
me = hull.data
while len(me.uv_layers): me.uv_layers.remove(me.uv_layers[0])
uv0 = me.uv_layers.new(name='UVMap')
for poly in me.polygons:
    for li in poly.loop_indices:
        v = me.vertices[me.loops[li].vertex_index].co
        me.uv_layers['UVMap'].data[li].uv = (0.5 + v.x / (2 * SPAN), 0.5 + v.y / 12.0)
uv1 = me.uv_layers.new(name='AO')
me.uv_layers.active = me.uv_layers['AO']
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004)
bpy.ops.object.mode_set(mode='OBJECT')
me.uv_layers.active = me.uv_layers['UVMap']
# parts that keep their own materials
def add(name, op, **kw):
    op(**kw); o = bpy.context.object; o.name = name; return o
parts = []
for sx in (-1, 1):
    r = add('Rim', bpy.ops.mesh.primitive_torus_add, major_radius=0.76, minor_radius=0.07, major_segments=64, minor_segments=12, location=(sx * 1.24, -3.18, 0.16), rotation=(math.pi / 2, 0, 0)); parts.append(r)
    g = add('Glow', bpy.ops.mesh.primitive_circle_add, vertices=48, radius=0.74, fill_type='NGON', location=(sx * 1.24, -2.77, 0.16), rotation=(math.pi / 2, 0, 0)); parts.append(g)
    h = add('Hub', bpy.ops.mesh.primitive_cone_add, vertices=24, radius1=0.24, radius2=0.04, depth=0.55, location=(sx * 1.24, -3.0, 0.16), rotation=(-math.pi / 2, 0, 0)); parts.append(h)
    # fan: 16 twisted blades
    blades = []
    for i in range(16):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0)); b = bpy.context.object
        b.scale = (0.05, 0.03, 0.34); bpy.ops.object.transform_apply(scale=True)
        b.location = (0, 0, 0.42); bpy.ops.object.transform_apply(location=True)
        b.rotation_euler = (0, 0.45, 0); bpy.ops.object.transform_apply(rotation=True)   # pitch of the blade
        b.rotation_euler = (math.pi / 2, 0, 0); bpy.ops.object.transform_apply(rotation=True)
        b.rotation_euler = (0, i / 16 * 2 * math.pi, 0); bpy.ops.object.transform_apply(rotation=True)
        blades.append(b)
    for o in S.objects: o.select_set(False)
    for b in blades: b.select_set(True)
    bpy.context.view_layer.objects.active = blades[0]; bpy.ops.object.join(); fan = bpy.context.object; fan.name = 'Fan'
    fan.location = (sx * 1.24, -2.92, 0.16); parts.append(fan)
can = add('Canopy', bpy.ops.mesh.primitive_uv_sphere_add, segments=64, ring_count=32, radius=1, location=(0, 2.3, 0.62))
can.scale = (1.1, 2.25, 0.56); bpy.ops.object.transform_apply(scale=True); bpy.ops.object.shade_smooth()
bm = bmesh.new(); bm.from_mesh(can.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.02], context='VERTS'); bm.to_mesh(can.data); bm.free()
parts.append(can)
for sx in (-1, 1):   # dark intake mouths filling the scoops
    it = add('Intake', bpy.ops.mesh.primitive_uv_sphere_add, segments=32, ring_count=16, radius=1, location=(sx * 1.05, 3.15, -0.02))
    it.scale = (0.49, 1.0, 0.39); it.rotation_euler = (0, 0, sx * 0.3); bpy.ops.object.transform_apply(scale=True); bpy.ops.object.shade_smooth(); parts.append(it)
for p in parts:
    if p.name.startswith(('Rim', 'Hub', 'Canopy')):
        for o in S.objects: o.select_set(False)
        p.select_set(True); bpy.context.view_layer.objects.active = p; bpy.ops.object.shade_smooth()
# materials (named, so the game can find them; colours are placeholders)
def mat(name, col):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = col; return m
hull.data.materials.clear(); hull.data.materials.append(mat('skin', (0.95, 0.96, 0.97, 1)))
for p in parts:
    key = p.name.split('.')[0].lower()
    p.data.materials.append(bpy.data.materials.get(key) or mat(key, (0.5, 0.5, 0.5, 1)))
# bake ambient occlusion onto the hull (uv1)
if '--bake' in sys.argv:
    S.render.engine = 'CYCLES'; S.cycles.samples = 48; S.cycles.device = 'CPU'
    img = bpy.data.images.new('ao', 1024, 1024)
    nt = hull.data.materials[0].node_tree; tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img
    uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'AO'; nt.links.new(uvn.outputs['UV'], tn.inputs['Vector']); nt.nodes.active = tn
    me.uv_layers.active = me.uv_layers['AO']
    for o in S.objects: o.select_set(False)
    hull.select_set(True); bpy.context.view_layer.objects.active = hull
    S.render.bake.margin = 8
    bpy.ops.object.bake(type='AO')
    img.filepath_raw = '/home/user/model/ao.png'; img.file_format = 'PNG'; img.save()
    nt.nodes.remove(tn); nt.nodes.remove(uvn); me.uv_layers.active = me.uv_layers['UVMap']
    print('baked ao')
for o in S.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_texcoords=True, export_normals=True, export_materials='EXPORT', export_yup=True)
print('exported', OUT)
