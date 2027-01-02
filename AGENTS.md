# AGENTS.md — consultoria-app (plataforma de treinos e dieta)

Instruções compartilhadas entre ferramentas de IA; o `CLAUDE.md` só importa este arquivo. Aqui fica o núcleo, que vale sempre.
O detalhe de cada módulo mora em `docs/regras/` e vale tanto quanto este arquivo.

**Antes de mexer num módulo, leia o arquivo dele.** Se for grande, liste os itens (`grep -n '^- ' arquivo | cut -c1-120`) e leia inteiros
os que a tarefa toca. Assunto fora do índice: `grep -rln 'termo' docs/regras`. Saída truncada não conta como leitura completa.
Quem coordena envia aos subagentes o escopo e as regras pertinentes.

## Índice (`docs/regras/`)
- `docs/regras/api-pagamentos-e-financeiro.md` — cobrança, pagamentos (InfinitePay, Kiwify, Overtraining Pay), contrato digital, assinatura/plano aplicado, financeiro, Números, lembretes de cobrança. Itens: Números da consultoria; Minha conta; Plano aplicado; Pagamentos do aluno ao treinador; Saída e tempo mínimo no app; Recebimento online pela InfinitePay; Credencial; Link; Webhook; Retorno do navegador; Baixa; Para conferir; Estorno nunca é automático; Retenção; Recebimento online; Kiwify automática; Overtraining Pay; Link de pagamento antes do aceite; Financeiro, Fase 1; Contrato digital, passos 4 a 6; Contrato fechado; Financeiro, Números e alimento; Lembretes de cobrança; inadimplência.
- `docs/regras/api-catalogo-e-planejamento.md` — catálogo de exercícios e alimentos, suplementos, modelos do Planejamento, planos de treino/dieta/mobilidade, pastas, troca de plano, "ver como o aluno". Itens: Modelos do Planejamento; Catálogo público; Imagem ou GIF do exercício; Suplementos e ergogênicos ficam na biblioteca; Suplementos Heavy Suppz são o padrão do sistema; Aplicar modelo; Planejamento no app; Descrição do cabeçalho de página; Financeiro, textos do topo; Aparência e preferências; Questionários no app; Modelos do Planejamento; "Ver como o aluno"; Plano do aluno × modelo do Planejamento; Planos; Dieta por dia da semana; Copiar plano para outro aluno; Mobilidade; Pastas; Troca de plano do aluno; observação do item; TACO.
- `docs/regras/api-migrations.md` — criar ou alterar migration (total no teste, regras de numeração e do que subir junto). Itens: Migration nova.
- `docs/regras/api-integracoes-e-plataforma.md` — push, regras de atenção, cardio/HIIT, WhatsApp, verificação humana (Turnstile), Central, logo, redes sociais, CEP, Google Agenda. Itens: Push do Expo; Regras de atenção do treinador; Cardio e HIIT; WhatsApp oficial da Meta; Conversas pelo WhatsApp; Verificação humana; Integração com a Central; Logo da consultoria; Redes sociais; Lote da tarde de 25/11; Busca de CEP; suporte; lista de espera; TRIAL; Automações; Google Agenda.
- `docs/regras/api-aluno-ficha-e-dados.md` — foto de perfil, meus dados, cuidados de saúde, ficha, termos e privacidade (LGPD), anamnese, ciclo, atualizações e questionários, fotos, avaliação física, retorno imediato, unidade da carga. Itens: Foto de perfil do aluno; Meus dados do aluno; Cuidados de saúde; Ficha do aluno › Dados; Tela larga, revisão 2; Botões e folhas; Termos e privacidade; Privacidade do aluno; Anamnese; Ciclo menstrual; Atualização; Fotos da atualização; Comparação de fotos; Avaliação física; Retorno imediato; Unidade da carga; Gestão dos questionários; modelos de fábrica; exames de sangue; NPS.
- `docs/regras/api-crm-e-comunidade.md` — CRM de interessados, indicação, aniversários, pods, comunidade (mural, aulões, enquetes, playlists). Itens: CRM de interessados; Indicação de alunos; Aniversários dos alunos; Pods da comunidade; Miúdos com API; Link público no questionário; Comunidade; Data de nascimento, perfil reservado e comentários paginados; Como o nome do aluno aparece para os colegas; Comunidade organizada; Filtro de conteúdo; Enquetes, reações por código e capa de vídeo; Playlists da comunidade; Capa do YouTube.
- `docs/regras/api-importacao-vitrine-e-inscricao.md` — importação assistida, inscrição por link e perguntas, ficha em abas, tags, meta do peso, supervisão, migração assistida, execuções, vitrine, posts e contato. Itens: Importação assistida; Importação assistida, tela; Inscrição por link; Perguntas da inscrição; Planos na inscrição pública; Rodada de 28/11; Ficha do aluno em abas; Cabeçalho da ficha e contato; Tags de aluno; Histórico do aluno no app; Meta do peso; Supervisão da equipe; Migração assistida, fase 1; Migração assistida, fase 2; Histórico do aluno para o treinador; Execuções; Vitrine da consultoria; Página pública da vitrine; Página da consultoria e avaliações; Perfil profissional e busca de profissionais; Posts da consultoria; Contato da consultoria; anamnese e aprovação da inscrição.
- `docs/regras/app-navegacao-e-configuracoes.md` — menu do treinador, busca, links na web, seções recolhidas, rolagem, configurações, assinatura e faturas. Itens: Assinatura e faturas; Busca e conta do treinador; Links na web; App; Menu do treinador; Rolagem, WhatsApp e renegociar; Configurações; Mensagens (conversas do WhatsApp).
- `docs/regras/app-voltar-e-filtros.md` — botão voltar, filtros vindos do endereço e nas listas, menu da pasta. Itens: Voltar; Filtros vindos do endereço; Filtros nas listas; Menu ⋯ da pasta.
- `docs/regras/app-editor-de-treino.md` — metodologia, técnicas, séries (cluster, rest-pause), editor de séries e de treino, editores de plano e modelo. Itens: Metodologia; Técnicas; Série; Etapas do Cluster e do Rest-pause; Editor de séries; Editor de treino reorganizado; Editor de treino em lista + inspetor; Série aberta no editor de treino; Escolher exercício; Editor de treino; Editores; Editores de plano; Acabamento dos editores; Ajustes de clareza; placas e troca de exercício; carga extra e academia; treino por semanas; perfil de resistência prescrito.
- `docs/regras/app-aluno-e-dieta.md` — anamnese do aluno, mobilidade, água, preparo, lista de compras, dieta do aluno, cargas, passeio, aba Treino e Início do aluno, montador de telas. Itens: Anamnese do aluno em páginas; Mobilidade do aluno; Água por dia; Modo de preparo e opções da refeição; Lista de compras; Grupo do alimento; Dieta do aluno; Cargas por divisão e Histórico; "Usar receita" do editor de treino; Passeio pelo menu; Aba Treino do aluno, "Orientações do treinador"; Início do aluno; Cargas por divisão; Montador de telas; escolher alimento.
- `docs/regras/app-ficha-e-biblioteca.md` — ficha do aluno (treinador), PDFs, ajuda, Números, biblioteca. Itens: Ficha do aluno; PDFs; Ajuda; `ui/RolagemComTopo`; Números; Biblioteca.
- `docs/regras/app-inicio-e-listas.md` — Início do treinador, tela acesa do aluno na academia, renovar pasta, revisão em fila, ações em lote na lista de alunos.
- `docs/regras/app-agenda.md` — agenda do treinador, agenda presencial, calendário e eventos pessoais, reserva online, tarefas e foco do app de computador. Itens: Agenda do treinador; Agenda presencial; Calendário e eventos pessoais; Reserva online; Tarefas do treinador; Foco e relógio do treinador.
- `docs/regras/app-pdf-e-migracao.md` — cabeçalho e modelos de PDF, conversor de planilha, migração assistida (app), colar treino de PDF. Itens: PDF; Todo PDF começa por `cabecalhoDoPdf`; Modelos e opções do PDF; Conversor de treinos e dietas da planilha do Saraiva; Migração assistida, fase 1; Migração assistida, fase 2; Trazer pronto; Colar treino de PDF / Google Docs; formato do PDF.
- `docs/regras/scripts-e-importacao.md` — importação de dados e planilhas, scripts de importação, anamnese e inscrição do Saraiva. Itens: Importação de dados; Planilha completa; Importação de alunos e histórico de peso de outra planilha; Conversor da planilha do treinador; Importação de conteúdo do Saraiva; Anamnese do Saraiva; Inscrição do Saraiva.
- `docs/regras/pos-piloto.md` — impressão web, pausar acesso por atraso, ficha rápida pós-WhatsApp. Itens: Impressão web; Pausar acesso do aluno por atraso; Ficha rápida pós-WhatsApp.
- `docs/regras/fluxo-de-entrega.md` — testes no GitHub, push e CI, lote de integração, Central e VPS. **Leia antes de commit, push ou merge.**
- `docs/regras/producao-e-ambiente.md` — decisões de produto, stack completa, chaves de funcionalidade, ambiente local e de produção, papéis do banco, cadastro com confirmação de e-mail, comandos.
- `docs/regras/api-equipe-acesso-e-convites.md` — equipe, perfis, teto de permissões, convites (aluno, lote, equipe), acesso definido pelo treinador, desativar acesso.
- `docs/regras/api-auditoria-sessao-e-limites.md` — auditoria, erros, sessão e refresh, e-mail de acesso, senha provisória, MFA, `TenantContext`, limites, rota pública que grava, qualidade (ArchUnit, JaCoCo).
- `docs/regras/app-design-e-pecas.md` — tokens, níveis, tipografia, botões, seleção, tela larga, peças de `ui/`, preferências pessoais, movimento.
- `docs/regras/app-sessao-e-offline.md` — dado sensível no aparelho, renovação da sessão entre abas, "Sair" × sessão recusada, fila de envio, aluno offline.
- `docs/regras/app-testes-e-build.md` — lint do React 19, pastas do app, pacote da web por área, e2e (Playwright), build do celular (EAS).
- `docs/regras/lote-01-12.md` — itens do lote de 01/12.
- `docs/regras/codex.md` — orquestração no Codex (perfis, agentes). Vale só para o Codex.

