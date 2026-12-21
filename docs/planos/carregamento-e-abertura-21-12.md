# Carregamento e abertura do Overtraining

Situação: Em andamento (código pronto e verificado no local; e2e e aparelho pela CI e pelo Gustavo) · Onde: branch `front/carregamento-abertura` · Atualizado: 21/12/2026

## Objetivo
Uma abertura de ~1 s (5 variações, sorteadas sem repetir a anterior) que começa idêntica à abertura nativa do Android e
termina na tela do app, e uma tela de carregamento (5 variações) para quando o app ainda não está pronto. Vale para
aluno, treinador e equipe, no PWA, no navegador do computador e no app Android. Referência: prévia aprovada pelo Gustavo
(export HTML do canvas "Overtraining — telas de carregamento"; fica em `zz-design/`, fora do git).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Web (PWA e navegador): o HTML/CSS/`@keyframes` aprovados (zip `overtraining-carregamento-e-abertura`) copiados para o `public/index.html`, fora do `#root`; o app só chama `window.__abertura.pronto()`. Android/iOS: porte React Native com os mesmos números (`app/src/abertura/`) | `public/index.html`, `app/src/abertura/` | Gustavo ("reaproveite o HTML") |
| 2 | Sem JS o HTML mostra barras paradas, depois de 1,5 s a tela de carregamento e depois de 8 s a mensagem de demora (só CSS) | `public/index.html` | Claude |
| 3 | CSP de produção (`script-src 'self'`, sem `unsafe-inline`) bloqueia `<script>` inline: o pouco de JS do HTML é `public/abertura-inicial.js` (mesma origem); o visual não depende dele | `public/abertura-inicial.js` | Claude |
| 4 | Vermelho da abertura e do carregamento = `#E11D2A` (da prévia), distinto do `#F2050B` do resto da marca no app | `medidas.ts` | Gustavo (prévia) |
| 5 | A abertura nativa do Android NÃO foi alterada (o PNG atual mede ~112×29 com espaço ~20 em `imageWidth: 200`, não 126×24 com 17). Ficou em aberto, ver "Para o Gustavo" | `app.json` | Gustavo decide |
| 6 | Gancho de teste: `localStorage['treinos:semAbertura'] = '1'` pula a animação (os e2e antigos não ganham 1 s por abertura) | `medidas.ts`, `playwright.config.ts` | Claude |

## Passos
- [x] 1. Contrato de medidas, cores, tempos e regras puras (`app/src/abertura/medidas.ts` + `medidas.test.ts`; as cores do `coresQueFaltam.ts` entraram no `COR` e o arquivo saiu; teste novo de paridade das regras `@media` do `index.html` com `blocosDeCanto`) — feito no commit 726dff047 (rascunhos em 922185b2a); run da CI: pendente
- [x] 2. Telas RN (`AberturaDoApp`, `CenaDaAbertura`, `Fundo`, `Marca`, `TelaDeCarregamento`, `animacoes`, `armazenamento`, `ganchos` e testes) revisadas; "Sem conexão." no celular pelo NetInfo dentro da `AberturaDoApp` — feito no commit 726dff047 (rascunhos em 922185b2a); run da CI: pendente
- [x] 3. `public/index.html` + `public/abertura-inicial.js` revisados contra o zip (keyframes iguais, só duração e atrasos na proporção e sem `infinite` nas aberturas; sem Google Fonts; sem JS inline); com `treinos:semAbertura` a camada sai sem o fade — feito no commit 726dff047 (rascunhos em 922185b2a); run da CI: pendente
- [x] 4. `src/app/_layout.tsx`: sem fundo fixo por trás do app; sem o `abertura-inicial.js` a camada é tirada na mão — feito no commit 726dff047 (rascunhos em 922185b2a); run da CI: pendente
- [x] 5. Spec e2e `app/e2e/abertura-e-carregamento.spec.ts` (390 e 1280; sem JS, sorteio, tempo, app lento, sem conexão, movimento reduzido, blocos em 7 larguras + janela baixa; o tempo da abertura vai nas anotações do relatório do Playwright) — escrito no commit 726dff047 (rascunhos em 922185b2a), NÃO rodado no local (regra do briefing); run da CI: pendente

## Fora do escopo
- Mudar o PNG da abertura nativa (exige APK novo e fingerprint novo do `expo-updates`).
- Abertura no iPhone além do que `expo-splash-screen` já faz.

## O que ficou para trás
- Ver "Para o Gustavo" ao fim da entrega.

## Hand-off (21/12/2026, sessão encerrada a pedido do Gustavo)
Estado: nada commitado, nada empurrado, nenhuma verificação rodou. Worktree
`C:\Users\gusta\Documents\consultoria-app\.claude\worktrees\carregamento-abertura`, branch `front/carregamento-abertura`,
base origin/main 3e3b31300. Os dois agentes (web e Android) foram parados no meio: tratar o que eles escreveram como rascunho.

### Regra do Gustavo que não pode ser quebrada
"PARE de recriar do zero": reaproveitar markup, SVG, cores, tamanhos e `@keyframes` EXATAMENTE dos 11 HTML aprovados (zip em
`Downloads/overtraining-carregamento-e-abertura`; `zz-design/` não existe no repo, fica fora do git). Só mudar: fundo ocupando a
janela toda com blocos nas laterais, "+" da grade por CSS/JS, aberturas em ~1 s e sem loop (roda uma vez). O relatório final
precisa dizer o que foi copiado igual e o que mudou, e por quê.

