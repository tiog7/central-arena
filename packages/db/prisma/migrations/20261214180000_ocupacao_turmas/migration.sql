-- Lotação das turmas da semana, lida da grade de horários do Next Fit (só leitura).
CREATE TABLE "OcupacaoTurma" (
    "id" TEXT NOT NULL,
    "nextfitId" TEXT NOT NULL,
    "turma" TEXT NOT NULL,
    "diaSemana" INTEGER NOT NULL,
    "inicio" TEXT NOT NULL,
    "fim" TEXT NOT NULL,
    "limite" INTEGER,
    "matriculados" INTEGER NOT NULL,
    "professor" TEXT,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OcupacaoTurma_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OcupacaoTurma_nextfitId_key" ON "OcupacaoTurma"("nextfitId");
CREATE INDEX "OcupacaoTurma_diaSemana_inicio_idx" ON "OcupacaoTurma"("diaSemana", "inicio");
