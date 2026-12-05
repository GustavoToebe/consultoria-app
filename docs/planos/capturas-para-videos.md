# Capturas para vídeos (rodada 2)

Situação: Em revisão (PR aberto, sem merge, sem deploy) · Onde: branch `capturas-para-videos` · Atualizado: 04/12/2026

## Objetivo
Sequências de quadros (um print por passo, mesma posição entre quadros, `fluxo.json` com toque e foco medidos pelo `boundingBox()`) para montar, fora do repositório, um vídeo de demonstração e um vídeo curto vertical por funcionalidade. Substitui os prints do app do aluno da rodada 1, desatualizados pelos PRs #147, #148 e #149. Roteiro de origem: `roteiro-capturas-videos.md` (do Gustavo, fora do repositório).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Só `app/e2e/marketing/` muda (seed, scripts, gravador); nada de código do produto; defeito do app vai ao relatório com o passo para reproduzir | Roteiro | Gustavo |
| 2 | API simulada por `page.route` (como na rodada 1), com estado em memória (`videos/estado.ts`) quando o POST precisa mudar o GET seguinte | Reaproveita a rodada 1 | Claude, 04/12 |
| 3 | Fluxo com duas janelas (P11, P12, D02 item 7, M01): `viewport` do fluxo é o do primeiro quadro e cada quadro de outra janela leva `viewport` próprio no `fluxo.json`; segunda janela = outra página em outro contexto (escala própria) | Escolha minha | Claude, 04/12 |
| 4 | Coerência do D01: o estado final do treino, da dieta e da mobilidade do Lucas é um só (`CONTEUDO_TREINO`, `CONTEUDO_DIETA`, `CONTEUDO_MOBILIDADE` de `fatia-01-treino-dieta.ts`, agora exportados); os fluxos do painel terminam nele e os do aluno o leem | Conselho do advisor | Claude, 04/12 |
| 5 | Cada grupo de fluxos tem seu arquivo `videos/<grupo>.marketing.ts` e roda com `E2E_PORTA`, `TEMP` e `CI=1` próprios sobre um build web único (`dist-e2e-videos`) | Evita servidor órfão e build repetido | Claude, 04/12 |
| 6 | Lote 4 (Android): sem `adb`, emulador nem Android SDK nesta máquina; não se simula | Roteiro | Gustavo |
| 7 | Lote 5: P06b, D02b e P15b são pastas à parte (não substituem P06, D02 e P15); P15b é um ramo do P15 (troca de fonte em vez de troca de logo) e o P06b grava o PDF pelo mesmo caminho do P17 | Roteiro do complemento | Claude, 04/12 |
| 8 | P20: a 1920 px escolher um modelo na galeria abre o editor "Personalizar documentos" (só em janela estreita há o painel "Usar o modelo X?" que grava); os quadros 02 a 06 mostram o editor com cada modelo, sem salvar | Comportamento do produto (`galeria/regras.ts`, `modoDaEscolha`) | Claude, 04/12 |

## Passos
- [x] 1. Worktree `consultoria-app-capturas-videos` a partir da `origin/main` (7fe15d74), `npm ci`, scripts da rodada 1 copiados (eles estavam sem commit no checkout principal), dois erros de tipo da `fatia-03` consertados (`Lembretes`, `CartoesDoPainel`) — commit: —
- [x] 2. Gravador de quadros (`videos/gravador-fluxo.ts`), estado em memória e config própria (`playwright.videos.config.ts`), testado em fumaça — commit: —
- [x] 3. Lote 0: D01 (58 quadros, montado por `montar-d01.mjs`) e D02 (10 quadros); descrição do modo em `capturas/videos/.notas/D02.md` — commit: ver o PR
- [x] 4. Lote 1: P01, P03, P06, P09, P11, P13, P14, P15, P16 e A02 (P01 sem o quadro de carga em %, ver notas) — commit: ver o PR
- [x] 5. Lote 2: A01, A03 a A11 e A13; A12 não existe na web, vai ao Lote 4; A05 e A08 sem os quadros que a tela não tem — commit: ver o PR
- [x] 6. Lote 3: P02, P04, P05, P07, P08, P10, P12, P17, P18, P19 (3 telas) e M01 — commit: ver o PR
- [x] 7. Lote 4 (Android): não feito, sem `adb`, emulador nem aparelho; registrado no relatório
- [x] 8. Verificação: `validar-videos.mjs` 36 pastas e 280 quadros sem erro (dimensões, JSON, número de quadros, varredura de dado real), `tsc` e `eslint` de `e2e/marketing` limpos; `INDEX.md` e `RELATORIO.md` gerados em `capturas/videos/` (a pasta `capturas/` é ignorada pelo git, como na rodada 1)
- [x] 9. Lote 5, complemento de 04/12: P06b (lista de compras, 8 quadros: 5 do painel, 2 páginas do PDF e 1 do celular), D02b (escolha do modo, 3 quadros) e P15b (fonte do nome, 2 quadros, com o logo removido antes do quadro 01); `validar-videos.mjs` 39 pastas e 293 quadros sem erro; ids próprios no gerador de índice (`IDS_PROPRIOS`) para não colidir com P06, D02 e P15 — commit: ver o PR
- [x] 10. Lote 6, complemento 2 de 04/12: P20 (Documentos PDF, 30 quadros: 20 da tela do painel, 6 PDFs de exemplo, 1 exemplo personalizado e o treino do Lucas em Clássico, Marcante e Elegante); `validar-videos.mjs` 40 pastas e 323 quadros sem erro; seções extras do P20 no RELATORIO (`SECOES_EXTRAS` do gerador) — commit: ver o PR

## Fora do escopo
- Montagem dos vídeos, publicação em rede social, qualquer envio para fora da máquina.

## O que ficou para trás
- A12 e N01 a N05 (Android): ver o item 7.
- Quadros do roteiro que a tela não oferece: P01 (carga em %), A05 (refeição marcada), A08 (registrar peso), P09 (aviso na lista de alunos); em `capturas/videos/RELATORIO.md`.
- Defeitos do app vistos, sem correção (passo para reproduzir no relatório): código cru da série em Registros e cargas (A10), títulos sobrepostos em Por divisão a 390 px (A10), "Equipamentos para hoje" em outro dia (A04), formulário de Lembretes que sobe a página ao salvar (P13), aviso de desfazer longo cobrindo a primeira fileira (P04), tipo `ResultadoDoConvite.nome` sem nulo.
- Lote 5: o selo "Prévia" da folha "Lista de compras" é fixo no produto (a lista sai do que está na tela), então os quadros usam a dieta já salva e publicada e a nota do P06b explica o selo. Dúvida de texto, sem correção: o PDF baixado no editor diz "(prévia, não publicada)" mesmo com a dieta publicada e sem alteração; pode confundir quem enviar esse PDF ao aluno. O `fluxo.json` guarda um toque por quadro, então o toque em "Opção B" entre os quadros 3 e 4 do P06b só está descrito na nota.
- Lote 6: o modelo vale em treino, dieta, mobilidade, lista de compras, cargas e avaliação física; contrato e termos saem sempre no visual Clássico (`pdfContrato.ts`, `pdfTermos.ts`). Quadros 02 a 06 do P20 mostram o editor, não a galeria (decisão 8); o rodapé "Documento de exemplo para visualizar o tema. Nenhum dado é real." fica fora da 1ª página dos PDFs de exemplo; quadros extras de apoio (09, 10, 13, 18 e 27) podem ser descartados na edição.
- Nomes das consultorias fictícias do M01 (Cobalto, Ametista) não conferidos contra marcas reais.
