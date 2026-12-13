# Modo PC sem Docker: vigia e backup diário (faz o papel dos serviços "vigia" e "backup" do Docker).
# - A cada minuto confere se o app e a API respondem. Fora do ar por mais de 10 minutos: aviso no ntfy.
#   (O robô e os agentes parados são vigiados pela própria API: alerta no app, notificação e ntfy.)
# - Às 3h faz o backup do banco em C:\CentralArena\backups, guardando os últimos 14.
. (Join-Path $PSScriptRoot "comum.ps1")
$limite = 600
$foraDesde = $null
$avisado = $false
Escrever "vigia ligado"
while ($true) {
  $apiOk = try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 10 "http://127.0.0.1:3001/saude").StatusCode -eq 200 } catch { $false }
  if ($apiOk -and (App-Responde)) {
    if ($avisado) { Avisar-Ntfy "app voltou" "A Central Arena está no ar de novo." "default" }
    $foraDesde = $null; $avisado = $false
  } else {
    if (-not $foraDesde) { $foraDesde = Get-Date; Escrever "app ou API sem resposta" }
    if (-not $avisado -and ((Get-Date) - $foraDesde).TotalSeconds -ge $limite) {
      Avisar-Ntfy "app fora do ar" "O app ou a API não respondem há mais de 10 minutos neste PC. Os serviços tentam voltar sozinhos; se continuar, veja o GUIA.md (Rodar só neste PC > Algo parou)."
      $avisado = $true
    }
  }
  $vars = Ler-Env
  $pasta = if ($vars['PASTA_BACKUP_PC']) { $vars['PASTA_BACKUP_PC'] } else { Join-Path $Base "backups" }
  $marca = Join-Path $pasta (".feito-{0:yyyy-MM-dd}" -f (Get-Date))
  if ((Get-Date).Hour -ge 3 -and -not (Test-Path $marca)) {
    & (Join-Path $PSScriptRoot "backup.ps1")
    if ($LASTEXITCODE -eq 0) { Get-ChildItem $pasta -Filter ".feito-*" -Force -ErrorAction SilentlyContinue | Remove-Item -Force; New-Item -ItemType File -Force $marca | Out-Null }
  }
  Start-Sleep -Seconds 60
}
