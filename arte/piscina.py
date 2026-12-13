# Cena da Piscina ao vivo em 3D (Blender, por script), na mesma projeção do canvas da piscina
# (apps/web/src/piscina/geo.ts: tela de 344 x 232, origem em (136, 72), 8 x 4 px por ladrilho).
# Feita a partir das fotos do local (só como referência, nunca no repositório):
# piscina única e comprida sem raias, paredes do tanque pintadas de azul-claro, corrimão de metal,
# capa térmica enrolada num carretel, piso de cacos de pedra, pilares e treliças azul-claros,
# poltronas de bambu com almofada cinza sob um toldo, alambrado com tela verde-escura,
# parede cinza do fundo com cadeiras brancas, tatames EVA, pranchas e espaguetes, porta do vestiário
# e o painel de LED com o logo da Arena. Luz de tarde, sem pessoas.
# Gera: o fundo inteiro, 4 quadros da água (recorte do tanque, para animar), as colunas
# (recortadas, para entrarem na ordem de profundidade com as pessoas) e a camada da frente
# (treliças e bandeirolas, que passam por cima de todo mundo).
# Uso: blender -b -P arte/piscina.py -- <pasta-de-saida> [escala]
import bpy, bmesh, math, sys, os, json, random
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SAIDA = args[0] if args else os.path.join(os.path.dirname(__file__), "saida", "piscina")
K = int(args[1]) if len(args) > 1 else 4
AMOSTRAS = int(os.environ.get("AMOSTRAS", "96"))
os.makedirs(SAIDA, exist_ok=True)
random.seed(11)
# PERIODO=noite: a mesma cena com as luzes da noite (como a maquete do mapa)
NOITE = os.environ.get("PERIODO", "dia") == "noite"

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

# Reaproveita os blocos (materiais, formas e peças do local) da maquete da Arena.
_txt = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "maquete.py"), encoding="utf-8").read()
exec(_txt[_txt.index("def W(x, y, z=0.0):"):_txt.index("# ---------- Constantes da planta")])
_mat_agua_orig = mat_agua
def mat_agua(nome="agua"):
    m = _mat_agua_orig(nome)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = cor("#b4eefa")
    b.inputs["Transmission Weight"].default_value = 0.72
    return m

# ---------- Medidas (de geo.ts) ----------
GW, GH, OX, OY = 344, 232, 136, 72
FX, FY = 24, 15
POOL = dict(x0=5, x1=21, y0=4, y1=11)
PX_Z = 8 / math.cos(math.radians(45)) * math.cos(math.radians(30))  # px de tela por metro de altura
ALT_B = 58 / PX_Z       # parede cinza do fundo (lado curto, x = 0)
ALT_A = 42 / PX_Z       # alambrado (lado comprido, y = 0)
ALT_TRELICA = 74 / PX_Z
LINHA_POSTES = 3.35
POSTES_X = [6, 13, 20]
PROF = 1.2
NIVEL = -5 / PX_Z       # a água fica 5 px abaixo da borda
AZUL, AZUL_CLARO, CINZA = "#4a8fd0", "#8ccff5", "#6b7a8c"   # cores da Arena

frente = []   # camada que passa por cima das pessoas

# ---------- Piso de cacos de pedra, com o buraco do tanque ----------
pedra = mat_pedra()
x0, x1, y0, y1 = POOL["x0"], POOL["x1"], POOL["y0"], POOL["y1"]
B = 0.35
caixa(0, 0, -0.3, FX, y0 - B, 0, pedra, "deck")
caixa(0, y1 + B, -0.3, FX, FY, 0, pedra, "deck")
caixa(0, y0 - B, -0.3, x0 - B, y1 + B, 0, pedra, "deck")
caixa(x1 + B, y0 - B, -0.3, FX, y1 + B, 0, pedra, "deck")
borda = mat("borda", "#ece6da", 0.5)
caixa(x0 - B, y0 - B, -0.05, x1 + B, y0, 0.05, borda, "borda", 0.02)
caixa(x0 - B, y1, -0.05, x1 + B, y1 + B, 0.05, borda, "borda", 0.02)
caixa(x0 - B, y0, -0.05, x0, y1, 0.05, borda, "borda", 0.02)
caixa(x1, y0, -0.05, x1 + B, y1, 0.05, borda, "borda", 0.02)
# tanque pintado de azul-claro, sem raias
fundo_m = mat_fundo_piscina()
for n in fundo_m.node_tree.nodes:
    if n.type == "MATH":
        n.inputs[1].default_value = 0.22
    if n.type == "TEX_BRICK":
        for e in ("Color1", "Color2", "Mortar"):
            n.inputs[e].default_value = cor("#8bd9f2")
