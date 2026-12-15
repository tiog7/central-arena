import { buildApp } from "./app";
import { prisma } from "@arena/db";
import { iniciarVigiaServicos } from "./vigiaServicos";
import { iniciarAvisosPush } from "./push";
import { iniciarAvisosSlack } from "./slack";

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32) {
  console.error("JWT_SECRET ausente ou curto demais (mínimo 32 caracteres). Veja o .env.example.");
  process.exit(1);
}

const app = await buildApp({ jwtSecret: secret, origemWeb: process.env.ORIGEM_WEB, logger: true });
const port = Number(process.env.PORT ?? 3001);

const pararVigia = iniciarVigiaServicos(app);
const pararPush = iniciarAvisosPush(app);
const pararSlack = iniciarAvisosSlack(app);

const desligar = async () => {
  pararVigia();
  pararPush(); pararSlack();
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGTERM", desligar);
process.on("SIGINT", desligar);

// No Docker escuta em todas as interfaces da rede interna; no modo PC sem Docker, HOST=127.0.0.1 (só este PC).
await app.listen({ port, host: process.env.HOST ?? "0.0.0.0" });
