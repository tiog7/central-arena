# Mostra se está tudo bem: app, serviços, robô e último backup.
. (Join-Path $PSScriptRoot "comum.ps1")
function Linha($nome, $ok, $detalhe) {
  if ($ok) { Write-Host ("{0,-22} ligado  {1}" -f $nome, $detalhe) -ForegroundColor Green }
  else { Write-Host ("{0,-22} PARADO  {1}" -f $nome, $detalhe) -ForegroundColor Red }
}
Write-Host ""
$modo = Modo-PC
Write-Host "Modo: $modo"
if (App-Responde) { Write-Host "App: no ar (http://localhost:8080)" -ForegroundColor Green } else { Write-Host "App: SEM RESPOSTA" -ForegroundColor Red }
if ($modo -eq "nativo") {
  $svc = Get-Service "postgresql*" -ErrorAction SilentlyContinue | Select-Object -First 1
  Linha "Banco (PostgreSQL)" (Banco-Responde) $(if ($svc) { "serviço $($svc.Name): $($svc.Status)" } else { "não instalado" })
  foreach ($s in $ServicosNativos) { Linha $s ([bool](Processo-Servico $s)) "" }
} else {
  & docker @Compose --profile celular ps --format "table {{.Service}}\t{{.Status}}"
}
Linha "Robô do Next Fit" ([bool](Processo-Servico "robo")) ""
$log = Get-ChildItem $Logs -Filter "robo-*.log" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1
if ($log) {
  $fim = Get-Content $log.FullName -Tail 5 -Encoding UTF8
  Write-Host "Últimas linhas do robô:"; $fim
  if ($fim -match "esperando login") { Write-Host "O Next Fit pediu login: rode deploy\pc\entrar-nextfit.cmd e entre uma vez à mão." -ForegroundColor Yellow }
}
$tarefa = Get-ScheduledTask -TaskName "Central Arena" -ErrorAction SilentlyContinue
if ($tarefa) { Write-Host "Tarefa automática: $($tarefa.State)" } else { Write-Host "Tarefa automática: NÃO EXISTE (rode instalar.cmd)" -ForegroundColor Red }
$vars = Ler-Env
$pasta = if ($vars['PASTA_BACKUP_PC']) { $vars['PASTA_BACKUP_PC'] } else { Join-Path $Base "backups" }
$ult = Get-ChildItem $pasta -Filter "arena-*.dump" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1
if ($ult) { Write-Host "Último backup: $($ult.Name) ($([math]::Round($ult.Length/1KB)) KB)" } else { Write-Host "Ainda não há backup (o primeiro sai às 3h)." }
Write-Host ""
