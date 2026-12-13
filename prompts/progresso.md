# Progresso (ler primeiro ao voltar)

## Etapa D: Arena realista e hub atual (13/12/2026, desde 19h06)
Prompt: `prompts/arena-realista.md` e `prompts/etapa-d-arena-realista.md`.

### Feito
- Blender 5.3 instalado. Maquete 3D da Arena por script (`arte/maquete.py`), mesma projeção do mapa; dia e noite em WebP.
- Agentes em 3D (3 poses) e retratos 3D (acordado/descansando) — `arte/agentes.py`. Objetos das telas vazias — `arte/objetos.py`. Tudo gerado por `node arte/gerar.mjs`.
- Mapa: maquete de fundo, agentes e marcas de estado por cima, brilho da água; pixel art como opção em Minha conta.
- Tela de entrar com a maquete (pacote principal 94 → 76 KB gzip).
- Piscina ao vivo: cenário em fatias e telas auxiliares na memória comum (Lighthouse 82 → 93).
- Barra de comando Ctrl+K. React 19.3, Fastify 5.12, tsx atualizados.
- Auditoria AA: 0 problemas em 57 combinações.

### Meshy
- API: plano Free bloqueado. Site: logado; o Agente do Meshy cobra 39 créditos por peça (9 imagem + 30 modelo). Aprovei a imagem-conceito de uma catraca (9). O Fabiano estava usando o navegador; parei e perguntei se posso seguir.

### Próximo passo exato
1. Se o Fabiano liberar o Meshy: terminar a catraca (30) e a cadeira do salva-vidas (39), baixar GLB para `C:\CentralArena\meshy\`, importar em `arte/maquete.py` e gerar de novo.
2. Piscina ao vivo em 3D: renderizar no Blender as camadas da cena da piscina (fundo, água, frente) na projeção de `piscina/geo.ts` e trocar a pixel art mantendo os nadadores.
3. Dependências de versão principal (Prisma 7, Vite 8, TS 7, Vitest 5): uma por vez, em branch separada.
