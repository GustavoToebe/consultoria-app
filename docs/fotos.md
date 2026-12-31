# Fotos da atualização: armazenamento e saída de uma consultoria

As fotos da atualização do aluno são dado sensível (LGPD). O arquivo fica num bucket S3 privado (produção: R2 da Cloudflare, bucket
`consultoria-fotos`; local e testes: MinIO). No banco ficam só os metadados (`atualizacao_foto`) e a fila de remoção (`foto_remocao`).
O resumo das regras de código está em `docs/regras/api-aluno-ficha-e-dados.md` (item "Fotos da atualização"). Desde a V013 a mesma tabela e o mesmo bucket
guardam também as fotos da **anamnese** (a foto pendente pertence a uma pasta ou a uma anamnese; o nome do objeto não muda), então
tudo o que vale aqui (nome do objeto, fila de remoção, saída de uma consultoria) vale para elas.

## Nome do objeto
```
consultorias/<consultoriaId>/fotos/<fotoId>.jpg
```
- Só UUIDs: nenhum nome, e-mail, telefone ou nome de arquivo de pessoa vai para o bucket.
- O `consultoriaId` vem **sempre do banco** (da linha do aluno ao subir, da própria linha da foto ao ler e remover, da fila ao apagar),
  nunca do cliente. O nome é montado num lugar só, `fotos/ChaveDeFoto`.
- A fila de remoção (`foto_remocao`) guarda o `consultoria_id` (sem chave estrangeira, de propósito: a fila tem de sobreviver à
  consultoria que saiu) para montar o mesmo nome na hora de apagar.
- Sem compatibilidade com o formato antigo (o objeto se chamava só `<fotoId>`): quando a V008 entrou o bucket estava vazio e as
  fotos desligadas.

## Mídia do treino concluído (30/11, V122; plano `docs/planos/execucao-e-fim-do-treino-30-11.md`, D6)
O aluno anexa ao treino concluído **até 4 fotos e 1 vídeo**, no mesmo bucket e com a mesma chave `TREINOS_FOTOS_HABILITADO` (desligada,
o botão "Adicionar foto ou vídeo" some). Metadados na tabela `sessao_midia` (sai com a sessão e com o aluno, em cascata); código em
`fotos/SessaoMidia*`.
```
consultorias/<consultoriaId>/treino/<midiaId>.jpg   (foto)
consultorias/<consultoriaId>/treino/<midiaId>.mp4   (vídeo, mp4 ou mov)
```
- Nome montado só em `fotos/ChaveDeFoto.deTreino`; o `consultoriaId` vem da linha do aluno ou da mídia, nunca do cliente; nenhum nome
  de arquivo de pessoa.
- **Foto:** multipart da API (JPEG ≤ 1 MB, comprimida no aparelho) e `JpegSemMetadados`, como as fotos da atualização; nasce `OK`.
- **Vídeo:** até 30 s e 25 MB. A API limita o corpo a 1 MiB, então o aparelho pede `…/video/iniciar` e recebe um endereço de PUT
  pré-assinado (5 min) direto ao bucket; a linha nasce `PENDENTE` e só vira `OK` no `…/video/confirmar`, depois de o servidor conferir
  o objeto (tamanho e assinatura `ftyp`). Pendente há mais de 1 h sai do banco e o objeto vai para a fila (`SessaoMidiaManutencao`).
  A leitura é por endereço de 5 min pedido só no toque (`…/link`), sem token nem cookie da API.
- **Metadados do vídeo (ex.: localização) não são limpos no servidor**: risco aceito (D6).
- **Remoção:** apagar a mídia, a sessão ou o aluno (anonimização e "Excluir minha conta") enfileira em `foto_remocao`. Ao apagar a
  mídia e na limpeza do aluno, o servidor já tenta apagar no bucket depois do commit, e quem conclui o item é a fila (a cada 30 s). Se
  falhar, a fila repete com espera crescente. A fila guarda só o id (sem o tipo), então quem apaga tenta as duas chaves (`.jpg` e
  `.mp4`); apagar o que não existe não é erro.
- **Apagada pelo aluno (V611):** a linha fica em `sessao_midia` com `apagada_em` preenchida (sem lista, link nem lugar nos limites de 4
  fotos e 1 vídeo; no limite do dia continua contando) e sai com a sessão ou com o aluno. Reenviar o mesmo id não grava nada: o PUT da
  foto e o `video/confirmar` respondem 200 e o `video/iniciar` responde 409 `MIDIA_EM_USO`, o que fecha o item na fila do aparelho.
