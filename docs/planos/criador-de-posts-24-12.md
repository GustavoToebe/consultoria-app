# Criador de posts

Situação: Planejando · Onde: branch `plano-over-posts-24-12` (base `afbe8a69f`) · Atualizado: 24/12/2026

## Objetivo
Do tema ao carrossel pronto em poucos toques, com quatro estilos de verdade e texto que o treinador confere antes de baixar.
Parte do editor do E7 (`posts/`, V249 e V250). O outro plano desta rodada é o [Over do treinador](over-do-treinador-24-12.md).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Conteúdo da IA | Pode escrever conteúdo geral de treino e alimentação. Proibido: prescrição individual, dose, diagnóstico, promessa de resultado, hormônio e ergogênico, dado de aluno, número ou estudo sem fonte | Gustavo, 24/12 |
| D2 | Referência | Facilidade da Welltrainer; nunca marca, texto ou arte | Gustavo, 24/12 |
| P1 | Modelo que escreve o carrossel | **Aguarda** | — |

## B0. Um desenho só: recomendação
Um **desenho descrito em dados**: cada estilo, tipo de página e formato vira um arquivo JSON (caixas, posições, fontes, tamanhos, cores por papel).
O app e a API só têm um interpretador cada. O estilo é desenhado uma vez; a paridade testa o interpretador em todas as combinações.

Descartadas:
- Prévia desenhada no servidor: cada troca de cor vira uma ida à API e disputa as duas vagas de desenho.
- Arquivo gerado no aparelho: pede biblioteca nova no celular e passa para o aparelho o ZIP dos três formatos.

## Editor e lista: desenho do Gustavo (24/12)
```
Editor:
┌ ← Posts › [Novo post ✎]      Não salvo   [Escrever com o Over] [Salvar] [Baixar] ┐
│ ┌──┐ │                                     │ Página 1 │ Aparência │ Legenda        │
│ │01│ │         ┌───────────────┐           │ Título                               │
│ ├──┤ │         │               │           │ [______________________]             │
│ │02│ │         │    PRÉVIA     │           │ Texto                                │
│ ├──┤ │         │    GRANDE     │           │ [______________________]             │
│ │03│ │         │               │           │ Fundo     Liso  Destaque  Imagem     │
│ └──┘ │         └───────────────┘           │ Posição   Cima  Meio  Embaixo        │
│ [+]  │      ←  →  Duplicar  Apagar         │ ▸ Texto alternativo                  │
└──────────────────────────────────────────────────────────────────────────────────┘
Lista:
 Sugestões de hoje                    Seus posts
 ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐      ┌─────┐ ┌─────┐ ┌─────┐
 │capa │ │capa │ │capa │ │capa │      │  +  │ │capa │ │capa │
 └─────┘ └─────┘ └─────┘ └─────┘      │Novo │ └─────┘ └─────┘
 Título  Título  Título  Título       └─────┘ Título ⋯ Título ⋯
```
Muda em relação a hoje:
- Miniaturas em coluna à esquerda (hoje: tira embaixo da prévia); as ações da página ficam embaixo da prévia.
- Nome editado no cabeçalho (hoje na aba Legenda); "Salvar" sobe para o cabeçalho e a barra de baixo sai.
- Texto alternativo recolhido.
- Lista em capas grandes; "+ Novo" é o primeiro cartão e excluir vai para o ⋯.

Adaptações:
- Celular: miniaturas deitadas embaixo da prévia; capas em 2 colunas.
- 2560 e 3440: as três abas continuam lado a lado, como hoje, para não sobrar faixa vazia.
- Temas de hoje (passo 3): a grade mostra capa e título; o toque abre resumo, fonte, data e "Criar".

## Telas
1. **Lista de posts:** o "+ Novo" abre "Criar com o Over" ou "Em branco"; a faixa de cima vira "Temas de hoje".
2. **Criar (um fluxo só):** tema ou ideia → formato → estilo → créditos previstos → Gerar. "Sem ideia?": até 3 perguntas com opções.
3. **Gerando:** as páginas aparecem uma a uma. Sair não perde: o post já existe e continua sendo preenchido.
4. **Editor:** miniaturas do post inteiro; estilo, cor, formato e letra trocam sem crédito e sem perder texto. Por página: Refazer (com o consumo),
   Editar texto, Trocar fundo. "Copiar legenda" e hashtags num toque. Texto que não cabe: aviso na página e ajuste até um mínimo; nunca cortado.
