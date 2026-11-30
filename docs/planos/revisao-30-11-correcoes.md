# Revisão do relatório de 30/11 e correções

Situação: Em andamento · Onde: branch `correcoes-30-11`, um PR e um push no fim · Atualizado: 30/11/2026

## Objetivo
Depois do lote de 30/11 ir à produção com 8 e2e intermitentes e 164 capturas só olhadas por amostra, deixar tudo verde (e2e completa 3 vezes seguidas), conferir os itens prometidos com commit e teste, corrigir os defeitos das capturas e entregar a observação por alimento da dieta. Origem: mensagem do Gustavo em 30/11 ("Revisão do relatório de 30/11 + correções", itens 1 a 10).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Chip da tag: `MISTURA_DO_CHIP = 0.15` aprovado, desde que o texto passe de 4,5:1 para qualquer cor nos dois temas | passa (4,58:1 ou mais; 4 cores extremas e varredura medidas em `corDaTag.test.ts`) | Gustavo (30/11) |
| D2 | Observação por alimento da dieta: até 300 caracteres, igual à da mobilidade; aparece na prévia, na dieta do aluno e no PDF; PDF da mobilidade também mostra a observação | no JSON do conteúdo, sem migration (como a mobilidade) | Gustavo (30/11); sem migration: Claude, a confirmar |
| D3 | "Nesta página" (`ui/IndiceDeSecoes`) também na Mobilidade, nos Termos e na Ajuda | feito; o arrastar de seções do índice da Mobilidade saiu (mover pelo ⋯) | Gustavo (30/11); remoção do arrastar: Claude, a confirmar |
| D4 | PUT de configuração: ausente mantém, `null` limpa, valor altera, para os PUTs que já eram parciais por natureza; os documentados "por inteiro" ficam | `responsavelId` (2 PUTs), `repasseAutomatico`, `duracaoHabitual` corrigidos | Gustavo (28/11, D1 de `lote-30-11-correcoes.md`); lista: Claude |
| D5 | Log: nenhum valor recusado nem texto livre vai ao log, só nome do campo e motivo | roteador de IA e push do Expo endurecidos; teste `LogsSemDadosDoClienteIntegrationTest` | Gustavo (30/11) |
| D6 | Planilha completa com largura útil de 1280 centralizada (exceção à regra "Automática = sem teto") | feito | Claude, a confirmar |

## Passos
- [x] 1. Fechar o PR #115 e apagar as branches já mescladas na main (12 apagadas; as não mescladas ficam) — feito em 30/11 (remoto), sem commit
- [ ] 2. e2e: 7 specs instáveis estabilizadas (causa teste ou app em cada uma, no relatório) — commit/run: —
- [ ] 3. API: PUTs parciais, log sem valor recusado, observação por alimento da dieta (`ConteudoDieta`, `ValidadorDieta`, `DietasPadrao`, importação assistida) — commit/run: —
- [ ] 4. App: observação por alimento (editor, prévia, aluno, PDFs), `normalizarRefeicoes` levando a observação — commit/run: —
- [ ] 5. Telas: Recebimento, Lembretes, Contratos, Aparência, Padrões, Regras, Dieta, Tags, Mobilidade, Questionário, Termos, Ajuda, Planilha completa — commit/run: —
- [ ] 6. Aviso de privacidade §5 sem subir `Termos.VERSAO` (teste `AvisoDePrivacidadeDaIaTest`) e docs defasados do item G — commit/run: —
- [ ] 7. Verificação completa: tsc, lint, jest, `mvn verify`, e2e completa 3 vezes seguidas — evidência: —
- [ ] 8. Capturas novas das telas corrigidas em `Documents\capturas\30-11-correcoes\` com o índice — evidência: —
- [ ] 9. Push na `main` com tudo verde — commit/run: —

## Fora do escopo
- Tela de montagem do treino (regra de ouro: nenhum arquivo dela muda; `BarraDoPlano` translúcida em 1366 é compartilhada com o treino e só foi reportada).
- Mesclar o PR #39 da Central (o Gustavo manda).
- Pílulas Sim/Não e 0 a 10 da prévia do questionário no tema escuro (fundo vem de `ui/Escolha` e `ui/SeletorDeNota`, usados em 98 arquivos).
- Contorno da pílula da tag a 2,4–3,0:1 na linha selecionada e na Prévia (pede opção de superfície em `ChipDeTag`).

## O que ficou para trás
- `ui/OpcaoCartao` sem `preencher`; `RodapeDeSalvar` sem `marginLeft: 'auto'`; `ui/LinhaDeConfiguracao` sem largura útil própria; `ui/Cartao.descricao` sem teto de largura (3440).
- Título e Início/Fim da Configuração do plano esticados em 2560/3440 (`treinador/plano/ConfiguracaoDoPlano.tsx`, compartilhado com treino e mobilidade).
- `TelaImportacao` (uma aba) com o mesmo rodapé da `TelaDoEditor` e os mesmos defeitos da planilha completa.
- Índice da Mobilidade: nome acessível fixo "pendente para publicar", ponto âmbar onde o problema trava o salvar (vermelho no app).
- Vazios no fim dos cartões de colunas com a mesma altura (regra de 30/11 mantida): Recebimento, Lembretes, Padrões ("Como a aluna vê").
- Cada sobra também vai para "Pendências soltas" no README.
