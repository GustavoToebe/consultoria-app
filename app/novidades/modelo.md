---
# Copie este arquivo como AAAA-MM-DD-slug.md (a data é a do nome e a do campo `data`, iguais).
# Este modelo não entra no app: só os arquivos com data no nome são lidos.
id: nov-aaaa-mm-slug-curto          # único, minúsculas, números e hífen (3 a 80); nunca muda depois de publicado
data: 2026-12-31
titulo: "Frase curta do que mudou, do ponto de vista de quem usa"   # até 120
tipo: novidade                      # novidade, melhoria ou correcao
destaque: false                     # true = janela ao entrar no painel e linha própria no sino; as outras vão na linha da semana
publico: treinador                  # obrigatório: treinador, aluno ou interno (só aqui: não chega ao app)
area: Alunos                        # uma das áreas de AREAS_DAS_NOVIDADES (src/novidades/leitura.ts): Treino, nunca Treinos
para: []                            # códigos de permissão (ex.: [FINANCEIRO_LER]); vazio = todos os treinadores
status: rascunho                    # rascunho (só em dev e prévia) ou publicado (produção)
resumo: "Uma ou duas frases que bastam sozinhas: o que mudou e onde."   # obrigatório, até 400
link: /treinador/alunos             # opcional: rota interna do "Ver no app"
video: https://www.youtube.com/watch?v=XXXXXXXXXXX   # opcional: https; só o YouTube toca dentro do app
capitulos:                          # opcional, só com `video`
  - { tempo: "0:00", titulo: "Onde fica" }
  - { tempo: "1:05", titulo: "Como usar" }
prs: [123]                          # PRs que esta novidade cobre (o `node scripts/novidades/pendentes.mjs` usa)
---
Corpo opcional, aberto pelo "Ler mais". Markdown simples: parágrafos, **negrito**, __sublinhado__, títulos `##`, listas com `-`
e links [assim](/treinador/agenda) para rota interna ou https. HTML não é aceito.

- Escreva para o treinador, sem nome de arquivo, PR ou termo técnico.
- Nada de dado real de aluno ou cliente.
