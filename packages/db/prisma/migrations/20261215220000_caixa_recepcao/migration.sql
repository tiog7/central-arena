-- Caixa da recepção lido do Next Fit (só leitura) e fechamento conferido na Central.
CREATE TABLE "CaixaSessao" (
    "id" TEXT NOT NULL,
    "nextfitId" TEXT NOT NULL,
    "abertura" TIMESTAMP(3) NOT NULL,
    "fechamento" TIMESTAMP(3),
    "aberto" BOOLEAN NOT NULL,
    "abertoPor" TEXT,
    "fechadoPor" TEXT,
    "saldoInicialDinheiro" INTEGER,
    "entradasCentavos" INTEGER NOT NULL,
    "saidasCentavos" INTEGER NOT NULL,
    "trocoCentavos" INTEGER,
    "saldoDinheiroCentavos" INTEGER,
    "porForma" JSONB,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CaixaSessao_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CaixaSessao_nextfitId_key" ON "CaixaSessao"("nextfitId");
CREATE INDEX "CaixaSessao_abertura_idx" ON "CaixaSessao"("abertura");

CREATE TABLE "CaixaMovimento" (
    "id" TEXT NOT NULL,
    "nextfitId" TEXT NOT NULL,
    "caixaNextfitId" TEXT NOT NULL,
    "dataHora" TIMESTAMP(3) NOT NULL,
    "tipo" TEXT NOT NULL,
    "forma" TEXT NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "origem" INTEGER NOT NULL,
    "codigoOrigem" TEXT,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CaixaMovimento_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CaixaMovimento_nextfitId_key" ON "CaixaMovimento"("nextfitId");
CREATE INDEX "CaixaMovimento_caixaNextfitId_idx" ON "CaixaMovimento"("caixaNextfitId");
CREATE INDEX "CaixaMovimento_dataHora_idx" ON "CaixaMovimento"("dataHora");

CREATE TABLE "ConferenciaCaixa" (
    "id" TEXT NOT NULL,
    "caixaNextfitId" TEXT,
    "contadoPorId" TEXT NOT NULL,
    "contadoPorNome" TEXT NOT NULL,
    "contadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cedulas" JSONB NOT NULL,
    "contadoCentavos" INTEGER NOT NULL,
    "esperadoCentavos" INTEGER,
    "diferencaCentavos" INTEGER,
    "situacao" TEXT NOT NULL DEFAULT 'pendente',
    "comentario" TEXT,
    "revisadoEm" TIMESTAMP(3),
    CONSTRAINT "ConferenciaCaixa_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ConferenciaCaixa_contadoEm_idx" ON "ConferenciaCaixa"("contadoEm");
