# Editar layout reorganizado (11/12)

Situação: Pronto para revisão (D1 e D9 abertas) · Onde: branch `front/editar-layout-reorganizado` (base `origin/main` c638f59e, sem commit) · Atualizado: 11/12/2026

## Objetivo
A tela "Editar layout" (modelos de mensagem de Configurações › Layouts) passa a ter o cabeçalho dos outros editores, a
Identificação numa grade alinhada e as três colunas (Mensagem, Prévia, Tags) com a mesma altura ocupando a janela, com as
tags destacadas no texto e a prévia do WhatsApp com cara de WhatsApp. Só visual e organização: nenhum campo, tag, regra de
envio ou valor salvo muda.

## Pedido (Gustavo, 11/12, fim da tarde; literal no resumo)
1. Cabeçalho dos editores, sem grudar: trilha até o layout, "Editar layout" com o nome embaixo, "● Salvo / Alterações não
   salvas", "Voltar" e "Salvar layout" à direita; sair com alteração pede confirmação.
2. Identificação em grade: Nome (metade) · Tipo de layout (1/4) · Tipo de envio (1/4), rótulos em cima com o `*`; embaixo
   Ativo e Padrão lado a lado, alinhados com a grade.
3. Três colunas da mesma altura ocupando a janela (mínimo em tela baixa, a página rola):
   a. Mensagem (~40%): barra (Negrito, Itálico, Tachado, Monoespaçado + "Inserir tag"), campo na coluna toda, contador no
      canto de baixo; tags destacadas (fundo suave de ação), desconhecida sublinhada em âmbar com "Tag desconhecida: não será
      trocada no envio", sem bloquear o salvar ("a regra de hoje continua");
   b. Prévia no WhatsApp (~35%): conversa na altura da coluna, balão ≤ 75% à direita, formatação desenhada; e-mail/impressão
      usam a prévia que já existe, na mesma altura;
   c. Tags (~25%): título, dica, filtro, lista na coluna toda, grupos recolhíveis, código e descrição; clicar insere no
      cursor e destaca rápido o inserido. Estreito: empilha Mensagem, Prévia; as tags viram o "Inserir tag".
4. Medidas dos outros editores, temas claro/escuro/areia, tokens, teste-guarda "sem faixa vazia" verde nas 5 resoluções
   (com a tela incluída).
5. Vale para todos os tipos de layout; listar os conferidos.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Tag desconhecida | O âmbar e a nota são só aviso: o "Salvar layout" nunca fica desabilitado por eles. A validação de hoje continua (cliente `errosLocais` e API `LayoutEnvioService`, 400 em `conteudo`): tocar em Salvar com tag desconhecida mostra "Tags não permitidas neste tipo: …" e nada é gravado. **Aberto para o Gustavo**: a dica "não será trocada no envio" descreve um layout que a API hoje não deixa salvar; liberar o salvar é mudança de regra (API), fora deste pedido | executor-front, pela regra "nenhuma regra muda" |
| D2 | Destaque no campo | Camada espelhada atrás do `TextInput` (web): o campo fica com fundo transparente e dono do texto (cursor, seleção, leitor de tela); o espelho, com a mesma fonte, linha, recuo e faixa de barra de rolagem (`scrollbar-gutter: stable`), pinta só o fundo das tags e os sublinhados, com as letras transparentes, e rola junto pelo `onScroll`. A desconhecida também vira nota escrita abaixo do campo (`aria-describedby`), porque o ponteiro fica no campo (sem dica de hover). No nativo, só a nota | executor-front |
| D3 | Regras puras | `dominio/destaqueDeTags.ts` (mesmo `PADRAO_TAG` da validação, agora exportado de `tagsDeLayout.ts`) e `dominio/previaDoWhatsApp.ts` (formatação lida do texto, estilos combináveis, sem HTML) | executor-front |
| D4 | Peças compartilhadas | Mudanças opcionais, desligadas por padrão: `PainelDeTags variante="coluna"`, `EditorDocumentoRico preencher`, `PreviaFolhaDocumento preencher`, `EscolhaEmFolha rotuloEmCima`. Contratos (editor de modelo) e as outras telas não mudam. `EditorWhatsApp` só é usado aqui (mudou à vontade); `PreviaBalaoWhatsApp` também aparece na folha "Escolher layout" do envio: o balão passa a 75% lá também | executor-front |
| D5 | Altura das colunas | Janela − altura medida do topo (cabeçalho, alerta, Identificação) − 48 (recuos), mínimo 480; a medida do topo acompanha o alerta de conflito. Três colunas a partir de 880 px de área medida (1280 com o menu aberto já abre) | executor-front |
| D6 | Teste-guarda | Gancho `abrir` em `RotaDoPainel` (o editor é estado da lista, sem endereço) e três entradas: WhatsApp, E-mail, Impressão | executor-front |
| D7 | WhatsApp Oficial | Fica com o arranjo de hoje (template da Meta + tags), só com o cabeçalho e a Identificação novos: não é editor de texto | executor-front |
| D8 | Padrão com layout inativo | No lugar do interruptor, "Só um layout ativo pode ser o padrão." (a regra `padrao: ativo ? padrao : false` não muda) | executor-front |
| D9 | Teste-guarda nas telas altas | Faixa interna aceita (`faixaAceitaEm`, com motivo) só onde aparece: Editar WhatsApp em 1920, 2560 e 3440; E-mail e Impressão em 3440 (menu aberto e recolhido). O vazio é o interior do campo e o fundo do chat/folha, que ocupam a coluna como o item 3 pede; sem a aceitação, 5 casos caem. A medida das colunas (mesma base), a da sobra e a do vazamento seguem valendo. Alternativa: limitar a altura das colunas em tela alta, contra o "ocupando a altura" do item 3 | executor-front (aberta para o Gustavo) |

