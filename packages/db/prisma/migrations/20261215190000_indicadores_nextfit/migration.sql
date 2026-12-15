-- Indicadores prontos do painel gerencial do Next Fit, por mês (só números da academia, sem dados de alunos).
CREATE TABLE "IndicadorNextFit" (
    "chave" TEXT NOT NULL,
    "competencia" TEXT NOT NULL,
    "valor" DOUBLE PRECISION NOT NULL,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IndicadorNextFit_pkey" PRIMARY KEY ("chave","competencia")
);