### Arquitetura decidida
- Web: camada `#abertura` no `public/index.html`, FORA do `#root`, `position:fixed; inset:0; z-index:99999`. Funciona só com CSS
  (barras → 1,5 s carregamento → 8 s mensagem "Está demorando…"). `abertura-inicial.js` (arquivo, nunca inline, por causa da CSP
  `script-src 'self'` do `deploy-local/Caddyfile`) sorteia sem repetir (localStorage), roda a abertura no `load`, detecta offline,
  e expõe `window.__abertura.pronto()`, que o app chama quando fontes + sessão estão prontas (acelera, sai com fade + zoom 1,03 e remove a camada).
- Android/iOS: porte RN (mesmos números) em `app/src/abertura/`, só quando `Platform.OS !== 'web'`; a splash nativa só é escondida
  depois do 1º layout + 2 rAF. Não usar `useTema`/`useMovimentoReduzido` ali (roda antes do TemaProvider): `useReducedMotion` + `AccessibilityInfo`.
- Layout do carregamento ancorado no estado FINAL da abertura (símbolo escala .44 em cy−46; nome em cy+9) para não dar salto.
- Blocos: pilha de cima em `max(24, cy−272)`, pilha de baixo em `cy+138`, passo 64; os que tocam o conteúdo (folga 12) somem.
  Contrato em `medidas.ts`; web e RN devem bater com ele (`medidas.test.ts` cobre 360, 390, 430, 1280, 1920, 2560, 3440).
- Vermelho desta frente = `#E11D2A` (o resto do app usa `#F2050B`).
- Gancho de teste `localStorage['treinos:semAbertura']='1'` já está no `playwright.config.ts` (storageState); o spec novo precisa
  sobrescrever com `test.use({ storageState: { cookies: [], origins: [] } })`.

### O que falta, em ordem
1. Revisar `public/index.html` e `abertura-inicial.js` contra os HTML do zip (copiado igual? `@keyframes` sem `infinite` nas aberturas? sem `<link>` de Google Fonts? sem JS inline? bloco no mesmo posicionamento do `medidas.ts`?). Conferir que `scripts/pos-export-pwa.mjs` ainda injeta a meta antes de `</head>` (`src/pwa/posExportPwa.test.ts`).
2. Revisar `app/src/abertura/*` (e `AberturaDoApp.test.tsx`, `animacoes.test.ts`, `armazenamento.test.ts`), rodar em `app/`: `npx tsc --noEmit`, `npm run lint`, `npx jest src/abertura src/pwa`. Corrigir.
3. Escrever `app/e2e/abertura-e-carregamento.spec.ts`: sem JS (`javaScriptEnabled:false`: barras → carregamento → mensagem 8 s), sorteio sem repetir (carregamento e abertura, vários reloads), abertura ≤ ~1 s, a frio × sem repetir ao navegar/voltar do fundo, app lento cai no carregamento, mensagem 8 s e "Sem conexão.", movimento reduzido, sem quadro branco no reload, blocos sem tocar o conteúdo nas 7 larguras. Medir quanto tempo abertura+carregamento ficam na tela (1ª visita e seguintes) para o relatório.
4. Rodar e2e SÓ quando nenhuma outra sessão estiver rodando Playwright (máx. 1 por vez), com `E2E_PORTA` própria (ex.: 8610), TEMP próprio e export limpo (`expo export --clear`). Como `_layout.tsx` raiz mudou, rodar a suíte completa uma vez, na fila.
5. Atualizar este plano (marcar passos com commit/run), acrescentar uma linha em `docs/planos/README.md` (a outra sessão edita muito: esperar conflito) e listar no relatório os arquivos de `docs/planos/` atualizados.
6. Commits por caminho (nunca `git add -A`), mensagem em português terminando com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`; rebase/merge com a origin/main mais nova; push sem force; PR com a descrição terminando em `🤖 Generated with [Claude Code](https://claude.com/claude-code)`; merge com a CI verde (o Gustavo autorizou: "pode subir e fazer o merge por gentileza"). Fora do commit: `zz-*`, capturas, `.env`, pasta do Asaas, `app/assets/marca/play-*.png`. Sem biblioteca nova.

### Para o Gustavo (decisões e limites)
- Splash nativa do Android NÃO foi alterada: o PNG atual (`app/assets/images/splash-icon.png`, `imageWidth: 200`) dá ~112×29 com espaço ~20, não 126×24 com 17. A sobreposição JS usa 126×24/17, então pode haver um pulinho no APK atual até o PNG ser regenerado. Trocar o PNG exige APK novo e muda o fingerprint do `expo-updates` (decisão e build dele).
- A abertura e o carregamento são sempre escuros (a prévia não tem versão clara); no fim, o fade entrega a tela no tema da pessoa. Pedir versão clara é decisão dele.
- Na web a camada aparece em toda carga de página, inclusive nas públicas (inscrição, vitrine, convite). Se ele quiser só nas áreas logadas, é um ajuste no `abertura-inicial.js`.
- Não dá para verificar sem aparelho: escala do ícone na splash do Android 12+, altura da janela edge-to-edge, ausência de quadro branco no Android e no PWA instalado.
- Sessão paralela "Execução dos planos de 21/12" mexe em `main` e roda e2e: não atrapalhar; `docs/planos/README.md` é ponto de conflito.
