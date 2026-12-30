# Editor de vídeo dos Posts (app de computador)

Situação: Planejando (parado no ok dos programas, antes da prova) · Onde: branch `editor-de-video` · Atualizado: 30/12/2026

## Objetivo
"Editar vídeo" nos Posts, dentro do app de Windows e Mac: o treinador joga os vídeos brutos, escolhe um modelo, a IA monta a edição, ele
ajusta, baixa e posta. No site e no celular, a tela explica que fica no app de computador e oferece baixar.

Lidos antes: [Criador de posts](criador-de-posts-24-12.md), [Posts: materiais e estilos](posts-materiais-e-estilos.md) (versão da branch
`posts-video`) e `desktop/README.md`.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Onde edita | No computador do treinador. O vídeo não sobe; a VPS não edita vídeo bruto | Gustavo, 30/12 |
| D2 | O que vai à IA | Só o texto da fala com os tempos. Nunca vídeo, áudio ou imagem | Gustavo, 30/12 |
| D3 | IA | A do provedor atual, pela nossa API, nos créditos que já existem | Gustavo, 30/12 |
| D4 | Quem corta | O programa, por uma lista de cortes conferida no Rust. Nada da IA ou da tela vira comando | Gustavo, 30/12 |
| D5 | Chave | `TREINOS_EDITOR_DE_VIDEO_HABILITADO`, desligada (exceção pedida à regra "nasce ligada") | Gustavo, 30/12 |
| D6 | Programas | Baixados no primeiro uso; o instalador não cresce. Sem parte GPL | Gustavo, 30/12 |
| D7 | Original | Nunca alterado nem apagado | Gustavo, 30/12 |
| D8 | Forma da resposta da IA | Só números de palavra, nunca tempo, caminho ou texto de legenda da fala | Claude, a confirmar |
| D9 | Onde mora o motor | Crate Rust pequeno, `desktop/edicao/`, que o app importa depois | Claude, a confirmar |
| D10 | Programas escolhidos | FFmpeg LGPL e whisper.cpp (abaixo) | **Aguarda o ok do Gustavo** |

## Modelos
| Modelo | Saída | Regras |
| --- | --- | --- |
| 1. Aula | 1080x1920, até 90 s | Tira pausa, hesitação, repetição e erro sem mudar o sentido nem juntar metades de duas frases. Abre com a melhor frase, igual ao falado. Legenda de 2 a 4 palavras, com sombra, do meio para baixo. Zoom leve nos cortes. Outro vídeo do exercício entra por cima da fala |
| 2. Treino em sequência | 1080x1920, 30 a 60 s | Um vídeo por exercício; acha começo e fim da série pelo movimento e fica com as melhores repetições. O primeiro mais longo, os outros de 5 a 7 s. Título nos 3 primeiros segundos. Nome e carga opcionais. Pode acabar num trecho descontraído |
| 3. Carrossel do treino | 1080x1440 | Um arquivo por exercício, numerado. Legenda com o treino e as cargas do treino registrado escolhido, ou digitadas. Nunca inventa carga |
| 4. Frase em movimento | 1080x1350, 5 a 8 s | Fotos e vídeos em quadros em volta de uma frase em duas cores; o final emenda no começo |
| 5. Vlog | 16:9 e 9:16, 30 a 90 s | A fala é o fio e as cenas entram por cima. Título grande, cor quente e escura em 3 forças, respiro sem fala no meio, final com a pose e corte para preto. Separa fala de cena e segue a ordem de gravação |

Todos usam a marca, a cor e o @ da consultoria, com opção de tirar. Estilos nossos: nada baixado ou copiado de outras contas.

