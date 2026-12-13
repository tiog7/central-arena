import { buildApp } from "./app";
import { prisma } from "@arena/db";
import { iniciarVigiaServicos } from "./vigiaServicos";
import { iniciarAvisosPush } from "./push";

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32) {
  console.error("JWT_SECRET ausente ou curto demais (mínimo 32 caracteres). Veja o .env.example.");
  process.exit(1);
}

const app = await buildApp({ jwtSecret: secret, origemWeb: process.env.ORIGEM_WEB, logger: true });
const port = Number(process.env.PORT ?? 3001);

const pararVigia = iniciarVigiaServicos(app);
const pararPush = iniciarAvisosPush(app);

const desligar = async () => {
  pararVigia();
  pararPush();
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGTERM", desligar);
process.on("SIGINT", desligar);

await app.listen({ port, host: "0.0.0.0" });
