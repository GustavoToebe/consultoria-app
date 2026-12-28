package br.com.treinos.api.gamificacao.regras;

import java.util.Optional;

import static br.com.treinos.api.gamificacao.regras.Criterio.*;
import static br.com.treinos.api.gamificacao.regras.Familia.*;
import static br.com.treinos.api.gamificacao.regras.Raridade.*;

/**
 * O catálogo dos 57 emblemas. O nome da constante é a chave gravada em {@code conquista_aluno.tipo}: não renomear. Texto e
 * desenho são originais; nada aqui fala de peso, medida, foto, exame ou suplemento.
 */
public enum Emblema {

    PRIMEIRO_TREINO(PRESENCA, DIAS_DE_TREINO, 1, 1, COMUM, "Primeira de muitas", "Concluiu o primeiro treino."),
    TREINOS_10(PRESENCA, DIAS_DE_TREINO, 10, 2, COMUM, "Pegando o ritmo", "10 dias de treino."),
    TREINOS_25(PRESENCA, DIAS_DE_TREINO, 25, 3, COMUM, "Já é hábito", "25 dias de treino."),
    TREINOS_50(PRESENCA, DIAS_DE_TREINO, 50, 4, RARO, "Meia centena", "50 dias de treino."),
    TREINOS_100(PRESENCA, DIAS_DE_TREINO, 100, 5, RARO, "Centena", "100 dias de treino."),
    TREINOS_200(PRESENCA, DIAS_DE_TREINO, 200, 6, EPICO, "Presença firme", "200 dias de treino."),
    TREINOS_365(PRESENCA, DIAS_DE_TREINO, 365, 7, EPICO, "Um ano de treinos", "365 dias de treino."),
    TREINOS_500(PRESENCA, DIAS_DE_TREINO, 500, 8, LENDARIO, "Quinhentos", "500 dias de treino."),
    TREINOS_1000(PRESENCA, DIAS_DE_TREINO, 1000, 9, LENDARIO, "Mil dias", "1.000 dias de treino."),

    SEQUENCIA_2(Familia.SEQUENCIA, Criterio.SEQUENCIA, 2, 1, COMUM, "Voltou na outra", "2 semanas seguidas treinando."),
    SEQUENCIA_4(Familia.SEQUENCIA, Criterio.SEQUENCIA, 4, 2, COMUM, "Um mês sem falhar", "4 semanas seguidas treinando."),
    SEQUENCIA_8(Familia.SEQUENCIA, Criterio.SEQUENCIA, 8, 3, RARO, "Dois meses sem falhar", "8 semanas seguidas treinando."),
    SEQUENCIA_12(Familia.SEQUENCIA, Criterio.SEQUENCIA, 12, 4, RARO, "Um trimestre inteiro", "12 semanas seguidas treinando."),
    SEQUENCIA_26(Familia.SEQUENCIA, Criterio.SEQUENCIA, 26, 5, EPICO, "Meio ano de pé", "26 semanas seguidas treinando."),
    SEQUENCIA_52(Familia.SEQUENCIA, Criterio.SEQUENCIA, 52, 6, LENDARIO, "Ano sem pausa", "52 semanas seguidas treinando."),

    SEMANAS_1(SEMANA, SEMANAS_CUMPRIDAS, 1, 1, COMUM, "Semana fechada", "Cumpriu uma semana do plano."),
    SEMANAS_5(SEMANA, SEMANAS_CUMPRIDAS, 5, 2, COMUM, "Cinco de cinco", "5 semanas do plano cumpridas."),
    SEMANAS_15(SEMANA, SEMANAS_CUMPRIDAS, 15, 3, RARO, "Plano levado a sério", "15 semanas do plano cumpridas."),
    SEMANAS_30(SEMANA, SEMANAS_CUMPRIDAS, 30, 4, RARO, "Trinta semanas cheias", "30 semanas do plano cumpridas."),
    SEMANAS_60(SEMANA, SEMANAS_CUMPRIDAS, 60, 5, EPICO, "Sessenta semanas cheias", "60 semanas do plano cumpridas."),

