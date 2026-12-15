# Etapa A: inventário e configuração das ferramentas (autoprompt)

**Objetivo:** saber o que cada ferramenta conectada pode fazer pela Arena e ligar à Central só o que ajuda, sem expor dados de alunos.

**Passos:**
1. Conferir o que esta sessão no PC realmente enxerga: conectores, plugins e programas. Escrever `prompts/ferramentas.md`.
2. Slack: canal de aviso na Central, com contagens apenas, ligado e desligado em "Minha conta" e o endereço guardado no `.env`. Mostrar o rascunho da primeira mensagem ao Fabiano antes de enviar.
3. GitHub: workflow de CI (testes, typecheck e build com Postgres de serviço), modelo de PR, checklist de revisão, descrição do PR 1, labels e issues dos pendentes.
4. Legendas: whisper.cpp oficial para Windows mais o modelo `ggml-small`, em `C:\CentralArena\ferramentas\whisper`, ligados por `WHISPER_BIN` e `WHISPER_MODELO`. Testar com um áudio sintético.
5. Gmail: só a explicação de como terminar de conectar.
6. `GUIA.md`: seção "Ferramentas".

**Riscos e cuidados:**
- O Slack é externo: nada de nomes, valores ou telefones. A primeira mensagem só sai com o "sim" do Fabiano.
- No GitHub, sem merge e sem force-push. O CI usa só dados inventados.
- Downloads só de fontes oficiais (GitHub do ggml-org e Hugging Face do ggerganov).

**Como conferir:**
- `pnpm test`, `pnpm typecheck` e o build passam.
- Teste do aviso no Slack com um servidor falso.
- whisper-cli transcreve um áudio de teste.
