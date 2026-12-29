# Pendências antigas: defeitos, telas e melhorias (27/12)

Aprovado pelo Gustavo em 27/12/2026: defeitos, melhorias e limpezas das "Pendências soltas" ainda válidas, mais as mudanças de
tela abaixo. Base: `13e0a7778`. Os números "#N" são os da conferência de 27/12 (arquivo local fora do repositório).

Fora deste plano: Financeiro (outra frente), passo de aceite no cadastro, envio offline na pausa, cobranças no teste grátis,
guarda de 5 anos, rotas antigas de inadimplência, Spring Boot e `DROP` de tabelas (não aprovados).

## Ondas

Um dono por arquivo por onda. O que toca arquivo das PRs do Over ou dos posts espera o merge delas.

| ID | O que | Depende | Estado |
| --- | --- | --- | --- |
| T1 | Perfil da equipe depois de conflito (#154); "Copiar" que falha (#295); retornos da Agenda fora da faixa (S9); mensagem do cadastro em conflito que não é de e-mail (#349) | — | Feito (`9c14897f6`, `be49494d0`) |
| T2 | Campo de escolha que parece desabilitado (#13a); índice de seções (#30); índice dos Termos (#111) e "Volume" em duas linhas (#116); barra de baixo a 320 px com letra grande (#149) | — | Feito (`2823050ec`) |
| T3 | Contagem por tag no filtro (#306); dúzias no PDF da lista (#337); Padrões em duas colunas a 1280 (#57); valor em R$ sem quebrar linha (#300); contraste da etiqueta (#28) | — | Feito (`2823050ec`, `96446a7ff`) |
| T4 | Fotos e vídeo do "Salvar treino" na web sobrevivem a recarregar (#36) | — | Feito (`2823050ec`, `628e8260b`) |
| T5 | Meta de peso em kg (#18) e descrição nos modelos de treino e dieta (#63) | Over publicado (migration depois da V366) | Feito (PR #566) |
| T6 | Comparar avaliações com um só "Fechar" (#108); Ajuda desatualizada (#321) | Over publicado | Feito (`19dda012c`) |
| T7 | Demais melhorias e limpezas da conferência | T1 a T4 | Feito em parte em 28/12 (branch `sobras-t7-28-12`, sem commit); o que ficou está abaixo |

## Verificações

Desenvolvedor roda só o unitário relacionado, o e2e da tela mexida e a classe Java da área. Typecheck, lint e suítes completas
na CI. Cadastro e permissões passam por revisão separada antes de publicar.

## T7 (28/12)

Feito: "Copiar" que falha (link do questionário, cupom, montador e mais 13 telas, por `ui/copiarOuFalhar`); URLs do Flyway; #15, #22d (ação
`TROCA_LIVRE_DO_ALUNO_ALTERADA`), #45(4), #46(2), #214 (vigência em `GET /aluno/financeiro`, só com contratação ativa e
fora do mensal), "Desarquivar" do #1, #12 (a `BarraDeSalvar` não tinha uso e saiu), #13b, #107, #314 (só o
`contratarPlano` duplicado), #326, #338, #342 (token `LARGURA_LEITURA_DO_ALUNO`), S10 (conjugado na conferência), S11
(três dos quatro lugares).

Ficou, com o motivo:

- Pede decisão: #17(d) (CSV da lista de espera; a rota em si está em decisão), #45(3) (muda a regra do "Visto"), "Criar alimento"
  (marca e parecido da TACO, não conferido).
- Pede decisão ou contrato de cadastro (revisão separada): #349(5) e (7); #98 (tom novo no `ui/Selo`).
- Grande ou arriscado: #3, #11, #38, #39, #51, #95, #99, #124, #128, #132, #138; "N ativos" do #1 (a tabela de 15/12 não
  tem folga para a coluna); #295 (os indicadores de etapas diferem entre si).
  **28/12 (branch `melhorias-telas-28-12`):** #38, #39, #95, #295 e o "N ativos" do #1 feitos.
- Não reproduzido ou só dá para acertar olhando a tela: #29, #43, S8 (arquivo do Bloco 10), `PrincipalComApoio` do S11,
  #46(3), ícone de ajuda com texto Extra, aviso de privacidade cortado em 1280x720 (S10).
- Depende do dono, de outro repositório, da VPS ou de um gatilho: #218, #225, #239, #241, #261, #282, #292, #325.
- Fora do escopo: cardio, comunidade e gamificação (#83, #210, #213, S12); Financeiro Bloco 10 e
  `AbaRecebimentoOnline.tsx` (#59, #152; S8 acima).
- Sem ganho: #117 (spec só de medida), #143 (peça sem consumidor), #153 (o rótulo novo não está definido), #281 (mudaria o
  arranjo sem ganho visível), #351(f) (o e2e `assinatura-teste-encerrado` já cobre o 404); #129 (o app já ignora destino
  sem permissão; abas repetidas e CSV com título não foram mexidos).
