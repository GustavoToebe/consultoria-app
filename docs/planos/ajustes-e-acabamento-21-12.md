# Overtraining — ajustes e acabamento da lista de 21/12

Situação: Planejando · Onde: main · Atualizado: 21/12/2026, conferido na `origin/main` do app (20/12, `7d2f40c8b`)

## Objetivo

Corrigir de uma vez os defeitos pequenos que o Gustavo apontou com captura na lista "versão para análise": busca que não acha com acento, rodapés de modal apertados, importação sem espaço, menu de foto, auditoria e caixa de novidades. Sem contrato novo, exceto onde dito.

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Busca | Toda busca do app ignora caixa e acento. Hoje a lista de Alunos ignora só a caixa | Gustavo (captura "Joao") |
| 2 | Rodapé dos modais | Corrigir na `Folha` (peça compartilhada), não por tela | Regra do projeto (`AGENTS.md`) |
| 3 | Auditoria | Não guardar o conteúdo enviado e devolvido (peso, dieta e observações são dados sensíveis). Mostrar o que mudou só pelo nome dos campos | Proposta, a confirmar |
| 4 | Menu da foto | O modal "Foto de perfil" da ficha já existe na main (ver grande, Trocar, Remover); falta só conferir Tirar e Carregar com o desenho da captura. Emoji e figurinha ficam de fora | Proposta, a confirmar |
| 5 | Novidades | As novidades do treinador já existem na main; o sino e os comunicados entram na Central de notificações (plano próprio), integrando-as | Gustavo (21/12) |
| 6 | Novo aluno | Salvar no cabeçalho e "Convidar agora" ao salvar | Claude, com autorização do Gustavo (21/12) |

## Passos

