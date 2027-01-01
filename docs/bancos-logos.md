# Logos e cores de banco

Decisão do Gustavo (30/12/2026): o app mostra as **iniciais** do banco (`treinador/financeiro/SeloDoBanco`), nunca o logo. Logo só entra
depois, de banco que autoriza o uso, com o link da regra registrado aqui.

## Logos: o que cada banco diz
Páginas consultadas em 30/12/2026. **Nenhum dos doze tem regra que libere o logo.** "Lida" = a página foi aberta; "trecho" = só o resumo
da busca, não vale como conferida.

| Banco | Página | Conferência |
| --- | --- | --- |
| Banco do Brasil | nenhuma achada | não achei regra |
| Caixa | ri.caixa.gov.br/en/terms-and-conditions-of-use-of-the-caixas-ir-website/ | lida: marcas protegidas |
| Itaú | itau.com.br/seguranca/termos-de-uso | trecho: autorização prévia |
| Bradesco | banco.bradesco (condições de uso, PDF) | trecho: autorização escrita |
| Santander | santander.com.br (política de privacidade) | trecho: regra de logo não achada |
| Nubank | nubank.com.br/contrato/termos-de-uso | lida: só com autorização |
| Inter | marketplace.bancointer.com.br/afiliados/termos/ | lida em parte: regra não achada |
| C6 | c6bank.com.br/termos-de-uso/ | trecho: autorização escrita |
| Sicredi | developer.sicredi.com.br/pt/termos-de-uso | lida: licença só para quem usa a API |
| Sicoob | sicoob.com.br (política de marca, cerca de 2020) | trecho: autorização formal |
| Mercado Pago | mercadopago.com.br/developers (termos, 14/08/2024) | lida: só para desenvolvedor |
| PagBank | pagbank.com.br (ferramentas de divulgação) | lida: só banners |

Para pôr um logo: autorização escrita do banco (ou regra pública que libere), link e data nesta tabela, e só então o arquivo.

## Cores do selo
São dado do banco (`dominio/contaBancaria.ts`), não token do tema. Vieram do conhecimento geral das marcas em 31/12/2026, **sem página
oficial aberta para conferir**: antes de tratar como oficial, confira no manual de cada uma.

| Banco | Cor |
| --- | --- |
| Caixa | `#005CA9` |
| Itaú | `#EC7000` |
| Bradesco | `#CC092F` |
| Santander | `#EC0000` |
| Nubank | `#820AD1` |
| Inter | `#FF7A00` |
| Sicoob | `#00AE9D` |

Banco do Brasil, C6 Bank, Sicredi, Mercado Pago, PagBank e todos os outros usam a paleta do app. As iniciais saem em branco ou preto, o que der mais
contraste (sempre 4,5:1 ou mais, no claro e no escuro, porque o fundo não muda com o tema), e o contorno do tema separa o selo do cartão.
Os dois estão no teste `dominio/contaBancaria.test.ts`.

## Lista de bancos
`dominio/bancos.ts` vem da lista de participantes do STR do Banco Central (dados abertos, licença ODbL, que pede citar a fonte: a tela cita).
Para atualizar: baixe o
[ParticipantesSTR.csv](https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv) e, em `app/`, rode
`node scripts/bancos.mjs <arquivo> <AAAA-MM-DD do download>`. Só entra quem tem código de três dígitos (463 em 31/12/2026).
