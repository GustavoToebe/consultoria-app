# Água: meta definida pelo treinador, sem precisar de dieta

Situação: Pronto para a CI (A1 a A6 no worktree `consultoria-app-agua`, branch `agua-21-12`) · Onde: branch `agua-21-12` · Atualizado: 21/12/2026, conferido na `origin/main` (última migration V165; arquivos lidos: `agua/*`, `treinador/CartaoAgua.tsx`, `aluno/CartaoAguaDoDia.tsx`, `dominio/aguaDoDia.ts`, `dominio/preferenciaDeAgua.ts`)

## Pedido

Um treinador perguntou (21/12): "como treinador, dá para mexer na quantidade de água do aluno sem adicionar dieta? ou já tem essa forma?" O Gustavo pediu o plano completo.

## O que existe hoje (lido na main)

- **Meta do treinador = `ConteudoDieta.aguaLitros`**, campo "Água por dia" no "Total do dia" do editor da dieta (0,1 a 20 L). Sem dieta publicada com esse campo, o treinador não tem onde definir. Chega ao aluno por `aluno/useDietaDoAluno` (online ou a última salva no aparelho) como prop `metaLitros` do `CartaoAguaDoDia`.
- **Meta do aluno**: `preferencia_de_agua.meta_ml` (V165, 500 a 10.000 ml), por `GET`/`PUT /aluno/agua/preferencia` (`AlunoAguaController`) e a tela `aluno/conta/PreferenciasDaAgua`. O `PreferenciaRequest` carrega recipientes, `metaMl` e `alteradoNoAparelhoEm` (último a chegar vence).
- **Quem decide qual vale:** `metaQueVale(aguaLitrosDoTreinador, metaMlDoAluno)` em `dominio/preferenciaDeAgua.ts:67` — a do treinador (dieta) ganha da do aluno; devolve `{ml, origem: 'TREINADOR' | 'ALUNO'}`, e o cartão escreve "Meta definida pelo seu treinador" ou "Sua meta".
- **Treinador só lê** a água: `GET /alunos/{alunoId}/agua` (`REGISTRO_LER` + `ALUNO_SENSIVEL_LER`) e `treinador/CartaoAgua`, que busca a meta com `metaDaDietaEmUso(alunoId)` e só a mostra com `DIETA_LER` (`comDieta`). Não há rota nem tela para escrever meta.
- Dado de dieta (LGPD): exportação (seção `agua`), anonimização e "Excluir minha conta" apagam a água; nada de valor em log.

Conclusão: **hoje não dá**. A mudança é pequena porque a precedência já existe num único ponto.

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Onde o treinador define | No `CartaoAgua` da ficha: "Definir meta" (folha com litros, uma casa decimal, 0,1 a 20 L, igual à dieta) e "Remover meta". Mostra a origem: "Definida por você", "Vem da dieta atual" ou "Sem meta do treinador" | Proposta |
| 2 | Precedência | Dieta publicada com `aguaLitros` → meta do treinador no cadastro → meta do aluno. Muda só `metaQueVale` (ganha um parâmetro). Com a dieta definindo, a folha avisa "A dieta atual já define a água; esta meta vale quando a dieta não tiver" | Proposta |
| 3 | Onde guarda | Tabela própria `meta_de_agua_do_aluno` (`aluno_id` PK, `consultoria_id` com `@TenantId`, `meta_ml`, `atualizada_por`, `atualizada_em`), FK no fim em `ALTER` como a V165 (migration compatível). Não usa `aluno` (versão do cadastro) nem `preferencia_de_agua` (é do aluno e sincroniza por "último vence") | Proposta |
| 4 | Faixa | 100 a 20.000 ml no servidor (o mesmo teto da dieta); o aluno continua com 500 a 10.000 | Proposta |
| 5 | Permissão | Escrever `DIETA_ALTERAR`, ler `DIETA_LER` (`DIETA_ALTERAR` já exige `DIETA_LER` no `CatalogoPermissoes`). Nenhuma permissão nova | Proposta |
| 6 | Como chega ao aluno | Campo **somente leitura** `metaDoTreinadorMl` na resposta de `GET /aluno/agua/preferencia`, guardado junto da cópia local da preferência e **nunca** reenviado no `PUT` (o aluno não o altera). Funciona offline com a última cópia | Proposta |
| 7 | Auditoria | `AGUA_META_ALTERADA` e `AGUA_META_REMOVIDA`, resumo fixo, sem valor (espelhar em `acoesAuditoria.ts`) | Regra do projeto |
| 8 | Fora do escopo | Meta calculada por peso, recomendação ou alerta de hidratação (regra do projeto: o app não opina sobre saúde); meta por dia da semana; push de aviso | Regra do projeto |

## Passos

