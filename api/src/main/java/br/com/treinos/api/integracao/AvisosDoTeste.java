package br.com.treinos.api.integracao;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.ContaService;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.notificacoes.NotificacaoService;
import br.com.treinos.api.push.PushDoTeste;
import br.com.treinos.api.push.TipoDePush;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Avisos do fim do teste grátis ao administrador, por e-mail, notificação e sino ({@code docs/planos/teste-gratis-avisos-e-fim.md},
 * PR 3): com 2 dias, no último dia e quando acabou. Roda de hora em hora na janela dos lembretes de cobrança (9h às 20h de Brasília).
 *
 * <p><b>Uma vez cada:</b> o item do sino é a trava (único por usuário, tipo e {@code momento:último dia}); a situação é lida e o item
 * gravado na mesma transação, e só quem o gravou manda e-mail e push, depois do commit. Não há segunda tentativa: job repetido, API
 * reiniciada, duas instâncias ou provedor fora do ar nunca geram dois avisos iguais, e o que se perdeu não sai atrasado.
 *
 * <p><b>Nada retroativo:</b> "acabou" só vai a quem teve o aviso do último dia. Isso também deixa de fora quem já tinha terminado
 * quando a rotina entrou no ar e quem já tinha usado o teste (nasce com o prazo vencido). Nada de nome ou endereço em log.
 */
@Component
public class AvisosDoTeste {

    static final String TIPO_NO_SINO = "TESTE_GRATIS";
    static final String DESTINO = "/treinador/minha-conta";
    /** A marca faz o app lembrar de abrir os planos depois do login ({@code dominio/destinoDoLink}). */
    static final String LINK = DESTINO + "?de=aviso";
    static final String BOTAO = "Escolher plano";
    private static final String AJUDA = "Dúvida? Responda este e-mail.";
    private static final DateTimeFormatter DIA_E_MES = DateTimeFormatter.ofPattern("dd/MM");
    private static final Logger LOG = LoggerFactory.getLogger(AvisosDoTeste.class);

    /** Os três momentos; {@code diasAteOUltimo} é a distância de hoje até o último dia do teste. */
    enum Momento {
        FALTAM_2_DIAS(1, TipoDePush.TESTE_FALTAM_2_DIAS, "Faltam 2 dias do seu teste"),
        ULTIMO_DIA(0, TipoDePush.TESTE_ULTIMO_DIA, "Hoje é o último dia do seu teste"),
        ACABOU(-1, TipoDePush.TESTE_ACABOU, "Seu teste acabou");

        private final int diasAteOUltimo;
        private final TipoDePush push;
        private final String titulo;

        Momento(int diasAteOUltimo, TipoDePush push, String titulo) {
            this.diasAteOUltimo = diasAteOUltimo;
            this.push = push;
            this.titulo = titulo;
        }

        LocalDate ultimoDia(LocalDate hoje) {
            return hoje.plusDays(diasAteOUltimo);
        }

        String chave(LocalDate hoje) {
            return name() + ':' + ultimoDia(hoje);
        }

        /** O momento de hoje para estes direitos, ou nulo. Só o plano {@code TESTE}; quem assinou sai da conta. */
        static Momento devido(DireitosLocais d, LocalDate hoje) {
            if (!"TESTE".equals(d.planoCodigo())) {
                return null;
            }
            if (AcessoPorDireitos.testeEncerrado(d, hoje)) {
                return ACABOU;
            }
            if (!"TRIAL".equals(d.situacao()) || d.vigenteAte() == null) {
                return null;
            }
            if (d.vigenteAte().equals(FALTAM_2_DIAS.ultimoDia(hoje))) {
                return FALTAM_2_DIAS;
            }
            return d.vigenteAte().equals(hoje) ? ULTIMO_DIA : null;
        }
    }

    private record Reserva(Momento momento, List<Usuario> quem) { }

    private final ContaLocalRepositorio contas;
    private final ContaService conta;
    private final UsuarioRepository usuarios;
    private final PermissoesDoUsuario permissoes;
    private final ConsultoriaRepository consultorias;
    private final NotificacaoService sino;
    private final PushDoTeste push;
    private final ObjectProvider<EnviadorDeEmail> emails;
    private final TransactionTemplate transacao;
    private final String link;
    private final boolean agendados;

    AvisosDoTeste(ContaLocalRepositorio contas, ContaService conta, UsuarioRepository usuarios, PermissoesDoUsuario permissoes,
                  ConsultoriaRepository consultorias, NotificacaoService sino, PushDoTeste push, ObjectProvider<EnviadorDeEmail> emails,
                  PlatformTransactionManager transacoes, @Value("${treinos.app-url}") String appUrl,
                  @Value("${treinos.teste-gratis.avisos-agendados:true}") boolean agendados) {
        this.contas = contas;
        this.conta = conta;
        this.usuarios = usuarios;
        this.permissoes = permissoes;
        this.consultorias = consultorias;
        this.sino = sino;
        this.push = push;
        this.emails = emails;
        this.transacao = new TransactionTemplate(transacoes);
        this.link = appUrl.replaceAll("/+$", "") + LINK;
        this.agendados = agendados;
    }

    @Scheduled(cron = "0 17 9-20 * * *", zone = Fuso.ID)
    void rodarAgendado() {
        if (!agendados) {
            return;
        }
        try {
            int avisados = rodar(LocalDate.now(Fuso.BRASILIA));
            if (avisados > 0) {
                LOG.info("Avisos do teste grátis: {}.", avisados);
            }
        } catch (RuntimeException e) {
            LOG.warn("Avisos do teste grátis falharam ({}).", e.getClass().getSimpleName());
        }
    }

