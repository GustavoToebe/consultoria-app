# Cartão do treino com a foto do aluno

Situação: Em andamento (falta conferir em aparelho) · Onde: branch `claude/optimistic-hypatia-ffjuh0` · Atualizado: 21/12/2026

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
| D2 | Modelos com foto | Dois: "Foto com exercícios" (novo) e "Com foto" (o atual, só números) | Gustavo, 21/12 (aprovou o plano) |
| D3 | Onde escolher | Botão "Usar minha foto" abaixo do carrossel; com foto, "Trocar foto", "Ajustar" e "Tirar foto do cartão" | Gustavo, 21/12 (aprovou o plano) |
| D4 | Privacidade | Foto escolhida aqui fica só na memória da tela: não vai ao servidor nem ao treinador, e não entra nas mídias do treino. Sair da tela a descarta | Gustavo, 21/12 (aprovou o plano) |
| D5 | Abertura | O cartão continua abrindo num modelo sem foto; escolher uma foto pelo botão leva ao "Foto com exercícios" | Gustavo, 21/12 (aprovou o plano) |
| D6 | Outras pessoas na foto | Oferecer o "Cobrir área" que já existe; nada automático | Gustavo, 21/12 (aprovou o plano) |
| D7 | Câmera no navegador | O botão "Câmera" aparece também na web do celular e do tablet (`aluno/cartao/aparelhoComCamera`, abre com `capture`); no computador, não | Gustavo, 21/12 |
| D8 | Layouts do cartão (substitui D2 e o "Desenho" abaixo) | Quatro, copiados da referência aprovada: Clássico, Lista do treino, Melhores séries e Semana; a cor ou a foto de fundo é escolha à parte; último layout lembrado no aparelho | Gustavo, 21/12 |

## Desenho antigo (9:16, 1080 × 1920; valeu até os quatro layouts)
- Topo em 190: logo de 144 e nome. A faixa de cima fica livre para o cabeçalho do Instagram.
- Foto cobrindo o cartão, com degradê forte só no topo e no bloco de baixo; o meio fica claro para a pessoa aparecer.
- "Foto com exercícios": o bloco começa perto de 1020 (rótulo, título 96, subtítulo), lista compacta a partir de 1256
  (nome 38, tipos 30, passo 92, cabem 5 exercícios), números em 1742 e "via Overtraining" em 1856.
- Mais de 5 exercícios, ou tipos que quebram linha: "+ N exercícios", como na lista atual; o bloco não sobe sobre o rosto.
- 4:5: menos altura, então cabem menos exercícios (3, a medir); o resto vira "+ N exercícios".
- Contraste: texto branco ≥ 4,5:1 até sobre foto toda branca, conferido em teste. Na prévia o degradê foi ajustado a uma foto
  escura; o começo do bloco (rótulo e título) precisa de mais preto que ela.

## Passos
Só app, sem API nem migration. Sem módulo nativo novo: usa `expo-image-picker` e `expo-image-manipulator`, que já estão no app,
então deve ir por OTA (conferir a `Runtime version` antes de publicar).

- [x] 1. Regra pura em `dominio/cartaoDoTreino.ts`: modelo `fotoLista`, arranjo e lista compacta próprios, degradê dele e margem
  segura do topo nos modelos 9:16. Testes: contraste, corte, 1, 5, 6 e 12 exercícios, nas duas proporções. — no PR desta branch
- [x] 2. Desenho em `aluno/CartaoDoTreino.tsx`, com o rótulo do leitor de tela dizendo os exercícios mostrados. — no PR desta branch
- [x] 3. Escolha da foto em `concluido.tsx`: `escolherFoto` (galeria; câmera no celular), convertida em data URI como em
  `fotoDoCartao.ts`; vale sobre a foto do treino. Funciona sem internet. — no PR desta branch
- [x] 4. Ajuste de posição e zoom: conta de `dominio/enquadramento.ts` com o quadro do cartão, reaproveitando a folha de ajuste.
  A `FolhaAjustarFoto` usa a própria foto como quadro, então precisa aceitar um quadro de fora. O ajuste vale para 9:16 e 4:5
  (`limitarEmTodos`). Inclui "Cobrir área". — no PR desta branch
- [x] 5. "Publicar na comunidade": os dois modelos com foto seguem a regra atual de não anexar o cartão sozinho
  (`cartaoComFoto`); trocar as comparações `modelo === 'foto'` por uma função só. — no PR desta branch
- [x] 6. Texto da tela, Ajuda, guias em PDF e `AGENTS.md`. Sem novidade do painel: 2 pontos na regra (só `app/src`). — no PR desta branch
- [x] 7. E2e no `aluno-comemoracao-e-cartao.spec.ts` (escolher, ajustar, cobrir, trocar, tirar, PNG baixado; 390 e 1280). — no PR desta branch
- [x] 7b. Quatro layouts (D8): `dominio/layoutsDoCartao.ts`, `aluno/CartaoDoTreino.tsx`, `aluno/cartao/blocosDoCartao.tsx` e `EscolhaDeLayout.tsx`;
  jest e e2e `aluno-comemoracao-e-cartao` (imagem baixada igual à prévia). — branch `cartoes-layouts-21-12`
- [x] 8. Teste num Android e num iPhone: PNG do "Baixar" e do Stories com foto grande (`toDataURL`), câmera e "Ajustar". — testado e aprovado pelo Gustavo em 23/12/2026
- [ ] 9. OTA para o app instalado (`eas update`, canal `preview` e depois `production`; login do EAS é do Gustavo). — commit/run: —

## Fora do escopo
- Abrir direto no editor do Instagram: depende do App ID da Meta (hoje abre o compartilhar do sistema).
- Recortar a pessoa do fundo, filtros e desfoque automático de rostos.

## O que ficou para trás
- Na referência a logo fica a 24 do topo (72 px em 1080), então o cabeçalho do Instagram volta a cobri-la no Stories. Descer é mudar
  `TOPO` em `aluno/CartaoDoTreino.tsx`; falta o Gustavo decidir.
- O "Ajustar" recorta para o formato aberto; no outro formato vale o centro desse recorte (dá para ajustar de novo).
- Os textos de permissão de câmera e galeria do `app.json` só citam atualização e treino: mudar pede APK novo (muda o fingerprint).
- `e2e/bom-trabalho.spec.ts` (390 e 1280) já falha na `main`: espera "Duração: 45 min" e a tela mostra "—".
