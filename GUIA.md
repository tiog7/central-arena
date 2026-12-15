# Guia da Central Arena

Guia simples para colocar a Central Arena no ar, usar no dia a dia e resolver quando algo parar.

## Rodar só neste PC (o jeito da Arena)

A Central roda no PC da Arena, que fica sempre ligado. Não precisa de servidor na nuvem, de domínio nem de nada pago. O robô do Next Fit roda direto no PC, com o Google Chrome instalado e a internet da Arena, numa aba sem janela, e só lê. As seções 1, 3, 4 e 5 mais abaixo são para quem um dia quiser usar um servidor na nuvem.

Os scripts ficam em `deploy\pc`. No Windows, dê dois cliques no arquivo `.cmd`.

**Instalar (uma vez só):**
1. Baixe o repositório no PC (por exemplo em `C:\central-arena`).
2. Clique com o botão direito em `deploy\pc\instalar.cmd` e escolha **Executar como administrador**.
3. O instalador instala o que faltar, todos gratuitos: Google Chrome, Git, Node.js 22 e Docker Desktop. Se o Docker Desktop for instalado agora, reinicie o PC, abra o Docker Desktop uma vez, aceite os termos e rode o `instalar.cmd` de novo.
4. O instalador cria o `.env` com senhas fortes e abre o arquivo no Bloco de Notas. Preencha:
   - os e-mails e as senhas iniciais do Fabiano e da Jaqueline;
   - `NEXTFIT_USUARIO` e `NEXTFIT_SENHA`;
   - se tiver, a `ANTHROPIC_API_KEY`.

   Salve e aperte Enter na janela do instalador.
5. Na primeira vez, a montagem demora de 10 a 20 minutos. No fim, aparece o atalho **Central Arena** na área de trabalho.

**Sem Docker (modo nativo, o deste PC):**
O Docker Desktop só funciona com a virtualização ligada na BIOS. Neste PC ela vem desligada, então a Central roda direto no Windows, sem Docker, e gasta menos memória. O `.env` fica com `MODO_PC=nativo`, e os mesmos `.cmd` (iniciar, parar, status, atualizar, restaurar) funcionam igual.
- O banco é o **PostgreSQL 16**, instalado como serviço do Windows (`postgresql-arena`), na porta 5433, aceitando só conexões deste PC. Ele liga sozinho com o Windows, mesmo antes de alguém entrar.
- A API, os agentes, o site (`http://localhost:8080`) e o vigia rodam com o Node.js, em segundo plano, sem janela. Se um cair, volta sozinho em 15 segundos. Os logs ficam em `C:\CentralArena\logs` (14 dias).
- O **FFmpeg** (gratuito) edita os vídeos da fábrica de conteúdo. As legendas faladas usam o roteiro (o whisper.cpp só vem no modo Docker).
- O vigia faz o backup do banco às 3h (ou na primeira vez que o PC estiver ligado depois das 3h) e avisa no ntfy se o app parar.
- Os serviços com Node ligam quando o Windows **entra** no usuário. Se o PC reiniciar sozinho (falta de luz, atualização), entre no Windows para tudo voltar. Para entrar sozinho, use o login automático do Windows (Win+R, `netplwiz`), sabendo que qualquer pessoa no PC entra direto.
- Para deixar desligado de propósito: `parar.cmd -Pausar`. Para voltar: `iniciar.cmd -Retomar`. Sem o `-Pausar`, a tarefa religa tudo em até 15 minutos.
- Quem ligar a virtualização na BIOS e quiser o Docker: instale o Docker Desktop, troque para `MODO_PC=docker` no `.env` e rode o `instalar.cmd` de novo.
- O acesso pelo celular (abaixo) por enquanto só funciona no modo Docker.

O instalador também deixa tudo pronto para o dia a dia:
- O app abre em `http://localhost:8080`, só neste PC. Nenhuma porta fica aberta para a internet.
- O Docker Desktop abre junto com o Windows. A tarefa "Central Arena", no Agendador de Tarefas, liga tudo quando você entra no Windows e confere a cada 15 minutos: se algo caiu, liga de novo.
- O PC não dorme nem hiberna enquanto estiver na tomada.
- O Windows Update fica com o horário ativo das 6h às 23h, para não reiniciar no meio do expediente. Para conferir ou mudar: Configurações > Windows Update > Opções avançadas > Horário ativo (ajuste manual, 6h às 23h).
- O robô guarda a sessão do Next Fit em `C:\CentralArena\sessao-nextfit` e o log em `C:\CentralArena\logs`.