pintura = mat("pintura-tanque", "#86d3ee", 0.35)
caixa(x0, y0, -PROF - 0.05, x1, y1, -PROF, fundo_m, "fundo")
caixa(x0 - 0.05, y0, -PROF, x0, y1, 0, pintura, "parede-tanque")
caixa(x1, y0, -PROF, x1 + 0.05, y1, 0, pintura, "parede-tanque")
caixa(x0, y0 - 0.05, -PROF, x1, y0, 0, pintura, "parede-tanque")
caixa(x0, y1, -PROF, x1, y1 + 0.05, 0, pintura, "parede-tanque")
# corrimão de metal ao longo da borda comprida do fundo
corrimao("y", y0 - B - 0.16, x0 + 0.3, x1 - 0.3, 0.9, 1.6)
# capa térmica azul enrolada no carretel, na ponta da piscina
capa_termica(x1 + B + 0.75, y0 + 0.2, y1 - 0.2)

# ---------- Parede cinza do fundo (x = 0) ----------
parede_c = mat("parede-cinza", "#a9afb5", 0.85)
P0, P1 = 11.65, 13.4  # vão da porta do vestiário (a folha é desenhada pelo app)
for (a, b) in ((0, P0), (P1, FY)):
    caixa(-0.15, a, 0, 0, b, ALT_B, parede_c, "parede-b")
caixa(-0.15, P0, 2.6, 0, P1, ALT_B, parede_c, "parede-b")
caixa(-0.16, 0, 0.0, 0.01, FY, 0.3, mat("rodape-azul", AZUL, 0.5), "rodape")
caixa(-0.3, P0, 0, -0.15, P1, 2.6, mat("vao", "#26313f", 0.9), "vao")
caixa(-0.02, P0 - 0.08, 0, 0.03, P0, 2.68, mat("batente", "#dfe3e7", 0.5), "batente")
caixa(-0.02, P1, 0, 0.03, P1 + 0.08, 2.68, mat("batente", "#dfe3e7", 0.5), "batente")
caixa(-0.02, P0 - 0.08, 2.6, 0.03, P1 + 0.08, 2.68, mat("batente", "#dfe3e7", 0.5), "batente")
# painel luminoso de LED com o logo da Arena
painel_logo("x", 7.6, 0.0, 3.6, r=1.1, forca=3.6 if NOITE else 2.2)
# relógio de parede (os ponteiros são desenhados pelo app)
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=0.5, radius2=0.5, depth=0.06)
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Vector((0, 0, 1)).rotation_difference(Vector((0, 1, 0))).to_matrix())
bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(W(0.03, 2.575, 4.59)))
_obj("relogio", bm, mat("relogio", "#ffffff", 0.3))
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=0.55, radius2=0.55, depth=0.04)
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Vector((0, 0, 1)).rotation_difference(Vector((0, 1, 0))).to_matrix())
bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(W(0.0, 2.575, 4.59)))
_obj("aro", bm, mat("aro", "#2b3440", 0.3))
# tatames EVA encostados (amarelo, azul e vermelho)
for i, c in enumerate(["#f2c94c", "#3a7fd0", "#d6453d", "#f2c94c"]):
    caixa(0.05 + i * 0.05, 0.7 + i * 0.78, 0, 0.2 + i * 0.05, 1.42 + i * 0.78, 1.9 - (i % 2) * 0.2, mat(f"eva{i}", c, 0.75), "tatame", 0.03)
