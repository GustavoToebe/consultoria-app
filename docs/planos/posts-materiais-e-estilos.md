# Posts: materiais, estilos, em alta, força do Over e aprender com os posts

Situação: Em andamento · Onde: branches `posts-parte-4` a `posts-parte-8` (partes 2 e 3 em `posts-forca-do-over` e `posts-parte-3`, ainda fora da main) e `posts-materiais` na Central · Atualizado: 30/12/2026

## Objetivo
Os Posts deixam de ficar sem assunto de madrugada e ganham materiais prontos com a marca, mais um estilo e um Over que escreve do
jeito do treinador. Oito partes, um pull request por parte, nesta ordem.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Temas antigos | Valem os últimos guardados, com a data deles, até os novos chegarem; "Sugestões" só sem nenhum | Gustavo (29/12) |
| 2 | Limpeza de 14 dias | O último dia com tema nunca é apagado | Claude (parte 1) |
| 3 | Data mais antiga que ontem | "Atualizado em DD/MM/AAAA", sem a hora | Claude (parte 1) |

## Passos
- [x] 1. Temas de hoje não podem sumir (API, tela, Ajuda, testes; sem migration) — commit/run: —
- [x] 2. Força do Over: Rápido, Equilibrado e Forte, com custo por modelo — commit: `3dce58b11`, `5ecd0cb45` (branch `posts-forca-do-over`, fora da main)
- [x] 3. Cinco estilos (entra o Neon) e "Usar este estilo em tudo" — commit: `fa1e7b0f5` (branch `posts-parte-3`, fora da main)
- [ ] 4. Aba Materiais e "Novo material" na Central (contrato abaixo)
  - [x] 4a. Contrato e servidor (Central e API do app)
  - [x] 4b. Tela "Novo material" no painel da Central (`/materiais`; branch `posts-materiais` da Central) — commit: —
  - [x] 4c. Aba Materiais no app (`treinador/posts/AbaMateriais.tsx`, e2e `posts-materiais`) — commit: —
- [x] 5. Logo para quem não tem, pelo motor dos posts (sem migration, sem biblioteca nova; branch `posts-parte-5`) — commit/run: —
- [ ] 6. Vídeo e papel de parede com a marca (medir o ffmpeg antes) — commit/run: —
  - [x] 6a. Papel de parede parado, pelo motor dos posts (sem migration, sem biblioteca nova) — commit: —
  - [x] 6b. Medição do ffmpeg, sem código de vídeo (números em "Parte 6") — aguarda a decisão do Gustavo
  - [ ] 6c. Vídeo e papel de parede animado (dependem da decisão sobre o ffmpeg e das bases)
- [x] 7. "Em alta" e "Trazer um link ou print" (V623, sem biblioteca nova; branch `posts-parte-7`, detalhes em "Parte 7") — commit/run: —
- [x] 8. O Over aprende com os posts do treinador — commit/run: —
  - [x] 8a. Servidor, contrato e regra pura (branch `posts-parte-8`, detalhes em "Parte 8") — commit/run: —
  - [x] 8b. Tela (`treinador/posts/FolhaEnsinarPosts`; e2e `posts-ensinar.spec.ts`) — commit/run: —

## Parte 4: contrato

### Caminho do arquivo
A Central não tem bucket: guarda os bytes no Postgres dela (`material_arquivo.conteudo`), um arquivo por requisição, até 5 MiB
(cabe nos 6 MiB do proxy; sem mudança na VPS, biblioteca ou segredo). A API do app busca o retrato e os bytes por HMAC, copia para
o bucket S3 que já usa (`materiais/<materialId>/<arquivoId>`) e entrega ao treinador uma URL pré-assinada de 5 min. Sem `TREINOS_INTEGRACAO_ATIVA` ou sem `TREINOS_FOTOS_HABILITADO`, o job não roda e a lista
vem vazia.

