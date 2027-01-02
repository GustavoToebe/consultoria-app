# Teste grátis: contagem, avisos e tela do fim

Situação: Em andamento (PRs 1 e 2 na `main`, #602; PR 3 e a parte de API/regra do PR 4 na `main`, #678; telas do PR 4 prontas, sem commit) · Onde: branch `teste-gratis-pr4` · Atualizado: 01/01/2027

## Objetivo
Quem está no teste de 7 dias vê quanto falta, é avisado antes do fim e, no fim, encontra o que montou e os planos. Pedido do Gustavo de 29/12 (três imagens).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Corte | (1) planos e tela do fim; (2) cartão do Início e janela; (3) avisos por e-mail e notificação; (4) telas da equipe e do aluno | Gustavo (pedido) |
| D2 | Fonte de nome, preço e limites | `app/src/dominio/planos.ts` no fluxo do WhatsApp (Starter 59,90 até 30 e 2 pessoas; Premium 79,90 até 50 e 5; Pro 189,90 sem limite e 10). O fluxo online continua com a lista da Central. Central conferida em 29/12: mesmos preços e limites (D16) | Gustavo (D16) |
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
| D12 | Quando cada aviso sai | "Faltam 2 dias" na véspera do último dia (a mesma conta da janela), no último dia e no dia seguinte; de hora em hora, das 9h às 20h de Brasília | Claude |
| D13 | Uma vez cada | O item do sino é a trava (único por pessoa e `momento:último dia`), gravado antes do envio; sem segunda tentativa. Sem migration. Teste prorrogado ganha avisos da data nova | Claude |
| D14 | Nada retroativo | "Acabou" só vai a consultoria que teve o aviso do último dia (cobre o primeiro dia ligado e quem já tinha usado o teste). Servidor fora o último dia inteiro: o "acabou" não sai | Claude |
| D15 | Avisos ligados | Sim (`TREINOS_TESTE_GRATIS_AVISOS_AGENDADOS`, padrão ligado) | Gustavo (31/12) |
| D16 | "Escolher plano" | `/treinador/minha-conta?de=aviso`: quem não está logado vai aos planos depois do login (`dominio/destinoDoLink`) | pedido |

## Contrato do PR 4 (para as telas)
- `403 ACESSO_BLOQUEADO` do teste encerrado: `fieldErrors[0].field = "TESTE_ENCERRADO"` (como antes). **Equipe:** só ele.
- **Aluno:** mais `{field:"PAPEL", message:"ALUNO"}` e, só na entrada com senha, código ou convite (nunca na renovação), `{field:"WHATSAPP_DO_TREINADOR", message:"<número como no /eu>"}` se a consultoria tiver WhatsApp.
- No app: `bloqueioDoTeste(erro)` (`dominio/testeEncerrado`) devolve `{aluno, whatsappDoTreinador}` ou `null`; serve também para o erro de `bloqueioDaUltimaRenovacao()`. Quem vale é o `PAPEL`, não a entrada usada (aluno pode entrar pela do treinador).
- Telas: equipe "O teste desta consultoria acabou" (nada apagado, fale com o administrador); aluno "Seu acesso está pausado" (treino guardado, fale com o treinador; sem falar de teste, plano ou dinheiro; a mensagem do servidor continua a de sempre); "Falar com o treinador" só com `whatsappDoTreinador`; "Entrar com outra conta"; sem enfeites de fim de ano. O momento do bloqueio não muda.
- **Sem internet:** nada a fazer no envio. A sessão cai (401, renovação 403) como "recusada", `reterSoAFila` guarda o que falta e o envio segue quando o mesmo aluno entrar de novo. **Vale por 30 dias** (`DIAS_FILA_RETIDA`): a tela não deve prometer mais que isso.

## Passos
- [ ] 1. PR 1: rota de contagem, planos para tocar (tela do fim e Assinatura e faturas), mensagem do WhatsApp, linha do Pay, prazo que zera com o app aberto — commit/run: sem commit. Verificado em 29/12 no PC (base `dd05da3b9`): Java das classes da área, jest relacionado, e2e `assinatura-teste-encerrado` nos modos WhatsApp e online, `tarja-teste-gratis`, `assinatura-e-faturas` e `minha-conta-asaas`; capturas em 390, 1280, 1440 e 1920, claro e escuro. Falta a CI e revisão independente
- [ ] 2. PR 2: cartão do Início e janela dos 2 dias e do último dia — commit/run: sem commit. Verificações de 29/12 no PC no relatório da entrega; falta a CI e revisão independente (migration V472, número provisório)
- [ ] 3. PR 3: e-mail, notificação e sino ao administrador (`integracao/AvisosDoTeste`, `push/PushDoTeste`), sem migration — commit/run: sem commit. Verificações de 01/01/2027 no relatório da entrega; falta CI, revisão independente e reconferir na Central (`origin/main`) que ela segue sem aviso automático de fim de teste
- [x] 4. PR 4 (API e regra no #678; telas em `ui/FimDoTesteNaEntrada`, na entrada e nos dois convites): telas da equipe ("O teste desta consultoria acabou") e do aluno ("Seu acesso está pausado", "Falar com o treinador" só após senha correta e com contato público); registro offline do aluno preservado e enviado na volta; sem enfeites de fim de ano. O momento do bloqueio não muda — commit/run: sem commit. Verificações de 01/01/2027 no relatório da entrega (e2e `fim-do-teste-na-entrada`; capturas `item28-*` em 390 e 1366, claro e escuro); faltam a CI e a revisão independente

## Conferido para o PR 3
- Central (`origin/main`, 29/12, `c5449cf`): não há envio de e-mail nem aviso automático de fim de teste no código; o job das 03:00 só bloqueia. Conferir de novo antes do PR 3 (os comunicados são manuais).

## Fora do escopo
- Mudar preço, ligar chave, mexer na Central ou na VPS.

## O que ficou para trás
- Avisos (PR 3): aluno pode perder a fila guardada se o acesso só voltar depois de 30 dias (o pedido diz "não pode ser apagado"); o push ignora a preferência "pontos de atenção".
- Preços e limites da Central conferidos em 29/12 (D2).
- No celular com a chave desligada, o "Pagar pelo WhatsApp" das faturas continua como antes (o pedido cita planos, preços e contratar).
