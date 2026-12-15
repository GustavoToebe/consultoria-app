# Anamnese na ficha: cartão alinhado e modal da aguardando

Situação: Concluída em 15/12/2026 (subindo) · Onde: branch `front/anamnese-cartao-e-modal` · Atualizado: 15/12/2026

## Objetivo
Pedido do Gustavo (15/12): o cartão "Anamnese" da ficha fica organizado (cabeçalho com "Enviar anamnese" centralizado, uma linha
por anamnese com selo, ações e seta) e o modal da anamnese aguardando ganha selos, "Como o aluno responde" em lista com ícones,
"O que foi enviado", linha do tempo e rodapé no padrão dos diálogos. Nenhuma regra muda; só tela.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | "Aguardando o aluno" na equipe | neutro (D2 de 4.5 mantida: âmbar é "a equipe precisa agir"); ficou âmbar só no `579f60b6` e voltou | Gustavo, 15/12 |
| D2 | Selos dos outros estados | "Para revisar" âmbar (ENVIADA); "Respondida em dd/mm" verde (REVISADA); "Dispensada" neutro | Gustavo, 15/12 |
| D3 | Copiar e WhatsApp | toast "Link novo gerado · o anterior deixou de valer"; a folha do link só abre quando a cópia falha ou no WhatsApp da web (o navegador barra a janela depois da espera) | sessão |
| D4 | Prazo do link e "aberta pelo aluno" | não entram: não existem no código (o link vale enquanto a anamnese aguarda) | sessão |
| D5 | Selos do modal | na faixa do título, pelo `acaoNoTopo` da `Folha` (sem mudar peça de `ui/`) | sessão |
| D6 | Dica de botão habilitado | peça local `AcoesDoLink.DicaDaAcao` (o `ui/DicaDoBotao` é só do desabilitado); abaixo de 768 px não há dica e o aviso depois do toque basta | sessão |
| D7 | Ações na mesma linha | a linha mede a própria largura: de 760 px em diante selo, ações e seta numa linha; abaixo, as ações numa segunda linha dentro dela. Na ficha de hoje o cartão tem ~650 px até 2560, então a linha inteira só aparece em 3440 | sessão |

## Passos
- [x] 1. (A) Cartão: cabeçalho, linha por anamnese, dica e toast, "Dispensar a atual"; e2e — commit: `78937bb7`, `0cdcfb92`
- [x] 2. (B) Modal da aguardando: selos, lista com ícones, ações, "O que foi enviado", linha do tempo, rodapé; e2e — commit: `0ed8eb0d`

Verificações (15/12, worktree `anamnese-cartao`): ✅ `tsc` sem erro; ✅ eslint dos arquivos tocados; ✅ jest `dominio/anamnese`, `corPorSituacao`, `anamneseLink`, `modalDaAnamnese` (27 + 13); ✅ e2e `anamnese-cartao` e `anamnese-modal` (10), `anamnese-link-publico` e `anamnese` (18), `ficha-em-abas`, `ficha-dados`, `tela-larga-ficha` (103, 41 pulados) e `sem-faixa-vazia` da ficha em 1280, 1366, 1920, 2560 e 3440 (25; um `ERR_ABORTED` de navegação passou sozinho).

## Fora do escopo
- A peça `ui/` de dica para botão habilitado: a dica do link mora no cartão (`treinador/anamnese`).

## O que ficou para trás
- Temas claro, escuro e areia: só tokens do tema; não conferido na tela renderizada em cada tema (sem capturas, a pedido).
- O teste-guarda "sem faixa vazia" usa a ficha com a lista de anamneses vazia: o cartão com anamneses não é medido por ele.
- Abaixo de 768 px o motivo do "Enviar anamnese" desabilitado continua escrito sob o botão (não há mouse para a dica).
