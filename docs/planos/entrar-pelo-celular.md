# Entrar no computador pelo celular (QR), item 62

Situação: Planejando (desenho pronto para revisão de segurança; nada de código) · Onde: branch `entrar-pelo-celular-62` · Atualizado: 02/01/2027

## Objetivo
O treinador ou alguém da equipe, já logado no celular, entra no computador (app ou navegador em tela larga) apontando a câmera
para um QR, sem digitar e-mail e senha. Aluno não vê nem consegue usar. Começa depois do item 63 (entrada por público), que
mexe no mesmo login.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Quem usa, prazos do QR, confirmação, avisos, limites, chave desligada | Como no pedido do item 62 | Gustavo |
| 2 | Duas etapas | Conta com a verificação ligada digita o código de 6 dígitos **no celular**, ao aprovar. O celular logado sozinho não conta | **Recomendação, falta o ok** |
| 3 | O que entra na lista de conectados | Toda sessão de treinador e equipe na web ou no app de computador (QR ou senha), **inclusive o navegador do celular**; lista parcial faria "Desconectar todos" enganar. E-mail e sino só para entrada por QR (menos que "cada computador novo" do pedido) | **Recomendação, falta o ok** |
| 4 | "Digitar o código" | Código de 8 caracteres (sem 0/O, 1/I/L) escrito embaixo do QR; o desenho ainda não o mostra | **Proposta, falta o ok** |
| 5 | Prazos depois de lido | 2 min para decidir no celular e 1 min para o computador receber | Proposta |
| 6 | Como testar em produção antes de ligar | A chave é uma só para todos: ligar, testar e desligar se algo falhar | **Falta o Gustavo dizer** |

**Por que a decisão 2:** quem ligou as duas etapas quer que um computador novo peça mais que uma coisa. Sem o código, quem tomasse
a sessão do celular criaria outra, nova e duradoura, sem segundo fator. Limite honesto: não impede o golpe ao vivo (a própria
pessoa aprova) e o autenticador costuma estar no mesmo aparelho. Quem não ligou as duas etapas não digita nada a mais.

## Fluxo
1. A entrada do treinador em tela larga cria um pedido. O computador sorteia um segredo e manda só o SHA-256 dele; recebe o
   identificador (vai no QR, como texto que não é link), o código digitável e o número de 2 dígitos.
2. Enquanto a tela está visível, pergunta pelo pedido a cada 3 s e troca o QR a cada 60 s. Depois de 3 min parada, mostra
   "Gerar novo código".
3. No celular, em Conta > Entrar no computador: câmera ou código. Ler prende o pedido àquela conta (um `UPDATE` só; o segundo
   celular perde) e o computador passa a mostrar "Confira no celular", sem trocar mais o QR.
4. O celular mostra aparelho, "mesma internet" (sim, não ou não deu para saber), hora, três números, o aviso "Alguém mandou este
   código para você? Não continue." e, se for o caso, o campo das duas etapas.
5. Número errado ou "Não sou eu": pedido cancelado; "Não sou eu" oferece a lista de conectados. O número é conferido antes das
   duas etapas; código das duas etapas errado só gasta o limite, não cancela.
6. Aprovado, o computador recebe **sessão própria e nova** (nada do celular é copiado) e mostra o nome e a consultoria de quem
   entrou. Saem e-mail e sino com o caminho para desconectar.
7. A internet caiu entre aprovar e receber: o computador tenta de novo dentro do prazo. Se a resposta se perdeu depois de
   entregue, o pedido não reabre: gera outro código (o item órfão sai pela lista ou vence sozinho).

## Contratos
Públicas (identificador sempre no corpo, nunca no endereço; entram em `ROTAS_PUBLICAS_POST`):

| Rota | Entra | Sai |
| --- | --- | --- |
| `POST /auth/computador/pedidos` | `segredoHash` | 201 `pedido`, `codigo`, `numero`, `expiraEm` |
| `POST /auth/computador/receber` | `pedido`, `segredo` | 202 `situacao` (`PENDENTE`, `LIDO`, `RECUSADO`, `VENCIDO`), `expiraEm`; aprovado: 200 `LoginResponse`, uma vez só |

Do celular (`@PreAuthorize` de treinador; em `/eu`, onde o suporte da Central já não escreve):

| Rota | Entra | Sai |
| --- | --- | --- |
| `POST /eu/computador/ler` | `pedido` **ou** `codigo` | `id`, `aparelho`, `mesmaInternet`, `pedidoEm`, `numeros` (3), `pedeCodigoMfa`, `expiraEm` |
| `POST /eu/computador/aprovar` | `id`, `numero`, `codigoMfa?` | 204 |
| `POST /eu/computador/recusar` | `id` | 204 |
| `GET /eu/computadores` | | `id`, `aparelho`, `atual`, `conectadoEm`, `ultimoUsoEm` |
| `DELETE /eu/computadores/{id}` e `DELETE /eu/computadores` | | 204 |

