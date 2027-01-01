# Tempos de entrega (pedido do Gustavo, 31/12)

Dez lotes, contados a partir de 31/12. Minutos. **Espera**: de "pronta para a suíte" (fora de rascunho) até a suíte começar.
**Suíte**: do começo ao veredito. **Produção**: do merge até a publicação terminar.

| # | Lote | Espera | Suíte | Produção | Observação |
| --- | --- | --- | --- | --- | --- |

Depois da fila de 31/12: piloto do cache do Metro no build da web de produção.

- Cache separado do cache dos testes, com chave pelo `package-lock`, `metro.config`, Babel e versão do Expo.
- Comparar frio e quente no mesmo commit, e quente depois de uma mudança real de tela: os arquivos têm de ser iguais, fora a data.
- Uma variável desliga o cache sem precisar de código.
- Antes, conferir o espaço de cache do repositório (já passa de 10 GB), para não derrubar o cache dos testes.
- Só fica se economizar 2 minutos ou mais por publicação.
- Não criar regra de pular publicação para mudança só de teste.
