package br.com.treinos.api.importacao.assistida.ia;

import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.importacao.assistida.PistaDeIdentidade;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.web.Buscas;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Estrutura proposta pela interpretação (IA ou Regras) contendo os grupos de alunos/documentos
 * e as dúvidas identificadas a serem resolvidas pelo treinador. {@code uso} é o que o provedor gastou (nulo nas regras):
 * só serve ao registro de uso do roteador.
 */
public record ResultadoInterpretacao(List<PropostaGrupo> grupos, List<PropostaDuvida> duvidas, Uso uso,
                                     br.com.treinos.api.receitas.ConteudoMobilidade mobilidade) {

    public ResultadoInterpretacao(List<PropostaGrupo> grupos, List<PropostaDuvida> duvidas, Uso uso) {
        this(grupos, duvidas, uso, null);
    }

    public ResultadoInterpretacao(List<PropostaGrupo> grupos, List<PropostaDuvida> duvidas) {
        this(grupos, duvidas, null);
    }

    public ResultadoInterpretacao comUso(Uso outro) {
        return new ResultadoInterpretacao(grupos, duvidas, outro, mobilidade);
    }

    /** Uma chamada ao provedor: modelo, motivo da parada e tokens. Nada do conteúdo. */
    public record Uso(String modelo, String parada, long tokensEntrada, long tokensSaida, long cacheLido,
                      long cacheGravado) {
    }

    /**
     * De onde veio o nome do aluno. Só {@link #CONTEUDO} traz {@code nomeAluno}: nos outros ele é nulo e o substituto
     * para a tela ("Aluno N", o nome do arquivo) é do serviço, que tem {@code identificadorOrigem}.
     */
    public enum OrigemDoNome {
        /** Escrito no documento: o cabeçalho nas regras ou o {@code nomeAluno} da IA. Só este junta sozinho. */
        CONTEUDO,
        /** Só o nome do arquivo (ou o título digitado no texto colado) parece um nome. */
        NOME_DO_ARQUIVO,
        /** Texto colado com o título padrão ("Texto livre..."): repete entre textos de alunos diferentes. */
        TITULO_DO_TEXTO,
        /** Nada que pareça nome. */
        AUSENTE,
        /**
         * O treinador escreveu o nome na revisão ({@code PUT} do grupo) de um grupo sem nome lido. Nunca vem dos
         * interpretadores; destrava a gravação, mas não junta sozinho nem entra na trava por nome.
         */
        DIGITADO;

        /** O documento não trouxe nome: o que sobra do nome do arquivo (ou do título do texto colado). */
        public static OrigemDoNome semNomeNoConteudo(String nomeArquivo, String formato) {
            if ("TEXTO_LIVRE".equals(formato) && Buscas.semAcento(nomeArquivo).startsWith("texto livre")) {
                return TITULO_DO_TEXTO;
            }
            return PistaDeIdentidade.extrairDoNomeDoArquivo(nomeArquivo).isEmpty() ? AUSENTE : NOME_DO_ARQUIVO;
        }
    }

    public record PropostaGrupo(String identificadorOrigem, String nomeAluno, String email,
                                String telefone, String objetivo, String observacoes,
                                List<PropostaPeso> pesos, ConteudoTreino treino,
                                ConteudoDieta dieta, List<String> avisos, OrigemDoNome origemDoNome,
                                String situacao, List<PropostaAvaliacao> avaliacoes, List<PropostaResposta> anamnese) {
        /**
         * {@code situacao} = a situação do aluno como está no documento ("Ativo", "Pausado"); nula = o documento não diz.
         * {@code avaliacoes} = circunferências por data; {@code anamnese} = pares pergunta e resposta escritos.
         */
        public PropostaGrupo {
            avisos = avisos == null ? List.of() : List.copyOf(avisos);
            avaliacoes = avaliacoes == null ? List.of() : List.copyOf(avaliacoes);
            anamnese = anamnese == null ? List.of() : List.copyOf(anamnese);
            if (origemDoNome == null) {
                origemDoNome = nomeAluno == null || nomeAluno.isBlank() ? OrigemDoNome.AUSENTE : OrigemDoNome.CONTEUDO;
            }
        }

        /** Sem avaliação física nem anamnese. */
        public PropostaGrupo(String identificadorOrigem, String nomeAluno, String email, String telefone,
                             String objetivo, String observacoes, List<PropostaPeso> pesos, ConteudoTreino treino,
                             ConteudoDieta dieta, List<String> avisos, OrigemDoNome origemDoNome, String situacao) {
            this(identificadorOrigem, nomeAluno, email, telefone, objetivo, observacoes, pesos, treino, dieta, avisos,
                    origemDoNome, situacao, null, null);
        }

        /** Sem a situação do aluno (o documento não diz). */
        public PropostaGrupo(String identificadorOrigem, String nomeAluno, String email, String telefone,
                             String objetivo, String observacoes, List<PropostaPeso> pesos, ConteudoTreino treino,
                             ConteudoDieta dieta, List<String> avisos, OrigemDoNome origemDoNome) {
            this(identificadorOrigem, nomeAluno, email, telefone, objetivo, observacoes, pesos, treino, dieta, avisos,
                    origemDoNome, null);
        }

        /**
         * Origem deduzida do nome (nulo = {@link OrigemDoNome#AUSENTE}): para quem copia um grupo sem repassar a origem.
         * Quem copia deve preferir o canônico, senão {@code NOME_DO_ARQUIVO} e {@code TITULO_DO_TEXTO} viram {@code AUSENTE}.
         */
        public PropostaGrupo(String identificadorOrigem, String nomeAluno, String email, String telefone,
                             String objetivo, String observacoes, List<PropostaPeso> pesos, ConteudoTreino treino,
                             ConteudoDieta dieta, List<String> avisos) {
            this(identificadorOrigem, nomeAluno, email, telefone, objetivo, observacoes, pesos, treino, dieta, avisos,
                    null, null);
        }

        /** Sem avisos de corte e com a origem deduzida do nome (testes). */
        public PropostaGrupo(String identificadorOrigem, String nomeAluno, String email, String telefone,
                             String objetivo, String observacoes, List<PropostaPeso> pesos, ConteudoTreino treino,
                             ConteudoDieta dieta) {
            this(identificadorOrigem, nomeAluno, email, telefone, objetivo, observacoes, pesos, treino, dieta, List.of(),
                    null, null);
        }

        @Override
        public String toString() {
            return "PropostaGrupo[origem=" + identificadorOrigem + "]";
        }
    }

    public record PropostaPeso(LocalDate data, BigDecimal kg, String observacao) {
        @Override
        public String toString() {
            return "PropostaPeso";
        }
    }

    /** Circunferências em cm de uma data, pelas chaves de {@code AvaliacaoFisicaDtos.Medidas}; nada é completado. */
    public record PropostaAvaliacao(LocalDate data, java.util.Map<String, BigDecimal> medidas, String observacao) {
        public static final List<String> CHAVES = List.of("bracoDireito", "bracoEsquerdo", "peitoral", "cintura",
                "abdomen", "quadril", "coxaDireita", "coxaEsquerda", "panturrilhaDireita", "panturrilhaEsquerda");

        @Override
        public String toString() {
            return "PropostaAvaliacao";
        }
    }

    /** Uma pergunta e a resposta escritas no documento, como estão. */
    public record PropostaResposta(String pergunta, String resposta) {
        @Override
        public String toString() {
            return "PropostaResposta";
        }
    }

    public record PropostaDuvida(String tipo, String termoOriginal, String trechoOriginal,
                                 String arquivoOrigem, List<PropostaSugestao> sugestoes,
                                 List<String> ocorrenciaIds) {
        public PropostaDuvida {
            ocorrenciaIds = ocorrenciaIds == null ? List.of() : ocorrenciaIds;
        }

        public PropostaDuvida(String tipo, String termoOriginal, String trechoOriginal,
                              String arquivoOrigem, List<PropostaSugestao> sugestoes) {
            this(tipo, termoOriginal, trechoOriginal, arquivoOrigem, sugestoes, List.of());
        }

        @Override
        public String toString() {
            return "PropostaDuvida[tipo=" + tipo + "]";
        }
    }

    public record PropostaSugestao(String termo, UUID referenciaId, Double nota) {
        public PropostaSugestao(String termo, Double nota) {
            this(termo, null, nota);
        }
    }

    @Override
    public String toString() {
        return "ResultadoInterpretacao[grupos=" + (grupos == null ? 0 : grupos.size())
                + ", duvidas=" + (duvidas == null ? 0 : duvidas.size()) + "]";
    }
}
