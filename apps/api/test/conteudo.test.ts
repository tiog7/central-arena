import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { prisma } from "@arena/db";
import { buildApp } from "../src/app";

let app: Awaited<ReturnType<typeof buildApp>>;
const pasta = mkdtempSync(path.join(tmpdir(), "arena-api-videos-"));
const AGORA = new Date("2026-12-14T12:00:00Z"); // segunda, 9h em São Paulo
const ck: Record<string, string> = {};

beforeAll(async () => {
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Use um banco de testes.");
  app = await buildApp({ jwtSecret: "x".repeat(40), loginsPorMinuto: 1000, pastaVideos: pasta, agora: () => AGORA });
});

beforeEach(async () => {
  await prisma.post.deleteMany(); await prisma.material.deleteMany(); await prisma.pauta.deleteMany(); await prisma.configuracao.deleteMany();
  await prisma.diario.deleteMany(); await prisma.leiVersao.deleteMany(); await prisma.usuario.deleteMany();
  for (const [nome, papel] of [["Fabiano", "dono"], ["Jaqueline", "recepcao"]] as const) {
    const email = `${papel}@teste.com`;
    await prisma.usuario.create({ data: { nome, email, papel, senhaHash: await bcrypt.hash("senha-teste", 4) } });
    const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, senha: "senha-teste" } });
    ck[papel] = `arena_sessao=${r.cookies.find((c) => c.name === "arena_sessao")!.value}`;
  }
});

afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const pedir = (quem: "dono" | "recepcao", method: "GET" | "POST" | "PATCH" | "PUT", url: string, payload?: object) =>
  app.inject({ method, url, headers: { cookie: ck[quem] }, payload });

