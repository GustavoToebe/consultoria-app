package br.com.treinos.api.agente.metodo;

import br.com.treinos.api.agente.identidade.Secao;
import br.com.treinos.api.agente.metodo.MetodoDtos.PerguntaRapida;

import java.util.List;

/** As perguntas do "Começo rápido": cada resposta já é o combinado, gravado por {@code POST /agente/preferencias}. */
final class ComecoRapido {

    static final List<PerguntaRapida> PERGUNTAS = List.of(
            new PerguntaRapida(Secao.DIVISAO, "Como você costuma dividir o treino?", List.of("Divisão ABC.", "Divisão ABCD.",
                    "Superior e inferior.", "Corpo inteiro.", "Empurrar, puxar e pernas.")),
            new PerguntaRapida(Secao.VOLUME, "Quantas séries de trabalho por exercício?", List.of(
                    "2 séries de trabalho por exercício.", "3 séries de trabalho por exercício.",
                    "4 séries de trabalho por exercício.")),
            new PerguntaRapida(Secao.DESCANSO, "Quanto de descanso entre as séries?", List.of(
                    "Descanso de 60 segundos entre as séries.", "Descanso de 90 segundos entre as séries.",
                    "Descanso de 120 segundos entre as séries.")),
            new PerguntaRapida(Secao.TECNICAS, "Que técnicas você mais usa?", List.of("Uso a técnica drop set.",
                    "Uso a técnica rest-pause.", "Uso a técnica superset.", "Prefiro séries tradicionais, sem técnica.")),
            new PerguntaRapida(Secao.EXERCICIOS, "O que vem primeiro na escolha dos exercícios?", List.of(
                    "Prefiro pesos livres como base.", "Prefiro máquinas como base.", "Misturo pesos livres e máquinas.")),
            new PerguntaRapida(Secao.DIETA, "Quantas refeições por dia você costuma montar?", List.of("4 refeições por dia.",
                    "5 refeições por dia.", "6 refeições por dia.")),
            new PerguntaRapida(Secao.DIETA, "Como você monta as opções da dieta?", List.of("Dar opções de troca em cada refeição.",
                    "Montar uma opção só por refeição.")),
            new PerguntaRapida(Secao.JEITO_DE_FALAR, "Como você fala com o aluno?", List.of(
                    "Falar com o aluno de forma direta e curta.", "Falar com o aluno de forma próxima e animada.",
                    "Explicar ao aluno o motivo de cada orientação.")));

    private ComecoRapido() {
    }
}