## Regras que não podem ser quebradas
- Um treinador **nunca** vê nem altera dado de outra consultoria; um aluno só vê os **próprios** dados. Toda leitura e
  escrita é autorizada no servidor; nunca confiar em id de consultoria ou aluno vindo do cliente. Recurso de outra
  consultoria responde 404.
- Isolamento por `consultoria_id` com `@TenantId` (Hibernate) preenchido do banco, nunca do token nem do corpo.
  `@TenantId` não protege SQL nativo: toda consulta nativa filtra `consultoria_id`/`aluno_id` explicitamente.
- Plano **publicado é imutável**: editar mexe só no rascunho; publicar cria versão nova. Registro do aluno aponta para
  a versão executada.
- Registro do aluno é **idempotente**: reenviar o mesmo registro não duplica.
- Peso, dieta, suplementação e observações são **dados sensíveis (LGPD)**: nunca em log, no git ou em outro serviço.
  Seed e testes só com dados fictícios.
- Segredos só em variável de ambiente, **sem valor padrão**. Nunca no git (`.env` ignorado; `.env.example` sem valores).
- O app anexa token e cookies **somente** à própria API (`caminhoDaApi` do `@plataforma/web`). Link de vídeo abre fora do app, sem token; só o YouTube toca embutido (`youtube-nocookie.com`, por iframe ou WebView montado pelo id depois do toque, sem token nem cookie nosso), e o botão externo permanece. Exceção: o vídeo do treino concluído (mídia do aluno no bucket) toca embutido no "Ver treino" do treinador por um endereço de leitura de 5 min pedido só no toque (`/alunos/{alunoId}/sessoes-concluidas/{id}/midias/{midiaId}/link`), sem token nem cookie da API; na web há "Abrir em outra aba". O vídeo próprio do exercício segue a mesma exceção, para a equipe e para o aluno (`/exercicios/{id}/video/link` e `/aluno/exercicios/{id}/video/link`): mudo, em repetição, e só ele fica em cópia no aparelho do aluno.
- Nada de `alert()`, `confirm()` ou `Alert.alert`: confirmação é painel na tela.
- Não opinar nem calcular nada sobre saúde, suplementos ou protocolos. Não inventar carga, repetição ou valor
  nutricional: ausência de dado é "—" (com exceção dos modelos e alimentos padrão da biblioteca inicial, D-007, e dos pares de leitura dos Dados do aluno, que dizem "Não informado", `NAO_INFORMADO`). Recurso que não existe não aparece na tela.

