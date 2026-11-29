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
- [ ] 1. Push no Android: `google-services.json` + `expo.android.googleServicesFile` (Context7, Expo SDK 57: basta a chave, sem plugin a mais); `AVISO_PUSH_FALHOU` neutro (aluno e treinador); docs `build-celular.md` §6 e `push-do-expo.md` — commit/run: —
- [ ] 2. Texto "Pequeno" (90%) em `dominio/preferencias.ts` e `ui/PreferenciasDoApp.tsx`, com testes — commit/run: —
- [ ] 3. Sem "Conta" na barra de baixo do aluno no celular; seta de voltar na `TelaDaConta`; passeio e e2e pelo avatar — commit/run: —
- [ ] 4. Barra de baixo some ao rolar para baixo e volta ao rolar para cima (só aluno, celular, `RolagemComTopo` em modo preencher) — commit/run: —
- [ ] 5. Verificações (typecheck, lint, jest, e2e do aluno), capturas a 390 px do item 4 e relatório ao Gustavo — commit/run: —

## Fora do escopo
- APK novo (`eas build --profile preview --platform android`): só depois do push e com o ok do Gustavo.
- Telas com rolagem própria (MapaDeTreinos, sessão de treino): mantêm a barra fixa.

## O que ficou para trás
- (nada ainda)
