-- CreateTable
CREATE TABLE "Acesso" (
    "id" TEXT NOT NULL,
    "nextfitId" TEXT NOT NULL,
    "clienteNome" TEXT NOT NULL,
    "dataHora" TIMESTAMP(3) NOT NULL,
    "liberado" BOOLEAN NOT NULL,
    "contrato" TEXT,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Acesso_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Acesso_nextfitId_key" ON "Acesso"("nextfitId");

-- CreateIndex
CREATE INDEX "Acesso_dataHora_idx" ON "Acesso"("dataHora");