    /** Uma rodada no dia {@code hoje} (Brasília); devolve quantos avisos (pessoa e momento) saíram. Os testes a chamam à mão. */
    int rodar(LocalDate hoje) {
        int total = 0;
        for (UUID consultoriaId : contas.consultoriasNoFimDoTeste(hoje)) {
            try {
                total += TenantContext.executarComo(consultoriaId, () -> avisar(consultoriaId, hoje));
            } catch (RuntimeException e) {
                LOG.warn("Avisos do teste grátis: uma consultoria ficou de fora ({}).", e.getClass().getSimpleName());
            }
        }
        return total;
    }

    private int avisar(UUID consultoriaId, LocalDate hoje) {
        Reserva reserva = transacao.execute(s -> reservar(consultoriaId, hoje));
        if (reserva == null || reserva.quem().isEmpty()) {
            return 0;
        }
        EnviadorDeEmail envio = emails.getIfAvailable();
        String montado = envio == null ? "" : montado();
        String consultoria = envio == null ? "" : consultorias.findById(consultoriaId).map(Consultoria::getNome).orElse("");
        for (Usuario u : reserva.quem()) {
            if (envio != null) {
                try {
                    envio.enviar(mensagem(u, reserva.momento(), hoje, consultoria, montado));
                } catch (RuntimeException e) {
                    // Só a classe: a mensagem do provedor pode repetir o endereço.
                    LOG.warn("Aviso do teste: e-mail não enviado ({}).", e.getClass().getSimpleName());
                }
            }
            push.enviar(consultoriaId, u.getId(), reserva.momento().push);
        }
        return reserva.quem().size();
    }

    /** Lê a situação agora e grava o item do sino de cada administrador que ainda não o tem; só esses recebem. */
    private Reserva reservar(UUID consultoriaId, LocalDate hoje) {
        Momento momento = contas.direitos(consultoriaId).map(d -> Momento.devido(d, hoje)).orElse(null);
        if (momento == null || (momento == Momento.ACABOU
                && !sino.jaAvisou(consultoriaId, TIPO_NO_SINO, Momento.ULTIMO_DIA.chave(hoje.minusDays(1))))) {
            return null;
        }
        List<Usuario> quem = usuarios.findByConsultoriaIdAndPapelOrderByNomeAsc(consultoriaId, Papel.TREINADOR).stream()
                .filter(u -> u.isAtivo() && !u.isTecnico() && permissoes.administrador(u))
                .filter(u -> sino.registrarParaMembro(consultoriaId, u.getId(), TIPO_NO_SINO, momento.push.titulo(), momento.push.corpo(),
                        DESTINO, momento.chave(hoje)))
                .toList();
        return new Reserva(momento, quem);
    }

    /** "Você já tem 8 alunos, 14 treinos e 6 dietas. " Sem contagem (ou tudo zero), nada: nunca um número inventado. */
    private String montado() {
        try {
            var r = conta.resumo();
            List<String> partes = new ArrayList<>();
            parte(partes, r.alunos(), "aluno", "alunos");
            parte(partes, r.treinos(), "treino", "treinos");
            parte(partes, r.dietas(), "dieta", "dietas");
            if (partes.isEmpty()) {
                return "";
            }
            String ultima = partes.removeLast();
            return "Você já tem " + (partes.isEmpty() ? ultima : String.join(", ", partes) + " e " + ultima) + ". ";
        } catch (RuntimeException e) {
            LOG.warn("Aviso do teste sem a contagem ({}).", e.getClass().getSimpleName());
            return "";
        }
    }

    private static void parte(List<String> partes, Long n, String um, String varios) {
        if (n != null && n > 0) {
            partes.add(n + " " + (n == 1 ? um : varios));
        }
    }

    private EnviadorDeEmail.Mensagem mensagem(Usuario u, Momento momento, LocalDate hoje, String consultoria, String montado) {
        LocalDate ultimoDia = momento.ultimoDia(hoje);
        boolean acabou = momento == Momento.ACABOU;
        String prazo = MolduraDoEmail.saudacao(u.getNome()) + " O teste da " + consultoria
                + (acabou ? " terminou em " : " vai até ") + ultimoDia.format(DIA_E_MES) + ".";
        String situacao = montado + (acabou
                ? "Nada foi apagado: você, a equipe e os alunos voltam a ter acesso quando um plano for escolhido."
                : "Nada é apagado, mas no dia " + ultimoDia.plusDays(1).getDayOfMonth()
                        + " você, a equipe e os alunos ficam sem acesso até escolher um plano.");
        String texto = momento.titulo + "\n\n" + prazo + "\n\n" + situacao + "\n\n" + BOTAO + ": " + link
                + "\n\n--\nOvertraining · " + MolduraDoEmail.CONTATO + '\n' + AJUDA + '\n';
        String miolo = MolduraDoEmail.paragrafo(prazo, MolduraDoEmail.TEXTO, 18, 16)
                + MolduraDoEmail.paragrafo(situacao, MolduraDoEmail.TEXTO_2, 16, 24)
                + MolduraDoEmail.botao(link, BOTAO);
        return new EnviadorDeEmail.Mensagem(u.getEmail(), momento.titulo, texto,
                MolduraDoEmail.moldura(momento.titulo, momento.titulo, miolo, AJUDA),
                null, MolduraDoEmail.CONTATO, null);
    }
}
