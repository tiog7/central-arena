# Personagens dos agentes (Blender, por script). Originais: uniforme da Arena na cor de cada
# função, com o objeto de cada um. Três poses: "ativo" (trabalhando ou de olho),
# "esperando" (mão levantada, pede alguém) e "dormindo" (olhos fechados, cabeça baixa).
# Uso: blender -b -P arte/agentes.py -- <pasta-de-saida> [altura-px]

import bpy, bmesh, math, sys, os
from mathutils import Vector, Euler

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SAIDA = args[0] if args else os.path.join(os.path.dirname(__file__), "saida", "agentes")
ALT = int(args[1]) if len(args) > 1 else 192
os.makedirs(SAIDA, exist_ok=True)

AGENTES = {
    # id: (cor da camisa, cor escura, cabelo, pele, objeto)
    "gerente": ("#4A8FD0", "#2c5f94", "#3b2a20", "#e8b48a", "prancheta"),
    "financeiro": ("#2f9e7f", "#1d6b55", "#1f1a17", "#c98b5e", "calculadora"),
    "operacoes": ("#e08a2e", "#9c5a14", "#6b4226", "#f0c49e", "chave"),
    "pesquisa": ("#8a6fd1", "#5a439a", "#c9a14a", "#f3cfae", "luneta"),
    "producao": ("#d1546f", "#93324a", "#2a1d1a", "#a86b48", "claquete"),
    "publicacao": ("#3ab0c9", "#1f7487", "#7a3b22", "#e3a87c", "calendario"),
    "atendimento": ("#8CCFF5", "#4a8fbd", "#4a3626", "#f0c8a4", "fone"),
    "nextfit": ("#7b3fb8", "#4f2479", "#2a1d1a", "#d9a47a", "lupa"),
}
POSES = ["ativo", "olho", "esperando", "erro", "dormindo"]

def cor(hexa):
    h = hexa.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(r), lin(g), lin(b), 1.0)

MATS = {}
def mat(hexa, rug=0.55, emis=0.0):
    k = (hexa, rug, emis)
    if k in MATS:
        return MATS[k]
    m = bpy.data.materials.new(hexa)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = cor(hexa)
    b.inputs["Roughness"].default_value = rug
    if emis:
        b.inputs["Emission Color"].default_value = cor(hexa)
        b.inputs["Emission Strength"].default_value = emis
    MATS[k] = m
    return m

def liso(o):
    for p in o.data.polygons:
        p.use_smooth = True
    return o

def novo(nome, bm, m, pai=None):
    me = bpy.data.meshes.new(nome)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nome, me)
    o.data.materials.append(m)
    bpy.context.scene.collection.objects.link(o)
    if pai:
        o.parent = pai
    return o

def esfera(c, r, m, esc=(1, 1, 1), pai=None, nome="esf"):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=r)
    for v in bm.verts:
        v.co = Vector((v.co.x * esc[0], v.co.y * esc[1], v.co.z * esc[2])) + Vector(c)
    return liso(novo(nome, bm, m, pai))

def capsula(a, b, r, m, pai=None, nome="cap"):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=r, radius2=r, depth=(b - a).length)
    rot = Vector((0, 0, 1)).rotation_difference((b - a).normalized()).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=rot, verts=bm.verts)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(a + b) / 2)
    o = liso(novo(nome, bm, m, pai))
    esfera(a, r, m, pai=pai)
    esfera(b, r, m, pai=pai)
    return o

def caixa(c, t, m, pai=None, nome="cx", rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * t[0], v.co.y * t[1], v.co.z * t[2]))
    if rot:
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Euler(rot).to_matrix())
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(c))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(t) * 0.18, segments=3, affect="EDGES")
    return liso(novo(nome, bm, m, pai))

