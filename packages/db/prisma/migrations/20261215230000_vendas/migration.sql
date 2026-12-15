-- Vendas do Next Fit (só leitura): planos e produtos vendidos, com desconto.
CREATE TABLE "Venda" (
    "id" TEXT NOT NULL,
    "nextfitId" TEXT NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "descricao" TEXT NOT NULL,
    "clienteNome" TEXT,
    "consultor" TEXT,
    "descontoCentavos" INTEGER NOT NULL,
    "totalCentavos" INTEGER NOT NULL,
    "status" INTEGER NOT NULL,
    "recorrente" BOOLEAN NOT NULL DEFAULT false,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Venda_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Venda_nextfitId_key" ON "Venda"("nextfitId");
CREATE INDEX "Venda_data_idx" ON "Venda"("data");
