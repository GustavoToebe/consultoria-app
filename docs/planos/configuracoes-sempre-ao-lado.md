# Configurações sempre ao lado (e três ajustes do PDF de 28/11)

Situação: Concluída em 28/11/2026 · Onde: `main` · Atualizado: 28/11/2026

## Objetivo
O Gustavo mandou um PDF com quatro problemas vistos na tela ultralarga. O principal: itens das Configurações (Membros e
convites, Perfis, Auditoria, Questionários de atualização e os demais com ↗) saíam para a tela inteira; ele quer que tudo o
que se abre pelas Configurações abra na coluna da direita, como "Meus dados". Os outros três são de acabamento: espaços vazios
em Assinatura e faturas, o link "Personalizar documentos" solto na Marca e a faixa do dia quase invisível na Auditoria.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | O que abre pelas Configurações | Sempre na coluna da direita, todos os cartões do catálogo | Gustavo (PDF de 28/11) |
| D2 | Item que é uma aba de outra tela (Equipe, Planejamento, Financeiro) | Abre só a parte do item, com o título e a descrição do cartão, sem as abas da tela inteira (cada parte já é um item da coluna) | Claude, a confirmar |
| D3 | Item que é uma tela inteira do menu (Auditoria, Interessados, Importação, Dicionário, Planilha completa, Ajuda) | Abre a tela como ela é | Claude, a confirmar |
| D4 | Rotas inteiras do menu principal e do celular | Não mudam: continuam sendo o destino do menu, dos links antigos e, abaixo de 1024 px, do item | Claude |
| D5 | Editor ou assistente aberto de dentro de um item (questionário, modelo, Nova importação) | Continua em tela inteira, como todo editor | Claude; confirmado pelo Gustavo em 28/11 |
| D6 | Grades de Assinatura e faturas | Cada linha divide a largura toda entre os cartões dela (`Grade ultimaLinha="esticar"`) | Claude |
| D7 | "Personalizar documentos" na Marca | Sobe para a linha do título "Cabeçalho do PDF"; os dois papéis (PDF e e-mail) começam e terminam juntos | Claude |
| D8 | Faixa do dia na Auditoria | Fundo `superficie3`, título maior e o dia da semana com a data ao lado; sem contagem de eventos (o último dia pode estar pela metade com "Carregar mais") | Claude |
| D9 | Fechar a "Nova importação" aberta de dentro de Configurações | Volta para a tela inteira da Importação, não para o item (o assistente usa `router.replace('/treinador/importacao')`); o voltar do navegador chega ao item | Claude; confirmado pelo Gustavo em 28/11 |
| D10 | Selo "Conferir" nas linhas pendentes de "Termos para conferir" | Saiu: a linha pendente já tem as ações; só a resolvida leva o selo "Resolvida" | Claude; confirmado pelo Gustavo em 28/11 |

## Passos
- [x] 1. Mapa de itens embutidos com todos os cartões (`dominio/rotasDasConfiguracoes`) e as telas na coluna da direita (`TelaDoItem`); peças de tela novas: `TelaEquipe`, `TelaAuditoria`, `TelaInteressados`, `TelaPlanejamento`, `TelaDaParteDoFinanceiro`, `PaginasDaImportacao`; `AssistenteDaPlanilha voltarPara`. — commit/run: ver o relatório da entrega
- [x] 2. Assinatura e faturas: grades esticadas (`treinador/conta/PartesDaConta`).
- [x] 3. Marca: ação na linha do título da miniatura (`treinador/marca/MiniaturasDaMarca`, `PreviaDaMarca`).
- [x] 4. Auditoria: faixa do dia (`dominio/resumoDeAuditoria.detalheDoDia`, `treinador/auditoria/ListaDeEventos`).
- [x] 5. Testes: `configuracoes.test.ts`, `resumoDeAuditoria.test.ts`, `importacaoAssistida.test.ts`, `e2e/configuracoes.spec.ts`, `e2e/importacao-assistida.spec.ts` e `e2e/overtraining-pay-treinador.spec.ts`; typecheck, lint e jest completos. A e2e completa não chegou ao fim (o Gustavo liberou subir antes): rodaram 2.484 testes dela em ordem alfabética até `financeiro-lembretes` e, depois, os 46 specs das áreas tocadas (1.083 testes). Falhas que se repetem isoladas neste ambiente Linux e em telas não tocadas: `acesso-pausado-fase2:260` e `metodologia:102` (`page.reload`/`goto` abortado), `complementos-orientacoes-e-suplementos:194` (72ch mede 726 px) e `editor-mobilidade:273`.
- [x] 6. Importação assistida, "Termos para conferir" (capturas do Gustavo, 28/11 à noite): ações numa linha (antes três botões empilhados, com o "Usar <nome>" quebrando), sugestão em coluna própria, tipo embaixo do termo e coluna Arquivo só com mais de um arquivo (`treinador/importacao/TermosParaConferir`, `dominio/importacaoAssistida.termosDeVariosArquivos`).
- [x] 7. Push na `main` (pedido do Gustavo em 28/11), num commit só.

## Fora do escopo
- Redesenho maior da Auditoria (painel do detalhe vazio à direita, colunas): o PDF só marcou as faixas do dia.
- Tirar Equipe, Importação, Ajuda e Auditoria do menu principal: continuam lá.

## O que ficou para trás
- Em Metodologias o título da página e o do cartão repetem a palavra "Metodologias".
- Os PDFs dos guias (`app/public/guias/`) não foram regerados com o texto novo de "Configurações" da Ajuda: gerar neste ambiente Linux trocaria as fontes de todos os guias. A próxima frente que mexer na Ajuda regera (a da confirmação de e-mail já vai regerar).
- Dentro de Configurações em 1280 px a área do item tem ~740 px: as telas embutidas usam o arranjo estreito (ex.: Recebimento com as integrações recolhidas).
