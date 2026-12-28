package br.com.treinos.api.exames;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Contrato dos exames de sangue (aluno e equipe). Tudo aqui é dado de saúde: o {@code toString} dos records com valor não o mostra,
 * para um log descuidado não vazar. O app só organiza e mostra o que o laudo traz: nenhum campo interpreta o resultado.
 */
public final class ExameDtos {

    private ExameDtos() {
    }

    /** Uma linha do laudo como a pessoa digita ou como a leitura propõe. {@code foraDaFaixaNoLaudo} só quando o próprio laudo marca. */
    public record MarcadorEntrada(@NotBlank @Size(max = 120) String nome, @NotBlank @Size(max = 40) String valor,
                                  @Size(max = 30) String unidade, @Size(max = 80) String faixaDoLaudo,
                                  Boolean foraDaFaixaNoLaudo) {
        @Override
        public String toString() {
            return "MarcadorEntrada[***]";
        }
    }

    /** Cadastro e correção do exame: a lista inteira substitui a anterior. */
    public record ExameEntrada(@NotNull LocalDate dataColeta, @Size(max = 120) String laboratorio,
                               @Valid @Size(max = RegrasDoExame.MARCADORES_POR_EXAME) List<@NotNull @Valid MarcadorEntrada> marcadores) {
        @Override
        public String toString() {
            return "ExameEntrada[***]";
        }
    }

    public record MarcadorResponse(UUID id, String nome, String valor, BigDecimal valorNumerico, String unidade, String faixaDoLaudo,
                                   boolean foraDaFaixaNoLaudo) {
        @Override
        public String toString() {
            return "MarcadorResponse[***]";
        }

        static MarcadorResponse de(ExameMarcador m) {
            return new MarcadorResponse(m.getId(), m.getNome(), m.getValor(), m.getValorNumerico(), m.getUnidade(),
                    m.getFaixaDoLaudo(), m.isForaDaFaixaNoLaudo());
        }
    }

    /** Um arquivo do laudo: {@code tipo} {@code PDF} ou {@code JPEG} e o tamanho em bytes. O nome original não é guardado. */
    public record ArquivoResponse(UUID id, String tipo, int tamanho) {
        static ArquivoResponse de(ExameArquivo a) {
            return new ArquivoResponse(a.getId(), a.getTipo(), a.getTamanho());
        }
    }

    /** {@code origem}: {@code ALUNO} ou {@code TREINADOR}. {@code situacao}: {@code ENVIADO_PELO_ALUNO} ou {@code CONFERIDO}. */
    public record ExameResponse(UUID id, LocalDate dataColeta, String laboratorio, String origem, String situacao, Instant conferidoEm,
                                List<ArquivoResponse> arquivos, Instant criadoEm, List<MarcadorResponse> marcadores) {
        @Override
        public String toString() {
            return "ExameResponse[***]";
        }

        static ExameResponse de(Exame e, List<ExameArquivo> arquivos, List<ExameMarcador> marcadores) {
            return new ExameResponse(e.getId(), e.getDataColeta(), e.getLaboratorio(), e.getOrigem(), e.getSituacao(), e.getConferidoEm(),
                    arquivos.stream().map(ArquivoResponse::de).toList(), e.getCriadoEm(), marcadores.stream().map(MarcadorResponse::de).toList());
        }
    }

    /**
     * A lista de quem vê. {@code arquivoHabilitado}: o bucket das fotos está ligado (sem ele só cabe o cadastro manual).
     * {@code leituraPorIa}: o laudo pode ser lido pela IA ({@link LeitorDeExameIa#disponivel()}: a chave dos exames e as de envio ao provedor ligadas).
     */
    public record ExamesResponse(boolean arquivoHabilitado, boolean leituraPorIa, List<ExameResponse> exames) {
    }

    public record PontoDoMarcador(UUID exameId, LocalDate dataColeta, String valor, BigDecimal valorNumerico, String unidade,
                                  String faixaDoLaudo, boolean foraDaFaixaNoLaudo) {
        @Override
        public String toString() {
            return "PontoDoMarcador[***]";
        }
    }

    /** O mesmo marcador em todos os exames do aluno, do mais antigo ao mais novo. */
    public record SerieDoMarcador(String chave, String nome, List<PontoDoMarcador> pontos) {
        @Override
        public String toString() {
            return "SerieDoMarcador[***]";
        }
    }

    /** Um marcador já usado na consultoria, com a unidade mais usada nele (pode ser nula). Nunca um valor. */
    public record MarcadorSugerido(String nome, String unidade) {
    }

    /** O que o formulário da equipe sugere: laboratórios e marcadores já escritos na consultoria, do mais usado ao menos usado. */
    public record SugestoesResponse(List<String> laboratorios, List<MarcadorSugerido> marcadores) {
    }

    /** Uma linha proposta pela leitura. {@code conferirNoLaudo}: a IA trouxe um valor que o texto do laudo não mostra. */
    public record MarcadorProposto(String nome, String valor, String unidade, String faixaDoLaudo, boolean foraDaFaixaNoLaudo,
                                   boolean conferirNoLaudo) {
        @Override
        public String toString() {
            return "MarcadorProposto[***]";
        }
    }

    public record Coleta(LocalDate dataColeta, String laboratorio, List<MarcadorProposto> marcadores) {
        @Override
        public String toString() {
            return "Coleta[***]";
        }
    }

    /**
     * O que a leitura propõe, uma entrada por data de coleta: nada é gravado até a pessoa conferir e salvar. {@code aviso}:
     * {@code IA_DESLIGADA}, {@code IA_SEM_ACEITE}, {@code IA_DESLIGADA_NA_FICHA} ou {@code IA_FALHOU} quando só o código leu e pode ter faltado valor.
     */
    public record PropostaDoExame(List<Coleta> coletas, boolean lidoComIa, String aviso) {
        @Override
        public String toString() {
            return "PropostaDoExame[***]";
        }
    }
}