**Dia a dia:**

| Quero | Faço |
| --- | --- |
| Abrir o app | Atalho "Central Arena" na área de trabalho |
| Ver a Arena num olhar | Menu **Como a Arena está** (aulas, entradas, mensalidades, estoque, tarefas e agentes) |
| Ir rápido para qualquer tela | **Ctrl+K** (ou o botão **Procurar** no topo), digite o nome e Enter |
| Voltar ao mapa em pixel art | Minha conta > Jeito de usar > **Mapa em pixel art** |
| Ver se está tudo bem | `deploy\pc\status.cmd` (app, serviços, robô e último backup) |
| Desligar tudo (não apaga nada) | `deploy\pc\parar.cmd` |
| Ligar de novo | `deploy\pc\iniciar.cmd` (ou reinicie o PC) |
| Atualizar para a versão nova | `deploy\pc\atualizar.cmd` (faz um backup antes) |

**Agente Next Fit (o robô que lê o Next Fit):**
- Ele só lê: não grava, não muda e não apaga nada no Next Fit (qualquer pedido que não seja de leitura é bloqueado antes de sair do PC). Não fala com ninguém e não pode ser liberado para agir sozinho.
- Com a Arena aberta (6h às 22h), lê os **acessos a cada 30 segundos**, a **agenda a cada minuto** e **mensalidades e estoque a cada 15 minutos**. Com a Arena fechada, lê tudo a cada 30 minutos. Os intervalos ficam em `workers/nextfit/src/config.ts`.
- Usa uma aba só, uma leitura por vez. Se uma leitura falhar, espera 1, 2, 4 e até 8 minutos antes de tentar de novo; se o Next Fit pedir para ir mais devagar, ele diminui o ritmo por uma hora e avisa na Central.
- Quando algo muda, a Central mostra em segundos. Na página **Agentes** aparecem o estado dele (lendo, de olho, esperando login, com erro, parado), a última leitura de cada parte e quantas leituras deram certo hoje (só números, nunca nomes). No mapa, ele fica na Recepção.
- **O Next Fit pediu login:** o Next Fit tem uma verificação da Cloudflare que o robô não pode (nem deve) passar sozinho. Quando a Central mostrar "Esperando login no Next Fit" (ou o `status.cmd` avisar em amarelo), rode `deploy\pc\entrar-nextfit.cmd`: abre o Chrome do robô, você entra no Next Fit normalmente e fecha a janela. O robô volta a ler sozinho.
- Se as leituras pararem por mais de 10 minutos com a Arena aberta, chega o aviso "Leituras do Next Fit parado" no app e no ntfy.

**Vitrine (para ver e mostrar a Central sem dados reais):**
- Rode `deploy\pc\vitrine.ps1` e abra http://localhost:8090. É uma cópia da Central só com alunos, aulas e pagamentos inventados. Entre com `dono@vitrine.local` ou `recepcao@vitrine.local` e a senha `vitrine-arena`.
- Use a vitrine para prints que vão para fora (GitHub, Slack, apresentações). A Central de verdade continua em http://localhost:8080.
- Para conferir a qualidade (acessibilidade e velocidade no celular), veja `deploy\pc\qualidade`.

**Algo parou:**
- Rode `status.cmd`. Se o robô aparecer parado, rode `iniciar.cmd`. Se ainda assim parar, veja as últimas linhas do log em `C:\CentralArena\logs`. Na maioria das vezes, a senha do Next Fit mudou. Corrija `NEXTFIT_SENHA` no `.env` e rode `iniciar.cmd`.
- Se o app não abre, confira se o Docker Desktop está aberto (ícone da baleia perto do relógio) e rode `iniciar.cmd`. No modo nativo, rode `status.cmd`: se o banco aparecer parado, reinicie o PC; se for outro serviço, veja o log dele em `C:\CentralArena\logs`.
- Avisos de parada: se o app, a API, o robô ou os agentes ficarem parados mais de 10 minutos, chega um aviso no app **ntfy** do celular (assine o tópico `NTFY_TOPICO` do `.env`) e uma notificação no app, para quem ligou as notificações em Minha conta.
- Se o PC ficou desligado, nada se perde. Ao ligar, tudo volta sozinho, e o robô lê de novo o que o Next Fit mostra.

