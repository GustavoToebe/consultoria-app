# Ciclo menstrual refeito (frente B)

Situação: Aprovado (pacote de 29/12), em andamento · Onde: branches `ciclo-e1` (E1), `ciclo-e2` (E2) e `ciclo-e3` (E3) · Atualizado: 29/12/2026

Fonte: pedido do Gustavo de 24/12, frente B. Código conferido em 25/12 sobre `13e0a7778` (`main`). Independe da frente A
(`cuidados-de-saude.md`); a única ligação entre as duas é a entrega E6.

## Objetivo
A aluna abre uma tela só, vê em que dia está, registra o dia em toques e decide o que o treinador vê. O treinador lê o que ela
liberou, como informação. O app não diagnostica, não muda carga, volume ou dieta por causa do ciclo e não afirma desempenho por fase.

## O que existe hoje (conferido)

Confirmado:
- `app/aluno/ciclo.tsx` é uma pilha de cartões e botões; o dia abre numa folha, com "Salvar".
- `dominio/cicloMenstrual.ts` estima fase para qualquer pessoa. O anticoncepcional só aparece num texto de ajuda.
- O treinador recebe tudo (24 meses de datas, dias, sintomas e observação) ou nada.
- Só com sexo Feminino, consentimento (versão 1), estimativa só no app, "apagar tudo" e nada do ciclo guardado no aparelho.
- Nenhum push cita ciclo.

Diferente do que o pedido supõe:

| Ponto | O que já existe | Efeito no plano |
| --- | --- | --- |
| Fases atrás do gráfico de peso | `CartaoPeso` já desenha as faixas e tem o interruptor "Mostrar fases do ciclo", na ficha e na Evolução da revisão | Só trocar a regra e respeitar o nível |
| Faixa nos editores | `CartaoCicloNoPeriodo` já está nos editores de treino e dieta e na pasta | Trocar "período da pasta" por "próximas semanas" e deixar discreta |
| Atalho no Início | Já há uma linha de texto no cabeçalho, para quem ligou | Vira atalho com anel; o convite é novo |
| Lembrete | Já existe: 20h, opcional, "Lembrete: registre seu dia no app" | Só ganha um segundo lugar para ligar |
| Ciclos irregulares | Ciclos fora de 21 a 45 dias são descartados da média | A variação real some da conta. A regra muda (abaixo) |
| Atualização | Há um aviso "Confira se sua última menstruação está registrada" e uma linha com sintomas para o treinador | Também precisam seguir momento e nível |
| Textos de ajuda | A Ajuda do aluno cita o ciclo para qualquer sexo | Entra em B5 |
| Meus dados | Não explica que o ciclo depende do campo Sexo | Entra em B5 |

## Respostas do Gustavo (29/12) e conferência antes da E1

Respostas, que valem sobre o texto abaixo: **D1** resolvida (a frase já está no aviso, versão `2026-12-29`; falta só conferir o que está
publicado). **D2** a equipe exporta o que o nível permite; a aluna baixa tudo. **D3** o treinador não sabe que ela escolheu Nada, inclusive
na auditoria. **D4** "Só o momento e a fase" leva as datas, com isso escrito na opção. **D5** pode mudar as duas regras de `ciclo_dia`, com
parada de cerca de 1 minuto: o PR fica pronto e o Gustavo escolhe a hora do merge. **D6** sim, 3 dias para cada lado.

Conferido em 29/12 sobre `0db0e4198`:
- A lista "O que existe hoje" continua valendo para a E1. Nas telas e na regra do ciclo nada mudou desde `13e0a7778`.
- Já existe e não precisa refazer: a auditoria da equipe não devolve ligar, desligar nem apagar (parte da D3), e a exportação com o registro
  desligado sai vazia.
- Em produção a chave está desligada (`TREINOS_CICLO_HABILITADO=false`), embora o padrão do código seja ligado: nada é anunciado antes de liberar.
- A Ajuda não descreve a regra da previsão: a E1 não mexe em `conteudo.ts` nem regenera arquivo.
- `docs/ciclo-menstrual.md` dizia que "Mostrar fases" desligado tirava a previsão, mas o app a mantinha. Ficou o comportamento e o texto foi corrigido.

Escolhas da E1 onde o plano não dizia (a confirmar):
- Próximas semanas: a menstruação projetada não vira fase (os dias até a média dela depois da janela ficam neutros). A imagem 3 pinta esses
  dias; o plano não dá a duração. Rever na E5.
- Passou da previsão: saem as fases estimadas de todo o ciclo aberto, também as de dias já passados.
- Data projetada não tem "Dia N". Na voz do treinador, a previsão diz "ela informou" e "Os ciclos dela variam".
- Com previsão e sem fase por duração fora de 21 a 45 dias, nenhuma frase explica (a E3 precisa do motivo no anel).
- "Fase só no Ciclo natural" só fica garantida na E2, quando existir o momento.

### E5, telas do treinador (29/12)

Escolhas onde o plano não dizia (a confirmar):
- Com Tudo, a linha da ficha mostra a previsão **e** os sintomas; na imagem os sintomas tomam o lugar da previsão.
- Os dias projetados da menstruação, depois da janela, seguem sem cor (regra da E1). A imagem 3 os pinta como menstruação.
- Durações só de ciclos registrados; a duração que ela informou não aparece como medida.
- Revisão com "Só o momento e a fase" e data anterior ao momento atual: a linha não aparece, porque o histórico de momentos não veio.

Conferido em captura, 390 e 1280: ficha, folha e pasta no claro e no escuro; editores, revisão, peso e erro só no claro. Areia, contraste alto e aparelho nativo não foram
vistos. Capturas pelo `E2E_CAPTURAS` de `ciclo-do-treinador.spec.ts`.

