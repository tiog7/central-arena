import { describe, expect, it } from "vitest";
import { corteEmAberto, mensalidadeConta } from "@arena/db";

// Regra do Fabiano (14/12/2026): só contam alunos ativos.
describe("só alunos ativos", () => {
  const agora = new Date("2026-12-14T15:00:00Z");
  const dias = (n: number) => new Date(agora.getTime() - n * 86_400_000);
  it("mensalidade em aberto vencida há até 30 dias conta", () => {
    expect(mensalidadeConta({ situacao: "atrasado", vencimento: dias(30) }, agora)).toBe(true);
    expect(mensalidadeConta({ situacao: "em_aberto", vencimento: dias(-5) }, agora)).toBe(true);
  });
  it("vencida há mais de 30 dias fica fora", () => {
    expect(mensalidadeConta({ situacao: "atrasado", vencimento: dias(31) }, agora)).toBe(false);
  });
  it("aluno inativo fica fora, mesmo com vencimento recente", () => {
    expect(mensalidadeConta({ situacao: "atrasado", vencimento: dias(3), clienteInativo: true }, agora)).toBe(false);
  });
  it("o que já foi recebido continua contando (é dinheiro que entrou)", () => {
    expect(mensalidadeConta({ situacao: "recebido", vencimento: dias(90), clienteInativo: true }, agora)).toBe(true);
  });
  it("corte em 30 dias", () => {
    expect(corteEmAberto(agora).toISOString()).toBe("2026-11-14T15:00:00.000Z");
  });
});