### Regras comuns
- `tipo`: `VIDEO`, `ARTE`, `PAPEL_DE_PAREDE`, `LOGO`. `titulo` até 120; `legenda` até 2200 (opcional).
- `formato` do arquivo (um por material): `STORIES`, `FEED`, `COMPUTADOR`, `CELULAR`, `CLARO`, `ESCURO`, `CAPA`.
- Arquivo: JPEG, PNG ou MP4 pelos primeiros bytes, 1 byte a 5 MiB. `CAPA` é imagem. `VIDEO` só leva MP4 além da capa; `ARTE` e
  `LOGO`, só imagem; `PAPEL_DE_PAREDE`, os dois.
- `apareceDe` e `apareceAte`: datas de Brasília, as duas inclusive e opcionais.
- Publicado é imutável (para corrigir, arquiva e cria outro): o id do arquivo vale como chave de cópia.
- Até 100 materiais não arquivados por produto. Arquivar apaga os bytes.

### Painel da Central (só administrador, como os comunicados)
- `GET /materiais` → lista `{id, produtoId, produto, titulo, tipo, legenda, apareceDe, apareceAte, temRostoOuVoz,
  autorizacaoConfirmada, situacao: RASCUNHO|PUBLICADO|ARQUIVADO, criadoEm, publicadoEm, arquivos: [{id, formato,
  tipoDeConteudo, tamanho}]}`.
- `POST /materiais` e `PUT /materiais/{id}` `{produtoId, titulo, tipo, legenda, apareceDe, apareceAte, temRostoOuVoz,
  autorizacaoConfirmada}` (rascunho; o `produtoId` não muda no `PUT`).
- `POST /materiais/{id}/arquivos?formato=` (multipart `arquivo`; repetir o formato troca o arquivo) e
  `DELETE /materiais/{id}/arquivos/{arquivoId}`; `GET` do mesmo caminho devolve os bytes (prévia).
- `POST /materiais/{id}/publicar` e `POST /materiais/{id}/arquivar`.
- Erros: 422 `AUTORIZACAO_NECESSARIA`, `ARQUIVO_INVALIDO`, `ARQUIVO_GRANDE`, `SEM_ARQUIVO`, `ARQUIVO_NAO_COMBINA`,
  `PERIODO_INVALIDO`, `LIMITE_DE_MATERIAIS`, `PRODUTO_INVALIDO`; 409 `MATERIAL_PUBLICADO`; multipart acima de 5 MiB = 413.
- "Rosto ou voz": publicar exige `autorizacaoConfirmada`; a Central grava quem confirmou e quando (nunca o nome da pessoa).

### Central → app (contrato v1, 6.11)
- `GET /integracao/v1/produtos/{produto}/materiais` → `{materiais: [{id, titulo, tipo, legenda, apareceDe, apareceAte,
  publicadoEm,
  arquivos: [{id, formato, tipoDeConteudo, tamanho, sha256}]}]}`: retrato completo dos publicados, não arquivados e que ainda
  não passaram de `apareceAte` (inclui os que ainda vão começar). Quem some foi encerrado.
- `GET /integracao/v1/produtos/{produto}/materiais/{id}/arquivos/{arquivoId}` → bytes; 404 se não for do produto ou não estiver
  no retrato.

### API do app (`POST_ALTERAR`)
- `GET /posts/materiais` → `[{id, titulo, tipo, legenda, ate, temCapa, arquivos: [{id, formato, tipoDeConteudo, tamanho}]}]`,
  só os copiados por inteiro e dentro do período, mais novos primeiro. `ate` nulo = sem data (o filtro "Datas" é `ate != null`).
  `arquivos` não traz a capa.
- `GET /posts/materiais/{id}/capa` → a `CAPA`, ou a primeira imagem do material; 404 sem nenhuma. Vai pela API porque a política
  de conteúdo da web não carrega imagem do bucket.
- `POST /posts/materiais/{id}/arquivos/{arquivoId}/link` → `{url, expiraEm}` (5 min, `Content-Disposition: attachment`).

### Decisões desta parte (Claude, a confirmar)
- Material enviado pela Central é sempre "Do Overtraining". "Com a sua marca" depende de geração (partes 5 e 6) e não aparece
  enquanto estiver vazio. As artes com marca do mock ("Ano Novo", "Vagas de janeiro") não têm como ser criadas pelo formulário
  aprovado: falta dizer se serão modelos do motor dos posts.
