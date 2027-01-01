# Natal, Ano Novo e modo claro no carregamento e na entrada

Situação: Em andamento · Onde: branch `carregamento-natal-ano-novo-23-12` · Atualizado: 23/12/2026

## Objetivo
A abertura, o carregamento e as telas de entrada ganham o tema do Natal e do Ano Novo, e a abertura passa a nascer no claro ou
no escuro da pessoa (antes era sempre escura). O ícone da aba do navegador acompanha a festa só depois do login (desde 29/12: o Google lê o ícone das telas públicas, pede endereço estável e não aceita SVG). Referência: canvas "Overtraining
— telas de carregamento", aprovado pelo Gustavo em 23/12.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Natal | da publicação até 27/12/2026 | Gustavo |
| 2 | Ano Novo | de 28/12/2026 a 04/01/2027; no dia 05/01 volta ao normal | Gustavo |
| 3 | Vale todo ano (01/01/2027), de 01/12 a 04/01; o ano dos textos é o que começa | `festaDoInstante`, `anoDaVirada` | Gustavo |
| 4 | O dia é o de Brasília, decidido quando o app abre, sem rede | `festaDoInstante` | Claude |
| 5 | Vale para aluno, treinador e equipe, em todas as consultorias; a marca e a cor da consultoria não mudam | | Claude |
| 6 | Claro ou escuro da abertura: o que o app usou por último neste aparelho (`treinos:abertura:modo`); sem ele, o do aparelho | `abertura/visual.ts`, `TemaProvider` | Gustavo (seguir o tema) |
| 7 | Nas festas a abertura é uma só, a do Empilhar, com o gorro ou o chapéu; o sorteio segue contando | `abertura-inicial.js`, `AberturaDoApp` | Claude |
| 8 | Android: as barras da abertura nativa continuam escuras e sem gorro (mudar exige APK) | `app.json` | — |

## Onde mora
- Datas, cores, textos e formas: `app/src/abertura/festas.ts`. O `festas.test.ts` confere o HTML e roda o `abertura-tema.js`.
- Web: `public/abertura-tema.js` (no `<head>`, antes da primeira pintura) põe `data-modo` e `data-festa`; o desenho é CSS e SVG
  no `public/index.html` (variáveis `--ab-*` e `--fe-*`; `.sn`, `.fn` e `.fa` = sempre, Natal e Ano Novo).
- Celular e telas de entrada: `ui/EnfeitesDaFesta` (na entrada, por `ui/FundoDaEntrada` e `ui/TelaPublica`).
- Over: `ChapeuDoOver` em `treinador/agente/SimboloDoOver.tsx`, a partir de 28 px (a fala, de 20 px, se repete e fica sem). Usa
  `useFestaAgora`, que confere a data de novo quando a pessoa volta à aba ou ao app: o balão fica dias aberto sem remontar.
- Ícone da aba: `public/favicon-natal.svg` e `public/favicon-ano-novo.svg`.

## Passos
- [x] 1. Web: modo claro, Natal e Ano Novo no HTML da abertura e ícone da aba
- [x] 2. Celular: os mesmos temas no porte RN
- [x] 3. Telas de entrada
- [x] 4. Gorro e chapéu no símbolo do Over (balão, topo da conversa, saudação e ícone ao lado do sino), nas mesmas datas
- [ ] 5. Publicar a OTA do Android (Gustavo)

## Fora do escopo
- Ícone do app instalado (iPhone e Android): só muda reinstalando ou com APK.

## O que ficou para trás
- O `index.html` foi desenhado com "2027"; nas outras viradas o `abertura-tema.js` troca os anos depois de ler o documento.
