package br.com.treinos.api.agenda;

import br.com.treinos.api.consultoria.MarcaComRedes;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

/** Contratos da reserva online: a configuração do profissional e as rotas públicas. */
public final class ReservaDtos {

    private ReservaDtos() { }

    /** Trecho de atendimento num dia da semana (1 = segunda, 7 = domingo). */
    public record Janela(@NotNull @Min(1) @Max(7) Integer dia, @NotNull LocalTime inicio, @NotNull LocalTime fim) { }

    /** Datas sem atendimento, com as pontas. */
    public record Excecao(@NotNull LocalDate de, @NotNull LocalDate ate) { }

    public record DisponibilidadeRequest(@NotBlank @Size(max = 40) String fuso,
                                         @NotNull @Size(max = 50) List<@NotNull @Valid Janela> janelas,
                                         @NotNull @Size(max = 100) List<@NotNull @Valid Excecao> excecoes,
                                         /** A versão lida; nula quando ainda não há disponibilidade. */
                                         Long versao) { }

    public record Disponibilidade(String fuso, List<Janela> janelas, List<Excecao> excecoes, Long versao) { }

    public record LinkRequest(@NotBlank @Size(max = 60) String nome, @NotNull @Min(10) @Max(480) Integer duracaoMinutos,
                              @NotNull @Min(0) @Max(240) Integer intervaloMinutos,
                              @NotNull @Min(0) @Max(720) Integer antecedenciaHoras,
                              @NotNull @Min(1) @Max(60) Integer diasAFrente, @Size(max = 120) String local,
                              /** Só ao alterar. */
                              Long versao) { }

    public record Link(UUID id, String codigo, String nome, int duracaoMinutos, int intervaloMinutos, int antecedenciaHoras,
                       int diasAFrente, String local, boolean revogado, long versao) { }

    /** {@code envioDisponivel}: sem e-mail de verdade ninguém consegue confirmar uma reserva. */
    public record Configuracao(boolean envioDisponivel, Disponibilidade disponibilidade, List<Link> links) { }

    // ---- Público ----

    /** A página do link: só os inícios livres, sem dizer por que os outros não estão. */
    public record PaginaDaReserva(MarcaComRedes marca, String profissional, String tipo, int duracaoMinutos, String local,
                                  String fuso, List<Instant> horarios, String ciencia) { }

    public record PedidoDeReserva(@NotNull Instant inicio, @NotBlank @Size(max = 120) String nome,
                                  @NotBlank @Size(max = 30) String whatsapp, @NotBlank @Email @Size(max = 254) String email,
                                  /** Token do Turnstile (uso único); só é exigido com a verificação humana ligada. */
                                  @Size(max = 2048) String turnstileToken,
                                  /** A retenção que este pedido substitui; sem ela, nada de outro pedido é apagado. */
                                  UUID anterior) { }

    /** Seção da exportação de dados do aluno (LGPD). */
    public record ReservaExportada(Instant criadaEm, String atendimento, Instant inicio, Instant fim, String situacao,
                                   String nome, String whatsapp, String email, String cienciaTexto) { }

    public record ReservaRetida(UUID reserva, int validadeMinutos) { }

    public record ConfirmacaoRequest(@NotNull UUID reserva, @NotBlank @Size(max = 12) String codigo) { }

    /** A credencial de gerenciar: sai só aqui e no e-mail (o banco guarda o hash). */
    public record ReservaConfirmada(String credencial) { }

    public record CredencialRequest(@NotBlank @Size(max = 100) String credencial) { }

    public record RemarcacaoRequest(@NotBlank @Size(max = 100) String credencial, @NotNull Instant inicio) { }

    /**
     * A reserva vista por quem tem a credencial. {@code horarios} só vem quando dá para remarcar; {@code inscricao} é o
     * código do link de inscrição da consultoria, quando há um único aberto.
     */
    public record MinhaReserva(MarcaComRedes marca, String profissional, String tipo, String local, String fuso, Instant inicio,
                               Instant fim, boolean cancelada, boolean podeCancelar, int remarcacoesRestantes,
                               List<Instant> horarios, String inscricao) { }
}