- [ ] A1. Busca de alunos sem acento (API) — commit/run: —
- [ ] A2. Varredura das outras buscas e filtros do app: Ctrl+K, tags, pastas, Atualizações e listas filtradas no cliente — commit/run: —
- [x] A3. Rodapé da `Folha`: "Técnicas do catálogo" e "Colar treino" — tela no `4d5567081` (PR #426, já na main); acerto da spec: commit pendente
- [ ] A4. Importação assistida: espaço entre os botões de cada termo e resultado "Concluída" — commit/run: —
- [ ] A5. Foto de perfil: conferir o modal existente contra a captura; completar só o que faltar — commit/run: —
- [ ] A6. Auditoria: busca livre, detalhe organizado, estado vazio — commit/run: —
- [ ] A7. Novidades: passou para `central-de-notificacoes-21-12.md` — commit/run: —
- [ ] A8. Tela "Novo aluno": retângulo vazio do cabeçalho — commit/run: —

### A1. Busca de alunos

Causa (lida na main): `AlunoService.java:156` usa `Buscas.padrao`, que só tira espaço e põe em minúscula, e `FiltrosDaListaDeAlunos.java:145-148` compara `cb.lower(nome)`. `Buscas.padraoSemAcento` já existe (`Buscas.java:38`), mas trocar só o padrão não basta: o nome gravado ainda tem acento. Antes de editar, ver como Interessados (`FiltrosDaFila.java:98`, `nomeBusca`), Atualizações (`AtualizacaoService.java:542-546`) e a Biblioteca resolvem o lado do banco (extensão `unaccent`, coluna normalizada ou filtro em memória) e repetir o mesmo caminho. **Aceite:** "Joao" acha "João Rodrigues", "joão" também; teste de integração com dois alunos e duas consultorias (404 entre elas).

### A2. Varredura (resultado da conferência na main)

Já ignoram acento: Interessados (só o nome; o e-mail não), Atualizações, Comunidade, Ctrl+K (`ajuda/busca.ts`), catálogos da Biblioteca e Contratos. **Não ignoram:** Alunos (A1), cobranças (`CobrancaService.java:136`) e lançamentos (`LancamentoService.java:61`). Tags, pastas e Sem registro não foram confirmados: ler `SemRegistroService`/`PainelService` e as buscas de tag e pasta antes de dar a varredura por fechada.

### A3. Rodapé da Folha

As duas telas passam `rodape` à `Folha` (`ui/Folha.tsx:78-81`: `rodape` e `statusDoRodape`; `FolhaDoCatalogo.tsx:71-72`, `FolhaImportarDeTexto.tsx`). Já houve correções do rodapé (`composicao-visual.md`, commit `04cb44ea`; `ajustes-de-layout-25-11.md` T-018) e a T-305 do toast acima do rodapé no nativo ficou "sem aparelho": ver se o defeito da captura é o mesmo. Na captura o texto de ajuda, o botão e o motivo ficam colados e o rodapé parece cortado. Reproduzir em 390 e 1280 px, claro e escuro, achar a causa no rodapé da `ui/Folha` e corrigir lá. Dispara a suíte e2e completa.

**Resultado (22/12, base `ea75273d0`):** a causa não era a `ui/Folha`. A `FolhaDoCatalogo` punha a nota, o botão e o motivo numa `View` própria dentro de `rodape`; em 1280 px a ação ficava presa à esquerda, sob a nota. O `4d5567081` já passou a nota para `statusDoRodape`, e a peça não mudou. No "Colar treino" o defeito **não foi reproduzido** (390 e 1280 px, claro e escuro). `e2e/rodape-da-folha-21-12.spec.ts` mede a posição: com a tela antiga falham os 3 casos de 1280 px (em 390 px a antiga já passava). A spec estava vermelha na main por falta da simulação de `GET /importacoes/assistidas/apelidos`; simulação incluída, 12 de 12 verdes.

### A4. Importação assistida

`TermosParaConferir.tsx:56-73` põe "Usar sugestão / Corrigir / Manter como está" numa linha só; usar `ui/LinhaDeAcoes` (quebra linha) e o padrão de composição P1–P5 de `docs/design-e-front.md` 4.6. O "Concluída" (`TelaImportacao.tsx:61-62`, `:706`) é um selo e o resultado final tem quatro cartões (não é um modal) com 0 em destaque: proposta de frase-resumo no topo ("1 aluno atualizado"), zero em tom suave e cor só no que aconteceu. **A confirmar com o Gustavo**: o que, na captura, ele quer diferente.

### A5. Menu da foto

Na main já existem `ModalFotoDePerfil.tsx`, `FolhaAjustarFotoDePerfil.tsx` e `FotoDePerfilEditavel.tsx` (plano `foto-de-perfil-modal-11-12.md`: foto grande, "Trocar foto", "Remover foto" com confirmação, iniciais sem foto; o plano ainda diz "sem commit", confirmar a situação dele). O aluno tem o selo da câmera em `CabecalhoDoPerfil.tsx`. Resta comparar com a captura do WhatsApp e acrescentar só o que faltar.

### A6. Auditoria

Hoje o evento tem `{id, usuarioId, nomeUsuario, usuarioPerfil, acao, entidade, entidadeId, resumo, criadoEm, objetoNome, origem}` (sem resultado sucesso/falha e sem busca livre), e a lista tem filtros de pessoa, ação e período, atalhos por categoria e detalhe em `PainelDoEvento`/`FolhaDoEvento`. Trazer da referência: caixa de busca livre ("Pesquisar operação"), detalhe em blocos claros (quem, o quê, quando, origem, objeto), estado "0 registros" sem indicador girando e com "Remover filtros". Mostrar os campos alterados por nome exige gravar essa lista no evento (migration, sem valores). O resultado Sucesso/Falha da referência só entra se a API passar a auditar falhas; hoje o evento não tem esse campo. Antes de abrir o detalhe, ler a regra de auditoria em `docs/regras/` (a leitura dela ficou pendente).

### A7. Novidades

Decidido em 21/12: vira a **Central de notificações** (treinador e aluno), plano próprio em `central-de-notificacoes-21-12.md`. As novidades do treinador **já existem** na main (`/treinador/novidades`, janela de entrada, `novidade_vista`) e a Central as integra em vez de refazê-las. Nada a fazer neste arquivo.

### A8. Novo aluno

O retângulo vazio do canto superior direito ficou sem explicação. Decisão do Claude (o Gustavo autorizou ajustes): pôr no cabeçalho a ação principal **Salvar** e, ao salvar, oferecer "Convidar agora", que abre o convite que a ficha já tem (link para o WhatsApp, senha provisória ou deixar para depois). Sem painel novo de resumo: o convite e a senha provisória já existem. Antes de editar, abrir a tela e ver onde ficam hoje o botão salvar e o convite.

## Fora do escopo

- Emoji e figurinha no avatar; guardar conteúdo enviado/devolvido na auditoria; sino de notificação para o aluno.

## O que ficou para trás

- Nenhuma entrega iniciada. Não reproduzi nenhum dos defeitos visuais: partiu das capturas e da leitura do código da main.
