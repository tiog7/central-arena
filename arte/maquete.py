# Maquete 3D da Arena (Blender, por script). Tudo original, sem dados reais.
# Uso: blender -b -P arte/maquete.py -- <pasta-de-saida> [dia|noite] [largura]
#
# O mapa do app usa uma grade de 21 x 13 ladrilhos (mapa/salas.ts). Aqui 1 ladrilho = 1 m.
# A câmera é ortográfica, no mesmo ângulo 2:1 do mapa, e enquadra a cena de modo que o
# ponto (x, y) do piso caia exatamente onde a função iso() do app o coloca:
#   tela_x = 118 + (x - y) * 8 ; tela_y = 36 + (x + y) * 4   (numa tela de 300 x 184)
# Assim os botões das salas e os personagens continuam nos mesmos lugares.

import bpy, bmesh, math, sys, os, json, random
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SAIDA = args[0] if args else os.path.join(os.path.dirname(__file__), "saida")
PERIODO = args[1] if len(args) > 1 else "dia"
LARG = int(args[2]) if len(args) > 2 else 1200
AMOSTRAS = int(os.environ.get("AMOSTRAS", "96"))
os.makedirs(SAIDA, exist_ok=True)
random.seed(7)
NOITE = PERIODO == "noite"

# ---------- Cena limpa ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

def W(x, y, z=0.0):
    """Ponto do mapa (x desce para a direita, y desce para a esquerda) no mundo do Blender."""
    return (y, x, z)

# ---------- Materiais ----------
MATS = {}

def _bsdf(m):
    return m.node_tree.nodes.get("Principled BSDF")

def _set(b, nome, valor):
    if nome in b.inputs:
        b.inputs[nome].default_value = valor

def cor(hexa):
    h = hexa.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(r), lin(g), lin(b), 1.0)

def mat(nome, hexa, rug=0.6, metal=0.0, emissao=None, forca=0.0, transm=0.0, alfa=1.0):
    if nome in MATS:
        return MATS[nome]
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    b = _bsdf(m)
    _set(b, "Base Color", cor(hexa))
    _set(b, "Roughness", rug)
    _set(b, "Metallic", metal)
    if transm:
        _set(b, "Transmission Weight", transm)
        _set(b, "Transmission", transm)
        _set(b, "IOR", 1.33)
    if emissao:
        _set(b, "Emission Color", cor(emissao))
        _set(b, "Emission", cor(emissao))
        _set(b, "Emission Strength", forca)
    if alfa < 1:
        _set(b, "Alpha", alfa)
    MATS[nome] = m
    return m

def mat_ladrilho(nome, a, b_, rejunte, escala=4.0, rug=0.35, tamanho=(0.5, 0.5)):
    """Piso ou azulejo de ladrilhos, procedural (Brick Texture em coordenadas do objeto)."""
    if nome in MATS:
        return MATS[nome]
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree
    b = _bsdf(m)
    _set(b, "Roughness", rug)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    br = nt.nodes.new("ShaderNodeTexBrick")
    br.offset = 0.0
    br.inputs["Color1"].default_value = cor(a)
    br.inputs["Color2"].default_value = cor(b_)
    br.inputs["Mortar"].default_value = cor(rejunte)
    br.inputs["Scale"].default_value = escala
    br.inputs["Mortar Size"].default_value = 0.012
    br.inputs["Brick Width"].default_value = tamanho[0]
    br.inputs["Row Height"].default_value = tamanho[1]
    nt.links.new(tc.outputs["Object"], br.inputs["Vector"])
    nt.links.new(br.outputs["Color"], b.inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.15
    nt.links.new(br.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    MATS[nome] = m
    return m

def mat_madeira(nome, a, b_):
    if nome in MATS:
        return MATS[nome]
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree
    b = _bsdf(m)
    _set(b, "Roughness", 0.45)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.0, 8.0, 1.0)
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 6.0
    nz.inputs["Detail"].default_value = 6.0
    rp = nt.nodes.new("ShaderNodeValToRGB")
    rp.color_ramp.elements[0].color = cor(a)
    rp.color_ramp.elements[1].color = cor(b_)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], nz.inputs["Vector"])
    nt.links.new(nz.outputs["Fac"], rp.inputs["Fac"])
    nt.links.new(rp.outputs["Color"], b.inputs["Base Color"])
    MATS[nome] = m
    return m

def mat_agua(nome="agua"):
    if nome in MATS:
        return MATS[nome]
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree
    b = _bsdf(m)
    _set(b, "Base Color", cor("#8fe3f2"))
    _set(b, "Roughness", 0.04)
    _set(b, "Transmission Weight", 0.8)
    _set(b, "Transmission", 0.8)
    _set(b, "IOR", 1.33)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 3.5
    nz.inputs["Detail"].default_value = 4.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    nt.links.new(nz.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    MATS[nome] = m
    return m

def mat_fundo_piscina(nome="fundo-piscina"):
    """Azulejo azul do fundo, com cáusticas falsas (Voronoi) que a água deixa ver."""
    if nome in MATS:
        return MATS[nome]
    m = mat_ladrilho(nome, "#6fd0ef", "#67c9ea", "#e8f6fb", escala=4.0, rug=0.3)
    nt = m.node_tree
    b = _bsdf(m)
    tc = [n for n in nt.nodes if n.type == "TEX_COORD"][0]
    vo = nt.nodes.new("ShaderNodeTexVoronoi")
    vo.feature = "DISTANCE_TO_EDGE"
    vo.inputs["Scale"].default_value = 2.6
    rp = nt.nodes.new("ShaderNodeValToRGB")
    rp.color_ramp.elements[0].position = 0.0
    rp.color_ramp.elements[0].color = (1, 1, 1, 1)
    rp.color_ramp.elements[1].position = 0.035
    rp.color_ramp.elements[1].color = (0, 0, 0, 1)
    nt.links.new(tc.outputs["Object"], vo.inputs["Vector"])
    nt.links.new(vo.outputs["Distance"], rp.inputs["Fac"])
    _set(b, "Emission Color", cor("#bff3ff"))
    _set(b, "Emission", cor("#bff3ff"))
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = 0.45
    nt.links.new(rp.outputs["Color"], mul.inputs[0])
    nt.links.new(mul.outputs["Value"], b.inputs["Emission Strength"])
    MATS[nome] = m
    return m

# ---------- Geometria ----------
COLE = bpy.data.collections.new("Arena")
cena.collection.children.link(COLE)

def _obj(nome, bm, m):
    me = bpy.data.meshes.new(nome)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nome, me)
    if m:
        o.data.materials.append(m)
    COLE.objects.link(o)
    return o

def caixa(x0, y0, z0, x1, y1, z1, m, nome="caixa", chanfro=0.0):
    bm = bmesh.new()
    xs, ys = sorted((x0, x1)), sorted((y0, y1))
    vs = [bm.verts.new(W(x, y, z)) for z in (z0, z1) for y in ys for x in xs]
    f = lambda *i: bm.faces.new([vs[k] for k in i])
    f(0, 1, 3, 2); f(4, 6, 7, 5); f(0, 4, 5, 1); f(2, 3, 7, 6); f(0, 2, 6, 4); f(1, 5, 7, 3)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if chanfro > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=chanfro, segments=2, affect="EDGES")
    return _obj(nome, bm, m)

