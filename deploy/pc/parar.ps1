# Desliga a Central Arena (os dados ficam guardados; nada é apagado).
. (Join-Path $PSScriptRoot "comum.ps1")
$robo = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like "*deploy\pc\robo.ps1*" }
# /T fecha junto o Node e a aba sem janela do Chrome que o robô abriu.
foreach ($p in $robo) { & taskkill /PID $p.ProcessId /T /F *> $null }
Escrever "Robô do Next Fit parado."
& docker @Compose --profile celular stop
Escrever "Serviços parados. Para ligar de novo: deploy\pc\iniciar.cmd"
