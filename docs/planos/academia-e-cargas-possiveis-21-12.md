# Overtraining — academia do aluno e cargas possíveis

Situação: Passos 1 a 5 feitos; segue em `carga-e-bateria.md` · Onde: main · Atualizado: 29/12/2026

## Objetivo

O aluno informa uma vez o que a academia dele tem (anilhas, pilhas, halteres) e o app passa a sugerir só cargas que ele consegue montar. Exemplo da gravação: 77 kg × 70 % = 53,9 kg, que no app de outro treinador não era editável; aqui a sugestão vira a carga possível mais próxima e continua editável. Hoje `app/src/dominio/cargas.ts` arredonda por um passo único da metodologia (`arredondamentoKg`).

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Onde mora | No aparelho do aluno, nas preferências pessoais (`dominio/preferencias.ts`, `treinos:<usuarioId>:preferencias`). Sem API na V1; o treinador ver o equipamento é a Fase 2. **Muda em 29/12:** passa para a conta do aluno no PR 2 de `carga-e-bateria.md` | Proposta; Gustavo (29/12) |
| 2 | Barra e carrinho | Contar só as anilhas: o total digitado ignora o peso da barra ou do carrinho | Gustavo (21/12) |
| 3 | Equipamentos da V1 | Barra, placas por lado, pilha, pilha com pesos auxiliares e halteres | Gustavo (21/12) |
| 4 | Carga fixa do treinador | A carga do treinador não é trocada: o app mostra a mais próxima como dica | Gustavo (21/12) |
| 5 | Academias | Uma só, sem limite de quantidade por anilha | Gustavo (21/12) |
| 6 | Arredondamento | Mais próxima possível; empate vai para a menor; mostrar as vizinhas; a progressão sobe para a próxima carga que existe | Proposta |
| 7 | Unidade | Inventário sempre em kg (lb só na exibição, `dominio/unidadeDeCarga.ts`) | Regra do projeto |
| 8 | Sem equipamento cadastrado | Nada muda: vale o arredondamento de hoje | Proposta |
| 9 | Foto das anilhas e Google Maps | Ficam para depois | Proposta |

## Passos

- [x] 1. Regra pura `dominio/cargasPossiveis.ts` com testes (anilhas por lado, pilha, auxiliares, halteres, vizinhas) — feito no commit cac3feec2 (local); run da CI: pendente
- [x] 2. Preferência "Minha academia" (inventário) em `dominio/preferencias.ts`, com migração do JSON existente — feito no commit cac3feec2 (local; sem migração de JSON, o campo novo nasce nulo); run da CI: pendente
- [x] 3. Tipo de equipamento por exercício (sugerido pelo campo Equipamento da biblioteca; editável; guardado no aparelho) — regra feita no commit cac3feec2 (`sugerirTipoDeEquipamento`, `tipoDoExercicio`); a escolha na tela fica no passo 5; run da CI: pendente
- [x] 4. Integrar em `cargas.ts` (`sugestaoSobreReferencia`, `calcularProgressaoDeTrabalho`) por parâmetro opcional — feito no commit cac3feec2 (parâmetro opcional `cargasPossiveis`; ligar nos chamadores é do passo 5); run da CI: pendente
- [x] 5. Telas: Perfil › Preferências › Minha academia; escolha do tipo na primeira vez que o exercício aparece; vizinhas e a dica da carga fixa no `ExercicioAluno` — feito nos commits 9152e764a, 3315c2d00 e b1171e3a1 (locais; Minha academia ficou em Conta › Minha academia, `?secao=academia`; `cargasPossiveis` ligado nos dois chamadores); e2e `carga-extra-e-academia.spec.ts`; run da CI: pendente
- [ ] 6. Fase 2 (só depois do uso real): enviar o inventário à API para o treinador ver — commit/run: —

Passos 1 e 4 ficam com o `executor` (regra e teste primeiro); 2 e 3 também; 5 vai para o `executor-front`. Passo 5 não pode acrescentar toques ao registro simples.

### Como calcula

- **Placas por lado:** total digitado = soma por lado × 2. Para a carga alvo, melhor combinação de anilhas por lado (menor número de peças, `dominio/anilhasMontadas`, 29/12; pegar sempre a maior errava com 15 e 10). Ex.: 28 kg por lado → 20 + 5 + 2,5 = 27,5.
- **Barra:** só as anilhas contam (decisão 2); a barra não entra no total. Leg press 400 kg = 200 por lado.
- **Pilha:** passo da pilha (informado) e, se houver, pesos auxiliares (ex.: 1 e 2,5). Cargas possíveis = pilha × k + qualquer soma de auxiliares.
- **Halteres:** lista de pesos que existem (passo e máximo informados); a carga é por halter.
- Nada de default inventado de pilha ou haltere: o aluno informa. Só as anilhas 20, 10, 5 e 2,5 vêm como sugestão inicial, por terem sido citadas na gravação, e são editáveis.

**Aceite.** 77 × 0,7 = 53,9 com anilhas 20/10/5/2,5 sugere 50 ou 54 conforme as anilhas por lado e mostra as vizinhas. Carga fixa do treinador de 53,9 continua 53,9 com a dica "mais próxima possível: …". Sem inventário, a sugestão é a de hoje e os testes atuais de `cargas.test.ts` seguem passando. Progressão de 50 sobe para a próxima carga que existe, não para 52,5 se ela não é montável. Trocar a unidade para lb não muda o inventário.

## Fora do escopo

- Foto das anilhas, Google Maps, várias academias, limite de quantidade, recomendação de carga.

## O que ficou para trás

- Passos 1 a 5 feitos (21/12, só no app). Limites da tela: a linha Equipamento não tem "agora não" (aparece até o aluno escolher; dispensar pediria outro campo guardado) e a Ajuda repete o texto do `COMO_FUNCIONA_A_ACADEMIA` (o `ajuda/conteudo.ts` não importa nada); os guias em PDF precisam ser gerados de novo no lote.

- Decisões para o Gustavo: (1) a conta real do exemplo da aceitação dá 53,9 → 55, não 54, com 20/10/5/2,5 por lado (os totais são múltiplos de 5); (2) os pesos auxiliares da pilha são lidos como subconjunto (cada um no máximo uma vez); (3) barra e placas por lado se comportam igual (2 × a soma de um lado); (4) um único passo de pilha para a academia toda (**sai em 29/12:** cada máquina tem os pesos dela, PR 2 de `carga-e-bateria.md`, e a academia passa para a conta do aluno); (5) o equipamento "Máquina" não tem sugestão automática de tipo, a tela pergunta.