- Pedido desconhecido, vencido, usado ou de outra conta: o mesmo 404 `PEDIDO_INVALIDO`. Número errado: 409 `NUMERO_ERRADO`.
  Erro das duas etapas nestas rotas não é 401 (o app trataria como sessão vencida).
- A sessão que está olhando aparece como "este aparelho" e fica fora de "todos" (visto do computador, "todos" inclui o celular).
  Não se esconde aparelho pelo que o navegador diz ser: é falsificável e deixaria sessão invisível.
- `/auth/computador/*` não usa o cookie: entra na mesma dispensa de CSRF do `/auth/login` (`SecurityConfig`), senão um cookie
  antigo no navegador barraria a entrada.
- `aparelho` é um nome curto montado no servidor ("Windows · app Overtraining", "Mac · navegador"); o texto do navegador não é guardado.
- `GET /publico/configuracao` e `GET /eu` ganham `entrarPeloCelular`.
- App de computador: comandos Rust próprios criam o segredo, guardam e o enviam; ele nunca passa pela WebView, e
  `/auth/computador/receber` entra em `rota_emite_sessao`. Versão sem os comandos não mostra o QR.
- Navegador: segredo só na memória da tela; recarregou, pede outro.
- Celular: o QR é lido na web (Chrome e Safari). Biblioteca candidata: `qr` (JavaScript puro, sem dependências), carregada só
  nessa tela; adotar só depois de ler bem em Android e iPhone reais. A CSP atual não aceita WASM. O QR é desenhado com `ui/CodigoQr`.

## Dados e migration
Número provisório, renumerado na junção; só aditiva (tabelas sem FK, índices e, no fim, `ADD CONSTRAINT`), total no teste e
permissões conforme `docs/papeis-banco.md`.

- `pedido_computador`: global (nasce sem consultoria), por JDBC como `EscolhaDeContaRepositorio`. Só hashes do identificador, do
  código e do segredo; `numero` e os dois falsos (fixos, para duas leituras não revelarem o certo); `aparelho`, hash do IP,
  `situacao` (`PENDENTE` > `LIDO` > `APROVADO` > `USADO`, ou `RECUSADO`/`VENCIDO`), `usuario_id`, `credenciais_versao`, `expira_em`.
  Limpeza agendada, que audita os vencidos já lidos e apaga os antigos.
- `computador_conectado`: `consultoria_id`, `usuario_id`, `aparelho`, `origem` (`QR` ou `SENHA`), hash do refresh atual,
  `conectado_em`, `ultimo_uso_em`. Sai na exclusão e na anonimização da conta e entra na exportação.
  - O item nasce em todo ponto que abre sessão de treinador: senha, escolha de conta, cadastro confirmado, convite de equipe, QR e
    a reabertura (troca de senha, duas etapas). Na renovação, refresh vivo sem item (aberto antes da chave) ganha um.
  - Sem gravar o item, a sessão não sai (falha fechada). Na renovação, se o item achado sumiu durante a rotação, a sessão nova
    é encerrada.
  - O token de acesso leva o id do item (`cmp`); o filtro JWT recusa na hora se o item sumiu. Custa uma leitura por chave
    primária a cada requisição, sem cache.
  - A lista cruza com o refresh vivo: sair, trocar a senha e desativar tiram o item sem código a mais.
  - Desconectar **apaga** o item e o refresh dele. Marcar como revogado não serve: o módulo trata a volta de um token revogado como
    reuso e derrubaria também o celular.

## Ameaças e como cada uma é barrada
| Ameaça | Barreira |
| --- | --- |
| QR trocado ou mandado por golpista | Só o app lê; aparelho, "mesma internet", hora, três números (um erro cancela), aviso, prazo curto, e-mail e sino, desconectar. **Risco que sobra:** site falso repassando ao vivo QR e número. "Mesma internet" é só informação (4G e IPv6 dão falso "não") |
| Alguém aprova o QR de outro com a própria conta, para a vítima digitar dados na conta errada | Código impossível de adivinhar no prazo; o computador mostra nome e consultoria ao entrar |
| Repetição (foto do QR, reenvio) | 60 s para ler, uma conta por pedido, uma entrega; o identificador sem o segredo não recebe nada |
| Roubo da sessão | Segredo só no computador (Rust no app); refresh em cookie `HttpOnly` na web ou no cofre; sessão que entrou por QR não aprova outro computador; duas etapas; desconectar e trocar a senha |
| Força bruta (código, segredo, número) | Identificador e segredo com 128 bits ou mais; código de 8 caracteres; uma tentativa de número. Limite por IP (criar; no receber só as falhas, pois a consulta normal é a cada 3 s) e por conta e IP (ler, aprovar, código das duas etapas), separado do limite do login |
| Muitos pedidos para entupir | Limite por IP e limpeza; o login com senha não depende disso |
| Outra consultoria | A consultoria da sessão nova vem do usuário no banco, nunca do pedido; listar e desconectar só os próprios; id alheio dá 404 |
| Conta de aluno | Rotas do celular só para treinador; o papel é conferido de novo na entrega; a entrada do aluno não muda |
| Suporte e "Ver como o aluno" | Suporte é barrado nas escritas de `/eu`. "Ver como o aluno" é prévia na sessão do treinador (não há token de aluno): o app esconde a opção na prévia |
| Conta desativada, senha ou perfil trocado no meio | Na aprovação **e** na entrega, lido do banco: ativa, treinador, não técnica, sem senha provisória, mesma `credenciais_versao` e consultoria liberada |
| Vazamento em log | Código, segredo e token nunca em log, auditoria ou erro. Auditoria: aprovado, recusado, vencido (só o que foi lido, pois antes não há consultoria) e desconectado |

