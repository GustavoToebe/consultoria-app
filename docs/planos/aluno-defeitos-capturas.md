# Três defeitos do app do aluno achados nas capturas para vídeo

Situação: Em andamento · Onde: branch `fix/aluno-defeitos-capturas` (só `app/`, sem API) · Atualizado: 04/12/2026

## Objetivo
Corrigir três defeitos vistos ao gravar as capturas para vídeo (04/12): código de série (`WARM_UP`) aparecendo ao aluno em
Registros e cargas › Por dia, "REPS" e "SÉRIES" sobrepostos em Por divisão a 360 e 390 px e o título "Equipamentos para hoje"
numa sessão que não é de hoje.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Nome da série em Por dia | `nomeDaSerieNoHistorico` (a mesma função do histórico do exercício), com a metodologia copiada na versão do treino em uso e `CONFIGURACAO_PADRAO` como reserva; nenhuma função nova | Gustavo (04/12) |
| D2 | Por divisão | o Gustavo pediu rótulos que não se sobreponham em 360 e 390 px; escolha de implementação: larguras mínimas de Carga (46), Reps (35) e Séries (47 px, vezes `fatorTexto`) na `CargasPorDivisao` (peça compartilhada com o `CartaoRegistros` do treinador); o cabeçalho continua "Séries" por extenso (sem mexer na `Tabela`, que é peça compartilhada); a tabela vira cartões quando data + mínimas não cabem (texto maior), em vez de cortar; a 360 px já era cartões (sem cabeçalho) | Gustavo (04/12) |
| D3 | Título dos equipamentos | "Equipamentos para hoje" só quando a data da sessão é a de hoje no fuso do app (`hoje` da tela); em outra data, "Equipamentos do treino" (`dominio/equipamentosDoDia.tituloDosEquipamentos`) | Gustavo (04/12) |

## Passos
- [x] 1. Rótulo da série em Por dia (`RegistrosPorSemana` recebe `metodologia`) + teste `RegistrosPorSemana.test.tsx` — commit: `bb4dd10a`
- [x] 2. Larguras mínimas na `CargasPorDivisao` — commit: `bb4dd10a`
- [x] 3. Título dos equipamentos, Ajuda (2 textos) e guias PDF regenerados + testes de `tituloDosEquipamentos` — commit: `bb4dd10a`
- [x] 4. Verificação: typecheck e lint limpos, jest 699 suítes / 17.534 testes, e2e das telas tocadas (167 de 169; as 2 de `cores-historico-dieta` 390 px falharam só sob carga paralela e passaram 3 de 3 isoladas: intermitência) e `e2e/aluno-defeitos-capturas.spec.ts` (falha na origin/main, passa na branch) — commit: `bb4dd10a`
- [x] 5. Capturas antes e depois (390 e 1280, claro e escuro; 360 no Por dia e no Por divisão) em `Documents/consultoria-app-capturas-videos/capturas/aluno-defeitos-04-12` (fora do git) — commit: `bb4dd10a`

## Fora do escopo
- A página descendo depois de salvar os Lembretes e o aviso de desfazer cobrindo a 1ª fileira em Receita de séries (Pendências soltas).
- Código de série cru no lado do treinador (`HistoricoPorSemana`, `FolhaTreinoConcluido`, via `textoDaSerieFeita`): Pendências soltas.

## O que ficou para trás
- Ver "Pendências soltas" no README: Lembretes, Receita de séries e o código de série no treinador.
