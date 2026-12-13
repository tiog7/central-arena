-- CreateTable
CREATE TABLE "Aula" (
    "id" TEXT NOT NULL,
    "nextfitId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "fim" TIMESTAMP(3) NOT NULL,
    "ocupadas" INTEGER NOT NULL,
    "vagas" INTEGER NOT NULL,
    "professor" TEXT,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Aula_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mensalidade" (
    "id" TEXT NOT NULL,
    "nextfitId" TEXT NOT NULL,
    "clienteNome" TEXT NOT NULL,
    "descricao" TEXT,
    "vencimento" TIMESTAMP(3) NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "recebidoCentavos" INTEGER NOT NULL DEFAULT 0,
    "recebidoEm" TIMESTAMP(3),
    "situacao" TEXT NOT NULL,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mensalidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Produto" (
    "id" TEXT NOT NULL,
    "nextfitId" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "quantidade" INTEGER NOT NULL,
    "precoCentavos" INTEGER,
    "minimo" INTEGER NOT NULL DEFAULT 3,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Produto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Leitura" (
    "id" TEXT NOT NULL,
    "fonte" TEXT NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fim" TIMESTAMP(3),
    "ok" BOOLEAN NOT NULL DEFAULT false,
    "itens" INTEGER NOT NULL DEFAULT 0,
    "erro" TEXT,

    CONSTRAINT "Leitura_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Aula_nextfitId_key" ON "Aula"("nextfitId");

-- CreateIndex
CREATE INDEX "Aula_inicio_idx" ON "Aula"("inicio");

-- CreateIndex
CREATE UNIQUE INDEX "Mensalidade_nextfitId_key" ON "Mensalidade"("nextfitId");

-- CreateIndex
CREATE INDEX "Mensalidade_vencimento_idx" ON "Mensalidade"("vencimento");

-- CreateIndex
CREATE INDEX "Mensalidade_situacao_idx" ON "Mensalidade"("situacao");

-- CreateIndex
CREATE UNIQUE INDEX "Produto_nextfitId_key" ON "Produto"("nextfitId");

-- CreateIndex
CREATE INDEX "Leitura_fonte_inicio_idx" ON "Leitura"("fonte", "inicio");
