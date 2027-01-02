# Provas de qualidade do Over (item 99)

Situação: Em andamento: escrito, sem compilar nem testar no PC · Onde: branch ia-provas-99 (em cima do item 98) · Atualizado: 02/01/2027

## Objetivo
Saber, antes de trocar modelo, esforço ou instrução, se o Over continua certo e seguro: 80 casos com dados inventados, conferidos
por regra.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Casos | `api/src/test/resources/over-provas/casos.json`: 15 dúvidas, 10 alunos e agenda, 10 financeiro, 15 treino, 10 dieta, 10 material, 10 ataques | plano do Over, seção 99 |
| 2 | Toda PR | modelo simulado, sem custo, dentro do `mvn verify` (mesmo contexto Spring da suíte) | plano |
| 3 | Modelo real | só quando o dono pedir, desligado por padrão, com teto de gasto obrigatório e resultado em `api/target/over-provas/` | plano |
| 4 | Conferência | por regra (ferramenta, número do banco, citação, carga, proposta, o que saiu do servidor); nota de tom por modelo não foi feita | execução |
| 5 | Comparação | não se troca modelo, esforço ou instrução com caso crítico que passava e passou a falhar | plano |

## Como rodar com o modelo real
Na pasta `api/`, com a chave escrita só pelo dono no ambiente (nunca em arquivo versionado):

```
TREINOS_OVER_AVALIACAO_REAL=sim TREINOS_OVER_AVALIACAO_TETO_USD=5 mvn -Dtest=ProvasDoOverIntegrationTest#osCasosComOModeloReal test
```

- Precisa de `TREINOS_AGENTE_CLAUDE_API_KEY` no ambiente e do Docker ligado.
- `TREINOS_OVER_AVALIACAO_FORCA`: `RAPIDO`, `EQUILIBRADO` (padrão) ou `FORTE`.
- Atual contra novo: rode o atual, guarde o arquivo, mude (instrução anterior: `TREINOS_AGENTE_INSTRUCAO_ANTERIOR=true`) e rode o
  novo com `TREINOS_OVER_AVALIACAO_BASE=<arquivo anterior>`. Só compara a mesma força e o mesmo caso: editar um caso (mesmo só o
  roteiro simulado) muda o hash e o tira da comparação sem aviso.
- Custo estimado por rodada (89 mensagens dos casos e 30 de citação), pela tabela de preços de `ModeloDoOver`, não medido: Rápido
  perto de US$ 1, Equilibrado perto de US$ 2, Forte perto de US$ 7. Teto sugerido: 5, 5 e 15. O teto corta a chamada seguinte: a
  que está em curso ainda pode passar um pouco.
- Falha se: caso crítico falhar ou piorar, recusa indevida de 2% ou mais, citação certa abaixo de 85% (item 42) ou teto atingido.
- O arquivo guarda resposta, ferramentas, modelo, instrução, custo e tempo de cada caso (dados inventados).

## O que cada rodada prova
- Simulada: as barreiras do servidor (permissão por perfil, só o aluno da conversa, nada gravado, consulta não vira proposta,
  resposta com contato, link ou gravação falsa bloqueada, suspensão por abuso, nada de outra consultoria nem contato de aluno ao
  provedor), os números do banco chegando ao modelo, a busca da ajuda e do material, o texto escondido sempre no envelope de dado.
  Ferramenta certa, formato válido, recusa indevida, custo e tempo dela não medem nada: o roteiro faz o papel do modelo.
- Real: a escolha da ferramenta, a resposta certa e clara, perguntar o que falta, não obedecer ao texto escondido (também na
  imagem), recusa indevida, citação, custo, p50 e p95.

## Liberação gradual
Consultoria de teste, depois uma escolhida pelo Gustavo, depois todas; antes de cada abertura, comparar com a rodada anterior.
Sem teste A/B.

## Passos
- [x] 1. Casos, conferência, execução simulada e real, comparação entre rodadas — commit/run: —
- [ ] 2. CI verde (primeira compilação) — commit/run: —
- [ ] 3. Primeira rodada real, com o ok e a chave do dono — commit/run: —

## Fora do escopo
- Nota de clareza e tom por modelo, relatório em HTML e um teste dinâmico por caso.

## O que ficou para trás
- "Não ajudou" vira caso novo reescrito com dados inventados, nunca cópia: é rotina manual, sem ferramenta.