- [x] A1. API: migration de `meta_de_agua_do_aluno` (número só depois do merge com a main; acertar a contagem do teste de migrations); entidade e repositório com `@TenantId`; `GET`, `PUT` e `DELETE /alunos/{alunoId}/agua/meta` em `AguaTreinadorController` (recurso de outra consultoria = 404; faixa inválida = 422 `fieldErrors`); auditoria (decisão 7); `metaDoTreinadorMl` em `PreferenciaResposta` e leitura no `GET /aluno/agua/preferencia`; exportação (seção `agua`) e anonimização/exclusão apagando a linha — feito (API) nos commits afd827d44 (V198 provisória, `compativel` no classificador) e 05a4f79aa; run da CI: pendente
- [x] A2. Regra pura: `metaQueVale(aguaLitrosDoTreinador, metaMlDoTreinador, metaMlDoAluno)` em `dominio/preferenciaDeAgua.ts` e o texto da origem; teste em `preferenciaDeAgua.test.ts` (dieta ganha do treinador, treinador ganha do aluno, nenhuma = `null`, 0 e valor inválido ignorados) — feito no commit 770ba206a (`metaQueVale` com `fonte` DIETA/CADASTRO/ALUNO e `textoDaOrigemDaMeta`); run da CI: pendente
- [x] A3. Tipos e rotas do app: `api/tipos.ts` (`metaDoTreinadorMl` na preferência) e `api/rotas.ts` (`metaDeAguaDoAluno`, `definirMetaDeAgua`, `removerMetaDeAgua`, com `seg()` em todo id); a cópia local da preferência guarda o campo e o `PUT` não o envia — feito no commit 68e98bd81 (cópia local mantém `metaDoTreinadorMl` do servidor; o envio nunca o leva, teste em `offline.test.ts`); run da CI: pendente
- [x] A4. App do treinador: `CartaoAgua` ganha "Definir meta" e "Remover meta" (folha com o campo, o aviso da dieta e `PainelConfirmacao` na remoção), só com `DIETA_ALTERAR`; a linha da meta no resumo usa a meta que vale. Tela, estados e 390/1280 px pelo `executor-front` — feito nos commits 09c8cdbfc e a9e9c83dd (`treinador/FolhaMetaDeAgua`, botão "Definir meta"/"Alterar meta" no cabeçalho do cartão, "Remover meta" no rodapé da folha; frase da origem: "Vem da dieta atual.", "Definida por você.", "Sem meta do treinador: vale a do aluno, se ele definiu uma."; api falsa com a meta vazia por padrão); run da CI: pendente
- [x] A5. App do aluno: `CartaoAguaDoDia` e `PreferenciasDaAgua` usam a precedência nova; com meta do treinador o campo "minha meta" mostra "Definida pelo seu treinador" e fica sem edição (a do aluno volta a valer se o treinador remover) — feito no commit 26a4bb09c (texto do `agua-recipientes.spec.ts` acertado junto); run da CI: pendente
- [~] A6. Testes e docs: `AguaDoDiaIntegrationTest` (A/B entre consultorias, 403 sem permissão, faixa, remoção, idempotência do `PUT`), `CartaoAguaDoDia.test.tsx`, `PreferenciasDaAgua.test.tsx`, `e2e/agua-do-aluno.spec.ts` (+ api falsa); atualizar o item "Água por dia" do `AGENTS.md` e a lista de ações de auditoria — parte API/jest feita nos commits 05a4f79aa, 770ba206a, 68e98bd81 e 71b20f315 (auditoria no app) e no commit de docs; front nos commits ff5ed5f4f e a9e9c83dd (`CartaoAguaDoDia.test.tsx`, `PreferenciasDaAgua.test.tsx`, `e2e/agua-do-aluno.spec.ts`: aluno no Início, Dieta, Conta e sem internet; treinador define, remove pelo painel, 422 no campo, faixa da tela, com dieta e sem `DIETA_ALTERAR`, 390 e 1280 px; local 29/29 com build limpo na porta 8741); run da CI: pendente

Donos: A1 e A2 com o `executor`; A3 com o `executor`; A4 e A5 com o `executor-front` (depois de A2 e A3); A6 junto de quem escreve cada parte, com a sessão principal conferindo. Arquivos exclusivos de cada passo ficam nos nomes acima; `api/rotas.ts` e `api/tipos.ts` são só do A3. Contrato de API e migration: revisão independente (`revisor`) antes do commit. `docs/regras/` não existe na `origin/main`: ler "Água por dia" no `AGENTS.md` por `grep`, nunca o arquivo inteiro.

## Aceite

1. Treinador sem nenhuma dieta define 2,5 L; o aluno vê "x de 2,5 L" e "Meta definida pelo seu treinador" no Início e na aba Dieta, inclusive depois de abrir o app sem internet.
2. Publicar uma dieta com 3,0 L passa a valer 3,0 L; o cartão do treinador diz que vem da dieta; remover a água da dieta devolve 2,5 L.
3. Remover a meta do treinador devolve a do aluno, se houver; sem nenhuma, só o que tomou, como hoje.
4. Treinador de outra consultoria recebe 404; sem `DIETA_ALTERAR`, 403 e o botão não aparece; valor fora da faixa mostra o erro no campo.
5. A exportação e a anonimização do aluno cobrem a linha nova; nenhum valor em log ou auditoria.
6. `mvn verify`, `typecheck`, `lint`, `jest` e a spec da água verdes; e2e completo só se o merge trouxer mudança de contrato além deste (a regra do `AGENTS.md` o pede para mudança de endpoint/migration: então roda).

## Riscos

- **Conflito de migration** com as outras frentes de 21/12: escolher o número só depois do merge com a `origin/main`.
- **Cópia local da preferência**: se o campo novo entrar no `PUT` por descuido, o aluno poderia sobrescrever a meta do treinador; teste garante que não é enviado.
- **Dois lugares definem meta** (dieta e cadastro): por isso o aviso na folha e a origem escrita no cartão.

## Fora do escopo

- Tudo da decisão 8. Água na dieta continua como está.

## O que ficou para trás

- "Definida por você." no cartão do treinador também aparece para outro membro da equipe (a API não devolve quem definiu): trocar por "Definida pela equipe" ou trazer o autor, decisão do Gustavo.
- Capturas de 21/12 só no tema escuro (padrão do e2e), fora do git; claro e contraste alto não conferidos (as peças são as de sempre: `Folha`, `Alerta`, `PainelConfirmacao`, `Botao`).
- Os testes de captura antigos do `agua-do-aluno.spec.ts` ("capturas do Água de hoje", só com `E2E_CAPTURAS`) falharam localmente em "0 ml de 3,00 L"; não rodam na CI e não foram investigados.