    RECORDES_1(RECORDE, DIAS_DE_RECORDE, 1, 1, COMUM, "Peso novo", "Primeiro recorde de carga."),
    RECORDES_5(RECORDE, DIAS_DE_RECORDE, 5, 2, COMUM, "Subindo", "Recorde de carga em 5 dias."),
    RECORDES_20(RECORDE, DIAS_DE_RECORDE, 20, 3, RARO, "Degrau por degrau", "Recorde de carga em 20 dias."),
    RECORDES_50(RECORDE, DIAS_DE_RECORDE, 50, 4, EPICO, "Sem teto", "Recorde de carga em 50 dias."),
    RECORDES_100(RECORDE, DIAS_DE_RECORDE, 100, 5, LENDARIO, "Cem vezes mais", "Recorde de carga em 100 dias."),

    SERIES_500(Familia.SERIES, Criterio.SERIES, 500, 1, COMUM, "Quinhentas séries", "500 séries feitas."),
    SERIES_2500(Familia.SERIES, Criterio.SERIES, 2500, 2, RARO, "Série atrás de série", "2.500 séries feitas."),
    SERIES_10000(Familia.SERIES, Criterio.SERIES, 10000, 3, EPICO, "Dez mil séries", "10.000 séries feitas."),

    MOBILIDADE_1(MOBILIDADE, DIAS_DE_MOBILIDADE, 1, 1, COMUM, "Soltando", "Primeiro dia com a mobilidade feita."),
    MOBILIDADE_10(MOBILIDADE, DIAS_DE_MOBILIDADE, 10, 2, COMUM, "Destravado", "10 dias com a mobilidade feita."),
    MOBILIDADE_40(MOBILIDADE, DIAS_DE_MOBILIDADE, 40, 3, RARO, "Amplitude", "40 dias com a mobilidade feita."),
    MOBILIDADE_120(MOBILIDADE, DIAS_DE_MOBILIDADE, 120, 4, EPICO, "Sem travas", "120 dias com a mobilidade feita."),

    CARDIO_5K(CARDIO, KM_NUM_CARDIO, 5, 1, COMUM, "Cinco de uma vez", "5 km num só registro de corrida, esteira ou caminhada."),
    CARDIO_10K(CARDIO, KM_NUM_CARDIO, 10, 2, RARO, "Dez de uma vez", "10 km num só registro de corrida, esteira ou caminhada."),
    CARDIO_100KM(CARDIO, KM_DE_CARDIO, 100, 3, EPICO, "Cem quilômetros", "100 km somados em corrida, esteira e caminhada."),

    CICLOS_1(CICLO, CICLOS_FECHADOS, 1, 1, RARO, "Missão cumprida", "Fechou um plano com 80% das semanas cumpridas."),
    CICLOS_3(CICLO, CICLOS_FECHADOS, 3, 2, EPICO, "Três ciclos", "Fechou 3 planos com 80% das semanas cumpridas."),
    CICLOS_6(CICLO, CICLOS_FECHADOS, 6, 3, LENDARIO, "Seis ciclos", "Fechou 6 planos com 80% das semanas cumpridas."),

    ATUALIZACOES_1(ACOMPANHAMENTO, ATUALIZACOES_NO_PRAZO, 1, 1, COMUM, "Notícia dada", "Enviou uma atualização no dia combinado."),
    ATUALIZACOES_4(ACOMPANHAMENTO, ATUALIZACOES_NO_PRAZO, 4, 2, COMUM, "Em contato", "4 atualizações enviadas no prazo."),
    ATUALIZACOES_12(ACOMPANHAMENTO, ATUALIZACOES_NO_PRAZO, 12, 3, RARO, "Sempre em dia", "12 atualizações enviadas no prazo."),
    ATUALIZACOES_24(ACOMPANHAMENTO, ATUALIZACOES_NO_PRAZO, 24, 4, EPICO, "Parceria fechada", "24 atualizações enviadas no prazo."),

