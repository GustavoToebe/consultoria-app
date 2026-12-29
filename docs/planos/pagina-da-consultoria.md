# Página da consultoria, avaliações e antes e depois

Situação: Em andamento (servidor pronto, faltam as telas) · Onde: branch vitrines-publicas · Atualizado: 29/12/2026

## Objetivo
A vitrine ganha a aba Consultorias ao lado de Profissionais. Cada consultoria pode publicar uma página com capa, nota dos alunos,
antes e depois autorizados, equipe e "Quero conversar". Aprovado pelo Gustavo em 29/12 (imagens `vitrines-1` a `vitrines-3`).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Publicação | Chave própria; ligar a loja não publica a consultoria. O código do link é o mesmo da loja | agente, 29/12 |
| 2 | Quem avalia | Só o aluno logado, uma avaliação por aluno, sem prazo de carência | agente, 29/12 (carência: pergunta em aberto) |
| 3 | Texto | Só aparece depois que a consultoria o escolhe; editar tira da página. A nota publicada conta sempre | agente, 29/12 |
| 4 | Sem o "publicar" do aluno | Não entra na média nem aparece para a equipe | agente, 29/12 |
| 5 | Fotos | "Sim" próprio do aluno, separado do uso de imagem; revogar o uso de imagem retira também o da página | agente, 29/12 |
| 9 | Idade | Fotos só de maior de 18 com data de nascimento no cadastro; conferido ao autorizar, ao montar e em toda leitura da imagem | revisão, 29/12 |
| 6 | Rosto | Sem a autorização do rosto, a equipe tem de afirmar `semRosto` (não há detecção de rosto) | agente, 29/12 |
| 7 | Alunos ativos | Só com a chave ligada; de 10 em 10, para baixo (abaixo de 10, exato) | rascunho da nuvem |
| 8 | "A partir de" | Menor plano mensal à mostra na inscrição; não divide plano de outro período | agente, 29/12 |

## Passos
- [x] 1. Servidor: migrations V631 a V635, rotas, exportação, anonimização e testes. Commit: —
- [ ] 2. Telas públicas (lista com as duas abas e página da consultoria)
- [ ] 3. Telas do aluno (avaliar e autorizar fotos)
- [ ] 4. Tela do treinador (o que aparece, ordem, capa, resultados)
- [ ] 5. Textos de termos e privacidade aprovados pelo Gustavo

## Contrato das rotas
Erro de validação é 422 com `codigo` e `fieldErrors` (exceção: `POST .../interesse`, abaixo). Recurso de outra consultoria é 404. Imagens são JPEG com `no-store`; `largura` fora de 480, 800 e 1200 é 400 `LARGURA_INVALIDA`. Acima do limite por IP, as rotas públicas dão 429 com `Retry-After`.

Texto livre (apresentação, especialidades, cidade e texto da avaliação) com telefone, e-mail ou documento é recusado com 422 no campo.

### Público (sem login; limite por IP; 503 `MARKETPLACE_INDISPONIVEL` com a chave desligada)
| Rota | Resposta |
| --- | --- |
| `GET /publico/consultorias?online&presencial&uf&cidade&especialidade&comPreco&precoAte&busca&pagina` | `{consultorias[], total, pagina, tamanho}` (24 por página, mais bem avaliadas primeiro). Item: `{codigo, marca{nome,corPrimaria,fonteTitulo,temaPadrao,logoUrl}, atendeOnline, atendePresencial, cidade, uf, especialidades, nota{media,total}\|null, alunos\|null, temCapa, capaAtualizadaEm}` |
| `GET /publico/consultorias/{codigo}` | `{codigo, marca, apresentacao, especialidades, atendeOnline, atendePresencial, cidade, uf, atendeDesde, alunos, precoMensalCentavos, instagram, temWhatsapp, temCapa, capaAtualizadaEm, secoes[], notas{media,total,porNota[5..1]}\|null, avaliacoes[] (até 6), totalDeTextos, resultados[{id,intervaloDias}], equipe[{codigo,nome,especialidades,registroConferidoEm,temFoto,fotoAtualizadaEm,atendimentos[{codigo,nome,duracaoMinutos}]}], textoConsentimento}` |
| `GET .../{codigo}/avaliacoes?pagina` | `{avaliacoes[{nota,texto,nome,iniciais,mesesDeAluno\|null}], total, pagina, tamanho}` (20 por página) |
| `GET .../{codigo}/capa?largura=480\|800\|1200` | imagem |
| `GET .../{codigo}/resultados/{id}?largura` | imagem 1080x720, duas metades; o app escreve "Antes" e o intervalo por cima |
| `POST .../{codigo}/interesse` `{nome, whatsapp, ciencia, turnstileToken, textoConsentimento}` | 202 `{mensagem, whatsapp\|null}`; 400 para nome, WhatsApp ou texto do consentimento ausente ou inválido e `CIENCIA_OBRIGATORIA`; 409 `CONSENTIMENTO_MUDOU`; 400 `VERIFICACAO_HUMANA`, 503 `VERIFICACAO_INDISPONIVEL` |

- "Agendar" é `/reservar/{codigo}` de `equipe[].atendimentos`. Foto e perfil de quem está na equipe: `/publico/profissionais/{codigo}`.
- `secoes`: `RESULTADOS`, `AVALIACOES`, `EQUIPE`, na ordem escolhida. A nota (`notas`) aparece sempre.
- `alunos` de 10 em diante é o piso da dezena: o app escreve "120+".