- `.zip` e SVG do mock ficaram fora: o zip passa do limite do proxy e o SVG é conteúdo ativo. Logo vai em PNG (`CLARO`, `ESCURO`).
- Vídeo sem ffmpeg não gera capa: o operador envia a `CAPA`.
- "Datas" não é tipo no formulário aprovado: é o material com data de fim.
- Bytes no banco da Central: pior caso 100 materiais x 7 formatos x 5 MiB, perto de 3,4 GiB no banco e no backup diário.
  Rascunho e vencido continuam ocupando espaço e contando no teto até serem arquivados. A alternativa é o R2 na Central
  (biblioteca, segredo e VPS).

## Parte 4: telas (para o agente de tela)

### App (imagens 2 e 4)
- Posts ganha o segmentado "Criar | Materiais". Materiais: filtros `Tudo`, `Vídeos`, `Artes`, `Papéis de parede`, `Logos`,
  `Datas` (filtro sem item não aparece); seção "Do Overtraining" em grade de capas; "Com a sua marca" não entra ainda.
- Toque: folha (web) ou tela (celular) com capa, formato (quando há mais de um), "Legenda pronta", "Copiar legenda" e "Baixar"
  (web: abrir a `url` do link) ou "Compartilhar" (celular: baixar para o aparelho e abrir a folha do sistema). Sem capa, ícone do
  tipo. "Terminar com a minha marca" é da parte 6 e não entra.
- Pela política de conteúdo da web: "Baixar" tem de navegar até a `url` (`fetch` é barrado por `connect-src 'self'`), vídeo
  não toca embutido a partir do bucket e a capa vem como blob. No celular, compartilhar como o "Baixar" dos posts já faz, sem
  biblioteca nova.
- O contrato já está no fim de `app/src/api/posts.ts`: `Material`, `ArquivoDeMaterial`, `listarMateriais`, `capaDoMaterial` e
  `linkDoMaterial`.

### Central (imagem 2, "Novo material")
- `features/materiais` no molde de `features/comunicados` (menu só para administrador): lista com situação e "Arquivar" com
  confirmação; formulário com aplicativo, título, tipo, um campo de arquivo por formato do tipo (mais capa), "Aparece de ... até",
  legenda, "Tem rosto ou voz de alguém" (ligado, mostra "Tenho a autorização da pessoa"), "Salvar rascunho" e "Publicar para
  todos". Salvar cria o rascunho e depois envia os arquivos um a um.
- Prévia por blob no painel só serve para imagem (não há `media-src`).
- Antes: regenerar `docs/contrato-api.json` e os tipos do painel (ver "O que ficou para trás"). Sem esta tela ninguém
  cadastra material.

## Parte 5: logo
- `POST /posts/logos/previas {nome}` devolve as cinco `Arte` prontas (o app só desenha: não há segunda conta no app) e
  `POST /posts/logos/arquivo {nome, modelo, variante?}` devolve o ZIP (clara, escura, fundo transparente, quadrada) ou um PNG.
  Ambas `POST_ALTERAR`; a cor vem da consultoria da sessão; 422 `LOGO_NOME_INVALIDO` (vazio, acima de 60, emoji ou não cabe).
  Desenho em `posts/ArteDaLogo`, pelo mesmo `RenderizadorDeArte` (ganhou `png`). Sem IA nem crédito; nada é gravado.
- "Usar como minha logo" envia pela rota que já existe, duas vezes: a principal é a do cartão escolhido, justa e **com o fundo
  dela** (o app usa a principal nos temas claro e escuro, então letra sem fundo sumiria em um deles); a de fundo escuro é letra
  clara sem fundo (posts). Só administrador com `MARCA_ALTERAR`; no teste grátis fica desabilitado. Decisão do Claude, a confirmar.
- Entrada: "Com a sua marca" em Materiais (o filtro "Logos" passa a aparecer sempre que há lista). Sem letras espaçadas
  ("CONSULTORIA" e o Neon do mock): o motor não tem espaçamento entre letras.
- Antes, do que veio da revisão da parte 2: o saldo é travado antes da conferência mínima do Forte no post e no chat
  (`ConversasDoAgente.abrirTurno`, que agora também grava a força escolhida).