## Produto
- **Overtraining** (nome do produto; os nomes internos `treinos`, `TREINOS_*` e `br.com.treinos` não mudam): plataforma para **vários
  treinadores**, cada um com sua consultoria isolada, montarem treino e dieta. O aluno vê o plano só leitura e registra carga e
  repetições no celular ou na web, inclusive sem internet. O Saraiva (Saraiva Team) é o primeiro treinador.
- Idioma do código, comentários, mensagens de erro, interface e commits: **português**.
- Monolito modular: uma API, um PostgreSQL, um único app Expo (web, Android e iOS), com o papel vindo do login.
- **Até o primeiro cliente real**, nada precisa ser compatível com versões, formatos, dados, rotas ou migrations antigas: não crie
  código de transição. A regra deixa de valer quando o Gustavo disser que o primeiro cliente entrou.
- **Tudo liberado em produção (28/11):** chave de funcionalidade nasce ligada. Ficam desligadas só `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO` e
  as que dependem de segredo ou de proteção; o cadastro aberto só com o Turnstile. Detalhe em `producao-e-ambiente.md`.

## Stack
- `api/`: Java 25 · Spring Boot 4.1.1 · Hibernate 7 · Jackson 3 · PostgreSQL 18 · Flyway · Testcontainers · Maven. DTOs `record`,
  `ApiException` com `codigo`, `@Transactional` no service, `@PreAuthorize` em toda rota. Biblioteca `plataforma` 1.10.0.
