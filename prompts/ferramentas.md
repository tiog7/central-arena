# Ferramentas: o que está conectado e para que serve na Arena

Conferido em 13/12/2026, nesta sessão do Claude Code no PC da Arena.

| Ferramenta | Situação nesta sessão | Uso proposto na Arena | Dados de alunos? |
| --- | --- | --- | --- |
| **Slack** (com assinatura) | Conectado na conta do Claude, mas o conector **não chega** a esta sessão no PC. A Central fala com o Slack por um webhook próprio. | Canal `#central-arena`, só para o Fabiano e a Jaqueline: resumo das 7h e das 21h, "N itens na fila de aprovação", serviço parado, Next Fit pedindo login, estoque baixo e conquistas da equipe. | Nunca. Só contagens. |
| **GitHub** | O conector também não chega aqui. O `git push` funciona. O programa `gh` não estava instalado (instalado agora; o login é à mão). | CI gratuito em cada push, descrição do PR 1, checklist de revisão, labels e issues dos pendentes. | Nunca. Só código e dados inventados. |
| **Meshy** (plugin) | Disponível como skill (`meshy-3d-agent`). O login é pelo navegador. | Modelos 3D originais (piscina, recepção, catraca, agentes) renderizados em sprites leves para o mapa e as páginas. | Nunca. Só arte. |
| **WhisperAI** | Conectado. | Reserva para legendas, se o whisper.cpp local falhar, e só com aprovação, porque o áudio sairia do PC e gasta minutos do plano. | Áudio de vídeos da Arena: só com o "sim" do Fabiano. |
| **Whisperr** | Conectado. | Transcrever reuniões da equipe (Zoom, Meet ou Teams), se o Fabiano quiser. Não entra na Central agora. | Não se aplica. |
| **Gmail** | Conexão incompleta. | Nenhum uso automático. A Central não lê nem envia e-mails. | Não se aplica. |
| **whisper.cpp** (gratuito, local) | Instalado em `C:\CentralArena\ferramentas\whisper` (veja `instalados.md`). | Legendas faladas dos vídeos, sem o áudio sair da Arena. | Fica no PC. |

## Gmail: como terminar de conectar (o Fabiano faz)
1. No claude.ai, abra **Configurações > Conectores** e clique em **Gmail**.
2. Clique em **Conectar** e entre com a conta Google da Arena.
3. Na tela do Google, confira as permissões pedidas e aceite.
4. Volte e confira se o Gmail aparece como "Conectado".

A Central não usa o Gmail para nada automático. Ele serve só para você pedir ajuda ao Claude com e-mails, quando quiser.