function multipart(nome: string, tipo: string, conteudo: Buffer) {
  const limite = "----arena" + Math.random().toString(16).slice(2);
  const corpo = Buffer.concat([
    Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="arquivo"; filename="${nome}"\r\nContent-Type: ${tipo}\r\n\r\n`),
    conteudo, Buffer.from(`\r\n--${limite}--\r\n`),
  ]);
  return { payload: corpo, headers: { "content-type": `multipart/form-data; boundary=${limite}` } };
}

describe("pautas e vídeos", () => {
  it("aprova pauta, recebe o vídeo, aprova a edição e marca publicado", async () => {
    const pauta = await prisma.pauta.create({ data: { titulo: "Um minuto da hidro", formato: "reel", assunto: "Hidro", ideia: "i", porque: "p", semana: "2026-W51", criadaPor: "pesquisa" } });
    expect((await pedir("dono", "GET", "/conteudo/pautas")).json()).toHaveLength(1);

    // vídeo antes da aprovação: não
    let up = multipart("IMG_1.MOV", "video/quicktime", Buffer.from("video"));
    expect((await app.inject({ method: "POST", url: `/conteudo/pautas/${pauta.id}/material`, headers: { cookie: ck.dono, ...up.headers }, payload: up.payload })).statusCode).toBe(409);

    expect((await pedir("dono", "PATCH", `/conteudo/pautas/${pauta.id}`, { acao: "aprovar" })).json().situacao).toBe("aprovada");
    expect((await pedir("dono", "PATCH", `/conteudo/pautas/${pauta.id}`, { acao: "aprovar" })).statusCode).toBe(409);

    // formato estranho é recusado
    up = multipart("planilha.xlsx", "application/vnd.ms-excel", Buffer.from("x"));
    expect((await app.inject({ method: "POST", url: `/conteudo/pautas/${pauta.id}/material`, headers: { cookie: ck.dono, ...up.headers }, payload: up.payload })).statusCode).toBe(400);

    up = multipart("IMG_1.MOV", "video/quicktime", Buffer.from("conteudo-do-video"));
    const r = await app.inject({ method: "POST", url: `/conteudo/pautas/${pauta.id}/material`, headers: { cookie: ck.dono, ...up.headers }, payload: up.payload });
    expect(r.statusCode).toBe(201);
    const m = r.json();
    expect(m).toMatchObject({ tipo: "video", nomeOriginal: "IMG_1.MOV", situacao: "enviado", enviadoPor: "Fabiano" });
    expect(readdirSync(pasta)).toContain(m.original);
    expect((await prisma.pauta.findUniqueOrThrow({ where: { id: pauta.id } })).situacao).toBe("editando");

    // o agente edita (simulado) e a equipe vê o arquivo, inclusive por partes
    writeFileSync(path.join(pasta, `${m.id}-editado.mp4`), "0123456789");
    await prisma.material.update({ where: { id: m.id }, data: { situacao: "pronto", editado: `${m.id}-editado.mp4` } });
    const parte = await app.inject({ url: `/conteudo/arquivos/${m.id}-editado.mp4`, headers: { cookie: ck.recepcao, range: "bytes=2-5" } });
    expect(parte.statusCode).toBe(206);
    expect(parte.body).toBe("2345");
    expect(parte.headers["content-range"]).toBe("bytes 2-5/10");
    expect((await app.inject({ url: `/conteudo/arquivos/${m.id}-editado.mp4` })).statusCode).toBe(401);
    expect((await pedir("dono", "GET", "/conteudo/arquivos/..%2F..%2Fetc%2Fpasswd")).statusCode).toBe(400);

    // legenda editada inválida é recusada; válida volta para a fila de edição
    expect((await pedir("dono", "PATCH", `/conteudo/materiais/${m.id}`, { acao: "refazer", legendas: "sem tempo" })).statusCode).toBe(400);
    const srt = "1\n00:00:00,000 --> 00:00:02,000\nOlha só que simples\n";
    expect((await pedir("dono", "PATCH", `/conteudo/materiais/${m.id}`, { acao: "refazer", legendas: srt })).json()).toMatchObject({ situacao: "enviado", legendas: srt });
    await prisma.material.update({ where: { id: m.id }, data: { situacao: "pronto" } });

    expect((await pedir("dono", "PATCH", `/conteudo/materiais/${m.id}`, { acao: "aprovar" })).json().situacao).toBe("aprovado");
    expect((await prisma.pauta.findUniqueOrThrow({ where: { id: pauta.id } })).situacao).toBe("pronta");

    // publicação agendada (pelo agente) e marcada à mão
    const post = await prisma.post.create({ data: { pautaId: pauta.id, materialId: m.id, formato: "reel", tema: "Um minuto da hidro", assunto: "Hidro", legenda: "L", agendadoPara: new Date("2026-12-15T21:30:00Z") } });
    expect((await pedir("recepcao", "PATCH", `/conteudo/posts/${post.id}`, { acao: "desempenho", desempenho: { curtidas: 3 } })).statusCode).toBe(409);
    expect((await pedir("recepcao", "PATCH", `/conteudo/posts/${post.id}`, { acao: "publicado" })).json().situacao).toBe("publicado");
    expect((await prisma.pauta.findUniqueOrThrow({ where: { id: pauta.id } })).situacao).toBe("publicada");
    await pedir("recepcao", "PATCH", `/conteudo/posts/${post.id}`, { acao: "desempenho", desempenho: { visualizacoes: 1200, curtidas: 85 } });
    expect((await pedir("dono", "GET", "/conteudo/memoria")).json()[0].desempenho).toEqual({ visualizacoes: 1200, curtidas: 85 });

    const acoes = (await prisma.diario.findMany({ orderBy: { criadoEm: "asc" } })).map((d) => d.acao);
    expect(acoes).toContain("aprovou a pauta: Um minuto da hidro");
    expect(acoes).toContain('enviou o vídeo de "Um minuto da hidro"');
  });

  it("pauta criada pela recepção espera o Fabiano; criada por ele já vai para a Produção", async () => {
    const a = (await pedir("recepcao", "POST", "/conteudo/pautas", { titulo: "Bastidor da limpeza", formato: "reel", assunto: "Bastidores", ideia: "Mostrar a limpeza." })).json();
    const b = (await pedir("dono", "POST", "/conteudo/pautas", { titulo: "Dica de pernada", formato: "reel", assunto: "Técnica", ideia: "Pernada." })).json();
    expect([a.situacao, b.situacao]).toEqual(["sugerida", "aprovada"]);
    expect(a.semana).toBe("2026-W51");
  });
});

describe("calendário", () => {
  it("só o Fabiano muda a frequência; mudar refaz o que estava agendado", async () => {
    const cfg = (await pedir("recepcao", "GET", "/conteudo/config")).json();
    expect(cfg.porSemana).toEqual({ reel: 3, post: 1, story: 4 });
    expect((await pedir("recepcao", "PUT", "/conteudo/config", { ...cfg, horario: "19:00" })).statusCode).toBe(403);
    expect((await pedir("dono", "PUT", "/conteudo/config", { ...cfg, dias: [] })).statusCode).toBe(400);

    const pauta = await prisma.pauta.create({ data: { titulo: "T", formato: "reel", assunto: "A", ideia: "i", porque: "p", semana: "2026-W51", criadaPor: "u", situacao: "agendada" } });
    await prisma.post.create({ data: { pautaId: pauta.id, formato: "reel", tema: "T", assunto: "A", legenda: "", agendadoPara: new Date("2026-12-16T21:30:00Z") } });
    const r = await pedir("dono", "PUT", "/conteudo/config", { ...cfg, porSemana: { reel: 2, post: 0, story: 0 }, horario: "19:00" });
    expect(r.statusCode).toBe(200);
    expect(await prisma.post.count()).toBe(0);
    expect((await prisma.pauta.findUniqueOrThrow({ where: { id: pauta.id } })).situacao).toBe("pronta");

    const cal = (await pedir("dono", "GET", "/conteudo/calendario?dias=7")).json();
    expect(cal.posts).toHaveLength(0);
    expect(cal.vagas.map((v: { formato: string }) => v.formato)).toEqual(["reel", "reel"]);
    expect(cal.vagas[0].quando).toMatch(/T22:00:00/); // 19:00 em São Paulo
  });
});
