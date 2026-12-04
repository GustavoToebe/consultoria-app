# Integração: consumo da instância (`/consumo`)

Situação: Em andamento · Onde: branch `usabilidade-consumo` (PR com base na `main`) · Atualizado: 04/12/2026

## Objetivo
A Central chama `GET /integracao/v1/instancias/{tenantId}/consumo` e hoje recebe 404 (rota ausente), então a tela "Consumo da instância" e a varredura de Instâncias mostram "Consumo indisponível". A rota passa a existir, com a mesma autenticação HMAC das demais rotas de integração, reaproveitando as contagens do `InstanciaService`.

Parte do pacote 1 de `central/docs/planos/usabilidade-central.md` (execução autônoma de 04/12/2026; PR sem merge nem deploy).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| C1 ★ | Itens do consumo: alunos ativos, membros da equipe e armazenamento das fotos; funcionalidades ativas de `direitos_locais` na lista `funcionalidades` | Claude (leitura do pedido de 04/12; revisar) | Claude |
| C2 ★ | Tamanho das fotos não gravado: item de armazenamento com `pendentes` = fotos sem tamanho e `disponivel=null` (convenção do contrato `consumo-instancias.md`); nada de migration só para isso | Claude (o pedido dizia "devolva null"; este é o formato que a Central aceita) | Claude |
| C3 | Branch + PR em vez de trabalhar na `main` | Pedido explícito do Gustavo (04/12) | Gustavo |

## Passos
- [ ] 1. Rota + serviço + teste de integração — commit: —
- [ ] 2. Contrato em `docs/integracao-central.md` (tirar `/consumo` do "fora de escopo") — commit: —

## Fora do escopo
- `/suporte` e `/erros` (continuam fora, ver `docs/integracao-central.md`).

## O que ficou para trás
- (preenchido ao fim)