Depois que a E3 entrar:
- Trocar `ROTULO_DA_SENSACAO` de `dominio/cicloDoTreinador.ts` pelos rótulos de energia, sono e humor de `cicloMenstrual.ts`.
- Prévia "Como a aluna vê" dos Padrões do acompanhamento com o anel novo.
- Gerar de novo a Ajuda do assistente, que as duas entregas mudam.

### Conferência antes da E2 (29/12, sobre `a90e1deef`)

O que o plano diz e o código tinha de diferente:
- A `versao` do aluno subia quando ela ligava o ciclo. A ficha mostra esse número, então a equipe notaria a escolha. As colunas `ciclo_*` saíram da
  versão, e `Aluno` passou a gravar só o que mudou (sem isso, salvar a ficha ao mesmo tempo devolveria o nível antigo).
- `AnonimizacaoService` não precisou mudar: já chama o serviço do ciclo, que agora apaga também `ciclo_momento`.
- O perfil salvo no aparelho não tinha o sexo. Agora guarda `cicloPeloSexo` (se o ciclo existe para ela), que, verdadeiro, equivale a Feminino.
- O tutorial da Ajuda do aluno (passo "Meus dados") citava o ciclo para todos, inclusive com o módulo desligado. Agora seguem a mesma regra dos assuntos.
- As telas da ficha, dos editores e do peso já consultavam o ciclo pela ficha. Só a linha dos Dados evita a consulta com outro sexo; nas outras, a API responde
  `INDISPONIVEL`.

Escolhas da E2 onde o plano não dizia (a confirmar):
- Antes do primeiro momento informado conta como Ciclo natural. Sem isso, "desde hoje" apagaria a previsão de quem revisa.
- "Momento sem ciclo" é qualquer um fora do Ciclo natural. Período antigo, do tempo natural, ainda entra, com a data do fim.
- "Só o momento e a fase" manda início e fim, sem identificador nem hora de gravação.
- A exportação da equipe deixou de trazer a versão e a data do aceite (denunciaria "Nada"). A da aluna traz.
- Opção Nada: "Para ele, fica igual a quem não usa." (imagem), no lugar do texto do plano, que diria ao treinador mais do que a D3 permite.
- Ligar ou revisar com um "desde" antigo diz o momento de agora: os momentos informados daquela data em diante saem.
- Trocar o nível só grava no botão "Salvar o que ele vê": as setas do teclado passam por "Tudo".
- Desligada com menstruação aberta e voltando em outro momento: liga, e o fim pedido na folha é gravado em seguida.
- Baixar e apagar com o ciclo desligado ou com outro sexo no cadastro existem na API; pela tela, ficam para a E3 (com outro sexo a rota hoje volta para a Conta).
- Convite do Início: coluna, rota e `mostrarConvite` prontos; o cartão, o atalho com anel e o aviso de revisão no Início ficam para a E3.
- Voltar a API para antes da E2 ignora os níveis (mostra tudo ou nada). Com a chave desligada em produção não há efeito; depois de liberar, não voltar.

### E3, API e regra (29/12, sobre `84b3caf32`)

Feito: V611, os campos na API, `dominio/registroDoDiaDoCiclo.ts`, `anelDoCiclo`, tipos e rotas. Falta a tela.

**O que para no merge (D5).** A V628 (era V611) refaz dois CHECK de `ciclo_dia`, tabela que já existe: pela regra do
`classificar-migrations.sh` ela é `quebra` (conferir depois do commit; o script só enxerga o que está commitado) e o `atualizar.sh`
da Central (`trocar_slot_da_api`, modo `parar-antes`, lido em `origin/main` no commit `cd26310`) para e remove o slot no ar **antes**
de subir o novo.
- **Para, cerca de 1 minuto:** toda a `/api` do Overtraining, para todas as consultorias: entrar, abrir e salvar qualquer tela, páginas
  públicas que consultam a API (inscrição, vitrine), webhooks recebidos (InfinitePay, Kiwify, Asaas, WhatsApp, Central) e as rotinas
  agendadas. O treino registrado nesse intervalo fica na fila do aparelho e vai depois; o ciclo não tem fila: a tela mostra que não
  salvou e ela tenta de novo. O tempo é quase todo a subida da API, não o `ALTER`.
- **Segue no ar:** o script só mexe no serviço da API do Overtraining; site (arquivos estáticos), banco, Central e Servirea não são
  parados.
- **Se a API nova não ficar saudável** (espera de até 180 s): o Overtraining fica sem API e nada é registrado. A volta é
  `bash deploy/recriar.sh consultoria api`, não o `rollback.sh`. O código anterior roda sobre o banco já migrado (só há coluna nova
  e CHECK mais folgado). Se a E2 for no mesmo deploy, a release registrada é anterior a ela e **ignora os níveis de
  compartilhamento**: só é seguro voltar com a chave do ciclo desligada.
- **Hora e ordem:** quem escolhe a hora do merge é o Gustavo. Se a V541 e a V542 forem no mesmo deploy, entram juntas na parada.
  A Parte H pede juntar aqui, se der, a parada da cópia das lesões.
- **Número:** a V543 virou **V611** no merge com o lote 6 (30/12); V541 e V542 já estão na `main`. Na revisão: fila do dia presa à
  sessão, `CicloMomento` segura o "Desfazer" da importação, faixas do gráfico de peso sem sobreposição e "Meu momento" em lista.

Escolhas onde o plano não dizia (a confirmar):
- Os três sintomas aposentados continuam aceitos pela API (regravar um dia antigo não pode perdê-los). Os dois novos não pedem o
  aceite 2 (só energia, sono e humor, como diz C7).