## Parte 6: papel de parede parado
- `GET /posts/papeis-de-parede` (os cinco estilos nos dois formatos, já em `Arte`) e
  `POST /posts/papeis-de-parede/arquivo {modelo, formato}` (PNG). `POST_ALTERAR`; o arquivo conta no limite da exportação de post
  e usa a vaga de desenho. Nome, cor e logo só da consultoria da sessão; nada é gravado.
- `COMPUTADOR` 2560x1440 e `CELULAR` 1440x3120, com o desenho no meio (o celular corta as beiradas).
- A `Arte` ganhou o elemento `traco` (linha ou forma por pontos, com o brilho dos textos): o batimento do Neon e as formas do
  Moderno não saem de retângulo.
- Decisões (Claude, a confirmar): a imagem 8 não mostra a logo; quando a consultoria tem uma, ela entra numa área limpa de cada
  estilo (no Elegante, no lugar da inicial). Sem logo, sai como na imagem. Os tamanhos acima. A folha não fala em "Animado".

## Parte 6: medição do ffmpeg (29/12/2026, sem código de vídeo)
No notebook (Docker Desktop, 16 CPUs e 6 GB na VM, com testes de outras sessões rodando junto), ffmpeg 8.1.4 do Alpine com
libx264, `nice -n 19`. Vídeo sintético de 30 s, 30 fps, 1080x1920: "gravação" 608x1316, fundo, três títulos e cena final em PNG.

| CPUs | preset | threads | saída | tempo | pico de memória |
| --- | --- | --- | --- | --- | --- |
| 2 | veryfast | 2 | 1080p | 18,5 s | 397 MiB |
| 2 | veryfast + `rc-lookahead=10`, filtro em 1 thread | 2 | 1080p | 11,8 s | 340 MiB |
| 2 | medium | 2 | 1080p | 23,4 s | 604 MiB |
| 1 | veryfast | 1 | 1080p | 32,9 s | 348 MiB |
| 6 | veryfast | 6 | 1080p | 7,8 s | 483 MiB |
| 2 | veryfast | 2 | 720p | 14,7 s | 288 MiB |
| 16 | veryfast | automático | 1080p | 7,0 s | 876 MiB |
| 2 | veryfast | automático (teto de 768 MB) | 1080p | morto por falta de memória | |

Memória é o `maxrss` do ffmpeg. Os tempos só dão a ordem de grandeza (a carga da máquina mudava entre as linhas).
Imagem: `apk add ffmpeg` põe uma camada de 133 MB; a imagem local da API (`treinos-api:latest`, de 16/10) vai de 426 MB para 610 MB
no `docker images` (+184 MB; a diferença para a camada deve ser o pacote compactado que este Docker também guarda, não conferido).
Não medido: o tempo na CPU da VPS (6 vCPU, 15 GB em 02/11, segundo o repositório da Central) e uma gravação de tela real.

Recomendação (decisão do Gustavo): não pôr o ffmpeg dentro do contêiner da API, que tem `mem_limit: 768m` com heap de até 75%.
Contêiner de vídeo separado, com `mem_limit: 768m` e teto de CPU 2, um vídeo por vez, `-preset veryfast`, `-threads 2`,
`-filter_complex_threads 1`, `rc-lookahead` curto e prazo de 3 minutos.

**Aviso de privacidade (30/12/2026):** os textos das partes 7 ("Print e link de referência") e 8 ("Seus posts") publicam juntos,
aprovados pelo Gustavo em 30/12. Os dois estão no aviso, na versão 2026-12-30.

## Parte 7: "Em alta" e "Trazer um link ou print"

### O que existe
- **YouTube** (`posts/EmAlta`, `ClienteDoYoutube`, `EmAltaRepositorio`): uma vez por dia (tentativas de hora em hora das 5h20 às
  23h20, reserva do dia em `em_alta_do_dia`), 6 buscas com termos fixos e uma chamada de detalhes. Filtro antes e depois da IA,
  um vídeo por canal, de 4 a 6 itens. A IA recebe só título, descrição e canal. Falha mantém os últimos por até 7 dias, com a
  data deles; depois são apagados e somem. Sem `TREINOS_YOUTUBE_API_KEY` nada é chamado e nada do YouTube aparece.
