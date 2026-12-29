# Teste grátis: contagem, avisos e tela do fim

Situação: Em andamento (PR 1 commitado; PR 2 implementado, sem commit) · Onde: branch `teste-gratis-2` · Atualizado: 29/12/2026

## Objetivo
Quem está no teste de 7 dias vê quanto falta, é avisado antes do fim e, no fim, encontra o que montou e os planos. Pedido do Gustavo de 29/12 (três imagens).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Corte | (1) planos e tela do fim; (2) cartão do Início e janela; (3) avisos por e-mail e notificação; (4) telas da equipe e do aluno | Gustavo (pedido) |
| D2 | Fonte de nome, preço e limites | `app/src/dominio/planos.ts` no fluxo do WhatsApp (Starter 59,90 até 30 e 1 pessoa; Premium 79,90 até 50 e 3; Pro 189,90 sem limite e 10). O fluxo online continua com a lista da Central. **Não bate com o seed da Central** (`V3__catalogo_starter_premium_pro.sql`: Starter 79,90, Premium 99,90 e 150 alunos, Pro 189,90); o que vale no painel da Central precisa ser conferido | Claude (o pedido proíbe mudar preço) |
| D3 | Contagem | `GET /minha-conta/resumo` (`CONTA_LER`): alunos ativos e equipe (a mesma conta que aplica o limite), treinos e dietas = planos de alunos e modelos não removidos. Fora da lista do pagamento em atraso | Claude |
| D4 | Recomendado | O menor plano que comporta alunos **e** equipe; sem contagem, ou se nenhum comporta, nada escolhido e sem selo; com zero aluno, escolhido sem a frase | pedido + Claude (zero) |
| D4b | Equipe por plano | 2, 5 e 10 (a landing já mostra; o limite de verdade vem da Central, `membros_equipe`) | Gustavo (29/12) |
| D5 | Quem vê os planos | Como antes: quem tem `CONTA_LER`. No celular, só com a chave de pagamento da plataforma; desligada, só o suporte | pedido; restringir ao administrador não foi pedido |
| D6 | Prazo zera com o app aberto | A tela fica, com a faixa "Seu teste acabou..." e "Continuar"; a próxima navegação leva à tela do fim. O atraso de pagamento troca na hora, como antes | pedido |
| D7 | Já usou o teste e pagamento em atraso | Telas como antes, sem contagem nem planos | pedido ("não quebre") |
| D8 | Um guia só | Durante o teste, quem vê o cartão não vê o bloco "Primeiros passos" (nem marca, acompanhamento, "Ver como o aluno" e os opcionais dele); volta depois de assinar. O Próximo passo continua, e só some sem nenhum aluno, quando repetiria o cartão. **A confirmar**: a outra leitura é devolver o bloco antigo quando os 4 passos estiverem feitos | Claude |
| D9 | O que marca cada passo | Aluno: algum aluno; treino e dieta: algum plano, mesmo rascunho ou modelo (fatos novos `TREINO` e `DIETA` em `GET /primeiros-passos`); chamar: o mesmo `ACESSO` do guia | Claude |
| D10 | Janela | `POST /minha-conta/aviso-do-teste` (só administrador; só plano `TESTE`, o único que fecha sozinho) reserva o dia em `usuario.aviso_do_teste_em` (V472). Conta como vista quando o servidor libera | Claude |
| D11 | Tela livre | Só as listas do menu (`dominio/testeGratis.telaLivreParaJanela`), sem folha, editor pendente, confirmação ou passeio; a janela de Novidades espera a do teste e vice-versa | Claude |

## Passos
- [ ] 1. PR 1: rota de contagem, planos para tocar (tela do fim e Assinatura e faturas), mensagem do WhatsApp, linha do Pay, prazo que zera com o app aberto — commit/run: sem commit. Verificado em 29/12 no PC (base `dd05da3b9`): Java das classes da área, jest relacionado, e2e `assinatura-teste-encerrado` nos modos WhatsApp e online, `tarja-teste-gratis`, `assinatura-e-faturas` e `minha-conta-asaas`; capturas em 390, 1280, 1440 e 1920, claro e escuro. Falta a CI e revisão independente
- [ ] 2. PR 2: cartão do Início e janela dos 2 dias e do último dia — commit/run: sem commit. Verificações de 29/12 no PC no relatório da entrega; falta a CI e revisão independente (migration V472, número provisório)
- [ ] 3. PR 3: e-mail e notificação ao administrador (2 dias antes, último dia e fim), na janela de horário dos lembretes de cobrança; uma vez cada mesmo com job repetido ou reinício (registro no banco); confere a situação na hora; atrasado não sai; só plano `TESTE`; nada retroativo ao publicar; notificação sem nome de aluno nem valor. **Precisa de decisão do dono antes de ligar** (manda e-mail e push a treinador real) — commit/run: —
- [ ] 4. PR 4: telas da equipe ("O teste desta consultoria acabou") e do aluno ("Seu acesso está pausado", "Falar com o treinador" só após senha correta e com contato público); registro offline do aluno preservado e enviado na volta; sem enfeites de fim de ano. O momento do bloqueio não muda — commit/run: —

## Conferido para o PR 3
- Central (`origin/main`, 29/12, `c5449cf`): não há envio de e-mail nem aviso automático de fim de teste no código; o job das 03:00 só bloqueia. Conferir de novo antes do PR 3 (os comunicados são manuais).

## Fora do escopo
- Mudar preço, ligar chave, mexer na Central ou na VPS.

## O que ficou para trás
- Conferir no painel da Central os preços e limites (D2).
- No celular com a chave desligada, o "Pagar pelo WhatsApp" das faturas continua como antes (o pedido cita planos, preços e contratar).
