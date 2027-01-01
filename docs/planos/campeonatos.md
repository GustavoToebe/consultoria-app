# Campeonatos (desafios de constância e de marca com vídeo)

Situação: Em andamento · Onde: branch `campeonatos-24-12` · Atualizado: 24/12/2026

## Objetivo
A aba "Desafios" vira "Campeonatos": o treinador escolhe **Constância** (o desafio de hoje, com as regras de hoje) ou **Marca**
(quem faz a melhor marca, com vídeo validado pela equipe). Os desafios que já existem viram Constância sem perder nada.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Onde mora | As mesmas tabelas, rotas (`/comunidade/desafios`, `/aluno/comunidade/desafios`) e serviços dos desafios, com `tipo` `CONSTANCIA` ou `MARCA` | Claude |
| 2 | Regras de execução | O campo `descricao`; obrigatório no de Marca | Claude |
| 3 | Divisão no empate (`empate`) | Obrigatória só na Constância (como hoje); opcional na Marca | Claude, a confirmar |
| 4 | Prazo do envio | Vale a **confirmação** do vídeo no servidor até 23:59:59 do último dia (Brasília) | pedido ("pela chegada no servidor") |
| 5 | Tentativa recusada | Conta no limite de tentativas; apagada antes da decisão não conta | Claude, a confirmar |
| 6 | Sair do campeonato | Apaga as tentativas ainda não decididas (e os vídeos). Validadas e recusadas ficam, fora do placar: sair e voltar não zera o limite | Claude |
| 7 | Medalha quando separa por sexo | Uma por aluno: pela colocação na categoria; sem sexo (ou "outro"), pela geral | Claude, a confirmar |
| 8 | Medalha quando o grupo é excluído | Fica (tabela própria, sem ligação com o campeonato) | pedido ("para sempre") |
| 9 | Quem vê o vídeo pela equipe | `COMUNIDADE_MODERAR` (o membro travado em "só os próprios alunos" só dos seus) | pedido |
| 10 | Vídeo do colega | Só o da marca que está no placar, com o dono marcando "mostrar", com o placar visível para quem pede | Claude |
| 11 | Menor ou sem data de nascimento | Vê e lê as regras; não se inscreve, não envia, não recebe o aviso no sino | pedido |

## Modelo de dados
- **V245** (só aditiva): `campeonato_tentativa`; em `comunidade_desafio` as colunas `tipo`, `exercicio_id`, `exercicio_nome` (cópia
  do nome na publicação não muda), `criterio`, `carga_definida_kg`, `tentativas_maximas`, `placar_escondido`, `separa_por_sexo`; em
  `comunidade_desafio_participante` as colunas `mostrar_video`, `categoria`, `posicao_categoria`, `marca_carga_kg`,
  `marca_repeticoes`, `marca_tentativa_id`.
- **V246** (só aditiva): `campeonato_medalha`. Arquivo separado porque o classificador de blue-green só aceita uma tabela nova com FK
  por migration.
- `campeonato_tentativa.id` nasce no aparelho (reenviar não duplica); o nome do objeto no bucket (`video_id`) nasce no servidor:
  `consultorias/<consultoria>/campeonato/<video_id>.mp4`. Vídeo removido = `video_id` nulo, objeto na fila `foto_remocao`.

## Estados
- Campeonato (`situacao`): `RASCUNHO`, `AGENDADO`, `EM_ANDAMENTO`, `EM_VALIDACAO` (Marca depois do fim) ou `PROVISORIO`
  (Constância depois do fim), `ENCERRADO`, `CANCELADO`.
- Tentativa: `ENVIANDO` (vídeo ainda subindo), `AGUARDANDO`, `VALIDADA`, `RECUSADA`. Corrigida = validada com valor diferente do
  enviado (os dois ficam). Envio abandonado por mais de 1 h sai na apuração de hora em hora.
