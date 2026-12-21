# App do aluno: tela "Acesso pausado" (ajustes)

Situação: Em andamento (CI pendente) · Onde: main (app do aluno; API só se faltar dado, sem migration) · Pedido do Gustavo em 21/12/2026 · Bloco 16 da coordenação

## Pedido

1. **Título e texto:** título "Seu acesso está pausado" (sem "Quite aqui"); subtítulo "Ele volta assim que a cobrança vencida for paga."; tom tranquilo, sem bronca.
2. **Total para voltar, em destaque:** cartão no topo "Para liberar o acesso" + valor grande (ex.: "R$ 279,00", fonte do app com algarismos tabulares, NÃO mono) + "1 cobrança vencida". Soma só as vencidas que bloqueiam.
3. **Ação principal pela forma de pagamento da cobrança:**
   - Com link de pagamento (Asaas/InfinitePay): botão principal "Pagar agora" (abre o link). Mais de uma vencida: "Pagar R$ X" para cada uma, ou link único se existir.
   - Sem link (o treinador registra à mão): botão principal "Falar com meu treinador" (WhatsApp do treinador/consultoria com a mensagem pronta "Oi! Meu acesso está pausado e quero regularizar a cobrança de 09/2026."). Texto: "Seu treinador combina a forma de pagamento com você e registra quando receber."
   - "Verificar meu acesso" vira botão secundário ("Já paguei · verificar"); "Sair" fica discreto.
4. **Lista de cobranças:** vencidas primeiro, selo vermelho "Vencida há 87 dias" (tempo relativo, dica com a data). A vencer separadas numa seção "Próximas", mais discreta: selo neutro "Vence em 4 dias" (aguardando o aluno = neutro, sem âmbar) e a linha "Não bloqueia seu acesso.". Valores com algarismos tabulares.
5. **Depois de pagar:** "Já paguei · verificar" consulta o status. Se ainda não caiu: "Ainda não recebemos a confirmação. Pagamentos por PIX costumam cair em minutos; por boleto, até 2 dias úteis." (usar a regra real de cada meio).

## Passos

- [ ] P1. Ler a tela atual, a API que a alimenta e as regras de pausa por atraso (AGENTS.md: "Pausar acesso do aluno por atraso", `pagarPermitidoNaPlataforma`, pagamento no iOS); regra pura em `dominio/` (soma só das vencidas que bloqueiam, tempo relativo, escolha da ação por forma de pagamento, mensagem do WhatsApp) com teste — feito no commit a2b8b061e; run da CI: pendente
- [ ] P2. Tela (executor-front): cartão de total, ação principal, lista Vencidas/Próximas, verificação com mensagem por meio, temas claro e escuro, 390 e 1280 px, e2e — feito nos commits 54747fdc8 e 4e5f90e90; run da CI: pendente (e2e e capturas não rodados localmente)
- [ ] P3. Se faltar dado na API (link por cobrança, WhatsApp da consultoria, forma de pagamento), campo aditivo sem migration, com teste A/B e revisão — não foi preciso: link por cobrança (`/aluno/financeiro/cobrancas/{id}/link`, link do plano, checkout do Overtraining Pay), WhatsApp e e-mail (`GET /eu`) e formas (`formasDePagamento`) já chegam ao app; nenhum contrato novo

## Regras

- Não tocar nos arquivos de pagamentos do treinador (Bloco 10, de outra sessão): `FinanceiroService`, `LancamentoService`, `ContratacaoService`, `VisaoGeral.tsx`, `AbaLancamentos.tsx`.
- Respeitar o iOS: "Pagar" no celular segue `PAGAMENTOS_PAGAR_NO_IOS`/`_ANDROID`; se o link não puder abrir no aparelho, a ação principal vira "Falar com meu treinador".
- Atraso nunca bloqueia sozinho; a pausa por ATRASO é a que o treinador/Financeiro ligou.

## Decisões da execução (21/12)

- Sem boleto na mensagem do "Já paguei · verificar": o app não oferece boleto (a fatura do Asaas é Pix ou cartão). Overtraining Pay e InfinitePay: "Pagamentos por Pix ou cartão costumam ser confirmados em minutos."; link do treinador, Pix na chave dele e o combinado: "Seu treinador confirma o pagamento feito direto a ele quando receber, e o acesso volta sozinho."
- A cobrança da Kiwify vencida não segura a pausa (regra do servidor) e fica em Próximas, com o selo "Cobrança automática".
- Várias vencidas com link: "Pagar R$ X" por cobrança, a mais antiga com a cor da marca (um primário só); as demais ações da cobrança (Pix, outra forma) ficam na linha dela.
- Celular com a chave da loja desligada (D16): sem frase de pagamento; o contato é a ação principal e o botão continua "Verificar meu acesso".
- A "dica com a data" é a data escrita na linha ("Venceu em 05/10/2026"), também no nome acessível: hover não chega no toque.
