# Programas instalados neste PC

| Programa | Versão | Onde | Por quê | De onde |
| --- | --- | --- | --- | --- |
| PostgreSQL | 16 | serviço postgresql-arena | Banco da Central sem Docker | winget (EDB oficial) |
| pnpm | 10.28 | C:\CentralArena\ferramentas | Gerenciador do projeto | npm oficial |
| FFmpeg | 8.x | C:\CentralArena\ferramentas\ffmpeg | Edição de vídeo | winget (Gyan) |
| GitHub CLI (gh) | última do winget | C:\Program Files\GitHub CLI | Labels, issues e descrição do PR pelo script `deploy/pc/github-organizar.ps1` | winget (GitHub oficial) |
| whisper.cpp | b5907 (CPU x64) | C:\CentralArena\ferramentas\whisper\bin\Release | Legendas faladas sem o áudio sair do PC | github.com/ggml-org/whisper.cpp (release oficial) |
| Modelo ggml-small | SHA1 55356645… (confere com o oficial) | C:\CentralArena\ferramentas\whisper\ggml-small.bin | Português com boa qualidade em ~4 s por frase | huggingface.co/ggerganov/whisper.cpp |