## Chave
`TREINOS_ENTRAR_PELO_CELULAR_HABILITADO`, padrão `false` (exceção pedida à regra de nascer ligada): desligada, as rotas novas dão
404 e nada aparece. Vai no `application.yml`, compose, `.env.example`, `ChavesPadraoDaProducaoIntegrationTest` e
`docs/regras/producao-e-ambiente.md`.

## Testes
- API (integração): vencido; recebido duas vezes (também em paralelo); segredo errado; aluno, suporte e sessão de QR tentando
  aprovar; outra consultoria (lista, desconecta e id alheio); conta desativada e senha trocada entre ler, aprovar e receber; senha
  provisória; dois celulares; número errado; duas etapas (sem código, errado, recuperação); limites; chave desligada; desconectar
  (acesso e renovação caem, os outros continuam); sessão anterior à chave ganha item na renovação; entrar com cookie antigo no
  navegador; reuso de refresh; nada sensível em log ou auditoria.
- Rust: segredo não volta à WebView; tokens de `receber` ficam no Rust.
- App (unitário e e2e): tela larga e estreita, troca do QR e "Gerar novo código", queda de internet na espera, câmera negada,
  confirmação, lista.
- À mão: Android e iPhone com o app instalado na tela inicial; app de computador no piloto.

## Passos
- [ ] 1. Revisão de segurança deste desenho por outro agente e ok das decisões 2, 3, 4 e 6 — commit/run: —
- [ ] 2. Prova da leitura de QR em Android e iPhone reais, numa página com HTTPS (a câmera não abre pelo IP local) — commit/run: —
- [ ] 3. Migration, API, chave, auditoria e testes de integração — commit/run: —
- [ ] 4. Conectados (Perfil > Segurança), e-mail e sino — commit/run: —
- [ ] 5. Entrada em tela larga na web — commit/run: —
- [ ] 6. Rust e app de computador — commit/run: —
- [ ] 7. Tela do celular (câmera, código, confirmação), Ajuda e `docs/regras` — commit/run: —
- [ ] 8. Conferir no proxy de produção que a câmera é permitida, revisão independente, avisar para testar e só então ligar — commit/run: —

## Fora do escopo
- Aluno, notificação push de aprovação, lista da equipe vista pelo administrador, reconhecer o mesmo computador entre entradas
  (cada entrada por QR avisa).

## O que ficou para trás
- (nada ainda)

## Ajustes da revisão de segurança (02/01): valem sobre o texto acima

1. A chave fecha só criar, ler, aprovar e receber. Registro do computador, conferência do claim, lista e "Desconectar" ficam sempre ativos.
2. Renovação de treinador sem registro é recusada; a troca do refresh atualiza o registro com `WHERE hash = anterior` (zero linhas encerra a sessão nova); token de treinador sem o claim é recusado. A sessão nasce num ponto só, com teste de arquitetura.
3. O pedido guarda qual sessão leu e aprovou, e a entrega confere que ela ainda existe. "Desconectar todos" cancela os pedidos em andamento; "recusar" vale também depois de aprovado.
4. O número de conferência só é devolvido ao computador depois que o pedido foi lido.
5. Sem código digitável na primeira versão (depende da resposta do dono).
6. O código das duas etapas usa o mesmo limite do login (IP e usuário), contado antes de conferir; o pedido morre após 5 erros; os demais limites ficam escritos no plano, com folga por IP para criar.
7. Entrega nesta ordem: conferir conta, papel, consultoria e sessão que aprovou; consumir o pedido num `UPDATE` atômico (segredo e prazo no `WHERE`); só então abrir a sessão, com a versão de credenciais gravada no pedido. Segredo errado responde 404 e não altera o pedido. Aprovação exige o pedido ainda lido. Entrar com senha durante a espera descarta o pedido.
8. "Desconectar" avisa que o que já está guardado naquele computador continua lá, cifrado.

Menores: mostrar só o alerta de "outra internet"; "aparelho" aparece como informado pelo computador; hash de IP com sal; prazo de limpeza de `pedido_computador`, também na exclusão da conta; liberar só os dois caminhos exatos, só JSON; auditoria distingue entrada por QR; DTOs com `toString` mascarado. Antes de programar, confirmar se a biblioteca de autenticação aceita claim na abertura da sessão.

Testes a mais: chave desligada com sessão de QR viva; refresh sem registro; "Desconectar todos" entre aprovar e receber; segredo errado sem efeito; login com senha durante a espera.