# cadeiras plásticas brancas empilhadas
cadeira_plastico(0.45, 4.2, 4)
cadeira_plastico(0.45, 4.85, 3)
cadeira_plastico(0.45, 14.1, 5)
cadeira_plastico(1.05, 14.1, 2)
# pranchas e espaguetes encostados na parede
for i, c in enumerate(["#f2b33d", "#e85d75", "#45b36b", AZUL, "#f2b33d"]):
    caixa(0.06, 9.4 + i * 0.3, 0, 0.12, 9.66 + i * 0.3, 0.62, mat(f"prancha{i}", c, 0.6), "prancha", 0.02)
for i, c in enumerate(["#f2c94c", "#e85d75", "#2bb3a3", "#f08a24", AZUL, "#45b36b"]):
    espaguete(0.12 + (i % 2) * 0.1, 11.0 + i * 0.09, c, 1.55)

# ---------- Alambrado com tela verde-escura (y = 0) e o toldo das poltronas ----------
alambrado("y", -0.05, 0, FX, ALT_A)
telha = mat_ladrilho("telha", "#a9b2bb", "#9ba5af", "#7d8792", escala=6.0, rug=0.35, tamanho=(0.08, 4.0))
toldo_z = 2.75
caixa(0, -0.1, toldo_z, FX, 1.35, toldo_z + 0.06, telha, "toldo")
caixa(0, 1.33, toldo_z - 0.12, FX, 1.4, toldo_z + 0.06, mat("calha-toldo", "#9aa4ae", 0.4, 0.6), "calha")
for x in range(2, FX, 4):
    cilindro(x, 1.3, 0, toldo_z, 0.04, mat("poste-toldo", "#9aa4ae", 0.4, 0.6), "poste-toldo")

# ---------- Poltronas de bambu e mesinhas (onde a família espera) ----------
for i in range(8):
    cx = 6.4 + i * 1.85
    poltrona_bambu(cx, 1.05)
    if i < 7:
        mesinha_bambu(cx + 0.925, 1.05)
planta(1.6, 0.6, 1.3)
planta(23.3, 0.7, 1.3)

# ---------- Água ----------
agua_m = mat_agua()
agua = caixa(x0, y0, -PROF, x1, y1, NIVEL, agua_m, "agua")

# ---------- Pilares quadrados azul-claros (entram na ordem de profundidade) ----------
pilar_m = mat("pilar", "#7fc2ea", 0.45, 0.2)
base_m = mat("base-pilar", "#9a9a94", 0.8)
colunas = []
for x in POSTES_X:
    colunas.append(caixa(x - 0.16, LINHA_POSTES - 0.16, 0.0, x + 0.16, LINHA_POSTES + 0.16, ALT_TRELICA, pilar_m, "pilar", 0.02))
    colunas.append(caixa(x - 0.24, LINHA_POSTES - 0.24, 0.0, x + 0.24, LINHA_POSTES + 0.24, 0.3, base_m, "base", 0.02))

# ---------- Treliças azul-claras e bandeirolas (camada da frente) ----------
trelica_m = mat("trelica", "#7fc2ea", 0.4, 0.3)

def trelica(xa, ya, xb, yb, z, h=0.55, passo=0.5):
    objs = [cilindro_deitado(xa, ya, xb, yb, z, 0.055, trelica_m, "banzo"), cilindro_deitado(xa, ya, xb, yb, z + h, 0.055, trelica_m, "banzo")]
    L = math.hypot(xb - xa, yb - ya)
    n = max(1, int(L / passo))
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        za, zb = (z, z + h) if i % 2 == 0 else (z + h, z)
        a = Vector(W(xa + (xb - xa) * t0, ya + (yb - ya) * t0, za))
        b = Vector(W(xa + (xb - xa) * t1, ya + (yb - ya) * t1, zb))
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.03, radius2=0.03, depth=(b - a).length)
        rot = Vector((0, 0, 1)).rotation_difference((b - a).normalized()).to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=rot, verts=bm.verts)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(a + b) / 2)
        objs.append(_obj("diagonal", bm, trelica_m))
    return objs

