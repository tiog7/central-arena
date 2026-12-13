-- CreateTable
CREATE TABLE "Aprovacao" (
    "id" TEXT NOT NULL,
    "agenteId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "para" TEXT,
    "telefone" TEXT,
    "referencia" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "dados" JSONB,
    "situacao" TEXT NOT NULL DEFAULT 'pendente',
    "decididoPor" TEXT,
    "decididoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Aprovacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Aviso" (
    "id" TEXT NOT NULL,
    "agenteId" TEXT NOT NULL,
    "nivel" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "referencia" TEXT NOT NULL,
    "resolvido" BOOLEAN NOT NULL DEFAULT false,
    "resolvidoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Aviso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Recado" (
    "id" TEXT NOT NULL,
    "autor" TEXT NOT NULL,
    "autorNome" TEXT NOT NULL,
    "para" TEXT NOT NULL DEFAULT 'todos',
    "texto" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Recado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tarefa" (
    "id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "responsavel" TEXT NOT NULL,
    "prazo" TIMESTAMP(3),
    "feita" BOOLEAN NOT NULL DEFAULT false,
    "feitaEm" TIMESTAMP(3),
    "criadaPor" TEXT NOT NULL,
    "recadoId" TEXT,
    "lembradaEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tarefa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Execucao" (
    "chave" TEXT NOT NULL,
    "ultimaEm" TIMESTAMP(3) NOT NULL,
    "ok" BOOLEAN NOT NULL DEFAULT true,
    "erro" TEXT,

    CONSTRAINT "Execucao_pkey" PRIMARY KEY ("chave")
);

-- CreateIndex
CREATE INDEX "Aprovacao_situacao_criadoEm_idx" ON "Aprovacao"("situacao", "criadoEm");

-- CreateIndex
CREATE UNIQUE INDEX "Aprovacao_agenteId_referencia_key" ON "Aprovacao"("agenteId", "referencia");

-- CreateIndex
CREATE INDEX "Aviso_resolvido_criadoEm_idx" ON "Aviso"("resolvido", "criadoEm");

-- CreateIndex
CREATE UNIQUE INDEX "Aviso_agenteId_referencia_key" ON "Aviso"("agenteId", "referencia");

-- CreateIndex
CREATE INDEX "Recado_criadoEm_idx" ON "Recado"("criadoEm");

-- CreateIndex
CREATE INDEX "Tarefa_feita_prazo_idx" ON "Tarefa"("feita", "prazo");
