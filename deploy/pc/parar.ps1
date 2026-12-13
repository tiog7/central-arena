# Desliga a Central Arena (os dados ficam guardados; nada é apagado).
# Atenção: a tarefa "Central Arena" religa tudo em até 15 minutos. Para deixar desligado, desative a tarefa
# no Agendador de Tarefas (ou rode: parar.cmd -Pausar).
param([switch]$Pausar)
. (Join-Path $PSScriptRoot "comum.ps1")
if ($Pausar) { Disable-ScheduledTask -TaskName "Central Arena" -ErrorAction SilentlyContinue | Out-Null; Escrever "Tarefa automática pausada (para voltar: iniciar.cmd -Retomar)." }
Parar-Servico "robo"
Escrever "Robô do Next Fit parado."
if ((Modo-PC) -eq "nativo") {
  foreach ($s in $ServicosNativos) { Parar-Servico $s }
  # O PostgreSQL continua ligado como serviço do Windows (gasta pouco e guarda os dados com segurança).
} else {
  & docker @Compose --profile celular stop
}
Escrever "Serviços parados. Para ligar de novo: deploy\pc\iniciar.cmd"
