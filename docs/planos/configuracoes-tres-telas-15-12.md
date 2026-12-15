# Configurações: Aparência, Marca e Tags (15/12)

Situação: Em andamento · Onde: branch `config-aparencia-marca-tags` · Atualizado: 15/12/2026

## Objetivo
Três pedidos do Gustavo em Configurações, um lote por tela, sem mudar nenhuma regra: (A) Aparência e preferências sem a
linha de largura toda do "Instalar o app" e sem cartão esticado com área vazia; (B) Marca com a prévia do logo nos dois
fundos e colunas sem área vazia; (C) Tags dos alunos em lista com painel Nova/Editar tag e o aviso de privacidade visível.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Medida de "área vazia interna" | `e2e/sem-faixa-vazia/vazio-nos-cartoes.ts` (`maiorVazioNosCartoes`, limite 48 px com o recuo do cartão), generalizada da medida do Início do aluno; caixa com borda ou fundo dentro do cartão conta como conteúdo | sessão (reuso) |
| D2 | Colunas da Aparência | a divisão de menor diferença pela altura medida (`dominio/colunasMedidas`, a mesma do Início do aluno; pedido da Coordenação: uma regra só) ; a sobra vai para os vãos da coluna mais curta (`space-between`), nunca para dentro de um cartão (medido: a melhor divisão ainda deixava 27 a 86 px); em três colunas Leitura e "Navegador e app" presos na do meio | Gustavo (texto do pedido) + sessão |
| D3 | "Instalar o app" em navegador sem instalação (ex.: Firefox) | a seção não aparece; o cartão fica com as barras de rolagem | sessão |
| D4 | App instalado | lista de hoje + "✓ App instalado neste aparelho" no lugar do botão, na altura do botão | Gustavo |
| D5 | Redes no Contato | linha de leitura; "Editar" vira campo na mesma linha; rede recém-adicionada, vazia ou com erro da API já abre em edição; a prévia acompanha a digitação como hoje | sessão |

## Passos
- [x] A. Aparência: cartão "Navegador e app", colunas pela menor diferença com a sobra nos vãos, e2e — commit: 2e0d957c (PR #290, merge 90e307d7, publicado)
- [x] B. Marca: prévia da logo (escuro e claro), arrastar e soltar, colunas com a sobra nos vãos (`CartoesDoFormulario`, também no Contato) — commit: d0d773a5 (PR #302, merge 35aad374, publicado no run 49486920690)
- [x] C. Tags: lista + painel Nova/Editar tag, aviso âmbar, e2e — commit: 067d8a85 (PR #306, merge 567ce02a, publicado no run 49486920690)
- [x] D. Contato (conteúdo dos cartões; a distribuição em colunas fica com o hotfix da Coordenação): WhatsApp com "Testar: abrir conversa ↗" ao lado e a explicação numa linha embaixo; os dois campos de e-mail em duas colunas na largura toda do cartão; as redes em linhas de contato (`LinhaDeDado` + `QuadradoDaRede`: rede, ícone e valor, com "Editar" e "Remover"), em que "Editar" troca a linha pelo campo, e "Adicionar rede" — commit: e76581735 (PR #348, merge 3bf617d2, publicado no run 49563394503)

## Fora do escopo
- Nenhuma regra de preferência, upload, cor, fonte ou tag muda.

## O que ficou para trás
- Safari (passos de iOS e Mac) dentro do cartão "Navegador e app" e as plataformas nativas: não conferidos.
- `tela-larga-equipe-ajuda-ajustes` falhou na main em ≥ 1920 com a máquina carregada; aqui passou 8/8 (duas vezes, com 1 worker): contado como intermitência de carga.
