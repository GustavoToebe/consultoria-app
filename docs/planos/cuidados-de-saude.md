# Cuidados de saúde (frente A)

Situação: Planejando · Onde: branch `planos-saude-e-ciclo` (base `13e0a7778`) · Atualizado: 25/12/2026

Frente irmã: `ciclo-refeito.md` (frente B). A única ligação é a entrega E6 de lá, que cria um cuidado "gestação e
pós-parto" pela rota da entrega A2 daqui.

## Objetivo
Um cadastro só para alergia, intolerância, lesão, dor, condição, cirurgia, medicamento, gestação e outras restrições. O
sistema cruza o que está registrado com o treino, a dieta e a mobilidade e mostra ao treinador o que conferir e por quê.

O app não diagnostica, não prescreve e não decide. Nível e orientação são sempre do treinador.

## O que existe hoje (conferido no código)

- **Lesões:** tabela `lesao_aluno` (V001), 4 rotas em `/alunos/{alunoId}/lesoes`. Região é texto livre; o app monta e lê
  esse texto em `app/src/dominio/folhaDeLesao.ts` (8 regiões e "Outra"). O aluno não tem rota.
- **Quem mais usa lesão:** a fila "Para validar" (`comunidade/TentativasService`), a exportação, a anonimização, a
  importação completa, a carga de demonstração, o resumo do aluno e os textos de permissão.
- **Anamnese:** a completa pergunta lesão, dor, medicamento, cirurgia, liberação e restrição alimentar; a essencial, só
  lesão e restrição alimentar. São perguntas de sim ou não com texto aberto.
- **Conteúdo do plano:** exercício, alternativa, alimento e substituto têm vínculo com a biblioteca.

### O que o pedido diz e o código mostra diferente

| Ponto | No código | O que o plano faz |
| --- | --- | --- |
| Exercício "só tem grupo muscular e equipamento" | Tem também modalidade, finalidade e vínculo com o catálogo | A classificação usa o vínculo que já existe |
| Escolher mobilidade | O editor de mobilidade não tem seletor: o item é nome digitado, sem vínculo | Cria a biblioteca de mobilidade e o seletor (decisão 4) |
| Suplemento no plano | É nome digitado, sem vínculo | Ganha vínculo opcional; o texto livre continua e fica "Não sei" |
| "A receita soma os ingredientes" | Não há receita com ingredientes. "Receita" é o modelo do Planejamento; o preparo é texto | A soma vale para refeição, opção e modelo de refeição |
| Alimento da biblioteca | A cópia do catálogo é feita por nome, sem guardar de onde veio | Guarda a chave do catálogo daqui em diante e recupera a das cópias atuais |
| TACO | O plano pode apontar direto para o catálogo, sem cópia | O cruzamento aceita os dois casos |
| Dor no treino | O selo "Dor" nas notas do exercício já existe, por palavras | "Senti dor" é outro registro; os dois convivem |

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Tipos, campos, situações e níveis | Os do pedido, sem retirar nenhum | Gustavo, 24/12 |
| D2 | Ordem e corte | A1, A3, A5, A2, A4; uma branch por entrega | Gustavo, 24/12 |
| D3 | Alertas em produção | Desligados até a classificação revisada chegar. Na dieta, substituída em 02/01 ([alergenos-na-dieta.md](alergenos-na-dieta.md), A1 e A3) | Gustavo, 24/12 |
| D4 | "Nenhum da lista" e falta de dado | Nunca viram "seguro", "liberado" ou "não contém" | Gustavo, 24/12 |
| D5 | Alergia e intolerância informadas | Já alertam antes de confirmar | Gustavo, 24/12 |
| D6 | "Não usar" em aberto ao publicar | Uma confirmação com lista e motivo; não bloqueia | Gustavo, 24/12 |
| D7 | Sem `ALUNO_SENSIVEL_LER` | Alerta sem motivo; o alerta nunca some | Gustavo, 24/12 |
| D8 | Classificação do sistema | Arquivo versionado na API; a mudança do treinador fica à parte e nunca é sobrescrita | Proposta do plano |
| D9 | Onde fica o resultado do cruzamento | Calculado na hora; nada é gravado dentro do plano publicado | Proposta do plano |
| D10 | Vocabulário na tela | "Cuidados de saúde", "Falta confirmar", "Confira o rótulo", "Alérgenos não informados" (só para quem tem a alergia ou intolerância) | Gustavo, 24/12 |

## Telas

Valem para todas: `Folha`, `Cartao`, `Tabela`, `Selo`, `PainelConfirmacao` e `ListaComIcones` que já existem; cor só por
token; aviso com ícone e texto, nunca só cor; toque de 44; sem `alert()`/`confirm()`; textos explicativos em lista com
ícones. Larguras 360, 390, 430, 1280, 1366, 1920, 2560 e 3440, claro e escuro, sem faixa vazia e sem rolagem lateral.

### Ficha do aluno (A1)
- Cartão **Cuidados de saúde** no lugar de "Histórico de lesões".
- Ativos em destaque: ícone do tipo, o que é, região e lado, nível, situação e desde quando.
- "Falta confirmar" em âmbar no topo. "Resolvidos (3)" recolhido.
- Celular: lista de linhas. PC: `Tabela` na largura do cartão.
- Folha de cadastro em três partes: **O que é**, **Como tratar** (nível e orientação) e **Anotação interna**, com o aviso
  "O aluno não vê".
- Os campos mudam com o tipo: região e lado só em lesão e dor; lista de alérgenos só em alergia e intolerância.
- **Liberação médica:** data ou anexo, com validade. Selos "Válida até 10/03/2027", "Vence em 12 dias" e "Vencida". É só
  registro.
- Estados: vazio com botão "Cadastrar", carregando, erro com "Tentar de novo", sem permissão.

