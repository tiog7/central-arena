-- CreateTable
CREATE TABLE "Conquista" (
    "id" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "como" TEXT NOT NULL,
    "icone" TEXT NOT NULL,
    "conquistadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Conquista_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Temporada" (
    "mes" TEXT NOT NULL,
    "cartas" JSONB NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Temporada_pkey" PRIMARY KEY ("mes")
);

-- CreateIndex
CREATE UNIQUE INDEX "Conquista_chave_key" ON "Conquista"("chave");
