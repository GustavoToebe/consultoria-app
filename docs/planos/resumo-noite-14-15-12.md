# Resumo da noite de 14 para 15/12/2026

Fonte: sessão "Coordenação consultoria-app". Base: `origin/main` de 15/12 de manhã. Só nomes de frentes e PRs.

## No ar (main e produção)

| Frente | PRs |
| --- | --- |
| Alimento aberto da dieta em colunas e janela da medida caseira | #284 |
| Novidades: página, janela e grade larga | #282, #283, #317 |
| Assinatura pelo app e bloqueio quando o teste grátis termina | #285, correção do e2e em #308 |
| Modal "Editar membro" da Equipe | #286 |
| Escolher alimento no padrão do Escolher exercício | #288 |
| Biblioteca: lista com ícones nas abas | #289 |
| Configurações: Aparência e preferências, Marca, Tags dos alunos | #290, #302, #306 |
| Dieta: item sem kcal ou macros marcado na linha | #291, specs em #329 |
| Assinatura e faturas em página única (com os guias em PDF regerados) | #292 |
| Glossário de métricas (Interessados, Financeiro, Números) | #293, #324 |
| Registro de séries do aluno (5 ajustes) e descartar treino em andamento | #294, #303 |
| Ficha do aluno: avaliação física, cartões na altura do conteúdo e cabeçalho em chips | #295, #326, #327 |
| Comunidade: aluno inativo mantém o apelido; anonimizado vira "Membro" | #296 |
| Pontos de atenção, aba Respostas, feedbacks por dia e sobras das Atualizações | #297, #307, #310, #318 |
| Sem registro: bloco no Início e tela própria | #298 |
| Modal "Registrar lesão" | #299 |
| Detalhe do interessado em modal largo | #300 |
| Anamnese na ficha: cartão e modal | #301 |
| Contratos: ficha e lista, editor do modelo e as 4 decisões de API | #304, #312, #325 |
| Visualização em leitura (treino, dieta) e mobilidade no padrão do treino | #305, #328, #323 |
| Abas de semana do treino no padrão das opções da dieta | #313 |
| Importação assistida: sugestões seguras, cartões de destino e de arquivo, termos alinhados | #287, #311, #314, #320 |
| Planilha completa: situação não reconhecida vira dúvida | #319 |
| Chips da "Prescrição no envio" e resumo do editor de questionário | commits diretos na main |
| Plano-mestre: "Ver como o aluno", Esc da Folha, trava da Satisfação, menu da conta, cobrir foto, seleção neutra das Cobranças | commits diretos na main |
| Central: script de migration compatível, API sem parada (as duas trocas provadas) e "Veio de" | Central #75, #77, #74, #78 |

## Em andamento

- Ficha do aluno: lote D (troca de abas sem piscar). Na sequência vêm o D2, com o indicador deslizante e o esqueleto depois de 200 ms, e os lotes E (Identificação) e F (Configuração do acompanhamento), que também levam os Dados em edição para a regra sem área vazia.
- Teste grátis no cadastro do treinador (V157): PR #316, na CI.
- Plano-mestre, na fila:
  - lote A (nova tentativa na troca);
  - correção do botão Voltar depois de trocar de cobrança;
  - suíte e2e das folhas;
  - lista de compras e abas de semana no "Ver como o aluno";
  - telefone com país;
  - plano de corrida e cardio (aprovado em 14/12, ainda não começou).

## Esperando o merge do Gustavo

- Planos comerciais, tela (#309) e API (#322: alunos ativos por plano, filtro por plano comercial, desarquivar). A sessão não tem permissão de merge, e a Coordenação não fez no lugar dela. Ordem: #309, depois #322.
- No #309, a checagem de área vazia do modal "Novo plano" tem uma exceção que pede o ok dele.

## Perguntas para o Gustavo

1. Satisfação: pôr uma linha sob o título, "Sua resposta chega à consultoria com o seu nome."? Hoje a tela do aluno não diz isso.
2. Menu da conta: entra o "Instalar o app"?
3. Ficha › cabeçalho: criar a consulta para o chip "Último treino"?
4. Ficha › abas: criar a rota única `GET /alunos/{id}/ficha`, que junta num pedido os 5 do Resumo e os 10 do Acompanhamento?
5. Ficha › cartões: onde a coluna tem um cartão só, o cartão estica com o conteúdo no topo. O que mostrar no espaço que sobra?
6. Importação assistida: ela cria todo aluno novo como ativo, mesmo quando o documento diz "Inativo". Mudar o formato pedido à IA para ler a situação?
7. Anamnese: confirmar os selos.
   - "Aguardando o aluno" em âmbar para a equipe, o que inverte a regra antiga da 4.5.
   - "Para revisar" em âmbar.
   - "Respondida em dd/mm" em verde, só depois de revisada.
   - "Dispensada" neutro.
8. Descartar treino: a barra do treino, o "Ainda treinando?" e o "Descartar e começar o novo" agora mantêm as séries marcadas. O "Descartar treino" do Salvar continua apagando tudo. Fica assim?
9. Editar membro:
   - O "Convidar membro" ficou com os botões antigos, sem os cartões.
   - Com limite 0, o texto mudou para "não recebe aluno novo".
   - O interruptor desabilitado usa transparência, quando a regra pede cinza.
10. Resumo do questionário: o filtro por obrigatórias (item 4 do pedido) não entrou. Quer como pedido à parte? E os números dos cartões ficam em mono ou em Geist tabular?
11. Chips da Prescrição:
   - Em 1280 cabem cerca de 2,5 dos 7 dias, e a faixa rola. Quer uma variante compacta?
   - O dia "Off" mostra o ícone de passos. Fica assim ou vira cama?

## Pendências soltas desta noite

- e2e de tela larga em `tela-larga-interessados-financeiro-importacao` (Perdas por motivo): 3 falhas vistas por outra sessão, não conferidas na main.
- Visualização em 390 px: o selo de visibilidade aparece cortado na borda direita.
- Atualizações: o "Ajustar regra" abre a tela das regras, não a regra daquele ponto.
- Contratos: o "Lembrar aluno" e o "visualizado pelo aluno" ficam para uma conversa separada.
- AGENTS.md ("Anamnese") ainda diz "sem link anônimo", mas o link público `/anamnese#codigo=` existe.
- Testes em paralelo (`perf/testes-paralelos`): ainda não medidos com a máquina livre.
- Os testes de integração rodaram só na CI: o Testcontainers local não subia com a máquina carregada.
