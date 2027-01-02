# Qualidade ao programar: o erro é pego por quem faz

Regra do Gustavo (30/12). Vale para toda entrega, de qualquer pessoa ou agente. **Quem coordena manda estas regras junto da tarefa de cada agente.** Onde outro texto disser o contrário, vale este.

## 1. Antes de escrever
- Leia a regra do módulo (`docs/regras/`) e o código que vai mudar. Procure quem usa essa peça.
- Escreva em 5 linhas: o que muda, o que não pode mudar e o que pode quebrar.
- Pense nos casos chatos: sem internet, tocar duas vezes, dado vazio, texto enorme, sem permissão, outra consultoria, tela estreita, app aberto há horas e app desatualizado.
- Dúvida de regra se resolve agora, não com chute no meio.

## 2. Enquanto escreve
- Um passo pequeno por vez. O próximo só começa com o anterior conferido. Nunca escrever tudo para testar no fim.
- Regra e conta: primeiro o teste que falha, depois o código que faz passar.
- A cada passo: typecheck e o teste do arquivo. Ficou vermelho, para e arruma ali.
- Tela: abra e olhe a cada mudança visível, em 390 e 1366 px, com dado normal, vazio, enorme e com erro. Teste passando não prova que a tela está boa.
- Use como a pessoa usaria: clique, volte, feche no meio, abra de novo.
- Deu errado duas vezes no mesmo ponto: pare de tentar variações e ache a causa.
- Sem "arrumo depois", sem esconder erro com valor padrão e sem mexer no que não foi pedido.

## 3. Ao fechar cada passo
- Releia a própria mudança como se fosse de outra pessoa, procurando o erro.
- Commit pequeno, que funciona sozinho. Quem não faz commit (subagente) entrega o passo separado para o coordenador fazer.

## 4. Antes de dizer "pronto"
- Junte a `main` atual na branch e resolva ali.
- Liste o que a mudança afeta: `node scripts/testes-afetados.mjs` (na branch da entrega).
- Rode o lint dos arquivos mexidos e os testes ligados a eles (`npx jest --findRelatedTests <arquivos>`; no Java, as classes listadas).
- Rode no PC a e2e **direta** de todas as telas que usam o que mudou, não só a que você abriu; as **possíveis** rodam no PR em rascunho (item 7). Exemplo de 30/12: mudaram as colunas da ficha, ninguém rodou o `ficha-lesoes-tabela` e ele falhou no lote.
- Teste novo, ou de tela que se mexe sozinha: 5 vezes seguidas (`--repeat-each=5 --retries=0`), com a máquina normal e lenta. Falhou uma, não está pronto.
- Correção de erro vem com um teste que falhava antes.
- Relatório curto: o que mudou, o que mais pode ter sido afetado, o que rodou e o que **não** rodou.

## 5. Script de afetados
`node scripts/testes-afetados.mjs [branch]` compara com a `origin/main` e lista os testes de unidade, de tela e Java afetados. Na dúvida ele inclui; o que ele lista a mais se corta lendo, o que ele não listar e quebrar vira linha na tabela do item 9.

As telas saem em duas listas. **Diretas** (rode no PC): o teste mudou, ou abre uma tela a até 2 passos da mudança e tem no nome uma palavra da peça. **Possíveis** (CI do PR em rascunho): o resto que chega à tela mudada. Um possível ainda pode quebrar: por isso o rascunho tem de ficar verde antes do lote, e a suíte inteira roda no lote. O mesmo script escolhe o que a CI roda no rascunho (`--e2e`); na dúvida (arquivo global, arquivo de `app/` sem spec que o alcance, erro), é a suíte inteira.

## 6. Revisão
Outro agente, que não fez, lê a mudança procurando erro antes de seguir. Obrigatória em dinheiro, permissão, dado de saúde, banco, login e envio do treino do aluno.

## 7. Teste sozinho no GitHub
- Terminou, abre PR em **rascunho**: a CI roda só nessa entrega, sem ocupar o PC, com a e2e reduzida aos specs afetados.
- Só entra no lote o que ficou verde sozinho.
- Suba uma vez, com tudo pronto, e não a cada ajuste. Push novo cancela a rodada antiga.
- Subiu, pegue o próximo item em worktree próprio; não fique esperando a CI.

## 8. Lote
- De **3 a 5 entregas**, e nunca duas que mexem na mesma tela. A suíte inteira roda uma vez, no lote, e só o check `suite-inteira` verde no commit a mesclar libera o merge.
- Falhou: veja todas as falhas, corrija e rode só elas; a suíte inteira volta quando passarem (passos em `fluxo-de-entrega.md`). Culpa de uma entrega: tira do lote e o resto segue. Não rode de novo sem saber a causa.
- Antes de mudar um teste, diga qual dos três é: **código errado** (corrige o código), **tela mudou de propósito** (atualiza o teste) ou **teste instável** (conserta o teste). Nunca mudar o teste só para passar.

## 9. Erro que escapou
- Descubra em qual item acima ele devia ter sido pego e melhore a regra.
- O mesmo tipo de erro duas vezes vira teste automático ou regra do lint, para não depender de lembrar.
- Anote na tabela. **Mostrar ao Gustavo em 13/01/2027.**

| Data | Entrega | O que era | Onde escapou | O que mudou |
|---|---|---|---|---|
| 30/12 | Colunas iguais na ficha (#610) | A tabela de lesões pulava à vista e o e2e `ficha-lesoes-tabela` falhou no lote | 4: não se rodou a e2e de todas as telas que usam a peça | Script de afetados |
| 30/12 | Correção do salto das colunas (#609) | "Abrir acesso ao app" rolava uma vez e a troca de coluna tirava o bloco da tela | 4: a correção subiu sem rodar `acesso-aluno` | Script de afetados; a rolagem espera as colunas assentarem |
| 30/12 | Rolagem que espera as colunas (#609) | Na tela estreita (uma coluna) o `?secao=acesso` ficava preso no endereço; `cadastro-aluno` falhou na CI | 4: a correção não foi testada em 390 px | Segunda vez do mesmo tipo: **falta automatizar** (o script de afetados rodar sozinho antes do push) |
| 02/01 | Autorização de uso do texto do aluno (#685), e antes Cuidados (#671) | Ação nova na auditoria e a e2e seguia contando o número antigo; só a suíte inteira acusou | 4: o script de afetados não ligava a ação nova a esse spec | O jest `categoriasDeAuditoria` confere o número que a e2e espera |

## Correção urgente
Erro no ar pode pular o lote, mas **não** pula o teste que falhava, a revisão e a CI verde.