def cilindro(x, y, z0, z1, r, m, nome="cil", lados=16):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=lados, radius1=r, radius2=r, depth=z1 - z0)
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(W(x, y, (z0 + z1) / 2)))
    return _obj(nome, bm, m)

def cilindro_deitado(x0, y0, x1, y1, z, r, m, nome="tubo", lados=10):
    bm = bmesh.new()
    a, b = Vector(W(x0, y0, z)), Vector(W(x1, y1, z))
    bmesh.ops.create_cone(bm, cap_ends=True, segments=lados, radius1=r, radius2=r, depth=(b - a).length)
    d = (b - a).normalized()
    rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=rot, verts=bm.verts)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(a + b) / 2)
    return _obj(nome, bm, m)

def esfera(x, y, z, r, m, nome="esfera", achatar=1.0):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=r)
    for v in bm.verts:
        v.co.z *= achatar
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(W(x, y, z)))
    o = _obj(nome, bm, m)
    for p in o.data.polygons:
        p.use_smooth = True
    return o

def planta(x, y, escala=1.0):
    vaso = mat("vaso", "#c96f4a", 0.7)
    folha = mat("folha", "#3f8f4f", 0.6)
    folha2 = mat("folha2", "#5fae5a", 0.6)
    cilindro(x, y, 0, 0.32 * escala, 0.17 * escala, vaso, "vaso")
    for i in range(5):
        a = i * 1.256
        esfera(x + math.cos(a) * 0.12 * escala, y + math.sin(a) * 0.12 * escala, (0.5 + (i % 2) * 0.12) * escala, 0.17 * escala, folha if i % 2 else folha2, "folha", 1.1)
    esfera(x, y, 0.72 * escala, 0.15 * escala, folha2, "folha", 1.2)

def cadeira(x, y, cor_hex, virada=0):
    m = mat(f"cadeira-{cor_hex}", cor_hex, 0.5)
    pe = mat("metal-escuro", "#3b4350", 0.4, 0.6)
    caixa(x - 0.2, y - 0.2, 0.42, x + 0.2, y + 0.2, 0.48, m, "assento", 0.02)
    if virada == 0:
        caixa(x - 0.2, y - 0.22, 0.48, x + 0.2, y - 0.18, 0.85, m, "encosto", 0.02)
    else:
        caixa(x - 0.22, y - 0.2, 0.48, x - 0.18, y + 0.2, 0.85, m, "encosto", 0.02)
    cilindro(x, y, 0.05, 0.42, 0.03, pe, "pe")
    cilindro(x, y, 0.0, 0.05, 0.2, pe, "base")

def mesa(x0, y0, x1, y1, tampo="#e9e1d3", alt=0.74):
    t = mat_madeira(f"tampo-{tampo}", tampo, "#cdbfa8")
    pe = mat("metal-claro", "#9aa4b1", 0.35, 0.7)
    caixa(x0, y0, alt - 0.04, x1, y1, alt, t, "tampo", 0.01)
    for (x, y) in ((x0 + 0.06, y0 + 0.06), (x1 - 0.06, y0 + 0.06), (x0 + 0.06, y1 - 0.06), (x1 - 0.06, y1 - 0.06)):
        cilindro(x, y, 0, alt - 0.04, 0.03, pe, "perna")

def monitor(x, y, z, lado="y"):
    preto = mat("preto", "#1d232c", 0.3)
    tela = mat("tela", "#9fd6f7", 0.2, emissao="#bfe6ff", forca=1.6 if NOITE else 0.6)
    if lado == "y":
        caixa(x - 0.28, y - 0.03, z + 0.12, x + 0.28, y + 0.01, z + 0.46, preto, "monitor")
        caixa(x - 0.25, y + 0.011, z + 0.15, x + 0.25, y + 0.02, z + 0.43, tela, "tela")
    else:
        caixa(x - 0.03, y - 0.28, z + 0.12, x + 0.01, y + 0.28, z + 0.46, preto, "monitor")
        caixa(x + 0.011, y - 0.25, z + 0.15, x + 0.02, y + 0.25, z + 0.43, tela, "tela")
    cilindro(x, y, z, z + 0.12, 0.025, preto, "haste")

# ---------- Peças do local real (fotos de referência da Arena) ----------
LOGO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "apps", "web", "public", "logo.jpg")