- "Aviso de revisão uma vez no Início": `avisoDeRevisaoNoInicio` usa a coluna e a rota do convite, sem migration.
- "Começou hoje" some quando hoje já está num período registrado (a API recusaria).
- Janela de previsão fora de 21 a 45 dias: "A estimativa sai da faixa de 21 a 45 dias. Por isso não mostramos a fase."
- A sugestão de início vale para qualquer fluxo, inclusive Escape.
- Início: um cartão do ciclo por vez, no fim dos avisos (revisão no lugar do atalho até ela revisar ou fechar). O convite só some com "Agora não" ou ao ligar.
- Desligada com registros guardados: baixar e apagar ficam na seção Ciclo menstrual da Conta. Com outro sexo no cadastro, a linha neutra "Registros de
  recursos desligados", em Privacidade, só consulta depois do toque. Ela aparece para todo aluno que não é Feminino, porque o `GET /eu` não diz se há registro.
- Com a chave da plataforma desligada a API responde 503 em tudo: não há como baixar nem apagar pela tela.
- As opções de fluxo, cólica, energia e sono usam a `Escolha` segmentada do app (a imagem mostra caixas separadas).
- Três colunas a partir da faixa larga (1600 px de área): anel; registro; calendário e histórico. O resumo entra na E4.
- A `GuardaDeSaida` passou a existir no layout do aluno: o dia que não salvou pergunta antes de sair da tela.

### Publicação da E3, junto com os cuidados (A1) (31/12)

Junção com a `main` e com os cuidados (01/01/2027): a migration do ciclo é a **V628** e a dos cuidados, a **V627** (em 02/01 a `main` já vai até a
V626); 291 migrations. Conferir a `main` na hora do merge: o Flyway roda sem `out-of-order`, então migration menor que ainda não
subiu precisa ir antes ou trocar de número. Uma parada só, na hora de menos uso, depois de ensaio numa cópia do banco e backup
conferido. A chave do ciclo continua desligada.

- **Volta:** corrigir para a frente. Voltar a versão só se a API nova não abrir: volta a imagem anterior da API e a do site; o
  banco fica migrado, sem desfazer migration e sem restaurar backup (há só coluna nova e CHECK mais folgado). Com a anterior no
  ar, o ciclo fica desligado. Com os cuidados no mesmo deploy, seguir também a volta de `docs/planos/cuidados-de-saude.md`.

**Contagem de lesões (só leitura, só números, sem dado de aluno).** Antes da parada:

```sql
SELECT consultoria_id, count(*) AS lesoes FROM lesao_aluno GROUP BY ROLLUP (consultoria_id) ORDER BY consultoria_id NULLS LAST;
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

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| C1 | Momentos | Ciclo natural, Anticoncepcional hormonal, Gestante, Pós-parto, Menopausa, Sem menstruar, Prefiro não dizer; com início e histórico | Gustavo, 24/12 |
| C2 | Fase e previsão | Só no Ciclo natural, sempre em intervalo | Gustavo, 24/12 |
| C3 | Níveis | Nada, Só o momento e a fase, Tudo; o servidor corta os campos | Gustavo, 24/12 |
| C4 | Quem já usa | Para ela continua como está e recebe aviso para revisar; para o treinador conta como Nada até ela escolher (revisto em 02/01/2027) | Gustavo, 24/12 |
| C5 | Estimativa | Continua só no app, em regra pura; a API não calcula fase | Gustavo, 24/12 |
| C6 | Nenhuma opção de nível vem marcada ao ligar | Ela escolhe; o botão só habilita depois | plano |
| C7 | Campos novos (momento, energia, sono, humor) | Só depois do aceite da versão 2 | plano |
| C8 | Marcar período no calendário | Arrastar de lado já troca o mês: o período começa ao segurar o dia (celular) ou arrastar com o mouse (PC) | plano |
| C9 | O Over não lê o ciclo | Nenhuma ferramenta nova; teste garante | plano |
| D1 a D6 | Ver "Respostas do Gustavo (29/12)" | — | Gustavo, 29/12 |

## Regra da previsão (`dominio/cicloMenstrual.ts`, pura, com teste)

Entrada: registros, momentos, duração habitual, "hoje" de Brasília. Limites em constantes com nome. São critérios de exibição, não clínicos.

1. **Ciclo que conta:** diferença entre dois inícios seguidos, de 15 a 90 dias, os dois dentro do mesmo período de Ciclo natural.
   Trocar de momento recomeça a conta. Valem os seis últimos.
2. **Três ciclos ou mais:** `menor` e `maior` são o ciclo mais curto e o mais longo desses. Se a diferença for menor que 2 dias, usa a média com 1 dia
   para cada lado. Nunca sai data única.
3. **Menos de três ciclos:** com a duração habitual informada, usa ela com 3 dias para cada lado e diz "pela duração que você informou".
   Sem ela: "Registre mais ciclos para ver a previsão". (D6)
4. **Previsão:** entre `início + menor` e `início + maior`.
5. **Fases do ciclo atual**, só se `maior − menor` for até 7 dias e os dois ficarem entre 21 e 45:
   - Menstrual: o período registrado (em andamento, até hoje, no máximo 15 dias depois do início).
   - Folicular: do dia seguinte até a véspera da ovulatória.
   - Ovulatória: de `início + menor − 14` a `início + maior − 14`.
   - Lútea: do dia seguinte até `início + menor − 1`.
   - Nos dias da previsão não há fase, só "Previsão da menstruação".
   - Se os dias se cruzarem, a menstruação registrada vence.
6. **Variação de 8 a 14 dias:** mostra o intervalo e o dia do ciclo, sem fase. "Seus ciclos variam. Por isso não mostramos a fase."
7. **Variação acima de 14 dias:** sem previsão. "Seus últimos ciclos variaram de 24 a 52 dias. Ainda não dá para prever."
8. **Passou da previsão:** "A previsão era entre 23 e 25/01", sem fase, sem dizer atraso e sem sugerir motivo.
9. **Sem registro recente:** passados 60 dias do último início, ou `maior + 15` se for mais. Só a previsão e o dia somem.
10. **Ciclo passado (fechado por um início real):** fases pela data real, com ovulatória de 3 dias (de 15 a 13 dias antes do próximo início).
    Fora de 21 a 45 dias, só a menstruação.
11. **Próximas semanas:** o ciclo `n` à frente usa `n × menor` e `n × maior`. A fase aparece enquanto o intervalo somado for de até 7 dias;
    depois, "Sem estimativa".
12. **Outro momento:** sem dia do ciclo, fase ou previsão. Os dias registrados e o histórico continuam à vista.
13. **Quem já usa e ainda não informou o momento:** conta como Ciclo natural até revisar (C4).

Exemplo que vira teste: inícios 01/10, 29/10, 28/11 e 26/12 dão ciclos de 28, 30 e 28 dias. Com a menstruação até 30/12: folicular de
31/12 a 08/01, ovulatória de 09 a 11/01, lútea de 12 a 22/01, previsão entre 23 e 25/01.

Texto fixo perto da previsão: "Estimativa pelos seus registros. Não serve para evitar nem para planejar gravidez."

## Telas da aluna

### Ligar (uma folha)
- Lista com ícones: é opcional; quem pode ver; para quê; dá para desligar e apagar.
- **Meu momento** (7 opções) e "Desde quando" (padrão: hoje).
- Duração habitual, só no Ciclo natural, opcional.
- **O que meu treinador vê**, cada opção com o que inclui:
  - Nada: "Seu treinador vê apenas que o ciclo não é compartilhado."
  - Só o momento e a fase: "O momento, as datas da menstruação, o dia, a fase e a previsão. Sem fluxo, sintomas e observações."
  - Tudo: "Inclui fluxo, sintomas, como você se sentiu, observações e o histórico de momentos."
- Botão "Aceitar e ligar", desabilitado com o motivo enquanto faltar momento ou nível.

### Tela do ciclo (`/aluno/ciclo`)

Celular (360, 390 e 430), uma coluna:
```
‹ Ciclo menstrual                         [engrenagem]
[aviso de revisão, só para quem já usava]
        ( anel: Dia 9 · Folicular, estimativa )
   Próxima menstruação entre 23 e 25/01
   [ Começou hoje ]     Outra data
   texto do treinador para a fase, se houver
