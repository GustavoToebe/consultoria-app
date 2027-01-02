# Ciclo menstrual

O acompanhamento é opcional e só existe quando o sexo do cadastro é Feminino. Só a aluna liga e grava; a titular apaga os próprios dados com qualquer sexo, mesmo depois de o sexo mudar. O treinador lê, se tiver acesso a dados sensíveis.

A API guarda o momento, as datas, fluxo, cólica, sintomas, energia, sono, humor e observação. Ela não calcula fase, não avisa e não muda treino nem dieta.

## Momento e o que o treinador vê

**Momento:** Ciclo natural, Anticoncepcional hormonal, Gestante, Pós-parto, Menopausa, Sem menstruar ou Prefiro não dizer, com a data de início. O fim é o início do seguinte. Dia do ciclo, fase e previsão existem **só no Ciclo natural**. Quem ainda não informou, e as datas antes do primeiro momento informado, contam como Ciclo natural.

**O que o treinador vê** (ela escolhe ao ligar, sem opção marcada, e troca quando quiser; o corte é da API):

| | Nada, ou não ligou | Só o momento e a fase | Tudo |
| --- | --- | --- | --- |
| Momento atual, duração habitual, mostrar fases | não | sim | sim |
| Início e fim da menstruação | não | só do período natural em curso | 24 meses |
| Fluxo, cólica, sintomas, energia, sono, humor, observação | não | não | 24 meses |
| Resumo dos ciclos | não | não | sim |
| Histórico de momentos | não | não | sim |

**A autorização é o nível, com data** (`aluno.ciclo_compartilhamento_em`, V640): grava quando ela escolhe um nível diferente do que valia; repetir o mesmo não muda; desligar, trocar o sexo, apagar tudo e anonimizar limpam. Só a aluna lê (tela e exportação dela); a equipe nunca recebe a data. **Sem a data, para a equipe vale Nada**, em toda leitura: quem ligou antes só aparece depois de escolher de novo, e `GET /aluno/ciclo` responde Nada com `revisaoPendente`. Reduzir vale na leitura seguinte.

O treinador não sabe que ela escolheu Nada: a ficha diz "A aluna não compartilha o ciclo" para as duas. A exportação que a equipe baixa segue o mesmo corte; a aluna baixa tudo em "Baixar meus registros".

**Consentimento, versão 2** (`TEXTO_DO_CONSENTIMENTO` no app, `CicloMenstrual.VERSAO_CONSENTIMENTO` na API): quem ligou com a versão 1 mantém os registros e a tela, vê o aviso para revisar, e o treinador não vê nada até ela escolher. Até revisar, não amplia o nível nem registra energia, sono ou humor. O aviso de revisão aparece uma vez no Início.

## Registro do dia (E3)

- **Campos:** fluxo (o valor `SANGRAMENTO_LEVE` aparece como "Escape"), cólica, energia (baixa, média, alta), sono (ruim, regular, bom), humor (bem, estável, para baixo, irritada, ansiosa), sintomas e observação. Ondas de calor e Suor noturno entraram. Cansaço, Alteração do sono e Alteração de humor saíram da escolha, continuam legíveis nos dias antigos e a API os aceita, para regravar o dia sem perdê-los.
- **Gravação:** `PUT /aluno/ciclo/dias` (a data vai no corpo, nunca no endereço, para não cair em log) substitui o dia inteiro; apagar é `POST /aluno/ciclo/dias/apagar`. Dia sem nada marcado é apagado.
- **Regra no app** (`dominio/registroDoDiaDoCiclo.ts`): um envio por vez por dia, sempre com o último estado; Desfazer volta um passo; o botão principal, a sugestão de início e as recusas do "Salvar período". A tela mostra Salvando, Salvo com Desfazer, ou "Não salvou." com "Tentar de novo"; sair com um dia que não salvou pergunta antes, e nada fica no aparelho. A observação vai ao sair do campo.
- **Calendário:** tocar num dia troca o dia do registro. "Marcar período" grava uma menstruação já terminada, por toque (primeiro e último dia) ou arrastando (mouse direto; dedo depois de segurar 300 ms).
- **Início:** um cartão do ciclo por vez: convite ("Agora não" vale em todos os aparelhos), revisão do que o treinador vê (uma vez) ou o atalho com o dia, a fase e a previsão. Só com internet.
- **Baixar e apagar com o acompanhamento desligado:** na seção Ciclo menstrual da Conta. Com outro sexo no cadastro, na linha "Registros de recursos desligados" da Privacidade, que só consulta depois do toque.

## Resumo (E4)

Regra pura em `app/src/dominio/resumoDoCiclo.ts`, desenho em `ui/ResumoDoCiclo.tsx`, o mesmo para a aluna e para o treinador com Tudo. Sem rota nova: sai dos registros e dos dias que a resposta já traz.