**Backups:**
- Todo dia às 3h o banco é salvo em `C:\CentralArena\backups`, e ficam os últimos 14 dias. Às 3h o PC precisa estar ligado.
- Para guardar fora do PC, sem pagar nada, escolha um:
  - **Pendrive:** de vez em quando, copie a pasta `C:\CentralArena\backups` para ele.
  - **Google Drive:** instale o Google Drive para computador (gratuito) e, nas preferências dele, marque a pasta `C:\CentralArena\backups` para sincronizar. A cópia vai sozinha.
- Para restaurar, o que troca **todos** os dados atuais pelos do backup: `deploy\pc\restaurar.cmd C:\CentralArena\backups\arena-AAAA-MM-DD.dump`.

**Abrir no celular pelo Wi-Fi da Arena (opcional):**
1. No PC, rode `deploy\pc\celular.cmd`. Ele liga o HTTPS da rede local, com um certificado criado pelo próprio PC, e libera a porta 8443 só em redes privadas. Nada é aberto no roteador.
2. O script mostra o endereço, por exemplo `https://192.168.0.10:8443`, e salva o certificado em `C:\CentralArena\certificado-central-arena.crt`.
3. Passe o certificado para o celular (cabo, WhatsApp para você mesmo ou Google Drive) e instale:
   - **Android:** Configurações > Segurança > Mais configurações > Criptografia e credenciais > Instalar um certificado > Certificado de CA.
   - **iPhone:** abra o arquivo, vá em Ajustes > Perfil Transferido > Instalar. Depois, em Ajustes > Geral > Sobre > Ajustes de Confiança de Certificados, ligue a confiança total.
4. Abra o endereço no celular. Como é HTTPS, dá para instalar como app e ligar as notificações.
5. No roteador, reserve um IP fixo para o PC (DHCP estático). Assim o endereço não muda.

Fora da Arena, o celular não alcança o PC. Isso é de propósito.

## Ferramentas

Para que serve cada ferramenta ligada à conta do Claude e como usar. Em nenhuma delas entram nomes de alunos, valores ou telefones.

**Slack: o canal da Central (só o Fabiano e a Jaqueline)**
- Para quê: receber no Slack o resumo das 7h e das 21h, "N itens na fila de aprovação", serviço parado, Next Fit pedindo login, estoque baixo e conquistas da equipe. Sempre só números. Os detalhes ficam na Central.
- Ligar (uma vez só, leva uns 5 minutos):
  1. No Slack, crie o canal **#central-arena** e chame só a Jaqueline.
  2. Abra https://api.slack.com/apps, clique em **Create New App > From scratch**, dê o nome "Central Arena" e escolha o espaço de trabalho da Arena.
  3. No menu do app, abra **Incoming Webhooks**, ligue a opção e clique em **Add New Webhook to Workspace**. Escolha o canal **#central-arena** e clique em **Permitir**.
  4. Copie o endereço que começa com `https://hooks.slack.com/services/`. No PC, abra o `.env` e cole numa linha nova: `SLACK_WEBHOOK_URL=` seguido do endereço. Esse endereço é como uma senha: não mande para ninguém.
  5. Rode `deploy\pc\parar.cmd` e depois `deploy\pc\iniciar.cmd`.
  6. Na Central, abra **Minha conta > Avisos no Slack**, leia o rascunho e clique em **Aprovar e enviar a primeira mensagem**. Antes disso, nada é enviado.
- Desligar: **Minha conta > Avisos no Slack > Desligar**.
- A Central só consegue postar nesse canal: o endereço não lê mensagens e não posta em outros canais.

**GitHub: onde fica o código**
- Para quê: guardar o código e as versões, rodar os testes sozinho a cada mudança (aba **Actions**, gratuito) e listar o que falta (aba **Issues**).
- Organizar (uma vez só): no PC, abra o PowerShell na pasta `C:\central-arena` e rode `gh auth login` (escolha GitHub.com, HTTPS e "Login with a web browser", e entre com a sua conta). Depois rode `powershell -ExecutionPolicy Bypass -File deploy\pc\github-organizar.ps1`. Isso escreve a descrição do PR 1 e cria as etiquetas e as issues dos pendentes (WhatsApp, Instagram, Atendimento e celular pelo Wi-Fi).
- Na PR 1, o checklist de revisão aparece sozinho. Ninguém faz merge na `main` sem você.

