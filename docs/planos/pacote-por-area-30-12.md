# Pacote da web dividido por área

Situação: Em andamento · Onde: branch `pacote-web-dividido` · Atualizado: 30/12/2026

## Objetivo
A primeira visita baixava um arquivo só, de 14,6 MB (4,4 MB comprimido): o aluno levava junto as telas do treinador. Agora cada
pessoa baixa só a própria área, e a tela de entrada não baixa nenhuma.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Dividir o pacote e mesclar quando pronto | sim | Gustavo, 30/12 |
| 2 | Dividir por área, não por tela | O `asyncRoutes` do Expo Router separa por tela, mas junta num "comum" de 10 MB o que duas telas usam. Por área, o aluno ainda recebe tudo de uma vez e usa sem internet | técnica |
| 3 | Celular e modo de desenvolvimento | Sem mudança: valem as rotas do Expo Router | técnica |

## Medições (30/12, Chromium numa máquina de 2 núcleos, mediana de 5, até a entrada ficar utilizável)
| Conexão | Antes, 1ª visita | Depois, 1ª visita | Antes, seguintes | Depois, seguintes |
| --- | --- | --- | --- | --- |
| 4G (9 Mbps, 170 ms) | 7,8 s | 3,4 s | 1,6 s | 1,4 s |
| Wi-Fi (50 Mbps, 30 ms) | 2,6 s | 1,5 s | 1,3 s | 1,0 s |
| Fibra (200 Mbps, 10 ms) | 1,6 s | 1,1 s | 1,3 s | 1,0 s |

Baixado até a entrada: 4,67 MB → 1,29 MB. Código comprimido (gzip) por pessoa, com a área: antes 4,4 MB; aluno 2,5 MB; treinador 4,3 MB.

## Passos
- [x] 1. Rotas por área (`app/src/roteador/`), pedaço comum fora do HTML e áreas no service worker — PR da branch
- [ ] 2. Conferir em produção a primeira visita e o uso sem internet no celular de um aluno

## Fora do escopo
- `react-native-reanimated` inteiro no pacote inicial (733 KB sem comprimir) e a Ajuda (`ajuda/conteudo.ts`, 378 KB) no comum: são os
  próximos maiores ganhos.

## O que ficou para trás
- Nada.
