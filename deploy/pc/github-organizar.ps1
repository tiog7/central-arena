# Organiza o GitHub da Central Arena (uma vez só): descrição do PR 1, labels e issues dos pendentes.
# Antes, entre no GitHub pelo programa gh (o login é seu, à mão):  gh auth login
# Depois rode:  powershell -ExecutionPolicy Bypass -File deploy\pc\github-organizar.ps1
# Pode rodar de novo sem problema: o que já existe é pulado.
$ErrorActionPreference = "Continue"
$repo = "tiog7/central-arena"
$gh = (Get-Command gh -ErrorAction SilentlyContinue).Source
if (-not $gh) { $gh = "C:\Program Files\GitHub CLI\gh.exe" }
& $gh auth status *> $null
if ($LASTEXITCODE -ne 0) { Write-Host "Primeiro entre no GitHub: gh auth login" -ForegroundColor Yellow; exit 1 }

$labels = @(
  @("pendente", "fbca04", "Ficou para depois"),
  @("decisao-do-fabiano", "d93f0b", "Precisa de uma decisão do Fabiano"),
  @("atendimento", "1d76db", "Agente de Atendimento"),
  @("canais", "0e8a16", "WhatsApp e Instagram"),
  @("pc-da-arena", "5319e7", "Rodar no PC da Arena"),
  @("visual", "c5def5", "Design e telas")
)
$existentes = & $gh label list -R $repo --limit 100 --json name --jq ".[].name"
foreach ($l in $labels) { if ($existentes -notcontains $l[0]) { & $gh label create $l[0] -R $repo --color $l[1] --description $l[2] } }

$issues = @(
  @("WhatsApp: ligar a conta da Arena à Central", "pendente,canais,decisao-do-fabiano", "Ligar o WhatsApp Business da Arena para o agente de Atendimento receber mensagens. Toda resposta a cliente continua passando pela fila de aprovação.`n`n**Quem decide:** Fabiano (conta, número e custos da API do WhatsApp)."),
  @("Instagram: ligar a conta da Arena à Central", "pendente,canais,decisao-do-fabiano", "Ligar o Instagram da Arena (mensagens e publicação agendada). Nada é publicado sem aprovação.`n`n**Quem decide:** Fabiano (conta e permissões)."),
  @("Atendimento: tom, respostas e roteiros com o Fabiano", "pendente,atendimento,decisao-do-fabiano", "A parte técnica do agente de Atendimento fica pronta. O Fabiano ajusta pessoalmente o tom, as respostas a clientes e os roteiros (boas-vindas, aula experimental, matrícula, acompanhamento)."),
  @("Celular pelo Wi-Fi da Arena", "pendente,pc-da-arena", "Abrir a Central no celular pelo Wi-Fi da Arena (rede local, sem abrir portas do roteador para a internet). No modo nativo, o celular.ps1 ainda recusa; falta liberar a API na rede local com segurança.")
)
$abertas = & $gh issue list -R $repo --state all --limit 200 --json title --jq ".[].title"
foreach ($i in $issues) { if ($abertas -notcontains $i[0]) { & $gh issue create -R $repo --title $i[0] --label $i[1] --body $i[2] } }

$pr = & $gh pr list -R $repo --head "claude/project-thread-n4qzl4" --json number --jq ".[0].number"
if ($pr) { & $gh pr edit $pr -R $repo --body-file (Join-Path $PSScriptRoot "..\..\docs\pr-1.md"); Write-Host "PR $pr atualizado." }
Write-Host "GitHub organizado." -ForegroundColor Green