- **Cota:** 6 das 100 buscas diárias de `search.list` e 1 das 10.000 unidades dos demais métodos (documentação da API, 29/12/2026).
- **API do app:** `GET /posts/em-alta` (`POST_ALTERAR`) → `{data, atualizadoEm, itens: [{origem, rede, titulo, porQue,
  comoAdaptar, link, canal, data}]}`; `GET` e `POST /posts/referencia` (`POST_ALTERAR` e `AGENTE_USAR`, assistente ligado).
- **Escolhidos pela equipe:** campo opcional `emAlta` no retrato de `/materiais` da Central
  (`docs/integracao-central.md`, 5.5). O servidor do app está pronto; **a Central ainda não manda o campo**.
- **Trazer:** o servidor nunca abre o endereço colado. Notícia: busca do provedor restrita ao domínio dela. Rede social: print ou
  descrição. Print: a leitura de imagem das fontes do Over; não é guardado.

### Decisões desta parte (Claude, a confirmar)
- Menos de 4 vídeos aprovados conta como dia sem resultado: ficam os anteriores.
- O YouTube só é buscado com o assistente disponível no servidor (a análise é escrita pela IA).
- Créditos: print 2; notícia com previsão de 14 (tokens mais US$ 0,01 da busca), cobrando o usado, sem passar do previsto na tela. Sem idempotência: a tela trava
  o botão.
- Só com o texto, sem link nem print, o pedido vai direto ao Over sem gastar. Link recusado sem cobrança, com texto escrito, segue
  só com o texto.
- "Criar com o Over" leva o texto do Overtraining (e o título, só nos itens da equipe), nunca o título do canal.
- Sem item, a seção "Em alta" some; "Trazer um link ou print" continua em "Novo post".
- A busca na web precisa estar liberada na conta do provedor de IA (já usada pelos Temas de hoje).

### Termos e privacidade: texto aprovado em 30/12 (publicado com `Termos.VERSAO` 2026-12-30)
As regras da API do YouTube pedem isto antes de o recurso ir ao ar. Publicar muda `resources/termos/*.md` e a `Termos.VERSAO`
(todos aceitam de novo). O Gustavo aprova o texto primeiro; a revisão jurídica continua pendente.

Termo de uso, em "Uso adequado":
> **Vídeos do YouTube.** A seção "Em alta" dos Posts mostra vídeos obtidos pelos Serviços de API do YouTube (YouTube API
> Services). Ao usar essa seção, você concorda com os Termos de Serviço do YouTube: https://www.youtube.com/t/terms

Aviso de privacidade, em "Com quem compartilhamos":
> **YouTube.** A seção "Em alta" usa os Serviços de API do YouTube (YouTube API Services). Nosso servidor faz a busca com termos
> fixos, uma vez por dia, sem enviar dado seu nem dos seus alunos. O título, a descrição e o canal dos vídeos vão ao provedor de
> IA para escrevermos a análise, e o que guardamos é apagado em até 7 dias. Ao tocar em "Ver o original" você vai ao YouTube,
> onde vale a Política de Privacidade do Google: http://www.google.com/policies/privacy
>
> **Print e link de referência.** O print enviado em "Trazer um link ou print" vai ao provedor de IA para ser lido e não é
> guardado. De uma notícia, o provedor recebe o endereço, sem os parâmetros, para buscá-la.

### Criar a chave (Gustavo)
1. No Google Cloud, um projeto só do Overtraining, com a **YouTube Data API v3** ativada.
2. Criar uma chave de API restrita a essa API (e, se quiser, ao IP da VPS).
3. Publicar antes o termo e o aviso com o texto aprovado.
4. Na VPS: `bash /opt/ecossistema/central-api-back/deploy/gravar-segredo.sh /opt/ecossistema/consultoria.env TREINOS_YOUTUBE_API_KEY`
   e depois `bash /opt/ecossistema/central-api-back/deploy/recriar.sh consultoria api`.

## Parte 8: o Over aprende com os posts

Regra e rotas em `docs/regras/api-importacao-vitrine-e-inscricao.md` (Posts). Memória: seção nova `POSTS` do "Como eu trabalho",
sem migration e sem outro lugar de memória.