- Marca não congela sozinha: o treinador encerra depois do fim (a partir de 00:05 de Brasília, pela confirmação em curso na virada),
  com a fila zerada.

## Permissões
| Ação | Quem |
| --- | --- |
| Listar e ver placar (equipe) | `TREINO_LER` |
| Criar, publicar, cancelar, encerrar, fila, vídeo, validar, recusar | `COMUNIDADE_MODERAR` |
| Aviso de lesão ativa na fila | também `ALUNO_SENSIVEL_LER` (sem ela o campo não vem) |
| Inscrever, enviar, apagar, mostrar vídeo | o próprio aluno da sessão |

## Privacidade e LGPD
- Colega só vê o nome que a Comunidade já mostra, colocação e marca; vídeo só com "mostrar" ligado (desligado por padrão).
- Peso corporal não entra em nada (não há carga relativa). Sem data de nascimento na resposta.
- Exportação: `comunidade.desafios` (com `tipo` e `mostrarVideo`), `comunidade.tentativasDeCampeonato` e `comunidade.medalhas`
  (o vídeo não sai na exportação).
- Anonimização e "Excluir minha conta": tentativas e medalhas saem, vídeos vão para a fila; a linha congelada do placar vira "Membro".
- Recusar, apagar, sair, envio abandonado e excluir o grupo mandam o vídeo para a fila de remoção. Com a URL de envio ainda
  possivelmente válida (até 20 min depois da emissão), a remoção fica agendada para depois; senão sai na próxima volta.
- Auditoria com resumo fixo, sem nome, carga, motivo nem id de vídeo.

## Contrato

### Equipe
| Rota | Corpo | Resposta |
| --- | --- | --- |
| `GET /comunidade/desafios` | | `Desafio[]` |
| `POST /comunidade/desafios`, `PUT .../{id}` | `DesafioRequest` | `Desafio` |
| `DELETE .../{id}`, `POST .../{id}/publicar`, `/cancelar`, `/premio-entregue`, `PUT .../{id}/revisao` | como hoje | como hoje |
| `POST .../{id}/encerrar` (só Marca) | vazio | `Desafio` |
| `GET .../tentativas` | | `Fila` (contador âmbar e Início = `total`) |
| `GET .../tentativas/{tentativaId}/link` | | `{url, expiraEm}` |
| `POST .../tentativas/{tentativaId}/validar` | `{}` ou `{cargaKg?, repeticoes?}` (corrigir) | `Fila` |
| `POST .../tentativas/{tentativaId}/recusar` | `{motivo, observacao?}` | `Fila` |

### Aluno (`/aluno/comunidade/desafios`)
| Rota | Corpo | Resposta |
| --- | --- | --- |
| `GET /` | | `Desafio[]` |
| `PUT /{id}/participacao` | Marca: `{"aceitouRegras": true}`; Constância: `{}` | 204 |
| `DELETE /{id}/participacao` | | 204 |
| `PUT /{id}/video-publico` | `{"mostrar": true}` | 204 |
| `PUT /{id}/tentativas/{tentativaId}` | `Envio` | `{urlPut, cabecalhos, expiraEm}` (PUT do arquivo, como no vídeo do treino) |
| `POST /{id}/tentativas/{tentativaId}/confirmar` | | `Tentativa` (`AGUARDANDO`); repetir devolve a mesma |
| `DELETE /{id}/tentativas/{tentativaId}` | | 204 (idempotente) |
| `GET /{id}/tentativas/{tentativaId}/link` | | `{url, expiraEm}` |

Medalhas: `GET /aluno/comunidade/perfis/{autorId}` ganha `medalhas: [{titulo, data, posicao, categoria}]` (`GERAL`, `MASCULINO`,
`FEMININO`); ausente quando não há ou o perfil está reservado para quem vê.

