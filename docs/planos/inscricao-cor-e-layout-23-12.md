# Inscrição pública: cor do time e layout das perguntas

Situação: Em andamento · Onde: branch `inscricao-cor-layout-23-12` (base 70524719e) · Atualizado: 23/12/2026

## Objetivo
Quem abre "Quero ser aluno" vê a cor da consultoria no que escolheu e lê todas as opções como opções. Antes o escolhido era cinza, as
outras pareciam desabilitadas e cada linha tinha larguras diferentes.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Cor do escolhido, do foco, das etapas e do botão principal | A da marca, só neste formulário e nas prévias; texto e ✓ a 4,5:1 | Gustavo (23/12) |
| 2 | Marca clara ou escura demais para o fundo | O tom mais próximo com 3:1 sobre o cartão (`marcaParaPeca`) | Técnica |
| 3 | Lista ou grade | Lista acima de 34 letras. O pedido dizia "~28", mas também "Influenciador(a) ou atleta do time" (34) na linha toda da grade; 34 atende os dois | Técnica, a confirmar |
| 4 | Rascunho | `sessionStorage` da guia com o que foi respondido (antes só o contato), nunca a ciência; apagado ao enviar | Pedido de 23/12; substitui a decisão 4 de `comunidade-perfil-e-apelido.md` |
| 5 | "Não informar" | Sai; a opcional desmarca ao tocar de novo e vai nula, como antes | Gustavo (23/12) |
| 6 | Consultoria sem cor | Seleção neutra. Hoje a API sempre devolve uma cor (a de fábrica, igual ao Vermelho intenso), então o neutro só aparece se ela vier vazia | Gustavo (23/12); limite do dado atual |
| 7 | Botão "↑" | Só aparece onde cabe na margem ao lado do formulário | Técnica |

## Passos
- [x] 1. Peças (`ui/corDoFormulario`, `ui/OpcoesDoFormulario`, `dominio/opcoesDoFormulario`) e página pública — commit/run: —
- [x] 2. Prévias em Planejamento › Formulários › Inscrição e em Marca — commit/run: —
- [ ] 3. CI da PR (jest e e2e inteiros) — commit/run: —

## Fora do escopo
- Consultoria suspensa não receber inscrição pelo link: outra frente.
- Guardar o rascunho para outro navegador ("Abrir no Chrome", Safari): exigiria mandar a resposta ao servidor antes do envio.

## O que ficou para trás
- Conferir num iPhone de verdade, dentro do Instagram (o e2e usa o Chromium com a identificação dele).
