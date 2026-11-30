# Rodada de correção do APK (29/11)

Situação: Em andamento · Onde: branch `rodada-apk-29-11` (base `05a22b88`, sem push) · Atualizado: 29/11/2026

## Objetivo
Corrigir o que o Gustavo e o Vitor viram no APK: o aviso (push) não ativa no Android, o texto não tem tamanho menor, a aba "Conta" ocupa a barra de baixo do aluno no celular e a barra poderia sair da frente ao rolar. Não mexe em `api/`.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| R1 | `google-services.json` entra no repositório | Sim: não é segredo forte (vai dentro do APK; a documentação da Expo diz que pode ser commitado). Chave FCM V1 fica só no EAS, nunca no git | Gustavo, 29/11 |
| R2 | Tamanho "Pequeno" | Só 90% (85% deixaria legendas de 12 px com ~10 px) | Gustavo, 29/11 |
| R3 | "Conta" sai da barra de baixo do aluno só no celular (< 768) | Menu lateral (tablet/web) mantém; no celular entra pelo avatar do Início | Gustavo, 29/11 |
| R4 | Esconder a barra de baixo ao rolar (aluno, celular) | Commit separado e por último, para poder ficar de fora; decisão de subir conforme as capturas | Gustavo, 29/11 |

## Passos
- [x] 1. Push no Android: `google-services.json` + `expo.android.googleServicesFile` (Context7, Expo SDK 57: basta a chave, sem plugin a mais); `AVISO_PUSH_FALHOU` neutro (aluno e treinador); docs `build-celular.md` §6 e `push-do-expo.md` — commit `d2fb2c85` (local)
- [x] 2. Texto "Pequeno" (90%) em `dominio/preferencias.ts` e `ui/PreferenciasDoApp.tsx`, com testes; pisos de 46 px no campo da série e de 44 px na faixa do mural — commit `23a04da7` (local)
- [x] 3. Sem "Conta" na barra de baixo do aluno no celular; seta de voltar na `TelaDaConta`; passeio e e2e pelo avatar; "Conhecer o menu" da Ajuda volta ao Início no celular — commit `ef5d87d2` (local)
- [x] 4. Barra de baixo some ao rolar para baixo e volta ao rolar para cima (só aluno, celular, `RolagemComTopo` em modo preencher; regra em `dominio/barraAoRolar`, `ui/BarraAoRolar`) — commit `baa7bbc0` (local, separado: dá para ficar de fora)
- [x] 5. Verificações em `baa7bbc0`: `tsc` ok, lint 0 erros (10 avisos antigos), jest 579 suítes/15.977 testes ok, e2e completa 4.264 passaram, 427 ignorados, 4 falhas: 3 intermitências (`financeiro-visao-geral-19-11`, `lista-alunos-filtros`, passam isoladas) e `visualizador-de-fotos` (corrigido no teste, commit `ceb010ef` local; 132/132); `aluno-barra-ao-rolar.spec.ts` 9/9. Capturas (29, 390 px) em `Documents/capturas-rodada-apk-29-11/`. Sem push, aguardando o ok do Gustavo

## Fora do escopo
- APK novo (`eas build --profile preview --platform android`): só depois do push e com o ok do Gustavo.
- Telas com rolagem própria (MapaDeTreinos, sessão de treino): mantêm a barra fixa.

## O que ficou para trás
- Cronômetro de descanso (`BarraDescanso`) some junto com a barra ao rolar fora da tela do exercício: decisão do Gustavo.
- Não verificado: Android e iOS reais, TalkBack/VoiceOver, desfoque do `Vidro` no iOS com conteúdo por baixo, 1280 px renderizado com o provedor inativo.
- Rótulos dos eixos dos gráficos ficam com 10 px no Pequeno; piso de 11 se pesar.
- `AVISO_PUSH_NAO_DESLIGOU` segue citando a internet (desligar depende do servidor).
- `build-celular.md` §6 ainda diz push desligado (`TREINOS_PUSH_HABILITADO=false`); pela regra de 28/11 vem ligado por padrão.
- Antes do push: merge do `origin/main` (já tem a adoção do fundador) na branch.
