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
Start-Process -FilePath $chrome -ArgumentList @("--user-data-dir=`"$perfil`"", "--no-first-run", "--new-window", "https://app.nextfit.com.br/login")
function Processos-Perfil { @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*$perfil*" }) }
Start-Sleep -Seconds 5
# Espera a janela ser fechada (o Chrome pode continuar em segundo plano sem janela: aí fechamos o resto do perfil do robô).
while ($true) {
  $principal = Processos-Perfil | Where-Object { $_.CommandLine -notlike "*--type=*" }
  if (-not $principal) { break }
  $janela = $principal | ForEach-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue } | Where-Object { $_.MainWindowHandle -ne 0 }
  if (-not $janela) { Start-Sleep -Seconds 3; foreach ($p in Processos-Perfil) { Stop-Process -Id $p.ProcessId -ErrorAction SilentlyContinue }; break }
  Start-Sleep -Seconds 2
}
Escrever "Ligando o robô de novo..."
& (Join-Path $PSScriptRoot "iniciar.ps1")
