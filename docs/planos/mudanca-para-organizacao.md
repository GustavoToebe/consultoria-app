# Mudança do repositório para a organização `overtraining-app`

Situação: Planejando (aprovado em 31/12; nada transferido) · Onde: branch `plano-mudanca-organizacao` · Atualizado: 31/12/2026

## Objetivo
Rodar mais suítes de teste ao mesmo tempo, levando o `consultoria-app` para a organização `overtraining-app` no GitHub Enterprise,
sem parar a publicação nem o app de computador.

Passos de infraestrutura e nomes ligados ao servidor ficam num anexo privado, fora do repositório.

## Antes de tudo: três cuidados

1. **Não transferir durante o teste gratuito.** Medido em 31/12: a organização em teste roda **5 jobs ao mesmo tempo** (hoje são 40,
   na conta Pro).
2. **Medir antes de transferir.** O limite é conferido num repositório de teste da organização. Se não subir, nada foi movido.
3. **Tratar a transferência como sem volta.** O repositório tem milhares de clones por semana (a própria CI), e o GitHub aposenta o
   nome antigo de repositório público muito usado. A documentação não garante transferir de volta com o mesmo nome.

| Plano | Jobs ao mesmo tempo | macOS |
| --- | --- | --- |
| Free | 20 | 5 |
| Pro (hoje) | 40 | 5 |
| Team | 60 | 5 |
| Enterprise (pago) | 500 | 50 |

Uma suíte inteira usa até 32 jobs: Team (60) não comporta duas; Enterprise comporta.

## 1. Imagens

**Recomendação: publicar em `ghcr.io/overtraining-app`.**

| | Ficar em `ghcr.io/gustavotoebe` | Ir para `ghcr.io/overtraining-app` |
| --- | --- | --- |
| O `GITHUB_TOKEN` publica? | Só se cada pacote der acesso de escrita ao repositório novo ("Manage Actions access"). Acesso entre donos diferentes não está documentado. | Sim: pacote publicado pelo workflow nasce privado e já ligado ao repositório. |
| Depende da conta pessoal | Sim | Não |
| Custo da troca | Um ajuste por pacote | Ajuste no workflow, na limpeza e no servidor; copiar as imagens da volta |

- Os pacotes atuais **não** vão junto na transferência e perdem o vínculo com o repositório.
- No `deploy.yml`, o endereço passa a vir de uma variável do repositório, `REGISTRO_IMAGENS` (vazia = endereço atual). Não usar
  `github.repository_owner`: nome de imagem não aceita maiúscula e a troca aconteceria sozinha, antes de o servidor estar pronto.
- A mesma variável serve para montar a imagem durante a suíte do lote (melhoria de publicação), sem fazer o trabalho duas vezes.
- Antes de transferir, copiar para o endereço novo as imagens da versão atual e da anterior e conferir que o servidor as baixa. Saiu
  versão nova nesse meio-tempo: copiar de novo. Imagem copiada à mão nasce sem vínculo: depois da transferência, ligar o pacote ao
  repositório e dar Admin, senão o workflow não consegue publicar.
- Visto no teste: a **primeira** publicação de um pacote novo pelo workflow foi recusada depois de subir as camadas, e a repetição
  passou.

## 2. Servidor: atualizar e voltar versão

O endereço das imagens passa a poder ser definido **por aplicativo**, por uma configuração no servidor. Sem ela, nada muda; apagar a
configuração volta atrás. A mudança fica num PR no repositório da Central, que **só é mesclado com o ok do Gustavo**: o merge lá
publica a API da Central. Passo a passo no anexo privado.

## 3. Repositório `plataforma`

- Continua na conta pessoal. Endereços no `api/pom.xml`, no `Dockerfile` e no `app/package.json` não mudam.
- **Testado em 31/12:** o `GITHUB_TOKEN` de um repositório da organização lê o Maven do `plataforma` (200; sem token, 401). Não é
  preciso criar o `GH_PACKAGES_READ_TOKEN`, que hoje nem existe.

## 4. Limpeza de imagens (`limpar-ghcr`)