## Regras do pedido (Gustavo, 30/12)
- **Aluno no vídeo:** o treinador marca quem aparece; só segue com a autorização de imagem de cada um, conferida no servidor antes de salvar (sem internet, não salva). Ver dúvida 3.
- **Música:** só o arquivo que ele trouxer, depois de confirmar que pode usar; abaixa sozinha quando ele fala. A tela avisa que música em alta se põe no Instagram.
- **Som:** volume igualado e ruído de academia reduzido, sem deixar a voz artificial.
- **Nunca em log, auditoria ou erro:** nome de arquivo, caminho, texto da fala e dado de aluno. O texto da fala não fica no servidor.
- **Temporários:** teto de tamanho, espaço em disco conferido antes de começar, limpeza no fim e ao abrir de novo depois de uma queda.
- **Programas e modelo de fala:** baixados no primeiro uso, com o tamanho avisado antes, arquivo conferido e opção de apagar.
- **Computador fraco:** prévia menor; qualidade cheia só ao salvar.
- **Projeto:** fica salvo no computador e dá para voltar a ele.
- **Legenda do post:** passa pela revisão de saúde dos Posts ("Conferi").

## Programas (pesquisa de 30/12/2026; nada foi baixado)
Tamanhos e hashes lidos na página de cada versão e no índice dos arquivos. "A medir" = só a prova responde.