frente += trelica(0, LINHA_POSTES, FX, LINHA_POSTES, ALT_TRELICA)
for x in POSTES_X:
    frente += trelica(x, -0.1, x, FY, ALT_TRELICA + 0.02, 0.45)
# telhas: só uma faixa sobre a treliça de cima, com a faixa translúcida no meio (o resto fica aberto, como numa maquete)
frente.append(caixa(0, LINHA_POSTES - 0.55, ALT_TRELICA + 0.6, FX, LINHA_POSTES + 0.15, ALT_TRELICA + 0.66, telha, "telhado"))
frente.append(caixa(0, LINHA_POSTES + 0.15, ALT_TRELICA + 0.6, FX, LINHA_POSTES + 0.55, ALT_TRELICA + 0.66,
                    mat("telha-translucida", "#eef6fb", 0.2, transm=0.6, emissao="#ffffff", forca=0.25), "translucida"))
# bandeirolas cinza-escuro e turquesa cruzando a piscina
for x in (9.5, 16.5):
    frente += bandeirolas(x, LINHA_POSTES, x, FY - 0.5, ALT_TRELICA - 0.4, 26)
frente += bandeirolas(0.1, 7.5, FX - 0.5, 7.5, ALT_TRELICA - 1.2, 40)

# ---------- Luz de tarde ----------
mundo = bpy.data.worlds.new("ceu")
cena.world = mundo
mundo.use_nodes = True
mundo.node_tree.nodes["Background"].inputs["Color"].default_value = cor("#0e1a33") if NOITE else cor("#e4eefb")
mundo.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.25 if NOITE else 0.75
sd = bpy.data.lights.new("sol", "SUN")
sd.energy = 0.6 if NOITE else 4.2
sd.angle = math.radians(5)
sd.color = (0.65, 0.72, 1.0) if NOITE else (1.0, 0.92, 0.8)
sol = bpy.data.objects.new("sol", sd)
sol.rotation_euler = (math.radians(50), math.radians(8), math.radians(215))
COLE.objects.link(sol)
if NOITE:
    # refletores sob a treliça e luz subaquática, como a maquete à noite
    for xi in range(3):
        d = bpy.data.lights.new("refletor", "AREA")
        d.energy, d.size, d.color = 420, 3.0, (1.0, 0.88, 0.7)
        o = bpy.data.objects.new("refletor", d)
        o.location = Vector(W(POOL["x0"] + 2.7 + xi * 5.3, (POOL["y0"] + POOL["y1"]) / 2, ALT_TRELICA - 0.3))
        COLE.objects.link(o)
    for i in range(6):
        d = bpy.data.lights.new("sub", "POINT")
        d.energy, d.color = 90, (0.5, 0.9, 1.0)
        o = bpy.data.objects.new("sub", d)
        o.location = Vector(W(POOL["x0"] + 1.3 + i * 2.7, (POOL["y0"] + POOL["y1"]) / 2, -PROF + 0.3))
        COLE.objects.link(o)

# ---------- Câmera na projeção do canvas da piscina ----------
cam_d = bpy.data.cameras.new("cam")
cam_d.type = "ORTHO"
cam = bpy.data.objects.new("cam", cam_d)
COLE.objects.link(cam)
cena.camera = cam
dirv = (Vector(W(1, 1, 0)).normalized() * math.cos(math.radians(30)) + Vector((0, 0, math.sin(math.radians(30))))).normalized()
cam.location = Vector(W(0, 0, 0)) + dirv * 80
cam.rotation_euler = (-dirv).to_track_quat("-Z", "Y").to_euler()
cam_d.clip_end = 300
cam_d.ortho_scale = GW / 8 * math.cos(math.radians(45))
cam_d.shift_x = (GW / 2 - OX) / GW
cam_d.shift_y = -(GH / 2 - OY) / GW
cena.render.resolution_x = GW * K
cena.render.resolution_y = GH * K
cena.render.film_transparent = True
cena.render.engine = "CYCLES"
cena.cycles.samples = AMOSTRAS
cena.cycles.use_denoising = True
cena.cycles.transmission_bounces = 6
try:
    cena.view_settings.view_transform = "AgX"
    cena.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass
