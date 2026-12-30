# Versão do app e bloqueio do APK antigo

Situação: Em andamento · Onde: branch `bloqueio-de-versao-resto` · Atualizado: 29/12/2026

## Objetivo
Saber que versão cada pessoa usa e poder aposentar o APK antigo do Android sem perder treino guardado no aparelho. Sobe **desligado**.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Níveis | AVISO, BLOQUEIO e TOTAL; só o Gustavo liga | Gustavo, 28/12 |
| D2 | Quem é atingido | Só Android nativo sem versão ou abaixo da mínima. Sem cabeçalho, ou com cabeçalho ilegível no app nativo (D10), exige user agent `okhttp/` ou `Dalvik/`; na dúvida, não atinge | Gustavo (regra), executor (critério) |
| D3 | Onde se configura | Variável de ambiente, como `TREINOS_DESKTOP_VERSAO_MINIMA`. Vazia ou inválida desliga e a API sobe | Executor (mecanismo já usado) |
| D4 | Alcance | `TREINOS_ANDROID_BLOQUEIO_PARA`: vazio = ninguém, e-mail = uma conta, `todos` | Gustavo (testar em uma conta), executor (e-mail) |
| D5 | Número que cresce | `AAAAMMDDHHmm` em UTC: na web, a hora do export; no celular, a data da atualização em execução (embutida ou pelo ar) | Executor |
| D6 | Registro | Tabela `versao_do_app`, uma linha por usuário e tipo, no máximo uma gravação a cada 12 h por versão e instância; sai na anonimização e entra na exportação | Gustavo (sem gravar a cada chamada) |
| D7 | Push do AVISO | Segunda chave, `TREINOS_ANDROID_AVISO_PUSH`; não sai sem o ok do Gustavo | Gustavo, 28/12 |
| D8 | Linha "App" na ficha (`appDoAluno`) | Último app usado. Android sem versão: "antigo". Abaixo da mínima (vale com o nível desligado): "desatualizado desde". Na mínima ou acima, e a web: "atualizado". Sem mínima, iPhone, computador e aba web de antes da versão: sem linha | Pedido de 28/12; a régua é escolha do executor, a confirmar |
| D9 | APK aposentado | Não há mais APK: todos os instalados param, inclusive os atualizados pelo ar; o uso é pelo `overtraining.app` no navegador. BLOQUEIO para todos desde 30/12 (mínima `202612301758`, sem push). Nenhuma atualização pelo ar (`eas update`) daqui em diante. TOTAL só quando o Gustavo mandar | Gustavo, 30/12 |
| D10 | Cabeçalho ilegível | No app nativo vale o user agent (`okhttp/` ou `Dalvik/` = Android sem versão). Web, web na tela inicial, iPhone e computador seguem fora | Gustavo, 30/12 |

## Contrato
- Cabeçalho `X-Treinos-Versao: tipo/AAAAMMDDHHmm[/runtime]` (`web`, `android`, `ios`). O computador já traz a versão no user agent. `X-Treinos-Cliente` não muda.
- Sessão recusada: 403 `ACESSO_BLOQUEADO` com a mensagem. Rota recusada: 403 `APP_DESATUALIZADO`. Nunca 401, 404 ou 5xx (o app antigo renovaria a sessão, apagaria registro ou repetiria sem parar).
- `GET /publico/configuracao` ganha `androidApkUrl`, só quando configurado.
- Rotas abertas no BLOQUEIO: `VersaoDoAppInterceptor.PARA_ENVIAR` (abrir a conta, termos, envio do que está no aparelho, formulário já começado e token de push).

| | AVISO | BLOQUEIO | TOTAL |
| --- | --- | --- | --- |
| Entrar (senha, código, convite, cadastro) | sim | não | não |
| Renovar a sessão | sim | sim | não |
| Enviar o que está no aparelho | sim | sim | só até o acesso atual vencer (15 min) |
| Ler telas | sim | não | não |

## Como ligar
No `consultoria.env` da VPS, e depois, em `central-api-back`, `deploy/recriar.sh consultoria api`:

```
TREINOS_ANDROID_VERSAO_MINIMA=202612281757
TREINOS_ANDROID_BLOQUEIO_PARA=<e-mail da conta de teste, depois todos>
TREINOS_ANDROID_BLOQUEIO=AVISO
```

