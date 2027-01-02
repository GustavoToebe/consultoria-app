# Página da consultoria, avaliações e antes e depois

Situação: Em andamento (servidor, telas e textos aprovados prontos; textos das partes 7 e 8 dos Posts aprovados em 30/12; publicando) · Onde: branch publicar-textos-7-8 (PR #617) · Atualizado: 01/01/2027 (`main` junta; migrations renumeradas de V631 a V637 para V617 a V623, a V616 é de outra entrega)

## Objetivo
A vitrine ganha a aba Consultorias ao lado de Profissionais. Cada consultoria pode publicar uma página com capa, nota dos alunos,
antes e depois autorizados, equipe e "Quero conversar". Aprovado pelo Gustavo em 29/12 (imagens `vitrines-1` a `vitrines-3`).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Publicação | Chave própria; ligar a loja não publica a consultoria. O código do link é o mesmo da loja | agente, 29/12 |
| 2 | Quem avalia | Só o aluno logado, uma avaliação por aluno, só com plano publicado e 14 dias de acompanhamento | Gustavo, 29/12 "Acompanhamento" conta do cadastro do aluno (`aluno.criado_em`) |
| 3 | Texto | Só aparece depois que a consultoria o escolhe; editar tira da página. A nota publicada conta sempre | agente, 29/12 |
| 4 | Sem o "publicar" do aluno | Não entra na média nem aparece para a equipe | agente, 29/12 |
| 5 | Fotos | "Sim" próprio do aluno, separado do uso de imagem; revogar o uso de imagem retira também o da página | agente, 29/12 |
| 9 | Idade | Fotos só de maior de 18 com data de nascimento no cadastro; conferido ao autorizar, ao montar e em toda leitura da imagem. A foto mais antiga precisa ser de quando já tinha 18 | revisão, 29/12 |
| 6 | Rosto | Sem a autorização do rosto, a equipe tem de afirmar `semRosto` (não há detecção de rosto) | agente, 29/12 |
| 7 | Alunos ativos | Só com a chave ligada; de 10 em 10, para baixo (abaixo de 10, exato) | rascunho da nuvem |
| 10 | Menor de idade | Avalia só como anônimo e não autoriza fotos | Gustavo, 29/12 |
| 11 | Acesso desativado ou cadastro inativo | A avaliação e as fotos já publicadas ficam; o aluno retira uma ou as duas por link seguro no e-mail. Excluir ou anonimizar o aluno tira as duas. Resultado novo não entra e o e-mail de acesso não troca (com avaliação ou fotos) sem reativar | Gustavo, 29/12; revisão de segurança |
| 12 | Cartão da equipe | Especialidades do perfil, sem campo novo; sem especialidade, nada | Gustavo, 29/12 |
| 13 | Endereços | A aba fica em `/profissionais?aba=consultorias` e a página em `/consultorias/{codigo}`; `/consultorias` sozinho leva à aba Loja (`?aba=loja`) desde 02/01/2027; antes era a lista de lojas à parte | agente, 29/12; entrada única pedida pelo Gustavo |
| 14 | Ordem | Só com botões de subir e descer, sem arrastar | agente, 29/12 |
| 8 | "A partir de" | Menor plano mensal à mostra na inscrição; não divide plano de outro período | agente, 29/12 |

## Passos
- [x] 1. Servidor: migrations V617 a V621, rotas, exportação, anonimização e testes. Commit: —
- [x] 2. Telas públicas (lista com as duas abas e página da consultoria): `publico/profissionais`, `publico/consultorias`. Commit: —
- [x] 3. Telas do aluno (avaliar e autorizar fotos): `/aluno/avaliacao`, pela Conta; a retirada também nas telas de acesso pausado e encerrado. Commit: —
- [x] 4. Tela do treinador (o que aparece, ordem, capa, resultados): `/treinador/vitrine/pagina-da-consultoria`. Commit: —
  - Conferido em 29/12, sem commit: `e2e/pagina-da-consultoria.spec.ts` e os e2e vizinhos (262 testes), em 390 e 1280 px, claro e escuro, com captura. Claro areia, contraste alto e aparelho de verdade não foram vistos. Java: as três classes de `termos` (27 testes), `FerramentasDeAjudaTest` e `ValidadorDaRespostaTest`.
- [x] 5. Textos de termos e privacidade: aprovados pelo Gustavo em 30/12, aplicados com `Termos.VERSAO` 2026-12-30, junto com os do YouTube e do Google. Commit: —
  - Os textos das partes 7 e 8 dos Posts ([posts-materiais-e-estilos.md](posts-materiais-e-estilos.md)), aprovados em 30/12, saem no mesmo aviso.
- [x] 6. Servidor: regras das decisões 2, 10 e 11 (mínimo para avaliar, menor só anônimo, desativado não some e o link do e-mail), V622 e a página `/retirar-avaliacao`. Commit: —
  - Depois do texto aprovado: fotos ficam com o acesso desativado, o link retira uma ou as duas (`/consulta` e confirmação), Turnstile e 5 pedidos por e-mail em 24 h, "Retirar minha avaliação ou fotos" na página e os 6 achados da revisão de segurança. Commit: —
- [x] 7. Entrada única depois de publicar: `/profissionais` com as abas Profissionais, Consultorias e Loja, só as que têm alguém; `/consultorias` redireciona. Branch `entrada-unica-9`. Commit: —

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
| `GET /aluno/avaliacao` | `{paginaPublicada, nomeCurto, iniciais, avaliacao{nota,texto,publicar,exibicao}\|null, podeAvaliar, podeAutorizarFotos, fotosNaPagina, rostoNaPagina, resultados[{id,intervaloDias}]}` |
| `PUT /aluno/avaliacao` | `{nota 1..5, texto (até 600), publicar, exibicao: NOME\|INICIAIS\|ANONIMO}`; 422 `AVALIACAO_INVALIDA` (inclusive menor com nome ou iniciais); 409 `AVALIACAO_AINDA_NAO` na primeira sem plano publicado e 14 dias |
| `DELETE /aluno/avaliacao` | 204, idempotente |
| `PUT /aluno/avaliacao/fotos` | `{autorizadas, comRosto}`; devolve o mesmo do `GET`. Retirar apaga os resultados. Ligar com menos de 18 anos ou sem data de nascimento: 409 `FOTOS_NA_PAGINA_SO_MAIOR_DE_IDADE` (a tela usa `podeAutorizarFotos` para explicar) |
| `GET /aluno/avaliacao/resultados/{id}` | imagem |

Com o acesso pausado por atraso ou encerrado, ler (inclusive as imagens), apagar a avaliação e retirar as fotos continuam; avaliar e autorizar, não.

"Anônimo" vale na página e na lista de avaliações da equipe. A exportação dos dados do aluno (LGPD), que a equipe gera, mostra a avaliação dele: a tela não pode prometer que a consultoria nunca saberá quem escreveu.

### Retirada sem login (limite por IP; vale com as chaves desligadas)
| Rota | Resposta |
| --- | --- |
| `POST /publico/retirada-de-avaliacao/link` `{email, turnstileToken}` | 202 `{mensagem}`, sempre a mesma (5 envios por e-mail em 24 h); 400 `VERIFICACAO_HUMANA` |
| `POST /publico/retirada-de-avaliacao/consulta` `{codigo}` | `{avaliacao, fotos}`; só lê |
| `POST /publico/retirada-de-avaliacao` `{codigo, avaliacao, fotos}` | 204 e o link se gasta; 422 `RETIRADA_SEM_ESCOLHA` sem gastar; link errado, vencido, trocado, usado ou de quem voltou a ter acesso: 404 |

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

## Textos aprovados (usar iguais; mudar um pede nova aprovação)
- Aviso de privacidade, avaliação: "Se quiser, você pode avaliar a sua consultoria com 1 a 5 estrelas e um texto. Se permitir que apareça, a nota entra na média da página pública e o texto pode ser mostrado caso a consultoria o escolha. Você decide como aparecer: nome e inicial do sobrenome, só as iniciais ou anônimo. Anônimo vale para o público: a consultoria ainda pode saber que a avaliação é sua ao exportar os seus dados. Você pode mudar ou retirar quando quiser, e ela sai da página na hora."
- Aviso de privacidade, antes e depois: "Só com a sua autorização, separada das demais, a consultoria pode mostrar na página pública imagens feitas com duas fotos suas e o intervalo entre elas, sem nome, data, peso ou medidas. Você escolhe se o rosto pode aparecer. Ao retirar a autorização, as imagens são apagadas na hora. Quem já viu ou salvou uma imagem pode continuar com a cópia. Disponível apenas para maiores de 18 anos." e "Só quem tem 18 anos ou mais pode autorizar as fotos; usamos a data de nascimento do cadastro para conferir."
- Tela de autorização: "Autorizo a minha consultoria a mostrar na página pública imagens de antes e depois feitas com as minhas fotos. Posso retirar quando quiser." e "Meu rosto pode aparecer."
- Termo de uso, para a consultoria: "Publicar apenas o que o aluno autorizou, manter verdadeiras as informações da página, não criar avaliações em nome de alunos fictícios e não pôr contato ou documento nos textos."
- Aviso de privacidade, acesso desativado (fim de "Avaliação da consultoria."): "Se o seu acesso ao aplicativo for desativado, a avaliação e as fotos que você autorizou continuam na página pública até você retirar. Enviamos ao seu e-mail de acesso um link para retirar uma ou as duas sem entrar no aplicativo. Ele vale por 7 dias, e você pode pedir outro na própria página pública da consultoria, em 'Retirar minha avaliação ou fotos'."
- Aviso de privacidade, "Com quem compartilhamos": "Outros alunos da mesma consultoria veem só o que está em **Comunidade e ranking**, abaixo, e, se você permitir, na avaliação e nas fotos da página pública."

## Fora do escopo
- A lista `/publico/lojas` e as rotas de `/publico/profissionais` não mudaram.

## O que ficou para trás
- Aluno **inativo** (o login cai junto, sem marcar acesso desativado): texto e fotos saem da página, a nota continua na média; a inativação manda o link de retirada uma vez, ele pode pedir outro na página e reativar traz o conteúdo de volta. A decidir (a decisão 11 diz que ficam).
- Prévia da página antes de publicar, como a do perfil profissional: não foi pedida; hoje a equipe confere em "Ver página" depois de publicar.
