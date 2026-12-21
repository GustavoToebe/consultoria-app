# Cartão do treino com a foto do aluno

Situação: Planejando · Onde: branch `claude/optimistic-hypatia-ffjuh0` · Atualizado: 21/12/2026

## Objetivo
Na tela "Mandou bem!", o aluno põe uma foto dele (a do espelho, por exemplo) de fundo do cartão, com tudo o que o modelo
"Lista de exercícios" mostra: consultoria, número do treino, exercícios com as séries por tipo, Duração, Volume e Séries.

## Como está hoje
- O modelo "Com foto" existe, mas só aparece se a foto foi anexada antes, no "Salvar treino" (`modelosDisponiveis(!!dados.foto)`
  em `concluido.tsx`). Sem ela o carrossel mostra "1 de 4" e nada diz que dá para usar foto. Na tela do cartão não há como escolher.
- Ele mostra só o título e os números; a lista de exercícios só existe no fundo escuro (`modelo === 'lista'`).
- A foto é cortada pelo centro (`xMidYMid slice`), sem ajuste de posição ou zoom.
- No Stories, a logo fica a 80 px do topo e o cabeçalho do Instagram (foto e nome do perfil) cobre a logo. Vale para todos os
  modelos 9:16 (visto num Stories publicado em 21/12).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Foto do aluno de fundo com as informações do cartão | Sim | Gustavo, 21/12 |
| D2 | Modelos com foto | Dois: "Foto com exercícios" (novo) e "Com foto" (o atual, só números) | Proposta, a confirmar |
| D3 | Onde escolher | Botão "Usar minha foto" abaixo do carrossel; com foto, "Trocar foto", "Ajustar" e "Tirar foto do cartão" | Proposta, a confirmar |
| D4 | Privacidade | Foto escolhida aqui fica só na memória da tela: não vai ao servidor nem ao treinador, e não entra nas mídias do treino. Sair da tela a descarta | Proposta, a confirmar |
| D5 | Abertura | O cartão continua abrindo num modelo sem foto; escolher uma foto pelo botão leva ao "Foto com exercícios" | Proposta, a confirmar |
| D6 | Outras pessoas na foto | Oferecer o "Cobrir área" que já existe; nada automático | Proposta, a confirmar |

## Desenho (9:16, 1080 × 1920)
- Topo em 230: logo de 124 e nome. A faixa de cima fica livre para o cabeçalho do Instagram.
- Foto cobrindo o cartão, com degradê forte só no topo e no bloco de baixo; o meio fica claro para a pessoa aparecer.
- "Foto com exercícios": o bloco começa perto de 1020 (rótulo, título 96, subtítulo), lista compacta a partir de 1256
  (nome 37, tipos 29, passo 90, cabem 5 exercícios), números em 1742 e "via Overtraining" em 1856.
- Mais de 5 exercícios, ou tipos que quebram linha: "+ N exercícios", como na lista atual; o bloco não sobe sobre o rosto.
- 4:5: menos altura, então cabem menos exercícios (3, a medir); o resto vira "+ N exercícios".
- Contraste: texto branco ≥ 4,5:1 até sobre foto toda branca, conferido em teste. Na prévia o degradê foi ajustado a uma foto
  escura; o começo do bloco (rótulo e título) precisa de mais preto que ela.

## Passos
Só app, sem API nem migration. Sem módulo nativo novo: usa `expo-image-picker` e `expo-image-manipulator`, que já estão no app,
então deve ir por OTA (conferir a `Runtime version` antes de publicar).

- [ ] 1. Regra pura em `dominio/cartaoDoTreino.ts`: modelo `fotoLista`, arranjo e lista compacta próprios, degradê dele e margem
  segura do topo nos modelos 9:16. Testes: contraste, corte, 1, 5, 6 e 12 exercícios, nas duas proporções. — commit/run: —
- [ ] 2. Desenho em `aluno/CartaoDoTreino.tsx`, com o rótulo do leitor de tela dizendo os exercícios mostrados. — commit/run: —
- [ ] 3. Escolha da foto em `concluido.tsx`: `escolherFoto` (galeria; câmera no celular), convertida em data URI como em
  `fotoDoCartao.ts`; vale sobre a foto do treino. Funciona sem internet. — commit/run: —
- [ ] 4. Ajuste de posição e zoom: conta de `dominio/enquadramento.ts` com o quadro do cartão, reaproveitando a folha de ajuste.
  A `FolhaAjustarFoto` usa a própria foto como quadro, então precisa aceitar um quadro de fora. O ajuste vale para 9:16 e 4:5
  (`limitarEmTodos`). Inclui "Cobrir área". — commit/run: —
- [ ] 5. "Publicar na comunidade": os dois modelos com foto seguem a regra atual de não anexar o cartão sozinho
  (`cartaoComFoto`); trocar as comparações `modelo === 'foto'` por uma função só. — commit/run: —
- [ ] 6. Texto da tela, Ajuda (`ajuda/conteudo.ts`) e guias em PDF; `AGENTS.md` (item "Mandou bem!"); novidade em `app/novidades/`. — commit/run: —
- [ ] 7. E2e no `aluno-comemoracao-e-cartao.spec.ts` (escolher, trocar, tirar, baixar; 390 e 1280) com foto fictícia, e teste num
  Android: PNG do "Baixar" e do Stories com a foto (`toDataURL` com imagem grande). — commit/run: —

## Fora do escopo
- Abrir direto no editor do Instagram: depende do App ID da Meta (hoje abre o compartilhar do sistema).
- Recortar a pessoa do fundo, filtros e desfoque automático de rostos.

## O que ficou para trás
- Nada ainda.