### Exemplos
`DesafioRequest` de Marca (`criterio`: `CARGA` = maior carga; `REPETICOES` = mais repetições com `cargaDefinidaKg`, 0 = peso
corporal; `tentativasMaximas` 1 a 10, padrão 3; `podId` nulo = todos). Sem `tipo` = `CONSTANCIA`.
```json
{"tipo":"MARCA","titulo":"Supino de janeiro","descricao":"Pausa no peito. Cotovelos estendidos no fim.","premio":"Uma camiseta",
 "inicio":"2027-01-04","fim":"2027-01-31","podId":null,"exercicioId":"<uuid>","criterio":"CARGA","cargaDefinidaKg":null,
 "tentativasMaximas":3,"placarEscondido":false,"separaPorSexo":true}
```
`Desafio` de Marca visto pelo aluno inscrito (campos ausentes na Constância: `marca`, `podeParticipar`, `mostrarVideo`,
`minhasTentativas`; só da equipe: `paraValidar`, `semSexo`):
```json
{"id":"<uuid>","tipo":"MARCA","titulo":"Supino de janeiro","descricao":"...","premio":"Uma camiseta","empate":"",
 "inicio":"2027-01-04","fim":"2027-01-31","sincronizaAte":"2027-02-01T03:00:00Z","podId":null,"podNome":null,
 "situacao":"EM_ANDAMENTO","participantes":2,"participando":true,"premioEntregueEm":null,"revisao":null,
 "marca":{"exercicioId":"<uuid>","exercicioNome":"Supino reto","criterio":"CARGA","cargaDefinidaKg":null,
          "tentativasMaximas":3,"placarEscondido":false,"separaPorSexo":true},
 "podeParticipar":true,"mostrarVideo":false,
 "placar":[{"posicao":1,"nome":"Ana","voce":true,"cargaKg":62.5,"repeticoes":1,"categoria":"FEMININO","posicaoCategoria":1,
            "videoTentativaId":"<uuid>"}],
 "minhasTentativas":[{"id":"<uuid>","situacao":"VALIDADA","cargaKg":60,"repeticoes":1,"cargaValidadaKg":62.5,
                      "repeticoesValidadas":1,"motivo":null,"observacao":null,"enviadaEm":"2027-01-05T14:00:00Z",
                      "decididaEm":"2027-01-05T18:00:00Z","temVideo":true}]}
```
`Envio`:
```json
{"cargaKg":60,"repeticoes":1,"video":{"tamanho":8123456,"contentType":"video/mp4","duracaoSegundos":22}}
```
`Fila`:
```json
{"total":1,"itens":[{"id":"<uuid>","desafioId":"<uuid>","titulo":"Supino de janeiro","regras":"...","exercicioNome":"Supino reto",
 "criterio":"CARGA","cargaDefinidaKg":null,"alunoId":"<uuid>","alunoNome":"Ana Fictícia","cargaKg":60,"repeticoes":1,
 "enviadaEm":"2027-01-05T14:00:00Z","lesaoAtiva":false,"anteriores":[]}]}
```
Motivos: `AMPLITUDE_INCOMPLETA`, `CARGA_NAO_APARECE`, `VIDEO_CORTADO`, `TEVE_AJUDA`, `EXERCICIO_DIFERENTE`.