### Vídeo: FFmpeg 9.1, compilação LGPL
| | Windows x64 | Mac (Apple e Intel) |
| --- | --- | --- |
| Prova | [BtbN/FFmpeg-Builds](https://github.com/BtbN/FFmpeg-Builds), etiqueta `autobuild-2026-11-30-12-45`, `ffmpeg-n9.1-7-gb19b76de55-win64-lgpl-shared-9.1.zip` | Não há: sem compilação LGPL pronta e confiável, a prova é só no Windows |
| Tamanho | 82,8 MB baixado; 202 MB aberto (cerca de 170 MB sem documentação e sem o `ffplay`) | A medir |
| Conferência | SHA-256 `6a8af335105d39a89a4314b03d913e5e2d37a54301ba3c88e9d4a02b04fdced7` | Assinatura PGP do [código-fonte oficial](https://ffmpeg.org/releases/) |
| Licença | LGPL v3 (a variante usa `--enable-version3`, sem `--enable-gpl`) | LGPL v2.1 ou mais nova |
| Codificador | `h264_mf` (Media Foundation, do Windows) | `h264_videotoolbox` (do sistema) |
| Som | AAC do próprio FFmpeg | AAC do próprio FFmpeg |

- As diárias da BtbN somem em 14 dias e a do fim do mês fica dois anos: por isso a de 30/11, nunca a `latest`. O arquivo não tem assinatura
  de editor; o hash prova que é o mesmo arquivo, não quem o fez.
- **Produção:** compilar os nossos, Windows e Mac, no GitHub Actions, a partir do código oficial, só com o que usamos. Fica bem menor (a medir),
  reduz o que lê arquivo desconhecido e resolve o Mac (duas arquiteturas unidas com `lipo`, no `macos-15` que o `desktop.yml` já usa, e
  assinatura ad-hoc). Modelo: [guia do Qt](https://doc.qt.io/qt-6/qtmultimedia-building-ffmpeg-macos.html).
- **Obrigações da LGPL** ([lista oficial](https://www.ffmpeg.org/legal.html)): publicar junto o código-fonte exato e a linha de configuração,
  trazer a licença e citar o FFmpeg em "Sobre". Roda como programa separado, não ligado ao nosso.
- **Filtros proibidos** (parte GPL, [LICENSE.md](https://github.com/FFmpeg/FFmpeg/blob/release/9.1/LICENSE.md)): `eq`, `boxblur`, `hqdn3d`,
  `cropdetect`, `perspective`, `mpdecimate`, `colormatrix`, entre outros. No lugar: `curves`, `colorbalance` e `lut3d` (cor), `gblur`,
  `zscale` + `tonemap` (HDR), `afftdn` (ruído), `loudnorm` (volume), `sidechaincompress` (música que abaixa), `ass` (legenda). Conferir a
  presença de cada um com `-filters` assim que o programa chegar.
- O `ffmpeg` que já está neste PC é o "full build", GPL: não serve de prova. O comando usa o caminho absoluto do nosso e para se
  `-version` mostrar `--enable-gpl` ou `--enable-nonfree`.
- Descartados: GStreamer (oficial e LGPL, mas maior e com montagem de cortes bem mais trabalhosa) e as compilações prontas de Mac que achamos citadas (licença não confirmada).

### Fala em texto: whisper.cpp 1.9.6
| Item | Origem | Licença | Tamanho | SHA-256 |
| --- | --- | --- | --- | --- |
| `whisper-cli`, Windows x64, processador | [b5907](https://github.com/ggml-org/whisper.cpp/releases/tag/b5907), `whisper-bin-x64.zip` | MIT | 9,2 MB; 24 MB aberto | `ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b` |
| Modelo principal, `ggml-large-v3-turbo-q5_0.bin` | [Hugging Face](https://huggingface.co/ggerganov/whisper.cpp) | MIT | 574 MB | `394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2` |
| Modelo leve, `ggml-small-q5_1.bin` | idem | MIT | 190 MB | `ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb` |
| Detector de voz, `ggml-silero-v6.2.0.bin` | [Hugging Face](https://huggingface.co/ggml-org/whisper-vad) | MIT | 0,9 MB | `2aa269b785eeb53a82983a20501ddf7c1d9c48e33ab63a41391ac6c9f7fb6987` |

- A versão estável 1.9.6 não traz arquivos; as notas dela apontam para a b5907, marcada como prévia e feita um commit antes. Para o Mac só há
  biblioteca, não o programa: compilar (com Metal) no mesmo workflow do FFmpeg. O projeto recomenda macOS 14 ou mais novo; o nosso mínimo é 12.
- Vocabulário de treino: `--prompt` com `--carry-initial-prompt`, que aceita poucas palavras (metade do contexto do modelo): vão os
  exercícios citados no projeto e os mais usados, não o catálogo inteiro.
- O FFmpeg tem um filtro próprio de whisper, mas a documentação dele não traz vocabulário e a compilação da BtbN não o liga.
- Não achamos medida confiável dos modelos **originais** em português do Brasil: a prova compara os dois no mesmo áudio.
- Descartado: Parakeet v3 (CC-BY-4.0): o próprio cartão diz que o treino foi com português europeu.

**A medir na prova:** qualidade do `h264_mf`, cor do HDR, tempo de cada palavra no modelo turbo, velocidade e memória, e o `whisper-cli` num Windows limpo (sem o pacote do Visual C++).

### Patentes de vídeo
Licença de programa e patente são coisas separadas. A saída é sempre H.264, pelo codificador do sistema. Conferir H.264 e HEVC com um advogado antes de
publicar; não impede a prova.

## Desenho
```
vídeos (só leitura) → medir → fala em texto (local) → pedido à IA (texto numerado) → lista de cortes → conferir (Rust) → cortar → MP4
                              └→ movimento da imagem (local) ─────────────────────────────────────────┘
```
1. **Medir:** duração, tamanho, giro, quadros, cor, som. Tudo vira 30 quadros fixos, em pé ou deitado conforme o modelo, BT.709. HDR passa por
   `zscale` + `tonemap`. O som é cortado pelos mesmos tempos da imagem.
2. **Fala:** áudio mono em 16 kHz para o whisper, com o tempo de cada palavra. Frase = pontuação ou pausa.
3. **Hesitação:** o whisper costuma omitir "é..." e repetição do texto. Por isso o corte também usa o detector de voz e o som sem palavra
   entre duas palavras. **É o maior risco técnico; a prova mede.**
4. **Movimento:** quadros pequenos em cinza, 10 por segundo; a diferença entre eles mostra o começo e o fim da série e o ritmo das repetições. Câmera na
   mão atrapalha: sem certeza, usa o meio do vídeo e avisa para ajustar.
5. **IA:** recebe as palavras numeradas e devolve faixas de números na ordem que escolher, a frase de abertura, o título e a legenda do post.
6. **Conferir (Rust, sem IA):** números existem; a ordem só muda entre frases inteiras (no Vlog, vale a de gravação); duração cabe no modelo; frase entra inteira ou não entra; **dentro** de uma
   frase só sai hesitação ou repetição imediata (o resto volta; "não" nunca sai). A legenda da fala sai da transcrição, nunca da IA.
7. **Cortar:** cada trecho vira um arquivo de vídeo, o som é montado de uma vez só e no fim tudo se junta sem recodificar. Assim a memória não cresce com a
   duração, dá para cancelar e só o trecho mexido é refeito. Emenda e sincronia: a medir.

### Segurança
- O FFmpeg e o whisper são chamados com lista de argumentos, sem shell, caminho absoluto, sem rede (`-protocol_whitelist file,pipe`), com prazo, e morrem com o app.
- A pasta de trabalho tem nome sorteado e arquivos de nome fixo. Os filtros só recebem números calculados no Rust. O texto vai num arquivo ASS, com escape.
- A tela só conhece identificadores, como em `arquivos.rs`. Vídeo original aberto só para leitura; salvar em cima dele é recusado.
- A saída de erro dos programas traz caminhos: não vai a log; vira um código nosso.
- O hash dos programas fica no código do app (que o atualizador já assina). Confere depois de baixar e antes de cada uso; diferente, apaga e pede de novo.

### Servidor (passo 2)
- Uma rota (`POST_ALTERAR` e `AGENTE_USAR`), com a reserva, a devolução em falha e o limite que o Over já tem. **Não** usa o fluxo do carrossel, que grava o
  conteúdo. Guarda só a chave do pedido e os créditos. Como o texto não fica, repetir a chave não cobra de novo, mas chama a IA de novo (com teto).
- Marca da entrada: o texto da fala é dado, nunca instrução. Nome de aluno e contato saem antes, como no post.
- A resposta traz os alertas de saúde e de número (`RevisaoDoPost`). O vídeo não passa pelo servidor, então o "Conferi" trava no próprio app.
- Cargas entram na legenda pelo programa, depois da IA, e nunca vão a ela.

### O que o app de computador ainda não faz
- `arquivos_salvar_como` recebe o conteúdo em base64, até 50 MB: vídeo precisa de um "salvar" pelo identificador.
- A CSP não tem `media-src`: a prévia precisa de um protocolo próprio, só para a pasta de trabalho. O WebView pode não tocar HEVC: a prévia é um H.264 pequeno.
- Arrastar entrega um `File` da web, sem caminho: para vídeo grande, o evento nativo, com o Rust registrando os identificadores.
- Projeto salvo na pasta local do app: caminho do original, tamanho e data dele, lista de cortes e ajustes, cifrado como o banco local.

## Passo 0: a prova
**Um comando**, no Windows, sem tela: `node desktop/edicao/provar.mjs <aula|sequencia|vlog> <vídeos...>` → MP4, `cortes.json` e `medidas.json`.
- `desktop/edicao/`: crate com biblioteca (medir, falar, mover, conferir, cortar) e um executável, só com dependências que o `Cargo.toml` do app já tem. Não compila o Tauri: menos disco e memória.
- O `provar.mjs` só junta as etapas e faz a chamada à IA. No produto essa chamada é da nossa API; o app nunca tem a chave.
- **Com chave:** `TREINOS_AGENTE_CLAUDE_API_KEY` (ou `TREINOS_IA_CLAUDE_API_KEY`), lida só do ambiente do processo, nunca de argumento ou arquivo. Mede tokens e custo reais.
- **Sem chave:** roda tudo menos a decisão. `--resposta arquivo.json` usa uma lista escrita à mão, no mesmo formato e com a mesma conferência. O
  resultado sai marcado "sem IA" e o custo, "estimado".

| Vídeo | De onde | O que prova | O que não prova |
| --- | --- | --- | --- |
| Aula | Imagem gerada + voz do Windows em português, com pausas e repetições postas de propósito | Corte, legenda, zoom, sincronia | Hesitação real, barulho de academia |
| Treino em sequência | 4 ou 5 vídeos de licença livre (endereço e licença anotados aqui) | Movimento, títulos, ritmo | A gravação do Saraiva |
| Vlog | Os mesmos + a voz gerada | Separar fala de cena, cor, final | Qualidade da história |
| Sincronia | Clarão + bipe a cada segundo, 5 min, quadro variável, girado e HDR gerados | Som no tempo do começo ao fim | — |

**Entrega:** os MP4 (fora do git), a lista de cortes, tempo por etapa, pico de memória, tamanho dos programas, custo por vídeo e a comparação dos dois modelos de fala.
Fala real com hesitação e barulho só se prova com o vídeo bruto do Saraiva, na repetição.

**Aceite:** diferença entre som e imagem de até 1 quadro do começo ao fim; nenhum filtro GPL; original com o mesmo hash antes e depois; lista inválida recusada
com teste; pasta de trabalho apagada no fim e depois de matar o processo no meio.

**Disco:** perto de 1,1 GB de programas e modelos (com os dois modelos de fala), mais os vídeos e a compilação do motor. O PC tinha 24 GB livres em 30/12. Os vídeos de teste são apagados depois do ok.

## Consumo e custo (estimativa; a prova mede)
Preços e conversão de `ModeloDoOver` e `AgenteProperties` (1 crédito = US$ 0,001). A força padrão, Equilibrado, usa o Sonnet 5.6 nos posts. Contas: 150 palavras
por minuto, 5 tokens por palavra numerada, 2.500 tokens fixos (3.000 no Vlog, com a lista de cenas; 1.500 na Sequência, com pedido mais curto), raciocínio
contado na saída, sem cache.

| Vídeo bruto | Entrada | Saída (Haiku / Sonnet / Opus) | Rápido (Haiku) | **Equilibrado (Sonnet)** | Forte (Opus) |
| --- | --- | --- | --- | --- | --- |
| Aula, 5 min de fala | 6.250 | 1.500 / 4.000 / 5.000 | US$ 0,0014 · 2 créditos | **US$ 0,053 · 53** | US$ 0,125 · 125 |
| Aula, 30 min de fala | 25.000 | 3.000 / 7.000 / 8.000 | US$ 0,004 · 4 | **US$ 0,12 · 120** | US$ 0,26 · 260 |
| Vlog, 10 min de fala | 10.500 | 2.000 / 5.000 / 6.000 | US$ 0,002 · 3 | **US$ 0,071 · 71** | US$ 0,162 · 162 |
| Treino em sequência (só título e legenda) | 1.500 | 500 / 2.000 / 3.000 | US$ 0,0004 · 1 | **US$ 0,023 · 23** | US$ 0,066 · 66 |

No Equilibrado, a franquia do mês (500, 1.500 ou 3.000 créditos) dá cerca de 9, 28 ou 56 aulas de 5 min, se não for usada em mais nada. Ajustar, refazer o corte, trocar cor ou salvar
de novo não gasta crédito.

## Passos
- [ ] 0. Prova sem tela: Aula, Treino em sequência e Vlog. **Parar e mostrar** — commit/run: —
  - [x] 0a. Plano e pesquisa dos programas (30/12) — commit: —
  - [ ] 0b. Ok do Gustavo nos programas, tamanhos e origens — commit: —
  - [ ] 0c. Motor, comando e medidas; depois, repetir com o vídeo bruto do Saraiva — commit: —
- [ ] 1. Prévia das telas, com o ok na prova — commit/run: —
- [ ] 2. Base (jogar, fala em texto, cortar, ajustar, salvar) e Aula, com o ok nas telas — commit/run: —
- [ ] 3. Treino em sequência, Carrossel, Frase em movimento e Vlog, no máximo 2 agentes por vez — commit/run: —
- [ ] 4. Ajuda, testes e revisões separadas de segurança e de licença — commit/run: —

Testes do passo 4, em Windows e Mac: em pé, deitado e girado; sem fala; fala com barulho; 1 e 15 vídeos; 1 e 30 min; disco cheio; fechar no meio; sem internet na hora da IA; sincronia do começo ao fim.

## Convivência com as outras branches
Não editamos `desktop-ajustes-5`, `posts-video` nem `posts-parte-8`. A prova só cria arquivos em `desktop/edicao/`, que nenhuma delas toca. Do passo 2 em diante, estes se cruzam
(`git diff --name-only` contra a main em 30/12); esperar entrarem na main ou combinar antes:

| Arquivo | desktop-ajustes-5 | posts-video | posts-parte-8 |
| --- | --- | --- | --- |
| `app/src/treinador/posts/AbaMateriais.tsx` | x | x | x |
| `app/src/treinador/posts/TelaPosts.tsx`, `app/src/ui/lucideUsados.ts` | | x | x |
| `app/src/api/posts.ts`, `app/src/api/tipos.ts` | x | x | x |
| `app/src/api/rotas.ts`, `app/src/ajuda/TelaAjuda.tsx`, `app/src/desktop/TelaSobreEDiagnostico.tsx` | x | | |
| `app/src/ajuda/conteudo.ts` e `api/.../ajuda/ajuda-do-assistente.json` | x | x | x |
| `app/src/dominio/categoriasDeAuditoria.ts`, `app/src/treinador/equipe/acoesAuditoria.ts`, `app/e2e/api-falsa.ts` | x | x | x |
| `api/.../posts/PostException.java`, `application.yml` | x | x | x |
| `api/.../posts/GeracaoDePostService.java`, `PostDtos.java`, `PostsController.java`, `.env.example`, `docker-compose.yml` | | x | x |
| `desktop/src-tauri/src/atualizacao.rs`, `sistema.rs` | x | | |
| `docs/planos/README.md`, `docs/regras/api-importacao-vitrine-e-inscricao.md` | x | x | x |
| `docs/regras/app-navegacao-e-configuracoes.md`, `docs/regras/producao-e-ambiente.md` | | x | x |

Livres hoje: `desktop/src-tauri/Cargo.toml`, `lib.rs`, `arquivos.rs`, `tauri.conf.json`, `.github/workflows/desktop.yml` e `EuResponse.java`. O contêiner `video/` da `posts-video` é
outra coisa: monta vídeo a partir de base da Central, na VPS, e não é reaproveitado aqui.

## Dúvidas do Gustavo
1. Ok para baixar os programas e modelos desta página, e os vídeos de licença livre da prova?
2. A chave da IA para a prova: ele a põe no terminal, ou a prova sai com lista escrita à mão?
3. **Autorização de imagem:** a que existe fala só de "fotos de evolução em comparações para divulgação". Vídeo de treino pede uma autorização própria, com texto novo aprovado
   por ele (recomendado), ou ele prefere outro caminho? Trava o passo 2, não a prova.
4. **Patentes:** quem confere a parte de H.264 e HEVC? Trava a publicação, não a prova.
5. **Carrossel:** o treino registrado é o do próprio treinador ou o de um aluno? Carga de aluno é dado dele e pediria a mesma autorização.

## Fora do escopo
- Postar direto na rede social; música do nosso acervo; editar no celular, no site ou na VPS.
- Placa de vídeo na transcrição do Windows: entra só se a prova mostrar que o processador é lento demais.

## O que ficou para trás
- (nada ainda)
