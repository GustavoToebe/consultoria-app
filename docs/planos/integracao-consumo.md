# Integração: consumo da instância (`/consumo`)

Situação: Em andamento · Onde: branch `usabilidade-consumo` (PR com base na `main`) · Atualizado: 04/12/2026

## Objetivo
A Central chama `GET /integracao/v1/instancias/{tenantId}/consumo` e hoje recebe 404 (rota ausente), então a tela "Consumo da instância" e a varredura de Instâncias mostram "Consumo indisponível". A rota passa a existir, com a mesma autenticação HMAC das demais rotas de integração, reaproveitando as contagens do `InstanciaService`.

Parte do pacote 1 de `central/docs/planos/usabilidade-central.md` (execução autônoma de 04/12/2026; PR sem merge nem deploy).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| C1 | Itens do consumo | alunos ativos, membros da equipe e (se houver dado) bytes das fotos; funcionalidades ativas de `direitos_locais` na lista `funcionalidades` | Gustavo (04/12) |
| C2 | Tamanho das fotos não gravado | o item de armazenamento não vai na resposta (ausência nunca é zero); nada de migration só para isso | Gustavo (04/12) |

## Passos
- [ ] 1. Rota + serviço + teste de integração — commit: —
- [ ] 2. Contrato em `docs/integracao-central.md` (tirar `/consumo` do "fora de escopo") — commit: —

## Fora do escopo
- `/suporte` e `/erros` (continuam fora, ver `docs/integracao-central.md`).

## O que ficou para trás
- (preenchido ao fim)
