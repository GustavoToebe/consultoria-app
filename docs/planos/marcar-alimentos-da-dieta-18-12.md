# Marcar alimentos da dieta (aluno) + barra de calorias do dia

Situação: Entregue no PR (18/12/2026) · Onde: PR de `feat/marcar-alimentos-da-dieta` · Atualizado: 18/12/2026

## Objetivo
O aluno marca na Dieta o que comeu (item, refeição inteira, parte, substituto), vê a barra de calorias e a proteína do dia, e o treinador vê a adesão da semana. Opcional, ligada por padrão, sem tom de cobrança e sem push.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Meta da barra | Total planejado da dieta (soma da 1ª opção de cada refeição, o mesmo "Total do dia"); sem campo novo de meta | Gustavo, 18/12 |
| 2 | Quem controla o que o aluno vê | Reaproveita `exibicaoValores` da dieta: COMPLETO = barra de kcal + proteína (C e G recolhidos); SEM_KCAL = proteína em gramas; SO_QUANTIDADES = só a marcação e "3 de 5 refeições". Sem chave nova do treinador | Gustavo, 18/12 |
| 3 | Persistência | Mesmo padrão da `agua_do_dia`: uma linha por aluno e dia, guardada no aparelho na hora e enviada quando houver internet; o dia vira à meia-noite de America/Sao_Paulo (`hojeEmBrasilia`, UTC−3 fixo); migration só aditiva (V163) | Gustavo, 18/12 |
| 4 | Preferência "Marcar alimentos da dieta" | Em Aparência e preferências (TelaDaConta), ligada por padrão; guardada no aparelho e no servidor (linha pequena) para o cartão do treinador dizer "Não usa marcação" em vez de 0% | Gustavo, 18/12 (servidor: Claude, a confirmar) |
| 5 | Valores marcados | Cada marca guarda kcal e macros do momento (item ou substituto), então mudar a dieta depois não reescreve o dia | Claude (a confirmar) |
| 6 | Vários aparelhos | Última gravação vence por `alteradoNoAparelhoEm`; no aparelho o dia do aparelho vence o do servidor, mesmo se o envio FALHOU | Claude (a confirmar) |
| 7 | Substituto marcado | Soma kcal e macros do substituto (por isso `SubstitutoDieta` ganhou proteína, carboidrato e gordura opcionais, recalculados com a quantidade) | Gustavo, 18/12 |

## Passos
- [x] 1. Backend: tabelas `marcacao_da_dieta` e `preferencia_de_marcacao`, rotas do aluno e do treinador, LGPD (anonimização/exportação) — `MarcacaoDaDietaIntegrationTest` (10), Flyway/Papéis/Privacidade/Arquitetura verdes (commit 5619e3153)
- [x] 2. Contrato e regras puras (`dominio/marcacaoDaDieta.ts`) — jest
- [x] 3. Offline: depósito do dia e da preferência nos dois repositórios, fila, retenção no Sair, 403 sem derrubar a sessão — jest `src/offline`
- [x] 4. Cartão "Adesão da dieta" na ficha do aluno (treinador) — jest
- [x] 5. Macros do substituto (tipos, regra, backend) — `ValidadorDietaTest`
- [x] 6. Aluno: check por item, refeição inteira, "◐ em parte"/"✓ feita", "Comi o substituto", desfazer, barra do dia, proteína, lembrete — `src/aluno/dieta/marcacaoNaDieta.test.tsx` (23); no apoio da Dieta larga o "Marcado hoje" fica junto do Total do dia, e em 1080 de altura o apoio passa da janela e rola com a página (`aluno-layout-dieta.spec.ts`)
- [x] 7. Preferência em Aparência e preferências + lembrete "Faltou da refeição…" no Início — `InterruptorDeMarcarAlimentos.test.tsx` (3), `marcar-alimentos-preferencia.spec.ts`; o lembrete do Início só tem o teste do hook e do componente de baixo (sem jest próprio)
- [x] 8. e2e: larguras 360/390/430 e as 5 resoluções, ficha do treinador — `marcar-alimentos-dieta.spec.ts`; ficha larga: a Água passou a abrir a pilha da direita (`tela-larga-ficha.spec.ts`) porque o cartão "Adesão da dieta" entra no fim da lista

## Fora do escopo
- Push de lembrete; meta própria da barra; adesão em porcentagem para quem desligou a marcação; PDF.

## O que ficou para trás / a confirmar
- `/aluno/marcacoes-da-dieta` não está na lista liberada com contrato vencido (D19): com contrato vencido a gravação fica retida no aparelho.
- `dados-da-consultoria.sql` não foi alterado (a FK quebraria o delete da V059).
- A migration é V163; conferir o número e as contagens dos testes de Flyway/Papéis contra a main na hora do PR.
- Na base da main (667028031) já falham 5 testes de e2e que não são desta frente: `selos-dieta-e-visualizacao` (3), `troca-livre` "Última carga do Hack" e `ver-como-aluno-lado-a-lado` "Concluir treino ligado, 390 px". A CI não roda e2e.
- Lembrete do Início sem jest próprio; `ESPERAS_MS` sem recuo progressivo para a marcação; a linha-resumo de "Aparência e preferências" não cita a Dieta.
