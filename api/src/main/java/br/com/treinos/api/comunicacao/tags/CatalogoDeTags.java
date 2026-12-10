package br.com.treinos.api.comunicacao.tags;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Collections;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

/**
 * Catálogo fechado de {@code #TAGS#} permitidas nos layouts de comunicação.
 * Cada tipo com tela de envio no app (aniversário, interessado, boas-vindas, anamnese e satisfação) aceita só as tags que aquela tela
 * preenche, senão o aluno receberia a tag crua; o espelho é {@code app/src/dominio/tagsDeLayout.ts} e quem envia descarta o layout
 * salvo antes desta regra que ainda tenha outra tag ({@code useLayoutsAtivos}). Os tipos sem tela de envio seguem com o catálogo
 * largo: ao ganhar tela, estreite aqui o que ela não preencher.
 * LGPD estrita: nenhuma tag expõe peso, dieta, CPF, endereço, objetivo clínico ou idade/ano de nascimento.
 */
public final class CatalogoDeTags {

    private static final ZoneId FUSO_BR = ZoneId.of("America/Sao_Paulo");
    private static final DateTimeFormatter DATA_BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private CatalogoDeTags() { }

    public record Tag(
            String codigo,
            String descricao,
            Set<TipoLayout> tipos,
            Function<ContextoDeEnvio, String> valor
    ) { }

    private static final Set<TipoLayout> TODOS = Collections.unmodifiableSet(EnumSet.allOf(TipoLayout.class));

