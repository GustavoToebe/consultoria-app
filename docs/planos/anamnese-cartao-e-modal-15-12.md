# Anamnese na ficha: cartão alinhado e modal da aguardando

Situação: Em andamento · Onde: branch `front/anamnese-cartao-e-modal` · Atualizado: 15/12/2026

## Objetivo
Pedido do Gustavo (15/12): o cartão "Anamnese" da ficha fica organizado (cabeçalho com "Enviar anamnese" centralizado, uma linha
por anamnese com selo, ações e seta) e o modal da anamnese aguardando ganha selos, "Como o aluno responde" em lista com ícones,
"O que foi enviado", linha do tempo e rodapé no padrão dos diálogos. Nenhuma regra muda; só tela.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | "Aguardando o aluno" na equipe | âmbar (antes neutro pela D2 de 4.5); o aluno não muda | Gustavo, 15/12 |
| D2 | Selos dos outros estados | "Para revisar" âmbar (ENVIADA, ação da equipe, sem mudança); "Respondida em dd/mm" verde (REVISADA); "Dispensada" neutro | sessão, a confirmar |
| D3 | Copiar e WhatsApp | toast "Link novo gerado · o anterior deixou de valer"; a folha do link só abre quando a cópia falha ou no WhatsApp da web (o navegador barra a janela depois da espera) | sessão |
| D4 | Prazo do link e "aberta pelo aluno" | não entram: não existem no código (o link vale enquanto a anamnese aguarda) | sessão |
| D5 | Selos do modal | na faixa do título, pelo `acaoNoTopo` da `Folha` (sem mudar peça de `ui/`) | sessão |

## Passos
- [ ] 1. (A) Cartão: cabeçalho, linha por anamnese, dica e toast, "Dispensar a atual"; e2e — commit: —
- [ ] 2. (B) Modal da aguardando: selos, lista com ícones, ações, "O que foi enviado", linha do tempo, rodapé; e2e — commit: —

## Fora do escopo
- A peça `ui/` de dica para botão habilitado: a dica do link mora no cartão (`treinador/anamnese`).

## O que ficou para trás
- (preencher na entrega)