def objeto(tipo, mao, cor_func):
    """O objeto de cada um, na mão direita. mao = posição da mão."""
    x, y, z = mao
    if tipo == "prancheta":
        caixa((x, y - 0.06, z + 0.05), (0.02, 0.2, 0.26), mat("#b98a5e"))
        caixa((x + 0.012, y - 0.06, z + 0.04), (0.005, 0.16, 0.2), mat("#ffffff", 0.8))
    elif tipo == "calculadora":
        caixa((x, y - 0.04, z + 0.04), (0.03, 0.13, 0.19), mat("#2b3440"))
        caixa((x + 0.017, y - 0.04, z + 0.09), (0.005, 0.1, 0.04), mat("#bff3c9", 0.3, 0.6))
    elif tipo == "chave":
        capsula((x, y, z), (x, y - 0.05, z + 0.28), 0.018, mat("#9aa4b1", 0.25))
        esfera((x, y - 0.06, z + 0.32), 0.05, mat("#9aa4b1", 0.25), esc=(0.5, 1, 1))
    elif tipo == "luneta":
        capsula((x, y, z), (x - 0.05, y - 0.08, z + 0.3), 0.035, mat("#c9a14a", 0.3))
    elif tipo == "claquete":
        caixa((x, y - 0.06, z + 0.06), (0.03, 0.22, 0.16), mat("#1d232c"))
        caixa((x, y - 0.06, z + 0.16), (0.032, 0.22, 0.04), mat("#ffffff"))
    elif tipo == "calendario":
        caixa((x, y - 0.06, z + 0.06), (0.025, 0.2, 0.2), mat("#ffffff", 0.7))
        caixa((x + 0.004, y - 0.06, z + 0.14), (0.025, 0.2, 0.05), mat(cor_func))
    elif tipo == "fone":
        pass  # o fone vai na cabeça
    elif tipo == "lupa":
        capsula((x, y, z), (x, y - 0.02, z + 0.14), 0.016, mat("#5a3b22"))
        esfera((x, y - 0.03, z + 0.22), 0.075, mat("#d9eefc", 0.05), esc=(0.35, 1, 1))

def personagem(aid, pose):
    camisa, escura, cabelo, pele, obj = AGENTES[aid]
    m_camisa, m_escura = mat(camisa, 0.6), mat(escura, 0.6)
    m_pele, m_cabelo = mat(pele, 0.5), mat(cabelo, 0.7)
    m_calca, m_tenis = mat("#26324a", 0.7), mat("#f5f5f5", 0.5)
    dorme = pose == "dormindo"
    # pernas e tênis
    for s in (-1, 1):
        capsula((0, s * 0.09, 0.12), (0, s * 0.09, 0.42), 0.075, m_calca)
        caixa((0.05, s * 0.09, 0.05), (0.2, 0.11, 0.09), m_tenis)
    # tronco: camisa polo da Arena, com faixa branca no peito
    esfera((0, 0, 0.66), 0.22, m_camisa, esc=(0.8, 1.0, 1.15))
    caixa((0.155, 0, 0.74), (0.02, 0.3, 0.045), mat("#ffffff", 0.6))
    caixa((0.16, 0.0, 0.86), (0.04, 0.12, 0.04), m_escura)  # gola
    # cabeça
    inc = math.radians(18) if dorme else 0
    cab = Vector((0.03 if dorme else 0, 0, 1.08 - (0.03 if dorme else 0)))
    esfera(cab, 0.21, m_pele)
    esfera(cab + Vector((-0.02, 0, 0.07)), 0.215, m_cabelo, esc=(1.0, 1.0, 0.72))
    esfera(cab + Vector((-0.08, 0, 0.0)), 0.19, m_cabelo, esc=(0.8, 1.02, 0.9))
    # rosto
    if dorme:
        for s in (-1, 1):
            capsula(cab + Vector((0.2, s * 0.075 - 0.02, -0.01)), cab + Vector((0.2, s * 0.075 + 0.02, -0.01)), 0.008, mat("#1d232c"))
    else:
        for s in (-1, 1):
            esfera(cab + Vector((0.185, s * 0.075, 0.0)), 0.026, mat("#1d232c", 0.2))
            esfera(cab + Vector((0.2, s * 0.075 + 0.008, 0.012)), 0.008, mat("#ffffff", 0.2, 1.0))
        capsula(cab + Vector((0.2, -0.03, -0.075)), cab + Vector((0.2, 0.03, -0.075)), 0.009, mat("#9c4a3a"))
    for s in (-1, 1):
        esfera(cab + Vector((0.17, s * 0.12, -0.05)), 0.03, mat("#f29b8f", 0.6), esc=(0.5, 1, 0.7))
    if obj == "fone":
        capsula(cab + Vector((0, -0.21, 0.02)), cab + Vector((0, 0.21, 0.02)), 0.02, mat("#1d232c"))
        for s in (-1, 1):
            esfera(cab + Vector((0, s * 0.215, -0.02)), 0.06, mat("#1d232c"), esc=(0.8, 0.5, 1))
        capsula(cab + Vector((0, -0.22, -0.04)), cab + Vector((0.16, -0.1, -0.1)), 0.01, mat("#1d232c"))
    # braços
    ombro_e, ombro_d = Vector((0, -0.22, 0.8)), Vector((0, 0.22, 0.8))
    if dorme:
        mao_e, mao_d = Vector((0.12, -0.12, 0.6)), Vector((0.12, 0.12, 0.6))
    elif pose == "esperando":
        mao_e, mao_d = Vector((0.05, -0.32, 1.32)), Vector((0.16, 0.2, 0.62))
    elif pose == "olho":  # mão na testa, olhando ao longe
        mao_e, mao_d = Vector((0.04, -0.3, 0.5)), Vector((0.2, 0.05, 1.16))
    elif pose == "erro":  # as duas mãos na cabeça
        mao_e, mao_d = Vector((0.02, -0.2, 1.2)), Vector((0.02, 0.2, 1.2))
    else:
        mao_e, mao_d = Vector((0.04, -0.3, 0.5)), Vector((0.22, 0.24, 0.66))
    for o, m in ((ombro_e, mao_e), (ombro_d, mao_d)):
        capsula(o, m, 0.058, m_camisa)
        esfera(m, 0.065, m_pele)
    if pose in ("ativo", "esperando") and obj != "fone":
        objeto(obj, tuple(mao_d + Vector((0.04, 0.02, 0.0))), camisa)
    elif obj == "fone" and not dorme:
        pass
    # sombra no chão
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=24, radius=0.3)
    o = novo("sombra", bm, mat("#000000", 1.0))
    o.is_shadow_catcher = True