def mat_pedra(nome="pedra"):
    """Piso de cacos de pedra (bege e cinza, tipo São Tomé), em coordenadas do mundo."""
    if nome in MATS:
        return MATS[nome]
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree
    b = _bsdf(m)
    _set(b, "Roughness", 0.75)
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    v1 = nt.nodes.new("ShaderNodeTexVoronoi")
    v1.inputs["Scale"].default_value = 2.2
    v1.inputs["Randomness"].default_value = 1.0
    rp = nt.nodes.new("ShaderNodeValToRGB")
    rp.color_ramp.interpolation = "CONSTANT"
    tons = [(0.0, "#d9cdb3"), (0.22, "#cbbfa3"), (0.42, "#b9b4aa"), (0.58, "#e2d7c0"), (0.74, "#a9a59d"), (0.88, "#d2c29e")]
    rp.color_ramp.elements[0].position, rp.color_ramp.elements[0].color = tons[0][0], cor(tons[0][1])
    rp.color_ramp.elements[1].position, rp.color_ramp.elements[1].color = tons[1][0], cor(tons[1][1])
    for p, c in tons[2:]:
        e = rp.color_ramp.elements.new(p)
        e.color = cor(c)
    v2 = nt.nodes.new("ShaderNodeTexVoronoi")
    v2.feature = "DISTANCE_TO_EDGE"
    v2.inputs["Scale"].default_value = 2.2
    v2.inputs["Randomness"].default_value = 1.0
    junta = nt.nodes.new("ShaderNodeValToRGB")
    junta.color_ramp.elements[0].position = 0.0
    junta.color_ramp.elements[0].color = cor("#8c8576")
    junta.color_ramp.elements[1].position = 0.035
    junta.color_ramp.elements[1].color = (1, 1, 1, 1)
    mul = nt.nodes.new("ShaderNodeMix")
    mul.data_type = "RGBA"
    mul.blend_type = "MULTIPLY"
    mul.inputs["Factor"].default_value = 1.0
    nt.links.new(geo.outputs["Position"], v1.inputs["Vector"])
    nt.links.new(geo.outputs["Position"], v2.inputs["Vector"])
    nt.links.new(v1.outputs["Color"], rp.inputs["Fac"])
    nt.links.new(rp.outputs["Color"], mul.inputs[6])
    nt.links.new(v2.outputs["Distance"], junta.inputs["Fac"])
    nt.links.new(junta.outputs["Color"], mul.inputs[7])
    nt.links.new(mul.outputs[2], b.inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.25
    nt.links.new(junta.outputs["Color"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    MATS[nome] = m
    return m

def painel_logo(parede, pos, fixo, zc, r=0.9, forca=1.6):
    """Painel luminoso de LED com o logo da Arena (a imagem do repositório, sem redesenhar).
    parede "y": parede ao longo de x (y = fixo); "x": parede ao longo de y (x = fixo)."""
    img = bpy.data.images.load(LOGO, check_existing=True)
    m = bpy.data.materials.new("logo-led")
    m.use_nodes = True
    nt = m.node_tree
    b = _bsdf(m)
    tx = nt.nodes.new("ShaderNodeTexImage")
    tx.image = img
    nt.links.new(tx.outputs["Color"], b.inputs["Base Color"])
    nt.links.new(tx.outputs["Color"], b.inputs["Emission Color"])
    _set(b, "Emission Strength", forca)
    _set(b, "Roughness", 0.3)
    # caixa escura do painel e o filete de LED azul-claro em volta
    L = r * 1.18
    caixa_m = mat("painel-led", "#1e2530", 0.4)
    filete = mat("filete-led", "#8ccff5", 0.3, emissao="#8ccff5", forca=forca * 2.2)
    if parede == "y":
        caixa(pos - L, fixo, zc - L, pos + L, fixo + 0.12, zc + L, caixa_m, "painel", 0.04)
        caixa(pos - L + 0.06, fixo + 0.12, zc - L + 0.06, pos + L - 0.06, fixo + 0.13, zc - L + 0.1, filete, "filete")
        caixa(pos - L + 0.06, fixo + 0.12, zc + L - 0.1, pos + L - 0.06, fixo + 0.13, zc + L - 0.06, filete, "filete")
    else:
        caixa(fixo, pos - L, zc - L, fixo + 0.12, pos + L, zc + L, caixa_m, "painel", 0.04)
        caixa(fixo + 0.12, pos - L + 0.06, zc - L + 0.06, fixo + 0.13, pos + L - 0.06, zc - L + 0.1, filete, "filete")
        caixa(fixo + 0.12, pos - L + 0.06, zc + L - 0.1, fixo + 0.13, pos + L - 0.06, zc + L - 0.06, filete, "filete")
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    n = 64
    d = 0.135
    def ponto(dx, dz):
        if parede == "y":
            return bm.verts.new(W(pos + dx, fixo + d, zc + dz))
        return bm.verts.new(W(fixo + d, pos + dx, zc + dz))
    centro = ponto(0, 0)
    anel = [ponto(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    for i in range(n):
        f = bm.faces.new((centro, anel[i], anel[(i + 1) % n]))
        for lp in f.loops:
            co = lp.vert.co
            if lp.vert is centro:
                u, v = 0.5, 0.5
            else:
                k = anel.index(lp.vert)
                a = 2 * math.pi * k / n
                u, v = 0.5 + (0.475 if parede == "y" else -0.475) * math.cos(a), 0.5 + 0.475 * math.sin(a)
            lp[uv].uv = (u, v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = _obj("logo", bm, m)
    return o

def poltrona_bambu(x, y, almofada_hex="#9aa0a6"):
    """Poltrona de bambu com almofada cinza (virada para a piscina, +y)."""
    bambu = mat_madeira("bambu", "#c99a5b", "#a97c45")
    alm = mat("almofada-cinza", almofada_hex, 0.85)
    caixa(x - 0.34, y - 0.3, 0.38, x + 0.34, y + 0.3, 0.5, alm, "assento", 0.05)
    caixa(x - 0.34, y - 0.33, 0.5, x + 0.34, y - 0.2, 1.0, alm, "encosto", 0.05)
    caixa(x - 0.4, y - 0.33, 0.38, x - 0.33, y + 0.3, 0.68, bambu, "braco", 0.02)
    caixa(x + 0.33, y - 0.33, 0.38, x + 0.4, y + 0.3, 0.68, bambu, "braco", 0.02)
    for (dx, dy) in ((-0.36, -0.3), (0.36, -0.3), (-0.36, 0.27), (0.36, 0.27)):
        cilindro(x + dx, y + dy, 0, 0.4, 0.028, bambu, "perna")

def mesinha_bambu(x, y):
    bambu = mat_madeira("bambu", "#c99a5b", "#a97c45")
    cilindro(x, y, 0.48, 0.53, 0.3, bambu, "tampo")
    cilindro(x, y, 0, 0.48, 0.04, bambu, "pe")

def alambrado(eixo, fixo, a, b, alt, verde="#21402e"):
    """Alambrado com tela verde-escura (sombrite) e postes de metal."""
    tela_m = mat("tela-verde", verde, 0.9)
    poste = mat("poste-alambrado", "#6f7882", 0.4, 0.6)
    if eixo == "y":
        caixa(a, fixo, 0, b, fixo + 0.04, alt, tela_m, "tela")
    else:
        caixa(fixo, a, 0, fixo + 0.04, b, alt, tela_m, "tela")
    k = a
    while k <= b + 1e-6:
        if eixo == "y":
            cilindro(k, fixo + 0.07, 0, alt + 0.05, 0.035, poste, "poste")
        else:
            cilindro(fixo + 0.07, k, 0, alt + 0.05, 0.035, poste, "poste")
        k += 2.5

def capa_termica(x, y0, y1, z=0.0):
    """Capa térmica azul enrolada num carretel, na ponta da piscina (rolo ao longo de y)."""
    inox_m = mat("inox", "#d9dee5", 0.15, 1.0)
    capa = mat("capa-termica", "#2f7fd1", 0.35)
    cilindro_deitado(x, y0 + 0.15, x, y1 - 0.15, z + 0.7, 0.28, capa, "rolo", 20)
    cilindro_deitado(x, y0, x, y1, z + 0.7, 0.04, inox_m, "eixo")
    for yy in (y0, y1):
        cilindro(x, yy, z, z + 0.72, 0.035, inox_m, "suporte")
        cilindro_deitado(x - 0.3, yy, x + 0.3, yy, z + 0.03, 0.03, inox_m, "pe-suporte")

def corrimao(eixo, fixo, a, b, alt=0.9, passo=1.2):
    """Corrimão de metal ao longo de uma borda da piscina."""
    inox_m = mat("inox", "#d9dee5", 0.15, 1.0)
    if eixo == "y":
        cilindro_deitado(a, fixo, b, fixo, alt, 0.03, inox_m, "corrimao")
    else:
        cilindro_deitado(fixo, a, fixo, b, alt, 0.03, inox_m, "corrimao")
    k = a
    while k <= b + 1e-6:
        if eixo == "y":
            cilindro(k, fixo, 0, alt, 0.025, inox_m, "poste")
        else:
            cilindro(fixo, k, 0, alt, 0.025, inox_m, "poste")
        k += passo

def cadeira_plastico(x, y, empilhadas=1):
    branco = mat("plastico-branco", "#f2f3f1", 0.35)
    for i in range(empilhadas):
        z = i * 0.09
        caixa(x - 0.24, y - 0.24, 0.42 + z, x + 0.24, y + 0.24, 0.46 + z, branco, "assento", 0.04)
        caixa(x - 0.24, y - 0.26, 0.46 + z, x + 0.24, y - 0.21, 0.92 + z, branco, "encosto", 0.03)
    for (dx, dy) in ((-0.21, -0.21), (0.21, -0.21), (-0.21, 0.21), (0.21, 0.21)):
        cilindro(x + dx, y + dy, 0, 0.44, 0.022, branco, "perna")

def espaguete(x, y, cor_hex, alt=1.5):
    cilindro(x, y, 0, alt, 0.045, mat(f"espaguete-{cor_hex}", cor_hex, 0.6), "espaguete", 10)

def bandeirolas(xa, ya, xb, yb, z, n, cores=("#3d454f", "#2bb3a3"), tam=0.22):
    """Fio de bandeirolas triangulares entre dois pontos (em coordenadas da planta)."""
    fio = mat("fio", "#5a626c", 0.6)
    cilindro_deitado(xa, ya, xb, yb, z, 0.008, fio, "fio", 6)
    objs = []
    for i in range(n):
        t = (i + 0.5) / n
        x, y = xa + (xb - xa) * t, ya + (yb - ya) * t
        dx, dy = (xb - xa) / n * 0.4, (yb - ya) / n * 0.4
        bm = bmesh.new()
        v = [bm.verts.new(W(x - dx, y - dy, z)), bm.verts.new(W(x + dx, y + dy, z)), bm.verts.new(W(x, y, z - tam))]
        bm.faces.new(v)
        objs.append(_obj("bandeirola", bm, mat(f"band-{cores[i % len(cores)]}", cores[i % len(cores)], 0.7)))
    return objs

# ---------- Constantes da planta ----------
ALT_PAREDE = 2.7      # paredes de fora, ao fundo
ALT_DIVISA = 0.55     # divisórias internas, cortadas para ver dentro (como maquete)
ESP = 0.12

SALAS = {
    "estudio": (0, 6, 0, 4), "equipe": (0, 6, 4, 8), "piscina": (6, 16, 0, 8),
    "almoxarifado": (16, 21, 0, 4), "vestiario": (16, 21, 4, 8), "financeiro": (0, 6, 8, 13),
    "recepcao": (6, 16, 8, 13), "mural": (16, 21, 8, 13),
}

# ---------- Pisos ----------
PISOS = {
    # piso de pedra em toda a Arena, como no local e nas salas do Meshy (o vestiário fica com ladrilho)
    "estudio": mat_pedra(),
    "equipe": mat_pedra(),
    "piscina": mat_ladrilho("piso-piscina", "#e4d8bf", "#ddd0b4", "#c9bb9c", escala=3.0, rug=0.55),
    "almoxarifado": mat_pedra(),
    "vestiario": mat_ladrilho("piso-vest", "#bfe3e8", "#b4dbe1", "#8fbcc4", escala=5.0, rug=0.4),
    "financeiro": mat_pedra(),
    "recepcao": mat_pedra(),
    "mural": mat("grama", "#7fb85a", 0.9),
}

# Base do prédio (laje) e borda externa
LAJE = mat("laje", "#aab3bf", 0.9)
# a laje tem um buraco onde fica o tanque da piscina (7,2..14,8 x 2,0..6,2)
caixa(-0.3, -0.3, -1.3, 21.3, 1.72, -0.02, LAJE, "laje")
caixa(-0.3, 6.48, -1.3, 21.3, 13.3, -0.02, LAJE, "laje")
caixa(-0.3, 1.72, -1.3, 6.92, 6.48, -0.02, LAJE, "laje")
caixa(15.08, 1.72, -1.3, 21.3, 6.48, -0.02, LAJE, "laje")
for sid, (x0, x1, y0, y1) in SALAS.items():
    if sid == "piscina":
        continue
    caixa(x0, y0, -0.02, x1, y1, 0.0, PISOS[sid], f"piso-{sid}")

inox = mat("inox", "#d9dee5", 0.15, 1.0)
# ---------- Piscina (como o local real: única, comprida, sem raias) ----------
PX0, PX1, PY0, PY1 = 7.2, 14.8, 2.0, 6.2   # espelho d'água 7,6 x 4,2
PROF = 1.1
piso_p = mat_pedra()
caixa(6, 0, -0.02, 16, PY0, 0.0, piso_p, "deck")
caixa(6, PY1, -0.02, 16, 8, 0.0, piso_p, "deck")
caixa(6, PY0, -0.02, PX0, PY1, 0.0, piso_p, "deck")
caixa(PX1, PY0, -0.02, 16, PY1, 0.0, piso_p, "deck")
borda = mat("borda", "#ece6da", 0.5)
B = 0.28
caixa(PX0 - B, PY0 - B, 0.0, PX1 + B, PY0, 0.06, borda, "borda", 0.02)
caixa(PX0 - B, PY1, 0.0, PX1 + B, PY1 + B, 0.06, borda, "borda", 0.02)
caixa(PX0 - B, PY0, 0.0, PX0, PY1, 0.06, borda, "borda", 0.02)
caixa(PX1, PY0, 0.0, PX1 + B, PY1, 0.06, borda, "borda", 0.02)
fundo = mat_fundo_piscina()
for n in fundo.node_tree.nodes:
    if n.type == "MATH":
        n.inputs[1].default_value = 0.22
    if n.type == "TEX_BRICK":
        for e in ("Color1", "Color2", "Mortar"):
            n.inputs[e].default_value = cor("#8bd9f2")
pintura = mat("pintura-tanque", "#86d3ee", 0.35)
caixa(PX0, PY0, -PROF - 0.05, PX1, PY1, -PROF, fundo, "fundo")
caixa(PX0 - 0.05, PY0, -PROF, PX0, PY1, 0, pintura, "parede-tanque")
caixa(PX1, PY0, -PROF, PX1 + 0.05, PY1, 0, pintura, "parede-tanque")
caixa(PX0, PY0 - 0.05, -PROF, PX1, PY0, 0, pintura, "parede-tanque")
caixa(PX0, PY1, -PROF, PX1, PY1 + 0.05, 0, pintura, "parede-tanque")
# água (o app desenha a ondulação por cima)
caixa(PX0, PY0, -PROF, PX1, PY1, -0.1, mat_agua(), "agua")
# corrimão de metal na borda do lado das poltronas e a capa térmica enrolada na ponta
corrimao("y", PY0 - B - 0.12, PX0 + 0.2, PX1 - 0.2, 0.85, 1.2)
capa_termica(PX1 + B + 0.45, PY0 + 0.15, PY1 - 0.15)
# poltronas de bambu com almofada cinza e mesinhas, sob um toldo de telha
for i in range(5):
    cx = 9.5 + i * 1.3
    poltrona_bambu(cx, 0.75)
    if i < 4:
        mesinha_bambu(cx + 0.65, 0.75)
telha = mat_ladrilho("telha", "#a9b2bb", "#9ba5af", "#7d8792", escala=6.0, rug=0.35, tamanho=(0.08, 4.0))
caixa(9.0, 0.0, 2.15, 16, 1.0, 2.2, telha, "toldo")
for x in (9.1, 12.5, 15.9):
    cilindro(x, 0.95, 0, 2.15, 0.035, mat("poste-toldo", "#9aa4ae", 0.4, 0.6), "poste-toldo")
# fundo: parede cinza com o painel de LED do logo, tatames EVA, cadeiras brancas, pranchas e espaguetes
caixa(6.0, 0.0, 0, 9.0, 0.05, ALT_PAREDE - 0.02, mat("parede-cinza", "#a9afb5", 0.85), "parede-cinza")
painel_logo("y", 7.5, 0.05, 1.85, r=0.55, forca=3.6 if NOITE else 2.0)
for i, c in enumerate(["#f2c94c", "#3a7fd0", "#d6453d"]):
    caixa(6.2 + i * 0.55, 0.08 + i * 0.04, 0, 6.7 + i * 0.55, 0.2 + i * 0.04, 1.15, mat(f"eva{i}", c, 0.75), "tatame", 0.03)
cadeira_plastico(8.55, 0.4, 4)
for i, c in enumerate(["#f2b33d", "#e85d75", "#45b36b", "#4a8fd0"]):
    caixa(6.12, 1.0 + i * 0.3, 0, 6.2, 1.26 + i * 0.3, 0.6, mat(f"prancha{i}", c, 0.6), "prancha", 0.02)
for i, c in enumerate(["#f2c94c", "#e85d75", "#2bb3a3", "#f08a24", "#4a8fd0"]):
    espaguete(6.2, 2.4 + i * 0.1, c, 1.3)
# pilares quadrados azul-claros com a treliça, e as bandeirolas cruzando a piscina
pilar = mat("pilar", "#7fc2ea", 0.45, 0.2)
for (x, y) in ((6.3, 1.5), (15.7, 1.5), (6.3, 7.7), (15.7, 7.7)):
    caixa(x - 0.09, y - 0.09, 0, x + 0.09, y + 0.09, 2.6, pilar, "pilar", 0.01)
cilindro_deitado(6.3, 1.5, 15.7, 1.5, 2.6, 0.05, pilar, "trelica")
cilindro_deitado(6.3, 1.5, 15.7, 1.5, 2.3, 0.04, pilar, "trelica")
for k in range(19):
    xa, xb = 6.3 + k * 0.5, 6.3 + (k + 1) * 0.5
    za, zb = (2.3, 2.6) if k % 2 == 0 else (2.6, 2.3)
    a, b_ = Vector(W(xa, 1.5, za)), Vector(W(xb, 1.5, zb))
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.02, radius2=0.02, depth=(b_ - a).length)
    bmesh.ops.transform(bm, matrix=Vector((0, 0, 1)).rotation_difference((b_ - a).normalized()).to_matrix().to_4x4(), verts=bm.verts)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(a + b_) / 2)
    _obj("diagonal", bm, pilar)
bandeirolas(6.3, 1.5, 15.7, 7.7, 2.45, 30, tam=0.16)
bandeirolas(15.7, 1.5, 6.3, 7.7, 2.45, 30, tam=0.16)

# ---------- Paredes de fora (fundo) com janelas ----------
parede_fora = mat("parede-fora", "#f3f4f6", 0.85)
rodape = mat("rodape", "#2b6fc0", 0.5)
vidro = mat("vidro", "#cfeefc", 0.05, emissao="#fff2cc" if NOITE else "#e8f7ff", forca=0.9 if NOITE else 0.35)
caixilho = mat("caixilho", "#59636f", 0.4, 0.5)

def parede_x(y, x0, x1, alt, m, janelas=()):
    """Parede ao longo de x (no fundo, y fixo)."""
    caixa(x0, y - ESP, 0, x1, y, alt, m, "parede")
    caixa(x0, y - ESP - 0.002, 0, x1, y + 0.002, 0.12, rodape, "rodape")
    for (a, b, z0, z1) in janelas:
        caixa(a, y - ESP - 0.01, z0, b, y + 0.01, z1, caixilho, "caixilho")
        caixa(a + 0.05, y - ESP - 0.02, z0 + 0.05, b - 0.05, y + 0.02, z1 - 0.05, vidro, "vidro")
        for k in range(1, int((b - a) / 0.9)):
            xx = a + k * (b - a) / int((b - a) / 0.9)
            caixa(xx - 0.02, y - ESP - 0.03, z0, xx + 0.02, y + 0.03, z1, caixilho, "montante")

def parede_y(x, y0, y1, alt, m, janelas=()):
    caixa(x - ESP, y0, 0, x, y1, alt, m, "parede")
    caixa(x - ESP - 0.002, y0, 0, x + 0.002, y1, 0.12, rodape, "rodape")
    for (a, b, z0, z1) in janelas:
        caixa(x - ESP - 0.01, a, z0, x + 0.01, b, z1, caixilho, "caixilho")
        caixa(x - ESP - 0.02, a + 0.05, z0 + 0.05, x + 0.02, b - 0.05, z1 - 0.05, vidro, "vidro")
        for k in range(1, int((b - a) / 0.9)):
            yy = a + k * (b - a) / int((b - a) / 0.9)
            caixa(x - ESP - 0.03, yy - 0.02, z0, x + 0.03, yy + 0.02, z1, caixilho, "montante")

# fundo ao longo de y = 0 (estúdio, piscina, almoxarifado)
parede_x(0, -ESP, 21, ALT_PAREDE, parede_fora, janelas=[(17.0, 20.0, 1.5, 2.3)])
# piscina: alambrado com tela verde-escura na frente da parede de fora
alambrado("y", 0.02, 9.0, 16.0, ALT_PAREDE - 0.3)
# fundo ao longo de x = 0 (estúdio, equipe, financeiro)
parede_y(0, 0, 13, ALT_PAREDE, parede_fora, janelas=[(4.6, 7.4, 1.0, 2.2), (9.0, 12.0, 1.0, 2.2)])
# faixa azul no alto das paredes de fora (identidade da Arena, sem texto)
caixa(-ESP, -ESP - 0.01, ALT_PAREDE - 0.25, 21, 0.01, ALT_PAREDE - 0.12, rodape, "faixa-topo")
caixa(-ESP - 0.01, 0, ALT_PAREDE - 0.25, 0.01, 13, ALT_PAREDE - 0.12, rodape, "faixa-topo")

# ---------- Divisórias internas, baixas ----------
divisa = mat("divisa", "#e9ecef", 0.8)
tampa = mat("tampa-divisa", "#ffffff", 0.6)

def divisoria(x0, y0, x1, y1, portas=()):
    """Mureta entre salas, com vãos de porta (a, b) ao longo dela."""
    ao_longo_x = abs(y1 - y0) < 1e-6
    a0, a1 = (x0, x1) if ao_longo_x else (y0, y1)
    cortes = sorted(portas)
    trechos, ini = [], a0
    for (p0, p1) in cortes:
        trechos.append((ini, p0)); ini = p1
    trechos.append((ini, a1))
    for (s0, s1) in trechos:
        if s1 - s0 < 0.05:
            continue
        if ao_longo_x:
            caixa(s0, y0 - ESP / 2, 0, s1, y0 + ESP / 2, ALT_DIVISA, divisa, "divisa")
            caixa(s0, y0 - ESP / 2 - 0.02, ALT_DIVISA, s1, y0 + ESP / 2 + 0.02, ALT_DIVISA + 0.04, tampa, "tampa")
        else:
            caixa(x0 - ESP / 2, s0, 0, x0 + ESP / 2, s1, ALT_DIVISA, divisa, "divisa")
            caixa(x0 - ESP / 2 - 0.02, s0, ALT_DIVISA, x0 + ESP / 2 + 0.02, s1, ALT_DIVISA + 0.04, tampa, "tampa")

divisoria(6, 0, 6, 8, portas=[(2.2, 3.2), (5.6, 6.6)])
divisoria(16, 0, 16, 8, portas=[(2.6, 3.6), (5.8, 6.8)])
divisoria(0, 4, 6, 4, portas=[(4.2, 5.2)])
divisoria(16, 4, 21, 4, portas=[(17.4, 18.4)])
divisoria(0, 8, 21, 8, portas=[(3.0, 4.0), (9.5, 12.5), (17.6, 18.6)])
divisoria(6, 8, 6, 13, portas=[(10.0, 11.0)])
divisoria(16, 8, 16, 13, portas=[(10.0, 11.0)])

SECOES = {}
_atual = [None, set()]
def _secao(nome):
    """Guarda os objetos criados em cada sala (para trocar pelos do Meshy, se houver)."""
    if _atual[0]:
        SECOES[_atual[0]] = [o for o in bpy.data.objects if o not in _atual[1]]
    _atual[0], _atual[1] = nome, set(bpy.data.objects)

_secao("recepcao")
# ---------- Recepção ----------
balcao = mat("balcao", "#ffffff", 0.35)
balcao_frente = mat_madeira("balcao-frente", "#d7b48a", "#c29b6e")
caixa(7.0, 9.0, 0, 10.2, 9.55, 1.05, balcao_frente, "balcao", 0.02)
caixa(9.65, 9.55, 0, 10.2, 10.8, 1.05, balcao_frente, "balcao", 0.02)
caixa(6.95, 8.95, 1.05, 10.25, 9.6, 1.1, balcao, "balcao-tampo")
caixa(9.6, 9.6, 1.05, 10.25, 10.85, 1.1, balcao, "balcao-tampo")
# painel luminoso pequeno com o logo, atrás do balcão (como no local)
caixa(7.75, 8.08, 0, 9.05, 8.2, 1.75, mat("totem", "#6b7a8c", 0.6), "totem", 0.02)
painel_logo("y", 8.4, 8.2, 1.25, r=0.42, forca=3.6 if NOITE else 2.0)
monitor(8.2, 9.15, 1.1)
cadeira(8.2, 8.6, "#2b6fc0")
# catracas (duas) com braço giratório e leitor
for xc in (12.0, 13.4):
    corpo = mat("catraca", "#c8d0da", 0.25, 0.8)
    caixa(xc - 0.18, 9.6, 0, xc + 0.18, 10.4, 1.0, corpo, "catraca", 0.04)
    caixa(xc - 0.16, 9.62, 1.0, xc + 0.16, 10.38, 1.04, mat("catraca-tampo", "#1d232c", 0.3), "catraca-tampo")
    caixa(xc - 0.07, 9.72, 1.045, xc + 0.07, 9.86, 1.06, mat("leitor", "#3ddc84", 0.3, emissao="#3ddc84", forca=2.0), "leitor")
    for k in range(3):
        a = k * 2.094
        cilindro_deitado(xc + 0.18, 10.0, xc + 0.18 + math.cos(a) * 0.5, 10.0 + math.sin(a) * 0.5 * 0.4, 0.85, 0.025, inox, "braco")
caixa(14.6, 9.6, 0, 14.8, 10.4, 1.0, corpo, "guarda")
# sofá de espera e mesa de centro
estofado = mat("estofado", "#2b6fc0", 0.8)
caixa(7.2, 12.2, 0, 10.0, 12.85, 0.42, estofado, "sofa", 0.06)
caixa(7.2, 12.65, 0.42, 10.0, 12.85, 0.85, estofado, "sofa-encosto", 0.06)
caixa(8.0, 11.3, 0, 9.2, 11.9, 0.38, mat_madeira("mesinha", "#d7b48a", "#c29b6e"), "mesinha", 0.03)
planta(15.4, 12.4)
planta(6.6, 12.4, 0.9)
# tapete de entrada
caixa(12.2, 11.6, 0.0, 14.6, 12.9, 0.012, mat("tapete", "#1f4f8a", 0.95), "tapete")

_secao("vestiario")
# ---------- Vestiário ----------
cores_arm = ["#4a8fd0", "#8ccff5", "#4a8fd0", "#8ccff5", "#4a8fd0", "#8ccff5", "#4a8fd0", "#8ccff5"]
for i in range(8):
    x = 16.3 + i * 0.58
    caixa(x, 4.15, 0, x + 0.55, 4.6, 1.9, mat(f"armario{i % 2}", cores_arm[i], 0.45, 0.3), "armario", 0.015)
    caixa(x + 0.42, 4.6, 1.0, x + 0.46, 4.63, 1.2, inox, "puxador")
madeira_banco = mat_madeira("banco-vest", "#c79a6b", "#a97c50")
caixa(17.0, 5.6, 0.38, 20.0, 5.95, 0.45, madeira_banco, "banco", 0.02)
for x in (17.2, 19.8):
    caixa(x - 0.05, 5.65, 0, x + 0.05, 5.9, 0.38, inox, "pe-banco")
# chuveiros na divisa com a recepção
for x in (17.0, 18.5, 20.0):
    cilindro(x, 7.75, 0, 2.0, 0.025, inox, "cano")
    cilindro_deitado(x, 7.75, x, 7.35, 2.0, 0.02, inox, "cano")
    cilindro(x, 7.35, 1.94, 2.0, 0.1, inox, "chuveiro")
caixa(16.2, 6.8, 0, 20.8, 7.9, 0.015, mat("ralo", "#a9d6dc", 0.3), "box")

_secao("almoxarifado")
# ---------- Almoxarifado ----------
aco = mat("estante", "#5b6672", 0.4, 0.6)
for (y0, y1) in ((0.15, 0.6),):
    for x0 in (16.4, 18.7):
        for z in (0.1, 0.7, 1.3, 1.9):
            caixa(x0, y0, z, x0 + 2.0, y1, z + 0.04, aco, "prateleira")
        for xx in (x0, x0 + 1.96):
            for yy in (y0, y1 - 0.04):
                caixa(xx, yy, 0, xx + 0.04, yy + 0.04, 2.0, aco, "coluna")
        for z in (0.14, 0.74, 1.34):
            xx = x0 + 0.1
            while xx < x0 + 1.8:
                w = random.uniform(0.3, 0.55)
                h = random.uniform(0.25, 0.45)
                c = random.choice(["#c9a46b", "#d8b77f", "#b98a5e", "#e6e0d2", "#4a8fd0", "#f2b33d"])
                caixa(xx, y0 + 0.05, z, min(xx + w, x0 + 1.9), y1 - 0.05, z + h, mat(f"caixa-{c}", c, 0.8), "caixa", 0.01)
                xx += w + 0.05
# carrinho com boias e cones
caixa(17.2, 2.2, 0.15, 18.6, 2.9, 0.55, mat("carrinho", "#e08a2e", 0.5), "carrinho", 0.03)
for i in range(4):
    esfera(17.4 + i * 0.32, 2.55, 0.7, 0.16, mat(f"bola{i}", ["#e85d75", "#f2b33d", "#45b36b", "#4a8fd0"][i], 0.5), "bola")
for x in (19.6, 20.2):
    bpy_cone = bmesh.new()
    bmesh.ops.create_cone(bpy_cone, cap_ends=True, segments=16, radius1=0.17, radius2=0.03, depth=0.5)
    bmesh.ops.translate(bpy_cone, verts=bpy_cone.verts, vec=Vector(W(x, 3.2, 0.25)))
    _obj("cone", bpy_cone, mat("cone", "#ef7d2d", 0.6))
caixa(18.9, 1.3, 0, 20.6, 1.9, 0.9, mat("bancada", "#7c8794", 0.5, 0.3), "bancada", 0.02)

_secao("estudio")
# ---------- Estúdio (gravação de conteúdo) ----------
fundo_inf = mat("fundo-infinito", "#d9dff7", 0.9)
caixa(0.4, 0.15, 0, 3.6, 0.3, 2.4, fundo_inf, "fundo-foto")
caixa(0.4, 0.3, 0, 3.6, 1.6, 0.01, fundo_inf, "fundo-chao")
# tripé com câmera
preto = mat("preto", "#1d232c", 0.3)
for a in (0, 2.094, 4.188):
    cilindro_deitado(2.0, 3.0, 2.0 + math.cos(a) * 0.3, 3.0 + math.sin(a) * 0.3, 0.6, 0.02, preto, "tripe")
cilindro(2.0, 3.0, 0, 1.35, 0.02, preto, "tripe")
caixa(1.85, 2.88, 1.35, 2.15, 3.12, 1.55, preto, "camera", 0.02)
cilindro_deitado(2.0, 2.9, 2.0, 2.7, 1.45, 0.07, preto, "lente")
# ring light
anel = mat("anel", "#ffffff", 0.3, emissao="#fff7e6", forca=3.0)
cilindro(3.1, 2.6, 0, 1.5, 0.02, preto, "haste")
for k in range(14):
    a = k * 2 * math.pi / 14
    esfera(3.1 + math.cos(a) * 0.28, 2.6, 1.75 + math.sin(a) * 0.28, 0.05, anel, "anel")
# mesa de edição com dois monitores
mesa(4.2, 1.0, 5.8, 1.8, "#3b3f52")
monitor(4.7, 1.15, 0.74)
monitor(5.35, 1.15, 0.74)
cadeira(5.0, 2.3, "#8a6fd1")
# softbox
caixa(0.5, 2.9, 1.0, 1.0, 3.3, 1.7, mat("softbox", "#ffffff", 0.5, emissao="#ffffff", forca=1.2), "softbox", 0.03)
cilindro(0.75, 3.1, 0, 1.0, 0.02, preto, "haste")

_secao("equipe")
# ---------- Sala da equipe ----------
mesa(1.2, 5.2, 4.4, 6.6, "#f0e6d6")
for i, x in enumerate((1.7, 2.8, 3.9)):
    cadeira(x, 4.8, ["#4a8fd0", "#3ab0c9", "#2f9e7f"][i])
    cadeira(x, 7.0, ["#d1546f", "#e08a2e", "#8a6fd1"][i], 0)
# quadro branco na parede do fundo (x = 0)
caixa(0.0, 4.8, 1.0, 0.04, 7.2, 2.0, mat("quadro", "#ffffff", 0.2), "quadro")
for i in range(6):
    c = ["#f2b33d", "#8ccff5", "#e85d75", "#45b36b", "#f2b33d", "#8ccff5"][i]
    caixa(0.04, 5.0 + i * 0.35, 1.5 + (i % 2) * 0.25, 0.06, 5.25 + i * 0.35, 1.72 + (i % 2) * 0.25, mat(f"postit{i}", c, 0.7), "postit")
planta(5.5, 4.5, 0.9)
# cafeteira num aparador
caixa(5.3, 7.3, 0, 5.9, 7.85, 0.9, mat_madeira("aparador", "#e9e1d3", "#cdbfa8"), "aparador", 0.02)
caixa(5.45, 7.45, 0.9, 5.75, 7.7, 1.2, preto, "cafeteira", 0.02)

_secao("financeiro")
# ---------- Financeiro ----------
mesa(1.0, 9.0, 3.2, 10.0, "#e9e1d3")
monitor(2.1, 9.2, 0.74)
cadeira(2.1, 10.5, "#2f9e7f")
for i in range(3):
    caixa(0.2, 10.8 + i * 0.6, 0, 0.75, 11.35 + i * 0.6, 1.3, mat("arquivo", "#9aa4b1", 0.4, 0.5), "arquivo", 0.015)
caixa(4.0, 11.6, 0, 5.6, 12.6, 0.45, mat("poltrona", "#2f9e7f", 0.8), "poltrona", 0.08)
planta(5.4, 9.0, 0.9)
caixa(3.6, 9.1, 0.74, 3.95, 9.35, 0.75, mat("papel", "#ffffff", 0.8), "papel")

_secao("mural")
# ---------- Mural de missões (jardim interno) ----------
caixa(16.3, 8.15, 0, 20.7, 8.25, 1.9, mat_madeira("painel-mural", "#b98a5e", "#9c7048"), "painel-mural")
cortica = mat("cortica", "#d9b98a", 0.9)
caixa(16.6, 8.25, 0.6, 20.4, 8.29, 1.7, cortica, "cortica")
for i in range(12):
    x = 16.8 + (i % 6) * 0.6
    z = 0.75 + (i // 6) * 0.45
    c = ["#f2b33d", "#8ccff5", "#e85d75", "#45b36b"][i % 4]
    caixa(x, 8.29, z, x + 0.4, 8.31, z + 0.32, mat(f"nota{i % 4}", c, 0.7), "nota")
for (x, y, s) in ((17.0, 11.8, 1.3), (20.2, 12.2, 1.1), (20.3, 9.6, 0.9)):
    cilindro(x, y, 0, 1.1 * s, 0.07, mat("tronco", "#7a5234", 0.8), "tronco")
    esfera(x, y, 1.3 * s, 0.55 * s, mat("copa", "#3f8f4f", 0.7), "copa", 0.9)
    esfera(x + 0.2, y - 0.1, 1.55 * s, 0.38 * s, mat("copa2", "#5fae5a", 0.7), "copa", 0.9)
caixa(18.0, 10.4, 0.0, 19.6, 10.85, 0.45, mat_madeira("banco-jardim", "#c79a6b", "#a97c50"), "banco", 0.03)
for i in range(7):
    x = 17.6 + i * 0.35
    caixa(x, 12.2 - i * 0.05, 0, x + 0.28, 12.5 - i * 0.05, 0.02, mat("pedra", "#d9d2c2", 0.9), "pedra")

_secao(None)

# ---------- Salas do Meshy (o Fabiano gerou no site; CC BY 4.0) ----------
# Cada sala do Meshy é um diorama de 5 x 5 m (a recepção, 6 x 6) com duas paredes ao fundo.
# Aqui entram só os móveis e objetos: piso, paredes, faixas e base ficam os da maquete,
# para o mapa inteiro ter as mesmas paredes baixas e o mesmo piso de pedra.
MESHY = os.environ.get("MESHY_DIR", "C:/CentralArena/meshy/lote-1")
SALAS_MESHY = {
    # sala da maquete: (arquivo, lado do diorama em metros)
    "recepcao": ("arena-reception.glb", 6.2),
    "vestiario": ("arena-locker-room.glb", 5.2),
    "almoxarifado": ("arena-storage-room.glb", 5.2),
    "financeiro": ("arena-office.glb", 5.2),
    "equipe": ("arena-staff-room.glb", 5.2),
    "estudio": ("arena-studio.glb", 5.2),
}
FORA = ("Base_", "Floor_", "Wall", "Walls_", "Accent_", "Arena_Petrovale_original_logo", "Sign_backlight", "Mirror_")

def sala_meshy(sid, arquivo, lado):
    x0, x1, y0, y1 = SALAS[sid]
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MESHY, arquivo))
    novos = [o for o in bpy.data.objects if o not in antes]
    bpy.context.view_layer.update()
    for o in list(novos):
        if o.type != "MESH":
            continue
        pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
        xa, ya, za = (min(p[i] for p in pts) for i in range(3))
        xb = max(p.x for p in pts)
        # o que fica pendurado numa parede que, no mapa, é só uma mureta baixa, sai junto com a parede
        na_mureta = za > 0.8 and ((ya > 2.0 and y0 > 0) or (xb < -2.0 and x0 > 0))
        if o.name.startswith(FORA) or na_mureta:
            novos.remove(o)
            bpy.data.objects.remove(o, do_unlink=True)
    # cabe na sala, encostado no canto do fundo (as paredes do diorama ficam em x e y mínimos depois de girar 90°)
    s = min(x1 - x0, y1 - y0) / (lado - 0.2) * 0.98
    raiz = bpy.data.objects.new(f"meshy-{sid}", None)
    cena.collection.objects.link(raiz)
    m = (lado - 0.2) / 2
    raiz.location = Vector(W(x0, y0, 0)) + Vector((m * s, m * s, 0))
    raiz.rotation_euler = (0, 0, math.radians(90))
    raiz.scale = (s, s, s)
    for o in novos:
        if o.parent is None:
            o.parent = raiz
    print("sala do Meshy:", sid, arquivo, "escala", round(s, 2))

usar_meshy = os.path.isdir(MESHY) and os.environ.get("SEM_MESHY") != "1"
if usar_meshy:
    for sid, (arq, lado) in SALAS_MESHY.items():
        if not os.path.exists(os.path.join(MESHY, arq)):
            continue
        objs = SECOES.get(sid, [])
        if sid == "recepcao":
            # fica o painel do logo, o sofá, as plantas e o tapete; saem balcão, computador e catracas
            fica = ("totem", "painel", "filete", "logo", "sofa", "mesinha", "planta", "vaso", "folha", "tapete")
            objs = [o for o in objs if not o.name.startswith(fica)]
        for o in objs:
            if o.name in bpy.data.objects:
                bpy.data.objects.remove(o, do_unlink=True)
        sala_meshy(sid, arq, lado)

# ---------- Luz ----------
mundo = bpy.data.worlds.new("ceu")
cena.world = mundo
mundo.use_nodes = True
bg = mundo.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = cor("#0e1a33") if NOITE else cor("#dfeefc")
bg.inputs["Strength"].default_value = 0.25 if NOITE else 0.65

sol_d = bpy.data.lights.new("sol", "SUN")
sol_d.energy = 0.6 if NOITE else 4.2
sol_d.color = (0.65, 0.72, 1.0) if NOITE else (1.0, 0.96, 0.9)
sol_d.angle = math.radians(6)
sol = bpy.data.objects.new("sol", sol_d)
sol.rotation_euler = (math.radians(42), math.radians(12), math.radians(200))
COLE.objects.link(sol)

def luz_area(x, y, z, forca, tam=1.6, cor_rgb=(1.0, 0.86, 0.66)):
    d = bpy.data.lights.new("area", "AREA")
    d.energy = forca
    d.size = tam
    d.color = cor_rgb
    o = bpy.data.objects.new("area", d)
    o.location = Vector(W(x, y, z))
    COLE.objects.link(o)

if NOITE:
    for sid, (x0, x1, y0, y1) in SALAS.items():
        luz_area((x0 + x1) / 2, (y0 + y1) / 2, 2.6, 140 if sid != "piscina" else 260, 2.2)
    for i in range(4):  # luz subaquática
        d = bpy.data.lights.new("sub", "POINT")
        d.energy = 60
        d.color = (0.5, 0.9, 1.0)
        o = bpy.data.objects.new("sub", d)
        o.location = Vector(W(PX0 + 1 + i * 1.9, (PY0 + PY1) / 2, -0.7))
        COLE.objects.link(o)
else:
    luz_area(10.5, 6, 5.0, 150, 8.0, (1.0, 1.0, 1.0))

# ---------- Câmera no ângulo do mapa ----------
cam_d = bpy.data.cameras.new("cam")
cam_d.type = "ORTHO"
cam = bpy.data.objects.new("cam", cam_d)
COLE.objects.link(cam)
cena.camera = cam
# olhando de (+,+) do mapa para a origem, 30° acima do horizonte (projeção 2:1)
alvo = Vector(W(0, 0, 0))
dirv = (Vector(W(1, 1, 0)).normalized() * math.cos(math.radians(30)) + Vector((0, 0, math.sin(math.radians(30))))).normalized()
cam.location = alvo + dirv * 60
cam.rotation_euler = (-dirv).to_track_quat("-Z", "Y").to_euler()
cam_d.clip_end = 200
# 300 px de largura de tela = 300/8 * cos 45° unidades
cam_d.ortho_scale = 300 / 8 * math.cos(math.radians(45))
cam_d.shift_x = (150 - 118) / 300
cam_d.shift_y = -(92 - 36) / 300

cena.render.resolution_x = LARG
cena.render.resolution_y = round(LARG * 184 / 300)
cena.render.film_transparent = True
cena.render.engine = "CYCLES"
cena.cycles.samples = AMOSTRAS
cena.cycles.use_denoising = True
cena.cycles.max_bounces = 6
cena.cycles.transmission_bounces = 6
try:
    cena.view_settings.view_transform = "AgX"
    cena.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass
cena.view_settings.exposure = 0.35 if NOITE else 0.0

# conferência: onde caem os cantos do piso (deve bater com iso())
bpy.context.view_layer.update()
from bpy_extras.object_utils import world_to_camera_view
pontos = {}
for nome, (x, y) in {"origem": (0, 0), "x21": (21, 0), "y13": (0, 13), "canto": (21, 13)}.items():
    v = world_to_camera_view(cena, cam, Vector(W(x, y, 0)))
    pontos[nome] = [round(v.x * 300, 2), round((1 - v.y) * 184, 2)]
with open(os.path.join(SAIDA, "conferencia.json"), "w") as f:
    json.dump(pontos, f)

cena.render.image_settings.file_format = "PNG"
cena.render.filepath = os.path.join(SAIDA, f"arena-{PERIODO}.png")
if os.environ.get("SO_CONFERIR") != "1":
    bpy.ops.render.render(write_still=True)
if os.environ.get("SALVAR_BLEND") == "1":
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SAIDA, "arena.blend"))
print("pronto", json.dumps(pontos))
