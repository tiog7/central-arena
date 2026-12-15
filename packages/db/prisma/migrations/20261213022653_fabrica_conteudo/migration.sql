-- CreateTable
CREATE TABLE "Pauta" (
    "id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "formato" TEXT NOT NULL,
    "assunto" TEXT NOT NULL,
    "ideia" TEXT NOT NULL,
    "porque" TEXT NOT NULL,
    "inspiracoes" JSONB,
    "situacao" TEXT NOT NULL DEFAULT 'sugerida',
    "roteiro" JSONB,
    "motivo" TEXT,
    "semana" TEXT NOT NULL,
    "criadaPor" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pauta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Material" (
    "id" TEXT NOT NULL,
    "pautaId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "original" TEXT NOT NULL,
    "nomeOriginal" TEXT NOT NULL,
    "editado" TEXT,
    "capa" TEXT,
    "legendas" TEXT,
    "duracaoSeg" DOUBLE PRECISION,
    "situacao" TEXT NOT NULL DEFAULT 'enviado',
    "erro" TEXT,
    "observacao" TEXT,
    "enviadoPor" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Material_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Post" (
    "id" TEXT NOT NULL,
    "pautaId" TEXT,
    "materialId" TEXT,
    "formato" TEXT NOT NULL,
    "tema" TEXT NOT NULL,
    "assunto" TEXT NOT NULL,
    "legenda" TEXT NOT NULL,
    "agendadoPara" TIMESTAMP(3) NOT NULL,
    "situacao" TEXT NOT NULL DEFAULT 'agendado',
    "publicadoEm" TIMESTAMP(3),
    "desempenho" JSONB,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Post_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Configuracao" (
    "chave" TEXT NOT NULL,
    "valor" JSONB NOT NULL,
    "atualizadoPor" TEXT,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Configuracao_pkey" PRIMARY KEY ("chave")
);

-- CreateIndex
CREATE INDEX "Pauta_situacao_criadoEm_idx" ON "Pauta"("situacao", "criadoEm");

-- CreateIndex
CREATE INDEX "Material_situacao_criadoEm_idx" ON "Material"("situacao", "criadoEm");

-- CreateIndex
CREATE INDEX "Post_agendadoPara_idx" ON "Post"("agendadoPara");

-- AddForeignKey
ALTER TABLE "Material" ADD CONSTRAINT "Material_pautaId_fkey" FOREIGN KEY ("pautaId") REFERENCES "Pauta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_pautaId_fkey" FOREIGN KEY ("pautaId") REFERENCES "Pauta"("id") ON DELETE SET NULL ON UPDATE CASCADE;
