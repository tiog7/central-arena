# Mostra se está tudo bem: app, serviços do Docker, robô e último backup.
. (Join-Path $PSScriptRoot "comum.ps1")
Write-Host ""
if (App-Responde) { Write-Host "App: no ar (http://localhost:8080)" -ForegroundColor Green } else { Write-Host "App: SEM RESPOSTA" -ForegroundColor Red }
& docker @Compose --profile celular ps --format "table {{.Service}}\t{{.Status}}"
$robo = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like "*deploy\pc\robo.ps1*" }
if ($robo) { Write-Host "Robô do Next Fit: rodando" -ForegroundColor Green } else { Write-Host "Robô do Next Fit: PARADO (rode iniciar.cmd)" -ForegroundColor Red }
$log = Get-ChildItem $Logs -Filter "robo-*.log" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1
if ($log) { Write-Host "Últimas linhas do robô:"; Get-Content $log.FullName -Tail 5 }
$vars = Ler-Env
$pasta = if ($vars['PASTA_BACKUP_PC']) { $vars['PASTA_BACKUP_PC'] } else { Join-Path $Repo "backups" }
$ult = Get-ChildItem $pasta -Filter "arena-*.dump" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1
if ($ult) { Write-Host "Último backup: $($ult.Name) ($([math]::Round($ult.Length/1KB)) KB)" } else { Write-Host "Ainda não há backup (o primeiro sai às 3h)." }
Write-Host ""