- **Bytes que ainda podem chegar:** o servidor tenta apagar o objeto na hora e o item fica na fila; para vídeo e para foto sem a
  gravação confirmada, a fila só passa 20 min depois (a URL de envio vale 5). A fila não apaga o objeto do treino de uma mídia não
  apagada com o mesmo id (reenvio depois de um descarte).
- Está sob o mesmo prefixo `consultorias/<consultoriaId>/`: o procedimento abaixo apaga também a mídia do treino.

## Vídeo de campeonato (24/12, V245; plano `docs/planos/campeonatos.md`)
Uma tentativa de campeonato de marca leva um vídeo, no mesmo bucket e com as mesmas regras do vídeo do treino (`fotos/VideoCurto`:
MP4 ou MOV, até 30 s e 25 MB, PUT e leitura de 5 min). Metadados em `campeonato_tentativa`.
```
consultorias/<consultoriaId>/campeonato/<videoId>.mp4
```
Tentativa recusada, apagada, abandonada há mais de 1 h, do grupo excluído ou do aluno anonimizado enfileira em `foto_remocao` (quem
apaga tenta também esta chave). Se a URL de envio ainda puder valer (20 min desde a emissão), a remoção é agendada para depois,
senão o PUT em curso deixaria o arquivo órfão.

## Vídeo do exercício (30/12, V613; plano `docs/planos/video-do-treinador.md`)
O treinador envia um vídeo próprio para um exercício da biblioteca; os alunos com o exercício no plano publicado o assistem. Metadados em
`exercicio_video`; regras em `docs/regras/api-catalogo-e-planejamento.md`.
```
consultorias/<consultoriaId>/exercicios/<videoId>.mp4   (o vídeo conferido; e o envio, com outro id)
```
- MP4, até 5 MB e 20 s. PUT de 5 min num nome de envio; o `confirmar` lê o arquivo, recusa se tiver qualquer bloco de metadados
  (logo, localização) e regrava o mesmo conteúdo no nome do vídeo, que nunca teve URL de envio. Leitura por endereço de 5 min.
- O envio nasce com a remoção agendada na fila (20 min), confirmado ou não. Trocar e remover enfileiram o vídeo anterior.
- Espaço: 1 GB por consultoria (`TREINOS_EXERCICIO_VIDEO_LIMITE`).
- CORS do bucket: `PUT` (envio) e `GET` (a cópia no aparelho do aluno), só da origem do site, cabeçalho `content-type`. Sem o `GET` o
  vídeo toca do mesmo jeito; só a cópia não é guardada.
- **Imagem de pessoa é dado pessoal** e vai a todos os alunos com o exercício. Anonimizar um aluno que apareça no vídeo não o acha:
  o treinador remove o vídeo à mão.

## Quando uma consultoria sair: apagar tudo dela pelo prefixo
Tudo o que a consultoria tem no bucket está sob `consultorias/<consultoriaId>/`. Para encerrar:

1. **Banco primeiro.** Apague ou anonimize a consultoria e seus alunos como o contrato pedir. Enquanto a consultoria existir, o job
   ainda pode escrever na fila e a API ainda pode aceitar fotos novas (desative o acesso antes).
2. **Conferir o que há no prefixo** (só listar):
   ```
   aws s3 ls s3://consultoria-fotos/consultorias/<consultoriaId>/ --recursive --endpoint-url <TREINOS_FOTOS_ENDPOINT>
   ```
3. **Apagar o prefixo inteiro** (não tem volta; confira o id da consultoria duas vezes):
   ```
   aws s3 rm s3://consultoria-fotos/consultorias/<consultoriaId>/ --recursive --endpoint-url <TREINOS_FOTOS_ENDPOINT>
   ```
   Região `auto`; as credenciais são as do token do R2 (variáveis `AWS_ACCESS_KEY_ID` e `AWS_SECRET_ACCESS_KEY` só na sessão, nunca
   em arquivo nem em histórico). Também serve `rclone purge r2:consultoria-fotos/consultorias/<consultoriaId>`.
4. **Fila.** Linhas de `foto_remocao` dessa consultoria que sobrarem apontam para objetos que já não existem; apagar um objeto
   ausente não é erro, então o job as conclui sozinho. Para limpar à mão: `DELETE FROM foto_remocao WHERE consultoria_id = '<id>'`.

Anonimizar **um aluno** não precisa disso: a API já enfileira a remoção das fotos dele e o job apaga cada objeto.