### Erros
| Código | HTTP | Quando |
| --- | --- | --- |
| `DESAFIO_INVALIDO` | 422 | cadastro (campo em `fieldErrors`) |
| `TENTATIVA_INVALIDA` | 422 | carga, repetições, motivo ou observação |
| `MIDIA_INVALIDA`, `MIDIA_NAO_ENVIADA` | 422, 409 | vídeo (as mesmas do treino); o envio é descartado |
| `CAMPEONATO_REGRAS` | 422 | inscrever sem aceitar as regras |
| `CAMPEONATO_SO_MAIORES` | 409 | menor de 18 ou sem data de nascimento |
| `CAMPEONATO_SEM_INSCRICAO` | 409 | enviar sem estar inscrito |
| `CAMPEONATO_ENVIOS_FECHADOS` | 409 | antes do início, depois do fim, cancelado ou encerrado |
| `CAMPEONATO_SEM_TENTATIVAS` | 409 | acabaram as tentativas |
| `TENTATIVA_JA_ENVIADA` | 409 | pedir novo envio de tentativa já confirmada (o app trata como enviada) |
| `TENTATIVA_JA_DECIDIDA` | 409 | segundo treinador, ou apagar depois de decidida |
| `CAMPEONATO_EM_ANDAMENTO` | 409 | encerrar antes do fim ou nos 5 primeiros minutos depois dele |
| `TENTATIVAS_PENDENTES` | 409 | encerrar com a fila pendente (a mensagem diz quantas; `paraValidar` no `Desafio`) |

## Rollback
Antes de voltar para a versão anterior da API, confira se há campeonato de Marca aberto: ela não conhece o `tipo` e o fecharia como
Constância 48 h depois do fim.
`select count(*) from comunidade_desafio where tipo = 'MARCA' and publicado_em is not null and encerrado_em is null and cancelado_em is null;`

## Passos
- [x] 1. Plano, migrations V245 e V246, API, regras puras e testes — commit/run: —
- [x] 2. Telas do treinador: aba "Campeonatos" (`AbaDesafios`, `FolhaDoDesafio`): escolher Constância ou Marca, exercício da
  biblioteca, critério, tentativas, placar e separação por sexo (com o aviso `semSexo`); fila "Para validar" com contador âmbar,
  vídeo grande, "Validar", "Corrigir e validar", "Recusar", próxima; botão "Encerrar" que explica a fila; item no Início —
  commit/run: ca7051b22
- [x] 3. Telas do aluno (`CartaoDoDesafio`): regras e aceite; envio com o mesmo seletor e corte do vídeo do treino (extrair a peça);
  tentativas com situação e motivo; "Mostrar meu vídeo aos participantes"; sem internet guarda o preenchido e avisa que o prazo é
  pela chegada no servidor; menor: explicar sem citar idade; medalhas no perfil — commit/run: ca7051b22
- [ ] 4. Junto das telas: `app/src/api/{tipos,rotas}.ts`, `acoesAuditoria.ts` e `categoriasDeAuditoria.ts`
  (`CAMPEONATO_ENCERRADO`, `CAMPEONATO_TENTATIVA_VALIDADA`, `CAMPEONATO_TENTATIVA_CORRIGIDA`, `CAMPEONATO_TENTATIVA_RECUSADA`),
  textos "Desafio" → "Campeonato" nos rótulos, e a Ajuda (com a do assistente regerada) — commit/run: —

## Fora do escopo
- Inscrição paga, dinheiro no app, XP, rank da temporada, recordes do treino, confete, carga dividida pelo peso corporal.

## O que ficou para trás
- Sem teste em Android nem em iOS, e sem vídeo real: o que foi conferido está nos e2e `campeonatos-do-aluno` e `campeonatos-do-treinador` (ca7051b22).
- Resolvido (01/01, branch `arraste-e-rascunho`): o rascunho do envio fica no IndexedDB `treinos-campeonato`
  (`offline/rascunhosDeTentativa`), por usuário, e sai no envio, no "Descartar", ao sair do campeonato e no "Sair". No app nativo
  (aposentado) segue só em memória.
- O treinador não abre pelo placar o vídeo de uma tentativa já validada; só pela fila "Para validar".
- "Validar" na fila não pede confirmação. Decidir se pede.
- Vídeos de campeonato **cancelado** continuam guardados (o pedido só manda remover recusado e apagado). Decidido no plano de 31/12: continuam guardados.
- O link de envio vale 5 min e permite regravar o objeto do mesmo tamanho depois do "confirmar" (mesmo limite do vídeo do treino).