- `app/`: Expo SDK 57, Expo Router, Node 24.21.0. Dependência só com `npx expo install`; a exceção é `@plataforma/web`, fixado pela URL
  da Release no `package.json`. Estilo: Uniwind + Tailwind 4; `tema/tokens.ts` é a fonte e o `global.css` a espelha.

## O que mais se erra
- Permissão vem do banco a cada requisição, nunca do JWT; no app, `useSessao().pode()` é só apresentação.
- Rota pública que grava em tabela com `@TenantId` abre a transação **dentro** de `TenantContext.executarComo(...)`.
- CPF, endereço, telefone, e-mail, código de convite e token nunca vão a log, auditoria ou mensagem de erro.
- `api/cliente.ts` é o único lugar do app que fala HTTP; `api/rotas.ts` tem uma função por rota. Token nunca em `localStorage`.
- Regra pura em `app/src/dominio/`, com teste; `src/app/` só tem rotas.
- Telefone na tela usa `ui/CampoDeTelefone`; senha, `ui/CampoSenha`; segredo ou chave, `ui/CampoDeChave`.
- Tela: reuse a peça de `ui/` e os tokens; situação → cor conforme `docs/design-e-front.md` 4.5; problema comum se corrige na peça.
- Migration nova segue `docs/regras/api-migrations.md`, inclusive o total no teste.

## Central e VPS
- A Central (`../central-unificada`) não é multi-tenant, mas **esta API é**: não traga de lá consulta sem isolamento. Antes de mexer na
  integração leia `docs/integracao-central.md` e `../central-unificada/central-api-back/docs/contrato-integracao-v1.md`. Acesso ao outro
  repositório não autoriza mudança fora do escopo; nunca rode script de produção como teste.
- Acesso à VPS: `../central-unificada/AGENTS.md`, item "Acesso do Claude à VPS".

## Qualidade ao programar (30/12): o erro é pego por quem faz
Detalhe em `docs/regras/qualidade-ao-programar.md`. Quem coordena manda estas regras junto da tarefa de cada agente.
1. Antes: leia a regra e quem usa a peça; 5 linhas com o que muda, o que não pode mudar e o que pode quebrar; casos chatos.
2. Um passo por vez, com o lint do arquivo; regra e conta começam pelo teste (quem roda é o GitHub).
3. Tela: o e2e da CI cobre 390 e 1366 px, com dado normal, vazio, enorme e com erro (nada sobe no PC). Releia a própria mudança e faça commit pequeno.
4. Antes de "pronto": junte a `main`, liste os afetados (`node scripts/testes-afetados.mjs`) e rode o lint dos arquivos mexidos; teste novo
   5 vezes (no GitHub); correção vem com o teste que pega o erro. Relate o que rodou e o que não rodou.
