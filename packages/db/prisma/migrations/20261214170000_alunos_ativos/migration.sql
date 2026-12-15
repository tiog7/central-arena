-- Só alunos ativos (pedido do Fabiano, 14/12/2026): situação do cliente e vínculo da mensalidade com o cliente.
ALTER TABLE "Cliente" ADD COLUMN "situacao" TEXT;
ALTER TABLE "Cliente" ADD COLUMN "situacaoEm" TIMESTAMP(3);
ALTER TABLE "Mensalidade" ADD COLUMN "clienteNextfitId" TEXT;
ALTER TABLE "Mensalidade" ADD COLUMN "clienteInativo" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "Mensalidade_clienteNextfitId_idx" ON "Mensalidade"("clienteNextfitId");
