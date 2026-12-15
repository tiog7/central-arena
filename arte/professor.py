# Agentes a partir do professor gerado no Meshy (aprovado pelo Fabiano; licença CC BY 4.0 do plano grátis).
# O mesmo professor vira os 8 agentes: a camisa polo ganha a cor da função, o cabelo muda de tom,
# e um esqueleto simples (feito aqui) dá as 5 poses de cada estado:
#   ativo (trabalhando, com o objeto), olho (mão na testa, de olho), esperando (mão levantada),
#   erro (mãos na cabeça) e dormindo (cabeça baixa, braços soltos).
# Uso: blender -b -P arte/professor.py -- <glb> <pasta-de-saida> [altura-px]
#   RETRATO=1: bustos quadrados (ativo e dormindo).
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
GLB = args[0]
SAIDA = args[1]
ALT = int(args[2]) if len(args) > 2 else 320
RETRATO = os.environ.get("RETRATO") == "1"
AMOSTRAS = int(os.environ.get("AMOSTRAS", "48"))
os.makedirs(SAIDA, exist_ok=True)

# Reaproveita cores e objetos de cada função do script dos agentes.
_txt = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "agentes.py"), encoding="utf-8").read()
exec(_txt[_txt.index("AGENTES = {"):_txt.index("def personagem(")])
QUADROS = 1 if RETRATO else int(os.environ.get("QUADROS", "1"))  # quadros do loop de cada pose
POSES = ["ativo", "dormindo"] if RETRATO else ["ativo", "olho", "esperando", "erro", "dormindo"]

S = 1.75  # altura do professor em metros

def J(x, y, z):
    """Ponto medido na vista de frente do GLB (1 de altura, centro na origem, de frente para -y)
    para o mundo: escala 1,75, pés no chão e de frente para +x (como os outros personagens)."""
    return Vector((-y * S, x * S, (z + 0.5) * S))

# Juntas medidas na vista de frente (o lado direito dele fica em x negativo)
JUNTAS = {
    "quadril": (J(0, 0, -0.02), J(0, 0, 0.12)),
    "peito": (J(0, 0, 0.12), J(0, 0, 0.3)),
    "cabeca": (J(0, 0, 0.32), J(0, 0, 0.5)),
    "braco.R": (J(-0.115, 0, 0.285), J(-0.19, 0, 0.10)),
    "antebraco.R": (J(-0.19, 0, 0.10), J(-0.245, 0, 0.02)),
    "mao.R": (J(-0.245, 0, 0.02), J(-0.262, 0, -0.04)),
    "braco.L": (J(0.115, 0, 0.285), J(0.19, 0, 0.10)),
    "antebraco.L": (J(0.19, 0, 0.10), J(0.245, 0, 0.02)),
    "mao.L": (J(0.245, 0, 0.02), J(0.262, 0, -0.04)),
    "coxa.R": (J(-0.06, 0, -0.02), J(-0.08, 0, -0.25)),
    "canela.R": (J(-0.08, 0, -0.25), J(-0.1, 0, -0.45)),
    "coxa.L": (J(0.06, 0, -0.02), J(0.08, 0, -0.25)),
    "canela.L": (J(0.08, 0, -0.25), J(0.1, 0, -0.45)),
}
PAIS = {"peito": "quadril", "cabeca": "peito", "braco.R": "peito", "antebraco.R": "braco.R", "mao.R": "antebraco.R",
        "braco.L": "peito", "antebraco.L": "braco.L", "mao.L": "antebraco.L", "coxa.R": "quadril", "canela.R": "coxa.R",
        "coxa.L": "quadril", "canela.L": "coxa.L"}

def cor(hexa):
    h = hexa.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(r), lin(g), lin(b), 1.0)

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

# ---------- Importa, endireita e põe o esqueleto ----------
bpy.ops.import_scene.gltf(filepath=GLB)
corpo = [o for o in cena.objects if o.type == "MESH"][0]
for o in list(cena.objects):
    if o is not corpo and o.type != "MESH":
        o.parent = None
corpo.parent = None
bpy.context.view_layer.update()
mw = corpo.matrix_world.copy()
conv = Matrix(((0, -S, 0, 0), (S, 0, 0, 0), (0, 0, S, 0.5 * S), (0, 0, 0, 1)))  # o mesmo que J()
corpo.data.transform(conv @ mw)
corpo.matrix_world = Matrix.Identity(4)
for p in corpo.data.polygons:
    p.use_smooth = True

