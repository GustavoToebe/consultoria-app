# Overtraining — colar e importar treino e dieta, com dicionário e IA

Situação: Planejando · Onde: main · Atualizado: 21/12/2026, conferido na `origin/main` do app (20/12, `7d2f40c8b`)

## Objetivo

O Gustavo quer, no treino **e** na dieta, colar texto e também mandar um arquivo; que o texto colado passe pelo dicionário da consultoria; que item manual da dieta seja conferido contra a biblioteca; e, mais tarde, que o assistente (Over) ajude quando o texto fugir do padrão. **Parte disso já existe na main** (tabela abaixo); este plano cobre só o que falta.

## O que já existe na main (conferido em 21/12)

| Capacidade | Treino | Dieta | Mobilidade |
| --- | --- | --- | --- |
| Colar texto | Sim: "Colar treino (Docs / PDF)", `EditorDeTreino.tsx:542`, `FolhaImportarDeTexto.tsx`, `dominio/importarTreinoDeTexto.ts` | Sim: "Colar dieta", `FolhaColarDieta.tsx`, `dominio/importarDietaDeTexto.ts` (planos `colar-dieta-de-texto-11-12.md`, `contrato-importar-pdf-e-colar-11-12.md`) | Sim: `FolhaColarMobilidade.tsx` |
| Arquivo PDF | Não | "Trazer dieta de PDF" (`FolhaDietaDePdf.tsx`, `POST /ler-dieta`, regras locais, **sem IA**, PDF de formato conhecido) | Não |
| Foto, Word ou outro arquivo no editor | Não | Não | Não |
| Dicionário da consultoria no colar | Não | Não | Não |

- O dicionário (`ImportacaoApelidoConsultoria`) e a IA só existem na **importação assistida** (tela própria, `treinador/importacao/`, `ImportacaoAssistidaService`).
- Colar dieta liga o alimento à biblioteca **só quando o nome é igual a um único alimento**; o resto fica com o nome do texto e sem kcal, com o aviso "N sem vínculo com a biblioteca" (`FolhaColarDieta.tsx:91,101`).
- Item manual: botão "Item manual" em `AlimentosDaOpcao.tsx:169` (`novoItem`), selo em `LinhaDoAlimento.tsx:181`. **Sem conferência contra a biblioteca**, sem "adicionar à biblioteca" a partir do item. A folha da biblioteca (`FolhaAlimentos.tsx`) tem "Criar alimento" e "Parecido com o alimento atual" (só na troca de substituto).

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Fases | A: sem IA (dicionário, item manual, arquivo). B: com o assistente | Proposta |
| 2 | Item manual | Nunca inventa kcal nem macros: ausência é "—" | Regra do projeto |
| 3 | Biblioteca | O treinador decide se adiciona o item novo; nada entra sozinho | Proposta |
| 4 | Arquivo | Reaproveita a importação assistida (`POST /sessoes/{id}/arquivos`) e os avisos de envio ao provedor; o "Trazer dieta de PDF" atual continua para o PDF de formato conhecido | Proposta |
| 5 | Dicionário | Corrigir um termo oferece "Lembrar para as próximas vezes" (grava em `ImportacaoApelidoConsultoria`) | Proposta |
| 6 | Busca de alimento do item manual | Sem acento, pelo mesmo caminho da folha de alimentos | Regra da frente de busca |

## Passos

- [ ] A1. Dicionário no colar treino e no colar dieta: consultar o apelido da consultoria e a biblioteca (sem acento) antes de marcar "sem vínculo", e ensinar ao corrigir — commit/run: —
- [ ] A2. Item manual da dieta (e os "sem vínculo" do colar): busca na biblioteca ao digitar, sugestão "Usar este alimento", "Adicionar à biblioteca" e "Informar valores" — commit/run: —
- [ ] A3. Enviar arquivo (PDF fora do formato conhecido, foto, Word) dentro do editor de treino e de dieta, abrindo a conferência da importação assistida e gravando no rascunho do plano aberto — commit/run: —
- [ ] A4. Rodapé do modal de colar (ver A3 de `ajustes-e-acabamento-21-12.md`) — commit/run: —
- [ ] B1. Pedir ao assistente para interpretar texto fora do padrão, com aviso de Créditos de IA — depende do passo 2 de `assistente-operacional-ia.md` — commit/run: —

A1 e A2 têm regra pura em `dominio/` com teste antes da tela; o `executor` faz a regra e a API, o `executor-front` as folhas. A3 mexe na API de importação assistida (contrato): `executor`, com revisão.

## Pontos de atenção

- Leitura de arquivo por IA envia o arquivo ao provedor: respeita `IA_ENVIAR_ARQUIVO_AO_PROVEDOR` e o aviso da importação; no teste grátis fica bloqueada (PR #386).
- Dieta guarda `variacoes`, fibra e ergogênicos; o importador não pode apagá-los (mesma armadilha do plano do assistente).
- Plano publicado é imutável: tudo cai no rascunho.
- O que o Gustavo quis com "um modal aqui em baixo" (página 15) ficou ambíguo; entendi como o botão de colar também na dieta (**já existe**) e o rodapé do modal corrigido (A4).

**Aceite.** Colar uma dieta com um alimento que o dicionário conhece o liga à biblioteca; os que ficarem sem vínculo são itens manuais "para conferir", sem kcal inventada. Digitar "arroz" num item manual sugere o da biblioteca. Um termo corrigido uma vez é reconhecido na colagem seguinte. Arquivo ilegível devolve erro por arquivo sem perder o texto já colado.

## Fora do escopo

- Importar treino de outra consultoria de forma automática; leitura de exame (ver `exames-de-sangue-21-12.md`); refazer o colar dieta, que já existe.

## O que ficou para trás

- Nenhuma entrega iniciada. Não li o código do `importarDietaDeTexto.ts` por dentro: confirmar na A1 como o vínculo por nome é decidido antes de acrescentar o dicionário.
