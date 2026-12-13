-- CreateEnum
CREATE TYPE "Papel" AS ENUM ('dono', 'recepcao');

-- CreateEnum
CREATE TYPE "CategoriaBase" AS ENUM ('regra_piscina', 'faq', 'tom_de_voz', 'outro');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "senhaHash" TEXT NOT NULL,
    "papel" "Papel" NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeiVersao" (
    "id" TEXT NOT NULL,
    "versao" INTEGER NOT NULL,
    "regras" JSONB NOT NULL,
    "motivo" TEXT NOT NULL,
    "autorId" TEXT NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeiVersao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Turma" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "modalidade" TEXT NOT NULL,
    "diasSemana" TEXT NOT NULL,
    "horario" TEXT NOT NULL,
    "duracaoMin" INTEGER NOT NULL DEFAULT 45,
    "professor" TEXT,
    "vagas" INTEGER,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Turma_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Preco" (
    "id" TEXT NOT NULL,
    "plano" TEXT NOT NULL,
    "modalidade" TEXT NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "periodicidade" TEXT NOT NULL,
    "observacao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Preco_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemBase" (
    "id" TEXT NOT NULL,
    "categoria" "CategoriaBase" NOT NULL,
    "titulo" TEXT NOT NULL,
    "conteudo" TEXT NOT NULL,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItemBase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cliente" (
    "id" TEXT NOT NULL,
    "nextfitId" TEXT,
    "nome" TEXT NOT NULL,
    "telefone" TEXT,
    "instagram" TEXT,
    "objetivo" TEXT,
    "preferencias" TEXT,
    "observacoes" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Diario" (
    "id" TEXT NOT NULL,
    "ator" TEXT NOT NULL,
    "usuarioId" TEXT,
    "acao" TEXT NOT NULL,
    "motivo" TEXT,
    "dados" JSONB,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Diario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PermissaoAgente" (
    "agenteId" TEXT NOT NULL,
    "exigeAprovacao" BOOLEAN NOT NULL DEFAULT true,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PermissaoAgente_pkey" PRIMARY KEY ("agenteId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "LeiVersao_versao_key" ON "LeiVersao"("versao");

-- CreateIndex
CREATE UNIQUE INDEX "Cliente_nextfitId_key" ON "Cliente"("nextfitId");

-- CreateIndex
CREATE INDEX "Diario_criadoEm_idx" ON "Diario"("criadoEm");

-- AddForeignKey
ALTER TABLE "LeiVersao" ADD CONSTRAINT "LeiVersao_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Diario" ADD CONSTRAINT "Diario_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