arm_d = bpy.data.armatures.new("esqueleto")
arm = bpy.data.objects.new("esqueleto", arm_d)
cena.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
for nome, (a, b) in JUNTAS.items():
    eb = arm_d.edit_bones.new(nome)
    eb.head, eb.tail = a, b
for nome, pai in PAIS.items():
    arm_d.edit_bones[nome].parent = arm_d.edit_bones[pai]
bpy.ops.object.mode_set(mode="OBJECT")

bpy.ops.object.select_all(action="DESELECT")
corpo.select_set(True)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
# Pesos por distância até cada osso (os dois mais perto, com queda forte): rígido e sem pedaços soltos.
from mathutils.geometry import intersect_point_line
def dist_osso(p, a, b):
    q, t = intersect_point_line(p, a, b)
    q = a if t < 0 else (b if t > 1 else q)
    return max((p - q).length, 1e-4)
grupos = {n: corpo.vertex_groups.new(name=n) for n in JUNTAS}
for v in corpo.data.vertices:
    ds = sorted((dist_osso(v.co, *JUNTAS[n]), n) for n in JUNTAS)[:2]
    ws = [d ** -6 for d, _ in ds]
    tot = sum(ws)
    for (d, n), w in zip(ds, ws):
        grupos[n].add([v.index], w / tot, "REPLACE")
md = corpo.modifiers.new("esqueleto", "ARMATURE")
md.object = arm
corpo.parent = arm

# ---------- Material: camisa na cor da função e cabelo no tom de cada um ----------
mat0 = corpo.data.materials[0]
nt = mat0.node_tree
bsdf = [n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"][0]
tex = [n for n in nt.nodes if n.type == "TEX_IMAGE" and any(l.to_socket == bsdf.inputs["Base Color"] for l in n.outputs["Color"].links)][0]
hsv = nt.nodes.new("ShaderNodeSeparateColor"); hsv.mode = "HSV"
nt.links.new(tex.outputs["Color"], hsv.inputs["Color"])
gen = nt.nodes.new("ShaderNodeTexCoord")
sep = nt.nodes.new("ShaderNodeSeparateXYZ")
nt.links.new(gen.outputs["Generated"], sep.inputs["Vector"])

def mat_op(op, a, b=None, val=None):
    n = nt.nodes.new("ShaderNodeMath"); n.operation = op
    for i, x in enumerate((a, b)):
        if x is None:
            continue
        if isinstance(x, (int, float)):
            n.inputs[i].default_value = x
        else:
            nt.links.new(x, n.inputs[i])
    if val is not None:
        n.inputs[1].default_value = val
    return n.outputs[0]

def entre(v, lo, hi):
    return mat_op("MULTIPLY", mat_op("GREATER_THAN", v, lo), mat_op("LESS_THAN", v, hi))

# camisa: cinza (pouca saturação), nem preta (apito, cordão) nem clara, da cintura ao colarinho
mascara_camisa = mat_op("MULTIPLY", mat_op("MULTIPLY", entre(sep.outputs["Z"], 0.515, 0.862), mat_op("LESS_THAN", hsv.outputs[1], 0.22)),
                        entre(hsv.outputs[2], 0.11, 0.8))
brilho = mat_op("DIVIDE", hsv.outputs[2], 0.3)
cor_camisa = nt.nodes.new("ShaderNodeRGB")
tinta = nt.nodes.new("ShaderNodeMix"); tinta.data_type = "RGBA"; tinta.blend_type = "MULTIPLY"
tinta.inputs["Factor"].default_value = 1.0
nt.links.new(cor_camisa.outputs[0], tinta.inputs[6])
cinza = nt.nodes.new("ShaderNodeCombineColor")
for i in range(3):
    nt.links.new(brilho, cinza.inputs[i])
nt.links.new(cinza.outputs[0], tinta.inputs[7])
mix1 = nt.nodes.new("ShaderNodeMix"); mix1.data_type = "RGBA"
nt.links.new(mascara_camisa, mix1.inputs["Factor"])
nt.links.new(tex.outputs["Color"], mix1.inputs[6])
nt.links.new(tinta.outputs[2], mix1.inputs[7])
# cabelo: escuro e no alto da cabeça
mascara_cabelo = mat_op("MULTIPLY", mat_op("GREATER_THAN", sep.outputs["Z"], 0.9), mat_op("LESS_THAN", hsv.outputs[2], 0.3))
brilho_c = mat_op("DIVIDE", hsv.outputs[2], 0.18)
cor_cabelo = nt.nodes.new("ShaderNodeRGB")
tinta_c = nt.nodes.new("ShaderNodeMix"); tinta_c.data_type = "RGBA"; tinta_c.blend_type = "MULTIPLY"
tinta_c.inputs["Factor"].default_value = 1.0
cinza_c = nt.nodes.new("ShaderNodeCombineColor")
for i in range(3):
    nt.links.new(brilho_c, cinza_c.inputs[i])
nt.links.new(cor_cabelo.outputs[0], tinta_c.inputs[6])
nt.links.new(cinza_c.outputs[0], tinta_c.inputs[7])
mix2 = nt.nodes.new("ShaderNodeMix"); mix2.data_type = "RGBA"
nt.links.new(mascara_cabelo, mix2.inputs["Factor"])
nt.links.new(mix1.outputs[2], mix2.inputs[6])
nt.links.new(tinta_c.outputs[2], mix2.inputs[7])
nt.links.new(mix2.outputs[2], bsdf.inputs["Base Color"])

# ---------- Poses ----------
def mirar(nome, direcao):
    """Gira o osso (em volta da cabeça dele) para apontar na direção dada, no espaço do mundo."""
    bpy.context.view_layer.update()
    pb = arm.pose.bones[nome]
    atual = (pb.tail - pb.head).normalized()
    q = atual.rotation_difference(Vector(direcao).normalized())
    h = pb.head.copy()
    pb.matrix = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h) @ pb.matrix