- O script usa `/users/<dono>/packages`; organização usa `/orgs/<dono>/packages`. O script passa a olhar o tipo do dono, e o dono vem
  do mesmo `REGISTRO_IMAGENS` (PR de preparo).
- Rodar em simulação antes de ligar o apagar no endereço novo.
- Os pacotes antigos deixam de ser limpos: apagar à mão depois de algumas semanas sem precisar voltar.

## 5. App de computador

- Os instalados procuram `https://overtraining.app/downloads/desktop/<canal>/latest.json`, que redireciona para os releases do GitHub.
  O endereço que eles conhecem não muda.
- Releases vão junto, e o GitHub redireciona o endereço antigo. Depois da transferência, trocar o dono no redirecionamento (anexo) e
  no `desktop/README.md`.
- Conferir com `curl -sIL` nos dois canais: tem de terminar em 200.
- Environment `desktop-release`: revisor obrigatório, só a branch `main`, segredos `TAURI_SIGNING_PRIVATE_KEY` e
  `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. A documentação não diz se segredos de environment vão junto.
- **Antes do dia, confirmar que a chave de assinatura e a senha estão guardadas fora do PC. Nunca gerar chave nova:** os instalados
  param de aceitar atualização.

## 6. Segredos, variáveis, environments e permissões

| Item | Hoje | Como conferir depois |
| --- | --- | --- |
| Segredos do repositório | `DESKTOP_ENDERECO_ARMAZENAMENTO` e os de publicação (anexo). Ficam na transferência. | `gh secret list` |
| Variáveis | `GHCR_LIMPEZA_APAGAR` | `gh variable list` |
| Environment | `desktop-release` | Settings › Environments |
| Actions | ligado, todas as actions, sem exigir SHA | Settings › Actions |
| `GITHUB_TOKEN` | leitura por padrão; não aprova PR | Settings › Actions › Workflow permissions |

Na organização: conferir que ela e a empresa não restringem actions, que o `GITHUB_TOKEN` pode receber `packages: write` pedido pelo
job, e a aprovação de workflow de fork (padrão: quem contribui pela primeira vez).

Depois de transferir, conferir que a busca de segredos (secret scanning) e o bloqueio de envio de segredos (push protection) continuam
ligados (Settings › Code security da organização e do repositório). Em 31/12 os dois estão ligados.

## 7. Acessos

- Organização nova vem com restrição a aplicativos OAuth ligada: autorizar o GitHub CLI e o Git Credential Manager para ela.
- O token do `gh` precisa do escopo `admin:org` só para ler as configurações da organização (opcional; dá para ver na tela).
- Um `git remote set-url origin https://github.com/overtraining-app/consultoria-app.git` vale para todas as cópias de trabalho
  (a configuração é uma só). Mexe no `.git` da pasta principal: só com ok.
- GitHub Apps: instalar na organização o do Claude (sessões na nuvem) e o da hospedagem da landing (`site/`). Sem ele, a landing no
  ar continua, mas para de receber publicação.
- `app/app.json` `owner` é a conta da Expo: não muda.

## 8. PRs, checks e links

- PRs, issues e histórico vão junto; links antigos e `git fetch`/`push` redirecionam.
- Fazer a transferência com a fila vazia: nenhum lote aberto, nada rodando.
- O reaproveitamento de árvore já testada lê execuções anteriores; se não achar, testa de novo (só fica mais lento).
- **Nunca criar repositório ou fork chamado `GustavoToebe/consultoria-app`:** apaga o redirecionamento.

## 9. Medir o limite

Feito no teste gratuito (31/12): pico de 5. **Depois de ativar o pago, medir só o limite de novo**, antes de transferir.

No repositório público descartável `overtraining-app/medida-de-limite`, o workflow `medida`:

```yaml
name: medida
on: workflow_dispatch
jobs:
  esperar:
    strategy:
      matrix:
        n: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
        m: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    runs-on: ubuntu-latest
    steps:
      - run: sleep 180
```

Contar o pico a cada 20 s:

```sh
gh api --paginate "repos/overtraining-app/medida-de-limite/actions/runs/<id>/jobs?per_page=100" \
  --jq '.jobs[] | select(.status=="in_progress") | .id' | wc -l
```

- **Só transfere se o pico no plano pago passar de 60.** Com 60 ou menos: cancelar a rodada, parar e avisar o Gustavo.

## 10. Depois do limite confirmado

- Trocar o grupo único `e2e-suite-inteira` por um grupo por PR.
- Rodar a suíte com 32 e com 64 partes e **mostrar a diferença ao Gustavo antes de mudar** a quantidade.
- Suítes em paralelo **não** aceleram o merge sozinhas: quando um lote mescla, o seguinte precisa rodar de novo sobre a `main` nova.
  O ganho é não esperar na fila para saber se um PR passa. A fila de merge do GitHub testa o empilhado em paralelo: avaliar depois,
  em frente separada.
- Atualizar `docs/regras/fluxo-de-entrega.md`.

## O dia, em ordem

Antes (nada muda em produção):

| # | Passo | Quem | Tempo |
| --- | --- | --- | --- |
| A1 | `REGISTRO_IMAGENS` no `deploy.yml` e limpeza para organização: **mesclado pela fila normal antes do dia** (variável vazia = nada muda) | Claude | 30 min + CI |
| A2 | Endereço por aplicativo no atualizador (PR na Central, desligado): **mesclar só com ok**; publica a API da Central | Claude; ok do Gustavo | 30 min + CI |
| A3 | Guardar chave e senha do app de computador; anotar os aplicativos instalados no repositório | Gustavo | 15 min |

No dia:

| # | Passo | Quem | Tempo | Volta |
| --- | --- | --- | --- | --- |
| 1 | Ativar o plano pago | Gustavo | 5 min | cancelar o plano |
| 2 | Configurar Actions e autorizar `gh`/Git na organização | Gustavo | 10 min | desfazer na tela |
| 3 | Medir o limite de novo | Claude | 10 min | — |
| 4 | Copiar as imagens atual e anterior para a organização e baixar as quatro pelo servidor (anexo) | Gustavo | 25 min | apagar os pacotes novos |
| 5 | **Decidir: seguir ou parar.** "denied" no passo 4 ou pico de 60 ou menos no passo 3 = parar | Gustavo | — | último ponto sem efeito no app |
| 6 | Esvaziar a fila e conferir a última publicação; se saiu versão nova, repetir o passo 4 | Claude e Gustavo | 10 min a 1 h | — |
| 7 | **Transferir o repositório** | Gustavo | 5 min | **sem volta garantida** |
| 8 | Conferir segredos, variáveis, environment, permissões, secret scanning e push protection; instalar os apps | Claude e Gustavo | 15 min | — |
| 9 | Apontar o `origin` para o endereço novo | Claude (com ok) | 2 min | trocar de volta |
| 10 | Ligar os dois pacotes ao repositório e dar Admin (publicar e limpar) | Gustavo | 5 min | — |
| 11 | Ligar o endereço novo no servidor e criar `REGISTRO_IMAGENS` | Gustavo e Claude | 5 min | desligar a configuração e apagar a variável |
| 12 | Primeira publicação; saúde; simular a volta de versão | Claude e Gustavo | 15 min | voltar a versão |
| 13 | Redirecionamento do app de computador e `curl` nos dois canais | Gustavo e Claude | 10 min | repor a cópia |
| 14 | Suítes em paralelo (item 10) e medição de 32 × 64 partes | Claude | 30 min + 2 suítes | reverter o PR |

Entre os passos 7 e 11 **nada é mesclado na `main`**: a publicação falharia (a produção não muda, mas a fila trava).

## Fora do escopo
- Levar `plataforma`, `central-api-back` e os outros repositórios.
- Fila de merge do GitHub.

## A testar no dia (a documentação não responde)
- Se segredos e regras do environment vão junto.
- Se a restrição de OAuth alcança o GitHub CLI.
- Se copiar imagem entre donos mantém o mesmo identificador e os rótulos.
