# Instala a Central Arena neste PC (uma vez só). Rode como administrador: botão direito em instalar.cmd > Executar como administrador.
# Só instala programas gratuitos. Não mexe no Next Fit.
. (Join-Path $PSScriptRoot "comum.ps1")
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw "Abra o instalar.cmd com o botão direito > Executar como administrador." }

function Tem($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Recarregar-Path { $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User") }
function Instalar($id, $nome) {
  Escrever "Instalando $nome (gratuito)..."
  & winget install --id $id -e --silent --accept-package-agreements --accept-source-agreements
  Recarregar-Path
}

# 1. Programas
$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { Instalar "Google.Chrome" "Google Chrome"; $chrome = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" }
if (-not (Tem git)) { Instalar "Git.Git" "Git" }
$node = if (Tem node) { (& node -v) } else { "" }
if ($node -notmatch '^v(22|24)\.') { Instalar "OpenJS.NodeJS.22" "Node.js 22" }
if (-not (Tem docker)) {
  Instalar "Docker.DockerDesktop" "Docker Desktop"
  Escrever "O Docker Desktop foi instalado. Reinicie o PC, abra o Docker Desktop uma vez, aceite os termos e rode o instalar.cmd de novo."
  exit 0
}
& corepack enable
Recarregar-Path

# 2. Pastas
foreach ($p in @($Base, $Logs, (Join-Path $Base "sessao-nextfit"), (Join-Path $Base "backups"))) { New-Item -ItemType Directory -Force -Path $p | Out-Null }

# 3. Dependências (o robô roda com Node direto no PC)
Push-Location $Repo
& pnpm install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "pnpm install falhou." }

# 4. Arquivo .env (senhas fortes geradas aqui; nunca vai para o GitHub)
$arq = Join-Path $Repo ".env"
if (-not (Test-Path $arq)) {
  function Aleatorio($n) { $b = New-Object byte[] $n; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); ($b | ForEach-Object { $_.ToString("x2") }) -join "" }
  $vapid = & pnpm --silent --filter "@arena/api" exec node -e "const w=require('web-push');const k=w.generateVAPIDKeys();console.log(k.publicKey+' '+k.privateKey)"
  $pub, $priv = ($vapid | Select-Object -Last 1).Split(' ')
  $texto = Get-Content (Join-Path $Repo ".env.example") -Raw -Encoding UTF8
  $troca = @{
    'SENHA_BANCO' = (Aleatorio 16); 'JWT_SECRET' = (Aleatorio 32); 'DOMINIO' = 'localhost'; 'ORIGEM_WEB' = 'http://localhost:8080';
    'NTFY_TOPICO' = "central-arena-$(Aleatorio 6)"; 'VAPID_PUBLICA' = $pub; 'VAPID_PRIVADA' = $priv
  }
  foreach ($k in $troca.Keys) { $texto = $texto -replace "(?m)^$k=.*$", "$k=$($troca[$k])" }
  $texto = $texto.TrimEnd() + "`r`n`r`n# Só neste PC`r`nCHROME_PATH=$chrome`r`nNEXTFIT_PASTA_SESSAO=$(Join-Path $Base 'sessao-nextfit')`r`nPASTA_BACKUP_PC=$((Join-Path $Base 'backups') -replace '\\','/')`r`n"
  [IO.File]::WriteAllText($arq, $texto, (New-Object Text.UTF8Encoding $false))
  Escrever "Criei o .env. Abra $arq no Bloco de Notas e preencha os e-mails, as senhas iniciais, o login do Next Fit e (se tiver) a chave do Claude."
  Start-Process notepad.exe $arq
  Read-Host "Depois de salvar o .env, aperte Enter para continuar"
}
Pop-Location

# 5. Primeira subida (demora alguns minutos)
Esperar-Docker
Escrever "Montando os serviços (a primeira vez demora)..."
& docker @Compose build
if ($LASTEXITCODE -ne 0) { throw "A montagem dos serviços falhou." }

# 6. Ligar sozinho quando o Windows entrar, e voltar se cair
$acao = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $PSScriptRoot 'iniciar.ps1')`""
$gatilhos = @((New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME), (New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 15)))
$ajustes = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 1) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName "Central Arena" -Action $acao -Trigger $gatilhos -Settings $ajustes -User $env:USERNAME -RunLevel Limited -Force | Out-Null
Escrever "Tarefa 'Central Arena' criada: liga ao entrar no Windows e confere a cada 15 minutos."

# 7. Docker Desktop abrindo junto com o Windows
$cfg = Join-Path $env:APPDATA "Docker\settings-store.json"
if (Test-Path $cfg) { $j = Get-Content $cfg -Raw | ConvertFrom-Json; $j | Add-Member -Force NotePropertyName AutoStart -NotePropertyValue $true; $j | ConvertTo-Json -Depth 20 | Set-Content $cfg -Encoding UTF8 }

# 8. Atalho na área de trabalho (abre no Chrome)
$ws = New-Object -ComObject WScript.Shell
$lnk = $ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath("Desktop")) "Central Arena.lnk"))
$lnk.TargetPath = $chrome; $lnk.Arguments = "--app=http://localhost:8080"; $lnk.IconLocation = "$chrome,0"; $lnk.Save()

# 9. PC sem dormir na tomada, e atualizações do Windows fora do horário da Arena (6h às 23h)
& powercfg /change standby-timeout-ac 0
& powercfg /change hibernate-timeout-ac 0
& powercfg /change disk-timeout-ac 0
$wu = "HKLM:\SOFTWARE\Microsoft\WindowsUpdate\UX\Settings"
New-Item -Force -Path $wu | Out-Null
Set-ItemProperty -Path $wu -Name ActiveHoursStart -Value 6 -Type DWord
Set-ItemProperty -Path $wu -Name ActiveHoursEnd -Value 23 -Type DWord
Set-ItemProperty -Path $wu -Name SmartActiveHoursState -Value 0 -Type DWord -ErrorAction SilentlyContinue

# 10. Ligar agora
& (Join-Path $PSScriptRoot "iniciar.ps1")
Escrever "Instalação concluída. Abra o atalho 'Central Arena' na área de trabalho."