def ik(lado, alvo, polo):
    """Dois ossos (braço e antebraço) até o punho chegar no alvo, com o cotovelo para o lado do polo."""
    bpy.context.view_layer.update()
    b, a = arm.pose.bones[f"braco.{lado}"], arm.pose.bones[f"antebraco.{lado}"]
    s = b.head.copy()
    l1, l2 = (b.tail - b.head).length, (a.tail - a.head).length
    alvo = Vector(alvo)
    d = alvo - s
    dist = min(d.length, (l1 + l2) * 0.999)
    d.normalize()
    cos_a = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
    ang = math.acos(max(-1, min(1, cos_a)))
    p = (Vector(polo) - d * Vector(polo).dot(d)).normalized()
    cotovelo = s + d * math.cos(ang) * l1 + p * math.sin(ang) * l1
    mirar(f"braco.{lado}", cotovelo - s)
    bpy.context.view_layer.update()
    mirar(f"antebraco.{lado}", s + d * dist - arm.pose.bones[f"antebraco.{lado}"].head)

def descansar():
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)

def posar(pose, fase=0.0):
    """fase de 0 a 1: o pequeno movimento de cada estado (em loop)."""
    o = math.sin(2 * math.pi * fase)
    descansar()
    # na frente dele é +x; a direita dele é -y
    if pose in ("ativo", "esperando"):
        mirar("braco.L", (0.05, 0.12, -1))
        mirar("antebraco.L", (0.2, 0.05, -1))
    if pose == "ativo":
        ik("R", (0.3, -0.24, 0.95 + 0.05 * o), (0, -1, -0.4))
        mirar("mao.R", (1, -0.1, 0.1))
        mirar("cabeca", (0.1 + 0.08 * o, 0, 1))
    elif pose == "esperando":
        ik("R", (0.08, -0.32 + 0.13 * o, 1.92), (0, -1, 0))
        mirar("mao.R", (0, -0.1, 1))
    elif pose == "olho":
        mirar("braco.L", (0.05, 0.12, -1))
        mirar("antebraco.L", (0.2, 0.05, -1))
        ik("R", (0.26, -0.03, 1.66), (0.1, -1, -0.1))
        mirar("mao.R", (0.3, 1, 0.15))
        mirar("cabeca", (0.12, -0.05 + 0.2 * o, 1))
    elif pose == "erro":
        ik("R", (0.0, -0.1, 1.68), (0, -1, 0.2))
        ik("L", (0.0, 0.1, 1.68), (0, 1, 0.2))
        mirar("mao.R", (0, 1, 0.6))
        mirar("mao.L", (0, -1, 0.6))
        mirar("cabeca", (0.05, 0.16 * o, 1))
    elif pose == "dormindo":
        mirar("peito", (0.12 + 0.03 * o, 0, 1))
        mirar("cabeca", (0.55 + 0.1 * o, 0, 1))
        mirar("braco.R", (0.08, -0.08, -1))
        mirar("antebraco.R", (0.12, -0.02, -1))
        mirar("braco.L", (0.08, 0.08, -1))
        mirar("antebraco.L", (0.12, 0.02, -1))
    bpy.context.view_layer.update()

