import bcrypt from "bcryptjs";
import { AGENTES, LEI_INICIAL } from "@arena/lei";
import { prisma } from "./index";

/**
 * Cria os dois usuários, a Lei v1 e as permissões dos agentes.
 * Idempotente: rodar de novo não duplica nada.
 * Senhas iniciais vêm do .env e devem ser trocadas no primeiro acesso.
 */
async function main() {
  const senhaDono = process.env.SENHA_INICIAL_FABIANO;
  const senhaRecepcao = process.env.SENHA_INICIAL_JAQUELINE;
  if (!senhaDono || !senhaRecepcao) {
    throw new Error("Defina SENHA_INICIAL_FABIANO e SENHA_INICIAL_JAQUELINE no .env antes do seed.");
  }
  const emailDono = process.env.EMAIL_FABIANO ?? "fabiano@arena.local";
  const emailRecepcao = process.env.EMAIL_JAQUELINE ?? "jaqueline@arena.local";

  const fabiano = await prisma.usuario.upsert({
    where: { email: emailDono },
    update: {},
    create: { nome: "Fabiano", email: emailDono, papel: "dono", senhaHash: await bcrypt.hash(senhaDono, 12) },
  });
  await prisma.usuario.upsert({
    where: { email: emailRecepcao },
    update: {},
    create: { nome: "Jaqueline", email: emailRecepcao, papel: "recepcao", senhaHash: await bcrypt.hash(senhaRecepcao, 12) },
  });

  const temLei = await prisma.leiVersao.findFirst();
  if (!temLei) {
    await prisma.leiVersao.create({
      data: { versao: 1, regras: LEI_INICIAL as unknown as object, motivo: "Versão inicial", autorId: fabiano.id },
    });
  }

  for (const a of AGENTES) {
    await prisma.permissaoAgente.upsert({ where: { agenteId: a.id }, update: {}, create: { agenteId: a.id } });
  }
  console.log("Seed concluído.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