**Legendas dos vídeos (whisper.cpp, gratuito)**
- Para quê: a Produção escreve as legendas a partir da fala do vídeo. Roda no próprio PC, e o áudio não sai da Arena.
- Fica em `C:\CentralArena\ferramentas\whisper`. Não precisa fazer nada. Se faltar, as legendas vêm do roteiro.

**WhisperAI (transcrição na nuvem)**
- Reserva para as legendas, se o whisper.cpp do PC falhar. O áudio sairia do PC e gasta minutos do seu plano, então só é usado com o seu "sim".

**Whisperr (reuniões)**
- Para quê: transcrever reuniões da equipe no Zoom, no Meet ou no Teams, quando você pedir ao Claude. Não está ligado à Central.

**Blender (arte 3D, grátis)**
- Para quê: a maquete da Arena, a Piscina ao vivo, os agentes, os retratos e os objetos das telas vazias são feitos por script no Blender (pasta `arte/`). O app só mostra imagens prontas (WebP), sem 3D no navegador.
- A piscina e a maquete seguem as fotos do local: piscina comprida sem raias, piso de pedra, capa térmica, alambrado verde, poltronas de bambu, pilares e treliças azul-claros, bandeirolas e o painel de LED com o logo (a imagem `apps/web/public/logo.jpg`, sem redesenhar).
- Refazer a arte: `node arte/gerar.mjs` (precisa do Blender 5.3 e do sharp em `C:\CentralArena\ferramentas\arte`). Leva uns 15 minutos e salva em `apps/web/public/arte`. Para refazer só uma parte: `$env:SO="piscina"; node arte/gerar.mjs` (partes: maquete, agentes, retratos, objetos, piscina).
- O mapa e a Piscina ao vivo saem da mesma cena e são refeitos juntos: a Piscina ao vivo é a mesma Arena recortada só na piscina, de dia e de noite como o mapa.
- Os agentes se mexem num loop curto (4 quadros). A animação só carrega depois que a tela abriu e não aparece com "reduzir movimento" ligado no celular ou no computador.

**Meshy (arte 3D)**
- Você gera as peças no site do Meshy e baixa em **Downloads**; eu copio para `C:\CentralArena\meshy\` e uso no Blender. O movimento (esqueleto e animação) é feito de graça no Blender, sem gastar créditos com Rig ou Animate.
- Já usado: o **professor** (`staff-male.glb`), que virou a base dos 8 agentes, cada um com a cor da função, e as **6 salas** (recepção, vestiário, almoxarifado, escritório/financeiro, sala da equipe e estúdio), que mobíliam a maquete do mapa. Ficam em `C:\CentralArena\meshy\lote-1`.
- Na fila (quando chegarem): alunos genéricos para a piscina (adulto no crawl, hidroginástica, criança com prancha, bebê com boia). Enquanto não vierem, continuam as figuras atuais.
- Licença: os modelos do plano grátis do Meshy são CC BY 4.0. Crédito: "Modelos 3D gerados com Meshy (meshy.ai), licença CC BY 4.0". Os arquivos GLB não vão para o GitHub, só as imagens prontas.

**Gmail**
- A conexão está incompleta. Para terminar: no claude.ai, abra **Configurações > Conectores > Gmail**, clique em **Conectar**, entre com a conta Google da Arena e aceite as permissões. A Central não lê nem envia e-mails; o Gmail serve só para você pedir ajuda ao Claude quando quiser.

## 1. Colocar no ar num servidor na nuvem (opcional, uma vez só)

**Você precisa de:**
- **Um servidor na nuvem** com Ubuntu 24.04, 2 processadores e 4 GB de memória. Pode ser Hetzner, Contabo, DigitalOcean ou Hostinger (VPS). O robô do Next Fit e a edição de vídeo precisam dessa memória.
- **Um domínio ou subdomínio**, por exemplo `central.arenapetrovale.com.br`. No painel do domínio, crie um registro **A** apontando para o IP do servidor.
- **Um token do GitHub** com leitura do repositório `central-arena`, porque o repositório é privado. Crie em GitHub > Settings > Developer settings > Fine-grained tokens, com acesso só a esse repositório e permissão "Contents: Read".

**Passo a passo:**
1. Entre no servidor pelo terminal: `ssh root@IP-DO-SERVIDOR`.
2. Copie o arquivo `deploy/instalar.sh` para o servidor e rode `sh instalar.sh`. Quando o `git clone` pedir usuário e senha, use o seu usuário do GitHub e, no lugar da senha, o token.
3. O instalador cria o `.env` com senhas fortes. Abra com `nano /opt/central-arena/.env` e preencha:
   - `DOMINIO` e `ORIGEM_WEB` (com `https://`);
   - `EMAIL_FABIANO`, `SENHA_INICIAL_FABIANO`, `EMAIL_JAQUELINE` e `SENHA_INICIAL_JAQUELINE`;
   - `NEXTFIT_USUARIO` e `NEXTFIT_SENHA`;
   - `ANTHROPIC_API_KEY`, a chave do Claude, criada em console.anthropic.com. Sem ela os agentes funcionam com textos prontos.