## Comparação: ajustes por foto (01/12, plano `docs/planos/fotos-comparacao-01-12.md`)
`POST /alunos/{id}/fotos/comparacao` aceita `ajustes` opcional, `[{fotoId, zoom, centroX, centroY, rotacao}]`, válido para todos os formatos: giro horário 0/90/180/270, zoom relativo ao cobrir (de 1 a 3: a foto sempre cobre o quadro; abaixo de 1 é recusado), centro de 0 a 1 preso dentro da foto (`EnquadramentoDaFoto`, paridade em `api/src/test/resources/paridade-enquadramento/`). A proporção do quadro, `imagens[i].fotoInteira` e o "Alinhar corpos" estão em `docs/regras/api-aluno-ficha-e-dados.md`, item "Comparação de fotos".
Fora da regra, foto fora do pedido ou repetida: 422 `AJUSTE_INVALIDO` com `ajustes[i].<campo>`; foto sem ajuste sai igual a antes. A montagem é no servidor; nada vai a terceiros e os valores não vão a log nem à auditoria.

## Fotos antigas do aluno (21/12, V196 provisória; plano `docs/planos/fotos-antigas-do-aluno-21-12.md`)
O treinador sobe fotos de antes do app, com a data original, para quem migra de outra plataforma. Tabela própria `foto_historica` (`@TenantId`; data, posição, quem enviou, tamanho; sem pasta, anamnese nem pergunta, então a limpeza de pendentes e o limite diário do aluno não as veem). Mesma chave no bucket (`consultorias/<consultoria>/fotos/<id>.jpg`), mesma limpeza de metadados (`FotoService.limpar`, 1 MB). `POST /alunos/{id}/fotos/historicas` (multipart `arquivo`, `data` AAAA-MM-DD entre 1900 e hoje, `posicao` FRENTE, LADO_ESQUERDO, LADO_DIREITO, LADO, COSTAS ou LIVRE), `DELETE` e `GET` do arquivo na mesma rota com `/{fotoId}`; escrita exige `FOTO_HISTORICA_ALTERAR` (sensível, depende de `ATUALIZACAO_LER`; Administrador tem acesso total e o perfil Treinador padrão a recebe) e leitura `ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER`. Entram nas linhas do tempo (`origem` `HISTORICO`, com o peso do dia), na comparação e no `/aluno/fotos/{id}` do aluno (que não as remove). Remover apaga a linha e enfileira o objeto em `foto_remocao`; anonimizar e excluir a conta fazem o mesmo; a exportação traz só `fotosHistoricas` (data, posição, envio). Auditoria `FOTO_HISTORICA_ADICIONADA` e `_REMOVIDA`, resumo fixo, sem foto nem data. Limite de 100 por aluno por dia (`FotoHistoricaService.POR_DIA`, provisório). Erros: 422 `FOTO_HISTORICA_INVALIDA` (`fieldErrors` `data`/`posicao`), 422 `FOTOS_HISTORICAS_LIMITE_DIARIO`, 409 `ALUNO_ANONIMIZADO`, 503 sem Fotos ligadas. App: `fotos/FolhaFotosAntigas` ("Adicionar fotos antigas" no `CartaoFotos`, sobe uma por vez e mantém as que falharam), regra em `dominio/fotosAntigas.ts`. Testes: `FotosHistoricasIntegrationTest`, `e2e/fotos-antigas-do-aluno.spec.ts`.

**Janela (23/12):** sem fotos, a `ui/AreaDeEnvio`; com fotos, a grade por dia (duas colunas no PC), que aceita soltar e termina em "Adicionar mais". Cada cartão tem a prévia de 96 × 128 na altura das três linhas: "Foto N" e o X; o campo "Posição" (`ui/EscolhaSuspensa`, uma opção só); a situação e "Mudar data" (só com mais de uma foto no dia; separa a foto num grupo sem data). Nenhuma metade fica vazia: "Adicionar mais" ocupa a metade que sobra no último grupo ou vira uma faixa baixa, e nos outros grupos a foto ímpar ocupa a linha. Durante o envio e depois dele o campo e "Mudar data" ficam travados, não somem, para o cartão não mudar de tamanho. Na web, clicar usa o seletor de arquivos (não o da galeria), para o erro dizer o nome de cada foto recusada sem perder as outras. "Até 1 MB cada (o app reduz)" é o teto do que sobe (`LIMITES_FOTO.bytesMaximo`): o original pode ser maior.

## Variáveis
`TREINOS_FOTOS_HABILITADO` (padrão `false`), `TREINOS_FOTOS_ENDPOINT`, `TREINOS_FOTOS_BUCKET`, `TREINOS_FOTOS_CHAVE`,
`TREINOS_FOTOS_SEGREDO` e, opcional, `TREINOS_FOTOS_REGIAO` (`auto` no R2). O espaço dos vídeos de exercício é `TREINOS_EXERCICIO_VIDEO_LIMITE` (padrão `1GB`). Segredos só em variável de ambiente, sem valor padrão.