- Só a partir de **três ciclos que contam** no período de Ciclo natural em curso; antes, "Registre mais ciclos para ver".
- Duração média do ciclo (e do menor ao maior) e da menstruação, e uma barra por ciclo, os seis últimos.
- Os cinco mais marcados em cada fase, só a contagem de dias: sintomas e cólica (as três intensidades numa linha). Fluxo, energia, sono e humor não entram. Conta só os ciclos fechados; fase sem registro não aparece.
- Fora do Ciclo natural: só os sintomas desde o início do momento, sem fase e sem duração. Com "Mostrar fases" desligado, a contagem sai sem fase.

## Estimativa, só no app

Arquivo `app/src/dominio/cicloMenstrual.ts`. Sem dado, a tela mostra "—".

Os limites são critérios de exibição, não clínicos. Nunca sai data única.

1. **Ciclo que conta:** de 15 a 90 dias entre dois inícios seguidos, os dois no mesmo período de Ciclo natural (trocar de momento recomeça a conta; o ciclo interrompido pela troca não se projeta). Valem os seis últimos.
2. **Intervalo:** com três ciclos ou mais, do mais curto ao mais longo (diferença menor que 2 dias: a média com um dia para cada lado). Com menos de três, a duração habitual (21 a 45) com três dias para cada lado, "pela duração que você informou"; sem ela, "Registre mais ciclos para ver a previsão".
3. **Previsão:** entre `início + menor` e `início + maior`. Esses dias não têm fase, só "Previsão da menstruação". Variação acima de 14 dias: sem previsão.
4. **Menstrual:** o período registrado; em andamento, até hoje e no máximo 15 dias depois do início (a API recusa fim além disso; passado o limite, o botão "terminou hoje" vira "Informar quando terminou" e abre a edição do período). A registrada vence qualquer estimativa.
5. **Fases do ciclo atual**, só se `maior − menor` for até 7 dias e os dois ficarem entre 21 e 45: folicular até a véspera da ovulatória; ovulatória de `início + menor − 14` a `início + maior − 14`; lútea até `início + menor − 1`. Variação de 8 a 14 dias: previsão e dia do ciclo, sem fase.
6. **Ciclo passado** (fechado por um início real): pela data real, com ovulatória de 15 a 13 dias antes do próximo início. Fora de 21 a 45 dias, só a menstrual.
7. **Próximas semanas:** o ciclo `n` à frente usa `n × menor` e `n × maior` e aparece enquanto `n × (maior − menor)` for até 7 dias. A menstruação projetada não vira fase: os dias até a média dela depois da janela ficam sem fase, e sem média não há folicular projetada. Data projetada não tem "Dia N".
8. **Passou da previsão:** "A previsão era entre 23 e 25/01", sem fase estimada no ciclo aberto e sem projetar o seguinte. O app não diz atraso nem sugere motivo.
9. **Sem registro recente:** passados 60 dias do último início, ou `maior + 15` se for mais: "Sem registro recente". A previsão e o "Dia N" somem; ciclos já fechados mantêm as fases.
10. Com "Mostrar fases estimadas" desligado, saem as fases estimadas; ficam a menstruação registrada, o dia do ciclo e a previsão.
11. **Anel** (`anelDoCiclo`): do último início ao fim da janela da previsão; sem previsão, só o trilho. Sem fase hoje, diz o motivo em uma frase. Fora do Ciclo natural não há anel.

Exemplo: inícios em 01/10, 29/10, 28/11 e 26/12 (ciclos de 28, 30 e 28 dias), menstruação até 30/12. Folicular de 31/12 a 08/01, ovulatória de 09 a 11/01, lútea de 12 a 22/01 e previsão entre 23 e 25/01.

## Onde o treinador vê

Textos e regras por nível em `app/src/dominio/cicloDoTreinador.ts`. Campo que não veio na resposta não vira texto, nem de vazio.

- **Ficha, Dados do aluno:** dia, fase, momento e previsão; com Tudo, os sintomas dos últimos 7 dias. Falha do servidor diz isso, com "Tentar de novo".
- **"Ver ciclo":** calendário e menstruações; com Tudo, também o resumo (a duração que ela informou não entra), o dia tocado e os momentos.
- **Pasta e editores de treino e dieta, "Ciclo nas próximas semanas":** 42 dias a partir de hoje, qualquer que seja o período do plano. Tocar numa fase mostra
  as datas e o texto da consultoria; nada muda no plano. Em outro momento, só o momento informado.
- **Peso:** o interruptor das fases só aparece com menstruação registrada na resposta.
- **Revisão da atualização:** a leitura na data do envio; com Tudo, os sintomas no período da pasta. Com o nível menor, data anterior ao momento atual não tem leitura.

## O que fica de fora

Não há lembrete nem notificação da menstruação prevista (existe só o lembrete diário genérico de registro, opt-in: `docs/planos/lembrete-diario-do-ciclo.md`). O treinador não registra data nem sintoma. O resumo só conta dias por fase: não há gráfico que relacione sintoma com carga ou rendimento nem interpretação. Nada do ciclo fica no aparelho. O app não ajusta treino nem dieta por fase.
