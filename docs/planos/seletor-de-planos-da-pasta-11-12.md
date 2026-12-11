# Seletor de planos da pasta nos editores do aluno (11/12)

Situação: Em andamento · Onde: branch front/seletor-de-planos-da-pasta (base origin/main 66e047e3, estado local sem commit) · Atualizado: 11/12/2026

## Objetivo
Trocar entre o Treino, a Dieta e a Mobilidade da MESMA pasta direto no cabeçalho do editor, sem voltar à Folha da pasta.
É só navegação: nenhuma regra nem dado muda. Junto vai a correção da Configuração do plano: Objetivo e Orientações até a
borda direita do cartão.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Onde fica | Controle segmentado "Treino · Dieta · Mobilidade" no meio do vão entre o título e as ações (slot `meio` do `ui/Cabecalho`), só quando o título inteiro (sem quebrar), o seletor e as ações cabem; senão, linha própria logo abaixo do título (medido: 1280 e 1920 com o menu aberto descem, porque as ações com rótulo já enchem a linha; 2560 fica na linha). No celular (< 768), primeira linha da barra do editor, com as opções dividindo a largura | Gustavo (pedido de 11/12); o encaixe é do front |
| D2 | Selo de cada opção | O mesmo da linha do plano na Folha da pasta (`linhaDoPlano`), mais "Não criado" (neutro) | Gustavo |
| D3 | Vários planos do mesmo tipo | A opção abre um menu com os planos (título + selo), o aberto marcado | Gustavo |
| D4 | Nenhum plano do tipo | Menu com "Criar … nesta pasta", que abre a mesma folha do "Nova …" da Folha da pasta (`FolhaNovoPlano`) | Gustavo |
| D5 | Alteração não salva ao trocar | O editor não salva sozinho: painel "Salvar e trocar / Descartar / Cancelar". Criar segue a confirmação de sempre da folha ("Sair sem salvar?") | Gustavo; criar = "mesma confirmação" |
| D6 | Endereço | Sempre `rotaDoEditor(tipo, id)` (`treinador/CartaoPlanos.tsx`), a função única; troca por `router.replace` (mesma aba, sem empilhar editores) | front, pedido do coordenador (rotas `/:id` → `/:id/editar` em outra frente) |
| D7 | Acesso | A regra de hoje: tipo que a pessoa não lê não aparece; quem só lê abre o editor como hoje (o "Ver" da Folha) | coordenador (modo somente leitura ainda não está na main) |
| D8 | Regra | Pura em `dominio/seletorDePlanosDaPasta.ts`, com jest | AGENTS.md |
| D9 | Configuração do plano | O teto de 2.400 px dos campos do treino saiu (era a faixa vazia em 3440); dieta e mobilidade já iam à borda, conferido no e2e | front |

## Passos
- [x] 1. Regra pura e teste (`dominio/seletorDePlanosDaPasta.ts`) — commit/run: —
- [x] 2. Configuração do treino sem teto de largura — commit/run: —
- [x] 3. Peça `treinador/plano/SeletorDePlanosDaPasta.tsx`, slot `meio` no `ui/Cabecalho`, encaixe no `TopoDoPlano` e no `TopoDoTreino` — commit/run: —
- [x] 4. e2e `app/e2e/seletor-de-planos-da-pasta.spec.ts` e mocks das listas nas fixtures dos editores — commit/run: —
- [x] 5. tsc, lint, jest; e2e novo, dos três editores, da Folha da pasta e o teste-guarda nas 5 resoluções — commit/run: — (local, 11/12, base 66e047e3 sem commit: tsc limpo; `npm run lint` 0 erros; jest 10 suítes/1934; e2e novo 27/27; teste-guarda "Plano · " 25/25 duas vezes; as 55 specs existentes dos três editores, da Folha da pasta e vizinhas, todas inteiras: sem falha nova (as 10 que falham também falham na base, abaixo); a fixture de `liberacao-de-plano.spec.ts` ganhou a lista `planos-dieta`)

## Fora do escopo
- Modo somente leitura (outra frente): quando chegar, só `rotaDoEditor` muda.
- Caminhos de editor escritos à mão fora da função única: `dominio/importacaoAssistida.ts` e `dominio/objetoDaAuditoria.ts` (avisar a frente das rotas).

## O que ficou para trás
- Falhas que já existem na base 66e047e3 (mesmo resultado num build da base): `dieta-de-pdf.spec.ts` (4; espera o título "Refeições (2)", que virou "Refeições" + selo) e `editor-modo-simples.spec.ts:141, 224, 893, 918` (6). Fora desta frente.
- Temas claro, escuro e areia não vistos renderizados (só tokens; pares já medidos do segmento e do `Selo`).
