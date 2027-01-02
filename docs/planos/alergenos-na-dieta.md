# Alérgenos na dieta (Cuidados A3 e A5, item 26)

Situação: Em andamento · Onde: branch `cuidados-alergenos-26` · Atualizado: 02/01/2027

Recorte das entregas A3 e A5 de [cuidados-de-saude.md](cuidados-de-saude.md): só alimentos da dieta.

## Objetivo
O app avisa o treinador e o aluno quando um alimento da dieta tem algo que o aluno não pode comer.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| A1 | Origem da classificação | "Revisão por IA, sem nutricionista"; nunca dizer que um profissional conferiu | Pedido de 02/01 |
| A2 | Dois estados por alérgeno | "Contém X" (Sim) ou "Não conferido para X, veja o rótulo" (o resto). Nunca "não contém", "liberado" ou "seguro" | Pedido de 02/01 |
| A3 | Chave `TREINOS_CUIDADOS_ALERTAS` | Nasce ligada (substitui a D3 do plano dos cuidados, só para a dieta) | Pedido de 02/01 |
| A4 | Alimento do sistema | Item do catálogo, cópia dele sem renomear, ou suplemento do sistema. Criado, importado ou renomeado: não conferido | Pedido de 02/01 |
| A5 | Prato (opção da refeição) | Um ingrediente contém, o prato contém; um não conferido, o prato não conferido | Pedido de 02/01 |
| A6 | Manter o alimento | A publicação pede confirmação para todo "Contém" (os avisos que já existem) e grava em `cuidado_dispensa`; sem campo de motivo | Proposta |
| A7 | Sem `ALUNO_SENSIVEL_LER` | Só "há uma restrição", sem o alérgeno | D7 do plano dos cuidados |
| A9 | Sem `ALUNO_SENSIVEL_LER`: o que sai do servidor | Só os ids dos alimentos dos planos de dieta do aluno que têm restrição, sem nome. Deduzir o motivo pelos itens marcados da própria dieta é **aceito** (D7) | Revisão da PR 689 |
| A10 | Confirmação | O 422 leva a assinatura (cuidado, revisão, alimento) e o app a devolve; outra assinatura = novo 422 | Revisão da PR 689 |
| A8 | Onde fica a classificação | Arquivo versionado na API, só os "Sim" (`alergenos/classificacao.json`), gerado por `scripts/catalogo/gerar_alergenos.py` | D8 do plano dos cuidados |

## Passos
- [ ] 1. Gerador, arquivo da classificação, consulta de impacto e migration (`cuidado_dispensa`) — commit/run: —
- [ ] 2. Cruzamento, rotas, publicação e exportação na API — commit/run: —
- [ ] 3. Regra no app, avisos na dieta do aluno (inclusive sem internet) e no editor — commit/run: —
- [ ] 4. Ajuda, novidade e regras — commit/run: —

Verificações em 02/01 (correções sem commit sobre `308edb89a`): compilação da API (com os testes), unitários Java ligados (inclui `CruzamentoDeAlergenosTest` e `ArquiteturaTest`), jest ligado e lint dos arquivos mexidos passaram. Sem rodar (fila sem vaga): testes de integração, `tsc` e e2e ficam para a CI; pendentes de quem integra: PDFs dos guias (`node scripts/guias/gerar.mjs`) e capturas em 390 e 1366 px. Falta revisão independente (saúde e migration).

## Antes de publicar
Rodar `scripts/manutencao/impacto-alergenos.sql` (só leitura, só totais, sem nome) e olhar os números. Funciona antes do deploy: usa só tabelas que já estão em produção.

## Fora do escopo
- Editar a classificação na biblioteca (item criado pelo treinador continua não conferido).
- Exercício e mobilidade (regiões), orientações da consultoria, aviso no sino, prévia do Over, PDF e lista de compras.

## O que ficou para trás
- Batel Grill: a planilha marca leite e lactose em "Peito de frango grelhado" e "Tilápia" (declaração do restaurante). O plano dos cuidados dizia para não passar à comida de casa; segue a planilha até decisão. A consulta de impacto conta esses casos à parte.
- "Motivo" ao manter (D6 do plano dos cuidados): não entrou.
- Alergia a um alimento ou grupo escolhido (sem alérgeno): os outros mostram "Não conferido para X"; prato pronto que o leve continua sem "Contém".
- Sem `ALUNO_SENSIVEL_LER`: alimento restrito que ainda não está em nenhum plano salvo do aluno não é marcado no seletor, e o item escrito à mão pelo grupo não é marcado na linha (sobram o aviso do alto e a confirmação na publicação).
- Item escrito à mão sem grupo, com o mesmo nome do alimento do cuidado: só "Não conferido", sem confirmação.
- Medicação e ergogênicos não são conferidos (só o "Não conferido"), mesmo o escolhido na biblioteca.
- Dieta salva antes de o suplemento guardar o alimento continua como "Não conferido" até o suplemento ser escolhido de novo na biblioteca.
- "Prescrição no envio" (revisão da atualização) não mostra os alertas.
- Não é ação própria na auditoria: `cuidado_dispensa` guarda quem manteve, o quê e quando, e a publicação já é auditada.
