# Objetos soltos para as telas vazias (Blender, por script): boia, prancha na água e caixa.
# Uso: blender -b -P arte/objetos.py -- <pasta-de-saida> [lado-px]
import bpy, bmesh, math, sys, os
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SAIDA = args[0] if args else os.path.join(os.path.dirname(__file__), "saida", "objetos")
LADO = int(args[1]) if len(args) > 1 else 256
os.makedirs(SAIDA, exist_ok=True)

def cor(hexa):
    h = hexa.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(r), lin(g), lin(b), 1.0)

def mat(hexa, rug=0.45, transm=0.0):
    m = bpy.data.materials.new(hexa)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = cor(hexa)
    b.inputs["Roughness"].default_value = rug
    if transm:
        b.inputs["Transmission Weight"].default_value = transm
        b.inputs["IOR"].default_value = 1.33
    return m

def liso(o):
    for p in o.data.polygons:
        p.use_smooth = True
    return o

def limpar():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

def boia():
    bpy.ops.mesh.primitive_torus_add(major_radius=0.5, minor_radius=0.16, major_segments=48, minor_segments=16)
    o = liso(bpy.context.object)
    o.data.materials.append(mat("#f4f1ea", 0.5))
    o.rotation_euler = (math.radians(8), 0, 0)
    for k in range(4):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.175, radius2=0.175, depth=0.24)
        a = k * math.pi / 2
        rot = Vector((0, 0, 1)).rotation_difference(Vector((-math.sin(a), math.cos(a), 0))).to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=rot, verts=bm.verts)
        bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((math.cos(a) * 0.5, math.sin(a) * 0.5, 0)))
        me = bpy.data.meshes.new("faixa")
        bm.to_mesh(me)
        o = liso(bpy.data.objects.new("faixa", me))
        o.data.materials.append(mat("#d6453d", 0.45))
        o.rotation_euler = (math.radians(8), 0, 0)
        bpy.context.scene.collection.objects.link(o)
    return 0.15

def ondas():
    # prancha azul flutuando num pedaço de água
    bpy.ops.mesh.primitive_cylinder_add(radius=0.75, depth=0.06, vertices=64, location=(0, 0, -0.03))
    agua = liso(bpy.context.object)
    agua.data.materials.append(mat("#7fd6f2", 0.08, 0.6))
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.04))
    p = bpy.context.object
    p.scale = (0.75, 0.45, 0.05)
    mod = p.modifiers.new("b", "BEVEL")
    mod.width = 0.12
    mod.segments = 6
    liso(p).data.materials.append(mat("#4a8fd0", 0.5))
    p.rotation_euler = (0, 0, math.radians(20))
    return 0.0

def caixa():
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.3))
    c = bpy.context.object
    c.scale = (0.8, 0.6, 0.6)
    mod = c.modifiers.new("b", "BEVEL")
    mod.width = 0.02
    mod.segments = 2
    c.data.materials.append(mat("#c9a46b", 0.8))
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.605))
    f = bpy.context.object
    f.scale = (0.82, 0.12, 0.012)
    f.data.materials.append(mat("#e6d3a8", 0.6))
    return 0.3

OBJ = {"boia": boia, "ondas": ondas, "caixa": caixa}

cena = bpy.context.scene
cena.render.engine = "CYCLES"
cena.cycles.samples = 64
cena.cycles.use_denoising = True
cena.render.film_transparent = True
cena.render.resolution_x = LADO
cena.render.resolution_y = LADO
try:
    cena.view_settings.view_transform = "AgX"
    cena.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass

for nome, fazer in OBJ.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cena = bpy.context.scene
    cena.render.engine = "CYCLES"
    cena.cycles.samples = 64
    cena.cycles.use_denoising = True
    cena.render.film_transparent = True
    cena.render.resolution_x = LADO
    cena.render.resolution_y = LADO
    try:
        cena.view_settings.view_transform = "AgX"
        cena.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    w = bpy.data.worlds.new("w")
    cena.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = cor("#e8f2fc")
    zc = fazer()
    sd = bpy.data.lights.new("sol", "SUN")
    sd.energy = 3.2
    sd.angle = math.radians(10)
    s = bpy.data.objects.new("sol", sd)
    s.rotation_euler = (math.radians(40), math.radians(10), math.radians(200))
    cena.collection.objects.link(s)
    cd = bpy.data.cameras.new("cam")
    cd.type = "ORTHO"
    cd.ortho_scale = 1.9
    cam = bpy.data.objects.new("cam", cd)
    cena.collection.objects.link(cam)
    cena.camera = cam
    d = (Vector((1, 1, 0)).normalized() * math.cos(math.radians(35)) + Vector((0, 0, math.sin(math.radians(35))))).normalized()
    cam.location = Vector((0, 0, zc)) + d * 10
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    cena.render.filepath = os.path.join(SAIDA, f"{nome}.png")
    bpy.ops.render.render(write_still=True)
print("pronto")