5. Revisão de outro agente, obrigatória em dinheiro, permissão, saúde, banco, login e envio do treino do aluno.
6. PR em rascunho: a CI testa a entrega sozinha; um push, com tudo pronto. Só entra no lote o que ficou verde.
7. Lote de até 5 entregas, nunca duas na mesma tela. Antes de mudar teste: código errado, tela mudou ou teste instável?
8. Erro que escapou vira linha na tabela; o mesmo tipo duas vezes vira teste ou lint. Urgência não pula teste, revisão nem CI verde.

## Testes, push e pastas de trabalho
Detalhe e casos especiais em `docs/regras/fluxo-de-entrega.md`.
- **Nenhum teste roda no PC (Gustavo, 02/01):** nada de jest, typecheck, e2e ou `mvn`; no PC, só o lint dos arquivos mexidos.
- **Entrega:** cada uma abre PR em rascunho e o GitHub testa: e2e só dos specs afetados, em até 6 partes; tipos, lint, jest e API da parte
  que mudou. Um push por entrega pronta, não um por commit.
- **Lote:** a suíte inteira da e2e roda só no lote, de até 5 entregas, uma por vez (`E2E_SUITES` 1). **Só o check `suite-inteira` verde, no
  commit que será mesclado, libera o merge.** Fila por `sh ~/.claude/scripts/fila.sh por <branch>`; CI por `ci-mesclar.sh`.
- **Falhou:** leia todas as falhas, corrija todas, volte o PR para rascunho e rode no GitHub só as que falharam.
- **Agentes:** até 8 de edição, mais 1 que junta os lotes e 1 que revisa; nunca dois na mesma tela; ninguém espera a CI parado. Suíte com
  espera acima de 30 minutos em três lotes seguidos: não aumente agentes, junte lotes maiores e avise o Gustavo.
- **PR separado, com revisão e bateria completa:** migration, login, permissão/tenant, dinheiro, dado de saúde, contrato da API e deploy/CI.
  Dependências e build para as lojas também pedem bateria completa. Mudança só de docs não roda e2e.
- **Push na `main` publica produção:** pronto e verde sobe sem pedir, avisando depois (21/12). Cada entrega vive na própria branch
  até o lote (23/12). Não reexecute job que falhou sem corrigir a causa.
- Push só de `*.md`, `docs/`, `site/` ou `site-testes/` não roda a CI.
- Pasta separada (`git worktree`) precisa do próprio `npm ci` em `app/`: `node_modules` em atalho (junction) faz o export sair sem rotas.
  **Antes de apagar uma pasta assim, desfaça o atalho com `rmdir` no `node_modules`**, senão o da pasta principal vai junto.

## Manter atualizado
- Mudança que invalida uma regra atualiza o arquivo certo de `docs/regras/` no mesmo lote. Este núcleo só muda com regra que vale para
  o projeto inteiro: mantenha-o abaixo de 200 linhas e de 32 KB.
- Frente nova ganha `docs/planos/<assunto>.md`, copiado do MODELO, antes do primeiro commit de código; a cada entrega, marque o passo com
  o commit e mova a sobra para "Pendências soltas" do README de planos.
- **Não leia inteiros** `docs/planos/README.md` e `docs/design-e-front.md`: `grep` pelo assunto ou liste os títulos (`grep -n '^#'`).

## Comandos
- No PC: `cd app && npx eslint <arquivos mexidos>`; `npx expo install --check`.
- Só na CI: `mvn verify` (API, JDK 25), `npm run typecheck`, `npm test` e a e2e (app).
- Tudo local: `cp .env.example .env` (preencher), `docker compose up -d --build`, abrir `http://localhost:8088`.
- Log da CI: só as linhas de falha, nunca o log inteiro.
