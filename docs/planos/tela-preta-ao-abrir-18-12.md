# Tela preta ao abrir o app (Android) — 18/12/2026

Relato do Gustavo (vídeo de 15 s, celular Samsung, app "Overtraining" instalado): ao tocar no ícone o app abre e fica numa **tela preta vazia** (sem logo, sem tela de entrada, sem mensagem de erro). Não chega ao login. Visto em dois ciclos de abrir/fechar no vídeo. Nada foi investigado no código ainda: este arquivo é para quem pegar o caso no PC.

## O que conferir (em ordem)
1. **OTA ruim?** `cd app && npx eas-cli update:list --branch production` — ver se saiu uma atualização recente. Se sim, reverter (`update:republish` do grupo anterior ou `update:roll-back-to-embedded`, ver AGENTS.md, item OTA). A correção/estrago chega na 2ª abertura, o que bate com "abre e fica preto".
2. **Runtime incompatível:** conferir se a `Runtime version` da última atualização é a do APK instalado (`eas build:view <id>`). Mudança em `app.json`/`package.json` (inclusive a lista de `scripts`) troca o fingerprint.
3. **Crash na subida do JS:** com o celular no USB, `adb logcat *:E | grep -i -E "overtraining|ReactNative|expo"` ao abrir o app (procurar erro de módulo nativo ou exceção antes do primeiro render).
4. **API/sessão:** abrir `https://overtraining.app` no navegador do celular e ver se o login entra (separa problema do app de problema da API). A abertura offline usa o perfil salvo; tela preta pode ser perfil salvo num formato que o código novo não lê (`dominio/perfilDaSessao`, `SessaoProvider`).
5. **Mudanças recentes no arranque** (app.json, package.json, `_layout`, sessão) a partir de 10/12: `735d4a048` (16/12, teste grátis/exercícios/foto), `c6359c301` (15/12, modal de dados de cobrança do teste), `b8836abf1` (15/12, cadastro em 3 passos). Ver se algum mexeu em módulo nativo.
6. Testar o mesmo APK após limpar os dados do app (Configurações do Android › Apps › Overtraining › Armazenamento › Limpar dados): se abrir, o problema é estado salvo no aparelho.

## Dados que faltam
- Versão do APK instalado e se foi atualizado hoje.
- Se acontece só neste aparelho ou em outros alunos (ver se há mais relatos).