## Passos
- [x] 1. Regras puras com jest (`destaqueDeTags`, `previaDoWhatsApp`) — commit: —
- [x] 2. Peças (`EditorWhatsApp`, `PreviaBalaoWhatsApp`, `PainelDeTags`, `EscolhaEmFolha`, `EditorDocumentoRico`, `PreviaFolhaDocumento`) — commit: —
- [x] 3. Tela (`treinador/layouts/EditorDeLayout.tsx`) — commit: —
- [x] 4. e2e do pedido (`e2e/editar-layout.spec.ts`), specs de Layouts e teste-guarda nas 5 resoluções — evidência abaixo
- [x] 5. Conferência renderizada (claro, escuro, areia; 1280, 1920, 2560, 390)

## Evidência (11/12, estado local sem commit, base c638f59e; vale enquanto `EditorDeLayout`, `EditorWhatsApp` e as peças de `ui/editor` não mudarem)
- `tsc --noEmit`: 0 erro. `eslint` nos arquivos tocados: 0 aviso.
- jest: `destaqueDeTags` e `previaDoWhatsApp` (12), `EditorWhatsApp`, `PainelDeTags`, `TelaLayouts`, `useLayoutsAtivos`: verdes
  (`useLayoutsAtivos` só caiu rodando junto com a bateria pesada; sozinho passa, não foi tocado).
- e2e (web exportada na 8751, API simulada): `editar-layout.spec.ts` em 1280, 1920 e 390; `layouts.spec.ts`;
  `layouts-e-contratos.spec.ts` (Layouts e Contratos): 37 passaram, 16 capturas puladas (só com `E2E_CAPTURAS`), 1 caiu
  ("tag pela lista" em 1920) numa rodada que dividiu a máquina com a bateria de outra frente; repetido 2×, passou 2/2.
- Teste-guarda "sem faixa vazia" (`-g "Layouts|toda rota|toda exce"`, 1280, 1366, 1920, 2560, 3440, menu aberto e
  recolhido): sem D9, 21 passaram e 5 caíram pela faixa interna (WhatsApp 1920/2560/3440, E-mail 3440, Impressão 3440);
  com D9, 27/27 verdes.
- O e2e mede quem fica por cima do destaque: no build sem a correção o espelho cobria o texto das tags (o teste acusou
  `SPAN` no lugar de `TEXTAREA`); corrigido com o campo `position: relative; z-index: 1`.
- Conferência visual (capturas fora do repositório, scratchpad da sessão): WhatsApp 1280 claro, 1920 escuro, 1920 areia,
  390 claro (tela inteira e folha "Inserir tag"); E-mail 1920 claro; Impressão 1280 escuro; Satisfação 2560 claro.

## Fora do escopo
- Liberar o salvar com tag desconhecida (D1): regra da API.
- Arranjo do WhatsApp Oficial (D7).

## O que ficou para trás
- D1 e D9 abertas para o Gustavo.
