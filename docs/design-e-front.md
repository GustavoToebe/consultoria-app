# Design, hierarquia visual e estrutura do front

Documento para quem vai ajudar no visual ou no front do consultoria-app: uma pessoa de design, um dev ou outra IA.
Explica o que o app é, como o front está montado, os problemas de design que estamos resolvendo e a regra que
vale acima de todas: **manter o sistema funcional, simples e rápido**. Escrito em 30/10/2026, sobre o código da
`main` (commit `68750b2`).


> **Visual-ponytail (17/11/2026), vale acima do que este documento diz sobre cor e superfície:** paletas novas do canvas
> "Overtraining · proposta visual" (página quase da cor do cartão, cartão com raio 20 e `sombra`, contorno sutil), cor de
> ação (índigo padrão, trocável em Aparência e preferências) para ações de construção, aba ativa e item em edição, e excluir sempre com
> texto. Detalhes em `app/src/tema/tokens.ts` e nos testes de `tema/tokens.test.ts`.

---

## 1. O produto em poucas linhas

- **Quem usa:** o **treinador** e a equipe dele montam treino, dieta e mobilidade dos alunos, acompanham as
  atualizações e cuidam dos interessados e da agenda. O **aluno** vê o plano e registra carga e repetições.
- **Onde usa:**
  - O treinador usa quase sempre a **web no PC**, com tela larga, mouse e muita informação.
  - O aluno usa o **celular na academia**, com uma mão, pressa e às vezes sem internet.
- **Um app só** para os dois papéis, na web, no Android e no iOS. A marca (cor, logo e nome) é a de cada
  consultoria e é carregada depois do login.
- **Dado sensível:** peso, dieta, fotos e observações são dados pessoais protegidos pela LGPD. Isso limita o que
  pode aparecer em tela, em log e no aparelho.

---

## 2. Linguagens e tecnologias do front

| Camada | O que usamos | Observação |
| --- | --- | --- |
| Linguagem | **TypeScript** 6 (estrito) | Todo o front. Nada de JavaScript solto, exceto scripts de apoio em `.mjs`. |
| Base | **React 19** + **React Native 0.86** | Mesmo código para web e celular. |
| Plataforma | **Expo SDK 57** | Web pelo **react-native-web**; Android e iOS pelo EAS. |
| Navegação | **Expo Router** | Rotas por arquivo em `app/src/app/`. |
| Estilo | **StyleSheet do React Native + tokens próprios** (`tema/tokens.ts`) | É o padrão: cerca de 220 arquivos usam assim. Uniwind (Tailwind 4) existe, mas só nas peças-base copiadas do RNR (cerca de 12 arquivos). |
| Componentes-base | **RNR** (react-native-reusables, cópia local) sobre `@rn-primitives` | Ficam em `src/components/ui/`. As peças do app ficam em `src/ui/`. |
| Ícones | **lucide-react-native** | |
| Animação | **Reanimated 4** | Respeita "movimento reduzido". |
| Compilação | **React Compiler** ligado | Memoiza sozinho; não usamos `React.memo` à mão. |
| Offline (aluno) | **expo-sqlite** no celular, `localStorage` na web | Fila de envio idempotente. |
| Gráficos | SVG próprio (`GraficoLinha`, `GraficoBarras`) | Sem biblioteca de gráficos. |
| PDF | HTML montado no app + `expo-print` / impressão do navegador | |
| Testes | **Jest** (cerca de 185 suítes, regras puras e telas) e **Playwright** (48 arquivos de e2e na web, com a API simulada) | O e2e roda em 390 px (celular) e 1280 px (PC). |
| Fontes | Geist (texto, desde 11/11); Bebas Neue, Oswald e Metal Mania só no nome da marca | |

**O que não usamos de propósito:** biblioteca de UI pronta (Material, NativeBase etc.), CSS-in-JS de terceiros,
biblioteca de gráficos, Redux ou outro gerenciador de estado global. O estado mora nos *providers* (sessão, tema,
aluno offline) e nas próprias telas.

Os outros fronts do ecossistema (Central e Servirea) são **Angular 21 + Tailwind 3**, outra base. Eles seguem os
mesmos três pilares de design (seção 4.2), mas não dividem código com este app.

---

## 3. Como o front está estruturado

Tudo fica em `app/src/`. A regra é separar **rota**, **tela**, **peça visual** e **regra pura**:

```
app/src/
├── app/          Rotas (Expo Router). Arquivo = endereço. Só monta a tela, quase sem lógica.
│   ├── treinador/   /treinador/...  (início, alunos, ficha, planejamento, biblioteca, agenda, importação…)
│   ├── aluno/       /aluno/...      (início, treino do dia, dieta, mobilidade, histórico, conta)
│   └── entrar, convite, inscricao/[codigo], redefinir-senha…  (telas públicas)
├── treinador/    Peças das telas do treinador (cerca de 140 arquivos): editores de treino e dieta, cartões da ficha, importação…
├── aluno/        Peças das telas do aluno (cerca de 75): cartão Hoje, série, descanso, água, anamnese…
├── ui/           Peças compartilhadas (cerca de 100): Cartao, CabecalhoDeGrupo, Folha, Tabela, LinhaDaLista, Botao, Selo, Alerta…
├── components/ui Base copiada do RNR (button, card, tabs, switch…), adaptada pelos arquivos de ui/
├── dominio/      REGRAS PURAS, sem React (cerca de 140 arquivos, quase todos com teste): datas, cargas, períodos, textos de status…
├── tema/         tokens.ts (cores, espaços, larguras, fontes), TemaProvider, contraste
├── api/          cliente.ts (o único que fala HTTP) e rotas.ts (uma função por rota da API)
├── offline/      AlunoProvider, repositório local (SQLite/web), fila de sincronização
├── sessao/       login, renovação do token, perfil e permissões
├── pdf/          montagem dos PDFs (treino, dieta, mobilidade, cargas, lista de compras)
└── ajuda/        texto único da Ajuda e dos guias em PDF
```

### Regras de organização que mantêm o código sob controle

- **Regra de negócio não mora na tela.** Se é conta, texto de status ou decisão ("mostra o botão?"), vai para
  `dominio/` como função pura com teste. A tela só chama.
- **Uma peça para cada papel.** Lista de registros usa `LinhaDaLista`; seção usa `Cartao`; painel lateral ou
  formulário em cima da tela usa `Folha`; confirmação usa `PainelConfirmacao`; aviso na tela usa `Alerta`.
  Tela nova copia uma existente antes de inventar controle novo.
- **Dados de tela** vêm de `useCarregar` (chave → busca). Nada de buscar dentro de `useEffect` com `setState`
  síncrono (o lint recusa).
- **Permissões:** a tela pergunta `pode('CODIGO')` só para decidir o que mostrar. Quem autoriza de verdade é a API.
- **Nada é salvo sozinho nos editores.** Existem "Salvar rascunho" e "Publicar"; sair com alteração pendente pergunta
  antes (`GuardaDeSaida`).
- **O que não existe não aparece.** Recurso desligado, sem permissão ou sem dado some da tela. Valor ausente é
  "—", nunca zero inventado. Exceção: nos pares rótulo + valor dos Dados do aluno (ficha) o vazio é "Não informado"
  (`NAO_INFORMADO`, em texto suave) e o valor herdado é "Padrão da consultoria" ou "Padrão da consultoria (N dias)":
  ali o traço sozinho, numa coluna de texto, se confunde com um valor cortado.

---

## 4. O sistema visual de hoje

### 4.1 Como esse estilo se caracteriza

É uma **interface flat utilitária, de painel SaaS, organizada em blocos com contorno** (definida no protótipo do
editor de treino de 30/10; decisões em `docs/planos/editor-de-treino-visual.md`). **A partir de 11/11 a pele segue o
guia visual de 11/11** (PDF do Gustavo sobre a prévia `docs/prototipos/visual-vendavel/`; o PDF vale sobre o plano):
borda de 1 px, Geist, seleção neutra, conteúdo num painel ao lado do menu. O que mudou está marcado "(11/11)" abaixo.

**Os nomes que descrevem**
- **Flat design (flat UI):** cores chapadas, sem sombra, sem gradiente (duas exceções: 23/11, o cartão de indicador pintado, seção 4.5, cujo degradê só existe no escuro desde 26/11: nas claras é liso; 25/11, o brilho suave dos botões das redes sociais, `ui/RedesSociais`, 4.4) e sem efeito de vidro. A profundidade vem só de
  tons de superfície e de linhas.
- **Interface de cartões com contorno (card-based, "outlined cards"):** cada assunto é um bloco fechado por uma borda
  discreta (`divisor`), com uma faixa de título no topo. É o que resolve o "onde começa e onde termina". Contorno forte
  (`bordaCampo`) fica para campo, foco e item selecionado (11/11).
- **Painel SaaS utilitário, com muita informação:** tela de trabalho, densa, para quem usa todo dia (o treinador no
  PC), no espírito de ferramentas como Linear, Stripe Dashboard e Notion.
- **Borda de 1 px (11/11):** containers com 1 px em `divisor`; a preferência "bordas reforçadas" sobe tudo para 2 px
  (`dominio/preferencias`). O neo-brutalismo suave de 30/10 (2 a 3 px) saiu.

**As regras que dão a identidade**
- **Hierarquia por contenção:** página → bloco → faixa do título → item → campo, cada nível com um tom ou uma borda
  diferente. Não se usa cor aleatória para separar.
- **Cor com significado (cor semântica):** verde é "pronto", âmbar é atenção, vermelho é problema e cinza é encerrado;
  onde a cor da marca pode aparecer está na lista fechada da seção 4.5.
- **Seleção neutra (11/11, `ui/selecao.ts`):** a opção escolhida ganha fundo `sobre` (`superficie3` até 17/11), contorno `bordaCampo` e ✓
  (ou, no grupo segmentado de até cinco opções, sobe da trilha `superficie2`); a marca só aparece no indicador pequeno
  (sublinhado da aba, barra do menu ativo). Caixa de seleção e interruptor continuam preenchidos (é o desenho do controle).
  **Exceção registrada (26/11): a opção escolhida de uma grade de opções pode ser tonal na cor de ação** (fundo `acaoSuave`, contorno a 35% da ação e cheio com o mouse em cima, rótulo e ✓ em `acao`, rótulo em semibold). Valem só a grade de regiões e a de lados da folha de cuidado de saúde (`treinador/FolhaCuidado`, `GradeDoCuidado`) e os dias da `FaixaDaSemana` da dieta (4.7), que já eram assim; o `Escolha`, os chips e o resto seguem neutros. É o mesmo tonal do `Botao acao`, então o ✓ e o rótulo dizem a escolha sem depender da cor.
  **Segunda exceção (04/12, limpeza do app do aluno, `docs/planos/aluno-limpeza.md`): chip de data aberta em cor de ação**, no desenho da sessão ativa do editor de treino (`treinador/treino/SeletorDeSessoes`, o precedente): fundo `acaoSuave`, contorno cheio em `acao`, halo de `acaoSuave` em volta e rótulo semibold em `acao`. Vale só para as "Outras datas" do treino do aluno (`aluno/DatasDaDivisao`) e os dias da mobilidade e da água (`aluno/DatasDaMobilidade`). Ali o ✓ pequeno do chip diz "tem série registrada" ou "dia com algo feito", não a seleção; quem diz a data aberta é o rótulo e o contorno. Os dias da "Prescrição no envio" são o próprio seletor de sessões do editor (29/12, `docs/planos/prescricao-no-envio-22-12.md`).
- **Mostrar aos poucos (progressive disclosure, padrão "acordeão"):** uma série aberta por vez e as outras resumidas
  numa linha.
- **Status sempre com texto e ícone:** "Pronta", "Corrigir", "1 problema a corrigir"; a cor nunca fala sozinha.
- **Grade de 8 px, cantos de 12 px no cartão e 8 px no controle, fonte Geist (11/11)**, com números alinhados (tabulares). **Geist Mono só em número (25/11):** `Texto numerico` e as variantes `destaque` e `numero` valem para o número, não para a frase: o texto com palavra sai em Geist e só os tokens numéricos ("147", "1.234,56", "R$ 50", "12:30", "14h30", "11/2026", "70%", "+2", "5x") vão em mono, num `Text` aninhado (`ui/numerosNoTexto`); unidade solta ("kg", "min") fica em Geist e texto só de número ou símbolo segue todo em mono; código (ID, segredo, URL, cupom) fica inteiro em mono com `style={NUMERICO}`, sem `numerico`; `ListaDeDados.ValorEmTexto` usa `Texto numerico`. **Exceção (01/12, plano `docs/planos/agenda-hora-01-12.md`):** a hora da Agenda (bloco, lista, cabeçalho, "02:00 – 03:00", falado "das 2h às 3h") sai do mono: fonte normal com algarismos tabulares, `dominio/horarioDaAgenda.ts`.

**Para descrever a um designer ou a outra IA**

> UI flat utilitária de painel SaaS, organizada em cartões com contorno discreto de 1 px e faixa de título; menu no
> fundo e conteúdo num painel levemente destacado; sem sombras nem gradientes (só o cartão pintado do escuro tem um degradê leve da cor da situação; nas claras é liso, e os botões das redes sociais, de 25/11, um brilho suave na cor da rede); cor só com significado (verde, âmbar,
> vermelho e cinza para status, em pílula com ponto sobre um fundo escuro da própria cor; botão principal neutro, marca só
> no indicador pequeno do item ativo, no título e no cartão "Hoje"); seleção neutra em cinza com ✓; detalhes revelados aos poucos, como acordeão;
> cantos de 12 px no cartão e 8 px no controle, grade de 8 px, fonte Geist.

Termos para procurar referências: *flat SaaS dashboard*, *outlined card UI*, *data-dense admin UI* e *soft
neo-brutalism UI* (este último mostra o lado "borda forte").

### 4.2 Os três pilares (valem em todos os apps do ecossistema)

1. **Cor com significado:**
   - verde = positivo;
   - âmbar = atenção;
   - vermelho = problema ou ação destrutiva;
   - cinza = encerrado.

   A cor da marca **nunca** diz status e só aparece nos lugares da lista fechada da seção 4.5. Status sempre vem num
   selo **com texto**.
2. **Blocos:** tudo em cartão (cantos de 12 px, borda de 1 px em `divisor`, sem sombra nem gradiente, exceto o cartão pintado do escuro (degradê, 23/11; liso nas claras) e o brilho dos botões das redes sociais de 25/11; 11/11, antes
   2 px). Controles (botão, campo, chip, item de lista escolhível, botão de ícone) têm canto de 8 px (`RAIO_CONTROLE`).
   Sombra, borda e canto são os mesmos em todas as telas: tela não inventa a sua. A ficha é feita de blocos pequenos,
   cada um com seus botões.
3. **SaaS limpo:** visual *flat*, grade de 8 px, tipografia contida, nada decorativo.

### 4.3 Níveis de superfície (o coração da hierarquia)

Escada de 17/11 (`docs/planos/hierarquia-visual-tres-temas.md`, D1 a D6; travada por tema em `tema/tokens.test.ts`):

```text
                                                        Claro      Areia      Escuro
fundo / painel (página; menu e conteúdo no PC)          #D9DCE1    #CDCAC3    #09090B / #0B0B0D
 └─ Cartao   superficie + 1 px divisor                  #FFFFFF    #FFFFFF    #1C1C20 / #36363C (contraste alto: bordaCampo)
     ├─ faixa do título             superficie3         #F2F3F5    #EDEBE7    #26262B
     ├─ poço (item, apoio)          superficie2         #EEF0F2    #F1EFEB    #0F0F11 (mais escuro que o cartão)
     └─ campo   campo + bordaCampo (≥ 3:1)              #FFFFFF    #FFFFFF    #0F0F11
realce (hover, apertado, seleção)   sobre               #E4E5E7    #E6E4E0    #26262B (= a faixa)
hover na faixa e do IconeBotao      sobreNaFaixa        #E4E5E7    #E2E0DC    #2F2F33
painel flutuante (menu, calendário) superficie + borda  #FFFFFF    #FFFFFF    #1C1C20
```

Pisos (D1): cartão × página ≥ 1,35 no Claro (e Céu, Lavanda, Rosa), ≥ 1,6 na Areia e ≥ 1,15 nas escuras, medido sobre o
`fundo` e sobre o `painel`; contorno do cartão (`divisor`) × cartão ≥ 1,4; texto × cartão ≥ 7; faixa diferente do cartão e
da página, poço diferente do cartão (D2). Razões medidas de cada paleta: tabela "Razão final de cada par" do plano.

Realce (A6, 17/11): `sobre` e `sobreNaFaixa` não são escolhidos à mão, saem da escada (`comRealce` em `tema/tokens.ts`):
a faixa andando na direção do `texto`, em passos de 1%, até ficar ≥ 1,10:1 do cartão, do poço e do campo (`sobre`) e
também da própria faixa (`sobreNaFaixa`). Com a escada nova a faixa ficou a 1,03:1 do poço no Claro e 1,04 na Areia (e
mais escura que ele), e o hover que ia do poço para a faixa sumia. Nas escuras `sobre` é a própria faixa (o passo já era
1,27) e o `sobreNaFaixa` é mais claro: clarear a faixa até 1,10 derruba o `perigo` como texto abaixo de 4,5:1, por isso o
`sobreNaFaixa` só leva texto, texto secundário e ícone (3:1). Os dois mudam sozinhos se a escada mudar; o piso está em
`tokens.test.ts`.

Uso de cada nível (11/11):
- **`superficie` + borda `borda` (painel flutuante, 17/11):** menus suspensos (lista suspensa, seleção múltipla,
  calendário, menu da conta, passeio), **sem sombra** (o `SOMBRA_FLUTUANTE` saiu em 11/11). Até 17/11 ficavam no poço,
  que no Escuro passou a ser mais escuro que o cartão onde abrem (1,13:1): agora são cartão, separados do que está por
  baixo pela borda `borda` (≥ 1,9:1 contra o cartão; `bordaCampo` no contraste alto).
- **`superficie2` (poço):** conteúdo de apoio e item dentro do cartão.
- **`superficie3` (faixa do título):** faixa de título (`Cartao`, `CabecalhoDeGrupo`, Tabela, Folha, PainelConfirmacao).
- **`sobre` (realce):** hover, apertado e seleção neutra de linha, item, chip, opção de menu e dia do calendário.
- **Barra de rolagem (22/12):** toda barra da web é a fina do `global.css` (8 px, sem setas, polegar `bordaCampo`), sem atributo nenhum, menos em aparelho de toque, onde a barra é a sobreposta do sistema; no escuro com "Barras de rolagem escuras" desligada fica clara (`data-barras` na raiz, do `_layout`). Quem esconde a barra continua escondendo.
  **`sobreNaFaixa`:** hover do que fica em cima da faixa (`IconeBotao` em qualquer lugar, faixa tocável do grupo e da
  divisão).
- **`painel`:** separação discreta entre o menu e o conteúdo no PC (`Navegacao`); nas paletas claras é o próprio
  `fundo` tingido (12/11), separado do menu pelo contorno `divisor`. Quem pinta o fundo da tela ou casa
  uma cor com ele (`Tela`, o esmaecido das faixas que rolam) usa `useFundoDaArea()` (`ui/fundoDaArea`),
  que devolve `painel` ali e `fundo` no resto. Faixa que rola **dentro de um cartão** esmaece com a `superficie` dele (`AbasDeOpcao`, 23/11).
- **Cartão só informativo** (um número, uma legenda) pode ficar sobre o fundo sem contorno forte; a borda `divisor` basta.
  No contraste alto o contorno do `Cartao` passa a `bordaCampo` (item abaixo).
- **Texto secundário** perde peso (fonte regular, 13–14), não contraste: `textoSuave` ≥ 4,5:1 em toda superfície, nunca
  opacidade.
- Os HEX acima são o ponto de partida do escuro (guia de 11/11). As outras oito paletas (claro, areia, lavanda, céu,
  rosa, meia-noite, ameixa, oceano) têm pares próprios e não precisam repetir esses valores: o que vale é o
  contraste medido em `tema/tokens.test.ts`.
- **Paletas claras (17/11, D3 e D6):** a página (`fundo` e `painel`, que nas claras são o mesmo tom) é tingida e o cartão e
  o campo são brancos, sem sombra: o cartão se destaca pelo tom (≥ 1,35:1) e o campo pelo contorno `bordaCampo`, pelo
  menos o dobro do contraste do `divisor` do cartão. Faixa (`superficie3`) e poço (`superficie2`) ficam entre a página e
  o cartão. Página / faixa / poço: Claro `#D9DCE1` / `#F2F3F5` / `#EEF0F2`; Céu `#D5DDE6` / `#F1F3F7` / `#ECF0F4`;
  Lavanda `#DCDBE7` / `#F3F3F7` / `#EFEFF4`; Rosa `#E1DAE0` / `#F5F2F4` / `#F2EEF1` (regra das três no comentário das
  paletas em `tema/tokens.ts`).
- **Areia (17/11, D4; volta à página do exemplo que o Saraiva aprovou em 14/11):** página (`fundo` e `painel`) `#CDCAC3`,
  cartão e campo `#FFFFFF`, `superficie3` (faixa) `#EDEBE7`, `superficie2` (poço) `#F1EFEB`, `faixaForte`
  `#C3C0B8`, `divisor` `#DED8CD`, `borda` `#A0998B`, `bordaCampo` (também o interruptor desligado) `#6E6659`, `textoSuave`
  `#4C4C54`. A cor da marca não muda. Verde, âmbar e vermelho um passo mais escuros só nessa paleta (`sucesso` `#0A5931`,
  `atencao` `#704300`, `perigo` `#961329`; ver 4.5). A paleta voltou a usar a variante `areia` das cores fixas fora de
  `Cores` (`VarianteDoTema`): agenda AZUL `#1B6ED4`, TURQUESA `#0B7C87`, OLIVA `#697716`, TERRA `#A4564A`; perfil LARANJA
  `#BC4E00`; identificação CIANO `#006483`, AZUL `#1959B4`; destaque azul `#173EAB`, ciano `#0B5D73`, violeta `#6A27D2`.
  Contraste alto: o `textoSuave` do claro (`#3F3F46`) é escurecido na conta até 7:1 sobre fundo, painel, `superficie`,
  `superficie2`, `superficie3` e `faixaForte`; nas claras de sempre segue `#3F3F46`.

- 24 px entre blocos, 16 px dentro do cartão.
- Toque mínimo de 44 px (48 nas linhas de lista e caixas de seleção); fonte mínima de 12.
- **Tipografia (11/11, Geist; `ui/tipografia.ts`):** página 24–28 (`titulo`), seção 18–20 (`bloco` 18/24), corpo 15–16,
  meta 13–14 (`pequeno` 13/18), selo 12. Rótulo de campo sempre visível; o placeholder nunca o substitui.
- **Movimento:** transições de 120–220 ms só em cor, borda e o "afundar" do botão (`translateY 1` + `scale 0,98`),
  desligadas com `useMovimentoReduzido`; nada segura a ação.
- Temas disponíveis: **claro** (padrão), **escuro**, **claro areia** (opção pedida na reunião de 29/10; areia mais escura desde 14/11) e
  **contraste alto**. O contraste de cada combinação é conferido por teste (`tema/tokens.test.ts`): texto ≥ 4,5:1 e
  borda de campo ≥ 3:1. **Sem exceção (Gustavo, 29/11):** todo texto a 4,5:1 e toda borda, controle e ícone a 3:1 sobre
  o fundo real, inclusive superfície pintada. Caso que motivou: o cartão ligado de Configurações › Regras de atenção
  (pintado com a cor de ação), cujo campo dava 2,99:1 no Escuro Verde-água; o contorno vai a `contornoDoCampoPintado` e
  passa 3:1 na pintura e no poço `superficie2`, em todas as paletas, com e sem contraste alto e em toda cor de ação
  (`treinador/regras/cartaoDaRegra.test.ts`).
- **Contraste alto (`dominio/preferencias.coresComContraste`, 13/11):** `borda` (contorno de linha, item e controle)
  vira `bordaCampo`; `divisor` (linha da faixa do título, divisórias de lista e de tabela) sobe só até a `borda`
  original, para as divisórias não pesarem; `textoSuave` ≥ 7:1. O contorno do `Cartao` é a exceção
  (`contornoDoCartao`): `divisor` no padrão e `bordaCampo` no contraste alto, porque o fundo do cartão quase não se
  separa da página (cerca de 1,1:1) e é o contorno que marca a seção. Medido em 13/11 (Alunos, Financeiro › Cobranças
  e Ajustes, 1280 e 390 px; `e2e/cartao-contraste-alto.spec.ts`): o contorno contra a página e contra o cartão ia de
  1,75 a 1,95:1 no claro e de 2,09 a 2,33:1 no escuro; agora vai de 3,5 a 3,91:1 no claro e de 4,66 a 5,2:1 no escuro
  (o jest confere ≥ 3:1 nas nove paletas). Não era falha da WCAG 1.4.11 (o cartão é contêiner estático, identificado
  pelo título e pela faixa, não componente de interface): o ajuste cumpre o que a preferência promete. Com contraste alto **e** "bordas reforçadas" o
  `divisor` também chega a `bordaCampo` (as divisórias engrossam): é o efeito pedido pela segunda preferência.
- Seleção (chips, escolhas) é **neutra** (11/11): `sobre` + `bordaCampo` + ✓, nunca a cor da marca.
- Larguras:
  - formulário: 640;
  - editor: 1040 (em coluna única);
  - editor em lista + inspetor (treino, dieta, mobilidade, a partir de 960 px de conteúdo): até 1800, como as
    listas, com a "Configuração do plano" em blocos lado a lado e campo de uma linha até 640 (22/12);
  - lista e painel: até 1800;
  - aluno: sem teto próprio desde 27/11 (`TelaDoAluno` usa o contêiner da `Tela`; os de 1120, 1688 e 1312 saíram; o Limitada para em 1800);
  - Comunidade do treinador: coluna de leitura de 800 (constante local da tela, guia de 11/11; `LARGURA_LISTA` não muda).
- Barra inferior do aluno no celular (29/11): sem "Conta" (abre pela foto do Início; no menu lateral continua) e some ao rolar para baixo, volta ao rolar para cima (`ui/BarraAoRolar`, regra em `dominio/barraAoRolar`). Só aluno e só abaixo de 768 px; por cima do conteúdo, com a altura reservada no fim da rolagem (sem pulo); sem animação com Movimento reduzido; volta no topo, ao trocar de tela, com teclado ou foco, e nas telas de rolagem própria ou do exercício ela fica fixa.
- Pontos de quebra: abaixo de 768 px é celular (barra inferior); de 768 a 1023, menu lateral em trilho, com o
  rótulo curto embaixo de cada ícone; a partir de 1024, menu lateral completo, em grupos com título.

### 4.4 Peças principais

| Peça | Para quê |
| --- | --- |
| `Cartao` | Seção. Com título ganha a **faixa de cabeçalho**. Pode ser recolhível: o título com o chevron colado é o botão (teclado, `aria-expanded`) e, na web, a **faixa inteira** recolhe e expande no clique, menos em botão/link/campo dela, como o ⓘ e as ações (12/12, Gustavo: "a barra inteira"); `aoAlternar` deixa quem chama lembrar o estado no aparelho (`usePainelRecolhivel`), e `resumo` aceita peça (os selos do "Resumo da semana"). `resumo` (25/11): linha de dado abaixo do título, visível também recolhido (ex.: "Objetivo: …" das Orientações do treinador). `resumoFechado` (30/12): só com o cartão fechado, fora do botão do título (o começo do recado do treinador, 4.22). `aoLadoDoTitulo` (leva 3, mesmo nome do `Cabecalho`): peça pequena colada à direita do título, fora do h2 e fora do botão do recolhível (selo "Perfil: Administrador" em `MeuPerfilEquipe`); quebra para a linha de baixo quando não cabe; ações do cartão continuam em `acoes`. |
| `CabecalhoDeGrupo` | Faixa de grupo (sessão, refeição, pasta, dia), recolhível, com resumo e selo. |
| `Folha` | Painel por cima da tela (formulários, escolhas). No PC pode ser arrastada pelo cabeçalho; no celular o mesmo arraste fecha. Entra no histórico do navegador. Respeita a área segura inferior em todas as plataformas, Android incluído (25/11; `Folha.areaSegura.test`; sem aparelho Android para ver). |
| `LinhaDaLista` / `ListaDeLinhas` | Lista de registros numa coluna: título, metadados, selos, ações. `ListaDeLinhas divisorias` (11/11): superfície comum, sem caixa por linha, divisória `divisor` só entre as linhas, realce `sobre` no hover com mouse, no foco e com o conteúdo de baixo aberto; seleção neutra mantida; padrão desligado (hoje só a Biblioteca usa). |
| `Tabela` | Colunas no PC, cartões empilhados no celular. `detalhe` põe um conteúdo extra abaixo do registro (a observação do peso); a coluna `acao` com `largura` fixa guarda os botões (Ações do peso, 64 px). `tingida` (24/11): linha que pede atenção (o cuidado que falta confirmar), fundo liso `forte` e fio de `atencao` (`ui/superficiePintada`). Na tabela larga a linha tingida não leva borda própria: o fio é o de baixo da linha de cima, na cor da tinta se qualquer das duas é tingida, e a última não tem fio (a caixa recorta e fecha). No cartão empilhado, a borda do cartão. Nunca só a cor: o motivo também vai em texto (selo). `fim` (14/12): controle no fim da linha, fora do toque que abre o registro (o ⋯ das Cobranças), coluna de 44 px vazia no cabeçalho. `selecionada` (14/12): linha marcada para o lote, borda esquerda de 3 px `acao` e fundo `acaoSuave` (exceção à seleção neutra, só nas Cobranças). |
| `ListaDeDados` / `LinhaDeDado` / `SubtituloDeDados` (24/11) | Pares rótulo–valor de leitura com ações: rótulo `textoSuave` numa coluna de 200 px (× tamanho do texto), valor ao lado, coluna de ações à direita centralizada na altura, 48 px mínimos, fio `divisor` embaixo de toda linha, inclusive a última de uma seção seguida de outra seção; só a última do cartão fica sem (`dominio/listaDeDados.linhaSemDivisoria`). Subtítulo de seção com 24 px acima e 12 px até a primeira linha. Todo botão ou ícone numa linha é pequeno (25/11): `Botao tamanho="pequeno"` (desenho de 32 px dentro de um alvo transparente de 44, rótulo 13 e ícone 16) ou `IconeBotao compacto` (32 px, também com `moldura`); o alvo entra 6 px no respiro da linha e o desenho fica a 8 px da divisória, então a linha com botão tem a mesma altura da sem botão (48 px no arranjo em linha). Fora da lista de dados o `Botao` segue no tamanho padrão. A lista mede a própria largura e empilha (rótulo em cima, em todas as linhas juntas) abaixo de rótulo + 16 + 200 (`dominio/listaDeDados.empilhaDados`). `vazio` ("—" ou "Não informado"), `numerico` só nos números (`partesNumericas`), `conteudo` (chips, selo), `nota`, `dica` (title + nome acessível). Subtítulo em caixa alta abre um grupo. Grupo = `role="list"`, linha = `listitem` com `term`/`definition` (o react-native-web 0.21 não gera `dl`); o par tem o nome "Rótulo: valor" e as ações ficam fora dele. Quem chama decide quais linhas existem (componente que pode devolver `null` não abre grupo). Usada nos Dados do aluno, Acesso ao app, Plano contratado e Conta › Meus dados. **Valor e ação (25/11):** a coluna do valor tem largura mínima de 120 px (× tamanho do texto) e nunca encolhe abaixo disso: a linha quebra (`flexWrap`) e a ação que não cabe desce para baixo do valor, alinhada à direita; o `motivo` de um `Botao` desabilitado em `acoes` nunca fica na coluna da ação: sobe para uma linha de ajuda abaixo da linha, na largura toda, em texto pequeno e secundário (`testID` `ajuda-da-linha`), e vai no nome acessível do botão. Limite: só vale para `Botao` no topo de `acoes` ou em fragmento (`motivosDaAcao`); trocar por prop `ajuda` explícita. `ValorEmTexto` usa `Texto numerico`. |
| `LinhaDeConfiguracao` / `SecaoDeConfiguracao` (`ui/`, 25/11) | Opção de preferência em linha: nome e descrição à esquerda, controle à direita (`interruptor`, `segmento`, `grade` na largura toda), fio `divisor` entre as linhas; seção sem linha some. O nome e o controle lado a lado não passam de 1400 px. Ver 4.15. |
| `Alvenaria` (`ui/`, 25/11) | Colunas empilhadas equilibradas pela altura estimada de cada seção; uma só peça, usada por Aparência e preferências e pela lista de compras (`ui/ListaDeCompras`: grupos em 2 colunas a partir de 640 px de lista, 26/11). Configurações deixou de usá-la em 26/11 (duas colunas, 4.10). |
| `RedesSociais` / `FileiraDeRedes` / `IconesDeRedes` (`ui/`, 26/11; a fileira é de 25/11) | Peça única das redes sociais (regras em `dominio/redesSociais`), com três modos. **Leitura:** fileira de botões redondos (`FileiraDeRedes` é só o nome antigo do modo leitura): círculo de **fundo escuro nos dois temas** (`FUNDO_DO_BOTAO_DE_REDE` `#18181B`, `#27272A` com o mouse em cima: a cor da rede só contrasta assim, como ícone de app) de 40 px (32 em `tamanho="pequeno"`, para linha de lista de dados) num alvo de 44, **glifo na cor da rede clareado até passar 3:1** sobre o fundo escuro, também com o mouse em cima (`corDoGlifo`, WCAG 1.4.11; `GLIFO_NEUTRO_DA_REDE` para X e site; SVG inline do simple-icons, CC0, o site usa o `Globe`) e contorno com **brilho suave** (`boxShadow`, mais forte no escuro) na cor da rede, puxado para o `texto` até passar 2:1 sobre a `superficie` (`corDoBrilho`). Cores em `COR_DA_REDE` com `shortcut:` (fora de `tema/tokens.ts`): Instagram `#E1306C`, TikTok `#25F4EE`, YouTube `#FF0000`, Facebook `#1877F2`, LinkedIn `#0A66C2`, Telegram `#26A5E4`, WhatsApp `#25D366`; X e site neutros. O WhatsApp (que vem do telefone) é o primeiro botão da fileira. Na web, a **dica com o @** aparece no mouse e no foco (Esc a dispensa, WCAG 1.4.13) e **ancora no primeiro botão pela borda dele e no último pela de trás**, para o `overflow: hidden` do cartão não cortá-la; no nativo o @ vai no `accessibilityHint`. Papel de botão: abre só https fora do app pelo `abrirLinkExterno` e avisa se o sistema recusar; nome acessível "Abrir Instagram de Ana". **Edição:** uma linha por rede adicionada (quadrado escuro com o glifo, campo "@usuário ou link" e "Remover <Rede>") e "Adicionar rede" (`secundario`) que abre um menu só com as que faltam (Menu Button da APG) e some com todas adicionadas; a escolhida entra com o foco no campo. **Campos (21/12, ficha e Novo aluno):** todas as redes permitidas como campos opcionais numa `Grade` (4 colunas a partir de 1200 px, 2 a partir de 560, 1 no celular), sem adicionar nem remover: apagar o texto tira a rede. Contrato: o aluno tem Instagram e TikTok (só o usuário) e YouTube, Facebook, LinkedIn e Telegram (link https normalizado, até 200); a consultoria tem oito (Instagram, TikTok, YouTube, Facebook, LinkedIn, Telegram, X e site). **Segunda exceção ao "sem sombra" (pedido do Gustavo, 25/11), só neste brilho.** Onde aparece: cartão "Redes sociais" da ficha do aluno (leitura e edição, 4.9) e do cadastro, Meus dados do aluno, Configurações › Contato (`FormMarca`) e Conta do aluno (`TelaDaConta`, "Redes da consultoria"); o Início do aluno não leva (D3 de 25/11). A `FolhaDaInscricao` (25/11) mostra o Instagram da inscrição como "@usuario" com um botão secundário "Abrir Instagram" (só o ícone da rede, sem a peça). E2e: `e2e/redes-sociais.spec.ts` |
| `MarcadorDeOpcao` / `AbasDasOpcoes` (`ui/MarcadorDeOpcao.tsx`, 25/11) | Opções A/B da refeição: círculo de 24 px com a letra (aberta: preenchido em `acao` com a letra em `sobreAcao`; as outras: contorno `bordaCampo` e letra `texto`), só desenho (o nome acessível fica com quem o usa). `AbasDasOpcoes` é a faixa de abas (Tabs da APG, sublinhado de 2 px, rolagem horizontal com borda esmaecida, `depois` fora da rolagem) usada por `AbasDeOpcao` (editor), `DietaDoAluno` e, só com o círculo, a `ComparacaoDasOpcoes`; detalhes em "Opções da refeição" (4.7). `envolver` (26/11) deixa quem usa embrulhar cada aba e `abaComAlca` (22/12) abre o recuo da alça em todas elas |
| `AreaDeEnvio` (`ui/`, 23/12) | Enviar arquivo ou foto: área tracejada de 200 px com ícone, título, botão e formatos no mesmo eixo; soltar destaca na cor de ação ("Solte aqui"); o que não entra diz o nome e o motivo dentro dela (`ErrosDoEnvio`). Um alvo só no teclado. Regras e exceções em `docs/regras/app-design-e-pecas.md`. |
| `EnvioDeImagens` (`ui/`, 02/01) | Várias imagens: a `AreaDeEnvio` sem nenhuma; com alguma, miniaturas de 96 x 128 com ✕ e "Adicionar mais" no último quadro, que ocupa o resto da linha. A grade aceita soltar e mostra no topo o que não entrou (`GradeDeEnvio`, `AdicionarMais`, as mesmas das fotos antigas). |
| `PainelImportacaoAssistida` e peças (`treinador/importacao/`, 26/11) | Importação assistida, na ordem: "Enviar arquivos ou texto" primeiro e "Importações em aberto" abaixo, só se houver. Sem "O que importar" (D3, 28/11: os três cartões saíram e a sessão nasce sem corpo). O Dicionário da importação é um cartão do hub de Configurações (grupo Dados, `/treinador/importacao/dicionario`). `AreaDeSoltarArquivos`: a `ui/AreaDeEnvio`, 200 px, com "Escolher arquivos" (primário) e "Colar texto" (secundário) e os limites reais da API (PDF, DOCX, XLSX ou CSV · até 20 arquivos, 900 KB cada e 8 MB no total). `LinhaDeImportacaoEmAberto`: uma linha por importação (data e hora, selo com ponto, contagens, prazo, "Retomar" `acao`, ⋯ "Descartar" com confirmação; selos Em revisão e Recebendo arquivos âmbar, Com erro vermelho, Processando neutro). Desde 10/12 cada etapa é uma seção (`SecaoDaEtapa`, "N · nome", selo Concluída/Atual/Pendente e pendências âmbar; concluída recolhida numa linha com "Ver"/"Editar"; atual com borda `acao` de 2 px; futura apagada com o que libera) e `EtapasDaImportacao` é só a trilha do topo (`LinhaDasEtapas`, clicável, sem grudar; números e o nome da atual no celular); a coluna lateral saiu. Regras em `dominio/importacaoAssistida` (4.10). A `LateralDaImportacao` (resumo e próxima etapa na lateral, 25/11) foi **apagada**. `TermosParaConferir` (10/12): Termo (×N, Pendente/Resolvido) · Onde aparece · Sugestão · Ação (segmentado "Usar sugestão | Corrigir | Manter como está"), cartões abaixo de 900 px, correção aberta embaixo da linha. `DestinoDoAluno`: destino em cartões de rádio com a linha do que faz e "Abrir a ficha" no aluno parecido |
| `ui/IndicadorDeEtapas` (28/12) | O indicador de etapas de todo fluxo em passos (importações, "Trazer pronto", cobrança avulsa, renegociar, cadastro e inscrição pública): atual cheia na cor de ação com o nome em semibold, feita com ✓ neutro, futura neutra, fio mais forte até a atual. `modo` por `modoDasEtapas(largura, poucas)`: `texto` ("Etapa N de M · nome") abaixo de 600, `numeros` até 900, `nomes` acima. `aoAbrir` torna botão as feitas (`abreTodas`, todas); `situacao`, `pendencias` e `nomeAcessivel` por etapa; `pintura` só nas telas públicas, com a marca. Não desenhe outro. |
| `ui/Deslizante` (28/12) | Controle deslizante contínuo (zoom do enquadramento e transparência do Comparar fotos): toque, arraste, setas 5%, PageUp/PageDown 25%, Home e End. Quem usa põe ao lado botões que levam aos valores sem arrastar. |
| `GraficoLinha` | Gráfico SVG próprio. Opcionais, que não mudam os usos antigos (peso e avaliação física, 13/11): `segmentos="retos"` e `semArea` (só os pontos medidos, sem sugerir valor entre as datas), segunda série tracejada em outra cor com legenda em texto (`serieB`, no máximo duas), dica por mouse, toque e teclado (`textoDaDica`), `comNota` no ponto (28/12: anel em volta dele, ", com nota" no nome acessível e a legenda "Dia com nota"), `destacarUltimo` e as pontas do eixo escritas só quando há `escala` (ou `legendaDaEscala`) com os mesmos números da legenda. Alvo de toque do ponto: 44 px (`ALVO_TOQUE`), com o desenho menor; pontos próximos dividem o espaço no meio do caminho entre os centros, sem sobrepor alvos. **Balão (26/11):** é painel flutuante (`superficie` + borda `borda`, 4.3) com o texto em `texto`, não mais o balão invertido; uma linha pode ter uma parte pintada pela tela (`LinhaDaDica.cor`: a variação do peso, "▲ +1,3 kg" na cor da meta e " desde 16/03" em `texto`, via `dominio/corDaVariacaoDoPeso`), `corDoPonto` pinta o miolo do ponto em foco e `faladoDaDica` dá ao leitor de tela o texto sem o "▲" ("subiu"). O gráfico não decide cor; seta e sinal ficam sempre (a cor nunca é a única informação). |
| `Alerta` | Caixa de aviso: `perigo` (erro), `atencao` (cuidado, mas não impede), `sucesso`. |
| `Selo` | Status curto com texto (11/11): `sucesso`/`atencao`/`perigo` viram pílula com ponto e texto na cor sobre o `*Suave` da situação; o estado normal (`neutro`) é só texto secundário, sem pílula; `ponto` no neutro (26/11) põe o "●" em `textoSuave` antes do texto ("Acesso desativado", que assim se separa do "Sem acesso" sem ponto de quem nunca teve conta). `categoria` (tipo de série, refeição: `useTema().identificacao[chave]`) é pílula escura com o texto na cor da categoria, sem ponto. |
| `Botao` | Um `primario` por área, **neutro** (17/11, D7): fundo `texto` e rótulo `fundo` (preto no Claro e na Areia, branco nas escuras), hover 15% na direção da página (`coresDoBotaoPrincipal`); a marca não pinta botão (exceção: o botão "Começar treino" do cartão "Hoje" do aluno, no desenho do primário com fundo `marcaPeca` e texto `textoSobre`, 25/11). **`acaoCheia` (22/12, pedido do Gustavo) é o principal do treino do aluno com o fundo cheio na cor de ação** (fundo `acao`, texto `sobreAcao`, hover 15% na direção da página: `coresDoBotaoDeAcao`; o texto sai claro ou escuro conforme a cor, sempre ≥ 4,5:1, `contrasteDasPecas.test.ts`): só "Começar treino", "Continuar", "Ver resumo", "Próximo: …" e "Concluir treino" quando é o principal e, desde 28/12, o principal da mobilidade do aluno ("Começar mobilidade", "Feito, próximo", o do fim), um por tela (com "Revisar e concluir treino" cheio, o "Próximo" vira `secundario`); desabilitado, o cinza de todos. No painel do treinador e no resto do app do aluno o principal continua o `primario` neutro. O secundário tem borda `bordaCampo` e hover `superficie2`. **`perigo` é tonal (26/11, pedido do Gustavo; o desenho do "Sair sem salvar" estendido a todo destrutivo):** fundo `perigoSuave` (a cor a 12% sobre o cartão, opaco), contorno a 70% entre o fundo e `perigo` (`ui/botaoDePerigo.ts`, `MISTURA_DA_BORDA_DE_PERIGO`; o mínimo que passa 3:1 contra o fundo e as três superfícies nos nove temas, o pior é o Oceano com 3,03; os ~40% do pedido davam ~2:1), rótulo e ícone `perigo` (≥ 4,5:1 sobre o fundo; `contrasteDasPecas.test.ts`), mouse em cima ou apertado com o contorno cheio e o fundo igual, desabilitado no cinza único e a mesma caixa e altura do secundário (trocar de variante não mexe no layout). Vale para todo botão destrutivo: solto na tela (Remover vídeo, Remover imagem, Tirar da biblioteca, Encerrar, Cancelar cobrança), na linha de lista (Excluir coleção, perfil, refeição, exercício) e na confirmação do `PainelConfirmacao perigo`. `perigoTexto` é o nome antigo e hoje desenha igual (como `destaque` para `acao`); código novo usa `perigo`. **Exceções:** o item de perigo do menu ⋯ continua texto vermelho na lista (`ItemDeLista perigo` na `FolhaDeAcoes`, sem caixa) e a lixeira de linha densa de tabela continua `IconeBotao` com nome acessível. `destaque` (17/11, D12) é a ação de apoio que precisa ser achada sem competir com a principal: fundo **opaco** `informacaoSuave` (a informação a 12% sobre o cartão), rótulo e ícone `informacao`, contorno `informacao` com o mouse em cima ou apertado (o fundo não escurece); hoje "Usar receita" do exercício (no título Séries ou no estado vazio), o "Adicionar exercício/refeição/seção" de cada bloco de fim de lista e o "Lista de compras" do cabeçalho "Refeições (N)" da dieta (26/11; era fantasma). "Modelos prontos" da dieta passou a `secundario` em 26/11 (um destaque por área, como no treino). O tipo `cta` saiu. Todos com 44 px de altura mínima, foco pelo `anelFoco`, afundar ao apertar (sem movimento com "reduzir movimento"), carregando com indicador e desabilitado sempre com o porquê (`motivo`). |
| `Campo` / `MensagemDeErro` | Rótulo permanente, ajuda abaixo do campo, erro com ícone + mensagem + borda `perigo` (`MensagemDeErro` também na `Escolha`, no endereço e na `EscolhaEmFolha`); foco visível pelo `anelFoco`. |
| `Escolha` | Até cinco opções sem contagem = grupo segmentado; mais = chips com ✓. Anel de foco só com o teclado, nunca depois de um clique (30/12). Sem resposta, o contorno forte (`bordaCampo`) fica na trilha do segmento, e na `SeletorDeNota` em todas as notas (23/12: no escuro o fundo quase some no cartão); com resposta, só na escolhida. `contagem` mostra "Todos 48" em texto secundário sem mudar o alvo de toque. **Regra 17 (Gustavo, 28/11):** escolha única é `ui/Escolha` (grupo de rádio, `radiogroup` com nome e `radio` com `checked`; a escolha de cor é `ui/SeletorDeCor`, 22/12: bolinhas com o mesmo papel de rádio e o teclado da APG, mais o "Personalizada"; usado nas Tags, na Agenda e na Cor de ação, com a lista, a pintura e a prévia por parâmetro); escolha múltipla são chips de alternar com `aria-pressed` (`ui/ChipsDeFiltro.ChipsMultiplos`); atalho que só preenche um campo é botão comum, sem estado de escolhido (`PrazoParaAssinar`, `PrazoDaAtualizacao`, atalhos de período). Os seletores que ainda fogem dela estão na fila pós-01/12. |
| `LinhaDeCompra` / `ListaDeCompras` (`ui/`, 26/11) | Item de lista de compras numa peça só, a do aluno e a da prévia do treinador: nome e, embaixo, de onde veio o número em secundário; quantidade à direita (até 45% da linha) ou abaixo do nome; `inicio` e `fim` para o que cada tela põe nas pontas (a `CaixaRedonda` do aluno; lápis e lixeira); com `aoTocar` o miolo também age e a linha acende. A `ListaDeCompras` põe os grupos como títulos com contagem ("· N itens") em duas colunas a partir de 640 px de lista e só com dois grupos ou mais (`Alvenaria`; 12/12: um grupo só em duas colunas deixava a direita vazia); quantidade em Geist semi com algarismos tabulares, não mono. Detalhes em 4.7 (prévia) e 4.16 (aluno) |
| `CaixaRedonda` (25/11) | Caixa de marcar redonda para linhas de lista (lista de compras do aluno): círculo vazio com contorno `bordaCampo` ou cheio em `texto` com ✓ em `fundo` (seleção neutra, nunca a cor da marca); alvo de toque de 48 px, `role=checkbox`, Espaço marca na web e o foco volta à caixa se a linha mudar de lugar. A caixa quadrada da `LinhaDaLista` segue nas outras listas. |
| `SeletorDeMes` (22/12) | "‹ Dezembro 2026 ⌄ ›" numa borda só: um mês, os próximos 7 dias, um período ou todos (`dominio/seletorDeMes`). **Partes dentro de uma borda:** o contorno é desenhado por cima, e o realce de cada parte fica 4 px para dentro, com raio externo menos a folga; hover `sobre`, apertado um passo mais forte, aberto `sobre` com ⌃, anel do teclado por dentro (`data-partes` no `global.css`). Largura reservada pelo texto mais longo. Sem para onde ir, a seta fica apagada, no Tab, com o motivo na dica. Popover (`BalaoAncorado`) no PC e `Folha` no celular, com o mesmo conteúdo; "Escolher período" troca o conteúdo ali mesmo. Usado em Cobranças e Lançamentos. Botão dentro do `Campo` segue a mesma folga (`DentroDoCampo` do `IconeBotao`). `ateOMes` (30/12, Resultado do Financeiro): só um mês por vez, até ele; somem "Todos os meses" e "Escolher período", e o mês depois dele fica apagado. |
| `Abas` | Aba ativa com texto forte e sublinhado de 2 px em `marcaPeca`; contagem em pílula neutra; sem a versão invertida. |
| `Navegacao` | PC: menu no `fundo`, conteúdo no `painel`; item ativo em `superficie3` com a barrinha da marca; no trilho do tablet o rótulo curto fica embaixo do ícone; no minimizado o Início e os controles só de ícone mostram o nome no hover/foco e cada grupo vira um ícone que abre o submenu flutuante com os itens dele (`ui/SubmenuDoTrilho`, "Menu Button" da WAI-ARIA APG: Enter, Espaço e ↓ abrem no primeiro item, setas, Home/End, Esc devolve o foco ao ícone, Tab fecha; sem animação). No menu aberto, um fio vertical de 1 px em `borda` liga os itens do grupo aberto, na coluna da barrinha. Sem barra de topo (guia de 11/11): o conteúdo começa no respiro da `Tela`. Na web do treinador o menu lateral (24/11, padrão "ícones ao lado do logo") tem, de cima para baixo, **uma linha só no topo**: a logo e o nome da consultoria à esquerda (uma linha, reticências se longo, `minWidth: 0`) e, à direita, os botões de ícone [Recolher barra lateral] [Buscar] (`BotaoDoTopo`, neutros, 32 × 44 de área, hover sutil, foco visível, nome acessível, `shortcut:` por ficar abaixo dos 44 px de toque, que cabe só com mouse; o campo "Buscar" abaixo da logo saiu); recolhido (72 px), a logo no topo e abaixo os ícones empilhados [Expandir barra lateral] [Buscar], depois a navegação como sempre; só onde o menu recolhe; 240 aberto, 88 no trilho do tablet (lupa com "Buscar" embaixo, sem recolher; igual a antes); dica em cada ícone com o atalho ("Recolher barra lateral  Ctrl+B", "Expandir barra lateral  Ctrl+B", "Buscar  Ctrl+K"; ⌘ no Mac, `dominio/atalhosDoMenu`), no mouse e no foco, Esc a dispensa, aberta abaixo do ícone na barra expandida (para não cobrir o título da tela) e à direita na recolhida; **Ctrl+B alterna a barra e Ctrl+K abre a busca, sem agir com o foco em campo de texto, textarea, select ou conteúdo editável nem com Shift ou Alt**; título de grupo em 14 px semibold; a busca (`ui/BuscaGlobal`): abre a `Folha` "Buscar", com as favoritas e a estrela 44 px em `atencao` em cada tela; o sino (`notificacoes/BotaoDoSino.SinoDoCabecalho`, 21/12, N4 de `docs/planos/central-de-notificacoes-21-12.md`) não fica no topo do menu (um terceiro ícone na linha de 240 cortava o nome da consultoria): fica no canto de cima à direita de toda tela do treinador, em toda largura (`ui/Cabecalho`: a peça de `ContextoDoTopo`, que o layout do treinador dá, numa coluna própria à direita da linha do título e das ações, centrada na primeira linha do título; as `acoes` continuam descendo de linha no celular e o título quebra, sem reticências; na ficha, no fim da linha da trilha do `CabecalhoDaFicha`; nas telas com `setaNaTrilha` (editores), também no fim da linha da trilha, para as ações encostarem na margem dos cartões; o aluno não leva), alvo de 44 com moldura, com o número neutro no canto do ícone (`superficie3` + `bordaCampo`, "99+" acima de 99, decorativo; o nome diz "3 notificações não lidas"); nenhum item do menu repete o número (o mesmo número em dois lugares da tela confundia); com só novidade do app por ver, um ponto `acao` sem número; abre o painel do sino (`Folha lateral`: o treinador tem as abas "Para você" e "Novidades"; abaixo, "Só não lidas" e "Marcar todas como lidas" da aba aberta, só com algo por ler; períodos Hoje, Ontem, Esta semana e Mais antigas; não lida = ponto `acao` no canto do ícone, título em seminegrito e fundo `superficie2`; ícone na cor da situação ou da categoria; título inteiro, descrição em 1 linha; "…" com Marcar como não lida; o texto do comunicado ou da novidade abre por cima, com ← que volta à lista e ✕ que fecha tudo; rodapé "Ver todas as novidades"); novidade nunca entra em número fora do painel; o do aluno fica no cabeçalho do Início, antes da foto; a lista que rola e, fixa no pé, a conta (`ui/CartaoDoUsuario`: iniciais, nome que trunca e perfil; recolhido, só as iniciais com o nome na dica; o menu abre para cima no aberto e para o lado nos estreitos). No celular não há faixa global: Perfil › "Buscar telas" abre a mesma busca. No nativo largo, o recolher fica na linha da marca e a conta segue em Perfil. O menu aberto mostra a contagem neutra (contorno `divisor`, texto `texto`) de Atualizações e Interessados, e o ponto fica no trilho, no recolhido e no celular. Celular: barra inferior com pílula `superficie3` no ativo. |
| `corDoNumero` (`ui/indicador.ts`) | Número solto fora de cartão de indicador: comum em `texto`, atrasado em `perigo`, zero em `textoSuave`, nunca a marca. Número em cartão de indicador segue o `CartaoDeIndicador` (linha abaixo). |
| `CartaoDeIndicador` / `GradeDeIndicadores` (23/11, pintado) | Rótulo + número grande + detalhe. Com `tom` (`sucesso`, `atencao`, `perigo`, `informacao`, `conquista`) ou `corDeCategoria` (identificação), o cartão é **pintado** por `ui/superficiePintada` (regra de 26/11 na 4.5): fundo da cor misturada à base a 14%, **liso** nas claras e em degradê de 135° até a base pura em 70% no escuro, borda neutra de 1 px (`divisor`), ponto com brilho (ou `Icone`), valor na cor quando ela passa 4,5:1 sobre o fundo (senão `texto`); rótulo e detalhe neutros, em `textoSuave`. Neutro (sem significado), zero e indisponível: base, borda `divisor`, sem ponto. `lugar="cartao"` usa o poço `superficie2` como base. Contrato para outras peças: `superficiePintada(cor, base, variante, cores)` → `{ base, forte, degrade, borda, texto }` (`degrade` é `null` nas claras) e `fundoPintado(p)` (estilo do fundo: liso nas claras, degradê no escuro). `textual` (24/11): valor em frase, fonte normal, para o que não é número ("Ontem", "Sem atualização pendente"). Cor de categoria pode ser o azul ou o ciano de destaque (`useDestaques()`) quando não há token de categoria; a situação vence a categoria quando o dado já tem uma. Resumo da ficha: três cartões lado a lado na mesma grade; em texto grande a grade empilha. |
| `EscolhaSuspensa` / `EscolhaEmFolha` | Escolha com busca: lista suspensa no PC, folha no celular. |
| `ui/EscolhaSuspensa` (`cor`, `rotuloAcessivel`, `semEscolha`, `erro`, `ref`) | Lista suspensa com `cor` (tom do campo) e `rotuloAcessivel` (nome para o leitor de tela quando o rótulo visível não basta). Desde 23/12: `semEscolha` (o texto sem opção escolhida, "Escolher"; padrão "—"), `erro` (borda e mensagem embaixo) e `ref` com `focus()`. Desde 29/12, `aoSair`: o foco saiu do campo **e** da lista (abrir a lista não é sair). |
| `ui/DesenhoDoTreino` (29/12) | O treino de cardio em barras: `<DesenhoDoTreino cardio={bloco} />`, uma barra por fase com a largura do tempo dela (`dominio/desenhoDoCardio.barrasDoCardio`), na largura do pai. Contínuo é uma barra neutra; sem tempo (só distância) não desenha nada; muitos intervalos se juntam até nenhuma barra ter menos de 4 px. Decorativo (`aria-hidden`): quem usa escreve o texto (`previaDoBloco`). |
| `ui/Campo` e `CampoNumerico` (`rotuloDentro`, 29/12) | Rótulo dentro da borda, na altura da `EscolhaSuspensa`, para os dois ficarem iguais lado a lado (duração, distância e ritmo do cardio). |
| `ui/DicaDoBotao` | Dica de botão desabilitado: o motivo aparece na dica a partir de 768 px na web; abaixo disso, escrito embaixo do botão. |
| `ui/CampoQueCresce` (27/11) | Campo de várias linhas que cresce com o texto de `linhas` até `maximoDeLinhas` (depois rola), sem a alça de redimensionar; com 1 linha tem a altura de um campo comum (44). Mobilidade, refeição (observação e preparo), Configuração do plano de treino, folhas de novo modelo, Observações do exercício e da avaliação física. `shortcut:` na web a altura vai no `textarea` pelo DOM. |
| `ui/DicaDeTexto` (27/11) | ⓘ com balão de texto e nome acessível próprio (`rotulo`, "Variações de Panturrilha"), no comportamento do `AjudaDoCabecalho` (mouse, foco, toque, Esc fecha só o balão antes da `Folha`; o texto é a descrição acessível). Variações dos grupos musculares, observação da avaliação física, rodapé da pasta. `desenhoDoMeio` (23/12): no popover, um desenho entre o título e o texto (a barra dos créditos do Over). |
| `ui/AnelProgresso` (créditos do Over desde 23/12) | Anel que enche com a `proporcao`, na `cor` e no `trilho` de quem usa. No topo da conversa do Over tem 22 px, sem número, e mostra o que **resta** (`dominio/agente.creditosParaTela`): `sucesso` de 50% para cima, `atencao` de 20% a 49%, `perigo` abaixo de 20%; zerado, só o trilho fino em `perigo`; carregando ou com erro, só o trilho em `bordaCampo`. Abaixo de 32 px a ponta é reta e, entre 0 e 100%, sobram sempre 2,5 px de folga e de arco (98% não parece cheio, 1% não parece vazio). O nome do botão diz o número ("Créditos: 989"). |
| `TabelaDeBlocos` (`treinador/treino`, 16/11) | Blocos de séries do exercício: lista de abas vertical com ativação manual (setas movem o foco, Enter e Espaço escolhem). Colunas Série, Tipo, Carga, Reps e Descanso; em tela ultralarga as colunas têm **largura máxima** (`treinador/treino/colunasDasSeries.ts`: Tipo 360, Carga 320, Reps 140, Descanso 140) e a sobra vai para o fim da linha, em vez de esticar os campos (26/11); abaixo de 390 px da coluna das séries cada bloco vira linha empilhada. Ver 4.7. |
| `EscolhaDoExercicio` (`treinador/treino`, 16/11) | "Exercício aberto" no celular, com 3 ou mais exercícios na sessão: abre a folha com todos e rola até o escolhido (`EscolhaEmFolha`). |
| `useFaixaDaTela` (`ui/Tela`, 23/11) | A faixa de largura (4.10) que a `Tela` mede para a área ao lado do menu, por contexto; é com ela que o layout dentro da tela decide colunas e painéis. Fora de uma `Tela`, `compacta`. |

### 4.5 Cor por situação (Gustavo, 03/11)

Duas regras. Plano e passos em `docs/planos/auditoria-cores.md`.

1. **A cor da marca serve só para identidade e destaque pequeno** (desde 17/11, D7 e D8: o botão principal é neutro). Erro
   e alerta têm tom próprio, e desabilitado é cinza.
2. **Uma cor por situação, e âmbar só para quem precisa agir.** Quem espera vê neutro, e o texto diz quem age. Por
   exemplo, a atualização enviada diz "Enviada · aguardando revisão" ao aluno, em neutro, e "Para revisar" ao
   treinador, em âmbar. Campeonato de marca depois do fim, à espera de encerrar: "Em validação" é neutro para o aluno e âmbar para a equipe, que valida e encerra.

   **Exceção: status de cobrança** (Gustavo, 03/11). Segue os três tons que aluno e treinador já conhecem de outros
   apps, mesmo para quem só espera: A vencer `atencao`, Vencida `perigo`, Paga `sucesso`, Cancelada e Isenta `neutro`
   (`dominio/minhaConta.situacaoDaCobrancaParaTela`; o mesmo vale para as cobranças do Financeiro). **Na tela do aluno**
   (Gustavo, 22/12), a que ainda vai vencer é `neutro` e o vermelho fica só na vencida (`dominio/financeiro.seloDaCobrancaDoAluno`).

   **Exceção: fase do cardio intervalado** (Gustavo, 28/12). Na tela cheia do intervalado a cor diz o **esforço** da fase, não
   situação: tiro `perigo`, recuperação `informacao`, aquecimento e desaquecimento neutros, pausado neutro. Aqui o vermelho não é
   erro nem atraso. Vale só no cartão da fase e no desenho do treino (`ui/DesenhoDoTreino`, as mesmas cores no contorno da barra), as
   duas por `ui/coresDaFase`, sempre com o texto da fase escrito ao lado; os
   pares são medidos em todas as paletas (`ui/contrasteDasPecas.test.ts`).

A cor nunca fala sozinha: todo status leva texto, e todo erro ou alerta leva ícone. A regra vale para qualquer marca:
a cor da marca muda por consultoria, mas `sucesso`, `atencao` e `perigo` são fixos no tema (`tema/tokens.ts`) e nunca
vêm da marca; por isso o status de cobrança também leva sempre o texto ("A vencer", "Vencida", "Paga"; "Em aberto" era o nome até 23/12). O selo de cobrança fica só
com o texto, sem ícone e sem mudar o desenho do `Selo` (Gustavo, 04/11).

**Onde a marca pode aparecer (lista fechada).** D8 (17/11) reduz o alvo a três lugares: menu ativo, título e cartão "Hoje"
do aluno. O `Botao primario` já saiu (neutro, D7); os demais itens abaixo ainda usam a marca no código e esperam a troca
(pendência do plano `hierarquia-visual-tres-temas.md`):
- nas telas públicas da consultoria, `BotaoPublico`;
- indicador pequeno do item de menu ativo e da aba ativa (barra ou sublinhado, `marcaPeca`; o fundo do item é neutro, 11/11);
- cartão "Hoje" do aluno: só o rótulo da divisão (`marcaTexto`) e o botão "Começar treino" (fundo `marcaPeca`, texto `textoSobre`), com "Ver a lista" no secundário de sempre ao lado (31/12); o cartão é neutro (superfície e contorno do `Cartao`), sem faixa nem fundo na marca (25/11);
- nome da marca (`MarcaTitulo`), a inicial no trilho do menu (`MarcaDoTrilho`) e a da identidade do menu aberto (`MarcaDoMenu`, 68 px, logo e nome em até 2 linhas antes de truncar (25/11));
- dia de hoje e ações do `Calendario`;
- PDFs: faixa, título das seções, cabeçalho das tabelas e valores em destaque (carga e quantidade);
- prévias da Marca e das Preferências;
- barra da sessão no editor de treino (`CartaoSessao`);
- cartão para compartilhar (`cartaoDoTreino`, 30/11): o modelo "Cor da marca" (o calendário com os dias treinados saiu com a D10);
- formulário público "Quero ser aluno" e as prévias dele (23/12, pedido do Gustavo; `ui/corDoFormulario`): opção escolhida, foco dos campos, barra de etapas e botão principal.

**Exceção à seleção neutra no formulário público de inscrição (27/11; ampliada em 23/12, pedidos do Gustavo):** dentro de
`ComCorDoFormulario` (a página pública e as prévias da Inscrição e da Marca), a opção escolhida de qualquer pergunta (uma, várias, sim/não,
escala, cartão do plano) tem fundo cheio na cor da marca (`pecaDoFormulario`: a própria cor ou o tom mais próximo com 3:1 sobre o cartão),
texto e ✓ claros ou escuros a 4,5:1 (`textoSobre`). A não escolhida tem borda e texto normal. Como a marca pode ser vermelha, o escolhido
sempre leva ✓ e o erro sempre leva ícone e texto. Sem cor definida, vale a seleção neutra. Fora desse contexto nada muda: as opções do resto
do app seguem neutras. Disposição (`ui/OpcoesDoFormulario`): grade de 2 colunas iguais no celular e 3 na tela larga; a que não cabe ocupa a
linha; com alguma opção acima de 34 letras, a pergunta inteira vira lista de quadros de 48 px.

**Seleção nas Cobranças (14/12, D18.3, decidido pelo Gustavo):** a linha marcada para o lote na tabela de Financeiro › Cobranças usa a seleção neutra do app, a mesma da lista de alunos (fundo `sobre`, sem borda nem cor de ação; `ui/Tabela`, prop `selecionada`). A caixa marcada diz o estado sem depender da cor e a `BarraDeSelecaoDeCobrancas` conta e age sobre as marcadas.

**Exceção no seletor de mês (22/12, pedido do Gustavo):** na grade do `ui/SeletorDeMes`, o mês em vigor (e o início e o fim do período) tem fundo `acao` e letra `sobreAcao`; o mês atual, contorno fino `bordaCampo`; o mês sem nenhum item, `textoSuave`, e continua clicável. Os atalhos usam o chip tonal dos filtros (`visualDoChip`).

Qualquer outro lugar precisa de decisão nova.

| Situação | Tom (token) | Quando usar | Exemplos | Aluno e treinador | Mínimo WCAG AA | Pior valor medido (claro · areia · escuro; 17/11 nas linhas de ação e situação, 11/11 nas demais) |
| --- | --- | --- | --- | --- | --- | --- |
| Ação principal | neutra (17/11, D7): fundo `texto`, rótulo `fundo`, hover `coresDoBotaoPrincipal().fundoAoPassar` | Uma por área. No treino (22/12), na mobilidade e no cardio (28/12) do aluno, `acaoCheia`: a cor de ação cheia | "Salvar", "Publicar treino"; `acaoCheia`: "Começar treino", "Próximo: …" | Sim | 4,5:1 (texto) | rótulo sobre o botão: 14,47 · 12,16 · 19,39; sobre o hover: 10,59 · 9,24 · 13,96 |
| Ação de apoio em destaque | `acao` do `Botao` (17/11; `destaque` é o mesmo, nome antigo): fundo `acaoSuave`, rótulo e ícone `acao` (índigo por padrão, configurável em Aparência e preferências), contorno a 35% e cheio com o mouse em cima. **Regra da cor de ação (24/11):** `acao` = ação que **cria ou manda algo novo** (adicionar, registrar, enviar, gerar, novo/nova, trocar-por-outro); `secundario` (neutro) = ação que só **altera ou mantém** (editar, mudar, definir senha, copiar, configurar, alterar). Rótulo condicional leva o tipo condicional ("Enviar logo" `acao`, "Trocar logo" `secundario`). Ambíguo (sem verbo, envio de formulário ao lado do `primario`) fica `secundario`; "Trocar" de uma configuração que já existe (foto, chave, credenciais, capa, metodologia) e "Renegociar" são `secundario`; "Cobrar renovação pelo WhatsApp", "Contratar plano", "Usar modelo" e "Usar pacote" são `acao`; "Publicar" é a ação principal da tela e não entra na regra. **Regra complementar (24/11, fechamento do lote):** botão que se repete em cada linha de tabela ou em cada cartão de uma lista fica `secundario`, mesmo que crie ou mande algo ("Registrar pagamento" por linha da inadimplência; "Nova série" tracejado neutro e "Trocar exercício" em cada cartão empilhado do treino; exceção (27/11, Gustavo): no painel do exercício (inspetor das duas colunas), onde aparece uma vez na área, "Trocar exercício" é `acao`; "Adicionar pergunta" por seção; "Adicionar item" por seção da mobilidade): a cor de ação aparece uma vez por área. **Exceção (25/11, Gustavo):** o "+ Opção" da refeição voltou a `acao` na tarde de 25/11 (era `acao` desde 20/11 e foi a `secundario` em 24/11 por esta regra); **na noite de 25/11 o destaque da refeição passou ao "Adicionar alimento"** (um por opção aberta) e o "+ Nova opção" virou a aba tracejada, discreta; "Item manual" e "Trocar alimento" seguem neutros. No treino, com o mesmo critério (um destaque por área), só o "Adicionar exercício" é `acao`; "Adicionar cardio", "Modelos prontos", "Usar modelo", "Criar grupo" e "Colar treino" ficaram `secundario`; na dieta, em 26/11, "Modelos prontos" também passou a `secundario` (o `acao` do bloco é o "Adicionar refeição") | Ação de construção que o treinador precisa achar e não é a principal da área; não substitui o `primario` (continua um por área) | "Adicionar exercício", "Trocar exercício (painel do exercício)", "Usar receita de séries", "Adicionar alimento", "Adicionar refeição", "Adicionar seção" (mobilidade) e "Lista de compras" da dieta | Treinador | 4,5:1 (texto); 3:1 (contorno do hover) | `coresDaAcao` garante ≥ 4,5:1 para rótulo/ícone no cartão e em `acaoSuave` em todas as paletas (`tokens.test.ts` e `contrasteDasPecas.test.ts`) |
| Destaque da marca | `marcaPeca` (indicador), `marcaTexto` (texto e ícone) | Só nos lugares da lista acima | Menu ativo, nome da marca, cartão Hoje | Sim | 4,5:1 (texto); 3:1 (peça) | `marcaTexto` ≥ 4,5 e `marcaPeca` ≥ 3 por construção (`marcaParaTexto`, `marcaParaPeca`) |
| Positivo, concluído | `sucesso` | Terminou bem e não falta nada | Paga, Ativa, Revisada, Sincronizado, Treino concluído, Realizado, Com acesso, Publicado | Sim | 4,5:1 | cartão 7,06 · 8,45 · 10,34; pílula 5,89 · 6,94 · 8,12 |
| Pendente, alguém precisa agir | `atencao` | Falta uma ação de alguém, mas nada impede de seguir | A vencer, Para revisar, Responder até, Adiada, Pausada, Contestada, Alterações não salvas, "Falta a carga" e "Sem quantidade" (campo vazio que ainda vai ser preenchido; valor inválido é `perigo`) | Só quem age (a cobrança A vencer, para os dois: exceção acima) | 4,5:1 | cartão 7,05 · 8,43 · 9,29; pílula 5,89 · 6,92 · 7,29 |
| Problema, erro ou atraso | `perigo` em texto, ícone e borda; o `Botao perigo` é tonal (fundo `perigoSuave`, contorno e rótulo `perigo`; 26/11, antes só contorno, D7) | Algo deu errado, impede de seguir ou passou do prazo; ação destrutiva | Atrasada, "Vencida há N dias", Falhou, Faltou, Corrigir, Falha ao salvar, erro de campo | Sim | 4,5:1 | cartão 7,30 · 8,67 · 5,28; pílula 5,91 · 6,98 · 4,58 (pior das nove paletas: Ameixa, 4,51) |
| Informação | `informacao` (17/11, D9) | Medida ou estado sem juízo: o que está acontecendo agora | Série em andamento do aluno, campeonato "Em andamento", fonte do Over "Lendo" (`Selo tipo="informacao"`, 28/12), número de indicador sem juízo no painel (não no Financeiro: lá não há `informacao` nem `conquista`, 25/11) | Sim | 4,5:1 | cartão 5,82 · 5,82 · 6,02; pílula 4,89 · 4,89 · 5,04 (pior: Oceano, 4,80) |
| Conquista | `conquista` (17/11, D9) | Recorde, nível, marca pessoal | Aviso de recorde, "Recordes da semana" no painel, a barra da patente (`gamificacao/PainelDaPatente`) | Sim | 4,5:1 | cartão 6,68 · 6,68 · 5,86; pílula 5,52 · 5,52 · 4,93 (pior: Oceano, 4,74) |
| Encerrado, inativo ou informativo | `neutro` | Acabou, foi desligado, ou é só informação, inclusive o que ainda vai acontecer, sempre com a data; também quem espera a ação de outro | Cancelada, Estornada, Encerrada, Arquivado, Inativo, Pasta concluída, Dispensada, Sem conexão, "Em 15 dias", "Enviada · aguardando revisão" (quem espera); rascunho sem erro (11/11): Rascunho, Nunca publicado, Alterações não publicadas, Alterado desde a publicação | Sim | 4,5:1 | `textoSuave` sem pílula: 6,26 · 6,04 · 6,83 (sobre `superficie3`) |
| Desabilitado | fundo `superficie3`, borda `borda`, texto e ícone `textoSuave`, sem opacidade e sem a marca (o `Switch` também, desde 11/12: trilho `superficie3` com borda `borda` e o botão `textoSuave`, ligado ou desligado pela posição); exceção (28/11): no palco escuro da foto a seta desabilitada é o cinza fixo `CAMADA_DA_FOTO.iconeDesabilitado` (#BDBDBD), também sem opacidade | Controle que não pode ser usado agora | Botão com `motivo` ("Preencha o nome"), opção indisponível, ✓ na prévia | Sim | Isento pela WCAG 1.4.3; o `motivo` abaixo é texto comum (4,5:1) | `textoSuave` sobre `superficie3`: 6,26 · 6,04 · 5,42 |
| Seleção | neutra (11/11): fundo `sobre` (17/11), contorno `bordaCampo`, ✓ e letra `texto`; caixa de seleção e `Interruptor` seguem preenchidos | Opção escolhida (chips, `Escolha`, calendário, opção de folha) | Chip marcado | Sim | 4,5:1 (texto); 3:1 (contorno) | `texto` sobre `sobre` ≥ 12,6 (pior: ameixa); `bordaCampo` ≥ 3:1 (pior 3,56, ameixa) |
| Identificação | paletas próprias (`PALETA_DE_IDENTIFICACAO`, agendas, fases, `PALETA_SO_DO_PERFIL`, e fora das cinco a fibra e a água, `PALETA_DA_AGUA`) | Diz *qual* coisa é, nunca status | Tipo de série, refeição, agenda, fase do ciclo, cor do perfil na Comunidade | Sim | 4,5:1 (texto); 3:1 (marcador) | conferido em `tokens.test.ts` |

- **Cinco papéis de situação (17/11, D9; `ui/contrasteDasPecas.test.ts`, nas nove paletas):** `sucesso`, `atencao`,
  `perigo`, `informacao` e `conquista`, cada um com a pílula `*Suave` = a cor a 12% sobre o cartão (`tingidoDaPilula`).
  O número principal fica em `texto`, menos no cartão de indicador pintado (23/11, item abaixo), onde vai na cor quando ela passa 4,5:1; a cor entra na pílula, na barra, no ícone e no tingido. Valores decididos:
  escuro `#00E699 #FFB020 #FF4D6A #4D9BFF #B57BFF`; Claro e Areia `#0E7A43 #8A5300 #C01834 #1D5FD1 #7A2FD0`. Ajustados o
  mínimo para os pisos que já existiam (o texto da caixa `Alerta` direto na página e a série feita do aluno a 4,5:1):
  Claro `sucesso` `#0C6638`, `atencao` `#804D00`, `perigo` `#AB152E`; Areia `#0A5931`, `#704300`, `#961329`; `perigo` da
  Meia-noite `#FF4F6B` e do Oceano `#FF526E` (a faixa e a pílula deles). Informação e conquista ficaram como decididas.
  Os tokens neon do estudo saíram do código em 23/12; o tema só leva o vidro (`useTema().vidro`, `tema/tokens.ts`).
- **Casos que não estão na tabela** (04/11; teste `dominio/corPorSituacao.test.ts`):
  - **Atualização revisada** (11/11, segundo guia): para o treinador `neutro` (`statusAtualizacaoTreinador`: é
    informativa; "Para revisar" segue `atencao`); para o aluno continua `sucesso`.
  - **Etapa da inscrição** (`dominio/inscricoes.seloDaSituacao`, 11/11): Nova, Em contato e Em negociação `neutro`
    (é etapa; o destaque é do retorno atrasado ou de hoje), Aceita `sucesso`, encerradas `neutro`.
  - **Situação do membro da equipe** (11/11): texto neutro ao lado do perfil (convite pendente é espera).
  - **Cor da marca** (11/11): só nome e amostra, sem frase de emoção.
  - **Prévia "Para o aluno"** do editor de séries (19/11, séries no padrão da dieta; antes, de 11/11, era caixa com fundo e borda na cor do estado): sem caixa, no rodapé da série aberta, com o ícone na cor do estado (✓ `sucesso` quando não há nada a corrigir, ⚠ âmbar com aviso, ⊗ vermelho com erro); o texto continua na cor do texto.
  - **Acesso do aluno** (`CartaoAcesso`, só a equipe vê; `dominio/cadastroDoAluno.seloDoAcesso`): Sem acesso `neutro`,
    Aguardando primeiro acesso `neutro` (quem age é o aluno; o treinador espera), Com acesso `sucesso`. Acesso desativado pela equipe (motivo `MANUAL`) é "Acesso desativado" em `neutro` **com o "●"** (26/11, pedido do Gustavo: `Selo ponto`); pausado por atraso (`ATRASO`) é "Acesso pausado" em `atencao` (alguém precisa agir: o aluno quitar). Um selo só, com **as mesmas palavras no cartão, no cabeçalho da ficha e na lista de alunos** (`dominio/acessoAoApp.seloDoMotivo`); a data fica só na nota do cartão ("Desativado em DD/MM. …", "Pausado em DD/MM por cobrança vencida. …"). "Sem acesso" neutro sem ponto é só de quem nunca teve conta.
    Ações do cartão (25/11 e 26/11, `CartaoAcesso`): "Alterar e-mail" (`secundario`, na linha E-mail de acesso) abre a
    `FolhaAlterarEmailDeAcesso` (novo e-mail e confirmação; a própria folha diz o efeito, então não há painel de confirmação).
    O cabeçalho do cartão tem o ⋯ "Ações do acesso" (`IconeBotao moldura` + `FolhaDeAcoes`): "Pausar acesso até quitar"
    (`FINANCEIRO_ALTERAR` e financeiro ligado; apagado com o motivo "Sem cobrança vencida" no próprio item; painel) e
    "Desativar acesso" (`ALUNO_CONVITE`; item de perigo, texto vermelho; painel; não apaga nada); sem ação possível o ⋯ some.
    "Reativar acesso" (`secundario`, pequeno) fica à direita da Situação: no MANUAL com `ALUNO_CONVITE`, no ATRASO com
    `FINANCEIRO_ALTERAR`. Desativado, "Alterar e-mail" e "Definir senha" saem (o copiar fica); pausado, ficam. Todas as ações
    das linhas terminam na mesma borda direita (o copiar compacto leva `marginRight: -6`, sozinho ou depois do "Alterar
    e-mail") e ficam no meio da altura da linha. Inativo ou anonimizado: nenhuma ação. Regras em `acoesDoAcesso`.
  - **Pagamento da inscrição** (`dominio/inscricoes.seloDoPagamento`): Aguardando `atencao` (exceção da cobrança; o
    treinador confirma à mão), Não controlado `neutro`, Confirmado (manual) `sucesso`.
  - **Cobrança contestada** (`dominio/financeiro.seloDaCobranca`): Contestada `atencao` para o aluno e para o treinador
    (exceção da cobrança; o treinador decide entre manter paga e estornar); Estornada `neutro`.
  - **Consumo da conta** (`dominio/minhaConta.estadoDoConsumoParaTela`, só quem tem `CONTA_LER`): Dentro do limite
    `sucesso`, Perto do limite e Limite atingido `atencao` (o administrador decide se amplia), Acima do limite
    `perigo`, Sem limite configurado `neutro`.
- **Selo sobre a `faixaForte`:** o selo sem ícone tem fundo transparente e, sobre essa faixa, fica abaixo de 4,5:1.
  É o caso do selo do grupo muscular, de "Cardio", de "Sem progressão" e de "Fora da biblioteca", na faixa do
  exercício do editor de treino. Medido:
  - `neutro`: 4,49 · 4,25 · 4,43;
  - `sucesso` no areia: 4,37;
  - `atencao` no areia: 4,28;
  - `perigo` no escuro: 4,01.

  Regra: o selo de situação tem sempre fundo opaco (`*Suave`, 11/11; os números acima são do selo antigo, transparente).
  O `neutro` virou texto secundário sem pílula e é conferido sobre a `faixaForte` em `ui/contrasteDasPecas.test.ts`.
- **Categoria e macros (11/11):** badge de categoria é pílula escura com o texto na cor da categoria (`Selo categoria`).
  Marcas de macronutriente saem sempre da peça `ui/ValoresDaDieta` (`MACROS`, `MarcaDoMacro`, `kcalNaTela`,
  `gramasNaTela`; editor da dieta e dieta do aluno usam a mesma): ponto na cor de identificação e o número neutro,
  nunca o verde de `sucesso` nem o vermelho de `perigo` (a distância ΔE ≥ 40 entre categoria e status é conferida em
  `tokens.test.ts`). Tela nova de macro reutiliza a peça; não cria cor nem formato próprio.
  **Regra (19/11, Gustavo): as cores de macro (proteína, carboidrato, gordura e fibra) são só marca, nunca cor de texto.** A
  marca de 8 px precisa de ≥ 3:1 (`tokens.test.ts`); rótulo e valor ficam sempre em `texto` ou `textoSuave` (4,5:1). É por
  isso que a fibra (verde-lima, `PALETA_DA_FIBRA`, fora das cores de identificação e a ΔE ≥ 40 do verde de `sucesso`) pôde
  ser clara o bastante para diferir em luminosidade das outras três (ΔL* ≥ 10, para quem não distingue cores): no tema
  claro e na areia ela passa 3:1, não 4,5:1, e por isso nunca vira texto. Conferido em 19/11: nenhuma das quatro aparece
  como cor de texto no app (o `cor.cor` da dieta do aluno é a cor da refeição, outra categoria). Tela nova que precise
  da cor de um macro em texto troca por marca + texto neutro; não escurece a marca. A `LegendaDosMacros` de `ui/ValoresDaDieta` mostra "■ Fibra" (verde-lima, a mesma marca da linha) depois de "G = gordura" na Biblioteca › Alimentos, na folha Alimentos do editor de dieta e na dieta do aluno, sempre (25/11: saíram a prop `fibra` e o `omitirFibraSemValor`). Sem valor, a fibra aparece como "Fibra —" também para o aluno: nos itens, nas refeições, na opção e no Total do dia.
  **Cor da água (27/11, Gustavo: azul-água; `PALETA_DA_AGUA` em `tema/tokens.ts`, `useTema().identificacao.AGUA` = `{ cor, fundo }`):** categoria fora das cinco de identificação, como a fibra (não é cor de série, divisão nem refeição; a tag tem a paleta própria de 10 cores, `PALETA_DAS_TAGS`, V119, 4.10). Claro `#08679A`, Areia `#08649A`, escuro `#45CFF0` (celeste). Diferente da fibra, **serve de texto**: ≥ 4,5:1 sobre `superficie`, `superficie2`, `superficie3`, `sobre` e o próprio `fundo` nas 9 paletas × contraste alto × bordas reforçadas (pior 4,85, Lavanda); ≥ 3:1 na `faixaForte`; ΔE ≥ 40 do status, ≥ 20 do neutro, ≥ 38 do azul do peso (`PALETA_DE_DESTAQUE.azul`) e ≥ 25 do AZUL. É da família do CIANO (ΔE 8,95 a 15,3) e do ciano de destaque (12,3 a 20,7): não divide cartão com eles (`shortcut:` no teste). Uso: o gráfico da Água na ficha (`treinador/GraficoDaAgua`; regra em `dominio/graficoDaAgua.ts`): sete colunas na largura toda do cartão, barras de 88% da coluna (até 56 px) com cantos de 6 px em cima, altura útil de 140 px proporcional ao maior entre a meta e o maior registro, degradê vertical sutil (a cor embaixo, a cor a 70% sobre o cartão em cima, ≥ 3:1); o dia que chegou à meta tem a barra lisa e o ✓ num círculo da cor (`textoSobre`); valor em cima ("0,8 L", uma casa, `numerico`) e "Hoje" em negrito embaixo, em texto neutro; dia sem registro é coluna tracejada com a cor a 50% sobre o cartão (decorativa: o nome da coluna e a falta do valor dizem "sem registro"); linha tracejada da meta em `textoSuave` na largura toda, terminando em "Meta 5,0 L" à direita, fora das colunas (gráfico com menos de 420 px, o celular: o rótulo desce para uma legenda "- - Meta 5,0 L" embaixo à direita e o vão entre colunas cai de 8 para 4 px, para o valor e a data não quebrarem); a bolinha antes do resumo "Registrou 1 de 7 dias · …". Cada coluna é um item de lista com `role=img`, nome e `title` "25/11 · 0,8 L de 5,0 L (3 copos)".
  **Cor por modalidade do exercício (24/11, `dominio/exerciciosDaBiblioteca.COR_DA_MODALIDADE`):** só cores de identificação já existentes, sem token novo: Peso livre ciano, Máquina azul, Elástico índigo, Peso corporal violeta, Cardio magenta, Outro neutro (`textoSuave`). **Cor é só marca**, como a dos macros: bolinha de 8 px antes do nome da modalidade, texto neutro, ≥ 3:1 em `superficie`, `sobre` e `superficie2` nas 9 paletas × contraste alto × bordas reforçadas (`exerciciosDaBiblioteca.test.ts`). A legenda acima da lista mostra só as modalidades da lista à vista (`treinador/biblioteca/ModalidadeDoExercicio`). A linha de detalhe fica "● Máquina · Abdômen · Cabo" + ícones neutros de play ("Tem vídeo") e imagem ("Tem imagem") no fim, com `role=img`, nome acessível e `title` na web; "com vídeo" em texto saiu. Filtros do painel da aba Exercícios: Grupo muscular (com "Buscar grupo"), Modalidade (multi-seleção com a bolinha, prop `marca` de `ui/CaixaSelecao`), Vídeo e Imagem em segmento (Todos · Com · Sem), chips em "Filtrando:" e "Limpar filtros".
- **Feito e recém-marcado (11/11, `ui/marcar.coresDoMarcar`, `aluno/useMarcadoAgora`):** o ✓ do que já estava feito é
  neutro (`superficie3`, `bordaCampo`, ✓ em `textoSuave`); verde (`sucessoSuave`/`sucesso`) só no que a pessoa acabou
  de marcar nesta tela. Verde é comemoração curta, não o estado permanente da lista. **Exceção: a Mobilidade do
  aluno** (28/12, Gustavo; `docs/planos/mobilidade-aluno-redesenho.md`, `aluno/PecasDaMobilidade`): tudo o que está feito no
  dia aberto fica verde (✓, linha, bloco e barra), inclusive o que já estava feito ao abrir a tela.
- **Número (11/11):** indicador, total do dia e número da série em `texto` (exceto no cartão de indicador pintado, item abaixo). Só o atrasado é `perigo`
  (`ui/indicador.corDoNumero`). A série em edição é a regra do item seguinte (19/11), não cor no número.
- **Variação do peso pela meta (26/11; `dominio/corDaVariacaoDoPeso`: `tomDaVariacaoDoPeso`, `corDoTom`; peças `treinador/VariacaoDoPeso`, `CartaoPeso`, `peso/ResumoDoPeso`, `ui/GraficoLinha`; e2e `e2e/cor-da-variacao-do-peso.spec.ts`):** a variação entre dois registros ("▲ +1,3 kg" e "desde 16/03") é **verde (`sucesso`) quando vai no caminho da meta que o treinador decidiu, vermelha (`perigo`) quando vai contra e na cor do `texto` sem meta**, com variação zero ou ausente (`REDUZIR`: queda é positivo e aumento é problema; `AUMENTAR`: o contrário; o app só pinta, não opina sobre saúde). A mesma cor vale na coluna Variação da lista, no resumo (na ficha do treinador, cartão pintado só quando há tom) e no balão do gráfico (parte pintada da linha, `LinhaDaDica.cor`, e miolo do ponto em foco, `corDoPonto`, 4.4). Seta e sinal ficam sempre na tela e o leitor de tela ouve "subiu"/"desceu" (`direcaoFalada`, `faladoDaDica`): a cor nunca é a única informação.
  **Peso no Histórico do aluno (04/12, `docs/planos/aluno-limpeza.md`; só no modo aluno do `treinador/CartaoPeso`, `!daEquipe`; regras em `dominio/resumoDoPeso`: `resumoCurtoDoPeso`, `celulaDaVariacao`, `SEM_MUDANCA`):** sem cartão pintado; um resumo compacto só: o último peso grande e, pequena embaixo, a linha "dd/mm · sem mudança desde dd/mm" ou "dd/mm · ▼ −1,1 kg desde dd/mm", com só a variação (seta e número, em negrito) na cor da meta e o zero neutro; a partir de 3 registros, outra linha com o total desde o primeiro ("▼ −2,4 kg desde 18/11", mesma cor, elemento próprio para o leitor de tela; 28/12, `peso-visual.md` D8); com meta e mais de um registro, a legenda "● No caminho da meta" ao lado, uma vez, com o ponto sempre verde (explica a cor, não avalia o registro). A lista é Data | Peso | vs. anterior: "Mais recente" em `Selo` neutro ao lado da data, "Sem mudança" neutro no zero e "—" no lugar de "Sem registro anterior" (o leitor de tela ainda ouve a frase e o "desde dd/mm"). A ficha do treinador continua com o `peso/ResumoDoPeso`.
- **Cartão de indicador pintado (Gustavo, 23/11; plano `docs/planos/cartao-de-indicador-pintado.md`):** cor só onde
  significa algo. Situação: recebido, recebido das cobranças e pago `sucesso`; a receber, em aberto, vencendo e para revisar
  `atencao`; em atraso, vencido, atrasadas e saídas avulsas `perigo`; recordes `conquista` (fora do Financeiro: lá a receita recorrente, o previsto, o resultado e as contagens são neutros e não há azul nem roxo, 25/11). Categoria: tipos de série (Séries por tipo do editor) e entradas avulsas (verde mais claro, `corDaEntradaAvulsa`).
  Neutros: alunos pagantes, valor médio, total, resultado, contagens e medidas sem juízo (Interessados, exceto Aceites em
  `sucesso`; treinos registrados do resumo do aluno; o peso medido). Valor zero ou "—" volta a neutro. A regra do fundo, da borda e
  do texto é a de 26/11, logo abaixo.
  **Regra da superfície pintada (Gustavo, 26/11; plano `docs/planos/superficie-pintada-lisa.md`; vale para toda peça que passa por `ui/superficiePintada`, sem regra por tela):**
  - **Fundo:** a cor da situação ou da categoria misturada à base a **14%** (`TINTA_DA_PINTURA`). Nas paletas **claras** (Claro, Areia, Céu, Lavanda, Rosa) é **tinta lisa** no cartão inteiro, sem degradê: o degradê ia até o branco e a metade do cartão sumia no fundo claro. No **escuro** mantém o degradê de 135° do mesmo 14% até a base em 70% (decisão visual aprovada; `experimental_backgroundImage` no nativo, `backgroundImage` no web), a única exceção ao "sem gradiente". `fundoPintado(p)` devolve um ou outro; `p.degrade` é `null` nas claras.
  - **Borda neutra:** cartão pintado não leva borda colorida, só o `divisor` de sempre (`p.borda`). A identidade, onde ela marca algo, vai na **barrinha** à esquerda (`ui/CamadaDaSerie`, 4 px, `LARGURA_DA_FAIXA_DA_SERIE`): nas séries (já era assim) e, desde 26/11, no banner "Próximo passo" do Início, na cor âmbar da situação (`perigo` no atraso), em todos os temas e sem tinta mais forte só nele.
  - **Cor só no ponto e no valor:** o ponto (ou o ícone) leva a cor e o **valor** (número) também, quando ela passa 4,5:1 sobre o fundo (senão `texto`). O **rótulo** é neutro, `textoSuave`, em todo cartão pintado (Financeiro, Números, Interessados, resumo do aluno, mini-cartões do Início, Séries por tipo, banner "Próximo passo", Barra de descanso, ladrilhos do peso, da atualização e da importação); o detalhe também.
  - **Contraste:** o `textoSuave` do tema, sem tom próprio, passa 4,5:1 sobre a tinta lisa de 14% nas cinco claras com as cores de situação e de identificação sobre `superficie` e `superficie2` (pior caso, Céu sobre `superficie2`: 4,76; `tema/tokens.test.ts`, "textoSuave sobre a tinta de 14%"). O hover do mini-cartão do Início pinta sobre `superficie3` (o mesmo hover do cartão neutro): sobre `sobre` o `textoSuave` cairia a 4,33:1 no Céu e 4,39:1 no Claro. A fórmula (liso nas claras, degradê no escuro) e os pares das 9 paletas, com contraste alto e bordas reforçadas, estão em `tema/tokens.test.ts` ("superfície pintada" e "fórmula da tinta").
  **Só o marcador (25/11):** `corDoMarcador` pinta só a bolinha (8 px, sem brilho) com a cor de categoria; cartão, borda, rótulo e valor ficam neutros, inclusive no zero (é identificação, não sinal). Usado em "Treinos esta semana" (Frequência e mobilidade da ficha), com o azul do treino (`useDestaques().azul`, o mesmo de "Treinos registrados" do Resumo); "Mobilidade esta semana" fica sem bolinha. Bolinha ≥ 3:1 sobre `superficie` e `superficie2` (`ui/aparenciaDoIndicador.test.ts`).
- **Um nível de destaque por vez (Gustavo, 19/11; séries no padrão da dieta):** o destaque de "em edição" (cor de
  ação) aparece num nível só. A lista mestre marca o item escolhido (`ItemDaListaDoEditor`: fundo `acaoSuave`, contorno
  de ação e o selo "Editando", que fica só ali); o painel que está sendo editado ganha a faixa vertical de 6 px à esquerda
  (no treino, `CartaoExercicio` aberto, na cor de ação; na dieta, `CartaoRefeicao`, na cor de identificação da refeição);
  o item aberto dentro do painel usa só o fundo tingido (`coresDaEdicao().fundoDoBloco`, 8% da ação sobre o
  cartão), sem contorno, halo nem selo, com o chevron ↓ na cor de ação. **Exceção da série do treino (Gustavo, 28/11):**
  a série aberta (`TabelaDeBlocos`) mantém o fundo pintado na cor do tipo e ganha a borda na cor de ação
  (`pinturaDaSerie` `ATIVA`, a mesma da série da vez no app do aluno), com o chevron ⌃ na cor de ação; o destaque de
  edição ali é a borda, não o tingido. O bloco de cardio aberto (`EditorDoCardio`, sem cor de tipo) leva a mesma borda. Nada de moldura de ação dentro de moldura de
  ação, nem o mesmo título repetido (a linha aberta já é o título do bloco; o nome acessível "Editando série N, tipo"
  fica para o leitor de tela). O tingido é 8% e não o `acaoSuave` (13%) porque com a marca amarela como cor de ação nos
  temas escuros o contorno dos campos ficava abaixo de 3:1 (`treinador/treino/blocoAberto.contraste.test.ts`). A dieta já
  seguia a regra nas opções e nos alimentos (conferido no código em 19/11: opção é o painel da aba, sem caixa, alimento é
  faixa `superficie2` sem cor de ação).
- **Publicar (11/11):** o botão diz o que publica ("Publicar treino", "Publicar dieta", "Publicar mobilidade",
  "Publicar alterações da pasta", "Publicar questionário", "Publicar anamnese", "Publicar perguntas") e só é o
  principal quando há o que publicar.
- **Exceção da P5 no Planejamento (11/11, segundo guia, pág. 8):** busca, "Organizar coleções" e "Nova …" (primário)
  ficam numa fileira só, acima das coleções, e não na faixa do cartão.
- **Lista compacta de coleções e categorias (24/11):** "Organizar coleções" (`treinador/planejamento/FolhaColecoes`) e "Organizar categorias" da Vitrine (`treinador/vitrine/FolhaCategorias`) usam a mesma forma: folha em `LARGURA_FOLHA`, texto explicativo e o bloco "Nova …" fixos na `faixa` (só a lista rola); campo + "Criar …" (`acao`) na mesma linha, botão sempre habilitado (vazio = erro no campo, Enter cria); `ListaDeLinhas divisorias` com nome + contagem (plural real: "12 modelos", "1 modelo", "Nenhum modelo"; a das coleções soma todos os tipos, porque a exclusão solta todos) e "Renomear" (`secundario`) + "Excluir" (`perigoTexto`); renomear é inline (campo preenchido e focado, Salvar/Cancelar, Enter salva, Esc cancela sem fechar a folha); excluir abre painel de confirmação que diz para onde vão os itens ("Os 12 modelos continuam no Planejamento, em Sem coleção."; "Nenhum modelo será afetado."); estado vazio "Nenhuma coleção ainda.". **O botão "Renomear" usa `secundario` normal: o `Botao` não tem variante de tamanho e o alvo mínimo é 44 px.** Nome repetido (sem acento, caixa nem espaços sobrando) é regra só do app (`erroDoNomeDaColecao`); a API de coleções não tem UNIQUE em `pasta_modelo.nome`. **Categorias do Financeiro (30/12, `treinador/financeiro/FolhaDeCategorias`):** a mesma forma, com `Abas` por grupo no topo da `faixa` (contagem só das ativas), o uso do mês nos metadados, a linha que abre o Extrato, "Criar" no grupo da aba e, no lugar de excluir, "Arquivar categoria" no ⋯ com "Desfazer" no aviso; arquivadas numa seção recolhida no fim de cada aba. A lista guarda a altura da maior aba vista, para as abas não saírem do lugar ao trocar.
- **Botões de perigo, o que mudou em 26/11 (a regra de cor está na linha `Botao` de 4.4):** o "Sair sem salvar" da guarda (`ui/GuardaDeSaida`, `PainelConfirmacao perigo`) e o resto dos destrutivos passam a ser tonais **em repouso** (fundo `perigoSuave`, contorno a 70%, rótulo `perigo`), não só ao passar o mouse; "N problemas para publicar · ir ao primeiro" (`TopoPlano`) é `secundario` (é um atalho, não uma ação destrutiva); "Apagar dados do Pix" (`CartaoFormasDeRecebimento`) é `perigo`, sem o deslocamento que tinha antes. "Remover vídeo", "Remover imagem" e "Tirar da biblioteca" também (seção "Editar exercício" em 4.6). Ficam fora do `Botao`: o item de perigo do menu ⋯ (`ItemDeLista perigo`, texto vermelho) e a lixeira de linha densa (`IconeBotao` com nome acessível). `perigoTexto` é o nome antigo e desenha igual: código novo usa `perigo`.
- **Aviso de rodapé (`useAviso`):** o tom de atenção é para o aviso que não é erro, como "o navegador bloqueou a nova
  aba" ou "a mensagem foi preparada, mas não foi registrada". O vermelho fica para o que falhou.
- **Marca parecida com um status:** a marca padrão `#C62828` é o mesmo vermelho do `perigoFundo` do escuro e, com o
  `perigo` de 17/11, também a Magenta `#BE185D` avisa na Marca (`avisoDeMarcaPertoDeStatus`). Por isso o erro e o botão
  destrutivo se distinguem pela forma, com ícone, texto, contorno e fundo `tingido` do `Alerta`, e nunca só pelo tom.

---

**Cor do perfil da Comunidade (10/11/2026, escolha do Gustavo):** o aluno escolhe uma entre AZUL, ROXO (VIOLETA), ROSA (MAGENTA), LARANJA, TERRA e OLIVA (`dominio/perfilDaComunidade.ts`, `CORES_DO_PERFIL`). O laranja é o único token novo e mora numa paleta irmã, `PALETA_SO_DO_PERFIL` em `tema/tokens.ts` (claro `#D15700`, escuro `#FF7A1A`; `corDoTomDoPerfil`, tipo `TomDoPerfil`), e **não** na `PALETA_DA_AGENDA`, porque o tipo da agenda espelha o enum da API e a V043. No tema claro o laranja tem 3,23:1 como pior caso (4,14:1 sobre o branco): só serve de anel, amostra, ícone e borda, **nunca de texto**; no escuro passa de 5,3:1. A cor do colega pinta só marcador, nunca o texto, e a moldura tem forma própria (fina, dupla, tracejada, grossa), então nada depende só da cor. VERDE usa OLIVA (`shortcut:` no mapeamento), porque o único verde dos tokens é o `sucesso`, de status.

**Financeiro sem azul nem roxo (25/11).** No Financeiro não há `informacao` nem `conquista`: recebido `sucesso`, a receber e vencendo `atencao`, em atraso e saída `perigo`, entrada avulsa em verde mais claro (`corDaEntradaAvulsa`); receita recorrente, previsto, resultado e contagens são neutros. Gráfico de barras de dinheiro (`GraficoBarras`): recebido em barra cheia verde (`sucesso`) e previsto em barra vazada com contorno tracejado neutro (`textoSuave`), com a legenda repetindo o desenho e o texto, nunca só cor. No Início, "Recebido e lançamentos" começa no primeiro mês com valor (mínimo de 3 meses) e a rosca dos alunos usa graduação de cinza, sem cor de situação.

**Aluno (25/11; calendário do mês desde 18/12).** Dias de treino (`aluno/MapaDeTreinos` sobre a peça `ui/MesEmGrade`, também usada na Agenda do Início do treinador; o calendário do mês no lugar do mapa anual): verde de treino feito (`sucesso`), não a cor da marca, e nunca só a cor: "Fiz tudo" = fundo verde com ✓ e o número em `textoSobre(sucesso)`, "Fiz em parte" = contorno verde com ◐, sem treino = só o número, hoje = anel em `texto`, futuro = número em `textoSuave` sem toque, dia previsto no plano = ponto embaixo do número; dia tocado = `sobre` + contorno `bordaCampo` (como o `ui/Calendario`); `aluno/coresDoMapa`. Orientações do treinador: nasce recolhido com o objetivo à vista; as seções são recolhíveis (`dominio/secoesDasOrientacoes`). Com o menu lateral (largura ≥ `LARGURA_MENU_LATERAL`, também no trilho e no recolhido) a marca fica só no menu; o topo do Início mostra "Olá", a data e a foto; no celular a marca continua no topo.

### 4.6 Padrões de composição (proposta de 10/11/2026)

Plano e passos: `docs/planos/composicao-visual.md`. A regra: **a mesma função tem o mesmo alinhamento, espaçamento,
hierarquia e comportamento em qualquer tela.** O que muda de uma tela para outra é uma **variante nomeada** aqui
(por tarefa ou por dispositivo), nunca uma margem solta. Problema comum se corrige na peça de `ui/`, não em cada tela.

**Como ler o status de cada padrão**

| Marca | Significa |
| --- | --- |
| **Peça existe** | A peça compartilhada existe e foi **lida no código** em 10/11/2026 (não foi conferida na tela). |
| **Proposto** | A regra ainda não existe em código: é decisão a aprovar e implementar. |
| **Verificado** | Conferido na tela renderizada em 390 e 1280 px, nos 4 temas, com o e2e ou a conferência citada em `docs/planos/composicao-visual.md` (sem capturas salvas: decisão do Gustavo, 10/11). Na peça compartilhada só o intervalo de datas do P2 está verificado (23/11, com o escopo citado nele); P2 e P3 têm outras partes "Verificado só em" uma tela, com a tela, as larguras e os temas citados. |

Cada padrão só sobe de "Proposto" para "Verificado" depois da captura; quem implementar atualiza esta tabela e o plano.
A seção "Observado no código" de cada padrão são **hipóteses de causa** achadas na leitura, a confirmar na tela.

#### P1. Modal: cabeçalho, corpo rolável e rodapé de ações

- **Quando usar:** formulário, escolha ou detalhe por cima da tela (`Folha`); pergunta curta de sim ou não
  (`PainelConfirmacao`).
- **Estrutura:** cabeçalho fixo (faixa `superficie3`, título, X) · corpo que rola sozinho · rodapé fixo com as ações,
  sempre visível. O rodapé tem uma ação principal à direita (a última na ordem de leitura) e as secundárias à esquerda
  dela; "Cancelar" nunca é o principal. O motivo de uma ação indisponível aparece **uma vez**, no padrão P5.
- **Peça:** `Folha` (`topo`, `faixa`, `area`, `conteudo`, `rodape`), `PainelConfirmacao`, `LinhaDeAcoes`.
- **Larguras (variantes):** confirmação 480 · editor ou prévia com mídia `LARGURA_EDITOR`. A largura vem da tarefa, não do
  conteúdo que sobrou. **Duas larguras de família (24/11, decisão do Gustavo):** **pequena** (`LARGURA_FOLHA`, 600) para
  formulário simples (convite, confirmação) e **média** (`LARGURA_FOLHA_LARGA`, 800; é a mesma peça, o nome é de 23/11) para
  escolha entre opções, resultado e editores com lista (Nova importação, resultado da planilha completa, Editar alimento). Na mesma família, as telas usam a mesma constante, nunca o número fixo em cada tela. A
  `Folha`, no PC, tem sempre a altura do conteúdo até 90% da janela (25/11), com ou sem `largura`, inclusive a de detalhe "No centro"; só o corpo rola, com cabeçalho e rodapé fixos; o painel lateral e a `telaCheiaNoCelular` mantêm a altura da janela; o painel lateral aceita `largura` (22/12: o "Ver treino" usa 560). A prop `alturaDoConteudo` ficou sem efeito (a Nova importação e o resultado da planilha completa ainda a passam; sai numa próxima limpeza). Na folha centralizada no PC, quando o status ou o erro do rodapé aparece, some ou cresce, a folha cresce ou encolhe só para cima (`ui/ancoraDoRodape.ts`, medido antes da pintura): a ação do rodapé não sai do lugar (P4); o que o corpo muda continua centralizado e, no teto de 90%, quem cede é o corpo. O formulário da Vitrine (Novo/Editar item) usa cartões de seção com título (Item, Preço, Onde comprar, Visibilidade), como Editar alimento e Editar exercício. Campos de formulário na
  folha ocupam a largura toda dela, alinhados com os demais (nada de `maxWidth` que deixe uma área vazia reservada à
  direita: foi o "bloco vazio" do Editar perfil). Mais 900 px para a matriz de
  permissões (`EditorDePerfil`, constante da tela). `Folha telaCheiaNoCelular` (opcional; o editor de perfil e o "Editar membro" usam) ocupa
  a tela inteira no celular; as outras folhas continuam na largura com o rodapé embaixo.
- **Modal do interessado** (14/12, `treinador/interessados/FolhaDaInscricao`; plano `docs/planos/interessado-modal-largo-14-12.md`):
  `Folha` de `LARGURA_DO_MODAL_DO_INTERESSADO` (1100 px) e `telaCheiaNoCelular`. No cabeçalho o nome, "Inscrição em …",
  os selos (etapa e "Pagamento confirmado · manual") e Encerrar (`perigo`) / Reabrir / Aprovar aluno (principal, à direita),
  pelo `acaoNoTopo`; no celular os selos descem para a 1ª linha do corpo e as decisões ficam no rodapé fixo. Corpo (22/12,
  `docs/planos/interessados-crm-v2-21-12.md`): faixa âmbar de duplicidade com as ações na mesma linha e três abas (`ui/Abas`):
  Atendimento (barra de etapas, em que tocar escolhe a etapa do Andamento e só o "Salvar andamento" grava; Contato, Andamento,
  Retornos e notas), Inscrição, e Proposta e histórico. Cada aba tem duas colunas a partir de 1000 px de corpo, o último cartão
  de cada uma esticado até a base. As frases
  explicativas ficam no ⓘ do título de cada cartão (`DicaDeTexto`; com duas ideias, a prop `itens` desenha a `ListaComIcones`
  no balão); o motivo do botão apagado vai na `DicaDoBotao`. Contato (15/12): uma `LinhaDeDado` por contato no molde das
  Redes sociais da ficha (glifo, valor numa linha só cortado com reticências e inteiro no `title`, "Abrir" e "Copiar" em
  `IconeBotao` à direita) e "Responder com modelo" sozinho
  embaixo; a "Nova nota" é um `CampoQueCresce` de 3 linhas na largura toda, com o "Acrescentar nota" embaixo à direita e
  Ctrl+Enter (web).
- **Modal da cobrança** (D18 das Cobranças, 14/12, `treinador/financeiro/ModalDaCobranca`; substituiu a `FolhaDaCobranca` e o
  painel fixo de 480 px da ultralarga, apagados): uma `Folha` "Cobrança · <aluno>" de `LARGURA_DO_MODAL_DA_COBRANCA` (760 px)
  centralizada no PC em toda faixa, sem seguir "Detalhes abrem", e `telaCheiaNoCelular`; ← → e os botões do topo andam pela
  lista à vista, só o corpo remonta, o foco vai ao título a cada cobrança e volta a quem abriu ao fechar. O corpo
  (`DetalheDaCobranca`) tem a barra de ações (principal, **Cobrar**, Mudar vencimento e ⋯), a `LinhaDoTempoDaCobranca`
  deitada (em pé quando não cabe) e os blocos em duas colunas quando cabem.
- **Modal da automação** (23/12, `treinador/automacoes/FolhaDaRegra`): `Folha` de `LARGURA_EDITOR` e `telaCheiaNoCelular`, em duas
  etapas: os modelos em cartões (`ItemDeLista`, dois por linha; o último ímpar na linha toda) e o formulário. A prévia e o resumo
  ficam no `aoLado` da folha (40%), fora da rolagem, e a tela desenhada cresce até a base; no celular a prévia vem logo abaixo do
  campo Mensagem e o resumo fecha o formulário. O complemento do evento e a lista do público têm lugar reservado: trocar a escolha
  não muda o tamanho da janela, sem medir altura.
- **Responsivo:** no PC a folha é uma caixa centrada com a largura da variante; no celular ocupa a largura e o rodapé
  fica colado embaixo, com os botões em coluna, o principal em cima, `cheio`.
- **Conferência visual:** o rodapé está sempre visível sem rolar a página; as ações ficam na mesma borda em todas as
  folhas equivalentes; nenhum espaço vazio entre o último campo e o rodapé que não seja do corpo rolável; o X, o Esc e
  o voltar fecham.
- **Status:** `Folha` e `PainelConfirmacao` = **Peça existe**. Regra de ordem das ações, rodapé com `LinhaDeAcoes` e
  largura por variante = **Proposto**.
- **Observado no código:** o rodapé da `Folha` usa `flex-end` com quebra própria (`flexWrap`), enquanto o do
  `PainelConfirmacao` usa a sua e põe o motivo à direita; as duas não passam pela `LinhaDeAcoes`. Hipótese: as ações
  mudam de lugar conforme a peça.

#### P2. Formulário e barra de filtros, incluindo intervalo de datas

- **Quando usar:** formulário de cadastro ou edição (`Campo`, `CamposEmLinha`); filtro de lista (`BarraDeFiltros`).
- **Estrutura do formulário:** rótulo em cima, campo, ajuda ou erro embaixo (`Campo`); campos relacionados na mesma
  linha por `CamposEmLinha` e **sempre com o mesmo número de colunas** num mesmo formulário. O erro fica junto do campo.
- **Estrutura do intervalo de datas (`ui/CamposEmLinha.ParDeDatas`, 23/11):** dois `CampoData` (início e fim) no
  `ParDeDatas`, que é uma `CamposEmLinha` com a largura mínima da variante: mesma largura e mesmo topo, o erro de um
  fica embaixo dele sem desalinhar o outro, e a faixa vem de `dominio/datasValidas`. Duas variantes nomeadas:
  **`formulario`** (padrão; 190 px por data): lado a lado na folha do PC, empilhados no celular (rótulos à vista
  "Início"/"Fim", com "(opcional)" quando é); **`filtro`** (150 px por data, `treinador/SeletoresDeFiltro.CamposDePeriodo`):
  lado a lado também no celular, um rótulo de grupo à vista ("Entrada") e os rótulos "De" e "Até" também à vista em
  cada data (24/11, decisão do Gustavo; WCAG 3.3.2). **Regra nas duas variantes: todo campo de data tem rótulo visível (no `filtro`, "De"/"Até" em peso normal e `textoSuave`, para o rótulo do grupo mandar),
  nunca só o nome para o leitor de tela.** Quando há vários períodos no mesmo painel (`nomeUnico`: Cobranças e
  Interessados), o nome para o leitor de tela é "De (Entrada)" e "Até (Entrada)", que começa pelo texto visível. Nos
  dois, empilham só quando a largura não dá duas datas (texto grande, cartão estreito).
- **Estrutura da barra de filtros:** busca · "Filtros" com contagem · etiquetas "Filtrando" (✕ por filtro) · "Limpar
  filtros". Os seletores só existem no painel lateral abaixo, no PC e no celular: não há cartão "Filtros avançados" na
  página nem folha "Filtros" com efeito na hora (exceção de 28/11: o painel ao lado da lista do Escolher exercício a partir de 1440 de janela, 4.10).
- **Painel lateral de filtros (12 e 13/11, `docs/planos/filtros-laterais.md`; é o único modo de filtrar):**
  `BarraDeFiltros` com o título "Filtros de <assunto>". O botão abre um diálogo
  (`role=dialog` com o título como nome, `aria-haspopup`) pela `Folha lateral`: no PC encosta à direita, 460 px
  (`LARGURA_PAINEL_LATERAL`), altura da janela, borda esquerda em `divisor`, sem sombra; entra deslizando da direita em
  180 ms (`withTiming`, saída suave) com o véu clareando junto, e nasce no lugar com movimento reduzido (do sistema ou do
  app); a saída é imediata e o foco volta ao botão "Filtros". No celular é a folha de baixo na largura toda, sem animação nova. Cabeçalho fixo com o X, corpo rolável em uma coluna com grupos
  `GrupoDoPainel` (só o divisor de 1 px entre grupos, sem título nem cartão, desde a regra única de 28/11), rodapé fixo
  `Limpar filtros` (fantasma, só texto) · `Cancelar` · `Mostrar N <itens>` (o único primário; regra única abaixo). Rascunho copiado do aplicado ao abrir; X, Esc, fundo, Cancelar e o voltar
  descartam; Aplicar confere os campos (`useProblemaNoPainel` + `dominio/painelDeFiltros`): com erro, o painel fica, a
  frase vai ao rodapé, cada erro fica no campo e o foco vai ao primeiro marcado. Lista suspensa e calendário abrem
  acima do painel e o Esc fecha primeiro a camada de cima. A página atrás fica inerte e a tabela não muda de largura.
  As escolhas só valem em "Aplicar filtros"; a etiqueta ✕ da página tira o filtro na hora.
  - **Regra única dos painéis de filtro (Gustavo, 28/11; vale para todo painel, lateral ou etapa de folha):**
    - **Um rótulo por filtro.** O grupo não tem título visível (saíram "IDENTIFICAÇÃO", "SITUAÇÃO", "DATAS" em caixa alta, que
      repetiam o rótulo) nem vira grupo para o leitor de tela; a ordem Identificação · Situação · Datas · Outros continua,
      separada pelo divisor.
    - **Vários valores = chips de seleção múltipla** (`ui/ChipsDeFiltro.ChipsMultiplos`, botões de alternar com `aria-pressed`, regra 17): sem chip "Todos"
      (nada marcado = todos). O escolhido tem fundo tonal da cor de ação (`acaoSuave`, contorno a 35% da ação, cheio com o
      mouse em cima), rótulo e ✓ em `acao`, em semibold; é a exceção tonal da 4.1 estendida aos chips de filtro (o ✓ e o peso
      dizem a escolha sem depender da cor). Valor com cor de situação ou de categoria leva a bolinha (`tom`/`cor`; Concluída
      verde, Concluída com erros âmbar, Falhou vermelho; Paga verde, A vencer e Contestada âmbar, Vencida vermelha).
    - **Um valor entre 2 e 3 opções curtas (até 16 caracteres) = segmento** na largura toda (`Escolha segmentosIguais`, que
      nunca quebra a linha), com a opção "Todos" à vista. Mais opções, texto longo ou bolinha = **chips de uma escolha**
      (`ChipsDeUmaOpcao`, grupo de rádio da APG, o mesmo desenho dos múltiplos), sem chip "Todos": tocar no escolhido o
      desmarca. Acima de oito opções, a folha com busca (`EscolhaEmFolha`). Quem decide é `treinador/SeletoresDeFiltro.UmaOpcao`.
    - **Exceção (lista longa ou do cadastro):** pessoa, ação, responsável, tags, perfil, categoria de lançamento e grupo
      muscular seguem na `SelecaoMultiplaSuspensa` com busca: dezenas ou centenas de opções em chips não têm busca.
    - **Datas:** "De" e "Até" (`CamposDePeriodo`) e, embaixo, os atalhos **Hoje · 7 dias · 30 dias ·
      Este mês · Mês passado** (`dominio/atalhosDePeriodo`, hoje de Brasília; 7 e 30 dias terminam hoje e contam hoje; os dois
      meses são o mês inteiro, do dia 1 ao último). Regra 17 do Gustavo (28/11): atalho que preenche campo é botão comum
      (`Botao secundario pequeno`, alvo de 44, sem `aria-pressed`, sem ✓ e sem estado de escolhido; o valor mora nos campos):
      tocar preenche De e Até e leva o foco ao De. Com limite de dias (Atualizações) o atalho mais longo não aparece. Nome
      acessível "7 dias (<rótulo>)", no grupo "Atalhos de <rótulo>".
    - **Rodapé:** "Limpar filtros" (texto), "Cancelar" e "Mostrar N <itens>" (`resultado` da `BarraDeFiltros` e da
      `useEtapaDeFiltros`; `dominio/atalhosDePeriodo.rotuloDeMostrar`: "Mostrar 1 importação", "Mostrar 12 importações").
      Lista no aparelho conta na hora (`contar`); lista do servidor pede a página 0 com o rascunho (`buscar`, o `total`) depois
      de 300 ms parado, descarta a resposta de um rascunho velho e, com o rascunho igual ao aplicado, usa o total da tela sem
      pedir. Sem número ainda (ou se a contagem falhar), "Mostrar importações". O Mostrar nunca espera a contagem.
    - **Painéis na regra (28/11):** Importação, Auditoria, Alunos, Financeiro › Cobranças e Movimentações, Interessados,
      Atualizações, Equipe › Membros, Questionários e Pastas da ficha (com "Mostrar N"; na Auditoria os seis atalhos da barra,
      Tudo · Sem logins · Alunos · Planos · Financeiro · Equipe, são chips de uma escolha com "Tudo" à vista, sem segmento, e
      Pessoa e Ação seguem na lista com busca, a exceção acima); Agenda (situações em chips, rodapé
      ainda "Aplicar filtros": o calendário não tem contagem simples). **Só em parte** (perderam o título de grupo e, onde há
      datas, ganharam os atalhos, mas o rodapé segue "Aplicar filtros" e a escolha segue a antiga): Biblioteca (abas e
      Exercícios, que já tinha "Mostrar N exercícios"), Catálogo, Mural e Vídeos (`Escolha chips` com o chip "Todas" e a
      seleção neutra), Registros e Progresso da ficha. Na Importação, Destino e Situação são chips de várias
      escolhas, enviados repetidos a `GET /importacoes` (`?destino=alunos&destino=pesos`).
  - **Variantes nomeadas:** (1) com grupos `GrupoDoPainel` (Identificação, Situação, Datas, Outros, nesta ordem; grupo
    sem seletor não aparece); (2) sem grupo: as abas
    da Biblioteca (`BarraDaBiblioteca`: busca mais os seletores da aba, direto no corpo; sem nada a filtrar fica só a
    busca); a categoria dos vídeos e o tipo do mural usam um grupo Identificação com um seletor só (fica como está).
  - **Dois "Limpar filtros", escopos diferentes:** o do rodapé do painel limpa só o rascunho (a busca fica) e ainda
    pede o Aplicar; o da página (`Botao` depois das etiquetas, o "link das etiquetas") e a ação do estado vazio limpam os
    filtros aplicados de uma vez e nunca a busca ("Limpar busca" é outra ação do vazio). Nomes acessíveis conferidos no
    código em 13/11: o da página chama-se "Limpar filtros aplicados" (o nome acessível precisa conter o texto
    visível, WCAG 2.5.3, mas o texto visível continua "Limpar filtros"); o do rodapé do painel e o do estado vazio
    seguem "Limpar filtros"; a etiqueta, "Tirar filtro: <texto>". Enquanto uma aplicação está a caminho, o toque em
    "Filtros" é ignorado (alguns milissegundos, o voltar do histórico).
  - **Ao cruzar a largura (PC ↔ celular, 768 px do menu lateral; 960 px de conteúdo da lateral da Agenda):** o painel
    aberto e o rascunho sobrevivem, porque a barra e a tela são montadas uma vez e só o layout muda (a `Navegacao` mantém a
    tela no mesmo lugar da árvore nas duas formas; a Agenda, a coluna principal). Quem cria uma casca ou tela com duas
    formas de layout não pode pôr a barra (nem o `Slot`) em dois ramos da árvore. A gravação atrasada do Aplicar é
    descartada se a tela já saiu (saída confirmada de um editor com a guarda do voltar ativa).
  - **Seleção em lote (Cobranças e Alunos, D9):** aplicar filtro diferente que limpa o lote avisa quantos saíram
    (`selecaoDepoisDosFiltros`, `dominio/painelDeFiltros.ts`); a busca que limpa o lote também avisa, em Cobranças com o
    número e em Alunos sem número ("A seleção de alunos foi limpa porque a lista mudou."); sem nada marcado não avisa;
    Aplicar sem mudar nada mantém.
  - **Filtros de exercícios (27/11):** folha lateral "Filtros de exercícios" com largura `LARGURA_FOLHA_LARGA`; grupos musculares parecidos ficam agrupados numa linha só, com ⓘ para as variações (`dominio/gruposMusculares`); contagem por modalidade; busca no grupo. "Organizar grupos musculares" fica no ⋯ da aba Exercícios da Biblioteca.
  - **Faixa de contexto (Cobranças):** o aluno de "Ver no Financeiro" é contexto obrigatório, não filtro: aparece numa
    faixa neutra acima da barra ("Cobranças de" + o nome) e como leitura no grupo Identificação, não vira etiqueta nem
    entra no contador; os dois "Limpar filtros" o mantêm e só "Ver cobranças de todos os alunos", na faixa, o tira. O
    mesmo vale para o que chega pelo endereço e não é filtro do painel (`?retornos=` e etapas dos Interessados).
  - **Filtro de cartão (13/11, passo 7A):** quando o filtro mexe só num cartão de uma tela com vários (ficha do aluno:
    Pastas, Registros e cargas da pasta; Histórico do aluno: Registros), cada cartão tem a sua `BarraDeFiltros` com o
    título do cartão ("Filtros de pastas", "Filtros de registros"), as suas etiquetas e o seu contador. O aluno e a pasta
    são contexto: leitura (`CampoLeitura`) no grupo Identificação, sem etiqueta nem contador. Estado local da tela. Os
    Registros da pasta não abrem painel por cima (15/11): são etapa da própria folha da pasta (item seguinte); o corpo
    da pasta fica escondido sem desmontar e, ao voltar, a pasta reaparece na mesma rolagem com o foco em "Filtros".
  - **Etapa dentro da folha (13/11, passo 7A; no Escolher exercício, só abaixo de 1024 de janela desde 28/11, 4.10):** o filtro de uma folha de escolher (Escolher exercício no editor de
    treino; Escolher exercícios do Progresso) e o dos Registros e cargas da folha da pasta ("Filtros de registros")
    não empilham um painel: "Filtros" (`BarraDeFiltros naFolha`) troca o título,
    o corpo e o rodapé da mesma folha pelos da etapa (`ui/EtapaDeFiltros`; "Filtros de exercícios", "Filtros de
    progresso"). O rodapé é o mesmo do painel e o rascunho segue as mesmas regras. O X, o Esc, o fundo, o Cancelar e o
    voltar retornam à lista sem fechar a folha. A busca e as marcações ficam como estavam. O foco vai ao primeiro controle
    da etapa e, na volta, ao botão "Filtros". Seleção (D9): no editor, aplicar outro grupo tira o que não é dele e avisa
    quantos saíram no status do rodapé (`selecaoDepoisDoGrupo`). No Progresso o grupo só muda a lista e as marcações
    ficam; por isso o "Limpar" da `SelecaoMultipla` tira só as marcações das opções à vista (o que o grupo ou a busca
    esconde continua marcado, como diz a contagem "N de M marcados").
  - **Folha movida no PC:** a folha centralizada pode ser arrastada pela alça; ao ficar abaixo de 768 px (a tela segue
    montada) o deslocamento zera e ela volta à posição de folha de baixo, sem levar o arrasto para o celular.
  - **Divergência com o guia de 11/11 (pág. 7):** o guia pedia os atalhos com contagem Todos / Para revisar / Atrasados
    na lista de Alunos; eles viraram as opções "Para revisar" e "Atrasada" do filtro Atualização, no painel (um modo só
    de filtrar; a contagem por atalho saiu junto). Decisão do plano `filtros-laterais.md`, passo 4.
  - **Exceção ao "um modo só de filtrar" (convite em lote, pedido do Gustavo, 28/11):** na lista de Alunos o atalho
    "Sem acesso ao app" fica fora do painel, logo depois do botão "Filtros" (`depois` da `BarraDeFiltros`): botão
    `secundario` comum, sem estado de escolhido, que aplica o filtro Acesso = Sem acesso mantendo os outros; quando o Acesso
    já é só "Sem acesso", some. O filtro em si continua no painel e vira etiqueta como os demais (`docs/planos/convite-em-lote.md`).
- **Peça:** `Campo`, `CamposEmLinha`, `ParDeDatas`, `CampoData`, `CampoSenha`, `BarraDeFiltros`, `ChipsMultiplos` e `ChipsDeUmaOpcao` (`ui/ChipsDeFiltro`), `SelecaoMultiplaSuspensa`, `EscolhaEmFolha`.
- **`BarraDeFiltros` `antes` e `depois`** (23/11, Agenda): `antes` é o que fica à esquerda na linha do botão "Filtros",
  ocupando o que sobra (Hoje, setas e período do calendário); `depois` vem logo depois do botão (o segmento da visão). Uma
  barra só acima da grade; as etiquetas "Filtrando" continuam embaixo da linha inteira.
- **Senha:** `CampoSenha` tem o olho como botão de alternar (WAI-ARIA APG): o nome fixo "Mostrar senha" e o estado em
  `aria-pressed` na web e em `checked` no celular, nunca o nome que troca junto com o estado (10/11, `e2e/entrada-por-publico.spec.ts`).
- **Responsivo:** a partir de `LARGURA_TABELA` os campos relacionados ficam em linha; abaixo disso, uma coluna.
- **Conferência visual:** os campos de uma linha têm a mesma altura e a base alinhada (com e sem mensagem de erro em
  um deles); intervalo de datas: os dois campos têm o mesmo tamanho; a linha de filtros não deixa buraco quando um
  seletor some por permissão.
- **Status:** `Campo`, `CamposEmLinha`, `CampoData` e `BarraDeFiltros` = **Peça existe**. Intervalo de datas como par
  padrão e o alinhamento com erro em só um campo = **Verificado na peça compartilhada** (`ParDeDatas` e
  `CamposDePeriodo`, passos 5 e 6, 23/11; Chromium, só web, API simulada, sem capturas), por posição e tamanho
  (as duas caixas com o mesmo tamanho e pelo menos 44 px; lado a lado com o mesmo topo ou empilhadas com a mesma borda
  conforme a variante; "31/12/2026" sem corte; erro num campo só sem desalinhar; ação do rodapé à vista e sem nada por
  cima; página sem rolagem lateral), em 390 e 1280 px nos temas Claro, Escuro, Areia e Claro com contraste alto:
  variante `filtro` na Auditoria (`app/e2e/composicao-visual-pares-de-data.spec.ts`) e nos Interessados, Kanban e Lista,
  também em 768 e 1920 px no claro e no escuro, com o calendário dentro da janela (`app/e2e/interessados-composicao.spec.ts`,
  agora sobre a peça compartilhada); variante `formulario` nas folhas Copiar pasta para outro aluno, Copiar para outro
  aluno (plano), Aplicar modelo ao aluno e Registrar outra data do ciclo (aluna) (`composicao-visual-pares-de-data.spec.ts`).
  **Só estrutura migrada, posição não conferida por e2e:** Atualizações e Importação (filtro) e Nova pasta e Cuidado de saúde
  (formulário), com os e2e funcionais delas verdes (`filtros-laterais-fase-b`/`-c`, `filtros-nas-listas`,
  `pasta-periodo`, `datas-validas`); Replicar/Duplicar plano e as datas da Configuração do plano não têm e2e que as
  abra (só typecheck e jest). **Não
  conferido:** app nativo (Android e iOS), leitor de tela e texto grande. O par do financeiro passou ao
  `CamposDePeriodo` em 24/11 (o `FiltrosEmGrade` saiu).
  Painel lateral = **Verificado em** (Chromium, só web, API simulada; capturas fora do repositório):
  Financeiro › Cobranças e Biblioteca › Exercícios/Alimentos (12/11): 390, 1024, 1280, 1440 e 1920 px no escuro (topo,
  fim, calendário perto do rodapé), menu recolhido, e em 390 e 1280 px nos temas Claro, Areia, Lavanda, Céu, Rosa,
  alto contraste (escuro e claro), bordas reforçadas e texto grande, com a lista de Situação aberta
  (`app/e2e/filtros-laterais.spec.ts`); Cobranças com o aluno de contexto e com período incompleto em 390 e 1280 px,
  escuro e claro. Lançamentos, Alunos, Atualizações, Interessados, Auditoria e Equipe (13/11,
  `filtros-laterais-fase-b.spec.ts`): 390 e 1280 px no escuro e, em Alunos, Lançamentos, Auditoria e Interessados, também
  1280 e 1920 px no claro. Agenda, Comunidade (vídeos e mural), questionários, Importação e Biblioteca › Importar, Outros e
  Suplementos (13/11, `filtros-laterais-fase-c.spec.ts`): 390 e 1280 px no escuro e, em Agenda, Importação e vídeos, também
  1280 e 1920 px no claro. **Não conferido:** os temas Areia e alto contraste fora das telas da fase 1, o leitor de
  tela e o app nativo (Android e iOS).
- **Observado no código (antes do painel lateral; no painel os campos ficam numa coluna):** a `BarraDeFiltros`
  posicionava seletores em grade com `columnGap` e `rowGap`, mas não define nada para o par de datas. Em 10/11 o par
  `treinador/SeletoresDeFiltro.CamposDePeriodo` empilhava De e Até até em 1280 px (base de 280 px por célula) e tinha
  dois níveis de rótulo (grupo mais "De"/"Até"); em 23/11 a base já era 150 px e sobravam os dois níveis e uma linha
  própria fora da `CamposEmLinha`. Corrigido no passo 6: Atualizações, Auditoria, Importação e Interessados usam o
  `CamposDePeriodo` sobre o `ParDeDatas`; Cobranças e Lançamentos passaram ao mesmo `CamposDePeriodo` em 24/11 (o `financeiro/FiltrosEmGrade` saiu).
  A caixa do `SelecaoMultiplaSuspensa` (rótulo dentro, 52 px) e a do `Campo`/`CampoData` (rótulo em cima, 44 px) têm
  alturas e idiomas de rótulo diferentes: na mesma linha a base não fecha; por isso os Interessados usam duas linhas.
- **Variante do par de datas com atalho** (24/11; refeita em 26/11; folha de cuidado de saúde desde 30/12): "Usar hoje" deixou de ser um `Botao secundario` entre as duas datas e é um **link pequeno sublinhado sob cada campo** (`UsarHoje`: botão com alvo de 44, texto em `texto`, fundo `sobre` no hover, nome acessível "Usar hoje no Início"/"Usar hoje no Fim"; "hoje" é o de Brasília). Início e Fim ficam em duas colunas iguais (empilhadas na folha estreita). O **Fim só aparece com a situação "Resolvido"** (ou quando o registro já tem um fim). Chips de atalho que preenchem um campo de texto livre ficam logo abaixo dele, em `Escolha` sem rótulo visível (nome acessível próprio, que não repete o do campo), e o campo continua editável.
- **Região, lado e nível em grade (26/11; folha de cuidado de saúde desde 30/12):** a região (lesão e dor) é uma grade de **11** opções, 3 por linha (Ombro, Cotovelo, Punho, Cervical, Torácica, Lombar, Quadril, Joelho, Tornozelo, Pé e "Outra"; `dominio/cuidados`), com a última linha esticada até a borda, sem buraco; o lado (Direito · Esquerdo · Ambos) e o nível (Não usar · Com cuidado · Só informar) usam a mesma `GradeDoCuidado`. É um radiogroup com setas (o primitivo do `Escolha`), com a opção marcada em tonal da cor de ação com ✓ (a exceção registrada na 4.1). "Outra" abre o campo "Qual região?" (com o foco); Cervical, Torácica e Lombar não têm lado (a escolha some). O rótulo da opção quebra linha em vez de cortar. Sem região, o Salvar apagado diz "Escolha a região do corpo".

#### P3. Seleção de opções e lista de ações

- **Quando usar:** até 8 opções: `Escolha` (botões lado a lado) ou `GradeDeOpcoes` com `OpcaoCartao` quando cada opção
  tem descrição ou amostra. Mais de 8: `EscolhaEmFolha`. Várias marcadas: `SelecaoMultiplaSuspensa`. Registros com
  ações: `LinhaDaLista` dentro de `ListaDeLinhas`; atalhos e itens de ação: `ItemDeLista`.
- **Estrutura:** a opção escolhida é neutra (`sobre` + `bordaCampo`, 11/11; `superficie3` até 17/11), com ✓ (exceção em grade com cor de ação tonal: 4.1, 26/11; chips de data do aluno: 4.1, 04/12); motivo de opção desabilitada fica sob o
  grupo (P5); as ações de uma linha ficam **à direita**, a principal da linha só uma.
- **Peça:** `Escolha` (`distribuida` para dividir a largura, `compacta` para caber em duas fileiras no celular),
  `GradeDeOpcoes` (colunas pela largura medida, sem buraco; abaixo), `OpcaoCartao` (`disposicao` `linha` ou `coluna`, a
  amostra em cima do nome para caber em célula estreita), `LinhaDaLista`.
- **Grade de opções sem buraco (regra de 11/12, pedido do Gustavo):** a linha nunca deixa buraco. As colunas são o maior
  divisor do número de opções que cabe na largura medida da grade, com cada opção de pelo menos `minimo` px
  (`dominio/colunasSemBuraco`); nenhum divisor cabendo, uma por linha. Assim todas as opções de uma linha têm a mesma
  largura e enchem a linha, a quebra em tela estreita continua regular (4 vira 2 + 2, nunca 3 + 1; 5 e 7 ficam numa linha
  ou uma por linha, nunca 3 + 2 nem 4 + 3) e nenhuma linha tem tamanhos diferentes. Todas as opções de um grupo têm a
  mesma altura (a da mais alta, medida, também entre linhas) e a amostra, o texto e o ✓ no mesmo lugar em todas. Número
  primo de opções que precisa quebrar se divide em grupos com subtítulo pequeno (`rotulo`), como Escuras (3) e Claras (4)
  das variações de tom, ou em linhas de papéis diferentes. A cor de ação saiu da grade em 22/12: bolinhas (`ui/SeletorDeCor`). Valem a `GradeDeOpcoes` (Aparência e preferências, Marca: fontes; Meu perfil: nome para os colegas; troca
  do exercício do dia; Cor de destaque do PDF), a `GradeDeAmostras` da Marca (cores e temas), as cores da tag e a grade
  da folha de cuidado de saúde. Na Marca a "Personalizada" saiu do meio das bolinhas (12 + 1 = 13 só cabe numa linha ou uma por
  linha) e virou um cartão de opção na largura toda, embaixo das doze, no mesmo grupo de rádio. Para caber mais numa linha
  estreita, a opção fica em coluna (a amostra ou o ✓ em cima, o nome embaixo, quebrando em até duas linhas sem cortar) e
  com mínimo menor: em Aparência, Claras 4 na linha e as cinco cores e o Tamanho do texto 5 já na grade de 434 (1280); os
  grupos de um mesmo bloco ficam todos em coluna ou todos deitados (Escuras e Claras).
- **Responsivo:** `Escolha` quebra linha; com `distribuida` nenhuma linha termina com sobra. `GradeDeOpcoes` decide as
  colunas pela largura da própria grade (não pela janela) com a regra acima.
- **Conferência visual:** em 390 e 1280 px nenhuma linha de opções termina com um botão solto e esticado; os cartões de
  uma grade têm a mesma altura; a opção escolhida é reconhecível sem a cor.
- **Status:** todas as peças acima = **Peça existe** (`Escolha`, `GradeDeOpcoes`, `OpcaoCartao` lidas em 10/11).
  Regra de quando usar `distribuida` = **Proposto**. Lista de ações com `ItemDeLista` em grupos ("Mudar de etapa", que
  vale na hora, e "Aceitar ou encerrar", que abre a confirmação) = **Verificado só no ⋯ (antigo "Mover para") dos Interessados**
  (passo 4c, 10/11): 390 e 1280 px nos 4 temas, nome longo, linhas de mesma borda e largura com
  44 px ou mais, foco inicial (X na folha de baixo, primeira ação na centrada), Esc devolve o foco ao botão, Recusar
  abre a confirmação sem gravar, encerrada só com o contato e "Reabrir atendimento" (o grupo "Contato" abre a folha desde 22/12): `app/e2e/interessados-composicao.spec.ts`.
- **Observado no código:** `Escolha` sem `distribuida` deixa a sobra à direita. A `GradeDeOpcoes` deixou o ponto de
  quebra de 700 px pela janela (11/12): decide pela largura medida da grade.

#### P4. Prévia de mídia com configurações e exportação

- **Quando usar:** gerar uma imagem, um carrossel ou um PDF a partir do que a pessoa escolheu, com prévia (hoje: comparação
  de fotos).
- **Estrutura (Proposto):** prévia no topo, centralizada, com a proporção real da saída · configurações abaixo, na ordem
  em que mudam a prévia · aviso ou motivo (P5) · ação de exportar **no rodapé fixo da folha (P1)**, não no fim do
  corpo. Várias imagens: uma prévia por imagem, com o rótulo em cima de cada.
- **Peça:** `Folha` (`LARGURA_EDITOR`), `arte/PreviaDaArte`, `Escolha`, `Abas`, `Interruptor`, `Botao`. Desde o E4 (23/12) o
  corpo vive em `fotos/criar/FolhaCriarImagem.tsx`: **uma prévia só, numa mesa de tamanho fixo** (fundo `superficie2`), com as
  abas ao lado (embaixo, no celular), **uma para cada decisão** (28/12): Modelo (moldura em miniatura, formato, logo), Fotos, Ajustar e
  Texto. **"Alinhar corpos" mora junto da prévia** (31/12, `criar/AlinharJuntoDaPrevia`), à vista em qualquer aba, com o resultado ou o motivo
  num lugar fixo ao lado (embaixo, no celular) e, só na primeira vez, a dica (arraste, aproxime, alinhe; preferência
  `dicaDoEnquadramentoVista`). Nenhum outro controle entra ali. Trocar formato, aba, moldura ou pose não move a mesa nem a ação.
  Várias imagens: a mesma mesa, com ‹ › e "2 de 3". **O ajuste é na própria foto**: tocar nela abre a aba Ajustar; o que quase
  ninguém usa fica recolhido em "Mais ajustes". Zoom, girar e restaurar continuam em `fotos/ControlesDoEnquadramento.tsx`, a
  mesma peça do "Ajustar foto" do envio do aluno. As cores dentro da prévia são as do arquivo, não as do tema. O que sobra em volta das fotos (sem moldura, e na Escura do Stories) leva a primeira foto desfocada e escurecida, e a logo fica numa faixa fora delas (31/12). O Status abaixo é da folha anterior (`FolhaGerar`, retirada), salvo a última nota.
- **Responsivo:** no PC, prévia e configurações podem ficar lado a lado quando a prévia é alta (Stories); no celular, em
  coluna, com a prévia limitada à altura da janela.
- **Imagem do aluno (31/12; `aluno/cartao/CompartilharComEstilo`):** ordem Estilo (miniaturas que correm para o lado, `FaixaDeEstilos`) · Fundo · O que
  mostrar · Formato · foto (nos seis com arte, só com "Minha foto" já na imagem) · ações. As cores, fontes e texturas dos seis estilos valem só dentro da imagem exportada, nunca na tela em volta.
  Com foto, texto e emblema ficam embaixo ou na moldura: o emblema nunca vai no centro da foto. Letra que o estilo não consegue
  escrever numa linha encolhe ou quebra (`dominio/letreiro`), nunca é cortada.
- **Conferência visual:** a prévia não corta nem estica; o botão de exportar está visível sem rolar; configurações e
  botão compartilham o mesmo alinhamento; a prévia do Feed e a do Stories mostram a proporção certa.
- **Status:** **Verificado** na comparação de fotos (`fotos/FolhaGerar` em `CartaoFotos.tsx` e `fotos/PreviaDaImagem.tsx`;
  10/11/2026, árvore local sem commit; `app/e2e/comparacao-de-fotos.spec.ts`, casos "composição…", em 390, 768, 1280 e
  1920 nos temas claro e escuro, e em 390 e 1280 nos temas areia e contraste alto; sem capturas): prévia com a proporção
  do arquivo (Stories e Feed, ±2%) e, no Stories, quadros e logo no lugar do `layoutDaImagem` (±2 px); lado a lado a partir de 768 e empilhada em 390;
  ação no rodapé, visível sem rolar; trocar Stories, Feed e "Os dois" não move a ação nem as configurações; explicação
  de "Os dois" logo abaixo do seletor; autorização uma vez (status com a data, ou o motivo do botão); erro ao gerar no
  rodapé, sem mover a ação; carrossel com duas prévias por linha. **Não verificado (P1, passo 4a):** em 768 e 1920 sobra
  uma faixa vazia abaixo do rodapé, porque a `Folha` com `largura` fixa a altura em 90% e o corpo não cresce.
  **Atualização de 11/12/2026** (`fotos/FolhaGerar.tsx`; só e2e `comparacao-de-fotos.spec.ts`, sem capturas): no PC a
  prévia vai à esquerda, na altura disponível, e os controles à direita em Formato, Enquadramento e Marca; a coluna dos
  controles acompanha a largura da prévia, então trocar o formato pode movê-los **na horizontal** (no PC, nunca na
  vertical: o lugar da prévia tem a altura do Stories); no celular, empilhado, "Os dois" encolhe as prévias e os controles
  sobem junto. A ação do rodapé continua sem sair do lugar. "Os dois" mostra as duas prévias lado a lado na imagem única.
  **E4, 23/12/2026** (`fotos/criar/FolhaCriarImagem.tsx`; e2e `comparacao-de-fotos.spec.ts`, 390 a 1920, quatro temas): em cada
  formato, fotos e logo no lugar da `arteDaComparacao` (±2 px), prévia inteira dentro da mesa, e mesa, formato e ação parados.
  **28/12/2026** (abas Modelo, Fotos, Ajustar e Texto; mesmo e2e, 360 a 1920): o mesmo também sem moldura, e as quatro molduras à
  vista na abertura, sem rolar, em 390.

#### P5. Legendas, resumos, avisos e motivos de ação indisponível

- **Quando usar cada um (Proposto):**

  | Situação | Peça | Onde |
  | --- | --- | --- |
  | Explicar um campo | `Campo` `ajuda` (`pequeno`, suave) | Embaixo do campo |
  | Erro de um campo | `Campo` `erro` | Embaixo do campo, mesma posição da ajuda |
  | Erro ou aviso da tela inteira | `Alerta` (`perigo`, `atencao`, `sucesso`) | No topo do corpo, antes dos campos |
  | Conteúdo que o papel não pode ver | `Bloqueado` / `SemPermissao` | No lugar do conteúdo |
  | Item sem valor informado | `Incompleto` | No item |
  | Por que o botão está apagado | `Botao` `motivo` | **Colado embaixo do botão**, no mesmo alinhamento dele |
  | Por que uma opção está apagada | `OpcaoEscolha.motivo` | Embaixo do grupo |
  | Resumo de uma lista ou seção | `Texto` `suave` na faixa do `Cartao` | Na faixa, nunca solto no corpo |
  | Explicação de 2+ ideias (como funciona, regras) | `ListaComIcones` (4.20) | No corpo, junto do que explica; o resumo do cartão continua na faixa (`descricao`) |

- **Estrutura:** uma mensagem por motivo, uma vez. O mesmo texto não aparece como aviso e como `motivo` ao mesmo
  tempo. Legenda nunca fica solta entre dois blocos: ela pertence ao campo, ao grupo ou à faixa que descreve.
- **Peça:** `Campo`, `Botao`, `Escolha`, `Alerta`, `Bloqueado`, `Incompleto`, `Cartao`, `Texto` (`pequeno`, `suave`).
- **Exceção registrada (23/11; desde 14/12 no modal da cobrança):** o motivo do "Enviar pelo WhatsApp" desabilitado (sem
  telefone) fica no bloco "Como cobrar", junto do link "Adicionar telefone" (só com `ALUNO_ALTERAR`), porque a frase precisa
  de um link dentro dela; o item do **Cobrar** repete o motivo no `detalhe`.
- **Responsivo:** o texto quebra linha; o motivo de um botão `cheio` fica centralizado, o de um botão com o tamanho do
  texto fica alinhado à esquerda dele. Num rodapé de modal (P1), o motivo fica sob a ação a que se refere.
- **Conferência visual:** nenhuma mensagem repetida na mesma tela; nenhuma legenda sem o elemento a que se refere
  ao lado; o motivo está dentro do rodapé visível; a mensagem de estado tem ícone ou texto, não só cor.
- **Status:** as peças = **Peça existe**. A tabela "quando usar cada um" e a regra "uma mensagem, uma vez" =
  **Proposto**.
- **Observado no código:** o motivo do `Botao` fica abaixo dele alinhado à esquerda (ou centralizado se `cheio`); o do
  `PainelConfirmacao` fica abaixo da linha de botões e à direita; os dois usam o mesmo texto pequeno.

**Sugestões para a peça compartilhada (Proposto; só com o escopo autorizado, ver 4.4 e a tabela do `executor-front`):**
(a) um rodapé único para `Folha` e `PainelConfirmacao` (ordem, alinhamento, motivo) sobre `LinhaDeAcoes`; (b)
`CamposEmLinha` aceitar o par de datas; (c) uma largura nomeada por variante de modal.

**Indicadores, tabela e abas de ajustes (19/11, Financeiro e Números; planos `docs/planos/financeiro-numeros-19-11.md`):**
- **Indicador com cor** = `ui/CartaoDeIndicador` numa `ui/GradeDeIndicadores` (pintado desde 23/11: tons `sucesso`, `atencao`, `perigo`, `informacao`, `conquista`, `neutro` ou `corDeCategoria`; a regra vem de `ui/aparenciaDoIndicador` e `ui/superficiePintada`; zero e indisponível ficam neutros). Quem mostra total ou contagem usa a peça; não cria cartão próprio. A grade (24/11, `dominio/gradeDeIndicadores`): cabendo todos, uma linha só. Total **com divisor** (2, 3, 4, 6, 8, 9, 10, 12) usa o maior divisor que caiba com a largura mínima da célula, senão 1 coluna (4, 2 + 2 ou 1; 6, 3 + 3, 2 + 2 + 2 ou 1). Total **sem divisor** (5, 7, 11, 13) usa o maior número de colunas entre 4, 3 e 2 que caiba e **distribui equilibrado** (`linhasDaGrade`): as linhas diferem em no máximo 1 cartão e as de cima ficam com os que sobram (7 em 3 colunas = 3 + 2 + 2, 7 em 4 = 4 + 3, 5 em 3 = 3 + 2); cada linha com menos cartões **estica até a largura toda**, e só quando ainda sobra um cartão (5 em 2 colunas = 2 + 2 + 1) ele fica esticado sozinho; só vira 1 coluna quando nem 2 cabem. O esticar é a prop `ultimaLinha?: 'igual' | 'esticar'` da `ui/Grade` (padrão `igual`; só a `GradeDeIndicadores` passa `esticar`; cada cartão de uma linha de k mede `(largura − 1 − vão·(k − 1)) / k`). Cartão de largura normal sozinho (3 + 1, 5 + 1) não existe; todos na mesma altura. Medido: 6 colunas a partir de ~1833 px de janela com o menu aberto. A `ui/Grade` desconta 1 px da largura medida antes de dividir: o `onLayout` da web arredonda a largura para cima e uma fração de 0,5 px ou mais jogava o último cartão para baixo (3440 com zoom de 67, 75, 80, 110 ou 125%). As listas do aluno (`colunasDaGradeDoAluno`) mantêm a regra própria. **Avisos não usam faixa lateral (24/11):** o aviso de situação ("Próximo passo" do Início, o aviso do Concluir treino) usa o padrão pintado de `ui/superficiePintada`: fundo pintado da cor da situação (âmbar; vermelho só no atraso; liso nas claras, degradê no escuro, regra de 26/11 na 4.5), borda inteira neutra, bolinha antes do rótulo, mesmo raio e mesmo recuo horizontal dos blocos de baixo; a borda colorida só num lado, com canto arredondado, forma uma curva fina e cola o texto, por isso a cor vai na barrinha da `CamadaDaSerie` (só o "Próximo passo", 26/11). Contraste testado em `contrasteDasPecas.test.ts` ("avisos pintados"). O toast `ui/Aviso` e os itens de problema do plano e do questionário seguem o mesmo padrão (24/11): o toast tem o fundo pintado sobre `superficie2` (liso nas claras, 26/11), borda neutra, **sem faixa de 4 px**, ícone na cor (`CircleCheck` sucesso, `TriangleAlert` atenção, `CircleAlert` erro) e texto em `texto`; o neutro continua liso, com borda `borda`. Os itens de problema (`TopoPlano` `ItemProblema`, `EditorQuestionario`) são linhas simples com o selo "Erro"/"Aviso" + texto, sem caixa, faixa nem fio; o item do plano segue link, com fundo de pressionado e alvo de 44 px. Contraste dos três tipos em `ui/contrasteDasPecas.test.ts`; e2e `cores-por-situacao.spec.ts` espera a borda neutra (`divisor`).
- **Exceção: séries do treino (Gustavo, 25/11).** As séries do treino (montar e executar) usam faixa lateral reta e cartão pintado na cor do tipo. Avisos e outros cartões continuam sem faixa, com uma segunda exceção: o recado do treinador no app do aluno (30/12, 4.22). Uma peça só para os dois: a regra pura `ui/pinturaDaSerie` (`pinturaDaSerie`, `corDaSerie`) e a camada `ui/CamadaDaSerie` (faixa de 4 px e borda numa camada por cima do cartão, com `overflow: hidden` só nela, para não cortar o anel de foco; nunca `borderLeft` com canto arredondado), usadas em `aluno/CartaoDaSerie` (série simples e com etapas) e em `treinador/treino/TabelaDeBlocos` (linhas do editor). Fundo e borda do padrão pintado (`ui/superficiePintada`) na cor de identificação do tipo (`corDoTipoDeSerie`, a mesma do selo); a faixa cobre a borda do lado esquerdo. Estados no executar: **ativa** (a da vez) com a borda de ação de 1,5 px (2 com bordas reforçadas) por cima, inclusive da faixa; **feita** continua na cor (não fica verde: o feito é o ✓ verde cheio, o selo "Feita" e "kg × reps" com Editar); **pendente** com a cor diluída a 75% no fundo e na borda e a 90% na faixa (era 50% e 75% até a reunião de 08/12, C03), texto sem opacidade. No montar, a linha fechada usa a cor inteira e a aberta mantém o fundo de edição com só a faixa. Tipo sem cor ("Outro") e cardio ficam neutros (o cardio feito do aluno segue verde). Se a cor deixaria o contorno dos campos abaixo de 3:1 ou um texto abaixo de 4,5:1 (cor de ação clara no tema escuro), a tinta do fundo diminui até passar. Contraste nas 9 paletas × contraste alto × bordas reforçadas × as 5 cores de tipo e todas as cores de ação em `ui/pinturaDaSerie.test.ts` (texto, `textoSuave`, `perigo` e `atencao` ≥ 4,5:1; contorno dos campos, ✓, faixa e borda de ação ≥ 3:1). **Preferência "Cor das séries"** (Ajustes do treinador e Aparência da Conta do aluno, a mesma `ui/PreferenciasDoApp`, logo depois de "Detalhes abrem"; campo `corDasSeries`, `TIPO` (padrão) | `ACAO`, em `dominio/preferencias.ts`, na mesma chave por usuário): **Cor do tipo** pinta cada série na cor do seu tipo; **Cor de ação** pinta todas (faixa, fundo e borda) na cor de ação da pessoa, e o selo do tipo fica neutro (o tipo se lê pelo nome; vale também para o selo "WS" da carga de trabalho de hoje). Os indicadores "Séries por tipo" do editor continuam na cor do tipo (são contagem por categoria, não série). E2e: `e2e/cor-das-series.spec.ts` e `e2e/cores-execucao.spec.ts`.
- **Tabela de colunas distribuídas:** `Tabela` aceita `flex` com `minimo` por coluna, `vao` (≥ 24 px entre colunas), `alinharLinhas` e `larguraMinima`; abaixo da largura mínima a lista vira cartões, como antes.
- **Mês de competência** aparece sempre como MM/AAAA (`rotuloDoMesNumerico`; `rotuloCurtoDoMes` "11/26" onde falta espaço). O "nov/2026" fica no Início e na Minha conta.
- **Filtro padrão que o usuário não pediu** (Cobranças abre em A receber + o mês atual): sempre visível nos controles do topo (o segmentado e o mês, que não viram chip nem contam no "Filtros", 21/12), gravado no endereço, com estado vazio que diz o filtro e leva a "Ver todos os meses"; "Todas" em "Todos os meses" grava `filtro=nenhum` e o padrão não volta sozinho.
- **Aba de ajustes** (Lembretes, Recebimento; `treinador/financeiro/AjustesDaAba`): duas colunas a partir de 960 px medidos (ajustes à esquerda, apoio e prévia à direita), uma coluna abaixo (em tela larga, Recebimento tem arranjo próprio desde 28/11 e Lembretes é uma pilha de linhas desde 11/12, 4.10); linhas de opção com fio e controle em coluna fixa; **barra de salvar no rodapé do cartão** ("Tudo salvo" / "Alterações não salvas" + Descartar + Salvar), sem botão apagado, e guarda de saída também na troca de aba (`Abas ativacao="manual"`: seta só move o foco, Enter ou Espaço escolhem).
- **Números** (`treinador/numeros`): quatro indicadores no topo só com o que a tela já mostra, duas colunas medidas pela área e "Como contamos" recolhível, fechado.
- **Aviso (toast) por cima de tudo (24/11, lote 7):** o `ui/Aviso` nunca fica atrás de folha, véu, menu, seleção ou confirmação (na web: portal da folha do topo com folha aberta, nó próprio no fim do `body` nos outros casos) e, dentro de uma folha, fica logo acima do rodapé, sem cobrir "Salvar" nem "Excluir". Fora de folha, na web (25/11), o aviso também sobe acima do rodapé fixo da página (a barra de ações dos editores e da importação: `ui/rodapeFixoDaPagina.topoDoRodapeFixo` sonda o meio da janela e atravessa até 3 rodapés empilhados; nunca desce da posição padrão); no celular nativo (25/11) o rodapé fixo se registra com `useRegistroDoRodapeFixo` (`ui/rodapeFixoDaPagina.ts`; a `BarraDaEdicao` e o rodapé fora da rolagem da `TelaDoEditor`), mede o topo com `measureInWindow`, o `Aviso` mede o pé da própria camada do mesmo jeito e sobe acima dele (`baseDoAviso`), sem aparelho para conferir. **Dentro de uma `Folha` no nativo (26/11):** o rodapé da folha também se registra (`useRegistroDoRodapeDaFolha` em `ui/rodapeFixoDaPagina`, chamado pela `Folha`) e o aviso sobe acima dele (`distanciaDoRodapeDaFolha`, `destinoDaFolha` em `ui/Aviso`), como na web; sem rodapé registrado ou antes da medida, só o portal. Provável, não conferido: sem aparelho. Todo aviso tem o botão "Fechar aviso" (alvo de 44 px), e o de erro e o de atenção ficam até a pessoa fechar. Teste com `document.elementFromPoint`, não com `toBeVisible`. A CSP local libera `https://i.ytimg.com` em `img-src` só para a miniatura do YouTube do editor de exercício.
- **Editar exercício (24/11; arranjo de 26/11):** folha média (`LARGURA_FOLHA_LARGA`), como o Editar alimento. Identificação: Nome na largura toda e, embaixo, Modalidade | Grupo muscular | Equipamento em três colunas iguais alinhadas pela base (a Modalidade traz o rótulo dentro da caixa); Instruções como antes; Vídeo e Imagem em duas colunas iguais, cada prévia na largura da sua coluna. Abaixo de 600 px de corpo da folha (a folha de ~640) tudo empilha, nunca 2 + 1 (`LARGURA_DAS_COLUNAS`, medida no corpo). "Tirar da biblioteca" fica no cartão do fim. "Vídeo" (`VideoDoExercicioEditor`: prévia 16:9 da miniatura do YouTube com play; "Assistir aqui" monta o `PlayerDeVideo` sem cookie, o da Comunidade; "Abrir no YouTube" (`secundario`); "Remover vídeo" (`perigo`); link inválido = erro no campo "Use um link https do YouTube." sem prévia; miniatura bloqueada pela CSP = cartão neutro com play; link do YouTube sem id, como o de canal, = sem prévia e só "Abrir no YouTube") e "Imagem ou GIF" (`ImagemDoExercicioEditor`, três estados: vazio, área tracejada clicável e soltável com "Escolher imagem ou GIF" e a dica "JPEG, PNG ou GIF animado, até 1 MB e 800 px."; fotos do catálogo, prévia + "Fotos do catálogo: o aluno vê estas enquanto não houver imagem própria.", sem Remover; própria, prévia 4:3 `contain` em `superficie2` na largura da coluna, até 360 px, "Imagem própria, enviada em dd/mm/aaaa hh:mm", "Trocar" `secundario` + "Remover imagem" `perigo` com confirmação, na mesma linha; a dica do formato fica dentro da área vazia ou em texto pequeno embaixo). Não mostra nome nem tamanho do arquivo: o app não os guarda (a API só tem `imagemPropriaEm`).
- **Fibra:** única exceção ao "só ≥ 4,5:1" dos tokens de categoria, porque nunca é texto (ver "Categoria e macros"). Folha larga do alimento: 800 px (`LARGURA_FOLHA_LARGA`), macros em colunas iguais (`treinador/biblioteca/gradeDoAlimento.ts`).

**Cobrança, planos e permissões em tela larga (23/11; planos `docs/planos/folha-da-cobranca.md`, `financeiro-em-tela-larga.md` e `permissoes-em-matriz.md`):**
- **Item arquivado sem opacidade:** o plano arquivado leva o selo neutro "Arquivado" e o valor em `textoSuave`; texto
  esmaecido por opacidade cai abaixo de 4,5:1 (WCAG 1.4.3), por isso nunca (4.3).
- **Planos em tabela** (15/12, `docs/planos/planos-comerciais-redesenho-15-12.md`; substituiu a grade de cartões de `dominio/gradeDosPlanos`, apagada): uma linha por plano (Plano com os chips do que inclui, Valor e Equivalente mensal em algarismos tabulares da fonte do app, nunca a mono, Tempo mínimo, Inscrição, Link de pagamento, ⋯), a linha abre o modal de 900 px em duas colunas (formulário em seções com o ⓘ em lista com ícones; à direita, a prévia da inscrição e a seção Onde aparece numa coluna com a altura do conteúdo, que gruda no topo; a sobra fica no fim da coluna, fora dos cartões, e numa coluna só Onde aparece vem depois de Cobrança).
  Cobranças, Planos e Movimentações não têm teto de largura: o espaço extra vira coluna ou painel (4.10).
- **Matriz de permissões** (`treinador/equipe/EditorDePerfil`, folha de 900 px): uma linha por recurso e colunas Ver | Criar
  e editar | Publicar | Outras; resumo vivo, seções "N de M" e dependência travada com o motivo. O selo "Dado sensível" tem
  **uma posição só por arranjo** (`dominio/matrizDePermissoes.arranjoDaMatriz`): ao lado do nome do recurso no PC, abaixo do
  nome em todos os recursos no celular, nunca um de cada jeito na mesma tela; o recurso "Dados sensíveis" não leva o selo.

---

### 4.7 Editor de treino e de plano (reorganizado, 10/11 a 16/11)

Vale para o treino do aluno e para o modelo de treino (`treinador/treino/EditorDeTreino`, com os filhos da pasta).
O cabeçalho é da tela do modelo (`treinador/plano/TopoModelo`) ou da barra do plano do aluno (`treinador/plano/TopoPlano`).
Decisões e passos em `docs/planos/editor-de-treino-reorganizado.md`. A barra do plano do aluno (21/12: Conferir · Estado · Salvar) está em
`docs/regras/app-editor-de-treino.md`.

**Estrutura**
- PC, a partir de 960 px de conteúdo: lista de exercícios à esquerda (`ListaDeExercicios`, coluna de no máximo 360 px)
  e inspetor do exercício à direita, até 1800 px (4.3). Abaixo disso, coluna única de 1040 px.
- Item da lista: posição, nome, resumo curto e pendência (`linhaDoExercicio`, selo de `estadoDoExercicio`). "Adicionar
  próximo exercício" fica embaixo da lista (`AdicionarProximoExercicio`; a prop `emColuna` saiu em 26/11: os botões são sempre um embaixo do outro, ver "Blocos Adicionar próximo …" abaixo).
- Cabeçalho da sessão (`CartaoSessao`): faixa com o nome, totais em linha compacta (`ResumoDaSessao`), "Adicionar
  exercício", "Adicionar cardio" e "Criar grupo" (com o motivo quando travado). O ⋯ tem "Salvar como …" (`rotuloSalvarComo`)
  e "Excluir sessão" (`Botao perigo` ao lado do ⋯, 26/11). "Ver distribuição da sessão" começa recolhida (por tipo e por grupo muscular). "Editar
  sessão" recolhido diz o que já tem dentro, entre parênteses.
- Sessão de treino sem exercício (`SessaoVazia`, `estadoDaSessao`): "Monte esta sessão" com "Adicionar exercício",
  "Usar modelo" (não aparece no dia de treino solto) e "Adicionar cardio". Dia de descanso não ganha convite nem erro: recebe o texto
  de que a sessão não leva exercícios.
- **Blocos "Adicionar próximo exercício/refeição/seção" (26/11; `treinador/plano/BlocoAdicionar` + `BotaoDoBloco`; e2e `e2e/blocos-adicionar.spec.ts`):** o bloco tracejado do fim da lista (título, uma linha do que dá para fazer e os botões) tem os botões **um embaixo do outro, na largura toda do cartão, com o ícone e o rótulo alinhados à esquerda e a mesma largura e altura** (antes ficavam lado a lado e de larguras diferentes). Um destaque por área: "Adicionar exercício", "Adicionar refeição" e "Adicionar seção" são `acao` e o resto (Adicionar cardio, Modelos prontos, Usar modelo, Criar grupo) é `secundario`; na dieta o "Modelos prontos" passou de `acao` a `secundario`. Vale também para a `SessaoVazia` ("Monte esta sessão"). A prop `emColuna` do `AdicionarProximoExercicio` saiu: a regra é da peça, igual nos três editores.
- Configuração recolhida (`ConfiguracaoDoPlano`, prop `resumo`): o resumo fica no lugar das ações. Dieta e mobilidade
  não passam a prop e seguem como antes.
- Celular com 3 ou mais exercícios: "Exercício aberto" (`EscolhaDoExercicio`) abre a folha com todos.

**Blocos de séries (`TabelaDeBlocos`; séries no padrão da dieta, 19/11)**
- O painel do exercício aberto tem a faixa de ação à esquerda (`CartaoExercicio`) e, no cabeçalho, "Exercício N de M · grupo · modalidade" (nome por extenso de `dominio/modalidades`; sem repetir a palavra quando grupo e modalidade coincidem), o nome e, à direita, "Trocar exercício" (`acao` no painel, `secundario` no cartão empilhado) (nome acessível "Trocar exercício: <nome>"; abaixo de 768 px só o ícone, com o mesmo nome), ⋯ (mover) e "Excluir".
- Coluna grudada ao lado de uma lista (Mural, Membros da equipe): altura máxima de `ui/useAlturaDaColunaGrudada`, que desconta o
  recuo do fim da página (o do "↑" ou o do balão do assistente); sem isso o fim da rolagem corta o topo dela (23/12).
- Colunas grudadas abaixo da barra do editor (resumo da sessão, total do dia da dieta, índice e prévia do questionário):
  `FixoAbaixoDaBarra` / `useFixoAbaixoDaBarra` de `treinador/plano/TelaDoEditor`, topo = altura medida da barra + 16 px (25/11;
  antes 80 px fixos, a altura da barra em uma linha, e a barra quebra em duas ou três linhas abaixo de ~1300 px).
- Linha fechada como cartão pintado na cor da série, com borda e faixa reta de 4 px à esquerda (25/11, exceção das séries
  do treino na P5; `ui/CamadaDaSerie`, a mesma peça da tela do exercício do aluno; hover `superficie2`, chevron →), cartões
  separados por um vão de 6 px (o fio `divisor` saiu). A aberta é um bloco só com o editor embaixo (28/11, Gustavo: o
  mesmo fundo pintado na cor do tipo e a borda na cor de ação, `pinturaDaSerie` `ATIVA`; chevron ⌃ na cor de ação), sem halo,
  selo "Editando" nem o título repetido; só uma aberta por vez e tocar na aberta (ou "Fechar edição") fecha. Alça de
  arrastar à esquerda e ⋯ (mover) à direita de cada linha, fora do botão dela.
- Quatro sinais que não se confundem: foco é o anel do `:focus-visible`; aberta é a borda de ação (28/11); categoria é a
  faixa e o fundo pintado na cor do tipo com o selo do nome (no modo "Cor de ação" da preferência "Cor das séries", tudo na
  cor de ação e o selo neutro); problema é o ícone na cor da gravidade (carga vazia é âmbar, "Falta a carga"). O nome
  por extenso embaixo do selo ("Preparação · FS", "WS + Rest pause") só aparece quando diz mais que o selo: "Aquecimento"
  não se repete.
- Nome acessível de cada linha começa por "Série N · tipo" e traz quantidade, repetições, descanso e o que varia entre as
  séries do bloco (`textoAcessivelDoBloco`, `textoDaVariacao`). Resumo do exercício: "Este exercício: N blocos · M séries"
  (`textoDeBlocosESeries`).
- A edição completa do bloco aberto fica logo abaixo da linha dele (`EditorSeries`, `EditorDoGrupoDeSeries`), em seções
  separadas por fios: Tipo e técnica, Estrutura, Carga e RIR, Observação. Rodapé: "Para o aluno" à esquerda e "Excluir
  série" e "Fechar edição" à direita. Subir e descer saíram do bloco: ficam no ⋯ de cada linha, fora do botão dela
  (Mover para cima/baixo, a alternativa ao arrastar pela alça, WCAG 2.5.7), como nos alimentos da dieta. O bloco é a
  região "Editando série N, tipo"; "Fechar edição" devolve o foco à linha.

**Opções da refeição (`CartaoRefeicao`; opções em abas, 19/11)**
- Com duas opções ou mais: a comparação dos totais (`ComparacaoDasOpcoes`: Opção | Kcal | P | C | G | Fibras, marcas de
  macro no cabeçalho, números à direita, a linha abre a aba, a aberta em `superficie2` com o círculo da letra preenchido (25/11); no celular, só o círculo e os títulos sem o "(g)" ("Fibra"), todos numa linha; na opção em
  tabela os números caem embaixo das colunas dos alimentos), as abas (`AbasDeOpcao`, sobre a `ui/AbasDasOpcoes`, a mesma faixa da dieta do aluno; Tabs da APG, desenho do `Abas`; cada aba começa pelo `MarcadorDeOpcao` de 24 px, 25/11: preenchido em `acao` com a letra em `sobreAcao` na aberta, contorno `bordaCampo` e letra `texto` nas outras:
  "Opção A · 98 kcal" com a kcal em fonte numérica, "vazia" sem item (nunca "0 kcal"), selo neutro "Conta no total do dia" na primeira (só com duas ou mais),
  "+ Nova opção" no fim, fora da rolagem) e a frase de apoio; depois a opção aberta na largura toda. **As abas aparecem sempre, também com uma opção só (25/11 à noite)**, para "Opção A" e o "+ Nova opção" ficarem no mesmo lugar; só a comparação exige duas ou mais.
  O "+ Nova opção" (`NovaOpcao` em `AbasDeOpcao`) é a próxima aba por criar: contorno tracejado no tom do contorno do `acao`, texto em `acao` e sem fundo, para ser achado sem pesar mais que as abas; abaixo de 480 px de faixa (720 com três opções ou mais, 22/12) vira "+ Nova", e abaixo de 480 as kcal saem da aba e ficam na comparação logo acima, para a aberta caber com a alça e o ⋯; no limite de opções fica cinza com o motivo embaixo. Histórico do destaque: `Botao tipo="acao"` (Gustavo, 20/11), `secundario` em 24/11 e `acao` de novo em 25/11; na noite de 25/11 o único `acao` da área passou a ser o "Adicionar alimento", e a aba tracejada ficou discreta. O ⋯ da aba aberta (só com duas ou mais: a única opção não se exclui nem se move) abre "Mover para a esquerda", "Mover para a direita" e "Tornar Opção A" (as que não se aplicam ficam apagadas, com o motivo no detalhe: "Já é a primeira opção.", "Já é a última opção.", "Já é a Opção A."; as outras dizem a letra que a opção passa a ter) e "Excluir opção" (item de perigo da `FolhaDeAcoes`, texto vermelho sem caixa; confirma só com itens, com o mesmo Desfazer da barra do editor). Na dieta do aluno as mesmas abas vêm sem o "+ Nova opção" e sem o ⋯, com a kcal ou "vazia" em texto secundário; com uma opção só, sem abas.
- **Opções reordenáveis, a letra segue a posição (26/11; `dominio/dieta`: `moverOpcao`, `reletrarOpcoes`, `letraDaPosicao`, `avisoDaNovaOpcaoA`, `anuncioDaOpcaoMovida`, `restaurarOrdemDasOpcoes`; e2e `e2e/dieta-opcoes-reordenar.spec.ts`).** A ordem do JSON já é a ordem da opção, então não há API nem migration. Arrasta-se a **aba** (alça ⠿ em todas as abas, em qualquer largura, desde 22/12; `AbasDeOpcao` passa a alça pelo `envolver` do `AbasDasOpcoes`) e a **linha da `ComparacaoDasOpcoes`** (alça ⠿ em cada linha, antes do círculo, fora do botão que abre a aba), as duas pela peça de 4.12 (`useArrasteDaLista`); o ⋯ da aba aberta é o caminho do teclado e do leitor de tela (WCAG 2.5.7). **A letra segue a posição:** o `rotulo` é gravado no JSON e é regravado pela posição ao mover, criar e excluir opção (`reletrarOpcoes`; "A", "B"... e depois do Z, o número), então a primeira da lista é sempre a "Opção A", a que conta no total do dia. Levar uma opção ao primeiro lugar muda qual conta no total, e então o aviso diz "Opção B agora é a Opção A e conta no total do dia." com **Desfazer** (`restaurarOrdemDasOpcoes` volta a ordem e as letras de antes pelo uid, sem tocar nos itens); sem mudar a primeira, soltar diz "Ordem alterada." e, pelo ⋯, a região viva anuncia a nova posição ("Opção B movida para a posição 1: agora é a Opção A."), com o foco de volta à aba da opção movida. Limite conhecido: rótulo personalizado (ex.: "Opção Principal") vira letra na primeira reordenação; e excluir uma opção antes **não** regravava a letra (corrigido). O arraste por toque longo não foi conferido no aparelho.
- Opção aberta: "Alimentos (N)" (sem ação no cabeçalho: o "+ Nova opção" e o "Excluir opção" moram nas abas), a tabela (abaixo de 656 px de
  opção, o item empilhado; em 1280 com o menu aberto a opção tem 668, 20/11), o total com cada número embaixo da coluna
  dele e "Adicionar alimento" (`acao`, o único da área) e "Item manual" (`secundario`). A alça de arrastar some com um item só, e o espaço dela fica para o
  nome começar no mesmo lugar. Na tabela (20/11): quantidade e unidade num campo só ("50 g ▾", a sigla abre o menu das
  unidades; nomes acessíveis "Quantidade" e "Unidade: g. Escolher."), Kcal, P, C e G em 48 px e Fibras em 70 (25/11: "Fibras (g)" cabe numa linha com a marca, e a lista de refeições ficou em 248 px de base para a tabela de 670 px caber em 1280 com o menu aberto; com 56 o título quebrava em duas linhas), números à
  direita na fonte numérica e sem o "g" (está no título da coluna, como na comparação), nome do alimento numa linha com
  reticências e o nome inteiro na dica, só a alça e o ⋯ na linha (a lixeira virou "Excluir alimento" no ⋯, com o mesmo
  Desfazer) e os campos do item manual na linha de baixo, com o rótulo à vista: kcal, P, C, G e Fibras na mesma largura (72 a 120 px por célula, `GradeDosValores`: cinco numa linha; sem espaço, 3 + 2; no limite, 2). No item manual a linha começa no topo (25/11): alça, número, quantidade e ⋯ alinhados à faixa de 44 do campo do nome (que tem o selo embaixo), e não ao centro da célula alta; a unidade é um segmento interno do contorno do mesmo campo da quantidade (`CampoDaQuantidade`: divisor fino à esquerda e realce recuado 2 px, que nunca cobre a borda do foco ou do erro). Empilhado, o de antes, com a lixeira.
- "Trocar alimento" (item da biblioteca): compacto (desenho de 32 px, alvo de 44) e secundário neutro (`superficie2`, contorno `borda` / `bordaCampo` ao passar o mouse, rótulo e ícone `texto`), para não multiplicar a cor de ação com o "Adicionar alimento" e o "+ Nova opção"; na tabela, na linha de baixo do nome, antes dos selos; empilhado, junto do ⋯ e da lixeira.

**Editor de dieta: colunas, variações por dia, Total do dia e Complementos (25/11 à noite; plano `docs/planos/decisoes-e-pendencias-25-11.md`, T-212 a T-216)**
- Colunas: da faixa `larga` (1600 de área, medida na própria linha das colunas: `dominio/colunasDaDieta.larguraDoTotalNaColuna`) a dieta tem três colunas, lista de refeições (248 px) | refeição flexível, sem teto | Total do dia fixo ao rolar (~400 px na `larga`, ~460 na `ultralarga`); as três preenchem a largura do conteúdo, sem faixa vazia à direita (em "Limitada" a linha para em 1800 e o total fica em 400). Abaixo da `larga` o Total do dia fica em faixa cheia acima. Isto substitui o teto de 1400 do painel da dieta (4.10).
- Variações por dia (`VariacoesDaDieta`, `AbasDeVariacao`, `FaixaDaSemana`): sem variação, o cartão "Dias da semana" só traz "Criar variação por dia". Com variações, as abas têm o desenho das opções da refeição (círculo com o número da variação, o nome e "· Ter, Qui e Sáb" em texto secundário, erro com ícone) e "+ Nova variação" tracejado no fim, que cria uma **variação vazia** (sem refeições, sem dias; "Duplicar" copia as refeições); o limite trava o botão com o motivo. A variação aberta tem, numa linha no PC e empilhada no celular, o nome (contador 0/40, erro "Dê um nome à variação…" ao sair vazio), a `FaixaDaSemana` e as ações: "Duplicar" (`acao`), "Usar em todos os dias" (`secundario`, volta a dieta a uma só) e "Excluir" (`perigoTexto`, só com mais de uma, `PainelConfirmacao`; todas com Desfazer). A faixa são sete botões iguais (Seg a Dom, 44 px, cabem em 390): cada um mostra o número da variação que vale no dia ("—" sem nenhuma); os da aberta em tonal da cor de ação com ✓, os outros neutros com o número da outra; tocar passa o dia para a aberta (marcar o tira da outra). Variação sem dia bloqueia a publicação; dia sem variação só avisa.
- **Soma parcial na lista de modelos e no Início do aluno (03/12):** a lista da folha "Modelo de dieta" e a "Dieta de hoje" do Início do aluno (web larga) mostram a soma dos itens com kcal e o `ui/SeloComDica` "parcial" (o mesmo visual do Total da opção A: neutro, ⓘ). No Início do aluno ele abre o balão "Arroz e feijão sem kcal." (mouse, foco do teclado e toque). Na lista da folha, que rola e cortaria o balão, o selo é `semBalao`: fica ao lado da opção, no canto de baixo à direita e fora do botão da opção, e clique, toque ou Enter mostram os itens sem kcal em linha, abaixo da opção (Esc fecha). "—" só quando nenhum item tem kcal. O Planejamento (`LinhaDaLista`) diz "(parcial)" em texto. Regra em `dominio/listaDeModelosDeDieta.resumoDoModelo` e `dominio/resumoDoInicio.dietaDeHoje`.
- Total do dia (`TotalDoDia`, cartões desde 11/12, `docs/planos/total-do-dia-em-cartoes-11-12.md`): **cinco cartões** (Calorias neutra; Proteína, Carboidrato, Gordura e Fibra com o fundo na cor do macro), cada um com rótulo, número grande e "parcial" quando falta item, na `ui/GradeDeIndicadores` (mínimo 150 px: 5 numa linha na faixa larga, 3 + 2 entre 474 e 797 px, 2 + 2 + 1 no estreito e na coluna fixa do editor), a água ("Água por dia, em litros (opcional)") e, embaixo, "Por refeição" (`PorRefeicao`): uma linha por refeição com o nome, as kcal da opção A e o % do dia ("271 kcal · 36%"), uma barra do tamanho do peso dela no dia dividida nas cores de P, C e G (proporção das kcal de cada macro: P e C × 4, G × 9; 2 px entre os segmentos) e os macros "P 18 · C 23 · G 12 g" ao lado dela; tocar escolhe a refeição. Total do dia parcial (falta kcal em algum item): "(parcial)" na kcal, sem % e com o trilho vazio (a fração sobre uma parte do dia mostraria a refeição como o dia todo); refeição sem nenhum valor, "—". Com uma refeição só a seção não aparece. **Total da opção A** (rodapé da tabela, `AlimentosDaOpcao.TotalDaOpcao`): faixa em `superficie3` com fio `borda` em cima, rótulo com a bolinha e o número com a unidade em cada coluna no PC ("● P" / "18,0 g"), grade de duas colunas no celular, a linha "Divisão das kcal ● P 27% ● C 34% ● G 39%" (percentuais por maior resto, somam 100; "(parcial)" quando falta P, C ou G em algum item) e o selo "parcial" (`ui/SeloComDica`, pílula neutra com ⓘ, não âmbar) cujo balão abre para cima, no mouse, no toque e no teclado, e diz os itens sem valor por campo ("Ovo cozido sem fibra.").
- Item sem kcal e macros no editor de dieta (14/12, `docs/planos/dieta-item-sem-valor-14-12.md`; regra única `dominio/dieta.itemSemValor`: falta kcal, P, C ou G): na linha, ⚠ âmbar decorativo antes do nome (dica no `title`), faixa `atencao` de 3 px à esquerda (o recuo desconta, as colunas batem), fundo `atencaoSuave` e "sem valor" em `atencao` nas células vazias de kcal/P/C/G; só a fibra faltando não marca a linha (a célula "—" tem a dica "Fibra não informada para este alimento"). Vale em qualquer opção (B, C…). Aberto, o item mostra o bloco com "Trocar alimento" (a folha de troca de sempre; também no item manual sem valor) e, só no manual, "Informar valores" (foco no campo Kcal); o toque na linha e os links levam o foco ao primeiro. O subtotal da refeição troca o "(parcial)" pelo chip âmbar "parcial · N itens sem valor" (opção A), que abre o primeiro; o aviso do Total do dia lista até 5 "Item · Refeição" como links (+ "e mais N"), na largura do conteúdo, e as notas de parcial ficam no ⓘ "Sobre o total parcial" ao lado do título, que abre a lista no fluxo.
- Complementos (`ComplementosDaDieta`): um cartão com abas, cada uma na largura do conteúdo: **Orientações** (lista compacta e reordenável: alça, título, começo do texto e ⋯ com mover e excluir/Desfazer; tocar abre a edição ali), **Observações** (texto em `LARGURA_TEXTO_CORRIDO`, contador até 8.000), **Suplementação** (tabela no PC, a partir de 720 px de lista, com o cabeçalho uma vez; cartão compacto no celular) e **Outros (N)** (medicação e ergogênicos; só com `ERGOGENICO_LER`, sem `ERGOGENICO_ALTERAR` só leitura). A aba com problema leva o ícone de aviso ou de erro na cor da gravidade (`problemasDosComplementos`), e "Ir ao primeiro" abre a aba do problema. Sem teto em tela larga (26/11, fechamento): a tabela de Suplementação usa colunas proporcionais (alça 24, Suplemento 28%, Dose 12% até 240, Horário 10% até 200, Observação o resto, ⋯ 44; nome, dose, horário e observação crescem pelo texto, até 2 linhas inteiras, sem alça de redimensionar), Orientações e Observações ficam em `LARGURA_TEXTO_CORRIDO` (~72ch, à esquerda) e Outros (medicação e ergogênicos) usa as mesmas colunas, mas seus campos crescem até 6 linhas inteiras (26/11, terceira rodada: `CampoDaTabela` mede a altura no próprio textarea, `maximoDeLinhas`; 1 linha = 44 px, sem a conta por caractere) (`colunasDosComplementos.ts`, `CampoDaTabela`): sem teto, Nome com o resto, Dose 12% (120 a 240) e Horário 10% (104 a 200); em "Mais detalhes" Princípio ativo e Prescrição 16% (160 a 320), Concentração como a Dose e Observação com o resto; abaixo de 720 px os campos quebram em grade.
- Prévia da lista de compras (26/11; botão "Lista de compras" do cabeçalho "Refeições (N)", que passou de fantasma a `acao`; `treinador/dieta/FolhaListaDeCompras`, `DicaDaPrevia`): folha média (`LARGURA_FOLHA_LARGA`) com o topo numa linha só (selo "Prévia", o ⓘ "Sobre esta prévia" com as notas da prévia e do cálculo estimado, "N itens · X dias" e, à direita, o segmento de período; sem espaço, o período desce). **Duas colunas desde 12/12** (`docs/planos/lista-de-compras-duas-colunas-12-12.md`): a partir de 640 px de corpo, "Opções das refeições" (`treinador/dieta/OpcoesDaPrevia`, 35%, com fio `divisor` à direita e esticada até a base da lista: subtítulo "Escolha a que entra na lista." com o texto completo no ⓘ; por refeição com escolha, nome e horário à esquerda, segmento compacto à direita, o que a opção escolhida tem embaixo, em secundário) ao lado da lista; abaixo de 640 px, empilhadas; sem refeição com escolha, a lista na largura toda. **Lista longa (16 itens ou mais, 24/12):** com refeição de escolha, a folha passa a `LARGURA_EDITOR`, a coluna das opções para em 280 e a lista ganha as próprias duas colunas; quando um grupo só (ou um com mais de 60% da lista) domina, os itens de cada grupo vão em duas colunas, linha a linha. Uma rolagem só, a do corpo da folha. Trocar a opção acende por 1 s (`superficie3`, o destaque da Ajuda; esmaece em 200 ms, sem transição com "Reduzir animações") as linhas que entraram ou mudaram e mostra riscadas, com "Saiu da lista com a troca de opção", as que saíram (`dominio/listaDeCompras.mudancasNaLista`). Os grupos são **títulos com contagem** (`ui/ListaDeCompras` sobre a `Alvenaria`, duas colunas só com 2+ grupos e 640 px de lista); "Outros itens" é o grupo dos alimentos sem Grupo e, quando é o único, vira "Itens da lista". A linha é a `ui/LinhaDeCompra`, a mesma do aluno e da prévia (nome, de onde veio o número embaixo em secundário, quantidade à direita; o aluno risca e a prévia só lê). **Dúzias só para ovo** (`dominio/listaDeCompras.textoDasDuzias`), só na prévia e só quando a quantidade em unidades é múltiplo exato de 12: "120 un · 10 dúzias"; qualquer outro item ou número fica como está, para não arredondar a compra por outra conta. O **PDF não mostra dúzias**. Rodapé fixo com "Baixar PDF da lista" e "Fechar", os dois `secundario` (sem primário: a folha só confere). O ⓘ lê como o do cabeçalho (`ui/AjudaDoCabecalho`; o `DicaDaPrevia` é uma cópia porque aquele tem o nome "Sobre esta tela" fixo). Dica por toque não conferida no aparelho.
- Dieta do aluno (`aluno/DietaDoAluno`, `CartoesDosComplementos`): o nome técnico do plano ("Dieta de <aluno>", o da importação) não aparece sob o título (a tela já se chama Dieta; o plano e o período ficam no `SeletorPlano`), e sem objetivo, água, início nem profissional o cartão do plano some. A fibra tem "Fibra —" sem valor e a legenda traz sempre a Fibra. "Medicação e ergogênicos" e "Suplementação" são dois cartões com cada item numa linha (nome à esquerda, dose na `PilulaDaQuantidade` neutra), **agrupados pelo horário que o treinador escreveu** (cronológico se todos forem "HH:MM", senão na ordem de aparição; "Sem horário definido" por último), lado a lado quando a área mede dois cartões de 360 px (empilhados abaixo disso) e sem cartão para lista vazia; link e cupom do suplemento seguem abaixo do item.

**Salvamento, validação e aplicação (três estados separados)**
- Salvamento (`seloDoEditor`, `dominio/barraDoEditor.ts`): "Alterações não salvas" em neutro com lápis (D12, não é erro),
  "Salvando…", "Falha ao salvar" e "Data inválida: não salvo" em `perigo`. Exceção da leva 3 (27/11, sem commit): na faixa
  única do modelo de treino (`treinador/treino/AcoesDoModelo`, web ≥ 768 px) o texto e o lápis ficam em `atencao`, sem
  pílula; a `BarraDoModelo` segue neutra. Decisão aberta A2 (5.6).
- Validação (`ContadoresDoTreino`): "Sem pendências" ou "N pendências · Ir à primeira pendência" no modelo; no plano do
  aluno, "Pronto para publicar" ou o mesmo texto de pendências. Só informa: nada trava salvar.
- "Ir à primeira pendência" seleciona sessão, exercício e bloco, abre o recolhido e foca o campo com `aria-invalid="true"`.
  A `TelaDoEditor` leva o campo focado para baixo da barra grudada (`focusin`).
- Aplicação (modelo): "Aplicar ao aluno" fica desabilitado até salvar, com o motivo "Salve o modelo antes.".
- Regras puras em `dominio/editorDeTreino.ts`: `resumoDoBloco`, `blocosESeries`, `textoDeBlocosESeries`,
  `primeiraPendencia`, `estadoDaSessao`, `textoAcessivelDoBloco`, `textoDaVariacao`.

**Cor (conferida no código)**
- Prévia "Para o aluno" (`EditorDoGrupoDeSeries`): ícone ✓ `sucesso` quando não há nada a corrigir; ⚠ âmbar ou ⊗ vermelho
  com aviso ou erro; sem caixa (19/11).
- "Alterações não salvas" é neutro no código, menos na faixa única do modelo de treino (âmbar, leva 3). A linha dessa
  situação na tabela de 4.5 ainda diz `atencao`: a decisão está pendente (plano, decisão 4 e passo 4; A2 em 5.6).

**Não conferido**
- Aparelho nativo (Android e iOS), leitor de tela real, web local em `:8088` com conta de demonstração,
  `prefers-reduced-motion` e mais de 7 exercícios além da fixture de teste.
- Largura da tabela de blocos: o plano diz 480 px; o código usa 390 px (`TabelaDeBlocos.tsx`, linha 34). Este texto segue o código.
- Os ajustes de 11/11 (campo de nome ocupando a largura, "Criar grupo" embaixo de "Modelos prontos", "Editar sessão" na
  largura da sessão) não foram vistos na tela; só o código.

**Editor de mobilidade (no padrão do treino e da dieta, 19/11; plano `docs/planos/editor-de-mobilidade-no-padrao-do-editor.md`)**
- Topo num cartão só: no modelo, "Sobre o modelo" (`treinador/mobilidade/SobreAMobilidade`, `SobreOModelo`) com **Nome (~40%) e Descrição (~60%) lado a lado, alinhados pelo topo** (empilhados quando não cabem; a Descrição nasce com 1 linha, da altura do Nome, e cresce até 4 sem alça de redimensionar) e, embaixo, **"Orientações (opcional)" como campo normal na largura de leitura** (`LARGURA_TEXTO_CORRIDO`, 72ch; nasce com 2 linhas e cresce até 12, até 2.000 caracteres, ajuda "O aluno lê antes das seções."; `OrientacoesDaMobilidade`). **O link recolhível "Orientações ⌄" saiu (26/11)**, no modelo e no plano do aluno (onde o campo fica dentro da "Configuração do plano"): texto que o aluno lê antes das seções não fica escondido.
- Seções: `ItemDaListaDoEditor` com a alça (`ui/ArrasteDaLista`) na lista; empilhado, a alça vai ao cabeçalho do cartão.
  Mover é a alça ou o ⋯ ("Mover para cima/baixo"); o selo "Editando" fica só na lista.
- Painel da seção: faixa de 6 px na cor de ação só no inspetor; cabeçalho `superficie3` com "Seção N de M", o título
  editável ("Título da seção N"), ⋯ e "Excluir seção" (26/11: `Botao perigo` **ao lado do ⋯**, no cabeçalho; `PainelConfirmacao` só com itens; Desfazer). Os três editores excluem igual (26/11, fechamento): `Botao perigo` com ícone e rótulo ao lado do ⋯ ("Excluir refeição", "Excluir exercício", "Excluir sessão", "Excluir seção"); nome acessível "Excluir <objeto>: <título>" nos três (com dois-pontos; 26/11, terceira rodada).
- Itens em tabela como os alimentos da dieta: cabeçalho "#", "Nome", "Prescrição", "Vídeo" uma vez (`aria-hidden`),
  faixas `superficie2` de cantos 12 a 6 px, alça e número no começo, ⋯ (mover e "Excluir item") no fim; colunas
  **proporcionais na largura toda do editor, 35 / 35 / 30** (Nome, Prescrição e Vídeo; `flexGrow` 35, 35 e o resto, mínimo de 120 nas duas
  primeiras, 26/11; antes Nome e Prescrição 1,2 e Vídeo 1). Abaixo de 600 px da lista (painel de ~640), o item empilhado com os rótulos.
- Vídeo: vazio, o campo "Cole o link do YouTube"; válido e fora do foco, "Vídeo adicionado" com Abrir (nova aba) e
  Trocar; inválido, erro em vermelho pela 4.5 (Gustavo, 19/11: trava o salvar): contorno da faixa, borda do campo
  (`aria-invalid`) e o selo `perigo` "Link do YouTube inválido" ligado ao campo; a seção diz "Corrigir".
- Na tabela, a coluna Vídeo tem ~145 px em 1280 com o menu aberto: o placeholder é "Link do YouTube" e o selo
  "Link inválido" (o rótulo oculto do campo já diz YouTube), sem cortar nem quebrar; empilhado, os textos longos.
- **Três colunas em tela larga, com prévia ao vivo (26/11; `treinador/mobilidade/SecoesDeMobilidade`, `PreviaDaMobilidade`, `dominio/colunasDaMobilidade`):** a partir de 1440 de linha (medida na própria linha das colunas, o mesmo limiar do questionário; antes, da faixa `larga`) o editor tem **índice | seção | prévia**, pela regra das colunas abaixo. **Regra das colunas dos editores "índice + editor + prévia" (28/11, Gustavo; `dominio/colunasDoEditor.colunasComPrevia` e a linha `treinador/plano/ColunasDoEditor.LinhaComPrevia`): o espaço que sobra vai para as colunas, nunca para os vãos. O vão entre as colunas é fixo (24 px); o índice tem largura fixa (260 px, também na mobilidade); o editor é flexível até `LARGURA_EDITOR_DE_CAMPOS` (1400) e a prévia, de 440 até 720. O editor cresce primeiro, até o máximo; depois a prévia, até 720. O bloco inteiro (cabeçalho, barra e colunas, na mesma largura) para na soma dos máximos, 260 + 24 + 1400 + 24 + 720 = 2428 (`larguraDoBlocoComPrevia`), em Automática; em Limitada o teto é o de sempre, 1800. O que passar disso vira margem igual dos dois lados (o bloco fica sempre centralizado), nunca um buraco à direita.** Vale só para o questionário e a mobilidade (plano e modelo); treino, dieta, modelos, documentos, marca e importação seguem as regras deles. Embaixo da lista, o **Resumo** ("3 seções · 5 itens") e, no plano do aluno, a situação ("Publicado v1 · rascunho com alterações", "Publicado v1 · sem alterações" ou "Ainda não publicado"; o editor não conta as alterações). Abaixo de 1440 de linha, só índice e seção, sem prévia. A **prévia** mostra o que o aluno vê no celular, com os cartões da tela dele (`aluno/PecasDaMobilidade`: `CartaoDaSecaoDaMobilidade` e `CartaoDasOrientacoesDaMobilidade`, reaproveitados), sobre o estado atual do editor, salvo ou não, passado por `mobilidadeParaApi` (então mostra o que a publicação entrega: "—" sem prescrição, sem "Ver vídeo" com link inválido). O título e a explicação são **uma linha**, "Prévia · como o aluno vê o rascunho", com o ⓘ "Sobre a prévia" (`ui/DicaDeTexto`) levando a explicação. É `role=region` com esse nome, **só olha** (os cartões são `inert` e `aria-hidden`: fora do Tab e do leitor de tela, e o único controle é o ⓘ do título; a roda do mouse ainda rola a coluna), fica grudada abaixo da barra, com rolagem própria e altura limitada à janela, e **rola até a seção em edição** quando ela muda (não a cada tecla); a primeira seção volta ao topo, com as orientações à vista. Testes: `colunasDoEditor.test.ts` (larguras de 1200 a 3440) e, no e2e, `e2e/editor-mobilidade.spec.ts` (prévia de 440 em 1920 e de 720 em 3440, com o bloco de 2428 centralizado e a sobra em margens iguais). A prévia é só web. **Modelo de mobilidade (28/11; `treinador/mobilidade/SobreAMobilidade`, `ItemDeMobilidade`):** "Sobre o modelo" é o primeiro item do índice e o cartão no topo da coluna da seção, com Nome (1/3) e Descrição (2/3) lado a lado (a Descrição desce quando o cartão não tem ~620); o aviso do molde ("Este é um modelo do Planejamento…") fica no subtítulo do cabeçalho, não numa faixa no corpo; "Orientações" (plano e modelo) é um campo que acompanha o texto, de 3 a 8 linhas; os itens da seção usam Nome | Prescrição | Vídeo em 3 | 3 | 2 das colunas que crescem.

### 4.8 Seções que abrem e fecham (Gustavo, 18/11/2026; plano `docs/planos/secoes-nascem-fechadas.md`)

Padrão das telas novas e das reformadas. Vale para seção que abre e fecha: `CabecalhoDeGrupo` com `aoAlternar`, cartão
recolhível e "Mostrar mais".

- Nasce **fechada**. Se há uma seção só, nasce **aberta**.
- **Buscar** abre as seções com resultado; **limpar** a busca volta ao estado de antes da busca (não deixa tudo aberto).
- Abrem sozinhos: o item que a pessoa acabou de criar, o que tem erro apontado por "ir ao primeiro problema" e o destino
  de um link (`?secao=`, `?pastaId=`).
- **Não se guarda no aparelho**: cada vez que a tela abre, começa fechada.
- Exceção: telas de uso do aluno (treino do dia, dieta, lista de compras, histórico) ficam como estão.
- O menu lateral do treinador (grupos de navegação) é caso à parte: ver `docs/planos/menu-grupos-recolhiveis.md`.

### 4.9 Cabeçalho da ficha do aluno (Gustavo, 18/11/2026; plano `docs/planos/ficha-do-aluno-cabecalho.md`)

Peça própria da ficha (`treinador/CabecalhoDaFicha`); o `ui/Cabecalho` das outras telas não muda.

- **Linha 1:** seta de voltar sem moldura ("Voltar para Alunos", alvo de 44 px) e a trilha "Alunos › nome", a 8 px,
  centradas na vertical, também no celular. O desenho da seta fica na borda esquerda de tudo.
- **Linha 2, 16 px abaixo:** foto ou iniciais de **56 px em qualquer largura**, 16 px, o nome (`titulo`, o único h1) e, em
  texto suave, só as datas que existem (`dominio/cabecalhoDaFicha.linhaDeDatas`, fuso de Brasília): "Cadastro alterado
  em", "Último acesso ao app em" ou "Último login em" (login nunca é chamado de acesso) e "Último plano publicado em … por
  …". Dado ausente tira a parte; nunca "—" nem data inventada. Cada parte quebra inteira, com o "·" no fim dela.
- **À direita:** o selo da situação (`seloDaSituacao`: Ativo `sucesso`, Inativo e Anonimizado `neutro`, tabela 4.5), o WhatsApp
  (31/12; só com telefone válido), "Marcar compromisso" (31/12; secundário, com `AGENDA_ALTERAR` e aluno ativo) e o ⋯.
  Com o cabeçalho abaixo de 600 px (medido nele, não na janela), tudo desce para baixo do nome e o compromisso vira só o ícone. O Resumo não repete a
  situação.
- **Linha 3, 20 px abaixo:** as abas. **Uma borda esquerda só** para seta, foto, abas e cartões.
- **Foto (muda a regra de 11/11):** o círculo continua sendo o botão "Trocar foto" (abre a Folha "Foto de perfil"), mas o
  selo da câmera **some no estado normal** e só aparece com o mouse em cima ou com o foco do teclado (anel de foco visível
  no círculo; Enter e Espaço abrem a Folha). No toque não há hover: o selo não aparece, o nome acessível e a ação ficam.
  "Trocar foto" também está no ⋯, para quem não descobre o círculo.
- **Contato nos Dados do aluno:** "Copiar telefone", "Abrir WhatsApp" (`wa.me/55…` fora do app, sem token e sem texto) e
  "Copiar e-mail" como botões de ícone com moldura ao lado do valor, com o nome do aluno no nome acessível; sem valor, não
  aparecem.
- **Cartão "Redes sociais" (26/11; antes, em 25/11, era uma linha do cartão Contato com a `FileiraDeRedes` pequena):** um `Cartao` próprio **logo abaixo de "Contato e endereço"**, na mesma coluna e no mesmo nível de título, com a peça `ui/RedesSociais` (4.4). Na **leitura** só existe com pelo menos uma rede válida (só link https seguro vira botão; sem `ALUNO_LER` a API não as manda): mostra a fileira de botões redondos com o nome do aluno no nome acessível, e **o WhatsApp do telefone entra primeiro na fileira** quando o cartão aparece, saindo da linha do telefone (`BotoesDeContato comWhatsapp={false}`, ficando só o "Copiar telefone"); sem nenhuma rede o cartão some e o WhatsApp continua na linha do telefone. Na **edição e no cadastro** o cartão vai embaixo das duas colunas, na largura toda, com a `RedesSociais` em modo `campos` (21/12: as seis redes do aluno, `REDES_SOCIAIS_DO_ALUNO`, à mostra; apagar o texto remove), não aparece no aluno anonimizado, e o `PUT`/`POST` levam só a rede mexida (`redesDoAlunoParaEnvio`: em branco apaga, ausente não mexe; no cadastro novo, só o preenchido). O aluno guarda Instagram e TikTok só como usuário e YouTube, Facebook, LinkedIn e Telegram como link https normalizado (≤ 200). A ordem das colunas está na 4.10.
- **Editar dados é um passo do histórico** (`ui/historicoDasFolhas.usePassoNoHistorico`, como uma Folha): o voltar do
  navegador, a seta e o voltar do Android saem da edição para a leitura, na mesma aba; com alteração pendente vale o "Sair
  sem salvar?".
- E2e: `app/e2e/ficha-cabecalho.spec.ts` (390 e 1280 px; claro, escuro e Areia nas capturas).

### 4.10 Tela larga (Gustavo, 19/11/2026)

> **Cartões em colunas: vão fixo e distribuição estável (Gustavo, 15/12/2026) — vale sobre todo trecho abaixo que diga
> "a sobra vai para os vãos", "as colunas terminam juntas" ou "o último cartão estica para fechar".** (1) O espaço entre dois
> cartões da mesma coluna é SEMPRE o vão padrão da tela; nunca `space-between`, margem calculada ou sobra repartida para as
> colunas terminarem juntas. Se as colunas ficarem com alturas diferentes, a diferença fica no fim da coluna mais curta (só
> o cartão sozinho numa coluna pode crescer até a base, com o conteúdo no topo). (2) A coluna de cada cartão é decidida uma
> vez por faixa de largura e só muda quando a largura troca de faixa: mudar o conteúdo ou a altura (tamanho do texto,
> contraste, um cartão que carrega depois, um "Ver mais") não move cartão de coluna, e nada mede e redistribui em laço. Nas
> telas simples a ordem é fixa por número de colunas (Aparência e preferências: `dominio/arranjoDasPreferencias.ORDEM_POR_COLUNAS`);
> a alvenaria pela altura medida (`aluno/inicio/ColunasMedidas`) com `congelar` (ficha e Conta do aluno). Ficam de fora, por
> ora, o Início do aluno (`ColunasMedidas` sem `congelar`: o número de colunas sai das alturas com os dados) e o Histórico
> do aluno (`ColunasDoHistorico`, peso pela altura medida): não piscam (posição absoluta, sem remontar), mas uma mudança de
> altura ainda pode trocar cartão de coluna (pendência). O contêiner dessas colunas leva
> `data-colunas-livres` (o teste-guarda "sem faixa vazia" não cobra que terminem juntas) e o e2e `layout-estavel.spec.ts`
> (`e2e/layoutEstavel.ts`) confere que nada se mexe por 2 s e o vão padrão entre os cartões. Causa (15/12): a Aparência
> redistribuía pela altura medida; mover um cartão de coluna o remontava, o "Avisos no celular" voltava à altura 0 enquanto
> recarregava, a distribuição mudava de novo, e assim sem parar (a tela piscava e o cartão sumia).

> **Regra única "sem faixa vazia" (Gustavo, 07/12/2026) — vale sobre tudo o que esta seção diz de teto de largura no painel
> do treinador (4.19).** Os tetos de `LARGURA_FORMULARIO` (640), `LARGURA_EDITOR` (1040), `LARGURA_EDITOR_DE_CAMPOS` (1400),
> `LARGURA_MAXIMA` e `larguraDoBlocoComPrevia` (2428), o de 1212 do formulário com prévia, o de 1000/720 do editor de
> questionário (06/12 e 07/12) e o bloco centralizado de 1440 do Números/1464 dos Ajustes **deixaram de valer no painel**:
> o conteúdo ocupa a área toda ao lado do menu e a largura entre colunas é por proporção. Eles seguem valendo só em tela
> pública sem menu, folha e diálogo, e a "Limitada" (1800) só limita para quem a escolheu.

Regras para o treinador no monitor grande. Valores em `tema/tokens.ts`, `ui/useFaixaDeLargura.ts` e
`dominio/larguraDoConteudo.ts`.

- **As 4 faixas** (`faixaDeLargura`), medidas pela largura da **área de conteúdo** (o que sobra ao lado do menu), nunca
  pela da janela: `compacta` (< 1024 px, também antes da primeira medida), `normal` (1024 a < 1600), `larga` (1600 a
  < 2400) e `ultralarga` (≥ 2400; `LARGURA_FAIXA_NORMAL`, `_LARGA` e `_ULTRALARGA`). A mesma tela cai em faixas
  diferentes com o menu aberto, recolhido (trilho) ou minimizado, e isso é o esperado. Na `ultralarga` a `Tela` sobe o
  recuo lateral para 48 px (`respiroLateralDaTela`), sem baixar um `folga` maior que a tela já peça.
- **Código novo mede pela área de conteúdo com `useFaixaDeLargura`.** Devolve `{ largura, faixa, aoMedir }`: o
  `aoMedir` vai no `onLayout` da raiz da tela ou da grade. A janela não sabe quanto o menu ocupa, então
  `useWindowDimensions` não serve para decidir o layout do conteúdo. Os usos antigos dele (cerca de 63 arquivos hoje)
  migram aos poucos, quando a tela for mexida: migra quem decide layout de conteúdo pela largura; modais, teclado e
  detecção de celular podem continuar na janela. A `TelaDoEditor` só usa a janela menos o menu para
  estimar o primeiro quadro, até a medida chegar, e passa a valer a medida. **Exceção registrada (26/11): Configurações** decide as duas colunas pela largura da **janela** (`useDuasColunas`, janela ≥ `LARGURA_FAIXA_NORMAL`), não pela área, porque o pedido é duas colunas já em 1280 e, com o menu aberto, 1280 de janela dá ~1040 de área, que ainda seria `compacta` (ver "Equipe, Configurações…" abaixo).
- **Layout dentro de uma tela: `useFaixaDaTela()`** (`ui/Tela`, 23/11). A `Tela` já mede a faixa da área (antes do recuo
  lateral) e a expõe por contexto; quem decide o layout por dentro dela lê a faixa dali (fora de uma `Tela`, `compacta`).
  O `useFaixaDeLargura` medido por dentro do recuo não chega à `ultralarga` em 2560 px (o recuo de 48 px tira 96). A faixa
  vem da área; com a preferência "Limitada" o teto só segura o conteúdo. (O painel fixo das Cobranças, exemplo antigo, saiu
  em 14/12: a cobrança abre no modal em toda faixa.)
- **Espaço extra vira colunas, nunca elementos esticados.** Campo, botão, linha de lista e cartão de texto não ganham
  largura só porque ela existe: sobrou espaço, entra outra coluna (o `Grade` mede a si mesmo e escolhe 1, 2 ou 3 colunas;
  o Início escolhe de 1 a 6 por `colunasDaGrade`, com teto por faixa de 3, 4, 5 e 6).
- **Texto corrido em ~72 caracteres por linha** (parágrafo, descrição, resposta): `LARGURA_TEXTO_CORRIDO` em
  `tema/tokens.ts`, `72ch` na web e 660 px no nativo, usada hoje na Ajuda. Quem escrever texto corrido novo numa tela
  larga usa a mesma constante.
- **Formulários curtos em `LARGURA_FORMULARIO`** (640 px, `tema/tokens.ts`): a tela declarada até esse valor não estica,
  em qualquer preferência (telas declaradas abaixo de `LARGURA_MAXIMA` mantêm o teto próprio: formulário curto 640, editor
  de uma coluna `LARGURA_EDITOR` 1040; as telas do aluno não têm mais teto próprio desde 27/11, `TelaDoAluno`).
- **Modais e folhas: sem mudança.** Seguem as larguras da variante (4.6, P1: 480, 600 e `LARGURA_EDITOR`) e não usam a régua.
- **Exceção ao token por tema: a mesa da prévia de documento (26/11).** `MESA_DA_PREVIA` (`#7A7F87`, `tema/tokens.ts`) é
  o mesmo cinza neutro em todos os temas, porque o papel do PDF é sempre branco: a folha passa 3:1 sobre a mesa e a mesa
  passa 3:1 sobre a página de todo tema (`tokens.test.ts`). Só na prévia de documento (editor dos PDFs, `PreviaNaMesa`);
  nada mais usa este token.
- **Preferência "Largura do conteúdo"** (Ajustes › Aparência e preferências, `ui/PreferenciasDoApp`): **Automática**
  (padrão) deixa listas, painéis e editores em duas colunas sem teto; **Limitada** os segura em `LARGURA_MAXIMA` (1800 px).
  Fica no aparelho, em `treinos:<usuarioId>:preferencias`, campo `larguraConteudo` (`AUTOMATICA` | `LIMITADA`,
  `dominio/preferencias.ts`). Só decide o teto (`larguraMaximaDoConteudo`); não muda as faixas. As três colunas dos
  editores de treino e de dieta só existem em Automática; as do editor de questionário são medidas no próprio editor e abrem
  também em Limitada (1800 px comportam as três).
- **Preferência "Cor das séries"** (25/11, logo depois de "Detalhes abrem"): Cor do tipo (padrão) ou Cor de ação; regra na exceção das séries do treino (P5).
- **Preferência "Detalhes abrem"** (24/11, ao lado da "Largura do conteúdo"): **Na lateral** (padrão, como era) ou **No
  centro**; campo `detalhesAbrem` (`LATERAL` | `CENTRO`, `dominio/preferencias.ts`, mesma chave por usuário). Vale na
  `Folha` pela variante `detalhe` (uma prop nas folhas de detalhe, não tela por tela): no PC, "No centro" abre a janela
  centralizada com `LARGURA_FOLHA_LARGA` (800), véu escurecido, o mesmo cabeçalho, rodapé e botões, altura do conteúdo com
  rolagem interna; no celular nada muda. Folhas de detalhe: Meu perfil, Meus dados, Trocar senha e Aparência da Conta do aluno e
  "Mostrar votos" da Comunidade. Não mudam: o painel de filtros (`LARGURA_PAINEL_LATERAL`, 460), o modal da cobrança
  (`ModalDaCobranca`, 760 px no centro sempre, D18 de 14/12: não usa a variante `detalhe`) e os formulários e escolhas que
  já abrem no centro. A preferência é lida na abertura da folha (a de Aparência não pula de lugar ao trocar a opção).
- **Regra: editor de uma coluna de campos não passa de ~1400 px.** Quando o editor tem uma coluna de campos (lista à
  esquerda, painel do item ao lado), limita-se a **largura do painel** a `LARGURA_EDITOR_DE_CAMPOS` (1400 px,
  `tema/tokens.ts`), alinhado à esquerda, junto da lista; nunca se alargam as colunas nem se esticam os campos para
  ocupar a sobra. O que sobra à direita fica vazio. **Em 25/11 (noite) a regra saiu do treino e da dieta**, onde sobrava
  uma faixa vazia à direita: o inspetor do exercício (`InspetorDoExercicio`) é flexível e ocupa o que resta da lista (e do
  Resumo da sessão, na `ultralarga`) até a borda do conteúdo, sem teto, e o editor de dieta tem a refeição flexível entre
  a lista e o Total do dia (ver 4.7, "Editor de dieta"), de modo que as colunas preenchem a largura nas faixas normal e
  larga. A regra continua valendo no editor da mobilidade (`SecoesDeMobilidade`, plano e modelo: o editor para em 1400; a prévia ao vivo, a partir de 1440 de linha, cresce até 720 e, passado o bloco de 2428 (Limitada: 1800), a sobra vira margem igual dos dois lados: regra das colunas de 28/11, 4.7),
  e não vale no formulário de edição da ficha, que ocupa a aba em qualquer largura (D1 de 25/11; 21/12).
- **Três colunas na `ultralarga`** (exemplos que já existem): editor de treino (lista, inspetor flexível e `ResumoDaSessao` fixo ao
  lado), só com "Largura do conteúdo" Automática (`useTresColunas`); o editor de dieta (lista, refeição e `TotalDoDia` fixo, ~400 px na
  `larga` e ~460 na `ultralarga`) abre as três colunas já na faixa `larga` e também em Limitada (4.7, "Editor de dieta"); o editor de mobilidade (índice de 260, seção até 1400 e **prévia ao vivo** de 440 a 720, fixa ao rolar) abre as três a partir de 1440 de linha (28/11; antes, da faixa `larga`; 4.7, "Editor de mobilidade");
  Resumo do aluno (Atividade recente como 3ª coluna quando cabem três de 640 px, 2560 com o menu aberto em diante) e Ajuda (índice de 260, coluna principal e, com área de 1760 ou mais, a coluna "Perguntas frequentes"; 28/11, 1760 desde o lote de 30/11, ver "Lote de 28/11" abaixo; vale também para a Ajuda do aluno, mesmo componente).
- **Lista de alunos: selos e tags na mesma linha (25/11).** Primeiro o selo de situação ("Cobrança vencida", "Inativo", "Sem acesso"), depois até 2 tags e o "+N" (`treinador/SelosETagsDaLinha`, `dominio/selosDaLinhaDeAluno`); se não couberem, quebram para a linha seguinte. O "+N" é um botão próprio, irmão do link da linha (desenho dentro do link, botão transparente de 44 px por cima, fora do `<a>`), que abre as outras tags numa caixa ancorada (um chip por linha, mesmas cores) com Enter, Espaço, clique ou toque; Esc, toque fora, nova ativação ou X fecham e devolvem o foco; o anel do teclado fica na pílula do "+N"; o `title` é só reforço do mouse; o nome da linha diz "Tags: A, B e mais N" e o botão diz "Mais N tags: C, D".
- **Biblioteca (25/11).** *Outros:* o título da linha é o nome em negrito e, só se o princípio ativo for outro (comparado sem caixa e sem acento, `dominio/ergogenicos.tituloDoErgogenico`), " / princípio ativo" no mesmo tamanho, peso normal e cor suave; a linha de detalhe vem sem rótulos ("200 mg/ml · 10 ml", `detalheDoErgogenico`): campo vazio some e, sem os dois, não há linha; nunca "—". Editar item: Nome e Princípio ativo primeiro e, embaixo, Categoria na peça compartilhada `treinador/SeletorDeCategoria` (a mesma da Vitrine: `EscolhaSuspensa` com busca sem acento e sem caixa, "Sem categoria" primeiro, as categorias e "Criar categoria “x”" com "Categoria nova" só quando o texto não é uma que já existe; a existente fica com a grafia dela, `dominio/seletorDeCategoria.categoriaDoDigitado`); em Outros criar só usa o texto digitado (limite de 60), sem API; Concentração e Apresentação com placeholder; o cartão Observação não repete o rótulo do campo. *Editar alimento › Lista de compras:* FC e FCc um por linha, na largura toda do cartão; "Sugerir pelo nome" no cabeçalho e a estimativa embaixo. *Copiar do catálogo pronto:* mesma linha de detalhe, legenda (com "Tr = traço" só quando aparece) e filtros com chips das abas Exercícios e Alimentos, filtro "Na biblioteca" (Todos · Ainda não · Já tenho) na API e selo neutro "Já na biblioteca" com a caixa desabilitada. Em Exercícios, desde 21/12: topo numa linha só, linhas de altura fixa, "Já na biblioteca" sem caixa (✓ neutro) e instruções numa janela (fotos ao lado do texto na tela larga); o selo com a caixa desabilitada ficou só em Alimentos.
- **Editor com índice e prévia ao vivo** (questionários de Anamnese, Atualização e Inscrição, 24/11; peça
  `treinador/questionarios/EditorQuestionario`, regras em `dominio/indiceDoQuestionario.ts`; e2e
  `e2e/editor-questionario-tela-larga.spec.ts`). O editor usa o mesmo contêiner das outras telas (`TelaDoEditor` com
  `larguraDoBlocoComPrevia`: teto de 2428 em Automática e 1800 em Limitada, sempre centralizado, com cabeçalho, barra e colunas na mesma largura, 28/11) e a barra fixa tem a largura do
  conteúdo. A medida é a da área do próprio editor (`onLayout`, como o `MuralComLateral`), só na web:
  - **abaixo de 1000 px:** só o editor, com as abas Editar e Prévia (celular e tablet nunca mudam; 1280 de janela com o
    menu aberto mede ~990 px de área e fica aqui);
  - **1000 a < 1440:** índice de 260 px à esquerda, fixo ao rolar (`sticky`, `top` de 80 px, logo abaixo da barra, como o
    resumo do treino), e o editor no resto; as abas continuam (1536 de janela, o notebook a 125%, cai aqui);
  - **1440 em diante:** índice, editor e a **prévia ao vivo** (fixa ao rolar, com rolagem própria: um `RolagemComTopo`
    dentro da coluna, para o "Avançar" e os erros rolarem a coluna e não a página); as abas somem. **Regra das colunas dos editores "índice + editor + prévia" (28/11, Gustavo; `dominio/colunasDoEditor.colunasComPrevia` e a linha `treinador/plano/ColunasDoEditor.LinhaComPrevia`): o espaço que sobra vai para as colunas, nunca para os vãos. O vão entre as colunas é fixo (24 px); o índice tem largura fixa (260 px, também na mobilidade); o editor é flexível até `LARGURA_EDITOR_DE_CAMPOS` (1400) e a prévia, de 440 até 720. O editor cresce primeiro, até o máximo; depois a prévia, até 720. O bloco inteiro (cabeçalho, barra e colunas, na mesma largura) para na soma dos máximos, 260 + 24 + 1400 + 24 + 720 = 2428 (`larguraDoBlocoComPrevia`), em Automática; em Limitada o teto é o de sempre, 1800. O que passar disso vira margem igual dos dois lados (o bloco fica sempre centralizado), nunca um buraco à direita.** Vale só para o questionário e a mobilidade (plano e modelo); treino, dieta, modelos, documentos, marca e importação seguem as regras deles.
  - **Índice:** `role=navigation` "Seções do questionário", "Nesta página", "Instruções" e cada seção com a contagem
    ("10 perguntas"), selo "Corrigir" quando o último publicar apontou a seção ou uma pergunta dela; o item à vista (lido na
    rolagem da página, `itemVisivel`; no fim da rolagem, o último) tem a seleção neutra da Ajuda (`superficie3`, negrito,
    indicador da marca) e `aria-current="location"`. Tocar abre as perguntas da seção (o acordeão que existe; a seção em si
    não fecha), rola até ela logo abaixo da barra (`TelaDoEditor.mostrarAbaixoDaBarra`, que conta com a barra já
    grudada no topo, mesmo com a página no início), põe o foco no título e leva a prévia junto. Os itens formam uma lista
    (`role=list`) e o índice tem a altura da área visível, com rolagem própria. **Embaixo das seções (28/11), sem deixar a
    coluna vazia** (`dominio/resumoDoQuestionario`): "Resumo" (14/12, plano `docs/planos/resumo-do-questionario.md`:
    Seções, Perguntas e Obrigatórias em cartões pequenos e neutros, no desenho dos da mobilidade, dois em cima e o terceiro
    na linha toda quando os três não cabem; a barra fina "N de M obrigatórias" em `acao` sobre `acaoSuave`, só informativa;
    e o selo da publicação, `seloDaPublicacao`: "Publicado · v1" verde com "sem alterações", "Alterações não publicadas"
    âmbar com "v1 publicada em dd/mm", "Rascunho" neutro com o ponto; o mesmo selo e texto no cabeçalho do editor com tudo
    salvo; o âmbar é pedido do Gustavo e vale só neste editor, contra a D12; o editor não conta as alterações, só sabe se
    há) e, se houver, "Para publicar" com um link por tipo de
    problema ("1 pergunta sem texto"), contado ao vivo pelo validador da publicação (`validarQuestionario`); o link abre a
    pergunta e leva até ela, com o foco. Os selos "Corrigir" seguem só o último publicar. Na Inscrição, "Seu contato · N
    campos fixos" (os do cartão "Seu contato" da prévia, sem os escondidos no link; `camposDoSeuContato`)
    vem antes das Instruções, só nas três colunas, e leva a prévia até os campos fixos; a pergunta parecida com o campo fixo
    Instagram também entra como problema ("1 pergunta repete o campo fixo Instagram"), e o "Remover pergunta" do aviso é
    `perigo` tonal.
  - **Prévia ao vivo:** o mesmo `PreviaDoQuestionario` da aba (título e explicação numa linha, "Prévia · como o aluno vê
    o rascunho", com o ⓘ "Sobre a prévia"), numa moldura com o fundo da tela do aluno, na largura da coluna (até 720); atualiza a cada
    mudança; ao editar uma seção (ou tocar no índice) vai até ela (na anamnese, à página dela). Na Inscrição, os campos
    fixos da página pública (`CamposFixosNaPrevia`, sem os escondidos no link) vêm antes das perguntas.
  - Somente leitura (sem `QUESTIONARIO_ALTERAR` ou arquivado): só a prévia, como antes, em qualquer largura.
- **Lote de 28/11, telas largas e cores das tags (Gustavo; plano `docs/planos/telas-largas-e-cores-das-tags.md`).** Regra geral: nenhum lado da tela fica vazio; as colunas crescem até o máximo de cada uma e o que sobra vira margem igual dos dois lados, com o cabeçalho (título e botões) e o corpo na mesma largura. Os limites abaixo valem pela **área do conteúdo** (`useAreaDaTela().largura`, que muda quando o menu abre ou fecha) e foram ajustados tela a tela; as quatro faixas globais (compacta, normal, larga, ultralarga) **não mudaram**. O cabeçalho do Financeiro é o mesmo em todas as abas.
  - **Padrões do acompanhamento** (`dominio/colunasDoAcompanhamento`): 3 colunas a partir de 1440 de área (Atualização e Peso, 460 | Ciclo menstrual flexível, em grade 2×2, até 1320 | "Como a aluna vê", de 360 a 440, fixa ao rolar); 2 colunas de 900 a 1439 (a prévia embaixo das fases); 2 colunas iguais de 680 a 899 (27/12, #57: a prévia num cartão no fim da esquerda); 1 coluna abaixo de 680 (só aqui o ciclo recolhe). O bloco para em 2268 (460 + 1320 + 440 + 2 × 24) e fica centralizado com o cabeçalho. Em 1280 de janela a área é ~708 e a tela fica em 2 colunas de ~342.
  - **Contratos** (`dominio/arranjoDosContratos`): "Modelos de contrato" (flexível, até 1400) com "Prazo para assinar" (400) ao lado a partir de 1280 de área; abaixo, uma coluna. "Campos que o app preenche" em grade auto-fill de células de 280, na largura toda do bloco. O bloco para em 1832 (1400 + 32 + 400) e fica centralizado.
  - **Lembretes** (11/12, pedido do Gustavo; `dominio/colunasDosLembretes`, `treinador/financeiro/lembretes/ColunasIguais`; a mesma aba na tela Financeiro e em Configurações): uma pilha de linhas na largura da área. Linha 1, o cartão "Lembretes por e-mail" (selo "Ligados"/"Desligados" e o interruptor geral no cabeçalho) com três colunas iguais, Antes do vencimento · No dia · Depois do vencimento, cada uma com o interruptor do momento, o "Quando mandar" ("3 dias antes", "1 dia depois") e a prévia do e-mail daquele momento; com os lembretes desligados, tudo no cinza do desabilitado e o momento ligado diz "Ligado quando ativar" (`dominio/telaDosLembretes.estadoDoMomento`); a prévia que não sai fica no cinza do desabilitado com o selo "Desligado". Linha 2, "Avisar-me quando um aluno atrasar" e "Pausar o acesso automaticamente" lado a lado com a mesma altura. Linha 3, "Quem recebe e por onde" em 4, 2 ou 1 coluna. As colunas saem da largura da área da `Tela` (já medida quando os dados chegam; a aba fica invisível até a medida, sem salto de uma coluna para três): momentos em 3 com corpo de cartão ≥ 636 (196 por coluna; cabe em Configurações a 1280), atraso em 2 a partir de 624; abaixo, empilhado.
  - **Recebimento** (`dominio/recebimento`): da faixa larga em diante, formas de recebimento (480, com a homologação do Overtraining Pay embaixo) | "Integrações externas" (o que sobra; InfinitePay e Kiwify lado a lado quando cabem dois cartões de 480) | "O que o aluno vê" (400, na altura do conteúdo; desde 22/12 as peças reais do aluno com dados de exemplo, por situação: A vencer, Vencida, Acesso pausado, Paga); abaixo, uma coluna. As integrações só recolhem abaixo da faixa normal. Um "Salvar" para a tela toda, que grava em sequência cada parte alterada.
  - **Ajuda** (`dominio/colunasDaAjuda`, `ajuda/ColunaDasPerguntas`): "Perguntas frequentes" vira uma coluna à direita, em sanfona, de 420 a 560 (cresce com a tela), fixa ao rolar, que a busca filtra junto com os assuntos; entra com área de 1760 ou mais (era 1900; baixou no lote de 30/11 para aparecer também com "Largura do conteúdo" Limitada, 1800). A grade dos assuntos é auto-fill de células de 240. Com "Largura do conteúdo" Limitada (1800) a coluna aparece. O conjunto (índice 260 | principal | perguntas) ocupa a área, com o cabeçalho na mesma largura; no artigo, o texto (760) e o "Nesta página" ficam centrados na coluna principal.
  - **Termos e privacidade** (`dominio/colunasDosTermos`, refeito em 11/12, `docs/planos/termos-coluna-de-leitura-11-12.md`): cabeçalho com título, versão e aceite, selo "Rascunho em revisão" só para a equipe e "Baixar PDF" à direita; abas "Termo de uso | Aviso de privacidade" no link (`?aba=`). Texto numa coluna de até 720 px (corpo 16, entrelinha 26), nunca em várias colunas. Índice ao lado a partir de 932 px de área (abaixo vira "Ir para seção", recolhível); notas do advogado à direita a partir de 1304 (abaixo sobem para cima das abas), só para a equipe. O bloco para em 1400 e fica centralizado na rota inteira (`/treinador/termos`) e na releitura do aluno; no item de Configurações (ao lado do menu) encosta à esquerda, junto do menu, e a sobra fica só à direita (Gustavo, 11/12; `TelaDosTermos embutida`). Releitura do aluno, aceite e páginas públicas usam a mesma coluna (`TelaPublica largura`). A seção ativa do índice é a última cujo título já passou de 30% da altura da tela; no último trecho da rolagem essa linha desce até a base, para as seções curtas da última tela também acenderem (`termos.secaoAtiva`, 27/12; vale também na Ajuda).
  - **Filtros do Escolher exercício** (`dominio/painelDeFiltrosDaEscolha`, `treino/PainelDeFiltrosDaEscolha`), pela largura da **janela** (a folha é um modal): a partir de 1440, o painel de 400 fica ao lado da lista (lista de 640 a 960) e cada mudança vale na hora, após 150 ms (sem Cancelar nem "Mostrar N"); de 1024 a 1439, o painel entra por cima da lista, na mesma folha, com o rascunho e o rodapé "Limpar filtros · Cancelar · Mostrar N"; abaixo de 1024, a etapa da folha de sempre. Ao lado, o painel fica **sempre aberto** (03/12, Gustavo): sem ✕ no cabeçalho, sem o botão "Filtros" na barra e sem lembrar aberto ou fechado (a chave `treinos:escolher-exercicio:filtros-abertos` saiu); Esc e fundo fecham a folha. Por cima e na etapa, o botão e o ✕ continuam. **É a exceção à regra de 4.6 P2 ("sem folha Filtros com efeito na hora"), só neste modo.**
  - **Prévia das séries** (`dominio/lugarDaPrevia`): na série aberta do editor de séries, a prévia do aluno abre ao lado a partir de 1360 de largura da coluna das séries na preferência Automática (antes 920: no notebook apertava o formulário) e abaixo disso fica minimizada; em "Sempre aberta", ao lado a partir de 1100 e embaixo do formulário abaixo disso; em "Sempre minimizada", o formulário usa a largura toda. Preferência local "Prévia do aluno no editor de séries" (4.15); Minimizar e Prévia no editor gravam as duas fixas.
  - **Tags dos alunos** (`dominio/arranjoDasTags`, `tema/tokens.PALETA_DAS_TAGS`, V119): lista flexível até 1000 e painel da tag escolhida de 400 a 520, fixo ao rolar (a lista cresce primeiro; o bloco para em 1544 e fica centralizado); abaixo da faixa normal o painel vira folha. São 10 cores com nome (Cinza, Vermelho, Laranja, Âmbar, Verde, Verde-água, Ciano, Azul, Roxo, Rosa), sem seletor livre; texto do chip 4,5:1 sobre o fundo e bolinha 3:1. O chip leva só o nome, sem ícone, mesmo no vermelho e no âmbar (é etiqueta, não status). A tag nova nasce na primeira cor que nenhuma usa.
- **Colunas independentes** (Ficha › Dados, 24/11): quando os cartões de duas colunas têm alturas diferentes, cada coluna é uma pilha própria com o mesmo vão. Os cartões de uma coluna não se alinham por linha com os da outra; uma proporção vale para a página toda (3:2 na ficha); a sobra fica só no fim da coluna mais curta. Não usar linhas com proporções diferentes (1:1 em cima, 2:1 embaixo), que deixam vão embaixo do cartão mais curto de cada linha.
- **Revisão de 24/11, regras que saíram da varredura** (planos `docs/planos/tela-larga-revisao-*.md`; e2e `e2e/tela-larga-*.spec.ts`):
  - **Início, Alunos, Atualizações, Números:** o Início escolhe de 1 a 6 colunas por `colunasDaGrade`, com teto 3 (`compacta`), 4 (`normal`) e 6 (`larga` e `ultralarga`), limitado pela coluna mínima (6 a partir de ~1916 px de painel; 5 em 1920). Alunos põe os cartões de grupo em duas colunas quando cada metade tem ≥ 1000 px de lista (`dominio/gruposEmDuasColunas`); Atualizações põe as linhas numa `Grade` de colunas iguais (célula ≥ 440 px, até 6; `dominio/colunasDaListaDeAtualizacoes`; cartões da mesma largura e altura em todas as linhas, sem esticar a última); Números segura indicadores e colunas num teto próprio de 1440 px, centralizado, em qualquer preferência (02/12, `docs/planos/numeros-largura-02-12.md`).
  - **Grade de quantidade fixa** (os 12 meses do Ano da Agenda) usa por linha o maior divisor do total que cabe (`mesesPorLinhaDoAno`: 12, 6, 4, 3, 2, 1), nunca 8 + 4. No Dia da Agenda a grade de horas e o "Dia inteiro" dividem a largura (3:2; 22/12; sem item de dia inteiro, só a grade) e os blocos param em `LARGURA_TEXTO_CORRIDO`. A Vitrine, na faixa larga, põe a grade de itens e a Página pública numa coluna fixa de 380 px ao lado, sem teto; abaixo disso a Página pública fica empilhada, até 640 px.
  - **Vitrine do treinador (24/11; plano `docs/planos/vitrine-categorias.md`):** grade de `CartaoDoProduto` (foto 1:1 ou ícone neutro, nome, "Categoria · Digital/Físico", preço com o especial e o original riscado, selo neutro "Inativo" e "Na página pública", Editar `secundario`); a partir de 600 px de grade, quantas colunas couberem com mínimo de 240 px (os cartões dividem a largura toda; com poucos itens por categoria sobra espaço à direita e o cartão não estica), abaixo uma coluna compacta com foto de 88 px; **agrupada por categoria** com subtítulo ("Sem categoria" por último; sem subtítulo se não há categoria nenhuma); reordenar dentro do grupo por arrastar (`ArrasteDaLista`, `PUT /vitrine/itens/ordem` com a lista completa) e por ⋯ → Mover para cima/baixo; "Organizar categorias" (`secundario`) ao lado de "Novo item"; cabeçalho "N item(ns) · até 30. Os alunos veem só os ativos, nesta ordem." ("0 itens · até 30", "1 item · até 30"). A `FolhaDoItem` é folha média (`LARGURA_FOLHA_LARGA`) em seções Item (foto à esquerda, ≈ 180 px; Nome, Categoria, Descrição com contador 0/300; Tipo Digital · Físico e, só no Digital, a nota de que no celular o item digital mostra só foto, nome e descrição), Preço (Preço, Preço especial e Até numa linha; especial e Até ficam desabilitados com o motivo "Informe o preço para usar o preço especial." e apagar o preço limpa os dois), Onde comprar (Cupom e Link lado a lado) e Visibilidade; no celular, uma coluna com a foto em cima. A foto é a peça nova **`ui/AreaDeFoto`** (quadrada 1:1, `lado` 180; vazia = quadro tracejado inteiro clicável com "Escolher foto" + dica e aceita soltar arquivo na web, com "Solte para usar" no arraste e anel de foco no teclado; preenchida = prévia montada por quem usa + "Trocar" `secundario` + "Remover" `perigoTexto`; erro sob o quadro com "Tentar de novo"; não lê arquivo nem chama a API). O `CampoCategoria` usa a peça compartilhada `treinador/SeletorDeCategoria` (a mesma de Biblioteca › Outros) e cuida do que é da Vitrine: cria pela API, limite de 40, teto de 30, "Criando a categoria…"; sem categoria nenhuma, sugere por tipo (Físico: Roupas, Calçados, Acessórios, Livros; Digital: E-books, Cursos, Guias, Serviços) e só cria ao clicar. A vitrine do aluno separa por categoria na ordem definida, com subtítulo só quando há categoria (`CartaoDoItem` ganhou a prop `nivel`).
  - **Lista de linhas em colunas** (`treinador/ListaEmColunas`, `dominio/listaEmColunas`): a lista mede a si mesma e, quando cabem duas ou três colunas de pelo menos `minimo` px (560 na Biblioteca, 720 nos modelos do Planejamento), divide as linhas de cima para baixo, cada coluna uma `ListaDeLinhas` com as mesmas divisórias; teto de 3, nunca coluna vazia, com poucos itens a vaga fica vazia à direita. Campos de topo dos editores de modelo param em `LARGURA_EDITOR`; a busca do Planejamento, em 480 px.
  - **Interessados, Financeiro, Importação:** Interessados › Indicadores põe os oito números numa linha a partir de ~1840 px de grade e, a partir de 2448 px, Perdas, Origem, Como contamos e Limites lado a lado (`dominio/colunasDeInteressados`); Financeiro › Visão geral abre uma coluna de apoio (renovações, próximos, líquido e resultado do mês) quando o contêiner passa de 1800 + 16 + 480 px, medido pelo contêiner, então não abre em Limitada (`dominio/colunasDaVisaoGeral`); Planos vai a 5 colunas a partir de 2000 px e 6 a partir de 2400; os assistentes da Importação (planilha completa e etapas sem tabela) param em `LARGURA_EDITOR_DE_CAMPOS`, à esquerda, menos o Mapeamento; a importação assistida deixou o teto em 25/11 (próximo item).
  - **Importação assistida (25/11, refeita em 26/11; D2 de `docs/planos/ajustes-da-tarde-25-11.md`):** sem o teto de 1400: envio e conferência ocupam a largura do conteúdo (`app/treinador/importacao/assistida.tsx`, `LARGURA_LISTA`). **A `LateralDaImportacao` (resumo da sessão e próxima etapa numa lateral) foi apagada**; no lugar, a tela é uma trilha de cinco etapas. Ordem: **"Enviar arquivos ou texto" primeiro** e **"Importações em aberto" abaixo, só se houver**. Sem "O que importar" (D3, 28/11); o Dicionário da importação fica no hub de Configurações (grupo Dados). A área de soltar (`AreaDeSoltarArquivos`, 180 px) tem "Escolher arquivos" (primário) e "Colar texto" (secundário) e os limites reais da API (`FORMATOS_E_LIMITES`: PDF, DOCX, XLSX ou CSV · até 20 arquivos, 900 KB cada e 8 MB no total); cada importação em aberto é **uma linha** (`LinhaDeImportacaoEmAberto`: data e hora, selo com ponto, contagens, prazo, "Retomar" `acao`, ⋯ "Descartar" com confirmação; selos por `dominio/importacaoAssistida.seloDaSessao`: Em revisão e Recebendo arquivos âmbar, Com erro vermelho, Processando neutro; prazo em `prazoDaSessao`). **Desde 10/12 (`docs/planos/importacao-assistida-etapas-10-12.md`) a coluna e o "um botão da próxima etapa num lugar só" abaixo saíram:** a trilha das etapas fica no topo em toda largura (clicável, sem grudar) e cada etapa é uma seção numerada com o botão dela (Ler na 2, Gravar na barra do fim da 4). O registro de antes, para a história: **Coluna "Etapas da importação"** (`EtapasDaImportacao`, `ColunaDasEtapas`): a partir da faixa `larga` (1600 px de área, `useFaixaDaTela`), 360 px com vão de 32, `role=complementary`, fixa ao rolar na web (`position: sticky`, altura máxima da janela, rola por dentro), com as cinco etapas em passo a passo vertical (`ETAPAS_DA_IMPORTACAO`: 1 Enviar arquivos ou texto, 2 Ler e separar por aluno, 3 Conferir termos e dúvidas, 4 Escolher o que gravar, 5 Confirmar); a atual no círculo `acao` cheio, as concluídas com ✓ neutro, as próximas só com contorno, e as contagens da sessão embaixo de cada uma ("—" onde ainda não há dado, nunca zero; `contagensDasEtapas`); sem sessão, a linha curta de cada etapa e "Comece aqui" na 1. **Abaixo de 1600** vira a **linha compacta 1 · 2 · 3 · 4 · 5** acima dos cartões, com `aria-current="step"` na atual. A etapa vem da máquina de estados da sessão (`etapaDaImportacao`): sem sessão ou sem arquivo, 1; `RECEBENDO`, `PROCESSANDO`, `ERRO` e lida sem aluno encontrado, 2; `REVISANDO` com termo pendente, 3; sem termo pendente, 4 até a seleção valer e 5 com ela; `CONCLUIDA`, 5. **Um botão da próxima etapa por vez, num lugar só:** na faixa `larga` ele mora na coluna das etapas e é `acao` (ação de apoio ao lado); abaixo, nos cartões, é o `primario`. "Termos para conferir" segue a `Tabela` compacta (`TermosParaConferir`, cartões abaixo de 760 px) com a correção aberta embaixo da própria linha. "Retomar" por linha é `acao` por pedido do Gustavo, apesar da regra de 24/11 (botão repetido em cada linha fica `secundario`): divergência registrada. Não conferido no aparelho nativo.
  - **Equipe, Configurações, WhatsApp, Ajustes:** Configurações em duas colunas (26/11, o novo parágrafo logo abaixo; o hub em colunas empilhadas de 25/11, `Alvenaria`, saiu); Equipe (25/11): Perfis é grade de cartões de pelo menos 360 px na largura toda (4 numa linha em 3440, botões na mesma base) e, da faixa larga em diante, Membros é `Tabela` (Membro com o espaço extra, as outras colunas com largura fixa) com uma coluna de 360 px ao lado (`treinador/equipe/LateralDosMembros`: Convites pendentes, sem duplicar na tabela, e Equipe por perfil, que filtra); a Auditoria e as listas curtas de configuração continuam em `LARGURA_MAXIMA`; WhatsApp oficial: Conexão em `LARGURA_FORMULARIO` com os Modelos ao lado; Ajustes centra em 1464 px.
  - **Configurações em duas colunas (26/11; plano `docs/planos/configuracoes-centralizadas.md`):** a partir da faixa normal medida pela **janela** (≥ `LARGURA_FAIXA_NORMAL`, 1024 px; **exceção à regra de medir a área**, 4.10 acima), as Configurações são **menu à esquerda (300 px, `LARGURA_DA_COLUNA`, com a busca fixa no topo) e o item aberto à direita**. Rotas aninhadas `app/treinador/configuracoes/_layout.tsx` (`LayoutDasConfiguracoes`: o `Slot` fica sempre no mesmo lugar da árvore, senão cruzar 1024 px remontaria o navegador), `index.tsx` (abre o primeiro item que o perfil vê, sem empilhar histórico) e `[item].tsx` (`TelaDoItem`); a antiga `configuracoes.tsx` foi removida. A coluna (`ColunaDasConfiguracoes`) é um `nav` "Configurações" com os grupos como subtítulos e um item por linha (ícone e título; a descrição vai no `title`), não rola com o item (cada item tem a rolagem da própria `Tela`) e **não remonta ao trocar de item**. A busca (`BuscaDasConfiguracoes`, `dominio/configuracoes.buscarCartoes`) acha em título, descrição e palavras, sem acento, e diz "N configurações encontradas" ou "Nada encontrado para …" com "Limpar busca". **Abrem à direita** (`dominio/rotasDasConfiguracoes.ROTA_INTEIRA_DO_ITEM`): Meus dados, Segurança, Ajustes (Aparência e preferências), Minha conta, Marca, Contato, WhatsApp oficial, Documentos e PDF, Tags dos alunos e Termos, cada uma a mesma tela da rota inteira (`telas/TelaMeusDados`, `TelaSeguranca`, `TelaAjustes`, `TelaMinhaConta`, `TelaMarca`, `TelaTagsDosAlunos`; um item novo no mapa não compila sem a tela). **Equipe, Planejamento, Interessados, Financeiro, Importação, Auditoria e Ajuda são links para a tela inteira** e ganham o ícone ↗ na coluna (`abreDentro` decide). O item "Aniversários dos alunos" **saiu** (a opção do bloco no Início continua, 4.14). Link direto para item sem permissão cai em **Meus dados** (`useCartoesDoPerfil`, a mesma regra do menu e da guarda; item fora do plano ou com a chave desligada mostra o vazio). Abaixo de 1024 px de janela e no celular **não há coluna**: o `/treinador/configuracoes` é a lista de cartões por grupo (ícone, título, descrição e seta) e cada item abre a rota inteira de antes, com a seta e o voltar de sempre. Larguras: cada item mantém a `Tela` e a largura que já tinha; em 3440 sobra um vão entre a coluna e o conteúdo (a `Tela` centraliza em 1040; pendência). Permissão: `dominio/permissoes.ts` ganhou o ramo para `/treinador/configuracoes/<id>`. Não conferido no aparelho nativo. **28/11 (`docs/planos/configuracoes-sempre-ao-lado.md`):** todo item do catálogo abre à direita, também os das telas do menu principal; os de Equipe, Planejamento e Financeiro mostram só a parte do item, com o título do cartão e sem as abas da tela inteira, e o ↗ fica só para um cartão que nasça sem tela embutida.
  - **Ficha do aluno › Dados, colunas que terminam perto (30/12, Gustavo):** "Objetivo e observações" e "Prazo de acesso" não têm coluna fixa: com os dados na tela, vão para a que deixa todas acabarem mais perto (`dominio/colunasDaFicha.lugarQueEquilibra`, `treinador/useColunasEquilibradas`), só com ganho acima de 48 px e uma vez por largura; as outras peças seguem o arranjo abaixo. Sem plano ativo sobravam até ~570 px em 16:9 e ~820 px em 21:9. Só na web. Teste: `e2e/ficha-colunas-equilibradas.spec.ts`.
  - **Ficha do aluno:** Dados em duas colunas 3:2 até a `larga` (à esquerda Identificação › Contato e endereço › Redes sociais › Plano contratado; à direita Configuração do acompanhamento › Objetivo e observações › Acesso ao app › Prazo de acesso, 26/11 e 24/12; a Anamnese embaixo das colunas, ver abaixo), **sem teto de largura nas duas colunas (25/11, D1 de `docs/planos/ajustes-da-tarde-25-11.md`; antes paravam em 1400 e em 1920 sobrava uma faixa vazia à direita; `larguraMaximaDasColunas`)**: ocupam a largura do conteúdo, que só a `Tela` limita (a preferência "Largura do conteúdo" vale; limitada, 1800); a aba Planos com uma pasta só ocupa a largura do cartão (`CartaoPastas`), e um plano vazio pode deixar espaço embaixo do "Plano contratado"; e, quando a largura medida da aba comporta três colunas de 640 px com os vãos (o limiar do Resumo; abre em 2560 e 3440 com o menu aberto, que em 2560 ainda é a faixa `larga`), em três pilhas independentes 1 : 1,2 : 1 (`colunasDaAbaDados`, `dominio/colunasDaFicha.ts`): Identificação › Contato e endereço › Redes sociais (só com rede na leitura; sempre na edição, 26/11) › Objetivo e observações; Plano contratado › Cuidados de saúde; Configuração do acompanhamento › Acesso ao app › Prazo de acesso, com a Anamnese embaixo das três na largura delas (15/12), cada coluna até `LARGURA_EDITOR_DE_CAMPOS` (uma das três vazia volta às duas; na edição, com a aba em três colunas o formulário ocupa a largura dela, em duas colunas iguais ou, quando cada um cabe em 720 px, com os quatro cartões lado a lado (`formularioEmLinha`, 21/12), e a coluna só de seções sai; as Redes sociais vão embaixo das colunas, na largura toda; com duas, o formulário tem a largura da leitura, sem teto (D1 de 25/11, `docs/planos/decisoes-e-pendencias-25-11.md`: o do 1400 só parava a edição, e em 1920 sobrava uma faixa à direita; **a divisória do meio da edição cai no mesmo x da leitura (26/11, pedido do Gustavo; `dominio/colunasDaFicha.colunasDoFormulario`, prop `colunas` do `FormAluno`)**: em duas colunas o formulário usa as proporções da leitura (3:2) com o mesmo vão; sem elas (cadastro novo, faixa compacta) as colunas dividem a largura e descem quando não cabem); **com duas colunas e a da esquerda sem nada para mostrar, o que só acontece na edição sem o financeiro, a aba vira UMA coluna com o teto de 3/5 × (largura das duas colunas − vão; nas faixas normal e larga, a aba toda, e na ultralarga no máximo 1400), a largura que a da esquerda teria, e os Cuidados de saúde acompanham**: `colunaUnica` e `tetoDaColunaUnica`; ~542 px em 1280, ~965 px em 1920, menu aberto) (tabela dos cuidados a partir de 760 px). **Nas duas colunas (24/11) os Cuidados de saúde saem da coluna e vão embaixo delas, na largura das duas somada, logo depois da Anamnese, que também desce (15/12: as ações dela pedem ~760 px)** (`abaixoDasColunas`; em 1280 ~928 px, tabela; ultralarga e celular não mudam); Resumo com a Atividade recente como 3ª coluna quando cabem três de 640 px; Planos em `ListaEmColunas` (mínimo de 720 px); Acompanhamento em duas pilhas 1:1 quando cada uma tem pelo menos 1000 px (2560 e 3440), equilibradas pela altura medida como a Evolução desde 11/12 (Frequência e mobilidade abre a esquerda e Evolução das respostas a direita; Água, Treinos concluídos, Recordes da semana e Trocas de exercício, nesta ordem, vão à mais baixa; o último cartão que aparece em cada pilha estica e o vazio dele fica no meio da sobra; `dominio/colunasDaFicha.acompanhamentoEmDuasPilhas`); a Evolução usa a mesma régua, mas com as colunas equilibradas (30/11, `ui/PilhasEquilibradas`, `dominio/pilhasEquilibradas.ts`): Peso começa a esquerda e Avaliação física a direita, Progresso e depois Fotos vão cada um para a coluna mais baixa; a distribuição é decidida e congelada na abertura (e só refeita quando a largura muda), expandir, Lista/Gráfico e "Mostrar todas" nunca mudam ninguém de lado, e DOM e Tab seguem a ordem visual; numa coluna: Peso, Avaliação, Progresso, Fotos; campo "Medida" até `LARGURA_FORMULARIO`.
  - **Início do aluno (revisão 2, 24/11; `dominio/arranjoDoInicio.ts`):** o "Hoje" é o primeiro bloco em qualquer largura. Uma coluna no celular (Hoje › Mobilidade, 28/12 › Dieta › Água › pendências › compromissos › semana › nível › mapa › vitrine); em duas colunas até 1280: (Hoje, Dieta, pendências) | (Água, compromissos, vitrine), depois "Sua semana" e "Sua patente" lado a lado e da mesma altura e o mapa na largura toda (sem o retorno, a semana vai para a pilha da Água). Da faixa `larga` em diante (27/11, `dominio/arranjoDoInicioLargo.ts`, `aluno/inicio/ColunasMedidas` e `dominio/colunasMedidas`): três colunas da mesma largura (`COLUNAS_DO_INICIO_LARGO`, também em 3440) com cada bloco na coluna que deixa o fim das colunas mais perto, pela altura medida (o Hoje abre a primeira, a Dieta de hoje a segunda, as pendências ou, sem elas, a Água a última; vão medido de 65/34 px em 1920/2560 e 0 a 6 px em 3440), sem apoio fixo ao rolar e sem o marco `complementary` no Início largo; abaixo da faixa `larga` fica a principal com o apoio de pendências e Água (`duas`). Embaixo, os dias de treino (calendário do mês: grade de até 448 px e, com o cartão largo, legenda e dia tocado na coluna ao lado; cartão cheio de 876) e a vitrine, lado a lado quando a largura comporta (`mapaAoLadoDaVitrine`, a partir de ~1444 de área). Sem teto de largura.
  - **Mural do treinador (22/12; `treinador/comunidade/MuralDaEquipe`, `dominio/arranjoDoMuralDaEquipe` e `dominio/publicacoesDoMural`):** a barra numa linha (Buscar na comunidade, Filtros, Mural em faixa rolável, Ordenar por), as publicações em colunas independentes e, à direita, os Avisos.
    - **Avisos** (tipo `AVISO`, uma vez só, fixado primeiro com o alfinete): coluna de 25% da área, entre 300 e 380 px, a partir de 900 px de área; gruda ao rolar e rola por dentro (`role=complementary`). Abaixo disso vão para cima das publicações, recolhidos numa linha ("2 avisos fixados"). Texto longo em 4 linhas com "Ver mais". Todo o resto (inclusive vídeo e enquete, fixados ou não) é publicação.
    - **Colunas** (`ui/ColunasLivres`): 1, 2 (cada uma com pelo menos 340 px) ou 3 (a partir de 2000 px de área), vão de 24. Cada item vai para a coluna mais leve pelo peso estimado dos dados (`pesoDaPublicacao`), na ordem da lista: nada de altura medida, nada estica até o vizinho e a página seguinte não troca de coluna o que já estava na tela.
    - **Foto** (`comunidade/FotosDaPublicacao`): o espaço sai da proporção que a API manda (`medidasDasFotos`; sem ela, 4:5), no máximo 4:5 e 480 px de altura, cortada pelo centro; pede a largura da coluna (`?largura=480|800|1200`) só perto da tela, e tocar abre a original.
    - **Cartão** (`comunidade/CartaoDaPublicacao`): nome e, em cinza, "· apelido"; embaixo o tipo com o emoji e o tempo relativo, com a data completa na dica. O resultado do "Bom trabalho!" vira chips (treino, recordes) e o comentário do aluno em destaque (`resumoDoTreino`). No pé, só as reações com contagem, "Reagir" (as cinco num balão) e "Comentar".
    - Lê de 20 em 20 ao rolar, sempre da mesma leitura (`ate`); a cada minuto confere se há mais novas e mostra "3 novas publicações" por cima, sem empurrar.
  - **Mural do aluno, cartão (22/12; `comunidade/CartaoDoPost`):** as fotos (`FotosDaPublicacao`), o pé (`Interacoes`: só as reações com contagem, "Reagir" e "Comentar") e o fim da lista (`FimDaLista`, 20 por vez) são os da equipe. Do aluno ficam o selo do tipo ao lado da data completa, na fonte do texto, e o nome que abre o perfil do colega.
  - **Mural do aluno (revisão 2, 24/11; `comunidade/MuralComLateral`, `dominio/arranjoDoMural`):** feed de 720 px e coluna de 340 px (vão 32) à direita a partir de 1280 px medidos na área do mural, fixa ao rolar na web (altura máxima da janela, rolagem por dentro, `role=complementary`); abaixo disso a coluna vai ao topo do feed e, sem conteúdo, não desenha nem o vão. A coluna é o cartão "Sua patente" (`aluno/conquistas/CartaoDaPatente`); na faixa do topo (abaixo de 1092 px de área, `comunidade/FaixaDosNumeros`) vão a patente e o XP (`estadoDosNumeros`; na falha ou sem rede, "Patente indisponível"), sempre com o caminho para a tela Conquistas. Com o retorno ou a gamificação desligados não há faixa nem coluna. Ligadas, a faixa e a coluna existem sempre, com o esqueleto dentro delas enquanto carregam, e o feed nunca espera nem anda. A altura da faixa é `Math.round(56 × escala do texto)` (a do sistema, até 1,5, vezes o "Tamanho do texto" do app; `alturaDaFaixa`), igual em todos os estados; "Ver conquistas ›" fica sempre visível: ao lado do texto (até duas linhas) quando a faixa mede pelo menos 340 × escala, senão na linha de baixo, com o texto numa linha, dentro da mesma altura (`rotuloEmbaixo`); o esqueleto ocupa uma linha do texto e nada anda quando os números chegam. O quadro de 3 colunas do mural do aluno saiu. **Comunidade do aluno na web (27/11):** o bloco de 1092 deixou de ser um teto centralizado (a tela é a `TelaDoAluno`, sem teto próprio); 1092 é só o limite de área para abrir a coluna de 340 ao lado do feed de 720 (`LARGURA_DO_BLOCO_DO_MURAL`). A aba Ranking põe o ranking do mês na principal e a patente no apoio (`PrincipalComApoio`, 380, 420 ou 440 pela faixa). A aba Colegas (`comunidade/ListaDeColegas`) tem colunas de no mínimo 400 px, vão de `espaco(3)` e até 6 colunas; as que cabem dividem a largura por igual e, com poucos colegas, a vaga fica à direita.
  - **Telas do aluno na web (27/11; `aluno/TelaDoAluno`, `dominio/telaLargaDoAluno`):** o app do aluno no computador usa o contêiner do treinador (a peça `Tela`): a tela começa ao lado do menu e preenche a área, sem teto próprio (não há mais 1120 nem 1688 nem 1312). "Largura do conteúdo" Limitada para em 1800 (`LARGURA_MAXIMA`). As faixas são as da `Tela`. Quem decide o layout dentro dela lê a faixa com `useFaixaDaTela()` (`ui/Tela.tsx`) e a área medida com `useAreaDaTela()` (`ui/useAreaDaTela.ts`). Constantes por tela:
  - **Apoio** (`ui/PrincipalComApoio`, regra em `dominio/arranjoPrincipalComApoio.ts`): 380 px na `normal` (1024 a 1599), 420 na `larga` (1600 a 2399) e 440 na `ultralarga` (2400 ou mais), `larguraDoApoioDaFaixa`; vão de 32; a principal não fica abaixo de 560. Abre lado a lado quando a área comporta 560 + 32 + o apoio, senão empilha. O apoio fica fixo ao rolar (`position: sticky`) e, mais alto que a janela, rola por dentro. `apoioGruda` (grudar só se couber na altura) é a regra da coluna do Treino, não a do `PrincipalComApoio`.
  - **Treino do dia e Exercício** (`aluno/exercicio/colunasDoExercicio.ts`, `dominio/colunasDoTreinoDoDia.ts`): as séries crescem até 880 px (`LARGURA_LISTA_DO_ALUNO`) e não encolhem abaixo de 640 para abrir a 3ª coluna, "Próximo exercício e histórico", com mínimo de 340; ela se divide em duas a partir de 752 px (2 × 360 + 32). A lista de exercícios do treino do dia tem coluna mínima de 520 px e até 3 colunas (`COLUNA_MINIMA_DOS_EXERCICIOS`, teto de `listaEmColunas`).
  - **Histórico** (`dominio/colunasDoHistorico.ts`): teto de colunas por faixa de 1 (compacta e normal), 2 (larga) e 3 (ultralarga), coluna mínima de 480 px e nunca mais colunas que blocos; a aba Corpo tem no máximo 2 colunas.
  - **Dieta** (`aluno/DietaDoAluno.tsx`): refeições em uma coluna na `normal` e, na `larga` e na `ultralarga` (27/11), em duas colunas empilhadas pela altura medida (`aluno/inicio/ColunasMedidas`, `dominio/colunasMedidas`): cada cartão com a altura do que tem, sem esticar vazio, e as refeições na ordem do dia (o topo de uma nunca acima do da anterior). Medicação e ergogênicos, o cartão do plano, Orientações e Observações são peças separadas, cada uma na coluna que fecha melhor; a distribuição é fixa por largura (abrir Orientações não troca cartão de coluna). No apoio ficam Total do dia, Água, Suplementação, Lista de compras e PDF.
  - **Treino** (`dominio/divisaoDoTreino.ts`): na `normal` e na `larga`, duas colunas (lista das divisões com o apoio, na coluna de 380, 420 ou 440, e o treino ao lado); na `ultralarga`, três (lista | treino | apoio). A Mobilidade fica depois das colunas na `normal` e embaixo do treino a partir da `larga`; no celular e na `compacta` (28/12), só o cartão compacto no topo, que abre `/aluno/mobilidade`.
  - Compacta (celular): tudo em pilha, como antes.
  - Grade de cartões por `colunasDaGradeDoAluno` (célula mínima 360, sem cartão sozinho na última linha); botão e campo não esticam. Peças reusadas na folha "Ver como o aluno" recebem o arranjo largo só por prop (`largo`), nunca por contexto. **Conta do aluno na web (27/11; `aluno/conta/TelaDaConta.tsx`, `dominio/colunasDaConta.ts`, `aluno/inicio/ColunasMedidas`; a `ColunasEquilibradas` saiu):** as seções em colunas empilhadas, equilibradas pela altura medida de cada uma (a coluna mais baixa e a mais alta terminam juntas; o perfil fica sempre no topo da primeira coluna). Teto por faixa: 1 na compacta, 2 na `normal` e na `larga` e 3 só na `ultralarga` (na prática 3440 com o menu aberto; 2560 ainda é `larga`), como Aparência e preferências (04/12: sem o cartão do plano, as seis peças em 3 colunas deixam ~114 px de vão em 1920 e o e2e aceita no máximo 80; `colunasDaConta.test.ts`); cada coluna tem no mínimo 440 px (`CELULA_MINIMA_DA_CONTA`). O índice das seções e a coluna fixa do perfil saíram; `?secao=meu-perfil` continua abrindo o Meu perfil.
- **Decisões de 24/11 (revisão 2)** (`docs/planos/tela-larga-revisao-2.md`):
  - Dados em 1280 px ficam 3:2, com os rótulos empilhados na coluna da direita.
  - Atualização: a situação vence a categoria.
  - Cores (2b): contagens genéricas ficam neutras; cor de categoria só quando o cartão representa uma área do app (ex.: Treinos registrados). Nada a restaurar.
  - Cuidados de saúde: tabela a partir de 760 px.
  - Histórico da importação, Auditoria e Membros aceitam a sobra na ultralarga (uso raro).
  - Os "antes" sobrescritos das capturas não serão refeitos.

- **Telas do painel, rodada de 07/12 (Gustavo; plano `docs/planos/telas-painel-07-12.md`).** Só visual, nenhuma regra nem API:
  - **Editor de questionário** (Atualização, Anamnese e Inscrição; `dominio/indiceDoQuestionario`, `EditorQuestionario`): substitui o parágrafo de 24/11 e 28/11 acima no que for diferente. Medido na área do próprio editor: de 1280 em diante o índice "Nesta página" é a coluna fixa e, abaixo disso, vira uma lista suspensa no topo (`IndiceSuspenso`); de 1024 em diante a prévia fica ao lado e, abaixo disso, é a aba "Prévia". Três colunas (`dominio/colunasDoQuestionario`): índice 240, formulário flexível **até 1000** e prévia de 520 a 720 (o formulário cresce primeiro; no teto dele a prévia cresce até 720); o que passar do conjunto fica como respiro à direita, colado ao menu e sem centralizar (decisão de 07/12, que trocou a 1ª, sem teto); a barra de status (Publicado vN · data, Salvar rascunho, Publicar) tem a largura do conjunto, com os botões na borda direita da prévia; índice e prévia ficam fixos e a prévia rola por dentro. A mobilidade segue em 1440 de linha, com o índice de 260 e a prévia de 440 a 720.
  - **Formulário com prévia em Configurações** (`dominio/arranjoDoAviso`, `treinador/configuracoes/BlocoComPrevia`; hoje o Aviso para quem sumiu; 08/12): medido pela largura útil da área do item, nunca pela janela. Abaixo de 952 px, pilha; de 952 a 1527, "Quando avisar" em cima e o texto com a prévia ao lado; a partir de 1528, os três cartões numa linha. A prévia fica entre 360 e 440 e os cartões da mesma linha têm a mesma altura. Nas outras páginas de Configurações com prévia o arranjo próprio continua, com o limiar de "prévia ao lado" baixado para o mínimo real do conteúdo, medido na área do item: Marca e Contato 1308 (`dominio/arranjoDaMarca`), Recebimento 1308 (só dentro de Configurações; `lugar: 'configuracoes'` em `arranjoDoRecebimento`, a tela Financeiro não muda; Lembretes saiu deste arranjo em 11/12: pilha de linhas, 4.10) e Padrões do acompanhamento 1308 (`CICLO_MINIMO` 360).
  - **Regras de atenção** (`treinador/regras`): os 7 modelos em dois grupos com título (Na atualização; No app, `GRUPOS_DE_REGRA`), cada grupo com a própria grade de cartões da mesma altura (mínimo de 280), resumo "N de 7 ligadas" no topo, "Nota no treino" com texto curto e "Saiba mais" (`aria-expanded`), "Exceções por aluno" como seção igual às outras e "Como funciona" fixo à direita (360 px, `position: sticky`) quando a área do item comporta dois cartões, o vão e a coluna (968), senão embaixo.
  - **Folha "Configurar o link de inscrição"** (`treinador/interessados/CartaoLinkInscricao`, `SecoesDoLink`): seções Recebimento, Texto de apresentação e privacidade (caixa que cresce até 14 linhas, com contador), Planos ("Mostrar o preço" recuado e desabilitado com o motivo quando "Perguntar o plano" está desligado, como já era a regra) e Link (copiar, "Editar perguntas e campos" secundário e "Gerar novo link" como ação de perigo, travada com mudança não salva e com confirmação). Rodapé: Cancelar e "Salvar configuração" (só com mudança), com "Nada mudou desde o último salvar" como texto discreto. A folha da Ficha rápida usa as mesmas seções. E2e: `telas-painel-*-07-12.spec.ts`.

### 4.11 Aba Vídeos da Comunidade (Gustavo, 20/11/2026; plano `docs/planos/comunidade-19-11.md`)

Aba Vídeos do treinador (`treinador/comunidade/ListaDosVideos`, `SecaoDaColecao`; o `CartaoDoVideo` e a `CapaDoCartao` moram em `comunidade/` e são os mesmos no aluno, em `aluno/ColecoesDeAuloes`, sem ⋯ nem alça e com "Abrir no YouTube"/"Abrir vídeo" visível; grade em
`dominio/gradeDosVideos.ts`, `colunasDosVideos`). Só quem modera a comunidade organiza; os demais leem.

- **Uma seção por coleção, sem cartão em volta.** O cabeçalho (`comunidade/CabecalhoDaColecao`, o mesmo no aluno, 23/11; plano `docs/planos/comunidade-cabecalho-de-colecao.md`) tem o sobretítulo "COLEÇÃO N" (pela ordem que o aluno vê, `dominio/cabecalhoDaColecao`), o nome da coleção (h2, 20 px semibold, acima do título dos vídeos), a pílula neutra "N vídeos" (número em fonte numérica), a alça de arrastar, "Adicionar
  vídeo" (que já escolhe a coleção) e o ⋯ (Renomear, Mover para cima, Mover para baixo, Excluir coleção), os três últimos centralizados na altura de sobretítulo + nome; um fio `divisor` de largura total acima de cada seção, menos a primeira, e cerca de 40 px entre seções. No arraste da seção, o cabeçalho inteiro é o que se move. O nome acessível é "Coleção 1: Treinos, 1 vídeo". "Sem coleção" usa
  a mesma seção, com o sobretítulo "SEM COLEÇÃO" e sem o nome, sem ⋯, alça nem "Adicionar vídeo", e fica por último. Fim da aba: "+ Nova coleção", com o campo ali mesmo.
  Coleção vazia mostra "Nenhum vídeo nesta coleção" e "Adicionar vídeo" no corpo, não no cabeçalho.
- **Excluir coleção sempre com texto:** o painel diz que os vídeos passam para "Sem coleção". Nenhum vídeo é apagado. Os
  publicados continuam para o aluno, sem a numeração.
- **Grade pela área de conteúdo** (4.10): 6 colunas a partir de 2400 px (`ultralarga`), 5 de 2000 a 2400 (`LARGURA_CINCO_VIDEOS`), 4 de 1600 a 2000, 3 de 1024 a 1600, 2 abaixo, 1 abaixo de 600 px (24/11).
  Poucos vídeos ficam com a largura de uma coluna, à esquerda.
- **Cartão do vídeo:** capa 16:9 com o play "Assistir: <título>" e a posição num selo no canto; sem capa, fundo
  `superficie2` com ícone e o título. Título até 2 linhas; descrição até 2 linhas em texto suave, omitida se repetir o
  título; linha de dados "Nenhum comentário", "1 comentário" ou "N comentários" em texto comum; ⋯ no fim. "Abrir no YouTube"
  saiu do cartão e vai para o ⋯, que só existe com `COMUNIDADE_MODERAR`. Quem só lê não tem ⋯: no lugar dele o cartão mostra
  o botão visível "Abrir no YouTube" ("Abrir vídeo", se o link não é do YouTube), que abre fora do app, sem token (AGENTS.md).
- **Ordem:** arrastando pela alça ou pelo ⋯ ("Mover para cima/baixo"). Uma linha fixa abaixo das abas diz ao treinador que
  o aluno vê as coleções nessa ordem, com os vídeos numerados, e que coleção sem vídeo publicado não aparece para ele.
- **Folha Novo vídeo / Editar vídeo:** ordem Link do vídeo, capa, Título, Coleção e Descrição. Ações "Publicar" e, na
  edição, "Salvar". Com link do YouTube válido, a capa vem sozinha, com "Trocar capa" e "Remover capa" (depois de
  "Remover capa" o vídeo fica sem capa e o link deixa de acompanhar a capa). Capa trocada à mão nunca é sobrescrita pelo
  link; se o link mudar de vídeo, aparece um aviso. Link inválido: erro em vermelho embaixo do campo, com "Publicar"
  desativado. Link de fora do YouTube não tem prévia. Com "Sair sem salvar?" quando há alteração.

### 4.12 Arrastar com cópia translúcida (Gustavo, 20/11/2026; plano `docs/planos/arrastar-com-copia-translucida.md`)

Uma peça só (`ui/ArrasteDaLista`, núcleo `useArraste`; web em `ui/arrasteNaWeb`) para dieta (inclusive as abas das opções da refeição e a linha da comparação, 26/11, 4.7), treino (exercícios, blocos e os chips de sessão), mobilidade (itens e os chips de seção), refeições também no editor empilhado, variações da dieta, Início em edição, Kanban dos Interessados e, desde 01/01/2027, questionário (seções, perguntas, opções, linhas e colunas) e páginas do post.

- **Alça em tudo que arrasta (22/12, Gustavo):** `AlcaDeArraste` de 24 px, sempre à esquerda, na mesma cor e com a dica "Arraste para mudar de lugar": sessões, exercícios, séries e blocos de cardio (Treino); variações, refeições, opções, alimentos e substitutos (Dieta); seções e itens (Mobilidade). Com um item só ou em somente leitura não há alça. Nos chips e nas abas (`ui/ChipArrastavel`) o corpo também arrasta; a alça é irmã do chip, e o recuo é `RECUO_DA_ALCA` (`ui/medidasDaAlca`).
- **Começo:** no mouse, depois de 4 px (clicar continua sendo clicar; no Kanban o cartão inteiro arrasta); no toque, segurar 250 ms, com a faixa livre para rolar antes disso.
- **Teclado:** foco na alça, espaço pega, setas movem, espaço solta, Esc devolve; cada passo é anunciado na região viva. O ⋯ tem **Mover para…** com as posições (`treinador/acoesDeMover`), a saída sem arrastar (WCAG 2.5.7).
- **Durante (web), nas listas (22/12):** a cópia vai opaca com sombra leve, os vizinhos abrem o espaço (`abrirLugar`, `dominio/reordenar`) e nunca ficam um por cima do outro; o destino é o contorno tracejado em `cores.acao`. Com movimento reduzido ninguém desliza e só o marcador muda. Kanban e Início seguem com a regra abaixo.
- **Durante (web), Kanban e Início:** cópia do item a 0,6 de opacidade e sombra, **sem escala** (26/11: a escala 1,02 em volta do centro contrariava esta seção e o D1 do plano; uma linha de 950 px saía 9,5 px para cada lado), sobre a própria linha e presa ao **ponto onde foi pega** (anda o mesmo que o ponteiro; antes partia do deslocamento do gesto, que só conta depois dos 4 px, e a cópia saía deslocada); origem invisível com contorno tracejado em `cores.borda`; linha guia de 2 px em `cores.acao`; rolagem automática a menos de 48 px da borda; Esc cancela. Movimento reduzido: a cópia segue o ponteiro e só some no fim, sem encaixe.
- **Registro do item pelo índice de agora (26/11):** o `ref` do `Animated.View` só roda na montagem, então o registro do item seguia o índice em que ele nasceu e, depois de reordenar, o arraste pegava (e copiava) a linha de outro índice. `ItemArrastavel` agora registra o nó num `useLayoutEffect` que depende do índice atual, desfazendo todos os registros velhos antes de fazer os novos (trocar dois itens não apaga nenhum). A medição da sombra está em `e2e/sombraDoArraste.ts`.
- **Kanban:** a coluna que aceita o cartão ganha borda `acao`, fundo `acaoSuave` e o espaço tracejado "Solte aqui"; colunas vazias dizem "Solte aqui" só durante o arraste. O ⋯ do cartão (canto superior direito, "Mover X para") abre direto os destinos e é a via do teclado; abaixo de 760 px não há arraste ("Use o ⋯ do cartão para mudar de etapa.").
- **O que o soltar muda:** só a ordem. O dia fixo da sessão viaja com ela e nunca é trocado; arrastar entre grupos (exercício para outra sessão, alimento para outra refeição) não existe.
- **Ao soltar:** "Ordem alterada." ou "Movido para …" com Desfazer. No Início em edição não há aviso (tudo é rascunho; Cancelar descarta); a alça ⠿ fica na barra do bloco, o destino é o bloco sob o ponteiro com borda `acao` e em 1 coluna na web não há arrastar (fica o ⋯ com Subir e Descer, o caminho do teclado).
- **Status:** **Verificado na web** com mouse e teclado de 390 a 3440 (`e2e/arraste-dos-editores.spec.ts`) e com toque simulado em 390; **não conferido** no aparelho nativo nem nos temas areia e contraste alto. O tracejado em `cores.borda` fica fraco no tema claro (decisão do D1; pendente com o Gustavo).

### 4.13 Textos do topo da tela (Gustavo, 25/11/2026; plano `docs/planos/ajustes-de-layout-25-11.md`)

- **Descrição do cabeçalho vira ⓘ.** `ui/Cabecalho` guarda a explicação da tela em `descricao`: um ⓘ "Sobre esta tela" logo depois do título (`ui/AjudaDoCabecalho`) abre um balão com o texto e o link "Saiba mais" para a seção da Ajuda da tela (`dominio/ajudaDaTela`, `?secao=`; tela sem artigo mostra só o texto). Abre com o mouse em cima (250 ms), no foco do teclado e no toque; Esc, tocar fora e sair fecham; o mouse pode entrar no balão; sem animação. O balão só é montado aberto (25/11: fechado, um `role=dialog` oculto confundia quem procura diálogo aberto); a descrição do `aria-describedby` fica num nó oculto à parte, sempre montado, e o `aria-controls` só aparece com o balão aberto. `subtitulo` fica só para dado (nome, contagem, data), nunca para explicação. Verificado na web; **não conferido** no aparelho nativo (`Modal` ancorado e `accessibilityHint`).
- **Financeiro sem frase solta no topo.** As abas não explicam mais o que fazem em texto corrido; a ação principal ("Nova cobrança avulsa", "Novo lançamento") vai para a linha da busca (`AcaoDaBusca`, `BarraDeFiltros depois`). O aviso de histórico parcial só existe na exportação CSV (o Início do treinador também não o mostra mais, 25/11).
- **Biblioteca sem link no topo.** "Importar da sua planilha" saiu; com a biblioteca vazia, o estado vazio traz o link secundário "Importar de planilha".
- **Toda tela principal tem ⓘ (25/11; T-009).** Toda tela principal do menu do treinador, as de Configurações, a ficha do aluno e os editores (treino, dieta, mobilidade, modelo, questionário) levam `descricao`: 1 ou 2 frases, sem repetir o título, dizendo para que serve a tela e o que dá para fazer nela. O "Saiba mais" só existe onde `dominio/ajudaDaTela` tem a seção (o mapa vale pela tela e pelas de baixo; `null` corta a herança, como no editor de questionário; o Início vale só para si); tela sem seção própria (Números, Perfil, Segurança, Meus dados, Assinatura, Documentos, WhatsApp, Aparência e preferências) mostra só o texto: não se inventa seção de Ajuda. A ficha (`CabecalhoDaFicha`, componente próprio) reaproveita o `AjudaDoCabecalho` logo depois do nome, na mesma linha. Em web e celular toda `View` é contexto de empilhamento: cabeçalho próprio com ⓘ sobe de camada a cada caixa entre o ⓘ e a raiz enquanto o balão está aberto. E2e: `e2e/ajuda-do-cabecalho.spec.ts` varre as telas em 390 e 1280.

### 4.14 Início em edição e bloco Aniversários (Gustavo, 25/11/2026; plano `docs/planos/ajustes-da-revisao-25-11.md`, T-012)

- **Início de verdade na edição.** Editar mostra a mesma grade (`linhasDaGrade`) e o tamanho de cada bloco, com o corpo real (`CorpoDoBloco`) a 60%, inerte (sem toque, fora do Tab e do leitor de tela), em moldura tracejada `bordaCampo` sobre `superficie`. Peças em `treinador/painel/edicao/`.
- **Barra do bloco** (`BarraDoBloco`, fundo `superficie2`, no lugar da faixa do bloco): alça ⠿ com o nome (h2); P · M · G (`SegmentoDeTamanho`, só onde muda algo, com o tamanho efetivo marcado; some em 1 coluna) com prévia ao vivo; Ocultar (olho cortado, nome acessível "Ocultar X"); ⋯ (menu ancorado `role=menu`: Subir e Descer, desligados nas pontas com o motivo, e as opções do bloco em `menuitemradio`). Em bloco P estreito (~306 px) a barra quebra em duas linhas e as barras da mesma linha têm a mesma altura. Alvos de 44 px; Esc fecha o menu e devolve o foco ao ⋯.
- **Topo:** uma linha de instrução, "Arraste, mude o tamanho ou oculte os blocos. Nada muda até você salvar."; "As alterações ficam salvas neste aparelho." vai no ⓘ do cabeçalho (`descricao`), sem `subtitulo` de edição.
- **Adicionar blocos:** no fim da grade, um cartão por bloco oculto (nome, descrição curta e "+ Adicionar"); o bloco volta no fim da grade, já buscando o dado; sem ocultos a faixa some.
- **Barra de baixo fixa:** estado ("Nenhuma alteração ainda" / "N alterações", região viva `polite`) à esquerda; "Restaurar padrão" (fantasma, pede confirmação), "Cancelar" (com alteração pergunta "Sair sem salvar?") e "Salvar" à direita. Abaixo de 768 px, duas linhas: estado com Restaurar em cima e Cancelar | Salvar lado a lado embaixo. Mover anuncia a nova posição ("Agenda, posição 3 de 8") e o foco volta ao controle.
- **Aniversários** é um bloco como os outros (por último e visível na primeira vez; Médio): nome e "Hoje" (pílula neutra, não âmbar: aniversário não é situação), "Amanhã" ou dd/mm em ordem de data, linha com link para a ficha; P 3, M 6, G 10, "+N · Ver todos" abre a `Folha`; sem ninguém, a linha "Nenhum aniversário nos próximos N dias" e o bloco fica; nunca idade nem ano. A janela (Só hoje · 3 · 7 · 15 dias) é opção do bloco no ⋯.
- **Rodapé "Ver todos" (Gustavo, 23/12/2026; plano `docs/planos/notas-para-ver.md`; `treinador/painel/RodapeVerTodos`):** todo cartão do Início que leva à lista inteira termina com a mesma peça: linha `divisor` de 1 px, 16 px em cima e embaixo dela, texto e `›` na borda esquerda do conteúdo, sem margem negativa. Sem borda parado, fundo `sobre` no hover, anel de foco só pelo teclado (8 px para fora do texto, dentro do recuo do cartão). O rótulo diz o quê e quantos ("Ver todas as notas (45)") e só aparece quando há mais do que o mostrado.
- **Status:** verificado na web (Chromium, 390, 1280 e 1920); **não conferido** no aparelho nativo, nas variações Areia e contraste alto por medição, nem a guarda de saída pelo menu lateral. **Em aberto (Gustavo):** com o menu aberto em 1920 px (4 colunas) o Aniversários nasce Médio e fica sozinho na última linha, esticado na largura toda.

### 4.15 Aparência e preferências (Gustavo, 25/11/2026; T-011)

- Título igual ao menu, com o ⓘ; "Restaurar padrão" é botão secundário no cabeçalho (`RestaurarPreferencias`: `acoes` do `Cabecalho`, `acaoNoTopo` da folha do aluno), com `PainelConfirmacao` "Volta todas as preferências deste aparelho ao padrão".
- Cinco seções em cartões, em colunas flex (09/12; antes, `ui/Alvenaria`): 1 coluna no celular, 2 na normal e na larga, 3 na ultralarga (só no treinador; o aluno tem sempre 1); cada peça vai para o seu lugar na **ordem fixa da faixa** (15/12, `dominio/arranjoDasPreferencias.ORDEM_POR_COLUNAS`: em três, Tema | Leitura e Navegador | Layout, Treino e Avisos; em duas, Tema, Layout e Avisos | Leitura, Navegador e Treino), **com o vão padrão entre os cartões e a diferença no fim da coluna mais curta** (nenhum cartão estica): **Tema e cores** (Tema, com as variações de tom na mesma grade depois de um subtítulo; Cor de ação no `ui/SeletorDeCor` das Tags e da Agenda, 22/12: a prévia em cima, as seis prontas em bolinhas numa linha, o nome da escolhida embaixo e a **Personalizada**), **Leitura** (Tamanho do texto com prévia, Contraste, Bordas reforçadas, Animações), **Layout** (Largura do conteúdo, Detalhes abrem), **Treino e dados** (Unidade da carga, Cor das séries, Mostrar gráficos, só no treinador a **Prévia do aluno no editor de séries**, Automática, Sempre aberta ou Sempre minimizada, gravada só no aparelho) e **Navegador** (Barras de rolagem escuras, só web); só para o aluno, entre Treino e dados e Navegador, **Treino em andamento** (item abaixo). Opção que não vale para o perfil ou a plataforma some, e a seção vazia também. Os aniversários não estão aqui: são opção do bloco no Início.
- Uma linha por opção (`ui/LinhaDeConfiguracao`; `SecaoDeConfiguracao` recebe as linhas num array): nome uma vez só e descrição curta à esquerda, controle à direita, fio `divisor` entre linhas; formas `interruptor`, `segmento` (abaixo do nome com menos de 400 px de lista) e `grade` (largura toda, abaixo do nome). **O controle encosta na borda direita do cartão, sem teto de largura (09/12; saiu o `LARGURA_UTIL_DA_LINHA` de 760)**: o mesmo recuo em todas as linhas e cartões (inclusive "Avisos no celular"), vão de 16 entre colunas e cartões (o dos cartões da Marca; antes, 24), os interruptores numa coluna só; descrição longa quebra em 2 ou 3 linhas sem empurrar o controle. **Grades de opção regulares (09/12)** em Tema, Variações de tom e Tamanho do texto: todas as células da mesma largura, a última linha pode ficar mais curta (antes, linhas equilibradas com a de baixo mais larga). **Tamanho do texto**: as cinco numa linha quando cada uma tem 132 px (`colunasDoTamanhoDoTexto`); senão, até 3 por linha (3 + 2, nunca 4 + 1). Cada linha é um `group` com `aria-labelledby` (nome) e `aria-describedby` (descrição); o controle mantém o próprio nome; alvos de 44 px. Temas sem código de cor; a descrição só onde ajuda ("Muda com o tema do aparelho").
- Prévias na **largura toda do bloco** (09/12): a do texto logo abaixo da grade; a da cor de ação **em cima das cores** (22/12), para as duas caberem juntas na tela. A do **aluno** usa as peças de verdade ("Começar treino", o cartão da atualização e a data escolhida; `aluno/conta/PreviaDaAcaoDoAluno`, passada por `previaDaAcao` com a descrição dele) dentro de um bloco `inert`; a do **treinador** continua com "+ Adicionar refeição" e "Editando". Prévia da cor de ação: caixa neutra `superficie2` rotulada "Prévia", `pointerEvents: none`, que acompanha a personalizada em edição no seletor; dentro do seletor, o botão no tom que vai valer no tema, a nota quando o ajuste de 4,5:1 mudou o tom e o aviso de cor parecida com a de erro (só avisa); o botão de amostra é `role=button` com `aria-disabled`, sem `tabindex`, nas cores da escolha, com o selo "Editando" (o `Botao desabilitado` ficaria cinza).
- **Treino em andamento (aluno, 04/12; `ui/PreferenciasDoTreino`, plano `docs/planos/treino-fora-do-app.md`):** Notificação do treino em andamento, Mostrar carga e repetições na tela de bloqueio, Botão Concluir série na notificação, Aviso de fim do descanso (Por cima da tela · Só na barra · Desligado), Som do aviso, Vibração (Forte · Média · Fraca · Sem vibração) e Barra do treino dentro do app, nessa ordem; cada controle grava na hora. **As linhas das notificações só existem no Android nativo**; a Vibração em todo celular (vale também dentro do app; nunca na web, e o treinador não a tem, porque só o treino do aluno vibra); a barra em qualquer plataforma (na web a seção mostra só ela). O que a plataforma não tem não aparece, nem desabilitado. Dependência fica à vista, desabilitada com o motivo na descrição e no leitor de tela, sem mudar o valor gravado: Concluir série sem a notificação; Som com o aviso Desligado; a carga só com a notificação e o aviso desligados (ela também vai no aviso do descanso). No topo, só no Android: permissão negada = aviso pintado em `atencao` (`ui/superficiePintada` sobre `superficie2`, bolinha, sem faixa lateral) "As notificações estão desligadas para este app no Android. Ligue nas configurações para ver o treino fora do app." com "Abrir configurações do Android" (secundário), sem insistir; ainda não perguntada = frase e "Permitir notificações" (secundário); concedida ou indisponível = nada. O "Restaurar padrão" do aluno no Android diz que "as notificações e a vibração do treino voltam ao padrão". Verificado na web (só a barra) e em teste de componente (Android, iOS e web); **não conferido** no aparelho Android.
- Os extras do aluno (lembretes de compromisso, aviso no celular, WhatsApp) seguem como cartões próprios depois das seções. Verificado na web em 390, 1280, 1920 e 3440 (claro e escuro); **não conferido** no nativo, nas variações de tema (Areia, Oceano…) nem com texto grande.

### 4.16 App do aluno: ajustes de 25/11 (Gustavo; auditoria em `docs/planos/auditoria-24-25-11.md`)

- **Cartão Dieta do Início:** uma fileira só (ícone, "Dieta … Ver dieta →" e a contagem das refeições); o bloco "Água do dia" saiu dele, a água tem o cartão próprio (`dominio/inicioDoAluno.dietaNoInicio` não traz mais água).
- **Água de hoje (`CartaoAguaDoDia`):** sempre empilhada, em qualquer largura: título, números e barra em cima, botões "−1 copo" e "+1 copo" embaixo.
- **Comunidade:** o "Nova publicação" ocupa a largura toda no celular, com o seletor de mural em cima.
- **Lista de compras do aluno:** itens em linhas, cada uma com a `CaixaRedonda`; períodos "7 dias · 14 dias · 30 dias" (`textoDoPeriodo`, título "Lista de N dias"); comprados riscados, na cor cheia, e no fim do grupo na tela (`gruposDaTelaDoAluno`; o PDF mantém `gruposDoAluno`); sem o selo "Comprado".
- **Progresso por exercício:** o período aparece numa linha, "Todas as pastas · 12 meses".
- **Título técnico do plano (26/11; `dominio/tituloDoPlano.tituloDoPlano(titulo, tipo, nome)`, espelho de `TituloDoPlanoPublicado` na API):** o título que o aluno e os PDFs mostram tira o "(rascunho)" e, se sobrar só o nome padrão da importação ("Importada da planilha") ou nada, usa "Treino de <aluno>", "Dieta de <aluno>" ou "Mobilidade de <aluno>" (cortado em 120, como na API); título escolhido pelo treinador fica como está. Usado na lista de compras do aluno, na Mobilidade do aluno e nos PDFs (treino, dieta, mobilidade e lista de compras). A API só limpa ao publicar (`PlanoMobilidadeService.tipoDoTitulo()` é "Mobilidade"; teste `TituloDoPlanoPublicadoIntegrationTest`), então planos publicados antes da regra e o rascunho do PDF do treinador ainda trazem o título técnico, e o app limpa na tela.
- Verificado na web; **não conferido** no nativo (Android sem aparelho).

### 4.17 Agenda: bloco tonal, Início em lista e editor único (Gustavo, 30/11/2026; plano `docs/planos/agenda-lista-e-editor-unificado-30-11.md`)

- **Bloco tonal (substitui "fundo neutro, cor só na faixa" de 11/11):** `BlocoDaAgenda` (`treinador/agenda/itemDaAgenda.tsx`) pinta o fundo com a superfície misturada à cor da agenda, `fundoDoBloco` com `TOM_DO_BLOCO` (`dominio/agendaItem.ts`): 0,16 em repouso e 0,26 no hover ou aberto. A faixa de 8 px continua; contorno neutro e, no item aberto (balão ou detalhes), o contorno inteiro na cor da agenda (≥ 3:1 sobre o fundo aceso). Texto sempre na cor `texto`, situação escrita. Contraste conferido em `contrasteDoBloco.test.ts` (texto ≥ 4,5:1, faixa e ícones ≥ 3:1, todos os temas, com contraste alto e bordas reforçadas). Vale para compromisso, evento e aniversário, na tela Agenda e no Início. **Exceção (01/12, plano `docs/planos/agenda-hora-01-12.md`):** a hora da Agenda (bloco, lista, cabeçalho, "02:00 – 03:00", falado "das 2h às 3h") sai do mono: fonte normal com algarismos tabulares, `dominio/horarioDaAgenda.ts`.
- **Etapa visual da Agenda (22/12, plano `docs/planos/agenda-visual-22-12.md`):** a hora vem antes do nome no bloco, também no Início. Estado do item: concluída com ✓, `textoSuave` e sem o fundo da agenda; atrasada em `perigo`; cancelada riscada; nunca só pela cor nem por opacidade. Hoje na Agenda é o número num círculo `acao` (`treinador/agenda/NumeroDoDia`, como no cartão do Início); o `ui/Calendario` continua com o traço. Intensidade do Ano: `INDIGO` misturado à superfície em quatro degraus (`FORCA_DA_INTENSIDADE`), número do dia ≥ 4,5:1 em todos os temas (`contrasteDoBloco.test.ts`), com legenda. Linhas de 24 px (Mês) e 32 px (faixa da Semana) só no PC; no celular tudo tem 44.
- **Uso rápido da Agenda (22/12, plano `docs/planos/agenda-uso-rapido-22-12.md`):** o cartão ancorado (`CartaoAncorado`, em `treinador/agenda/BalaoDoItem.tsx`) é o mesmo no balão do item, na lista do dia (380 px) e na janela "Criar" (480 px): topo e rodapé fixos, só o meio rola, sempre inteiro na janela. O horário escolhido ou arrastado aparece na grade como um bloco tracejado neutro (`superficie3` com contorno `texto`) e o intervalo escrito, nunca na cor da marca. Cancelar usa `Ban` e excluir usa `Trash2`, os dois em `perigo`.
- **Cores de agenda fixas:** compromissos com alunos, eventos pessoais (a cor de cada `agenda_pessoal`) e **Aniversários em MAGENTA** (`COR_DOS_ANIVERSARIOS`, identificação, nunca situação; o bolo e o texto "Aniversário" dizem o que é).
- **Cartão Agenda do Início** (21/12; `treinador/painel/CartaoAgendaDoInicio`, `ui/MesEmGrade`): calendário do mês à esquerda (até 448 px) e, à direita, "Próximos" e o resumo de prazos; empilhado com menos de ~564 px de miolo. Dia do calendário: até 3 pontos de 6 px na cor de cada agenda, com a legenda embaixo; hoje no anel em `texto`; dia tocado com a seleção neutra. "Próximos": até 5 itens, com "Hoje", "Amanhã" ou "sex. 25/12" à esquerda do `BlocoDaAgenda`; vazio numa linha só ("Nada marcado nos próximos 30 dias"). Resumo: ícone + contagem + seta, a linha inteira é o link; com 4 itens ou mais nos Próximos ele desce para uma faixa embaixo das duas colunas, para não sobrar vazio sob o calendário. Nada rola por dentro. Na faixa, "Marcar" (ação tonal, com texto, o único criar), abrir e o funil com o contador neutro. Falha total: alerta com "Tentar de novo"; falha de uma fonte: o que veio e um aviso discreto.
- **Item aberto igual para todos** (`ItemDaAgendaAberto`): balão ao lado do bloco no PC, sem escurecer a tela (Esc e clique fora fecham), e `Folha` no celular; no topo, ícones Editar, Abrir detalhes, Excluir ou Cancelar (perigo, confirmação no próprio balão) e Fechar; embaixo, só as linhas preenchidas. Os detalhes abrem na lateral ou no centro pela preferência "Detalhes abrem"; na Agenda larga com "Na lateral", num painel ao lado do calendário (no molde do antigo painel fixo das Cobranças, apagado em 14/12). O aniversário só informa.
- **Janela "Criar" (29/12, plano `docs/planos/agenda-criar-google-29-12.md`; `EditorDaAgenda`):** três cascas do mesmo formulário. **Pequena** (480 px, ao lado do horário ou centralizada): em cima os alunos em chips ou o título grande só com a linha embaixo (`Campo sublinhado`), o segmento "Compromisso / Evento pessoal" (só ao criar) e o tipo; o resto em **linhas com ícone** (`LinhasDoFormulario`): ícone de 20 px numa coluna de 40, valor em semibold ou "Adicionar …" em `textoSuave`, alvo de 44; tocar abre os campos no próprio lugar, e o ícone com a seta fecha. **Grande** (`LARGURA_EDITOR` com o dia da pessoa à direita, a partir de 1100 px de janela; `LARGURA_FOLHA_LARGA` abaixo disso): topo e horário fixos na `faixa`, linhas todas abertas. **Celular:** tela cheia com as linhas e o Salvar fixo. Nas linhas o ícone e o texto de exemplo fazem o papel do rótulo visível; o nome acessível é sempre o do campo.
- **Editar na Agenda:** a mesma janela grande; o tipo fica. Título e dia inteiro só no evento. Numa série, "Salvar em" Só este / Este e os próximos / Todos fica no topo e é escolhido antes de salvar; o que o escopo não permite fica travado com o motivo (data só em Só este, agenda só em Todos, notificações do evento não em Só este). Evento ganhou notificações (até 5). Rodapé fixo Cancelar | Salvar; "Sair sem salvar?" com algo digitado.
- **Status:** testes das peças escritos (`contrasteDoBloco.test.ts`, `EditorDaAgenda.test.tsx`, `ItemDaAgendaAberto.test.tsx`, `agendaDoInicio.test.ts`); **não conferido** no nativo nem por captura (capturas da Agenda pendentes em `capturas\30-11-agenda\`).

### 4.18 Lote 01/12 (Gustavo; planos `docs/planos/*-01-12.md`)
- **Editores do Planejamento:** o modal "Modelo de dieta" usa a casca de "Usar receita" e "Usar semana de treino" (folha larga, lista à esquerda, prévia à direita, rodapé com aviso e "Usar este modelo"; no celular, em passos), com filtros por objetivo e origem. Tabela de alimentos, Observações e mobilidade usam a largura da coluna central ("o espaço que sobra vai para as colunas, nunca para os vãos"); "Adicionar próxima seção" continua a lista. Mobilidade em 3|3|2 colunas.
- **Prévia única:** sai o botão "Prévia" de dentro de cada série e item; entra um "Ver como o aluno" no cabeçalho do modelo (treino, dieta e uma refeição) e do plano do aluno, sem peça nova.
- **Paginação:** uma peça única em `ui/` (números, anterior/próxima, "X–Y de N"; compacta no celular; `nav` com rótulo e página atual anunciada), 20 por página, nas listas do Planejamento. Alunos, Atualizações e Exercícios ficam para o lote-03-12.
- **Esforço e resultado ao salvar o treino:** o deslizante de nota usa a cor de ação (contraste medido contra o cartão e a trilha `divisor`), com rótulos nas pontas e "Limpar"; o segmentado "Resultado" é tonal com contorno cheio de 2 px em `acao`, ✓ e rótulo semibold (receita da exceção, mais forte que os 35% da `GradeDoCuidado`).
- **Foto do treino e do feed:** quadro 4:5 por padrão com o formato por foto no feed; o teclado em folha (web) não cobre o campo (`ui/tecladoDaWeb.ts`).
- **Verde de concluído:** o "Fiz tudo" e o selo de concluído usam o verde de situação (`aluno/coresDoFeito.ts`), não a cor de ação.
- **Fotos de comparação:** o 1º toque escolhe o quadro e o 2º centraliza (zoom, centro e rotação por foto, montados no servidor).
- **Financeiro:** a folha de contratação em seções ("Valor do contrato", "Pagamento da entrada"), Entrada e Restante lado a lado, Resumo como recibo com o Total em destaque.
- **Telas somente leitura** do perfil com a trava "Só os próprios alunos": o menu esconde o que a API recusa.

### 4.19 Sem faixa vazia no painel do treinador (Gustavo, 07/12/2026; plano `docs/planos/sem-faixa-vazia.md`)

Nenhuma tela do painel (tudo que tem o menu lateral) deixa faixa vazia em monitor 16:9 ou 21:9: 1920×1080, 1366×768 e
1280×720, 2560×1080 e 3440×1440, com o menu aberto ou recolhido. Esta regra substitui os tetos de 06/12 e 07/12.

1. **Largura toda.** O conteúdo ocupa a largura inteira da área ao lado do menu, só com o respiro lateral padrão do tema
   (`respiroLateralDaTela`: 16; 48 na `ultralarga`). Nada de `maxWidth` ou teto com sobra, nem bloco centralizado com faixa
   dos lados.
2. **Proporção, não máximo.** A largura entre colunas é `flex` (por exemplo formulário 1,2 : prévia 1), com um mínimo
   quando preciso (prévia 360 ou 420), nunca um máximo que deixe sobra. Campo de texto pode ficar largo; a medida de
   leitura (~72 caracteres) vale para o parágrafo, não para o bloco.
3. **Área larga ganha colunas.** Prévia ao lado, índice, lista + detalhe, grade de cartões, colunas empilhadas
   (`ui/Alvenaria`), colunas independentes do Início (`ColunasDoInicio`). Nunca elementos esticados.
4. **Exceções (só estas).** Telas públicas sem menu (entrar, convite, inscrição, anamnese por link) e modais, folhas e
   diálogos podem centralizar e ter largura própria. Texto corrido de leitura (Termos e privacidade) fica numa coluna de
   leitura (≤ 720 px, um documento por vez em abas), com índice e notas ao lado num bloco de até 1400 px, centralizado (sobra dos
   dois lados) na rota inteira e encostado no menu dentro de Configurações (sobra só à direita): exceção só da sobra, a checagem de vazamento lateral vale. No guarda, cada exceção tem motivo numa lista explícita (além dessas, só os redirecionamentos).
5. **Sem faixa vazia por dentro (08/12).** Não basta encostar nas bordas: coluna larga com conteúdo estreito no meio,
   feed travado com o resto da tela vazio e cartão curto com o vazio da tela embaixo também reprovam. A coluna nunca é
   mais larga do que o conteúdo dela consegue ocupar (prévia de celular 720, texto de leitura 760): o resto vai para a
   vizinha; o que está em abas ou um embaixo do outro fica lado a lado quando cabe; cartões da mesma linha têm a mesma
   altura (referência: a Central).

**Base comum.** `ui/painelDoTreinador` (contexto posto por `app/treinador/_layout`) avisa a `Tela`, o `TelaDoEditor` e a
`BarraDaEdicao`; `larguraMaximaDoConteudo(largura, modo, noPainel)` ignora a `largura` declarada no painel, e só o modo
`LIMITADA` (escolha explícita em Aparência e preferências) limita a `LARGURA_MAXIMA` (1800). O padrão é ocupar tudo.

**Telas.** Editores de questionário: índice 240 fixo, vãos de 24, formulário 1,2 e prévia 1 (mínimo 420), barra de
Salvar/Publicar até a borda direita (`dominio/colunasDoQuestionario`). Modelo de metodologia (08/12; arranjo
de 21/12, `docs/planos/metodologia-leitura-21-12.md`, igual no editor e na leitura): "Geral" na largura toda em três colunas
iguais de no mínimo 320 (2 nas médias, 1 no celular; arredondamento e progressão | instruções | rodapé, com a troca livre só
no editor) e as três listas em colunas de no mínimo 360 (`treinador/marca/ColunasDaMetodologia`): cada cartão com a altura
do conteúdo, ordem fixa por número de colunas (3: uma lista por coluna; 2: tipos | técnicas e combinações), vão fixo e a
diferença só no fim da coluna (substitui os "cartões da mesma altura" de 08/12). Na leitura, o item usa a largura toda (sem
o teto de 72ch), o tipo mostra a prescrição padrão em chips neutros e a explicação perde o nome repetido no começo
(`dominio/leituraDaMetodologia`, só na exibição); o índice "Ir para" só com as listas empilhadas. Configurações com prévia
(`dominio/arranjoDoAviso`, `dominio/arranjoDaMarca`): a prévia tem a largura do que mostra e a sobra vai para o formulário,
em cartões da mesma altura por linha. Revisão da atualização e Números
sem teto. Início em colunas independentes: o próximo cartão vai para a coluna mais baixa (ordem de prioridade
preservada), cada cartão tem a altura do conteúdo e o vão vertical entre cartões da mesma coluna é só o espaçamento do
tema; 2 colunas desde ~900 px de área e 1 só no celular ou estreito. Em tela alta e larga (6 colunas e janela de
1150 px ou mais) quatro blocos do Início mostram os primeiros nomes, com teto e "Ver todos (N)" (`dominio/listasDoInicio`,
D7 de 08/12); nas outras, só contagens.

**Guarda.** `app/e2e/sem-faixa-vazia/guarda.ts` (arquivos `sem-faixa-vazia-1..8.spec.ts`) abre cada rota do painel (API simulada, dados fictícios) nas cinco
resoluções (1280×720, 1366×768, 1920×1080, 2560×1080 e 3440×1440), menu aberto e recolhido, mede a sobra à esquerda e à direita e falha se passar de respiro + 16 px; compara a
lista de rotas com o expo-router e falha se rota nova não tiver entrada. `sem-faixa-vazia-inicio.spec.ts` confere o Início
na vertical (vão entre cartões da mesma coluna ≤ espaçamento padrão; diferença entre a coluna mais alta e a mais baixa ≤
o maior cartão) com poucos dados, muitos dados e cartões vazios. Rota nova do painel entra nas listas do guarda.
Segunda medida (08/12, `sem-faixa-vazia/faixas.ts`): falha com faixa vazia por dentro da área, 96 px ou mais de largura e
60% ou mais da altura visível (caixa alta é superfície; o recortado por `overflow` escondido não conta; vazio de 80% da
largura é o fim da página). Faixa por decisão de produto: `faixaAceita` (rota toda) ou `faixaAceitaEm` (só numa
resolução e num estado do menu), sempre com o motivo. Estado que só aparece depois de um clique ganha entrada própria.
Terceira medida (09/12, `sem-faixa-vazia/colunas.ts`): a segunda só olha a janela visível e pede 60% da altura, então o
vazio embaixo de uma coluna curta, mais abaixo na página, passava (a Marca em 1920+). Agora a página inteira: em colunas
lado a lado (contêiner de 480 × 240 ou mais, colunas de 200 px ou mais; grade com linhas alinhadas e coluna que gruda ao
rolar ficam de fora), a base desenhada de cada coluna fica a no máximo 24 px da base do contêiner. Tela ainda não
corrigida fica em `COLUNAS_PENDENTES` (`sem-faixa-vazia/rotas.ts`): a medida vai para a tabela e as anotações, sem
reprovar; a correção tira o nome de lá.

### 4.20 Texto explicativo em lista com ícones (Gustavo, 14/12/2026; plano `docs/planos/lista-com-icones-global-14-12.md`)

Texto explicativo de 2+ ideias (D17) não vai mais como texto corrido no painel nem no app do aluno: vira `ui/ListaComIcones` (a peça nasceu no "Quem recebe e por onde" dos Lembretes e é única, sem segundo componente).
- Uma ideia por item, frase curta, ícone lucide que ajude a reconhecer (sempre `aria-hidden`); texto pode levar link (`ReactNode`).
- `colunas`: 1, 2, 3, 4 ou `'auto'` (precisa de `larguraDisponivel`, a da área já sem folga; o 1º desenho já sai certo, a lista nunca salta de colunas); a última linha é equilibrada (`linhasDaGrade`: 5 em 4 colunas = 3 + 2). **Cada item tem no máximo 420 px (`LARGURA_DO_ITEM`, 22/12)**: a lista fica à esquerda, com vão fixo, e a sobra da tela larga fica à direita, nunca entre os itens; a linha incompleta segue as colunas da de cima.
- `titulo` opcional (rótulo acima, grupo nomeado para o leitor de tela). `tom` `neutro` (padrão), `aviso` ou `perigo` pinta só o ícone, por item ou pela lista.
- Fora da regra: texto jurídico e de LGPD/privacidade (quem vê o dado, consentimento, cuidado com o arquivo exportado: fica corrido), texto escrito pelo treinador, ajuda de campo (`Campo` `ajuda`), `DicaDeTexto` (ⓘ), placeholder, PDF, estado vazio curto, erro e confirmação (`Alerta`, `PainelConfirmacao`), `descricao` do cabeçalho (ⓘ), o resumo na `descricao` do `Cartao` (P5: fica na faixa) e subtítulo de 1 linha.
- Fonte única: quando a mesma explicação aparece corrida em outro lugar (ajuda do campo, `descricao` do cartão, ⓘ), o domínio guarda as frases num array `as const` e a frase corrida é a junção (`join(' ')`); a tela monta os itens com `comIcones(frases, ícones)`, que não compila com um ícone a mais ou a menos.
- **Dentro do estado vazio a lista é sempre de 1 coluna** e entra pela prop `itens` do `Vazio` (`ui/Estados`, 22/12): um bloco só de até 640 px, centralizado, com ícone, título, uma frase, a lista e o botão no mesmo eixo, um embaixo do outro, e a altura do conteúdo. Nenhuma tela monta o vazio à mão. **No painel, no máximo três itens curtos** (o resto fica no ⓘ, como nos Planos do Financeiro): o cartão com o vazio precisa ficar abaixo de metade da altura em 1280×720, senão os lados viram faixa vazia (4.19). Não se resolve com `faixaAceita`.
- Tela nova já nasce assim; onde a conversão foi duvidosa, a lista está marcada `[duvidoso]` em `docs/planos/textos-explicativos-lista-com-icones-14-12.md`.
- **Glossário de métricas** (14/12, `docs/planos/glossario-de-metricas-15-12.md`): o bloco que define os números de uma tela ("Como contamos", "Como calculamos") é a `ui/GlossarioDeMetricas`, sobre a mesma `ListaComIcones` (item com `nome` em negrito e `mais` atrás de "ver mais"). Recolhido por padrão, lembrado por bloco neste aparelho (`paineisRecolhidos` com `glossario-aberto:<bloco>`), no fim da tela e na largura toda; parte opcional "Períodos e limites dos dados". Cada cartão de número (`CartaoDeIndicador` `ajuda`) e cada tabela (`Cartao` `aoLadoDoTitulo` + `DicaDeTexto`) leva o ⓘ com a mesma definição, da mesma fonte no domínio.

### 4.21 Gamificação explicada (Gustavo, 23/12/2026; plano `docs/planos/gamificacao-explicada.md`)
- **Mesmos cartões para treinador e aluno** (`gamificacao/explicacao/`: `CartaoDasPatentes`, `CartoesDasRegras`); os textos e as contas
  moram em `dominio/explicacaoDaGamificacao`. Número nenhum é escrito na tela: tudo vem da rota de regras.
- **Treinador (Configurações › Gamificação):** as chaves ficam no topo; os outros cinco cartões vão em 2 colunas
  a partir de 1240 px de área (patentes e emblemas à esquerda; XP, sequência e ranking à direita) e em 1 abaixo disso.
- **"O que o aluno vê" (23/12):** dois cartões iguais, um por chave (`CaixaSelecao emCartao`), cada um com a frase e um exemplo fixo
  (fictício, `EXEMPLO_*` em `dominio/explicacaoDaGamificacao`; não espera as regras). O XP do exemplo e o nome do ranking seguem o
  `modo` das regras; enquanto elas não chegam, o exemplo sai sem XP. Lado a lado a partir de 640 px de cartão, um por
  linha abaixo. Desligado, o exemplo se apaga e o cartão não muda de altura, nem quando a frase dá lugar ao motivo.
- **Patente aberta (23/12):** topo com o nome, a frase do tempo logo embaixo e "Ver na lista de alunos" com seta à direita. Divisões em
  peças baixas ("Ferro III · 0 XP · 96 alunos"): para a equipe são filtro (`aria-pressed`, contorno `bordaCampo` e ✓ fora do
  fluxo); para o aluno, só texto. Abaixo de 900 px de cartão as três dividem a linha, com o nome em cima do resto. A Lenda não tem divisão.
- **Alunos da patente:** contagem, busca e ordem numa linha (no celular, a busca desce); 1 a 4 colunas iguais pela largura do
  cartão (uma a cada 300 px), 12 por página com a `Paginacao`. A linha inteira é o link da ficha: símbolo, nome com reticências,
  barra e "Faltam N XP para …", seta. Progresso ao lado do nome com 440 px ou mais de coluna; abaixo disso (celular e várias colunas),
  embaixo. Altura da linha fixa por arranjo: com mais de uma página, a lista guarda a altura da cheia sem medir. "Quase lá" é `Selo`
  neutro em pílula.
- **Patentes:** 8 em linha a partir de 600 px de cartão, lista abaixo; o detalhe abre embaixo. Os emblemas seguem a 4.8, com os
  desenhos à vista na família fechada.
- **Aluno (Conquistas › Como funciona):** folha com os mesmos cartões, a patente dele marcada, sem número de colega nem secreto.
- **Subida de patente (23/12; `aluno/conquistas/patente/`):** tela cheia escura nos dois temas, uma vez por aluno, com o símbolo, os
  enfeites da patente (`ui/EnfeitesDaPatente`), a barra até a próxima, "Compartilhar" e "Continuar"; sem confete, no máximo 40
  partículas (20 em aparelho fraco ou janela pequena, 0 com movimento reduzido). Subir só de divisão não abre tela: fica no cartão
  Conquistas.
- **Temporadas (24/12; plano `docs/planos/temporadas.md`):** um número só na tela, o XP da temporada; o total da vida nunca aparece
  ao lado. Em Conquistas a atual vem em destaque (símbolo de 96 px) e "Suas temporadas" logo abaixo, com blocos em até 4 colunas que
  dividem a linha toda. O fim da temporada usa a mesma cena da subida de patente, sem barra, em dois passos (rank final com os
  números; "Nova temporada" parada). Moldura do rank: dois anéis nas cores da patente e o símbolo embaixo, com o nome escrito.
- **Estilo do elo (31/12; plano `docs/planos/compartilhar-estilos-e-elos-31-12.md`):** o Lapidado é desenho; os outros quatro são
  imagem, maior que a caixa em `ui/Patente` (1,25×) porque o símbolo ocupa menos do quadro. A escolha do aluno é um `radiogroup` de cartões com o
  próprio elo, seleção neutra com ✓ e "Salvar estilo"; as chaves do treinador são blocos iguais com o mesmo elo de exemplo.

### 4.22 Letra legível no app do aluno (Gustavo, 30/12/2026; plano `docs/planos/letra-legivel-no-app-do-aluno-30-12.md`)

Retorno do treinador: o aluno não percebe texto pequeno e cinza, erra a substituição e não vê a observação.

- **Regra:** no app do aluno, o que o treinador escreveu, ou o que o aluno precisa ler para fazer certo, nunca é cinza nem
  menor que 15 px. É `corpo` na cor `texto`; as variantes `pequeno`, `suave`, `rotulo` e `secao` nascem em `textoSuave` e
  não servem para isso.
- **Cinza só para apoio de verdade:** data, "(opcional)", contagem e andamento ("3 de 7"), kcal e macros ao lado da
  quantidade, último registro e origem da sugestão, estado de salvamento, busca vazia, legenda de gráfico.
- **Recado do treinador = `aluno/RecadoDoTreinador`, a única peça:** fundo opaco pintado com `informacao`
  (`ui/superficiePintada`, 14%), faixa de 4 px e ícone em `informacao`, título "Do seu treinador" em 15 semi e o texto em 15
  normal na cor `texto`. Não usa marca, cor de ação nem âmbar: não é ação nem pendência. Contraste em
  `ui/contrasteDasPecas.test.ts`.
- **Nunca nasce escondido:** recolhido, o começo aparece (até duas linhas, `ComecoDoRecado`), no `resumoFechado` do `Cartao`
  ou embaixo da linha que abre, fora do botão, para o nome acessível dele não mudar. O que não abre mostra o texto inteiro.
- **Calma:** só o título do recado é semi. Um recado por texto do treinador; cartão que já se chama "Orientações" não
  repete o título.
- **Botão de troca da dieta:** 44 px de altura visível, largura do item, contorno `bordaCampo`. Aberto, o título diz o que
  fazer e cada opção é uma linha com o nome em semi e a quantidade em 18 negrito.
- **PDF:** o mesmo texto sai na cor e no tamanho do corpo, com a faixa lateral (`.recado` em `pdf/html.ts`).

## 5. Os problemas de design que estamos resolvendo

Origem principal: a reunião gravada de 29/10, com o treinador usando o sistema por 40 minutos. Ele elogiou a
fluidez, mas **dependeu de explicação para se achar**. O diagnóstico é de **orientação**, não de cor.

### 5.1 "Tudo parece uma coisa só, sem início e fim"

- **Sintoma:** em telas densas (editor de treino, ficha do aluno, pasta), não dava para ver onde um bloco terminava
  e o outro começava.
- **Causa no código:** o cartão do exercício e o grupo de séries usavam a mesma superfície e bordas muito parecidas;
  bordas e faixas eram claras demais.
- **O que já fizemos (30/10):**
  - faixa de cabeçalho em todo cartão com título e no topo de toda Folha;
  - bordas mais fortes nos temas;
  - exercício como bloco principal e grupo de séries como região interna diferente;
  - pasta com Treino, Dieta e Mobilidade em blocos próprios;
  - tema "Claro areia".
- **O que ainda pede atenção:** não cair no extremo oposto. Cartão dentro de cartão dentro de cartão deixa a tela
  pesada. Regra: **contorno forte só no grupo principal; nos níveis de dentro, divisor ou recuo.**

### 5.2 Confusão entre "pasta", "plano" e "o que o aluno vê"

- **Sintoma:** com duas pastas "ativas", o treinador não sabia qual o aluno estava usando, e achava que finalizar
  a pasta antiga trocava o aluno para a nova.
- **Realidade do sistema:** são três coisas diferentes:
  - **pasta aberta/concluída** é organização;
  - **plano rascunho/publicado** é disponibilidade;
  - **plano em uso pelo aluno** é o último publicado de cada tipo.
- **O que já fizemos:**
  - o filtro passou de "Ativas" para "Abertas";
  - cada plano mostra o selo "Em uso pelo aluno";
  - finalizar explica que não troca o que o aluno vê;
  - aplicar modelo e copiar plano pedem o destino e dizem que entra como rascunho.

### 5.3 Ação que não faz o que parece

- **Sintoma:** na importação, "Escolher Alunos" parecia enviar o arquivo e o botão de modelo parecia importar.
  O lugar de enviar o arquivo ficava escondido lá embaixo.
- **O que já fizemos:**
  - assistente em etapas: destino e arquivo, configuração, mapeamento, validação, resultado;
  - baixar modelo virou ação secundária;
  - "Voltar" em vez de "Cancelar";
  - a planilha aparece inteira e dá para corrigir células na própria tabela.
- **Princípio:** o rótulo do botão diz **o resultado** ("Enviar planilha", "Publicar para o aluno"), não a mecânica.

### 5.4 Linguagem que mistura conceitos

- "Porção da embalagem" era lida como "dose prescrita"; agora o campo se chama **Dose prescrita** e a porção aparece
  só como referência.
- Quantidade sem fator de cocção era lida como "compra em cru"; agora o item mostra "Sem fator" / "(como na dieta)".
  Na pendência: separar escrito "Conforme a dieta" de "Estimativa para compra".
- O gráfico de peso "sumia" com um registro só; hoje (13/11) ele aparece com um registro, mostrando só o ponto, e a linha vem a partir de dois. O cartão Peso começa por um resumo acima da lista e do gráfico, lado a lado no cartão largo e em abas no estreito (23/12) ("Último registro", "Desde o registro anterior" e, a partir de 3 registros, "Desde o começo"); a Lista tem Data, Peso, Variação e Ações, com a observação (só da equipe) como detalhe do registro e a meta escrita abaixo do resumo. A legenda das setas saiu: seta e sinal já dizem a direção. A Avaliação física abre pela Evolução (abas Evolução e Comparar com 2 ou mais avaliações; plano `docs/planos/avaliacao-fisica-visual.md`).
- **Princípio:** linguagem do treinador, não do banco. Se dois conceitos podem ser confundidos, os nomes têm de ser
  visivelmente diferentes.

### 5.5 Excesso de informação ao mesmo tempo

- **Sintoma:** formulários longos (série com técnica, carga e esforço; dieta com opções e complementos) mostram
  tudo de uma vez.
- **Caminho:** revelar aos poucos (abrir o detalhe quando precisa), com um resumo fiel do que já foi preenchido, e
  levar direto ao erro escondido ("N problemas · ir ao primeiro").

### 5.6 O que ainda está em aberto

| Tema | Situação |
| --- | --- |
| Painel do treinador em blocos (Próximo passo → Acompanhamento → Planejamento), inspirado na referência | Não começou; é a próxima frente grande. |
| Orientação no primeiro uso, além do passeio pelo menu | Não começou. |
| Categorias de suplementos do catálogo ("Suplementos / Whey" → "Whey") | Feito na V047: tira o prefixo só do item com nome e categoria ainda iguais aos do catálogo padrão (o que o treinador editou fica); o `heavysuppz.json` e o do importador já vêm sem prefixo. |
| Textos de modelo × plano do aluno e dos complementos da dieta | Ajuste pequeno, pendente. |
| Escolher a linha do cabeçalho na importação | Pendente; muda a API e a tela. |
| A planilha que falhou na reunião | Só dá para reproduzir com os nomes das abas e das colunas, sem dados. |
| Pendências de design do lote de 26/11 | **Peça compartilhada:** o Espaço não escolhe nos radiogroups do `ToggleGroup`/`Escolha` (limite do primitivo; vale para as grades da folha de cuidado de saúde); `ui/AjudaDoCabecalho` poderia aceitar o rótulo do ⓘ (o `DicaDaPrevia` da lista de compras o duplica); `CartaoFormasDeRecebimento` ainda usa `fantasmaNaColuna` em "Manter a chave gravada". **Divergências:** "Retomar" por linha da importação é `acao` (a regra de 24/11 diria `secundario`; mantido por pedido); excluir é um botão `perigo` ao lado do ⋯ só na mobilidade (treino: "Remover sessão" no ⋯; dieta: "Excluir" ao lado do ⋯). **Sem aparelho (nativo):** toast da `Folha`, dica do ⓘ da prévia da lista de compras e arraste por toque longo das opções da refeição. **Outras:** em 3440 sobra um vão entre a coluna e o conteúdo das Configurações; rótulos personalizados de opção ("Opção Principal") viram letras na 1ª reordenação; as dúzias da lista de compras não vão ao PDF. |
| Decisões e sugestões da leva 3 (27/11, sem commit; plano `docs/planos/serie-aberta-e-tela-completa-27-11.md`) | **A1 (Gustavo):** três `acao` perto no painel do exercício: "Trocar exercício" (pedido 36), "Usar receita de séries" no título Séries e "Adicionar exercício" na coluna ao lado, contra o "um `acao` por área" (4.5); até a resposta, segue o pedido. **A2 (Gustavo):** "Alterações não salvas" em âmbar na faixa única do modelo (proposta 0.1, já no código) × D12 neutra (4.7). **Rascunho** da folha da pasta em âmbar (pedido) × o neutro do guia na lista de pastas. **Revisão de 28/11 (decisões abertas):** ~~borda na série aberta~~ decidida pelo Gustavo em 28/11: borda na cor de ação e fundo na cor do tipo (4.5, "Um nível de destaque por vez"); RPE no mesmo seletor do RIR; "Carga diferente por bloco" com os campos em lista; faixa compacta abaixo de 1600 px sem os totais. **Feito em 28/11 (sem commit):** pendência âmbar no descanso vazio do cluster, sem erro no campo; `ImagemProtegida` com `dentroDeBotao` ("Não carregou" sem botão próprio na miniatura). **Sugestões ao design system (não feitas, pedem escopo):** tipo `informacao` no `ui/Selo` (o "Agendado" está neutro por falta dele); `ui/EscolhaSuspensa` sem estado ocupado nem desabilitado e com 52 px de altura (a proposta dizia 46); `ui/Botao` com `aria-disabled` que não perde o foco (decidir); `Icone` no `ui/DicaDeTexto`; `CampoDaSerie` (`LinhaDoFormulario`) com `autoFocus` e `aoValidade`; `ImagemProtegida` com papel `button` (hoje `imagebutton`); token próprio para o palco escuro da foto (o visualizador usa `ESCURO.fundo`). |

---

## 6. A questão principal: funcionalidade, simplicidade e rapidez

Toda mudança de design passa por estas três perguntas, nesta ordem. Quando uma melhora visual piora uma delas,
**a melhora visual perde.**

### 6.1 Funcionalidade: não quebrar o que funciona

O app tem regras que não aparecem na tela mas sustentam tudo. Um ajuste visual **nunca** mexe em:

- **Plano publicado:** é imutável. Editar mexe só no rascunho; publicar cria versão nova.
- **Registro do aluno:** carga, repetições e séries têm a fila offline e o reenvio idempotente.
- **Metodologia:** tipos de série, técnicas, grupos, etapas de Cluster/Rest-pause e carga sugerida têm contrato
  próprio com a API.
- **Isolamento e permissões:** um treinador nunca vê dado de outra consultoria; a tela só esconde, quem barra é a API.
- **Ausência de dado:** é "—" (nos pares dos Dados do aluno, "Não informado"), nunca zero, e nada de opinar sobre saúde.

Como garantimos:
- testes de regra pura (Jest) e testes de tela em 390 e 1280 px (Playwright) antes de subir;
- mudança visual vem **separada** de mudança de comportamento, para cada uma ser revisada pelo que é.

### 6.2 Simplicidade: menos coisas, mais claras

- **Um botão principal por área.** Se tudo é destaque, nada é.
- **Peças que já existem antes de peças novas.** Hoje são cerca de 100 peças compartilhadas; outro jeito de fazer
  cartão, lista ou escolha só entra se nenhuma servir, e então vira peça compartilhada.
- **Nada de framework visual novo** nem segunda versão de uma função que já existe: melhorar a descoberta e a
  apresentação do que já está lá.
- **Esconder o avançado, não o essencial.** O dia a dia (registrar série, revisar atualização, publicar plano) tem
  de estar a um ou dois toques.
- **Cor não é decoração.** Não pintar cada cartão de uma cor; a cor diz status ou marca, e só.
- **Texto curto e concreto.** Ajuda de campo só onde evita erro, em uma linha.

### 6.3 Rapidez: para o treinador no PC e para o aluno no celular

**O que já ajuda:**
- React Compiler (memoização automática).
- Peças leves: sem sombras, gradientes ou bibliotecas de gráfico.
- Listas grandes paginadas na API (alunos, interessados, auditoria).
- O aluno abre e registra **sem internet**: o plano fica salvo no aparelho e a série gravada aparece na hora.
- Fontes carregadas só nos pesos usados.

**Pontos de atenção medidos (30/10):**
- **O pacote da web é dividido por área (30/12):** entrada, aluno, treinador e páginas públicas (`docs/regras/app-testes-e-build.md`). A entrada
  baixa 1,3 MB (eram 4,7 MB). O que ainda pesa em todo mundo: `react-native-reanimated` inteiro e a Ajuda, no pedaço comum.
- **Listas renderizadas inteiras** (`map` dentro de rolagem, sem virtualização). Funciona com o volume de hoje,
  mas a planilha da importação já precisou de páginas de 50 linhas. Lista que pode passar de algumas centenas de
  itens deve paginar ou virtualizar.
- **Telas muito grandes num arquivo** (importação, editores de treino e dieta, folha do interessado: 500 a 750 linhas)
  são mais difíceis de manter rápidas e corretas. Dividir quando uma mudança tocar nelas.
- **Mais faixas e bordas = mais elementos na tela.** Na hierarquia visual, preferir resolver com cor de superfície
  e divisor (barato) a acrescentar camadas de `View`.

### 6.4 Lista de conferência para qualquer mudança visual

- [ ] Em 390 px e em 1280 px dá para dizer onde cada bloco começa e termina, sem depender da cor?
- [ ] Funciona no claro, no escuro, no claro areia e no contraste alto (contraste conferido)?
- [ ] O botão diz o resultado da ação? Há só um botão principal na área?
- [ ] Reaproveitou uma peça de `ui/` em vez de criar outra?
- [ ] Nenhuma regra de negócio, contrato da API, fila offline ou publicação mudou por causa do visual?
- [ ] Teclado, foco, leitor de tela e toque de 44 px continuam funcionando?
- [ ] A tela não ficou mais pesada (mais camadas, lista inteira sem página, import grande numa tela do aluno)?
- [ ] Jest, lint, typecheck e o e2e da tela passaram?

**Composição (4.6; vale para tela com modal, formulário, filtro, opções, prévia ou mensagens):**

- [ ] Qual padrão da 4.6 a tela usa (P1 a P5)? Foi reutilizada a peça dele, e a exceção, se houver, está justificada?
- [ ] **Alinhamento:** rótulos, campos, botões e legendas compartilham a mesma borda esquerda; campos de uma linha têm a
  mesma altura e a base alinhada, também quando só um deles mostra erro.
- [ ] **Espaços vazios:** nenhum vão entre blocos que não seja o espaçamento da grade de 8 px; nenhum bloco com sobra
  esticada ao lado (linha de opções, grade de cartões, par de campos).
- [ ] **Posição das ações:** a ação principal fica no mesmo lugar que nas telas equivalentes (rodapé fixo, à direita no
  PC, em coluna e `cheia` no celular); só uma ação principal por área.
- [ ] **Rolagem:** o cabeçalho e o rodapé do modal não rolam, só o corpo; o rodapé está visível sem rolar em 390 e em
  1280 px (e com o teclado aberto no celular).
- [ ] **Mensagens:** cada motivo ou aviso aparece uma vez, junto do elemento a que se refere, com ícone ou texto além da cor.
- [ ] **Consistência:** a tela foi comparada com pelo menos uma tela equivalente (mesmo padrão) em 390 e 1280 px e a
  diferença que sobrou é uma variante nomeada na 4.6.
- [ ] A captura de cada largura e tema conferido está citada no plano da frente; o que não foi conferido está dito.

---

## 7. Glossário rápido

| Termo | Significado |
| --- | --- |
| Consultoria | O "espaço" de um treinador e sua equipe. Isolado dos outros. |
| Pasta | Período de acompanhamento do aluno; agrupa treino, dieta e mobilidade. Aberta ou concluída. |
| Plano | Treino, dieta ou mobilidade dentro da pasta. Rascunho → publicado (versão imutável). |
| Em uso pelo aluno | O último plano publicado de cada tipo; é o que o aluno vê. |
| Modelo | Molde no Planejamento; aplicar cria uma cópia independente no aluno. |
| Metodologia | Tipos de série (Aquecimento, FS, WS, Top set, Back off), técnicas e combinações da consultoria. |
| Atualização | O questionário que o aluno responde no fim de cada pasta. |
| Folha | Painel por cima da tela (formulário, escolha, detalhe). |
| Faixa | O topo destacado de um cartão ou folha, onde ficam título e ações. |

---

## 8. Onde ler mais

- `AGENTS.md` (raiz), `docs/regras/` e `app/AGENTS.md`: todas as regras do projeto; o design está em `docs/regras/app-design-e-pecas.md` (seções "Design", "Níveis",
  "Tipografia", "Botões" e "Seleção").
- `app/src/tema/tokens.ts`: as cores e medidas, com o porquê de cada uma.
- `docs/planos/clareza-do-treinador.md`: decisões e entregas da frente de clareza (reunião de 29/10).
- `docs/planos/README.md`: índice das frentes e pendências.

## Lote 30/11 (madrugada): largura, índice de seções, cor livre das tags, receita do treino

- **Largura das telas de configuração (item 0):** Automática = sem teto que centraliza; as colunas crescem até preencher a área; teto só na Limitada (1800) e no texto corrido (~760 px). Cartões na mesma linha têm a mesma altura (a prop opcional `preencher` de `ui/Cartao` estica o cartão; o conteúdo fica no topo e a sobra fica no fim do cartão, nunca dentro de moldura, campo ou prévia). Revisão de 30/11: campos e avisos de formulário param em 640 px (Recebimento), editor da dieta em 1040 (`LARGURA_EDITOR`), editor do questionário em 1100 com prévia até 720 e bloco de 2128, prazo de contratos em 440, prévia da fase em 440 fixos com três colunas a partir de 1520 de área; a Aparência busca colunas de até 800 px (2 em 1366/1920, 3 em 2560/3440). Cartões em colunas seguem a regra de 15/12 da 4.10 (vão fixo, coluna decidida por faixa, diferença no fim da coluna). Prévias laterais não são mais `sticky` (as colunas esticam).
- **`ui/EscolhaEmCartoes`:** opções em cartões de rádio (Prazo para assinar: "Não travar o acesso" / "Travar depois de um prazo" com dias de 1 a 60). Com `neutra` (Força e jeito do Over, 01/01): ícone à esquerda, ✓ à direita, `nota` embaixo e seleção neutra; para escolhas que não abrem campo dentro do cartão.
- **`ui/IndiceDeSecoes` ("Nesta página"):** cartão com quadrados numerados, título de até 2 linhas, linha de meta, item ativo tonal com barra de 2 px, "Seção N de M" à direita do título (só as numeradas contam; lista sem números diz "N de M"), o que corrigir em texto embaixo da meta (⊗ e `perigo`, o "Corrigir" da 4.5, porque impede de seguir; 27/12, antes ponto âmbar) e rodapé "Resumo" em Geist Mono; usado no editor de questionário, no editor de perfil da equipe, nos Termos e na Ajuda (props opcionais `fixo`, `papel` e `rotulo`; o cartão fixo nunca passa da base da janela e a lista rola por dentro). O nome acessível diz "a corrigir: …", que vale para publicar e para salvar, e a posição da seção.
- **Cor das tags:** `ui/SeletorDeCor` (22/12, compartilhado com a Agenda e a Cor de ação) com 10 atalhos + "Personalizada" (`ui/BotaoCorPersonalizada` + `ui/SeletorDeCorPersonalizada`: quadrado SV, barra de matiz, HEX com copiar; desde 09/12 o mesmo botão é a última opção da "Cor da marca", no lugar do campo "Outra cor", com a prévia e as regras da marca); texto do chip preto ou branco por contraste ≥ 4,5:1 (`dominio/corDaTag`); borda de 1 px quando a cor tem menos de 3:1 contra o cartão; `MISTURA_DO_CHIP = 0.15` aprovado em 30/11 (fundo do chip = cor misturada 15% com a superfície; 0 = cor pura): o texto fica em 4,58:1 ou mais para qualquer cor nos dois temas (#FFFF00, #00FFFF, #000000 e #FFFFFF medidos, mais varredura de matiz, saturação e brilho; `dominio/corDaTag.test.ts`). O popover da cor abre onde cabe (`dominio/corDaTagLugar`: abaixo, acima, à esquerda, à direita, senão no lado com mais espaço, rolando por dentro), nunca cobre o botão e fica a 16 px da borda. Limite conhecido: o contorno da pílula cai a 2,4–3,0:1 na linha selecionada e na "Prévia" do popover (o nome continua ≥ 4,5:1); corrigir pede uma opção de superfície em `ChipDeTag`.
- **Planilha completa:** `IndicadorDeEtapas`, `RodapeDoAssistente` (estado à esquerda, Cancelar e Continuar à direita, motivo do bloqueio ao lado) e `ColunasDoAssistente`; "O arquivo não fica guardado" aparece uma vez. Revisão de 30/11: `MolduraDoAssistente` (faixa de cima e rodapé fora da rolagem, opacos, rodapé sempre no fim da janela) no lugar da `TelaDoEditor`, com largura útil de 1280 centralizada: **exceção à regra "Automática = sem teto"** (decisão a confirmar). `TelaImportacao` (uma aba) ainda usa o rodapé da `TelaDoEditor`, com os mesmos defeitos (pendência).
- **Dieta: observação por alimento (30/11):** até 300 caracteres, no JSON do item (sem migration, como na mobilidade); linha "Observação" no fim do alimento aberto, mostrada abaixo do alimento na prévia, na dieta do aluno e no PDF (o da mobilidade também mostra a observação).
- **Receita do treino em Mobilidade e Dieta:** cabeçalho único, três colunas sem margem lateral (índice ~240 | editor | resumo ~260), item do índice com número, título, meta, selo "Editando" e chevron; cartão do editor com borda de ação à esquerda; prévia "para o aluno" minimizável pela mesma preferência `previaNoEditor` (limiar 1360); resumo em cartões pequenos e barras. Dieta: alimento em linha expansível (uma aberta por vez, a primeira nasce aberta; o novo e o com erro abrem sozinhos); Complementos (Orientações, Observações, Suplementação, Outros) entram no índice depois das refeições com contagem e pendência. `LARGURA_DA_TABELA` dos complementos é 680.
- **Regra de ouro:** nenhum arquivo da tela de montagem do treino foi alterado; só `BotaoDaPreviaDaSerie` e `lugarDaPrevia` são importados.
