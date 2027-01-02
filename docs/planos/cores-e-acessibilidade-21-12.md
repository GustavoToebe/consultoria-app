# Overtraining — cores dos tipos de série e modo daltônico

Situação: Planejando · Onde: main · Atualizado: 21/12/2026, conferido na `origin/main` (20/12, `7d2f40c8b`)

## Objetivo

O treinador escolhe a cor de cada tipo de série (Aquecimento, Feeder set, Working set, Back off, Top set...) e a mudança vale em todo lugar onde o tipo aparece, no app do treinador e no do aluno. E quem tem daltonismo consegue usar o app sem depender da cor.

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Onde a cor mora | No tipo de série da metodologia da consultoria (`TipoDeSerie`), para o aluno receber junto do pacote | Proposta |
| 2 | Escolha | Paleta pronta mais "Personalizada" com HEX, com trava de contraste (como `avaliarMarca`) | Proposta |
| 3 | Claro, areia e escuro | Um HEX só; o app deriva o tom legível por tema | Proposta |
| 4 | Modo daltônico | Preferência pessoal (Aparência e preferências): paleta distinguível e marcador que não é cor (letra, ícone ou forma) em selos e faixas | Gustavo (21/12) |
| 5 | Alcance | Só tipos de série. Cores de situação (sucesso, atenção, perigo) e Água não mudam | Proposta, a confirmar |

## Passos

- [ ] 1. Regra pura em `dominio/` (paleta, contraste, derivação por tema, paleta daltônica) com testes — commit/run: —
- [ ] 2. API: campo `cor` opcional em `TipoDeSerie` (`ConfiguracaoConsultoria.java:53`) com validação; migration só se a configuração não for JSON — commit/run: —
- [ ] 3. Pacote do aluno leva a cor; conferir `formatoDoPacote` (não pode virar "atualize o app") e o cache offline — commit/run: —
- [ ] 4. `corDoTipoDeSerie` passa a ler a cor do tipo e cai na paleta de hoje quando não há — commit/run: —
- [ ] 5. Tela do treinador: seletor de cor em `CartaoDoTipo.tsx` com prévia nas telas que usam — commit/run: —
- [ ] 6. Modo daltônico: preferência, paleta e marcador não-cor nos consumidores — commit/run: —

## O que já existe (conferido)

- Cor fixa por código e por papel em `app/src/dominio/corDaSerie.ts` (`COR_DO_TIPO`, `corDoTipoDeSerie`); a cor vem de `useTema().identificacao`. Não passa pela API.
- Consumidores: editor de treino (`TabelaDeBlocos`, `ResumoDaSessao`, `LinhasDaSerie`, `EditorSeries`, `FolhaUsarReceita`, `PreviaDaReceita`), dieta (`CartaoRefeicao`), marca (`CartaoMetodologia`, `FolhaDoCatalogo`, `CartaoDoTipo`), `ui/pinturaDaSerie`, `ui/CamadaDaSerie`, `aluno/serieDoAluno.ts`.
- **O seletor de cor livre já existe na main:** `ui/BotaoCorPersonalizada` (usado pela Marca em `FormMarca.tsx`, com validação `#RRGGBB`, e pelas Tags em `CoresDaTag.tsx`, com os 10 atalhos mais "Personalizada"). O passo 5 reusa esse componente e a trava de contraste da marca (`avaliarMarca`), sem criar seletor novo.
- Preferências já têm `corDasSeries: 'TIPO' | 'ACAO'` e `corDeAcaoPersonalizada` (HEX só para a cor de ação, em `dominio/preferencias.ts`). A cor por tipo configurada pelo treinador convive com isso: vale quando `corDasSeries = 'TIPO'`.
- Não existe preferência de daltonismo (nenhum hit na main). O plano antigo `cores-por-tipo-de-serie.md` (03/11) deixou selo de texto e cor fixa. A regra "cor nunca é a única informação" existe no código, mas não como modo.

**Aceite.** Mudar a cor do Working set no treinador muda a faixa no editor, no resumo e no cartão do aluno após sincronizar, offline também. Cor que não passa no contraste é recusada com o motivo. Com o modo daltônico ligado, nenhum selo de tipo depende só da cor. Sem cor definida, nada muda.

## Fora do escopo

- Tema novo, trocar paleta da marca, cores de situação.

## O que ficou para trás

- Passos 1 a 6 entraram na `main` pelo PR #426 (21/12; `4d5567081` e `917cb2ec7`); as caixas acima não foram marcadas na época.
- **22/12, chave desligada até a OTA** (branch `cor-serie-22-12`): o app instalado antes do #426 recusa `cor` no pacote e descarta o plano offline. O seletor fica escondido (`COR_DO_TIPO_LIGADA`, `app/src/dominio/coresDeSerie.ts`) e a API não manda `cor` ao aluno (`COR_DO_TIPO_NO_ALUNO`, `AlunoAppService`). Falta (Gustavo): publicar a OTA da `main` (comando em `docs/regras/app-testes-e-build.md`, `preview` antes de `production`; a linha leva `EXPO_PUBLIC_API_URL`), conferir que os APKs dos alunos a recebem (`runtimeVersion` por fingerprint: APK de fingerprint antigo precisa de APK novo) e só então ligar as duas chaves juntas.
- **01/01, ligada** (item 16 do plano único de 31/12): `COR_DO_TIPO_LIGADA` e `COR_DO_TIPO_NO_ALUNO` em `true`; os alunos usam o app pelo navegador, sem instalado antigo para proteger.