### Para a tela (8b)
- Entrada "Ensinar com os seus posts" em Posts, só com o assistente disponível e `POST_ALTERAR`, `AGENTE_USAR` e
  `MARCA_ALTERAR`; na sessão de suporte, não aparece.
- Um campo por legenda (legenda tem linha em branco; um campo só não separa) e prints de 5 a 20 ao todo. Cada print vira JPG no
  aparelho antes do envio (`prepararFoto` com `bytesMaximo: bytesPorPrint(n)`: o proxy corta o envio em 6 MiB, então sem mudança
  no Caddy); sem `leImagem`, sem print. Regras em `dominio/aprenderComPosts`.
- Previsto (`previsaoDoAprendizado`), confirmação, `aprenderComPosts` com o botão travado. Quatro grupos editáveis e
  "Usar nos meus posts" (`textoDaSecaoDosPosts` em `salvarSecaoDoMetodo('POSTS', {texto, versao})`, com a `versao` de
  `comoEuTrabalho()`). Erro "Linha N" é da linha do texto montado (`erroComALinha` mostra o trecho).
- Antes de cobrar, compare `total` e `maximo` de `comoEuTrabalho()`: o resultado tem até 14 linhas e, perto dos 100 combinados,
  a pessoa pagaria e receberia `AGENTE_PREFERENCIAS_LIMITE` ao confirmar. "Refazer" substitui; "Apagar" salva texto vazio, com painel
  de confirmação.
- Sair antes de "Usar nos meus posts" perde a leitura já paga: avisar.
- "O que o Over lê não fica guardado; os prints são apagados depois da leitura."
- A aba "Como eu trabalho" passa a mostrar a seção "Nos meus posts" sem mudança de código; o "vale em toda conversa" do topo não
  vale para ela (ajustar o texto). A Ajuda desta função entra com a tela.

### Decisões desta parte (Claude, a confirmar)
- 5 a 20 é o total, legendas mais prints. O resultado é da consultoria, não de cada membro.
- Gravar (e ler) pede `MARCA_ALTERAR`, como os demais combinados do Over.
- A seção vale só na escrita de post, nunca na conversa.
- Modelo Haiku, como na leitura do print; a força do Over não muda o preço.
- Dados de aluno: saem o contato e o nome completo antes de enviar; linha com o primeiro nome de aluno é descartada. **Nome de
  quem não é aluno** só o pedido à IA e a conferência do treinador seguram. No print, o nome vai à IA como está na imagem.
- As travas dos combinados recusam palavras como "público", "publicar" e "regra": a linha da IA com elas é descartada antes de
  aparecer, e a editada pela pessoa dá erro na linha.

### Termos e privacidade: texto aprovado em 30/12 (publicado com `Termos.VERSAO` 2026-12-30)
Junto do texto da parte 7, em "Com quem compartilhamos":
> **Seus posts.** Em "Ensinar com os seus posts", as legendas e os prints que você envia vão ao provedor de IA para serem lidos e
> não são guardados. Guardamos só o que você confirmar em "Usar nos meus posts".

## Fora do escopo
- "Conectar o Instagram" (parte 8): depende da liberação da Meta e não aparece na tela.

## O que ficou para trás
- Parte 7: criar e gravar a chave do YouTube (o texto de termos e privacidade já saiu).
- Parte 7: a Central passar a mandar `emAlta` no retrato de materiais (outro repositório; sem tela lá ainda).
- Parte 7: com a chave em produção, conferir `em_alta_do_dia` no dia seguinte.
- Parte 1: conferir em produção se a busca do dia rodou (tabela `tema_do_dia` e o log "Temas do dia").
- Parte 4: no celular, conferir num aparelho o "Compartilhar" de imagem e de vídeo (só a web foi testada).
- Parte 8: conferir uma leitura de verdade (custo e qualidade), que os testes simulam.
- Parte 4: a Central sobe antes do app (sem a rota o job só registra o 404 e mantém o que tem).
- Parte 4: conferir em produção se `TREINOS_FOTOS_HABILITADO` está ligado; sem o bucket a aba fica vazia.
