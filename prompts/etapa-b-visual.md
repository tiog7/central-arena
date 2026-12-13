# Etapa B: visual com extrema qualidade (autoprompt)

**Objetivo:** o Fabiano e a Jaqueline abrem a Central e entendem a Arena em 10 segundos. Bonita onde a beleza ajuda a entender, sem nenhum erro de tela, contraste ou console.

**Passos:**
1. **Vitrine** (`deploy/pc/vitrine.ps1`): cópia da Central em `localhost:8090`, só com dados inventados (banco de teste). Assim a auditoria e os prints nunca mostram aluno real.
2. **Auditoria automática** (Playwright e axe-core): as 14 telas × PC (1366×800) e celular (390×844) × claro e escuro. Registrar erros de console, falhas de rede, violações de acessibilidade (axe, WCAG AA), rolagem horizontal e textos cortados. Resultado em `C:\CentralArena\prints\visual\auditoria.json` mais os prints "antes".
3. **Olhar humano:** ver os prints e anotar o que está feio ou confuso.
4. **Corrigir tudo,** do mais grave ao menos grave. Rodar a auditoria de novo até zerar.
5. **Direção de arte** em `prompts/direcao-de-arte.md`. Depois o Meshy (créditos só da assinatura), com sprites leves e carregados sob demanda.
6. **Painel "Como a Arena está"** na tela inicial, com gráficos honestos, uma frase em cada um e a versão em tabela.
7. **Lighthouse no celular:** desempenho ≥ 90 e acessibilidade 100.

**Riscos:**
- Mexer no visual quebra testes de tela. Rodar `pnpm test` a cada passo.
- JS da tela inicial: no máximo +60 KB gzip. Medir no build.
- Movimento: respeitar "reduzir movimento".

**Como conferir:** a auditoria zerada, o Lighthouse, os testes, o typecheck, o build e os prints de antes e depois.