### Anamnese e atualização (A2)
- Pergunta nova do tipo **Cuidados de saúde**: lista para marcar mais "Outro". Cada marcado abre só os campos que faltam.
- Os modelos de fábrica trocam as perguntas de lesão, dor, medicamento, cirurgia e restrição alimentar por ela.
- "Tem liberação médica?" continua como está: o registro com validade é da equipe.
- Questionário já publicado não muda. O tipo novo não entra no formulário de inscrição, que não recebe saúde.
- Atualização: "Mudou algo na sua saúde?" Não ou Sim. "Sim" abre o mesmo formulário.
- Resposta antiga em texto: cartão na ficha "A anamnese cita uma restrição", com o texto, "Cadastrar" e "Já tratei". Nada
  vira cadastro sozinho.

### Conta do aluno: Minha saúde (A2)
- Lista do que está registrado, com situação, orientação e quem informou. Nunca a anotação interna.
- "Adicionar"; editar enquanto está "Falta confirmar"; depois disso, "Pedir correção".
- Item descartado aparece como "Encerrado pela equipe", sem o motivo interno.

### Senti dor (A2)
- Botão no exercício, durante o treino. Folha curta: região, lado e intensidade de 0 a 10.
- Texto fixo: "Dor forte? Pare o treino e procure atendimento."
- Funciona sem internet, na fila que já existe, sem duplicar no reenvio.
- Vira um item para o treinador revisar, com exercício e data. Mesma região e lado ainda sem revisão: soma um registro ao
  item, não cria outro.

### Início do treinador (A2)
- Bloco **Cuidados para revisar**, no fim da ordem atual dos blocos: "Falta confirmar", "Senti dor", correções pedidas e
  liberação vencida. Ações: Confirmar, Editar e Descartar com motivo.

### Biblioteca (A3)
- Alimento e suplemento: cada alérgeno, com Glúten e Lactose separados, tem um de 4 valores: **Sim**, **Conferir**,
  **Não** ou **Não sei**.
- Exercício e mobilidade: **Regiões principais**, **Regiões de apoio** e as marcas Impacto, Acima da cabeça e Carga na
  coluna. A tela diz que é classificação técnica.
- Item criado pelo treinador: o formulário pergunta e aceita ficar em branco (vale "Não sei").
- Selo de origem: "Do sistema" ou "Editado por você", com "Voltar ao do sistema".
- Item do TACO: "Duplicar para editar", como já é.

### Alerta explicado (A5)
Uma peça em `ui/`, usada em todo lugar.

O alerta é por aluno: só aparece para quem tem aquela alergia ou intolerância nos cuidados, e para o treinador dele.
Aluno sem alergia não vê aviso nenhum, nem "sem informação de alérgenos".

- Linha: ícone e texto curto. "Contém leite: alergia informada", "Confira o rótulo: soja", "Joelho: com cuidado".
- Toque abre: o que está registrado, quem informou e quando, por que apareceu, a orientação, **Ver substitutos** e
  **Manter mesmo assim** (motivo curto).
- Mantido: não repete para aquele item naquele plano. Se o cuidado mudar, volta a alertar.
- Sem permissão de saúde: "Há uma restrição para este item. Fale com o responsável."

| Força | Quando | Como aparece |
| --- | --- | --- |
| Forte | "Contém" ou região principal, com nível Não usar | `perigo`, entra na confirmação ao publicar |
| Média | O mesmo, com nível Com cuidado | `atencao`, sem confirmação |
| Leve | "Conferir" | "Confira o rótulo", sem confirmação |
| Discreta | Região de apoio | Só ícone e texto neutro na linha |

### Editores e publicação (A5)
- Topo sempre visível quando o aluno tem cuidado: **Cuidados deste aluno (3)**. Toque abre a lista. Celular: uma linha; PC: na barra do editor.
- O alerta aparece ao escolher alimento, exercício e mobilidade, nas linhas do editor, nos substitutos, na refeição e no
  modelo de refeição, ao aplicar modelo, copiar plano, renovar pasta e importar, na prévia do Over e no resumo antes de
  publicar.
- Aplicar, copiar, renovar e importar: resumo antes de concluir, com os itens atingidos.
- Publicar, agendar ou publicar a pasta com "Não usar" em aberto: uma confirmação só, com lista de itens e um motivo.
- Cuidado novo ou alterado confere o plano no ar e o agendado. Havendo item atingido, avisa no sino o treinador
  responsável, com texto fixo e sem dado de saúde.

### Dieta do aluno (A5)
- No substituto que **ele** pode escolher, o item com a alergia dele fica marcado e sem botão de escolha: "Fale com seu
  treinador".
- "Conferir" mostra "Confira o rótulo" e deixa escolher.
- Registro feito sem internet antes de a regra chegar é aceito e aparece marcado para o treinador.