Hoje, 03/01                               Salvo · Desfazer
   Fluxo    [ ] [ ] [ ] [ ]     Cólica  [ ] [ ] [ ] [ ]
   Energia  [ ] [ ] [ ]         Sono    [ ] [ ] [ ]
   Humor    [ ] [ ] [ ] [ ] [ ]
   Sintomas [ ícones com nome, quebram linha ]
   Observação
‹ janeiro 2027 ›    calendário e legenda
Resumo              duração, barras, sintomas por fase
```

Computador, pela faixa da área de conteúdo (`useFaixaDaTela`, `ColunasMedidas`), sem teto de largura:
- 1280 e 1366: duas colunas. Esquerda: anel e registro do dia. Direita: calendário e resumo.
- 1920, 2560 e 3440: três colunas: anel e registro, calendário e histórico, resumo. O espaço extra vai por proporção, sem faixa vazia.

Peças:
- **Anel** (`ui/AnelDoCiclo`, novo): arcos das fases com `corDaFase`, a janela da previsão tracejada e o dia no centro, em texto de verdade. O
  `AnelProgresso` só faz uma volta de uma cor; por isso a peça nova. Sem previsão, só o trilho e "Dia 9".
- **Botão principal:** "Começou hoje"; com período aberto, "Terminou hoje"; aberto há mais de 15 dias, "Informar quando terminou".
- **Registro do dia:** ícone com nome embaixo, alvo de 44, um toque marca e outro desmarca. Tocar num dia do calendário troca o dia desse bloco, com
  "Voltar para hoje".
- **Salvar sozinho:** um envio por vez por dia, sempre com o último estado. "Salvando", "Salvo" ou "Não salvou. Tentar de novo". Desfazer
  volta ao estado anterior do dia. Dia sem nada marcado é apagado.
- **Fluxo sem período aberto:** sugestão em linha, "Sua menstruação começou neste dia? Marcar". Nunca grava sozinho.
- **Calendário:** usa `ui/MesEmGrade` (já desliza, tem setas e teclado) no lugar da grade própria.
  - Menstruação cheia, previsão tracejada, ponto nos dias com registro; legenda em texto.
  - Segurar e arrastar (ou mouse) marca início e fim e pede "Salvar período". O mesmo por toque: botão "Marcar período", primeiro dia, último dia.
  - Dia futuro desabilitado, com o motivo no rótulo.
- **Resumo:** duração média e variação, últimos seis ciclos em `ui/GraficoBarras`, cinco sintomas mais marcados por fase, só como contagem
  ("Cólica: 6 dias"). Com menos de três ciclos: "Registre mais ciclos para ver".
- **Sintomas:** entram Ondas de calor e Suor noturno. Cansaço, Alteração do sono e Alteração de humor saem da escolha (viraram Energia, Sono e
  Humor), mas continuam legíveis nos dias antigos.

Nos outros momentos:
- No lugar do anel, "Gestante · desde 10/10/2026" e "Mudar momento". Sem contar semanas.
- Registro do dia, calendário dos dias registrados e resumo dos sintomas sem fase. O fluxo continua disponível.
- Trocar de momento com menstruação aberta pede a data do fim antes.

### Configurações (folha)
Meu momento e histórico · Duração habitual · Mostrar fases · Lembrete diário · O que meu treinador vê · Baixar meus registros ·
Desligar · Apagar tudo (as duas últimas com confirmação na tela).

O lembrete usa a rota e o texto de hoje. No navegador: "O lembrete chega no aplicativo do celular."

### Estados
| Estado | O que aparece |
| --- | --- |
| Carregando | Esqueleto do anel e do registro |
| Sem internet | "Precisa de conexão." Nada é guardado no aparelho nem entra na fila |
| Erro de leitura | Mensagem com "Tentar de novo" |
| Erro ao salvar | O dia fica como ela marcou, com "Não salvou. Tentar de novo" |
| Ligado sem registro | "Quando começou sua última menstruação?" com a data |
| Módulo desligado (503) ou sexo diferente | A rota volta para a Conta, sem consulta e sem mensagem |

### Início
- Quem ligou: atalho com anel pequeno, dia e fase (ou o momento). Abre a tela. Some sem internet.
- Quem não ligou: convite "Acompanhe seu ciclo. É opcional e você decide o que o treinador vê.", com "Conhecer" e "Agora não".
  "Agora não" vale em todos os aparelhos e não volta.

## Telas do treinador (só leitura)

| Onde | Nada, ou não ligou | Só o momento e a fase | Tudo |
| --- | --- | --- | --- |
| Ficha, linha "Ciclo menstrual" | "A aluna não compartilha o ciclo" | Momento, dia, fase e previsão | + sintomas dos últimos 7 dias |
| Folha "Ver ciclo" | não abre | Calendário com menstruação, previsão e fases | + dias, observações, resumo e histórico de momentos |
| Editores de treino e dieta, e pasta | nada | Faixa das próximas 6 semanas | igual |
| Gráfico de peso | nada | Fases atrás da linha, com o interruptor de hoje | igual |
| Revisão da atualização | nada | Fase na data | + contagem de sintomas do período |

- **Folha no celular:** uma coluna, resumo primeiro. **No PC:** resumo e dia à esquerda, calendário à direita.
- **Faixa nos editores:** uma linha fina, recolhível, título "Ciclo nas próximas semanas (estimativa)". Tocar na fase abre o texto que o próprio treinador
  escreveu. Nenhum botão muda o plano. Em outro momento, só "Momento informado: Gestante".
- Campo não liberado não aparece como vazio: em "Só o momento e a fase", nada de "Nenhum sintoma registrado".
- "Momento não informado" para "Prefiro não dizer" e para quem ainda não revisou.
- Textos das fases continuam em Padrões do acompanhamento. A prévia "Como a aluna vê" passa a usar o cartão novo.
- Sem `ALUNO_SENSIVEL_LER`: nada aparece e a API recusa, como hoje.
- PDF, relatório e "Ver como o aluno" continuam sem ciclo.

## Só para mulheres (B5)
- Masculino, Outro ou não informado: nada na ficha, nos editores, no Início, na Conta ou na Ajuda do aluno. O app nem consulta o ciclo quando o perfil diz
  outro sexo; o servidor continua decidindo.
- Sexo não informado: em Meus dados, sob o campo Sexo, "Alguns recursos, como o ciclo menstrual, dependem deste campo."
- Sexo trocado depois: desliga na mesma transação, zera o nível e desliga o lembrete. Os registros ficam invisíveis; ela ainda pode apagar ou baixar. Se
  voltar a Feminino, liga de novo com novo aceite.
- A Ajuda e os Padrões do treinador continuam citando o recurso: são da consultoria, não de um aluno.

## Dados

Número das migrations: provisório, definido no merge. Toda tabela com `consultoria_id` e `@TenantId`; consulta nativa filtra consultoria e aluno.

**E2, só aditiva**
- `aluno`: `ciclo_compartilhamento varchar(20)`, `ciclo_consentimento_em timestamptz`, `ciclo_convite_dispensado_em timestamptz`, todas nulas. Sem CHECK,
  porque a tabela já existe; o valor é conferido no serviço (`NADA`, `MOMENTO_E_FASE`, `TUDO`).
- `ciclo_momento` (nova): `id uuid`, `consultoria_id`, `aluno_id`, `tipo varchar(30)` com CHECK dos sete, `inicio date`, `criado_em`, `alterado_em`. Único
  por `(aluno_id, inicio)`. O fim de um momento é o início do seguinte, sem coluna.
- Nível nulo: vale `TUDO` só para quem está ligada com o consentimento 1; em qualquer outro caso, `NADA`. Dispensa `UPDATE` na migration e falha para o
  lado fechado.

**E3, muda CHECK (D5)**
- `ciclo_dia`: `energia` (`BAIXA`, `MEDIA`, `ALTA`), `sono` (`RUIM`, `REGULAR`, `BOM`), `humor` (`BEM`, `ESTAVEL`, `PARA_BAIXO`, `IRRITADA`, `ANSIOSA`).
- Refazer `ck_ciclo_dia_preenchido` (dia só com energia é válido) e `ck_ciclo_dia_sintomas` (dois sintomas novos).

**Privacidade**
- **Exportação:** a seção `cicloMenstrual` ganha momentos, nível, versão e data do aceite, energia, sono e humor. A que a equipe baixa segue o nível; a da
  própria aluna sai completa (D2).
- **Anonimização e excluir conta:** apagam `ciclo_registro`, `ciclo_dia` e `ciclo_momento` e limpam as colunas `ciclo_*` do aluno.
- **Apagar tudo:** o mesmo, vale com qualquer sexo e desliga. O convite não volta.
- **Desligar:** mantém os registros, zera o nível e desliga o lembrete.
- Nada do ciclo em log, URL (só ids e datas, como hoje), push, auditoria com conteúdo ou mensagem de erro.

## Rotas

Todas com `@ExigeCiclo` e `@PreAuthorize`. As da aluna usam sempre o aluno da sessão (`hasRole('ALUNO')`).

| Rota | Mudança |
| --- | --- |
| `GET /aluno/ciclo` | + momento, momentos, nível, versão aceita, `revisaoPendente`, `mostrarConvite` |
| `POST /aluno/ciclo/ativar` | Pede versão 2, momento e nível. Já ligada com a versão 1: serve de revisão, sem perder nada |
| `PUT /aluno/ciclo/compartilhamento` | Nova. Reduzir o nível funciona mesmo sem aceitar a versão 2 |
| `POST`, `PUT` e `DELETE /aluno/ciclo/momentos[/{id}]` | Novas. Id do cliente e reenvio sem duplicar; o único momento não pode ser apagado |
| `POST /aluno/ciclo/convite/dispensar` | Nova, idempotente |
| `GET /aluno/ciclo/exportacao` | Nova, sem cache, com qualquer sexo |
| `PUT /aluno/ciclo/dias/{data}` | + energia, sono e humor (E3) |
| `POST` e `PUT /aluno/ciclo/registros` | Recusa início dentro de um momento sem ciclo |
| `GET /alunos/{id}/ciclo` | Continua com `ALUNO_LER` e `ALUNO_SENSIVEL_LER`; resposta cortada pelo nível |

Erros: id de outra aluna ou de outra consultoria, 404; versão antiga, 409 `CICLO_CONSENTIMENTO_DESATUALIZADO`; sexo diferente, 409
`CICLO_INDISPONIVEL`; trocar de momento com menstruação aberta, 409 `CICLO_EM_ANDAMENTO`.

### Corte no servidor (`GET /alunos/{id}/ciclo`)

| Campo | Sexo diferente | Nada, ou não ligou | Só o momento e a fase | Tudo |
| --- | --- | --- | --- | --- |
| `situacao` | `INDISPONIVEL` | `NAO_COMPARTILHA` | `COMPARTILHA` | `COMPARTILHA` |
| Momento atual e início | — | — | sim | sim |
| Início e fim da menstruação | — | — | só do período natural atual | 24 meses |
| Duração habitual, mostrar fases | — | — | sim | sim |
| Dias (fluxo, cólica, sintomas, energia, sono, humor, observação) | — | — | **não vai** | 24 meses |
| Histórico de momentos | — | — | **não vai** | sim |

- O corte fica num lugar só do serviço, com um DTO por nível: o campo não existe na resposta, em vez de ir nulo.
- Fora do Ciclo natural, "Só o momento e a fase" vai sem datas de menstruação.
- "Mostrar fases" desligado vale também para o treinador, como hoje.

## Consentimento, versão 2

Texto, em lista com ícones:
- "É opcional. Só você liga, registra e apaga."
- "Guardamos o seu momento, as datas, o fluxo, os sintomas, como você se sentiu e as suas observações."
- "Você escolhe o que o seu treinador e a equipe com acesso a dados sensíveis veem. Pode trocar quando quiser."
- "Serve para acompanhar o seu treino e a sua dieta. O app não faz diagnóstico e não muda o seu plano sozinho."
- "Fase e previsão são estimativas. Não servem para evitar nem para planejar gravidez."
- "Você pode desligar e apagar tudo quando quiser."

Quem já usa (versão 1):
- Continua com os registros, a tela e o nível Tudo. Nada é desligado nem apagado.
- Vê no topo da tela: "Agora você escolhe o que o seu treinador vê." com "Revisar". O aviso também aparece uma vez no Início.
- Revisar abre a folha de ligar, já com a duração dela. O nível atual é mostrado como "Hoje: Tudo", sem opção marcada.
- Enquanto não revisar, momento, energia, sono e humor não aparecem e a API os recusa. Reduzir o nível é sempre possível.

Quem estava desligada e quer voltar: aceita a versão 2 do zero.

## Lembrete
Sem mudança na API. Texto fixo "Lembrete: registre seu dia no app"; nada no título, no tipo, nos dados ou no log diz do que é. Vale em
qualquer momento. O interruptor aparece também em Configurações do ciclo, com a mesma preferência. Não há aviso de previsão.

## Ligação com os cuidados de saúde (E6, opcional)
- Ao escolher Gestante ou Pós-parto, depois de salvar: "Quer informar também nos cuidados de saúde?" com "Informar" e "Agora não".
- Diz antes: "Seu treinador vai ver esse cuidado, mesmo que você não compartilhe o ciclo."
- "Informar" cria o cuidado "gestação e pós-parto" pela rota da frente A, como Informado pela aluna. O módulo do ciclo não importa nada dela.
- Sem vínculo entre as tabelas: mudar de momento ou apagar o ciclo não mexe no cuidado, e a tela diz isso.
- E1 a E5 vão ao ar sem a pergunta. A E6 só começa com o cadastro da frente A na `main`.

## Aviso de privacidade

Conferido em `origin/publicacao-aviso` (`c90e42f5a`): `docs/planos/aviso-privacidade-24-12.md` e o texto que vai ao ar,
`termos/aviso-de-privacidade.md`, versão `2026-12-24`, ainda fora da `main`.

| Assunto | Cobre? |
| --- | --- |
| Momento, gestação, pós-parto, menopausa, anticoncepcional, sem menstruar | Sim |
| O que o treinador vê | Em parte: diz que ele vê tudo. Não fala da escolha |
| Energia, sono e humor | Não |
| Cuidado de saúde criado a partir do momento | Não |
| Assistente de IA | A lista do que ele consulta não inclui o ciclo, mas não diz que fica de fora |

Frase para **trocar** o item "Ciclo menstrual (opcional)" antes de a versão sair. É verdadeira hoje e depois desta frente, então ninguém aceita de novo:

> **Ciclo menstrual (opcional):** só a própria aluna liga o acompanhamento, registra e apaga. Podemos tratar o seu momento (ciclo natural,
> anticoncepcional hormonal, gestação, pós-parto, menopausa ou sem menstruar), as datas da menstruação, o fluxo, os sintomas, como você se sentiu
> (energia, sono e humor) e as suas observações. São dados sensíveis. Com eles, o aplicativo estima a fase e a próxima menstruação; isso não é
> diagnóstico. O treinador e a equipe com acesso a dados sensíveis podem ver esses dados. Quando o aplicativo oferecer a escolha "O que meu treinador
> vê", eles verão só o que você liberar: nada, só o momento e a fase (com as datas da menstruação), ou tudo. Os registros do ciclo não são consultados
> pelo assistente de inteligência artificial. Se você aceitar, a gestação ou o pós-parto também entra nos seus cuidados de saúde e segue as regras
> deles. Você pode desligar e apagar quando quiser.

### E4, resumo e autorização (02/01/2027)

Escolhas onde o plano não dizia (a confirmar):
- **A autorização do resumo é o nível "Tudo"** que ela já escolhe (dela, separada de ligar, revogável na engrenagem), agora com data (V640).
  Não há uma segunda chave só para o resumo: com Tudo o treinador já recebe os dias de onde ele sai. A data só ela vê (D3).
- Nível sem data de escolha conta como Nada para a equipe, na ficha e na exportação (decidido em 02/01, revê a C4): quem ligou antes não
  aparece até escolher, e a tela pede a escolha.
- Contagem por fase só nos ciclos fechados que entram nas barras; o ciclo aberto fica de fora.
- Sintomas e cólica (as três intensidades juntas); fluxo, energia, sono e humor não contam. Até cinco por fase.
- Fora do Ciclo natural, os sintomas desde o início do momento atual.
- Com "Mostrar fases" desligado, a contagem sai sem fase.
- O treinador, com menos de três ciclos, deixa de ver a duração de um ou dois (antes, na E5, aparecia).
- Barras desenhadas com `View`: `ui/GraficoBarras` é o gráfico do Financeiro (recebido e previsto).
- Nas três colunas o resumo fica sob o anel.
- A novidade do treinador sai publicada (a chave é ligada logo depois do deploy); a da aluna fica em rascunho, sem tela que a mostre.
- O item do ciclo entrou no PDF do treinador; no da aluna não, porque o arquivo é o mesmo para todos (B5).

### Roteiro de teste com consultoria fictícia

Ambiente local (`docker compose up -d --build`, `TREINOS_CICLO_HABILITADO=true` só no `.env` local). Dados inventados.

1. Crie a consultoria "Consultoria Teste Aurora" e duas alunas fictícias, Ana e Bia, com sexo Feminino e acesso ao app.
2. Crie dois membros: um com ver aluno **sem** dado sensível; outro com dado sensível e "só os próprios alunos", responsável só pela Bia.
3. Como Ana: ligue o ciclo escolhendo **Nada**. Em "Registrar outra data", crie menstruações de 5 dias com início há 104, 76, 46 e 18 dias.
   Marque cólica e um sintoma em três dias dentro desses períodos. Confira o Resumo: três ciclos, 29 dias, de 28 a 30.
4. Como treinador: ficha da Ana diz "A aluna não compartilha o ciclo", igual à da Bia, que não ligou. Confira também a pasta, os editores, o
   arquivo de "Exportar dados" e a Auditoria: nada do ciclo.
5. Como Ana: engrenagem, escolha **Só o momento e a fase** e salve. Como treinador: "Ver ciclo" abre sem Resumo, sem dias e sem sintomas.
6. Como Ana: escolha **Tudo**. A folha mostra "Escolhido em" com a data de hoje. Como treinador: o Resumo aparece igual ao dela; a data não.
7. Como o membro sem dado sensível: nada do ciclo na ficha. Como o membro travado: a ficha da Ana não abre (404).
8. Como Ana: volte para **Nada**. Como treinador, reabra a ficha: a frase do passo 4 volta.
9. Como Ana: escolha **Tudo** e desligue, sem apagar. Como treinador: a ficha e o arquivo de "Exportar dados" ficam como antes de ela
   ligar. O arquivo que ela baixa continua completo.
10. Como Ana: apague tudo. Nada sobra para ela nem para o treinador.

Os passos pela API estão em `CicloRoteiroIntegrationTest`. Com a chave desligada, o arquivo da equipe sai sem a seção do ciclo.

## Passos

Uma branch por entrega, cada uma completa. Ordem: E1, E2, E3; depois E4 e E5 em paralelo; E6 quando a frente A permitir.

- [x] 0. Aviso: a frase já está em `api/src/main/resources/termos/aviso-de-privacidade.md` (versão `2026-12-29`); falta conferir o publicado.
- [x] E1. **Previsão em intervalo** (branch `ciclo-e1`) nas telas de hoje da aluna e do treinador, sem migration — commit/run: — (no worktree, aguarda o lote)
  - Executor: `executor`. Arquivos: `dominio/cicloMenstrual.ts`, `CalendarioDoCiclo`, `FaixaDoCiclo`, `CicloNaFicha`, `ciclo.tsx`.
  - Jest: exemplo acima; ciclos iguais; irregulares de 8 a 14 dias e acima de 14; um e dois ciclos, com e sem duração habitual; ciclo longo de 60 dias;
    passou da previsão; sem registro recente; projeção de três ciclos; virada de ano.
  - E2e: `ciclo-menstrual.spec.ts`, previsão em intervalo e faixa.
- [x] E2. **Momento, privacidade e consentimento 2** (branch `ciclo-e2`): migration, rotas, corte, folha de ligar, revisão, configurações, textos da ficha e
  B5 — commit/run: — (no worktree, aguarda a revisão de segurança e o lote; migrations V541 e V542 provisórias)
  - Executor: `executor` (API e regra), depois `executor-front` (folhas). Revisão de segurança separada antes do lote.
  - API: os três níveis campo a campo no JSON; não ligou igual a Nada; os sete momentos; nível nulo com versão 1 e sem versão; versão antiga
    recusada; reduzir sem aceitar; sexo trocado e destrocado; sem permissão, 403; outra consultoria e outra aluna, 404; reenvio sem duplicar;
    exportação da equipe por nível e da aluna completa; anonimização, excluir conta e apagar tudo sem sobra; auditoria e log sem conteúdo; o Over sem ferramenta
    que leia o ciclo; lembrete em cada momento e desligado junto.
  - Jest: fase só no Ciclo natural; troca de momento reinicia a conta; sem momento informado.
  - E2e: ligar escolhendo nível; quem já usa vê o aviso e nada muda; masculino, Outro e não informado sem nada do ciclo; Meus dados explica.
- [x] E3. **Tela da aluna** (`ciclo-e3`): anel, registro do dia, calendário, Início e convite; migration de `ciclo_dia`. API e regra em 9f0ad63ba (migration hoje V628); tela pronta no worktree, aguarda o lote — commit/run: —
  - Executor: `executor` (migration, campos e regra de salvar), depois `executor-front`.
  - Jest: fila de salvar (um por vez, vale o último), Desfazer, dia vazio apaga, seleção do período.
  - API: dia só com energia; valores inválidos; sintomas antigos legíveis; aceite da versão 2 exigido.
  - E2e: "Começou hoje" e "Terminou hoje"; marcar, "Salvo", Desfazer; falha e nova tentativa; arrastar o período e o caminho sem arrastar; dia futuro; cada momento
    sem fase; teclado; convite dispensado não volta; nada do ciclo no armazenamento do navegador; oito larguras, claro e escuro.
- [ ] E4. **Resumo** (branch `ciclo-e4-25`): duração, barras e sintomas por fase, para ela e, com Tudo, para o treinador; data da escolha (V640). Código pronto no worktree, sem commit; falta verificar — commit/run: —
  - Executor: `executor` (contagem), depois `executor-front`. Jest: menos de três ciclos, fase sem registro, momento sem fase. E2e: vazio e cheio.
  - Rodado em 02/01/2027, antes de "sem data conta como Nada": jest ligado (297 suítes, 3098 testes) e cinco classes Java (Ciclo*, OverNaoLe, PapeisBanco).
  - Depois da mudança: `tsc`, eslint dos arquivos mexidos, jest de novidades e ajuda e `mvn test-compile`.
  - Pendente, para a CI (`pesado.sh` saída 75): as classes Java `Ciclo*`, `FlywayMigrationIntegrationTest`, `ArquiteturaTest`, `PrivacidadeIntegrationTest`, `FerramentasDeAjudaTest` e `TravaDosAlunosPropriosCoberturaTest`, os e2e do ciclo, as capturas em 390 e 1366, o roteiro acima e a revisão independente.
- [x] E5. **Treinador** (branch `ciclo-e5`): ficha, folha, faixa das próximas semanas, gráfico e revisão, sem mudança no servidor — commit/run: — (no worktree, aguarda o lote)
  - Executor: `executor-front`. Jest: textos por nível. E2e: cada nível em cada lugar da tabela; sem permissão; o plano não muda ao tocar na faixa.
- [ ] E6. **Ligação com os cuidados** (`ciclo-e6-cuidados`), depois do cadastro da frente A — commit/run: —
  - Executor: `executor`. API: só cria com o sim; recusar não cria; apagar o ciclo não apaga o cuidado. E2e: as duas respostas.

Entre a E2 e a E5 a ficha já mostra o texto certo por nível, na linha e na folha de hoje. Nenhuma tela anuncia o que ainda não existe.

Em toda entrega: Ajuda (`conteudo.ts` e o arquivo gerado do assistente), `docs/ciclo-menstrual.md`, o item Ciclo menstrual de
`docs/regras/api-aluno-ficha-e-dados.md`, contagem de migrations e tipos do app.

### Testes que mudam porque a regra mudou (dizer no PR)
- `cicloMenstrual.test.ts`: "ciclo regular de 28 dias", "ciclo de 35 dias" e "ciclo curto inválido" (ovulatória vira janela, menos de três ciclos), "conta sintomas
  do período e a previsão" (data única vira intervalo) e a faixa do período.
- `ciclo-menstrual.spec.ts`: ligar (momento e nível), registro do dia (sem folha nem "Salvar"), calendário e faixa da pasta.
- `CicloMenstrualIntegrationTest`: ativar com a versão 2, resposta do treinador e exportação.
- Continuam iguais: dono do registro, sobreposição, "hoje" de Brasília, limite de 15 dias, módulo desligado e sexo.

## Fora do escopo
- Aviso de menstruação prevista, janela fértil, contagem de semanas de gestação e qualquer sugestão de treino ou dieta por fase.
- Gráfico que relacione ciclo com carga, volume ou rendimento.
- Importar de outros aplicativos e registrar sem internet.
- Dar o ciclo ao Over. Se um dia for pedido, muda o aviso de privacidade.

## O que ficou para trás
- Entrada desta frente em `docs/planos/README.md` (o coordenador inclui, junto com a da frente A).

## Decisões para o Gustavo

| # | Pergunta | Recomendação | Alternativa |
| --- | --- | --- | --- |
| D1 | A frase do aviso acima entra na versão que está saindo? | **Sim, agora.** Evita um segundo aceite de todos os alunos | Publicar como está e pedir novo aceite na E2 |
| D2 | A exportação que a equipe baixa leva o ciclo? | **Só o que o nível permite.** A aluna baixa o arquivo completo em "Baixar meus registros" | A equipe exporta tudo, com aviso para a aluna |
| D3 | O treinador pode saber que ela usa o ciclo e escolheu Nada? | **Não.** O mesmo texto para "Nada" e para "não ligou", e ligar ou desligar deixa de aparecer na auditoria da equipe; a prova do aceite (versão e data) fica no cadastro dela | Textos diferentes, auditoria como hoje |
| D4 | "Só o momento e a fase" manda ao treinador as datas da menstruação? | **Sim, com isso escrito na opção.** O app precisa delas para estimar, e o dia do ciclo já as revela | Calcular a fase no servidor e mandar só o resultado: outra regra para manter e contra "estimativa no app" |
| D5 | Energia, sono e humor pedem mudar duas regras da tabela `ciclo_dia`. Pode? | **Sim, fora do horário de uso.** A tabela fica única e limpa, mas o deploy para a API por cerca de 1 minuto e foge do "só aditiva" | Tabela auxiliar só para os três: sem parada, com o dia dividido em duas tabelas |
| D6 | Com menos de três ciclos, mostrar previsão pela duração que ela informou? | **Sim, com 3 dias para cada lado e a origem escrita** | Não mostrar previsão até o terceiro ciclo |