4. Rode `sh deploy/instalar.sh` de novo. Na primeira vez a subida demora alguns minutos.
5. Abra o endereço do app. O certificado HTTPS sai sozinho. Entre e troque a senha em "Minha conta".

**Alertas no celular (gratuito):**
1. Instale o app **ntfy** (Android ou iPhone).
2. Toque em "+" e assine o tópico que está em `NTFY_TOPICO` no `.env`.
3. Pronto: se o app, o robô ou os agentes ficarem parados mais de 10 minutos, ou se o backup falhar, chega uma notificação. Quando voltar, chega outra.

**App no celular e notificações (gratuito):**
1. Abra o endereço do app no celular. No Android, use "Instalar o app" (menu Mais ou Minha conta). No iPhone, toque em Compartilhar e depois em "Adicionar à Tela de Início".
2. Em Minha conta > App e notificações, toque em "Ligar". Cada pessoa escolhe o que quer receber (fila de aprovação, conquistas e, para o Fabiano, serviço parado).
3. As notificações dizem só quantidades, nunca nomes de alunos. O ntfy continua como reserva para "serviço parado".
4. Sem internet, o app abre com a última cópia dos dados (até 24 h). Aprovar e editar só funcionam com internet. Ao sair da conta, a cópia do aparelho é apagada.

**Legendas dos vídeos:** a Produção transcreve a fala do vídeo com o whisper.cpp, que roda no próprio servidor (o áudio não sai da Arena). Na primeira instalação, o modelo de português (cerca de 470 MB) é baixado junto com a imagem. Se ele faltar ou a fala não for entendida, as legendas saem das falas do roteiro, como antes. O Diário diz de onde veio cada legenda, e dá para corrigir o texto na tela Conteúdo antes de aprovar.

**Primeira leitura do Next Fit:** siga a "Calibração" no README (uma vez só).

## 2. Usar no dia a dia

Abra o endereço no Chrome ou no Edge. Para instalar como aplicativo, use o ícone de instalar na barra de endereço. No celular, use "Adicionar à tela inicial".

| Tela | Para quê |
| --- | --- |
| Como a Arena está | A semana num olhar e os **indicadores do último mês fechado** lidos do Next Fit (evasão, renovação, alunos em risco, tempo médio; receita, vendas e ticket médio só para o dono) |
| Piscina ao vivo | Quem está na água, quem chegou, o "X de Y" da aula e a **lotação das turmas da semana** (vagas e horários lotados) |
| Mensalidades | Em dia, a vencer, atrasadas e **lembretes prontos para aprovar** |
| Caixa | O **caixa da recepção** lido do Next Fit: caixa aberto, quem pagou e a forma, **conferência das cédulas** pela recepção e revisão do Fabiano; vendas do mês e descontos fora do comum (reais só para o dono) |
| Acessos e Estoque | Movimento por hora, sumidos e o que precisa repor |
| Recados e tarefas | Conversa entre Fabiano e recepção; o Gerente cria as tarefas e lembra os prazos |
| Conteúdo | Pautas da semana, roteiro, envio do vídeo gravado, prévia editada e calendário |
| Agentes | Fila de aprovação, avisos e o que cada agente fez |
| Diário | Tudo que cada pessoa e cada agente fez, com data, hora e motivo |