    private static final List<Tag> TAGS = List.of(
            // Consultoria
            new Tag("#CONSULTORIA.NOME#", "Nome da consultoria", TODOS, ContextoDeEnvio::consultoriaNome),
            new Tag("#CONSULTORIA.TELEFONE#", "Telefone de contato da consultoria",
                    Set.of(TipoLayout.CONTRATO, TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.AGENDA, TipoLayout.REENGAJAMENTO, TipoLayout.ALUNO_GERAL),
                    ContextoDeEnvio::consultoriaTelefone),
            new Tag("#CONSULTORIA.EMAIL#", "E-mail de contato da consultoria",
                    Set.of(TipoLayout.CONTRATO, TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.AGENDA, TipoLayout.REENGAJAMENTO, TipoLayout.ALUNO_GERAL),
                    ContextoDeEnvio::consultoriaEmail),

            // Data
            new Tag("#DATA.HOJE#", "Data atual (DD/MM/AAAA)",
                    Set.of(TipoLayout.CONTRATO, TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.AGENDA, TipoLayout.REENGAJAMENTO, TipoLayout.ALUNO_GERAL),
                    _ -> LocalDate.now(FUSO_BR).format(DATA_BR)),

            // Pessoa (sem dados sensíveis)
            new Tag("#PESSOA.NOME#", "Nome completo do aluno ou interessado", TODOS, ContextoDeEnvio::pessoaNome),
            new Tag("#PESSOA.PRIMEIRO_NOME#", "Primeiro nome do aluno ou interessado", TODOS, ContextoDeEnvio::primeiroNome),
            new Tag("#PESSOA.EMAIL#", "E-mail do aluno ou interessado",
                    Set.of(TipoLayout.BOAS_VINDAS_ACESSO, TipoLayout.CONTRATO, TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.AGENDA, TipoLayout.REENGAJAMENTO, TipoLayout.ALUNO_GERAL),
                    ContextoDeEnvio::pessoaEmail),

            // Aniversário (somente dia/mês, nunca ano/idade)
            new Tag("#ANIVERSARIO.DIA_MES#", "Dia e mês do aniversário (DD/MM)", Set.of(TipoLayout.ANIVERSARIO, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::aniversarioDiaMes),

            // Proposta / Interessado
            new Tag("#PROPOSTA.PLANO#", "Nome do plano da proposta", Set.of(TipoLayout.INTERESSADO), ContextoDeEnvio::propostaPlano),
            new Tag("#PROPOSTA.VALOR#", "Valor da proposta", Set.of(TipoLayout.INTERESSADO), ContextoDeEnvio::propostaValor),

            // Links gerais e plano
            new Tag("#LINK.APP#", "Link de acesso ao aplicativo",
                    Set.of(TipoLayout.BOAS_VINDAS_ACESSO, TipoLayout.CONTRATO, TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.AGENDA, TipoLayout.REENGAJAMENTO, TipoLayout.ALUNO_GERAL),
                    ContextoDeEnvio::linkApp),
            new Tag("#LINK.VITRINE#", "Link público da vitrine da consultoria",
                    Set.of(TipoLayout.CONTRATO, TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.AGENDA, TipoLayout.REENGAJAMENTO, TipoLayout.ALUNO_GERAL),
                    ContextoDeEnvio::linkVitrine),
            new Tag("#PLANO.NOME#", "Nome do plano contratado",
                    Set.of(TipoLayout.CONTRATO, TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.AGENDA, TipoLayout.REENGAJAMENTO, TipoLayout.ALUNO_GERAL),
                    ContextoDeEnvio::planoNome),

            // Anamnese / Questionário
            new Tag("#LINK.ANAMNESE#", "Link para responder a anamnese", Set.of(TipoLayout.ANAMNESE, TipoLayout.BOAS_VINDAS_ACESSO, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::linkAnamnese),
            new Tag("#QUESTIONARIO.NOME#", "Nome do questionário", Set.of(TipoLayout.ALUNO_GERAL), ContextoDeEnvio::questionarioNome),

            // Contrato
            new Tag("#CONTRATO.TITULO#", "Título do contrato", Set.of(TipoLayout.CONTRATO, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::contratoTitulo),
            new Tag("#CONTRATO.PRAZO#", "Prazo para assinatura do contrato", Set.of(TipoLayout.CONTRATO, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::contratoPrazo),
            new Tag("#LINK.CONTRATO#", "Link para leitura e assinatura do contrato", Set.of(TipoLayout.CONTRATO, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::linkContrato),

            // Financeiro (cobrança e inadimplência)
            new Tag("#COBRANCA.DESCRICAO#", "Descrição da cobrança", Set.of(TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::cobrancaDescricao),
            new Tag("#COBRANCA.VALOR#", "Valor da cobrança", Set.of(TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::cobrancaValor),
            new Tag("#COBRANCA.VENCIMENTO#", "Data de vencimento da cobrança", Set.of(TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::cobrancaVencimento),
            new Tag("#COBRANCA.EM_ABERTO#", "Valor total em aberto", Set.of(TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::cobrancaEmAberto),
            new Tag("#COBRANCA.DIAS_ATRASO#", "Quantidade de dias em atraso", Set.of(TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::cobrancaDiasAtraso),
            new Tag("#LINK.CONTA_ALUNO#", "Link para a área financeira do aluno", Set.of(TipoLayout.COBRANCA, TipoLayout.INADIMPLENCIA, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::linkContaAluno),

            // Agenda e reengajamento
            new Tag("#COMPROMISSO.DATA#", "Data e hora do compromisso", Set.of(TipoLayout.AGENDA, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::compromissoData),
            new Tag("#ALUNO.DIAS_SEM_TREINO#", "Quantidade de dias sem registro de treino", Set.of(TipoLayout.REENGAJAMENTO, TipoLayout.ALUNO_GERAL), ContextoDeEnvio::diasSemTreino)
    );

    private static final Map<String, Tag> POR_CODIGO;

    static {
        var mapa = new LinkedHashMap<String, Tag>(TAGS.size() * 2);
        for (Tag tag : TAGS) {
            mapa.put(tag.codigo(), tag);
        }
        POR_CODIGO = Collections.unmodifiableMap(mapa);
    }

    /** Normaliza códigos com ou sem {@code #} nas pontas para o formato canônico {@code #CONTEXTO.CAMPO#}. */
    public static String normalizarCodigo(String codigo) {
        if (codigo == null || codigo.isBlank()) {
            return "";
        }
        String limpo = codigo.strip();
        if (limpo.startsWith("#") && limpo.endsWith("#") && limpo.length() > 2) {
            return limpo;
        }
        String semCerquilha = limpo;
        if (semCerquilha.startsWith("#")) {
            semCerquilha = semCerquilha.substring(1);
        }
        if (semCerquilha.endsWith("#")) {
            semCerquilha = semCerquilha.substring(0, semCerquilha.length() - 1);
        }
        return semCerquilha.isEmpty() ? "" : "#" + semCerquilha + "#";
    }

    public static List<Tag> todas() {
        return TAGS;
    }

    public static List<Tag> tagsDo(TipoLayout tipo) {
        if (tipo == null) {
            return List.of();
        }
        return TAGS.stream().filter(t -> t.tipos().contains(tipo)).toList();
    }

    public static Map<String, Tag> porCodigo() {
        return POR_CODIGO;
    }
}
