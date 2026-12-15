# Telefone com país e endereço em grade

Situação: Em andamento · Onde: branch `lote/contato-telefone` · Atualizado: 15/12/2026

## Objetivo
O telefone aceita número de fora do Brasil (bandeira + código do país + número), em todos os formulários onde hoje se digita
telefone, e o cartão "Contato e endereço" mostra o endereço em grade. Pedido do Gustavo em 14/12/2026.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Formato guardado | Brasil continua `(45) 99999-8888`; outro país `+DDI nacional` com um espaço depois do DDI (`+351 912345678`), de 8 a 15 dígitos contando o DDI (E.164), até 17 caracteres | Gustavo (14/12) |
| 2 | Brasil é o padrão | Sem país escolhido vale o Brasil; o `+55` colado é aceito e normalizado | Gustavo (14/12) |
| 3 | Uma regra só | O app decide em `dominio/telefone.ts` e `dominio/paises.ts` (máscara do Brasil continua a do `@plataforma/web`); a API em `Formatos.telefone`. Sem segunda versão de formatação | Gustavo / Coordenação (15/12) |
| 4 | DDI fora da tabela | Mostra o globo e o valor como veio, editável; a API não tem tabela de DDI e só separa o DDI se o cliente mandou o espaço | Claude |
| 5 | Peça única do app | `ui/CampoDeTelefone` (bandeira + seta abrem a lista com busca por nome sem acento ou DDI; número à direita); o WhatsApp abre com o DDI | Claude |

## Passos
- [x] 1. API: `Formatos.telefone` aceita `+DDI nacional` (Consultoria, ListaDeEspera, ChavePix, NumeroDoWhatsApp, EuResponse) — commit: `f51e8c0ec`
- [x] 2. Domínio do app e peça `CampoDeTelefone` com bandeiras, ligada nos formulários (ficha do aluno, Meus dados do aluno, inscrição, atualização, equipe, responsável financeiro, contato da consultoria, importação) — commit: `f51e8c0ec`
- [x] 3. Grade do endereço (`CamposDeEndereco`) no cartão "Contato e endereço" — commit: `f51e8c0ec`
- [x] 4. Main mesclada, `tsc` e `eslint` limpos, jest dos arquivos tocados (14 suítes, 181 testes) — commit: merge `6036ddff0`
- [ ] 5. e2e `telefone-com-pais.spec.ts` e `endereco-em-grade.spec.ts` no Actions — run: —
- [ ] 6. Testes Java da API (a CI do PR roda) — run: —
- [x] 7. Revisão independente (`revisor`, 15/12): 1 bloqueio (`montarLinkWaMe` punha 55 em número com `+DDI`), corrigido com teste — commit: `c751a2360`
- [ ] 8. PR, CI verde, merge, deploy — PR: #364 (aberto; falta o e2e do passo 5)

## Fora do escopo
- Validar o número contra a tabela de operadoras de cada país: a regra é só E.164.
- Telefone dentro da "linha de contato" compartilhada (itens 23 e 25 da Coordenação): a formatação fica nas funções de `dominio/telefone`; a peça da linha não foi tocada aqui.

## O que ficou para trás
- Achados da revisão que não bloqueiam: (a) trocar o país apaga o número quando o DDI está fora da tabela e sem espaço (`CampoDeTelefone`); (b) a API trata como DDI tudo antes do primeiro espaço (`+44 (0)20 7946 0958`, `+351-912 345 678`), sem limite de 1 a 4 dígitos; (c) `erroDoTelefonePais` aceita `+0351 …` e a API recusa; (d) caracteres invisíveis e NBSP no começo passam pelo `strip()` do `Formatos.telefone` (normalizar `\p{Cf}` e `\p{Z}`); (e) `colarListaDeAlunos.telefoneDaLinha` tira o `+` e transforma estrangeiro em brasileiro; (f) a regra de 10 a 13 dígitos da pergunta TELEFONE do questionário (`respostasAtualizacao.ts`) e do `ValidadorAtualizacao` na API não foi conferida para estrangeiro.
- Celular e nativo: só a web está conferida (o campo usa `EscolhaSuspensa`, folha no celular).
- Valores já gravados em outro formato continuam como estão; a API só valida o que chega.