    CASA_3(TEMPO_DE_CASA, MESES_DE_CASA, 3, 1, COMUM, "Três meses de casa", "Treinando 3 meses depois do primeiro treino."),
    CASA_6(TEMPO_DE_CASA, MESES_DE_CASA, 6, 2, RARO, "Meio ano de casa", "Treinando 6 meses depois do primeiro treino."),
    CASA_12(TEMPO_DE_CASA, MESES_DE_CASA, 12, 3, RARO, "Um ano de casa", "Treinando um ano depois do primeiro treino."),
    CASA_24(TEMPO_DE_CASA, MESES_DE_CASA, 24, 4, EPICO, "Veterano", "Treinando dois anos depois do primeiro treino."),

    TURMA_VOZ(TURMA, PUBLICACOES, 1, 1, COMUM, "Chegou junto", "Primeira publicação ou comentário na comunidade."),
    TURMA_ENQUETES(TURMA, ENQUETES, 5, 2, COMUM, "Voto certo", "Votou em 5 enquetes."),

    DIETA_7(DIARIO, DIAS_DE_DIETA, 7, 1, COMUM, "Uma semana anotada", "7 dias com a dieta marcada."),
    DIETA_30(DIARIO, DIAS_DE_DIETA, 30, 2, RARO, "Um mês anotado", "30 dias com a dieta marcada."),
    DIETA_100(DIARIO, DIAS_DE_DIETA, 100, 3, EPICO, "Cem dias anotados", "100 dias com a dieta marcada."),
    AGUA_7(DIARIO, DIAS_DE_AGUA, 7, 1, COMUM, "Copo na mão", "7 dias com água registrada."),
    AGUA_30(DIARIO, DIAS_DE_AGUA, 30, 2, RARO, "Garrafa de sempre", "30 dias com água registrada."),
    AGUA_100(DIARIO, DIAS_DE_AGUA, 100, 3, EPICO, "Cem dias de registro", "100 dias com água registrada."),

    SECRETO_VIRADA(SECRETO, VIRADA, 1, 1, COMUM, "Virada", "Treinou em 31/12 ou 01/01."),
    SECRETO_DE_VOLTA(SECRETO, VOLTOU, 1, 2, RARO, "De volta ao jogo", "Treinou depois de 21 dias parado."),
    SECRETO_ANO_INTEIRO(SECRETO, Criterio.ANO_INTEIRO, 1, 3, LENDARIO, "Ano inteiro", "Treinou nos 12 meses do ano.");

    private final Familia familia;
    private final Criterio criterio;
    private final int alvo;
    private final int grau;
    private final Raridade raridade;
    private final String titulo;
    private final String descricao;

    Emblema(Familia familia, Criterio criterio, int alvo, int grau, Raridade raridade, String titulo, String descricao) {
        this.familia = familia;
        this.criterio = criterio;
        this.alvo = alvo;
        this.grau = grau;
        this.raridade = raridade;
        this.titulo = titulo;
        this.descricao = descricao;
    }

    public Familia familia() { return familia; }
    public Criterio criterio() { return criterio; }
    public int alvo() { return alvo; }
    public int grau() { return grau; }
    public Raridade raridade() { return raridade; }
    public String titulo() { return titulo; }
    public String descricao() { return descricao; }

    /** XP que o emblema dá uma vez; as famílias Diário e Cardio não dão. */
    public int xp() {
        return familia == DIARIO || familia == CARDIO ? 0 : raridade.xp();
    }

    /** Chave desconhecida (catálogo antigo) vira vazio em vez de quebrar a tela. */
    public static Optional<Emblema> de(String chave) {
        try {
            return Optional.of(valueOf(chave));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
