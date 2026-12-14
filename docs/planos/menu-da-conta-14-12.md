# Configurações, Ajuda e Novidades no menu da conta

Situação: Em andamento · Onde: branch `lote/menu-conta` (de `integra/fase3`) · Atualizado: 14/12/2026

## Objetivo
No menu lateral da web do treinador, Configurações, Ajuda e Novidades saem do pé do menu e entram no menu da conta (o
cartão "<Nome> · <perfil>"), acima de "Meus dados" e separados por um divisor; o pé fica só com o cartão e, quando o navegador permite instalar, o "Instalar o app". O número de
novidades não vistas continua à vista: no item e no cartão (número no menu aberto; ponto no recolhido e no trilho).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Ordem do menu da conta | Configurações, Ajuda, Novidades · divisor · Meus dados, Segurança, Assinatura e faturas, Marca, Aparência e preferências · divisor · Sair | Gustavo (pedido de 14/12) |
| 2 | Selo no cartão | número no menu aberto; ponto (`atencao`) no recolhido e no trilho; nome "Conta de <nome>, N novidades" | Gustavo (pedido) |
| 3 | Tela atual | item do menu da conta com `aria-current="page"`, barrinha `marcaPeca` e `superficie2`; cartão realçado e com `aria-current` também em Configurações (e telas dela), Ajuda e Novidades | Gustavo (pedido) |
| 4 | O que não muda | busca (Ctrl+K e a legenda das seções), barra do celular e Perfil, tablet nativo (que não tem o cartão da conta e mantém os três no rodapé) | Gustavo (pedido) |
| 5 | Onde a separação acontece | só no `app/treinador/_layout.tsx`, na web: os itens com `rodape` vão para o `CartaoDoUsuario` em vez do `Navegacao`; `MENU_DO_TREINADOR`, `telas.ts` e `itensDoMenuDoUsuario` ficam como estão | Claude (14/12, a confirmar) |
| 6 | "Instalar o app" | por ora continua no pé, acima do cartão (lote pwa-versao; só aparece quando o navegador permite instalar, e no Safari do Mac aparece sempre). **Pendência do Gustavo:** manter assim ou mover o Instalar para o menu da conta | Gustavo (pendente) |

## Passos
- [x] 1. Cartão da conta com os atalhos, selo e marca da tela atual (`ui/CartaoDoUsuario`); layout passa os atalhos (`app/treinador/_layout`) — commit/run: — (sem commit; tsc e eslint ok em 14/12)
- [x] 2. Passeio (passo "Sua conta"; o passo "Ajuda" fica só no tablet nativo), tutorial ("Menu e busca", "Importar planilhas", "Marca, Equipe e Auditoria", "Sua conta e Ajuda") e textos da Ajuda; guias em PDF regenerados — commit/run: — (jest `src/ajuda` ok)
- [x] 3. Specs ajustadas (menu-do-treinador, novidades, tutorial-painel, configuracoes, navegacao-um-lugar-so, painel, permissoes-da-equipe-01-12; helper `e2e/menuDaConta.ts`) e casos novos no menu-do-treinador — commit/run: b5a52a80
- [x] 4. Revisão (14/12): menu da conta limitado ao espaço da janela, com cabeçalho e Sair fixos e a lista rolando (janela baixa e zoom); "Menu da conta › Ajuda" em Configurações; textos da Ajuda (celular, ponto no trilho); dica do avatar com as novidades; comentários do "rodapé" — commit/run: — (sem commit)

## Fora do escopo
- Celular (aba Perfil), tablet nativo e busca global.

## O que ficou para trás
- `AGENTS.md` e `docs/design-e-front.md`: a busca (14/12) não achou menção a Configurações, Ajuda ou Novidades no pé do menu; nada a mudar neles.
- e2e completo (navegação compartilhada): coordenado pela sessão principal.
- Observação M5 (revisão de 14/12): conferir nas capturas a barrinha `marcaPeca` do cartão realçado (3 × 16, à esquerda do avatar).
- Observação M6: as setas do menu da conta marcam a linha sem mover o foco nem usar `aria-activedescendant`; já era assim antes deste lote.
