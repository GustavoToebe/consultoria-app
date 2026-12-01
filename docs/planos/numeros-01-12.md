# Números do treinador: tela larga e números estranhos (01/12)

Situação: Em andamento · Onde: branch numeros-01-12 (worktree consultoria-app-numeros, saída de be46ab01) · Atualizado: 01/12/2026

## Objetivo
A tela Números passa a ocupar a largura toda do monitor grande, pela regra de largura de 30/11 (bfbc11bf), sem mudar o
celular. Os cartões do mês atual passam a dizer por que não têm número, em vez de "Sem dados" ou de um número que engana.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Teto próprio da tela | Sai o `maxWidth: LARGURA_MAXIMA` dos indicadores e das colunas; a `Tela` já aplica os 1800 na preferência Limitada | Regra de 30/11 (Gustavo) |
| D2 | Motivo do "—" nos cartões "No prazo" e "Atrasadas" | `motivoSemAtualizacoes` (`dominio/numeros.ts`): sem permissão, "Sem permissão para ver atualizações"; mês atual nulo, "Nenhuma atualização enviada ou vencida até hoje"; 0 e 0, "Nenhuma atualização no mês" | Agente (01/12), a confirmar |
| D3 | Zero da API | Continua zero: o app não troca o 0 de "alunos ativos" por "sem dado" (contrato: zero só quando a API manda 0) | Agente (01/12), a confirmar |

## Passos
- [x] 1. Regra pura `motivoSemAtualizacoes` com jest (falhava antes, passa depois) — commit/run: —
- [x] 2. Tela sem teto próprio; legenda "— = sem dado no mês, não é zero" — commit/run: —
- [x] 3. e2e `numeros.spec.ts` (2560 claro e escuro, mês sem atualização, sem permissão) e capturas `capturas-numeros-01-12.spec.ts` — commit/run: — (1ª rodada: 16 caíram só no `naoTratadas` por `GET /painel` sem simulação; com a simulação no `abrir()`, rodada extra autorizada de 01/12, build limpo na 8331: 31 de 31 verdes, `numeros.spec.ts` e capturas)

## Fora do escopo
- API (`numeros/NumerosService`): a linha de atualização (enviada ou com aviso de atraso) entra no mês do prazo sem conferir se o
  aluno já existia ou estava ativo nessa data (só a pasta sem linha confere, `alunoAtivoNoPrazo`). Com alunos cadastrados em
  novembro e pastas de datas anteriores (importação), outubro sai com 0 alunos ativos e 1 atrasada.
- API: Números contam atrasadas de aluno sem acesso ao app (pendência de 25/11 no README).

## Pergunta para o Gustavo
- "~1200 px" não reproduzido: antes da mudança, 1366 e 1920 já usavam a área toda (borda direita em 1302 e 1856); o teto de
  1800 só cortava acima de ~2100 px de janela (2560: de 2048 para 2496). Qual o monitor e a resolução, o zoom ou a escala
  do navegador, o menu aberto, recolhido ou minimizado, e a preferência "Largura do conteúdo" (em Limitada a tela continua
  em 1800)?

## O que ficou para trás
- As duas correções da API acima (dono: executor da API; vão para "Pendências soltas" pela sessão principal).

## API: linha de atualização de aluno que ainda não existia (01/12)
Base: be46ab01 + mudanças locais, sem commit. Válido enquanto `NumerosService.contarAtualizacoes` não mudar.
- Causa: `NumerosRepository.prazosNaJanela` não juntava `Aluno`, e a linha (enviada ou com aviso de atraso) contava no mês
  do prazo sem conferir a situação do aluno; só a pasta sem linha usava `alunoAtivoNoPrazo`.
- Correção: a consulta (JPQL) junta `Aluno` e traz `criado_em`/`inativado_em`/`anonimizado_em` em `LinhaPrazo`;
  `alunoAtivoNoPrazo` recebe as três datas e vale para a linha (no prazo calculado por `RegrasAtualizacao.prazo`) e para a
  pasta sem linha. A linha descartada também sai das atrasadas da tabela da equipe. Sem migration, contrato JSON igual.
- [x] Teste `NumerosIntegrationTest.linhaComPrazoAntesDoCadastroDoAlunoNaoContaNoPrazoNemAtrasada` (falhou antes: M-3 com
  0 ativos, 1 no prazo e 1 atrasada; passa depois). `SupervisaoDaEquipeNumerosIntegrationTest`: o aluno da atrasada passou a
  ser criado 30 dias antes (o fixture repetia o defeito).
- [x] `mvn -q -Dtest='*Numeros*Test,VigenciaNaDataTest' test`: exit 0; surefire 18 + 7 + 6 testes, 0 falhas e 0 erros
  (14:16 de 01/12). `mvn verify` completo não rodou.