**Só alunos ativos (desde 14/12/2026):** a Central lê do Next Fit a situação de cada aluno (ativo, bloqueado ou inativo) de hora em hora. Mensalidade em aberto de aluno inativo, ou vencida há mais de 30 dias, não entra em contas, listas, avisos nem nos agentes. O que já foi recebido continua contando. Nada é apagado: se o aluno voltar a ficar ativo, as mensalidades dele voltam a aparecer. A tela Mensalidades mostra quantas ficaram de fora. Aluno bloqueado continua contando, porque em geral é só uma mensalidade recente em aberto.

**Atraso de 20 dias ou mais:** o Financeiro não prepara mais lembrete; abre um aviso "Conversar com…" na tela Agentes, porque negociação é com uma pessoa (Lei 6). Há 10 dias para isso antes de a mensalidade sair das contas, aos 30 dias.

**Caixa da recepção:** no fim do turno, abra **Caixa** (menu Mais), conte as cédulas e moedas da gaveta e toque em "Registrar contagem". A Central compara com o que o Next Fit diz que está no caixa e avisa o Fabiano (alerta se a diferença passar de R$ 1). O Fabiano aprova ou comenta na mesma tela. Nada é lançado no Next Fit: abrir, fechar e lançar continuam lá, como sempre.

**Lembretes de mensalidade:** o Financeiro prepara, alguém aprova (ou edita, ou recusa) e manda pelo WhatsApp da recepção (botão "Abrir no WhatsApp"). Depois toque em "Já enviei". Nada é enviado sozinho.

**Vídeos:** aprove a pauta, grave seguindo o roteiro e envie o vídeo pela tela Conteúdo. Em poucos minutos volta editado, já em 9:16, com cortes, legenda e capa. Se aprovar, ele entra no calendário. Na hora marcada chega um recado. Poste no Instagram e marque "Publicado". Uns dias depois, anote os números em "Memória".

## 3. Algo parou

O Docker reinicia tudo sozinho se cair ou se o servidor reiniciar. Se o alerta continuar, entre no servidor e rode na pasta `/opt/central-arena`:

| O que fazer | Comando |
| --- | --- |
| Ver o que está ligado | `docker compose ps` |
| Ver o que um serviço está dizendo | `docker compose logs --tail 100 robo-nextfit` (ou `api`, `agentes`, `web`, `caddy`, `backup`) |
| Reiniciar um serviço | `docker compose restart robo-nextfit` |
| Reiniciar tudo | `docker compose restart` |
| Desligar e ligar tudo do zero (não apaga dados) | `docker compose down && docker compose up -d` |

Casos comuns:
- **"Robô do Next Fit parado" ou "leitura falhou":** a senha do Next Fit mudou ou a tela mudou. Confira `NEXTFIT_SENHA` no `.env` e rode `docker compose up -d robo-nextfit`. Se a tela mudou, os ajustes ficam em `workers/nextfit/src/config.ts`.
- **App não abre depois de mudar o domínio:** confira `DOMINIO` e `ORIGEM_WEB` no `.env`, e se o registro A aponta para o IP certo. Depois rode `docker compose up -d caddy api`.
- **Disco cheio:** vídeos antigos ficam no volume `videos`. Veja o espaço com `df -h` e o tamanho com `docker system df -v`.

## 4. Backups

- Todo dia às 3h (horário de Brasília) o banco é salvo em `/opt/central-arena/backups`, e ficam os últimos 14 dias.
- Para fazer um backup agora: `docker compose exec backup sh /deploy/backup.sh agora`.
- Para restaurar (troca **todos** os dados atuais pelos do backup): `sh deploy/restaurar.sh backups/arena-AAAA-MM-DD.dump`.
- **Recomendado:** copie a pasta `backups` para fora do servidor de vez em quando, por exemplo para o Google Drive com o `rclone`, ou baixe pelo terminal com `scp`.

## 5. Atualizar para uma versão nova

```
cd /opt/central-arena
git pull
docker compose up -d --build
```

As mudanças no banco são aplicadas sozinhas quando a API sobe. Faça um backup antes (`docker compose exec backup sh /deploy/backup.sh agora`).