Trocar `AVISO` por `BLOQUEIO` ou `TOTAL` sobe o nível; apagar a linha desliga. `TREINOS_ANDROID_APK_URL` troca o destino das mensagens para o APK novo e faz a web oferecê-lo. A subida registra no log o nível, a mínima e o alcance, sem o e-mail. O e-mail vale para todas as contas dele, em qualquer consultoria.

A versão é a do código em execução, não a do APK: um APK antigo que receba atualização pelo ar passa a mandar um número novo e deixa de contar como antigo. Para aposentar o binário, olhar a coluna `runtime` e não publicar atualização para aquela runtime. Cada pessoa recebe o push do AVISO uma vez só, mesmo que a mínima suba depois.

## Quantos Androids antigos existem (só leitura, só contagens)

```sql
-- Antes do deploy: todo Android do app é antigo. Pessoas com push de Android registrado e pessoas que entraram pelo app.
select count(distinct usuario_id) as pessoas, count(*) as aparelhos from push_token where plataforma = 'ANDROID';
select count(distinct usuario_id) from auditoria where user_agent like 'okhttp/%' or user_agent like 'Dalvik/%';
-- Depois do deploy (quem abriu o app desde então); a segunda é quem receberia o push.
select tipo, versao is null as antigo, count(*) from versao_do_app group by 1, 2 order by 1, 2;
select count(distinct v.usuario_id) as pessoas, count(*) as aparelhos from versao_do_app v
  join push_token t on t.consultoria_id = v.consultoria_id and t.usuario_id = v.usuario_id and t.plataforma = 'ANDROID'
 where v.tipo = 'ANDROID' and v.avisado_em is null and v.versao is null;
```

## O que acontece com a fila do APK antigo
- Recusar a renovação encerra a sessão no aparelho. Séries, mobilidade, conclusões e água ainda não enviadas ficam guardadas por **30 dias** e só saem quando a **mesma pessoa** entra de novo **no app**. Notas, fotos e vídeos do treino, fotos da atualização, placas, rascunhos e o que já tinha falhado saem na hora.
- Por isso o TOTAL perde dados de quem ainda tem fila, e o BLOQUEIO perde a de quem já está sem sessão (o refresh vale 30 dias): essa pessoa não consegue mais entrar no app para enviar. Saída: instalar um APK novo por cima dentro dos 30 dias, ou baixar o nível.
- Ordem recomendada: AVISO, esperar a contagem cair, BLOQUEIO por pelo menos 30 dias, e TOTAL só com APK novo para oferecer.

## Passos
- [x] 1. API, app e testes — PR #587 (`d8adb13ac`)
- [x] 1b. Linha "App" na ficha com a mensagem de WhatsApp e "Versão do app" em Aparência e preferências — commit/run: — (sem commit). Em 29/12, sobre `357474ad4`: Java da área 113, Jest relacionado 51 e e2e de ficha, Ajustes e barra de versão, sem falha; typecheck e lint ficam para o lote
- [ ] ~~2. Testar na conta de teste com um APK antigo de verdade~~ — sem uso: o BLOQUEIO saiu para todos (D9)
- [ ] ~~3. Ok do Gustavo para o push do AVISO~~ — sem uso (D9)
- [x] 4. BLOQUEIO para todos — 30/12, variáveis na VPS e API recriada (sem commit); 38 testes do bloqueio antes, log de partida e endereços públicos depois

## O que falta, com o Gustavo
- Contagem por tipo e versão: este app não tem tela de dados da plataforma; o que existe é o painel da Central, que lê `GET /integracao/v1/instancias/{tenantId}/consumo`. Proposta: a contagem ir para lá. Até ele decidir, SQL (acima).
- APK novo e atualização pelo ar: não haverá por enquanto (D9).
- TOTAL: trocar `TREINOS_ANDROID_BLOQUEIO` para `TOTAL` e recriar a API, só com o "pode ligar o TOTAL".

## Fora do escopo
- Tela de versões no painel: a contagem é por SQL.
- Mostrar "Atualize" dentro do APK antigo: ele não tem essa tela; a mensagem aparece no erro.

## O que ficou para trás
- Conferir o user agent `okhttp/` num APK antigo de verdade antes de ligar (passo 2).
- A contagem de Androids antigos é um piso: há uma linha por usuário e tipo, então quem usa dois aparelhos pode sumir da contagem (ou receber o aviso no já atualizado).
- No BLOQUEIO, o código de acesso do aluno é gasto antes da recusa: ele pede outro ao abrir no navegador.
- Push de aviso com erro permanente volta ao topo da fila (200 por hora); rever só se o volume crescer.
