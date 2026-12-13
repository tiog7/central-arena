# Liga o acesso pelo celular no Wi-Fi da Arena, com HTTPS local (certificado do próprio PC, gratuito).
# Nada é aberto no roteador: só aparelhos da mesma rede Wi-Fi alcançam o PC.
. (Join-Path $PSScriptRoot "comum.ps1")
if ((Modo-PC) -eq "nativo") { Escrever "O acesso pelo celular ainda só funciona no modo Docker. Por enquanto, use a Central neste PC."; exit 1 }
$ip = (Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq "Up" } | Select-Object -First 1).IPv4Address.IPAddress
if (-not $ip) { throw "Não achei o IP deste PC na rede local." }
$arq = Join-Path $Repo ".env"
$texto = Get-Content $arq -Raw -Encoding UTF8
if ($texto -match '(?m)^IP_LOCAL=') { $texto = $texto -replace '(?m)^IP_LOCAL=.*$', "IP_LOCAL=$ip" } else { $texto = $texto.TrimEnd() + "`r`nIP_LOCAL=$ip`r`n" }
[IO.File]::WriteAllText($arq, $texto, (New-Object Text.UTF8Encoding $false))
# Firewall: libera a porta 8443 só em redes privadas (a rede da Arena), nunca em redes públicas.
if (-not (Get-NetFirewallRule -DisplayName "Central Arena (celular)" -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName "Central Arena (celular)" -Direction Inbound -Protocol TCP -LocalPort 8443 -Action Allow -Profile Private | Out-Null
}
Esperar-Docker
& docker @Compose --profile celular up -d celular
Start-Sleep -Seconds 8
$cert = Join-Path $Base "certificado-central-arena.crt"
& docker @Compose cp celular:/data/caddy/pki/authorities/local/root.crt $cert
Escrever "Pronto. No celular, no Wi-Fi da Arena, abra: https://$($ip):8443"
Escrever "Antes, instale no celular o certificado: $cert (veja o GUIA.md)."
Escrever "Dica: reserve este IP para o PC no roteador, para o endereço não mudar."