def limpar():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
cena.render.engine = "CYCLES"
cena.cycles.samples = 48
cena.cycles.use_denoising = True
cena.render.film_transparent = True
cena.render.resolution_x = round(ALT * 0.75)
cena.render.resolution_y = ALT
try:
    cena.view_settings.view_transform = "AgX"
    cena.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass
mundo = bpy.data.worlds.new("w")
cena.world = mundo
mundo.use_nodes = True
mundo.node_tree.nodes["Background"].inputs["Color"].default_value = cor("#e8f2fc")
mundo.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0

RETRATO = os.environ.get("RETRATO") == "1"
if RETRATO:
    cena.render.resolution_x = ALT
    cena.render.resolution_y = ALT
    POSES = ["ativo", "dormindo"]

for aid in AGENTES:
    for pose in POSES:
        limpar()
        personagem(aid, pose)
        sd = bpy.data.lights.new("sol", "SUN")
        sd.energy = 3.0
        sd.angle = math.radians(10)
        s = bpy.data.objects.new("sol", sd)
        s.rotation_euler = (math.radians(40), math.radians(10), math.radians(200))
        cena.collection.objects.link(s)
        cd = bpy.data.cameras.new("cam")
        cd.type = "ORTHO"
        cd.ortho_scale = 0.78 if RETRATO else 1.75
        cam = bpy.data.objects.new("cam", cd)
        cena.collection.objects.link(cam)
        cena.camera = cam
        # mesmo ângulo do mapa: olhando de (+x, +y) a 30° de altura; o personagem olha para a câmera
        alt_cam = 12 if RETRATO else 30
        d = (Vector((1, 1, 0)).normalized() * math.cos(math.radians(alt_cam)) + Vector((0, 0, math.sin(math.radians(alt_cam))))).normalized()
        for o in cena.objects:
            if o.type == "MESH":
                o.rotation_euler = (0, 0, math.radians(45))
        alvo = Vector((0, 0, 0.98)) if RETRATO else Vector((0, 0, 0.62))
        cam.location = alvo + d * 10
        cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        if RETRATO:
            for o in [o for o in cena.objects if o.name.startswith("sombra")]:
                bpy.data.objects.remove(o, do_unlink=True)
        cena.render.filepath = os.path.join(SAIDA, f"{aid}-{pose}.png")
        bpy.ops.render.render(write_still=True)
print("pronto")