### Planejamento: Orientações da consultoria (A4)
- Por alergia, região ou condição: texto, nível padrão, **Evitar** e **Preferir** (itens, grupos ou marcas, como "joelho:
  evitar impacto").
- Vale para todos os alunos e pode ser ajustada em cada um. Começa vazia: o sistema não sugere conteúdo.

## Listas

### Alérgenos
Norma conferida em 24/12/2026: **RDC 727/2022 da Anvisa**, Anexo III, em vigor desde 01/09/2022. São 18 itens:

1. Trigo, centeio, cevada, aveia e suas estirpes hibridizadas
2. Crustáceos
3. Ovos
4. Peixes
5. Amendoim
6. Soja
7. Leites de todas as espécies de animais mamíferos
8. Amêndoa
9. Avelãs
10. Castanha-de-caju
11. Castanha-do-brasil ou castanha-do-pará
12. Macadâmias
13. Nozes
14. Pecãs
15. Pistaches
16. Pinoli
17. Castanhas (*Castanea* spp.)
18. Látex natural

- **Lactose e glúten não estão nessa lista.** Lactose é advertência própria (art. 18, acima de 100 mg por 100 g ou ml).
  Glúten vem da Lei 10.674/2003. Por isso são campos separados de leite e de trigo.
- A norma já distingue "contém" (art. 13) de "pode conter" (art. 14), o que combina com os dois níveis do pedido.
- **Revisão em andamento, ainda não vigente:** a proposta apresentada pela Anvisa em 11/09/2025 inclui gergelim,
  trigo-sarraceno, aipo, tremoço e mostarda e retira *Castanea*. Conferir de novo antes da A3.
- Fontes: [texto da RDC](https://faolex.fao.org/docs/pdf/bra249229.pdf) e
  [apresentação da revisão](https://www.gov.br/anvisa/pt-br/assuntos/noticias-anvisa/2025/Apresentao_Dilogosetorialvirtualsobrerevisodaregulamentaoderotulagemdealimentosalergnicos.pdf).

No app:
- Trigo, centeio, cevada e aveia em códigos separados; os outros, um código cada.
- Mais gergelim, tremoço, mostarda, aipo e moluscos (pedido) e trigo-sarraceno (decisão 9).
- Látex fica em "outra alergia": é ligado a material, não a alimento do catálogo.
- O aluno também pode ter alergia a um alimento ou a um grupo da biblioteca, ou a "Outro" em texto.
- "Outro" em texto não é cruzado. A tela diz: "Este cuidado não gera alerta automático".

### Regiões
Ombro, cotovelo, punho, cervical, torácica, lombar, quadril, joelho, tornozelo e pé, mais "Outra" em texto. Cervical,
torácica e lombar não têm lado. Torácica e pé ainda não estão marcadas em nenhum exercício: a tela avisa ao cadastrar.

## Dados

Todas as tabelas são novas, com `consultoria_id` e `@TenantId`, e chave estrangeira no fim da migration. Os números são
provisórios (V400 em diante) e mudam no merge; as contagens de `FlywayMigrationIntegrationTest` e
`PapeisBancoIntegrationTest` são acertadas junto.

| Tabela | Entrega | Colunas principais |
| --- | --- | --- |
| `cuidado_saude` | A1 | `id`, `aluno_id`, `tipo`, `codigo` (da lista), `alimento_id`, `catalogo_alimento_id`, `grupo_do_alimento`, `nome_do_alimento` (obrigatório em alergia alimentar), `o_que`, `regiao`, `regiao_texto`, `lado`, `gravidade_informada`, `intensidade`, `inicio`, `fim`, `situacao`, `em_recuperacao`, `nivel`, `orientacao`, `anotacao_interna`, `origem`, `informado_por`, `informado_em`, `confirmado_por`, `confirmado_em`, `revisao`, `versao`, `id_no_aparelho` |
| `cuidado_evento` | A1 | `cuidado_id`, `tipo` (informado, editado, confirmado, descartado, resolvido, dor relatada, correção pedida), `exercicio_id`, `intensidade`, `texto`, `autor_id`, `criado_em` |
| `liberacao_medica` | A1 | `aluno_id`, `data`, `validade`, `arquivo` (opcional, na estrutura dos exames, sem o nome original), `registrado_por`, `criado_em`, `id_no_aparelho` |
| `classificacao_do_item` | A3 | `alimento_id` ou `exercicio_id` (exatamente um), `chave` do catálogo, `do_treinador` (jsonb, vazio = vale a do sistema), `alterado_por`, `alterado_em` |
| `cuidado_dispensa` | A5 | `cuidado_id`, `cuidado_revisao`, `plano_tipo`, `plano_id`, `item_chave`, `motivo`, `autor_id`, `criado_em` |
| `cuidado_sugestao_tratada` | A2 | `aluno_id`, `anamnese_id`, `pergunta_id`, `resultado`, `autor_id`, `criado_em` |
| `cuidado_orientacao` | A4 | `alvo_tipo`, `alvo_codigo`, `texto`, `nivel_padrao`, `evitar` e `preferir` (jsonb), `alterado_por`, `alterado_em` |

- `situacao`: INFORMADO, CONFIRMADO, RESOLVIDO e DESCARTADO. O último é interno e guarda o motivo em `cuidado_evento`.
- `nivel` vazio = "Definir nível". `revisao` sobe só quando muda algo que afeta o alerta, e isso invalida a dispensa.
- Conteúdo do plano (JSON): `alimentoId` no suplemento e `exercicioId` na mobilidade, opcionais. Plano antigo segue lendo.

### Exportação, anonimização e exclusão
- **Exportação:** a seção `lesoes` vira `cuidadosDeSaude`, com eventos, dispensas, sugestões tratadas e liberações. A
  anotação interna segue a decisão 7.
- **Anonimização e exclusão do aluno:** apaga todas as linhas dele e põe o arquivo da liberação na fila de remoção.
- **Exclusão da consultoria:** todas as tabelas entram na limpeza, inclusive classificação e orientações.
- **Auditoria:** resumo fixo ("Cuidado de saúde confirmado"), sem tipo, texto ou região. Nada em log, URL, push ou erro.

### Migração das lesões
- (01/01) A observação trazida da lesão entra marcada (`anotacao_a_revisar`), salvo em lesão recuperada: a ficha avisa que a
  anotação é interna e o Over não lê, com o botão "Passar para a orientação". O aviso some quando o treinador salva o cuidado.
O mesmo `id` passa para `cuidado_saude`, com tipo LESAO e origem FICHA.

| Hoje | Vira |
| --- | --- |
| ATIVA | CONFIRMADO |
| EM_RECUPERACAO | CONFIRMADO com a marca "Em recuperação" |
| RECUPERADA | RESOLVIDO |
| `regiao` que o app reconhece exatamente | Região e lado |
| Qualquer outro texto de região | "Outra", com o texto inteiro guardado |
| `descricao` | O que é |
| `observacao` ("Cuidados no treino") | Anotação interna |
| `data_inicio`, `data_fim` | Início e fim, mesmo sem estar resolvida |
| `registrado_por`, `criado_em` | Informado por, informado em |
| (não existe) | Nível vazio: "Definir nível" (decisão 3) |

- Conferência na própria migration: quantidade igual e nenhum `id` faltando; se não bater, ela falha e nada muda.
- `lesao_aluno` fica parada, sem escrita, e só sai em entrega posterior, depois da conferência em produção.
- Rotas e telas antigas de lesão saem na mesma entrega. A fila "Para validar" passa a ler lesão e dor confirmadas.

## Classificação do catálogo (A3)

- O arquivo revisado entra na API como recurso versionado, com `versao` e `revisada`.
- Vale a do treinador, se houver; senão a do sistema, pela chave: `taco:<código>` no alimento, o vínculo do catálogo ou o
  nome no exercício, o nome no suplemento e na mobilidade.
- Versão nova chega sozinha a quem não editou. O que o treinador mudou fica como está.
- Cópias atuais: a chave é recuperada pelo nome igual ao do catálogo. Sem nome igual, fica "Não sei".
- Renomear um alimento copiado pede para confirmar o "Contém".
- Nunca se deduz alérgeno pelo nome.

### Conferência do arquivo contra o repositório (versão 2026-12-24, sem revisão humana)

| Grupo | No arquivo | Resultado |
| --- | --- | --- |
| Alimentos com `codigoTaco` | 591 | Todos existem, com nome idêntico |
| Alimentos sem código | 5 | Fora do catálogo; são das dietas padrão |
| Exercícios do catálogo | 877 | Todos existem; nenhum do catálogo faltou |
| Exercícios "Treinos padrão" e "Cardio padrão" | 65 | Fora do catálogo, como o pedido avisa (62 e 3) |
| Suplementos | 22 | Todos existem |
| Mobilidade | 27 | Todos existem |

**Alimentos sem código:** "Pão, trigo, forma, branco"; "Chia, semente"; "Whey Protein"; "Frutas (mamão, abacaxi, melão,
morango, maçã ou kiwi)"; "Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate)".

**No catálogo e sem classificação (259):**
- TACO, 2: "Cana, aguardente" (472) e "Feijoada" (540).
- Tabela de fatores (V027), 13: Banana prata em rodelas; Alface americana picada; Alho ingrediente como condimento; Batata
  inglesa descascada; Cebola ingrediente como condimento; Cebola descascada em rodelas; Cenoura descascada em rodelas;
  Cenoura descascada ralada; Pepino fatiado; Queijo parmesão ralado; Abacate com casca; Abacaxi com casca; Abacaxi
  descascado.
- Tabela Batel Grill (V030), 244, a tabela inteira. Exemplos: "Lula empanada", "Pastel de catupiry", "Bife de Ancho com
  crosta de gorgonzola".

**Texto que não vira código:** "Soja e outros" (4 wheys) e "Leite, outras castanhas" (Creme de Amendoim). "Outros" e
"outras castanhas" precisam de resposta de quem revisar.

**Sem uso no arquivo:** macadâmia, pistache, pinoli, castanha portuguesa, látex, aipo e moluscos.

Nada disso foi preenchido. Até a revisão, o alérgeno vale "Não sei" ("Alérgenos não informados" só para quem tem a
alergia ou intolerância) e a região aparece como "Regiões não informadas".

## Regra do cruzamento

`cuidados/CruzamentoDeCuidados`: classe pura no servidor, sem banco, com teste. Recebe cuidados, orientações, classificação
e dispensas; devolve os alertas por item.

1. Entram INFORMADO de alergia e intolerância e todo CONFIRMADO. Resolvido e descartado não entram. Outro tipo informado
   fica só em "Falta confirmar".
2. Nível: o do aluno; se vazio, o padrão da orientação; se vazio, o da decisão 2 para alergia e intolerância. Nos outros
   tipos sem nível, o item aparece como "Definir nível" e alerta como Com cuidado.
3. "Contém" usa o nível. "Conferir" vira "Confira o rótulo".
4. Alergia a leite cruza com leite; intolerância à lactose, com lactose. Trigo e glúten, do mesmo modo.
5. Região principal usa o nível. Região de apoio é só aviso discreto. O lado aparece no texto, não filtra o exercício.
6. Impacto, Acima da cabeça e Carga na coluna só alertam quando uma orientação mandar evitar.
7. "Só informar" fica na lista do topo e não marca item.
8. Refeição e opção somam os itens. Se algum não tem dado: "Alguns itens sem informação". Só para o aluno com a alergia ou
   intolerância; sem ela, nada aparece.
9. Vários cuidados no mesmo item: vale o mais forte e todos aparecem na explicação.
10. Dispensa vale para aquele cuidado, naquela revisão, naquele item e plano.

**Sem consulta por linha:** número fixo de consultas (cuidados, orientações, dispensas, classificação e catálogo por lista
de ids), qualquer que seja o tamanho do plano. Um teste conta as consultas com plano pequeno e grande.

## Rotas e permissões

| Rota | Permissão | Entrega |
| --- | --- | --- |
| `GET /alunos/{id}/cuidados` | `ALUNO_SENSIVEL_LER` | A1 |
| `POST`, `PUT`, `DELETE /alunos/{id}/cuidados` e `/resolver` | `ALUNO_SENSIVEL_LER` e `ALUNO_SENSIVEL_ALTERAR` | A1 |
| `GET`, `POST`, `DELETE /alunos/{id}/liberacoes-medicas` | As mesmas | A1 |
| `PUT /alimentos/{id}/classificacao` e `PUT /exercicios/{id}/classificacao` | A que já edita a biblioteca | A3 |
| `GET /alunos/{id}/cuidados/avisos` | Leitura do treino ou da dieta | A5 |
| `POST /alunos/{id}/cuidados/conferir` (modelo, plano, pasta ou importação) | Alteração do treino ou da dieta | A5 |
| `POST /alunos/{id}/cuidados/dispensas` | Alteração do plano e `ALUNO_SENSIVEL_LER` | A5 |
| Publicar, agendar e publicar pasta: 422 `CONFIRMAR_CUIDADOS`, repetir com `motivoDosCuidados` | A que já publica | A5 |
| `POST /alunos/{id}/cuidados/{id}/confirmar` e `/descartar` | `ALUNO_SENSIVEL_LER` e `ALUNO_SENSIVEL_ALTERAR` | A2 |
| `GET`, `POST`, `PUT /aluno/cuidados`, `/correcao` e `/dor` | O próprio aluno | A2 |
| `GET`, `PUT /planejamento/orientacoes` | `MODELO_LER`, `MODELO_ALTERAR` | A4 |

- `avisos` é uma chamada por abertura do editor e devolve só os itens atingidos.
- Sem `ALUNO_SENSIVEL_LER`, o corte é no servidor: sem motivo, nível, tipo ou quantidade de cuidados.
- A resposta do aluno tem DTO próprio, sem o campo da anotação interna.
- Escopo "só os meus alunos" vale em todas. Outra consultoria: 404.
- Os textos de `ALUNO_SENSIVEL_*` trocam "lesões" por "cuidados de saúde", na API e no espelho do app.

## Chave dos alertas

- `treinos.cuidados.alertas` (`TREINOS_CUIDADOS_ALERTAS`), **padrão desligado**. É exceção à regra "chave nasce ligada",
  por ordem do Gustavo.
- Só liga de fato se o arquivo da classificação estiver com `revisada: true`. Variável ligada com arquivo sem revisão
  continua desligada, e a API registra isso ao subir, sem dado de aluno.
- Desligada: some tudo da A5, nas duas pontas, e `/eu` informa. O cadastro (A1, A2) funciona.
- A classificação do sistema também não aparece em produção antes da revisão (decisão 10). A do treinador aparece.
- Teste e e2e rodam com a chave ligada e arquivo próprio de teste.

## Over e "Não usar IA"

A branch `over-sem-trava` (PR #546) já está dentro de `publicacao-aviso` (PR #554).

**O que ela muda em lesões:** acrescenta `listarParaOAssistente` ao `LesaoService`, com auditoria, e a ferramenta
`ver_lesoes_aluno`, que lê até 20 lesões. Tudo passa por `SaudeNaIa`, que reúne a opção da ficha, o aceite do aluno e o
acesso dele.

**Como combinar:**
- Começar a A1 só com a `main` que já tenha `publicacao-aviso`. Assim o conflito fica em documentação, Ajuda e contagem de
  migrations.
- `SaudeNaIa` fica como está. `ver_lesoes_aluno` vira `ver_cuidados_aluno`, com a mesma auditoria e o mesmo limite.
- A ferramenta passa a ler todos os tipos, com nível e orientação. A anotação interna segue a decisão 7.
- "O que levei em conta" cita os cuidados usados.

**Com "Não usar IA com os dados de saúde deste aluno":**
- Nada de cuidado vai ao modelo, nem a informação de que existe restrição.
- A prévia ainda mostra o alerta à pessoa, porque quem cruza é o servidor, sem IA.
- O Over diz: "Não usei dados de saúde. Confira os alertas da prévia."

O motivo de "Manter mesmo assim" fica fora do conteúdo do plano e não chega ao modelo. A PR #560 (montar plano) mexe na
prévia: a A5 entra depois dela.

## Aviso de privacidade

Conferido em `aviso-privacidade-24-12.md` e no texto da API, branch `publicacao-aviso`, versão 2026-12-24, ainda não
publicada.

- **Já cobre todos os dados:** alergias, intolerâncias, lesões, dores, condições, cirurgias, medicamentos, gestação e
  pós-parto, outras restrições e liberação médica, informados pelo aluno ou pela equipe, e o uso pelo assistente.
- **Falta dizer o que o app faz com eles:** o cruzamento automático e o que vê quem não tem acesso à saúde.

Frase para acrescentar em "Cuidados de saúde" (decisão 8):

> O aplicativo compara esses cuidados com os alimentos e exercícios do seu plano e avisa a equipe quando há algo a
> conferir. Ele não faz diagnóstico nem decide por ninguém. Quem da equipe não tem acesso aos seus dados de saúde vê só que
> existe uma restrição, sem o motivo. Durante o treino, você também pode informar uma dor, com a região e a intensidade. A
> equipe pode guardar anotações de trabalho sobre esses cuidados.

Proposta para a próxima versão do aviso (02/01, mobilidade, anamnese, registro de quem manteve e troca), a aprovar pelo
Gustavo; o texto da API não foi mudado:

> Você também pode informar esses cuidados ao responder a anamnese. O aplicativo os compara também com os movimentos de
> mobilidade do seu plano. Quando a equipe mantém um item com aviso, fica registrado quem manteve e quando, e esse registro
> entra na exportação dos seus dados. Um exercício com aviso pode ficar indisponível para você trocar sozinho.

Entrando antes da publicação da PR #554, os alunos aceitam uma vez só. A parte do ciclo é tratada em `ciclo-refeito.md`.

## Publicação da A1 (junto com a etapa 3 do ciclo, 31/12)

**Feita em 02/01/2027, 01:16** (#671, merge 81a013225, execução 53246366042): ensaio numa cópia, backup conferido, contagem de lesões igual depois. Ciclo desligado.

Uma parada só, na hora de menos uso. Antes: ensaio numa cópia do banco, backup conferido e a contagem abaixo. Se o ciclo ou os
cuidados falharem no ensaio ou na CI, não publicar nenhum dos dois.

- **Números:** V627 (cuidados) e V628 (ciclo). Conferir a `main` na hora do merge: o Flyway roda sem `out-of-order`, então
  migration menor que ainda não subiu precisa ir antes ou trocar de número.
- **Parada:** as duas migrations são `quebra`; a API para antes da nova subir (cerca de 1 min).
- **Volta:** o plano é corrigir para a frente. Voltar a versão só se a API nova não abrir: volta a imagem anterior da API **e** a
  do site (o site novo chama rotas que a anterior não tem); o banco fica migrado, sem desfazer migration e sem restaurar backup
  (a anterior não usa as tabelas novas e `lesao_aluno` continua como estava). Com a anterior no ar, o ciclo fica desligado.
  O `rollback.sh` recusa voltar com o banco adiantado, salvo com `--aceitar-migrations`. Com a anterior no ar não se usa
  "Desfazer importação": ela não confere as tabelas novas e o apagamento do aluno levaria os cuidados junto.
- **Depois de voltar e publicar de novo:** rodar `scripts/manutencao/copiar-lesoes-para-cuidados.sql` (pode repetir);
  ele apaga o que sobrou de aluno anonimizado pela anterior, `anonimizados_com_dado` tem de ser 0 e `mantidas_diferentes` se
  confere à mão. Não cobre lesão excluída pela anterior.

**Contagem de lesões (só leitura, só números, sem dado de aluno).** Antes da parada:

```sql
SELECT consultoria_id, count(*) AS lesoes FROM lesao_aluno GROUP BY ROLLUP (consultoria_id) ORDER BY consultoria_id NULLS LAST;
```

Também antes da parada, tem de dar 0 (uma lesão apontando para aluno ou usuário de outra consultoria faz a V627 falhar):

```sql
SELECT count(*) AS cruzadas FROM lesao_aluno l
LEFT JOIN aluno a ON a.consultoria_id = l.consultoria_id AND a.id = l.aluno_id
LEFT JOIN usuario u ON u.consultoria_id = l.consultoria_id AND u.id = l.registrado_por
WHERE a.id IS NULL OR (l.registrado_por IS NOT NULL AND u.id IS NULL);
```

Depois da API nova no ar (a linha com `consultoria_id` vazio é o total):

```sql
SELECT l.consultoria_id, count(*) AS lesoes, count(c.id) AS copiadas
FROM lesao_aluno l
LEFT JOIN cuidado_saude c ON c.id = l.id AND c.consultoria_id = l.consultoria_id AND c.aluno_id = l.aluno_id
GROUP BY ROLLUP (l.consultoria_id) ORDER BY l.consultoria_id NULLS LAST;
```

Vale quando `lesoes` é igual ao de antes e `copiadas` é igual a `lesoes`, no total e em cada consultoria. Diferente: parar e
levar só os números.

## Passos

Uma branch e uma PR por entrega, a seguinte só depois da anterior na `main`. PR com os 7 checks verdes, commits por caminho
e sem force push. Cada uma atualiza Ajuda, `docs/regras`, exportação, anonimização e a lista de testes que mudaram porque a
regra mudou.

- [ ] A1. **Cadastro único** (`cuidados-a1-cadastro`) — commits 3ff85a50d, c74f1d930 e 9953656c8; falta o lote (PR, CI) e a hora do merge
  - 30/12: API, V700 (provisória) e regra pura (`dominio/cuidados.ts`) prontas (`3ff85a50d`, `c74f1d930`);
    falta o limite do anexo no proxy da Central.
  - 30/12: junção com o lote 6: a migration virou V612 (a V611 é do ciclo E3 e sobe antes ou junto); 274 migrations nesta branch,
    275 com a V611.
    Sobre a junção: typecheck e jest verdes; das classes Java só `ArquiteturaTest` tem resultado válido (as demais na CI).
    E2e com 2 falhas em `ficha-colunas-equilibradas` (2560 e 3440), a decidir antes do merge: o cartão vazio de cuidados com as
    liberações mede 412 px, e o melhor arranjo sobra 259 e 247 px (limite 240) com o Prazo de acesso na terceira coluna, quando
    o teste também o exige embaixo do Plano contratado. Opções: atualizar o teste por mudança de regra ou enxugar o cartão vazio.
  - 30/12: telas prontas na pasta de trabalho, sem commit: cartão, folha, liberação médica, Resumo, fila "Para validar", download
    "Anotações internas (só equipe)", Ajuda, `docs/regras` e e2e. Guia do treinador em PDF regerado (em conflito no lote, gerar de novo).
  - 31/12: junção com a `main`: a migration virou **V617** (a V616 é do ciclo); 278 migrations nesta branch. As colunas
    equilibradas voltaram pela `main` (PR #614) e o spec dela passou a usar os cuidados. Entrou a linha "O app ainda não confere o
    plano com estes cuidados" (some quando os alertas da A5 ligarem) e a novidade do treinador.
    Colunas em 2560 e 3440: a sobra fica em 214 px (limite 240) e quem desce para a coluna do Plano passou a ser o "Objetivo e
    observações", não o "Prazo de acesso" (com o cartão novo, o Prazo ali passaria do limite). O spec mudou por isso; se o
    Gustavo quiser o Prazo embaixo do Plano também nessas larguras, o cartão vazio teria de ser bem mais baixo (mede 240 px; o antigo, de lesões, cerca de 131).
  - 01/01 e 02/01: nas junções com a `main` os números mudaram duas vezes; valem **V627** (cuidados) e **V628** (ciclo), porque a
    `main` já usa até a V626; 291 migrations com as duas.
  - Tabelas, migração das lesões, rotas, cartão e folha da ficha, liberação médica, `ver_cuidados_aluno`, fila "Para
    validar", importação completa.
  - 30/12, correções antes de publicar (sem commit): nome do alimento em coluna própria na V612 e obrigatório em alergia
    alimentar; reenvio sem duplicar (`pedidoId`); Fim apagado ao resolver fica sem fim; 409 do resolver com "Descartar e
    recarregar"; cópia do anexo descartada se a folha fechar antes; vazio do cartão em uma linha; ajuste da volta atrás em
    `scripts/manutencao/copiar-lesoes-para-cuidados.sql`.
  - Executores: `executor` (API e regra pura) e depois `executor-front` (ficha). Revisão separada: migration, permissão e
    LGPD.
  - Testes API: cada situação, região e lado da migração; texto fora do padrão; contagem igual, sem perda nem repetição;
    outra consultoria 404; sem permissão 403; "só os meus alunos"; exportação, anonimização e exclusão; IA barrada não lê.
  - Testes app: campos por tipo, ordem ativos e resolvidos, validade da liberação. E2e: cadastrar, editar, resolver, vazio,
    erro e sem permissão.
- [ ] A3. **O que cada item informa** (`cuidados-a3-classificacao`) — commit/run: —
  - Arquivo versionado, tabela, recuperação das chaves, formulários da biblioteca, biblioteca e seletor de mobilidade,
    vínculo do suplemento.
  - Testes API: do treinador vence; versão nova não sobrescreve; cópia leva a classificação; TACO direto e copiado; sem
    dado é diferente de "nenhum da lista"; todo código do arquivo existe no catálogo.
  - Testes app: nunca aparece "seguro", "liberado" ou "não contém"; plano antigo de mobilidade e suplemento abre igual. E2e:
    editar "Contém" e regiões, voltar ao do sistema.
  - 4 valores por alérgeno: Sim, Conferir, Não, Não sei. Planilha nova: `alergenos-para-o-nutricionista.xlsx`.
  - Reaproveitar, reescrevendo neste desenho, o rascunho do ramo local `alergenos-rascunho-velho` (não juntar o ramo):
    `LeitorPlanilhaAlergenos` (4 valores e abas), `ValidadorRevisaoHumana` (exige nome, registro e data de uma pessoa;
    recusa IA) e os textos e testes da tela.
  - "Batel Grill" não passa a lactose do restaurante para a comida de casa.
  - Descartado do rascunho: tabelas `catalogo_alergeno` e `alimento_alergeno`, a V201 e a chave
    `TREINOS_ALERGENOS_HABILITADO`. Vale uma classificação só, a dos cuidados.
- [ ] A5. **Alerta explicado** (`cuidados-a5-alertas`), chave desligada — commit/run: —
  - Regra pura, rotas de aviso, conferência e dispensa, peça em `ui/`, editores, substitutos, modelos, cópia, renovação,
    importação, prévia do Over, publicação, sino e dieta do aluno.
  - Testes da regra: as dez linhas da seção, uma a uma. Alergia informada alerta; resolvida para; refeição com item
    proibido; glúten e trigo separados; dispensa vale e cai quando o cuidado muda.
  - Testes API: modelo, cópia, renovação e importação alertam; sem permissão, alerta sem motivo; publicar pede uma
    confirmação; plano no ar e agendado avisam uma vez; número fixo de consultas; chave desligada ou arquivo sem revisão,
    nada aparece.
  - E2e: escolher item com alerta, explicar, manter, publicar; aluno sem poder escolher o substituto; os dois temas e as
    oito larguras.
  - 4 valores (Sim, Conferir, Não, Não sei), da planilha `alergenos-para-o-nutricionista.xlsx`.
  - Alerta por aluno: só para quem tem a alergia ou intolerância nos cuidados, e para o treinador dele; aluno sem alergia
    não vê aviso nenhum, nem "sem informação de alérgenos". Vale também para o teste.
  - Reaproveitar de `alergenos-rascunho-velho`, reescrevendo: o relatório de impacto (quantos alunos receberiam alerta,
    antes de ligar), a regra do "Batel Grill" (a lactose do restaurante não passa para a comida de casa) e os textos e
    testes da tela. Sem `catalogo_alergeno`, `alimento_alergeno`, V201 nem `TREINOS_ALERGENOS_HABILITADO`.
- [ ] A2. **De onde vem** (`cuidados-a2-origens`) — commit/run: —
  - Tipo de pergunta, modelos de fábrica, atualização, Minha saúde, Senti dor, confirmação, bloco do Início e "A anamnese
    cita uma restrição".
  - 02/01, feito na pasta de trabalho (sem commit; V680): Minha saúde, Senti dor (com fila), confirmar e descartar, cartão do
    Início (fora da grade de blocos; abre a ficha, sem ações na própria linha) e a pergunta do ciclo (E6). **Falta:** o tipo de
    pergunta "Cuidados de saúde" na anamnese, na atualização e nos modelos de fábrica, e o cartão "A anamnese cita uma
    restrição". Falta também a revisão separada (saúde e banco).
  - 02/01, resto do item 27 (branch `cuidados-27-resto`, sem commit): pergunta `CUIDADOS_DE_SAUDE` na anamnese e nos dois
    modelos de anamnese de fábrica. Segue faltando a pergunta na atualização e o cartão "A anamnese cita uma restrição".
  - Testes API: anotação interna nunca na resposta do aluno; publicado não muda; tipo novo recusado na inscrição; reenvio
    da dor não duplica; aluno não edita confirmado nem vê o de outro.
  - Testes app: paridade do validador de questionário. E2e: informar, confirmar, descartar com motivo; dor sem internet.
- [ ] A4. **Orientações da consultoria** (`cuidados-a4-orientacoes`) — commit/run: —
  - Tela no Planejamento, nível padrão, evitar e preferir, ajuste por aluno e entrada na regra.
  - 02/01, feito na pasta de trabalho (sem commit; V681): tela, nível padrão, evitar, preferir, marcas e o aviso de exercício
    no editor do treino, com confirmação ao publicar (região principal ou marca com "Não usar"). **Falta:** mobilidade,
    "Manter mesmo assim" e substitutos no exercício, bloquear a troca pelo aluno (decisão 6) e itens ou grupos ligados na
    orientação (hoje é texto).
  - 02/01, resto do item 27 (branch `cuidados-27-resto`, sem commit; V682): mobilidade com os 27 movimentos e aviso,
    publicação confirmada com registro em `cuidado_mantido` ("Manter mesmo assim" sem motivo digitado), bloqueio na troca do
    aluno e exercícios ligados (evitar e preferir) na orientação. Substituir é o "Trocar exercício" que já existe; as
    alternativas também avisam. Não feito: grupos musculares ou alimentos ligados; marca para o treinador da troca offline.
    Falta a revisão separada (saúde e banco).
  - Testes: o do aluno vence o padrão; "evitar impacto" alerta; nada vem preenchido; outra consultoria 404. E2e: criar,
    aplicar e ajustar em um aluno.
- [ ] Ligar os alertas em produção, só com a classificação revisada enviada pelo Gustavo e depois do relatório de impacto — commit/run: —

## Fora do escopo
- Renomear ou juntar exercícios do catálogo.
- Diagnóstico, prescrição ou sugestão de conduta pelo sistema ou pelo Over.
- Ler anexo médico por IA.
- Marcar torácica e pé nos exercícios: depende de nova rodada de revisão.
- Dividir "Frutas" e "Legumes" das dietas padrão em itens separados.
- APK novo e VPS: com o Gustavo.

## O que ficou para trás
- Excluir um cuidado copiado não apaga a linha original em `lesao_aluno` (revisão de 02/01): apagar junto, ou dar data curta para o DROP.
- Fila "Para validar": lesão em recuperação passou a avisar como lesão ativa; confirmar se é o desejado.
- Entrada desta frente em `docs/planos/README.md`: com a sessão que integrar.
- Revisão humana da classificação, com os 259 itens sem dado e os textos vagos de suplemento.
- Conferir a revisão da norma de alérgenos antes da A3.
- Remoção de `lesao_aluno`, depois da conferência em produção.
- Antes do merge da A1: o proxy da Central precisa liberar, acima de 6 MiB, `/api/alunos/*/liberacoes-medicas`,
  `/api/alunos/*/exames/*/arquivos` e `/api/aluno/exames/*/arquivos` (arquivo de até 10 MiB cada; anexo grande falha sem isso).
- Comprovante do financeiro (`CampoDoComprovante`): a mesma cópia que sobra no aparelho quando a folha fecha durante o preparo.

## Decisões para o Gustavo

Respondidas pelo Gustavo em 29/12: 1 parada de cerca de 1 minuto (só nesta frente; ele escolhe a hora, junto com a do ciclo se der); 2 e 3 como recomendado; 4 a 6 sim; 7 a anotação interna não vai ao Over e sai na exportação em arquivo separado, só da equipe (a lista do advogado, D2, ainda pergunta se o aluno tem direito a ela); 8 o aviso já está na main; 9 trigo-sarraceno entra; 10 a 12 valem na A3 e na A5.

1. **Cópia das lesões: parada curta ou só aditiva?**
   - **Recomendo a parada de cerca de 1 minuto**, travando a tabela durante a cópia. É a única forma exata: nada registrado
     naquele minuto se perde. É exceção à sua regra de migration só aditiva.
   - Alternativa: copiar sem parar e conferir as diferenças depois. Mais código e um intervalo com dois cadastros.
2. **Nível de alergia e intolerância antes de você definir?**
   - **Recomendo:** alergia como Não usar, intolerância como Com cuidado, as duas com "Falta confirmar".
3. **Nível das lesões que já existem?**
   - **Recomendo não inventar:** ficam em "Definir nível" e alertam como Com cuidado até o treinador escolher. "Em
     recuperação" continua como marca.
4. **Mobilidade com biblioteca e seletor?**
   - **Recomendo sim**, na A3, com os 27 itens. Sem isso, o alerta de mobilidade não tem como funcionar. O texto livre
     continua.
5. **Quem não vê saúde pode publicar com "Não usar" em aberto?**
   - **Recomendo sim**, com a confirmação sem motivo de saúde e aviso ao responsável. "Manter mesmo assim" fica só para
     quem vê saúde.
6. **Troca de exercício feita pelo aluno também respeita a região?**
   - **Recomendo sim:** região principal com Não usar fica marcada e pede para falar com o treinador, como no alimento.
7. **Anotação interna: vai ao Over e à exportação de dados?**
   - **Recomendo não mandar ao Over.** Na exportação, sair em arquivo separado, só para a equipe. Antes de entregar ou negar
     essa parte a um aluno que peça os dados dele, confirme com quem cuida da LGPD.
8. **Acrescentar a frase ao aviso antes de publicar a PR #554?**
   - **Recomendo sim, agora.** Depois de publicado, mudar o texto pede novo aceite.
9. **Incluir trigo-sarraceno na lista?**
   - **Recomendo sim.** Está na proposta de revisão da Anvisa e fica junto dos cinco que você já pediu.
10. **Esconder em produção a classificação ainda sem revisão?**
    - **Recomendo sim.** Mostrar "Contém" sem alerta e sem revisão passa uma certeza que ainda não existe.
11. **O que fazer com os 259 itens sem classificação?**
    - **Recomendo revisar todos antes de ligar os alertas**, começando pela tabela Batel (244). Se quiser ligar antes, eles
      aparecem como "Alérgenos não informados" para quem tem a
      alergia ou intolerância.
12. **Óleo de soja para quem tem alergia a soja?**
    - **Recomendo manter o alerta** e o treinador usar "Manter mesmo assim" com o motivo, no aluno liberado pelo médico. Sem
      regra especial no sistema.