### Aluno (`ROLE ALUNO`)
Com a chave desligada, estas rotas dão 503 `MARKETPLACE_INDISPONIVEL` (vitrine desligada, `VITRINE_INDISPONIVEL`), menos a retirada: `DELETE /aluno/avaliacao` e `PUT /aluno/avaliacao/fotos` com `autorizadas: false` funcionam sempre. O `GET /aluno/avaliacao` continua atrás das chaves: a tela de retirada não pode depender dele para oferecer as duas ações. `fotosNaPagina: true` com `podeAutorizarFotos: false` acontece (data de nascimento corrigida), e a retirada continua oferecida.

| Rota | Corpo e resposta |
| --- | --- |
| `GET /aluno/avaliacao` | `{paginaPublicada, nomeCurto, iniciais, avaliacao{nota,texto,publicar,exibicao}\|null, podeAutorizarFotos, fotosNaPagina, rostoNaPagina, resultados[{id,intervaloDias}]}` |
| `PUT /aluno/avaliacao` | `{nota 1..5, texto (até 600), publicar, exibicao: NOME\|INICIAIS\|ANONIMO}`; 422 `AVALIACAO_INVALIDA` |
| `DELETE /aluno/avaliacao` | 204, idempotente |
| `PUT /aluno/avaliacao/fotos` | `{autorizadas, comRosto}`; devolve o mesmo do `GET`. Retirar apaga os resultados. Ligar com menos de 18 anos ou sem data de nascimento: 409 `FOTOS_NA_PAGINA_SO_MAIOR_DE_IDADE` (a tela usa `podeAutorizarFotos` para explicar) |
| `GET /aluno/avaliacao/resultados/{id}` | imagem |

Com o acesso pausado por atraso ou encerrado, ler (inclusive as imagens), apagar a avaliação e retirar as fotos continuam; avaliar e autorizar, não.

"Anônimo" vale na página e na lista de avaliações da equipe. A exportação dos dados do aluno (LGPD), que a equipe gera, mostra a avaliação dele: a tela não pode prometer que a consultoria nunca saberá quem escreveu.

### Equipe
As mesmas chaves e os mesmos 503 valem aqui.

| Rota | Permissão | Corpo e resposta |
| --- | --- | --- |
| `GET /vitrine/consultoria` | `VITRINE_LER` | `{publicada, codigo, apresentacao, especialidades, atendeOnline, atendePresencial, cidade, uf, atendeDesde, mostrarAlunos, mostrarPreco, secoes[], temCapa, capaAtualizadaEm, versao}` |
| `PUT /vitrine/consultoria` | `VITRINE_ALTERAR` | o mesmo formulário sem `publicada`, `codigo` e capa; ligar `mostrarPreco` pede `FINANCEIRO_LER`. 409 `CONFLITO_EDICAO`, 422 `VITRINE_CONSULTORIA_INVALIDA` |
| `PUT /vitrine/consultoria/publicacao` | `VITRINE_ALTERAR` | `{publicada}`; publicar pede online ou presencial (presencial com cidade e UF) |
| `GET\|PUT\|DELETE /vitrine/consultoria/capa` | ler / alterar | `PUT` multipart `arquivo` (JPEG até 300 KB) |
| `GET /vitrine/consultoria/avaliacoes` | `VITRINE_LER` | `{notas, avaliacoes[{id,nota,texto,nome,escolhida,atualizadaEm}]}` |
| `PUT /vitrine/consultoria/avaliacoes` | `VITRINE_ALTERAR` | `{avaliacoes[{id, atualizadaEm}]}`: os textos que aparecem, na ordem, com a `atualizadaEm` lida no `GET`; 204. 409 `AVALIACAO_MUDOU` se o aluno mexeu depois, inclusive só na nota ou em como aparece (reler), 404 se ela não está mais publicada. Devolver a `atualizadaEm` exatamente como o texto veio: convertida para `Date` ela perde os microssegundos e sempre dá 409 |
| `GET /vitrine/consultoria/autorizados` | `VITRINE_ALTERAR` e `ALUNO_LER` | `[{alunoId,nome,comRosto}]` |
| `GET /vitrine/consultoria/resultados` | `VITRINE_LER` e `ALUNO_LER` | `[{id,alunoId,nome,intervaloDias,comRosto}]` |
| `PUT /vitrine/consultoria/resultados/ordem` | `VITRINE_ALTERAR` | `{ids[]}`; 204 |
| `POST /alunos/{alunoId}/vitrine-resultados` | `VITRINE_ALTERAR`, `ATUALIZACAO_LER`, `ALUNO_SENSIVEL_LER` | `{fotoIds[2], ajustes[] (os da comparação de fotos), semRosto}`; 201. 409 `FOTOS_NA_PAGINA_NAO_AUTORIZADAS`, `FOTOS_NA_PAGINA_SO_MAIOR_DE_IDADE` e `RESULTADO_REPETIDO`; 422 `RESULTADO_INVALIDO`, `AJUSTE_INVALIDO` e campo `semRosto`. Até 30 |
| `GET /alunos/{alunoId}/vitrine-resultados/{id}/imagem` | `VITRINE_LER`, `ALUNO_SENSIVEL_LER` | imagem |
| `DELETE /alunos/{alunoId}/vitrine-resultados/{id}` | `VITRINE_ALTERAR` | 204 |

As fotos para escolher vêm da linha do tempo que a comparação de fotos já usa.

## Fora do escopo
- Telas (outro agente). A lista `/publico/lojas` e as rotas de `/publico/profissionais` não mudaram.

## O que ficou para trás
- "Treinador" ou "Nutricionista" no cartão da equipe: o perfil profissional não tem esse campo; o servidor manda as especialidades.
- Textos de termos e privacidade: aguardam o Gustavo.
