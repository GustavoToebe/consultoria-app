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

- [x] A1. Dicionário no colar treino e no colar dieta: consultar o apelido da consultoria e a biblioteca (sem acento) antes de marcar "sem vínculo", e ensinar ao corrigir — feito no commit fcf9d3396 (local, branch `colar-importar-21-12`); run da CI: pendente
- [x] A2. Item manual da dieta (e os "sem vínculo" do colar): busca na biblioteca ao digitar, sugestão "Usar este alimento", "Adicionar à biblioteca" e "Informar valores" — feito no commit 48e9ceb44 (local; "Salvar na biblioteca" e "Informar valores" já existiam e ficaram); run da CI: pendente
- [ ] A3. Enviar arquivo (PDF fora do formato conhecido, foto, Word) dentro do editor de treino e de dieta, abrindo a conferência da importação assistida e gravando no rascunho do plano aberto — feito no commit 92f9c32cc (local; sem a conferência completa da importação: folha própria com resumo, sem rota nova); run da CI: pendente
- [x] A4. Rodapé do modal de colar (ver A3 de `ajustes-e-acabamento-21-12.md`) — conferido em 22/12 sem mudança de código: defeito não reproduzido em 390 e 1280 px; spec `rodape-da-folha-21-12`, commit pendente
- [x] B1. Pedir ao assistente para interpretar texto fora do padrão, com aviso de Créditos de IA (treino e dieta): `POST /agente/interpretar-texto`, botão no "Trazer pronto" — feito em 22/12 na branch `colar-ia-22-12` — commit/run: —

A1 e A2 têm regra pura em `dominio/` com teste antes da tela; o `executor` faz a regra e a API, o `executor-front` as folhas. A3 mexe na API de importação assistida (contrato): `executor`, com revisão.

## Pontos de atenção

- Leitura de arquivo por IA envia o arquivo ao provedor: respeita `IA_ENVIAR_ARQUIVO_AO_PROVEDOR` e o aviso da importação; no teste grátis fica bloqueada (PR #386).
- Dieta guarda `variacoes`, fibra e ergogênicos; o importador não pode apagá-los (mesma armadilha do plano do assistente).
- Plano publicado é imutável: tudo cai no rascunho.
- O que o Gustavo quis com "um modal aqui em baixo" (página 15) ficou ambíguo; entendi como o botão de colar também na dieta (**já existe**) e o rodapé do modal corrigido (A4).

**Aceite.** Colar uma dieta com um alimento que o dicionário conhece o liga à biblioteca; os que ficarem sem vínculo são itens manuais "para conferir", sem kcal inventada. Digitar "arroz" num item manual sugere o da biblioteca. Um termo corrigido uma vez é reconhecido na colagem seguinte. Arquivo ilegível devolve erro por arquivo sem perder o texto já colado.

## B1: o que foi decidido (22/12, a confirmar)

- O botão aparece quando o leitor do app não acha nada no texto, ou deixa trechos sem entender (linha ignorada, exercício sem séries, alimento sem quantidade); só o toque envia.
- Cobra pelos créditos do assistente, com o mesmo limite de uso. Falha do provedor não custa; resposta paga que não serviu custa (regra da conversa) e a mensagem diz quanto.
- Fechado no teste grátis, como as demais leituras por IA da importação. Pede `AGENTE_USAR` e a edição do modelo, do treino ou da dieta.
- O texto vai sem CPF, e-mail, telefone e CEP (`RedatorLgpdImportacao`); nomes ficam, e a tela pede para tirar. A biblioteca não vai ao provedor: o app liga pelo nome e pelo dicionário.
- Mobilidade ficou de fora (o formato da IA não tem mobilidade).

## Fora do escopo

- Importar treino de outra consultoria de forma automática; leitura de exame (ver `exames-de-sangue-21-12.md`); refazer o colar dieta, que já existe.

## O que ficou para trás

- A1 conferida (21/12): `importarDietaDeTexto.lerDietaDeTexto` decidia o vínculo **só pelo nome**: `chaveDoAlimento` (sem acento, caixa, pontuação nem "s" do plural) igual ao de **um único** alimento da biblioteca (tenta também o nome sem o que vem entre parênteses); dois alimentos com a mesma chave = nenhum; nenhum dicionário era consultado; o que não ligava virava item manual (`manual: true`) com o nome do texto e sem kcal; a kcal escrita no texto nunca é usada. O leitor de treino (`acharNaBiblioteca`) é equivalente (nome igual, senão o único exercício que contém todas as palavras).
- Feito (A1): o dicionário é o `ImportacaoApelidoConsultoria` que já existia (nenhuma migration): `dominio/dicionarioDoColar` resolve os apelidos para itens da biblioteca e os dois leitores o consultam **antes** do nome igual; "Corrigir" liga na hora e "Lembrar para as próximas vezes" manda `POST /importacoes/assistidas/apelidos` (rota nova, `PERM_ALUNO_ALTERAR`). Limite: item escolhido da TACO em "Corrigir" vale só para aquela colagem (o dicionário só aponta para a biblioteca da consultoria).
- Feito (A3): sem rota nova de escrita; o editor lê o arquivo por uma sessão descartável da importação assistida e a cancela sempre. Arquivo com mais de uma pessoa é recusado (não escolhe uma às cegas). Pede `ALUNO_ALTERAR` por causa das rotas de sessão (decisão do Gustavo se vale abrir uma rota própria de leitura sem sessão).
- A4 conferida em 22/12: o defeito não se reproduz nas folhas de colar e a `ui/Folha` não mudou (resultado no A3 de `ajustes-e-acabamento-21-12.md`).