5. **Revisão antes de baixar** (post escrito pela IA): números e afirmações de saúde destacados, com a fonte; "Conferi" libera. O servidor recusa o
   download sem a revisão. Número sem fonte bloqueia até ser editado ou tirado (contagem da própria lista, como "3 erros", não conta).

## Estilos, páginas e marca
- Estilos: Impacto, Elegante, Moderno, Minimalista e "Post de texto" (foto ou logo, nome e @; sem marca, ícone ou selo de rede social).
- Páginas: capa, texto, lista, Mito x Realidade, comparação, frase, chamada final.
- Marca: logo para fundo claro, segunda logo opcional para fundo escuro, tamanho ou só o nome.

## Tabelas (só aditivas)
| Tabela ou coluna | Conteúdo |
| --- | --- |
| `post_editorial` (colunas novas) | situação da geração, escrito pela IA, revisado em e por, fontes usadas |
| documento (jsonb já existente) | estilo, tipo de página, itens de lista e comparação, hashtags |
| `consultoria` (colunas novas) | logo para fundo escuro |
| `tema_do_dia` (global, sem consultoria) | data, título, resumo, categoria, link, data da fonte |

## B2. Geração
- Uma chamada em fluxo (streaming): o servidor grava cada página quando ela fecha, e a tela acompanha. O cliente do provedor hoje não faz streaming: é novo.
- Usa "jeito de falar" e as fontes marcadas para Posts, sem trecho bloqueado. Até o passo 1 do plano do Over existir, gera só com o que foi digitado.
- Não copia trecho longo de fonte (o servidor recusa sequência longa igual à da fonte).
- Mantidos: chave que não cobra duas vezes, devolução em falha, bloqueio de nome de aluno e de contato.

## B3. Temas de hoje
- Rotina diária, uma para todos, com a busca na web da API do provedor, sem dado nenhum de consultoria. Até 6 buscas por dia; Instagram e TikTok bloqueados.
- Até 8 temas: título, resumo, categoria, link e data. Sem "em alta" ou "viral" sem número da fonte. Filtro de hormônio, promessa e conteúdo impróprio. Texto da web é dado.
- Falhou ou veio vazio: as sugestões fixas de hoje, como "Sugestões".

## Limites
10 páginas, 5 hashtags, 3 formatos, 100 rascunhos, 30 imagens por post (os de hoje). Temas guardados por 14 dias.

## Consumo e custo
| Ação | Haiku | Sonnet |
| --- | --- | --- |
| Gerar carrossel (até 10 páginas) | 2 a 5 créditos | 40 a 60 créditos |
| Refazer uma página | 1 crédito | 10 a 20 créditos |
| Trocar estilo, cor, formato, letra; editar | 0 | 0 |

**Busca dos temas (paga pela plataforma, não sai da franquia):** a busca custa US$ 10 por mil, no máximo US$ 1,80 por mês com 6 por dia.
Com os tokens dos resultados: cerca de **US$ 2 a 3 por mês no Haiku**, ou US$ 12 a 14 no Sonnet. Recomendo o Haiku para os temas.
Preços da tabela da Anthropic em 24/12/2026; a busca na web precisa estar ligada no console da API (vem ligada).

## Passos
- [ ] 0. Editor e lista no desenho do Gustavo (só tela, sem API nova) — commit/run: —
- [ ] 1. B0 e B1: desenho em dados, 4 estilos, tipos de página, logo (em paralelo com as fontes do Over) — commit/run: —
- [ ] 2. B2: do tema ao carrossel, revisão antes de baixar — commit/run: —
- [ ] 3. B3: temas de hoje — commit/run: —

Em toda entrega: provedor simulado, duas consultorias, sem permissão, falha, sem créditos, pedido repetido; `docs/regras`, Ajuda e auditoria.

## Fora do escopo
- Publicar em rede social, gerar imagem por IA.

## O que ficou para trás
- (nada ainda)