# ---------- Objetos de cada função (do script dos agentes) ----------
def mat(hexa, rug=0.55, emis=0.0):
    m = bpy.data.materials.new(hexa)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = cor(hexa)
    b.inputs["Roughness"].default_value = rug
    if emis:
        b.inputs["Emission Color"].default_value = cor(hexa)
        b.inputs["Emission Strength"].default_value = emis
    return m

extras = []
def novo(nome, bm, m, pai=None):
    me = bpy.data.meshes.new(nome)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nome, me)
    o.data.materials.append(m)
    cena.collection.objects.link(o)
    for p in o.data.polygons:
        p.use_smooth = True
    extras.append(o)
    return o

def esfera(c, r, m, esc=(1, 1, 1), pai=None, nome="esf"):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=r)
    for v in bm.verts:
        v.co = Vector((v.co.x * esc[0], v.co.y * esc[1], v.co.z * esc[2])) + Vector(c)
    return novo(nome, bm, m)

def capsula(a, b, r, m, pai=None, nome="cap"):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=r, radius2=r, depth=(b - a).length)
    bmesh.ops.transform(bm, matrix=Vector((0, 0, 1)).rotation_difference((b - a).normalized()).to_matrix().to_4x4(), verts=bm.verts)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(a + b) / 2)
    return novo(nome, bm, m)

def caixa(c, t, m, pai=None, nome="cx", rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * t[0], v.co.y * t[1], v.co.z * t[2])) + Vector(c)
    return novo(nome, bm, m)

exec(_txt[_txt.index("def objeto("):_txt.index("def personagem(")])

def limpar_extras():
    for o in extras:
        bpy.data.objects.remove(o, do_unlink=True)
    extras.clear()

# ---------- Cena, luz e câmera (o mesmo ângulo do mapa) ----------
cena.render.engine = "CYCLES"
cena.cycles.samples = AMOSTRAS
cena.cycles.use_denoising = True
cena.render.film_transparent = True
cena.render.resolution_x = ALT if RETRATO else round(ALT * 0.6)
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
sd = bpy.data.lights.new("sol", "SUN")
sd.energy = 3.0
sd.angle = math.radians(10)
sol = bpy.data.objects.new("sol", sd)
sol.rotation_euler = (math.radians(40), math.radians(10), math.radians(200))
cena.collection.objects.link(sol)
if not RETRATO:
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=32, radius=0.5)
    sombra = bpy.data.objects.new("sombra", bpy.data.meshes.new("sombra"))
    bm.to_mesh(sombra.data)
    sombra.data.materials.append(mat("#000000", 1.0))
    sombra.is_shadow_catcher = True
    cena.collection.objects.link(sombra)
cd = bpy.data.cameras.new("cam")
cd.type = "ORTHO"
cd.ortho_scale = 0.8 if RETRATO else 2.55
cam = bpy.data.objects.new("cam", cd)
cena.collection.objects.link(cam)
cena.camera = cam
alt_cam = 12 if RETRATO else 30
d = (Vector((1, 1, 0)).normalized() * math.cos(math.radians(alt_cam)) + Vector((0, 0, math.sin(math.radians(alt_cam))))).normalized()
alvo = Vector((0, 0, 1.5)) if RETRATO else Vector((0, 0, 1.0))
cam.location = alvo + d * 10
cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
# o personagem (e o esqueleto) gira 45° para olhar a câmera
arm.rotation_euler = (0, 0, math.radians(45))

for aid, (camisa, escura, cabelo, pele, obj) in AGENTES.items():
    cor_camisa.outputs[0].default_value = cor(camisa)
    cor_cabelo.outputs[0].default_value = cor(cabelo)
    for pose in POSES:
      for q in range(QUADROS):
        limpar_extras()
        posar(pose, q / QUADROS)
        if pose in ("ativo", "esperando") and not RETRATO:
            pb = arm.pose.bones["mao.R"]
            mao = arm.matrix_world.inverted() @ (arm.matrix_world @ pb.tail)
            objeto(obj, tuple(pb.tail + Vector((0.03, 0.0, -0.06))), camisa)
            for o in extras:
                o.parent = arm
        cena.render.filepath = os.path.join(SAIDA, f"{aid}-{pose}.png" if QUADROS == 1 else f"{aid}-{pose}-q{q}.png")
        bpy.ops.render.render(write_still=True)
print("pronto")
