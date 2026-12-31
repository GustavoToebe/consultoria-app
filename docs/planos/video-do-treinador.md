# Vídeo próprio do treinador no exercício

Situação: Em andamento · Onde: branch `video-do-treinador` · Atualizado: 30/12/2026

## Objetivo
O treinador envia um vídeo curto dele para um exercício da biblioteca e o aluno que tem esse exercício no plano publicado assiste
dentro do app. Segundo passo do [vídeo do exercício dentro do app](video-no-treino.md).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| V1 | Espaço por consultoria | 1 GB (variável de ambiente), com o uso à vista; 422 quando cheio | Gustavo |
| V2 | Compressão no navegador | Mediabunny, carregado só no envio e dizendo quanto pesou | Gustavo |
| V3 | Vídeo acima de 20 s | Cortar na tela, reaproveitando `FolhaDeCorte` e `reguaDeCorte` | Gustavo |
| V4 | Sem compressão | Regravar sem som e sem metadados; se não der, recusar com mensagem clara. O servidor confere que não há localização | Gustavo |
| V5 | Cópia no aparelho | Até 100 MB, apagando o mais antigo | Gustavo |
| V6 | Chave do objeto | Um `videoId` novo a cada envio | Gustavo |
| D1 | Limites | MP4, até 5 MB e 20 s (o servidor aceita até 20,5 s: o corte termina no quadro) | Gustavo; a folga, a sessão |
| D2 | Localização | O servidor recusa **todo** bloco de metadados, não só o de GPS, além de trilha que não seja de vídeo ou som, MP4 fragmentado e QuickTime | sessão, a conferir |
| D3 | Quem envia e remove | Equipe com `BIBLIOTECA_ALTERAR`; ver com `BIBLIOTECA_LER`; o aluno, só o do plano publicado dele | Gustavo |

## Passos
- [x] 0. Armazenamento liberado no site para envio e reprodução — feito e testado em 30/12
- [x] 1. API, migration V613 e regras — 31/12: 23 classes da área verdes (210 testes) e as duas do vídeo 5 vezes; sem commit
- [x] 2. Telas do treinador (enviar, cortar, trocar, remover, uso, aviso "só vídeo seu ou com autorização de quem aparece") — 31/12, sem
  commit; `e2e/exercicio-video.spec.ts`
- [x] 3. Telas do aluno e cópia no aparelho (V5) — 31/12, sem commit; mesmo spec
- [x] 4. Ajuda, novidade e auditoria no app — 31/12, sem commit
- [ ] 5. CORS do bucket com `GET`, aplicado pelo Gustavo e conferido antes de mesclar — —

## Fora do escopo
- Capa (imagem do vídeo): não entra no passo 1.

## O que ficou para trás
- Exercício inativado continua com o vídeo (o plano publicado ainda o usa) e o espaço segue contando; a lista da biblioteca não mostra
  inativos, então não há tela para removê-lo.
- App instalado (Android e iOS): não envia nem guarda a cópia do vídeo; só toca com internet. Falta conferir lá quando houver APK.
- Sem codificador H.264 no navegador, o arquivo H.264 é só regravado: mantém a resolução original e precisa caber em 5 MB e 20 s.

Revisão independente de 31/12: sem defeito grave. Entraram o teto de 200 envios por consultoria em 24 h, o recomeço do envio em 404 e o navegador sem `AbortSignal.timeout`. CSP de produção conferida (`blob:` e armazenamento). Falta o `GET` no CORS. App de computador: a política dele não libera o armazenamento nem `blob:`; resolver antes da próxima versão (o vídeo próprio não toca lá e encobre o do YouTube).
