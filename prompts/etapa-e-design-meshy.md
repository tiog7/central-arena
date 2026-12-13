# Etapa E: design com o material do Meshy (13/12/2026, 20h50)

Pedido do Fabiano: reunir tudo o que ele já disse e dar mais um grande passo no **design** da Central, usando o material do Meshy que está em `C:\Users\Usuario\OneDrive\Desktop\ARENA` (o melhor e mais atual de cada peça), e seguir no Blender. Sem perder o sentido da Central.

## Lembretes do Fabiano (20h51 e 21h01)
- Não precisa de professora: os 8 agentes seguem só com o professor aprovado.
- Atualizar tudo junto: a Arena (mapa) e a Piscina ao vivo têm que ser **iguais**; a Piscina ao vivo mostra só a piscina (o mesmo salão, mesmas peças, cores e luz).

## O sentido da Central (não muda)
- Organizar a Arena Petrovale e entender como a empresa funciona. Quem usa: Fabiano e Jaqueline.
- Os agentes preparam e as pessoas aprovam. Jogo de equipe, sem ranking entre pessoas.
- Tudo tem versão em texto e o modo painel continua.
- Dado de aluno nunca sai da Central (regra 9). As planilhas de chamada que estão na pasta ARENA **não** são usadas, copiadas nem enviadas.
- Esta etapa é de design: não mexe em regras, dados, agentes de verdade nem no robô do Next Fit.

## O que o Fabiano já pediu sobre o visual (juntado)
1. Arena profissional, organizada e realista, sem aparência precária. Hub o mais atual possível.
2. Maquete o mais perto possível do local real, a partir das fotos dele:
   - piscina única, comprida, sem raias, tanque azul-claro, corrimão e capa térmica no carretel;
   - piso de cacos de pedra;
   - pilares e treliças azul-claros, telha ondulada com faixa translúcida;
   - poltronas de bambu com almofada cinza sob o toldo, alambrado verde-escuro;
   - parede cinza com cadeiras brancas, tatames EVA, pranchas, espaguetes e porta do vestiário;
   - bandeirolas cinza-escuro e turquesa;
   - painel luminoso com o logo verdadeiro (sem redesenhar), nas cores da empresa: azul #4A8FD0, azul-claro #8CCFF5, cinza #6B7A8C e branco.
3. O professor do Meshy está aprovado e é a base dos agentes, cada um com a cor da função e a pose de cada estado.
4. Alunos genéricos na piscina: adulto no crawl, hidroginástica, criança com prancha e bebê com boia. Sem rosto real. Os nomes aparecem só dentro da Central. Se algum não vier, fica a figura atual.
5. Os outros ambientes (recepção, vestiário, almoxarifado, escritório, sala da equipe e estúdio) entram nas salas do mapa. O que faltar é feito no Blender, no mesmo estilo.
6. O movimento é feito no Blender, de graça: rig e loops curtos. Com "reduzir movimento", só a pose parada. As animações carregam sob demanda.
7. O crédito ao Meshy (CC BY 4.0) vai no GUIA.

## Material que chegou (pasta ARENA, copiado para `C:\CentralArena\meshy\lote-1`)
- Salão da piscina: `arena-diorama`, `-v2` e `-v3` (o mais atual é o v3).
- Salas: `arena-reception`, `arena-locker-room`, `arena-storage-room`, `arena-office`, `arena-staff-room` e `arena-studio`.
- Pessoas: `staff-male` (o professor, já em uso) e `staff-female` (a professora, nova).
- Ainda não vieram: os alunos.

## Plano
1. Abrir cada GLB no Blender e ver os objetos, a escala e a orientação. Escolher a melhor versão de cada peça.
2. Montar a maquete do mapa com as salas do Meshy nos lugares de `SALAS`, na escala certa. Baixar as paredes do meio para não esconder as salas de trás, e pôr o logo verdadeiro no painel da recepção.
3. Salão da piscina: comparar o v3 do Meshy com o do Blender, que segue as fotos e a geometria da Piscina ao vivo. Usar o melhor de cada um sem perder a geometria da Piscina ao vivo.
4. Agentes: só o professor aprovado (o Fabiano disse que não precisa de professora). Mesmo esqueleto, cores, poses e loops.
5. Piscina ao vivo: deixar a Lighthouse em 90 ou mais de novo (a arte 3D derrubou para 61). Carregar a arte depois e desenhar mais leve no celular.
6. Conferir tudo: testes, typecheck, auditoria AA nas 57 combinações e Lighthouse no celular com 90 ou mais de desempenho e 100 de acessibilidade. Fazer prints da vitrine antes e depois, atualizar o GUIA, fazer push e mandar um resumo curto ao Fabiano.
7. Anotar as decisões em `prompts/decisoes.md` e o andamento em `prompts/progresso.md` a cada passo.

## Proibições (continuam)
- Nada de gastar dinheiro ou créditos sem o OK do Fabiano. Não mexer na aba do Meshy.
- Next Fit só leitura. Nada para alunos, clientes ou redes sociais.
- Sem merge na main, sem force-push e sem apagar branches, backups ou dados.
- Nunca mostrar senhas ou tokens. Fotos com pessoas reais e planilhas de chamada ficam fora do GitHub.
