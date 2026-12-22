# Agenda: uso rápido

Situação: Em andamento · Onde: branch `agenda-etapa3-22-12` · Atualizado: 22/12/2026

## Objetivo
Marcar, mudar e achar um compromisso sem sair da grade: criação rápida no horário vazio, arrastar e esticar, ações no balão, Lista contínua, busca, aviso de conflito e atalhos. Etapa 3 do pedido da Agenda (a 2 está em `agenda-visual-22-12.md`; a 4 tem frente própria).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| R1 | Atualização na grade | Não se arrasta: a data é o prazo do aluno. "Adiar" não existe no app do treinador; o balão explica que o aluno usa "Vou atrasar" | Gustavo (pedido); o texto é da execução |
| R2 | Conflito | Só avisa. A API responde 409 `HORARIO_OCUPADO` até vir `aceitarConflito: true`; a tela manda quando o aviso já estava à vista ou depois do 409 ("Salvar mesmo assim"). Reabrir um cancelado continua exigindo o horário livre | Pedido; o reabrir é da execução |
| R3 | "Avisar o aluno da mudança?" | Antes de gravar o arraste. "Avisar" usa a notificação de remarcado que já existe; "Não avisar" manda `avisarAluno: false`. Horário que já passou nunca avisa | Pedido |
| R4 | Escopo ao arrastar uma série | Mudou o dia: só este. Mudou só a hora ou a duração: os três | Regra que a API já tinha |
| R5 | "Desfazer" | No "Só este" e no evento avulso. Em "Este e os próximos" e "Todos", não: cada ocorrência tinha a sua hora | Execução |
| R6 | Excluir compromisso | Só depois de cancelado (`DELETE`, 409 `COMPROMISSO_NAO_CANCELADO`): cancelar avisa o aluno e guarda o histórico | Execução |
| R7 | Tipo | `CONSULTA`, `RETORNO`, `AVALIACAO`, `OUTRO`; os antigos ficam `OUTRO` e aparecem como "Compromisso"; o novo nasce Consulta. Só a equipe vê | Pedido; o padrão é da execução |
| R8 | Arraste no toque | Não há: com o dedo, arrastar rola. No celular e pelo teclado, "Editar" | Execução |
| R9 | Texto da busca | Não vai para o endereço nem para log: pode ser o nome de um aluno. Alcança 182 dias antes e depois de hoje | Execução |

## Passos
- [x] 1. API: tipo (V210 provisória), aviso opcional, conflito aceito, busca e exclusão do cancelado — commit/run: —
- [x] 2. App: criação rápida, arraste, balão, escopos, Lista, busca, conflito, atalhos e janela Criar — commit/run: —

## Fora do escopo
- Arrastar no Mês: a célula abre o Dia e não tem hora.
- Compromisso que passa da meia-noite: a API recusa ("precisa terminar no mesmo dia"); o evento pessoal pode.
- Ícone próprio por tipo de compromisso: o tipo aparece escrito.

## O que ficou para trás
- A Lista mantém montadas as páginas abertas; virtualizar se alguém rolar mais de um ano de agenda cheia.
- A V210 é número provisório: conferir com a `main` no merge (e o total em `FlywayMigrationIntegrationTest`).
