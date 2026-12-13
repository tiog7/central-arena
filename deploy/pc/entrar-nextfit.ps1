# Entrar no Next Fit à mão, uma vez, no mesmo perfil do Chrome que o robô usa.
# Use quando o status mostrar "esperando login": o Next Fit tem verificação de robô (Cloudflare) no login,
# e só uma pessoa passa por ela. Depois de entrar, feche a janela: o robô reaproveita a sessão salva.
. (Join-Path $PSScriptRoot "comum.ps1")
$vars = Ler-Env
$chrome = if ($vars['CHROME_PATH']) { $vars['CHROME_PATH'] } else { "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" }
$perfil = if ($vars['NEXTFIT_PASTA_SESSAO']) { $vars['NEXTFIT_PASTA_SESSAO'] } else { Join-Path $Base "sessao-nextfit" }
Escrever "Pausando o robô (ele usa o mesmo perfil do Chrome)..."
Parar-Servico "robo"
Start-Sleep -Seconds 2
Escrever "Abrindo o Next Fit. Entre com o seu e-mail e senha, espere a tela inicial aparecer e FECHE a janela do Chrome."
Start-Process -FilePath $chrome -ArgumentList @("--user-data-dir=`"$perfil`"", "--no-first-run", "--new-window", "https://app.nextfit.com.br/login") -Wait
# O Chrome pode deixar processos do mesmo perfil abertos por alguns segundos.
for ($i = 0; $i -lt 30; $i++) {
  $aberto = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*$perfil*" }
  if (-not $aberto) { break }
  Start-Sleep -Seconds 2
}
Escrever "Ligando o robô de novo..."
& (Join-Path $PSScriptRoot "iniciar.ps1")
