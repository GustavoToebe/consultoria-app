# Configurações, Ajuda e Novidades no menu da conta

Situação: Em andamento · Onde: branch `lote/menu-conta` (de `integra/fase3`) · Atualizado: 14/12/2026

## Objetivo
No menu lateral da web do treinador, Configurações, Ajuda e Novidades saem do pé do menu e entram no menu da conta (o
cartão "<Nome> · <perfil>"), acima de "Meus dados" e separados por um divisor; o pé fica só com o cartão. O número de
novidades não vistas continua à vista: no item e no cartão (número no menu aberto; ponto no recolhido e no trilho).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Ordem do menu da conta | Configurações, Ajuda, Novidades · divisor · Meus dados, Segurança, Assinatura e faturas, Marca, Aparência e preferências · divisor · Sair | Gustavo (pedido de 14/12) |
| 2 | Selo no cartão | número no menu aberto; ponto (`atencao`) no recolhido e no trilho; nome "Conta de <nome>, N novidades" | Gustavo (pedido) |
| 3 | Tela atual | item do menu da conta com `aria-current="page"`, barrinha `marcaPeca` e `superficie2`; cartão realçado e com `aria-current` também em Configurações (e telas dela), Ajuda e Novidades | Gustavo (pedido) |
| 4 | O que não muda | busca (Ctrl+K e a legenda das seções), barra do celular e Perfil, tablet nativo (que não tem o cartão da conta e mantém os três no rodapé) | Gustavo (pedido) |
| 5 | Onde a separação acontece | só no `app/treinador/_layout.tsx`, na web: os itens com `rodape` vão para o `CartaoDoUsuario` em vez do `Navegacao`; `MENU_DO_TREINADOR`, `telas.ts` e `itensDoMenuDoUsuario` ficam como estão | Claude (14/12, a confirmar) |
| 6 | "Instalar o app" | continua no pé, acima do cartão (é do lote pwa-versao e só aparece quando o navegador permite instalar) | Claude (14/12, a confirmar) |

## Passos
- [x] 1. Cartão da conta com os atalhos, selo e marca da tela atual (`ui/CartaoDoUsuario`); layout passa os atalhos (`app/treinador/_layout`) — commit/run: — (sem commit; tsc e eslint ok em 14/12)
- [x] 2. Passeio (passo "Sua conta"; o passo "Ajuda" fica só no tablet nativo), tutorial ("Menu e busca", "Importar planilhas", "Marca, Equipe e Auditoria", "Sua conta e Ajuda") e textos da Ajuda; guias em PDF regenerados — commit/run: — (jest `src/ajuda` ok)
- [x] 3. Specs ajustadas (menu-do-treinador, novidades, tutorial-painel, configuracoes, navegacao-um-lugar-so, painel, permissoes-da-equipe-01-12; helper `e2e/menuDaConta.ts`) e casos novos no menu-do-treinador — commit/run: — (e2e local na porta 8897 em 14/12)

## Fora do escopo
- Celular (aba Perfil), tablet nativo e busca global.

## O que ficou para trás
- `AGENTS.md` e `docs/design-e-front.md`: a busca (14/12) não achou menção a Configurações, Ajuda ou Novidades no pé do menu; nada a mudar neles.
- e2e completo (navegação compartilhada): coordenado pela sessão principal.