cena.view_settings.exposure = 0.35 if NOITE else 0.0
cena.render.image_settings.file_format = "PNG"
bpy.context.view_layer.update()

from bpy_extras.object_utils import world_to_camera_view
def tela(x, y, z=0.0):
    v = world_to_camera_view(cena, cam, Vector(W(x, y, z)))
    return (v.x * GW, (1 - v.y) * GH)

conf = {"origem": tela(0, 0), "x24": tela(24, 0), "y15": tela(0, 15)}

def render(nome):
    cena.render.filepath = os.path.join(SAIDA, nome)
    bpy.ops.render.render(write_still=True)

# 1) fundo completo (com a água no quadro 0)
noise = [n for n in agua_m.node_tree.nodes if n.type == "TEX_NOISE"][0]
caus = [n for n in MATS["fundo-piscina"].node_tree.nodes if n.type == "TEX_VORONOI"][0]
mapa = agua_m.node_tree.nodes.new("ShaderNodeMapping")
mapa2 = MATS["fundo-piscina"].node_tree.nodes.new("ShaderNodeMapping")
tc = [n for n in agua_m.node_tree.nodes if n.type == "TEX_COORD"][0]
tc2 = [n for n in MATS["fundo-piscina"].node_tree.nodes if n.type == "TEX_COORD"][0]
agua_m.node_tree.links.new(tc.outputs["Object"], mapa.inputs["Vector"])
agua_m.node_tree.links.new(mapa.outputs["Vector"], noise.inputs["Vector"])
MATS["fundo-piscina"].node_tree.links.new(tc2.outputs["Object"], mapa2.inputs["Vector"])
MATS["fundo-piscina"].node_tree.links.new(mapa2.outputs["Vector"], caus.inputs["Vector"])
if os.environ.get("SO_CONFERIR") == "1":
    print("conferencia", json.dumps(conf))
    raise SystemExit
QUADROS = 4
for o in frente:
    o.visible_camera = False   # some do fundo, mas deixa a sombra
for q in range(QUADROS):
    a = q / QUADROS * 2 * math.pi
    mapa.inputs["Location"].default_value = (math.cos(a) * 0.35, math.sin(a) * 0.35, 0)
    mapa2.inputs["Location"].default_value = (math.cos(a) * 0.12, math.sin(a) * 0.12, 0)
    render(f"piscina-quadro{q}.png")

# 2) a camada da frente: treliças e bandeirolas (o resto vira "buraco" transparente)
for o in COLE.objects:
    if o.type == "MESH" and o not in frente:
        o.is_holdout = True
for o in frente:
    o.visible_camera = True
render("piscina-frente.png")

# 3) só as colunas
for o in COLE.objects:
    if o.type == "MESH":
        o.is_holdout = o not in colunas
render("piscina-colunas.png")

# recortes: caixa da água e de cada coluna, em px da tela de 344 x 232
cantos = [tela(x0 - B, y0 - B), tela(x1 + B, y0 - B), tela(x1 + B, y1 + B), tela(x0 - B, y1 + B)]
xs, ys = [c[0] for c in cantos], [c[1] for c in cantos]
agua_box = [math.floor(min(xs)), math.floor(min(ys)) - 1, math.ceil(max(xs)), math.ceil(max(ys)) + 1]
cols = []
for x in POSTES_X:
    topo = tela(x, LINHA_POSTES, ALT_TRELICA)
    base = tela(x, LINHA_POSTES, 0)
    cols.append({"x": x, "y": LINHA_POSTES, "caixa": [math.floor(base[0] - 5), math.floor(topo[1]), math.ceil(base[0] + 5), math.ceil(base[1] + 4)]})
json.dump({"escala": K, "conferencia": conf, "agua": agua_box, "colunas": cols, "quadros": QUADROS}, open(os.path.join(SAIDA, "piscina.json"), "w"))
print("pronto")
