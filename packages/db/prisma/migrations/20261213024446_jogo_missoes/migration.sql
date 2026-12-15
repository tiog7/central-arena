-- CreateTable
CREATE TABLE "PreferenciasUsuario" (
    "usuarioId" TEXT NOT NULL,
    "modoJogo" BOOLEAN NOT NULL DEFAULT true,
    "som" BOOLEAN NOT NULL DEFAULT false,
    "notificacoes" JSONB NOT NULL DEFAULT '{}',
    "tutorialVisto" BOOLEAN NOT NULL DEFAULT false,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PreferenciasUsuario_pkey" PRIMARY KEY ("usuarioId")
);

-- CreateTable
CREATE TABLE "Missao" (
    "id" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "origem" TEXT NOT NULL,
    "referenciaId" TEXT,
    "agenteId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "pontos" INTEGER NOT NULL,
    "para" TEXT NOT NULL,
    "link" TEXT NOT NULL,
    "situacao" TEXT NOT NULL DEFAULT 'aberta',
    "concluidaPor" TEXT,
    "concluidaEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Missao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PontosArena" (
    "id" TEXT NOT NULL,
    "pontos" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    "missaoId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PontosArena_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiaArena" (
    "dia" TEXT NOT NULL,
    "filaZerada" BOOLEAN NOT NULL DEFAULT false,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiaArena_pkey" PRIMARY KEY ("dia")
);

-- CreateIndex
CREATE UNIQUE INDEX "Missao_chave_key" ON "Missao"("chave");

-- CreateIndex
CREATE INDEX "Missao_situacao_para_idx" ON "Missao"("situacao", "para");

-- CreateIndex
CREATE INDEX "PontosArena_criadoEm_idx" ON "PontosArena"("criadoEm");
