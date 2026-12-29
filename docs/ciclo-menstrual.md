# Ciclo menstrual

O acompanhamento é opcional e só existe quando o sexo do cadastro é Feminino. Só a aluna liga e grava; a titular apaga os próprios dados com qualquer sexo, mesmo depois de o sexo mudar. O treinador lê, se tiver acesso a dados sensíveis.

A API guarda datas, fluxo, cólica, sintomas e observação. Ela não calcula fase, não avisa e não muda treino nem dieta.

## Estimativa, só no app

Arquivo `app/src/dominio/cicloMenstrual.ts`. Sem dado, a tela mostra "—".

Os limites são critérios de exibição, não clínicos. Nunca sai data única.

1. **Ciclo que conta:** de 15 a 90 dias entre dois inícios seguidos. Valem os seis últimos.
2. **Intervalo:** com três ciclos ou mais, do mais curto ao mais longo (diferença menor que 2 dias: a média com um dia para cada lado). Com menos de três, a duração habitual (21 a 45) com três dias para cada lado, "pela duração que você informou"; sem ela, "Registre mais ciclos para ver a previsão".
3. **Previsão:** entre `início + menor` e `início + maior`. Esses dias não têm fase, só "Previsão da menstruação". Variação acima de 14 dias: sem previsão.
4. **Menstrual:** o período registrado; em andamento, até hoje e no máximo 15 dias depois do início (a API recusa fim além disso; passado o limite, o botão "terminou hoje" vira "Informar quando terminou" e abre a edição do período). A registrada vence qualquer estimativa.
5. **Fases do ciclo atual**, só se `maior − menor` for até 7 dias e os dois ficarem entre 21 e 45: folicular até a véspera da ovulatória; ovulatória de `início + menor − 14` a `início + maior − 14`; lútea até `início + menor − 1`. Variação de 8 a 14 dias: previsão e dia do ciclo, sem fase.
6. **Ciclo passado** (fechado por um início real): pela data real, com ovulatória de 15 a 13 dias antes do próximo início. Fora de 21 a 45 dias, só a menstrual.
7. **Próximas semanas:** o ciclo `n` à frente usa `n × menor` e `n × maior` e aparece enquanto `n × (maior − menor)` for até 7 dias. A menstruação projetada não vira fase: os dias até a média dela depois da janela ficam sem fase, e sem média não há folicular projetada. Data projetada não tem "Dia N".
8. **Passou da previsão:** "A previsão era entre 23 e 25/01", sem fase estimada no ciclo aberto e sem projetar o seguinte. O app não diz atraso nem sugere motivo.
9. **Sem registro recente:** passados 60 dias do último início, ou `maior + 15` se for mais: "Sem registro recente". A previsão e o "Dia N" somem; ciclos já fechados mantêm as fases.
10. Com "Mostrar fases estimadas" desligado, saem as fases estimadas; ficam a menstruação registrada, o dia do ciclo e a previsão.

Exemplo: inícios em 01/10, 29/10, 28/11 e 26/12 (ciclos de 28, 30 e 28 dias), menstruação até 30/12. Folicular de 31/12 a 08/01, ovulatória de 09 a 11/01, lútea de 12 a 22/01 e previsão entre 23 e 25/01.

## O que fica de fora

Não há lembrete nem notificação da menstruação prevista (existe só o lembrete diário genérico de registro, opt-in: `docs/planos/lembrete-diario-do-ciclo.md`). O treinador não registra data nem sintoma. Não há gráfico de sintomas nem relação automática entre sintoma e fase. Nada do ciclo fica no aparelho. O app não ajusta treino nem dieta por fase.
