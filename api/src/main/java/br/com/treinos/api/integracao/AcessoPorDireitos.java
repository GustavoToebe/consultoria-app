package br.com.treinos.api.integracao;

import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Regra de acesso da consultoria, lida de {@code direitos_locais} a cada chamada (login, renovação e toda requisição
 * autenticada). Duas camadas, nesta ordem:
 * <ol>
 * <li><b>Teste encerrado</b> (14/12/2026), sempre ligado, sem a chave global, sem tolerância e sem olhar o {@code confirmadoEm}:
 * situação {@code TRIAL} com {@code vigenteAte} (último dia válido, inclusive) anterior a hoje em Brasília, ou {@code BLOQUEADA} com
 * {@code motivoBloqueio = TESTE_ENCERRADO}. O app bloqueia sozinho no dia seguinte ao último, mesmo sem a Central responder.</li>
 * <li><b>Chave global</b> ({@code treinos.integracao.bloqueio-ativo}, desligada por padrão): {@code liberado = acessoLiberado E
 * (agora − confirmadoEm) ≤ tolerância}. A Central fora do ar não derruba o app: só cai quando a tolerância (72 h) estoura.</li>
 * </ol>
 * Consultoria sem linha (não governada pela Central) fica liberada. Nos dois bloqueios com código ({@code TESTE_ENCERRADO} e, só com a
 * chave global, {@code ATRASO_PAGAMENTO}; contrato 6.7.1), quem tem {@code CONTA_LER} (o Administrador) continua entrando, só para
 * assinar ou pagar ({@link Decisao#soAssinatura()}; as rotas de cada caso em {@code AcessoSoAssinaturaInterceptor}).
 */
@Service
public class AcessoPorDireitos {

    /** Código que a Central publica em {@code motivoBloqueio} e que o app devolve em {@code fieldErrors[0].field} e no {@code /eu}. */
    public static final String TESTE_ENCERRADO = "TESTE_ENCERRADO";
    /** Idem para quem assinou pelo app e passou da tolerância de atraso. O código nunca é mostrado como texto. */
    public static final String ATRASO_PAGAMENTO = "ATRASO_PAGAMENTO";

    private static final String MENSAGEM_SUSPENSO = "O acesso desta consultoria está suspenso. Fale com o suporte.";
    static final String MENSAGEM_ATRASO_EQUIPE = "O acesso desta consultoria está suspenso. Fale com o administrador da consultoria.";
    public static final String MENSAGEM_ATRASO_ADMINISTRADOR = "O pagamento da assinatura está em atraso. Regularize em Minha conta para continuar.";
    static final String MENSAGEM_TESTE_EQUIPE = "O período de teste desta consultoria terminou. Fale com o administrador da consultoria.";
    public static final String MENSAGEM_TESTE_ADMINISTRADOR = "O período de teste terminou. Assine um plano em Minha conta para continuar.";
    static final String MENSAGEM_ALUNO = "O acesso do seu treinador está suspenso. Fale com ele.";

    /**
     * {@code bloqueio}: o código estruturado do bloqueio ({@link #TESTE_ENCERRADO} ou {@link #ATRASO_PAGAMENTO}; nulo nos demais,
     * e no atraso também para equipe e aluno: cobrança só o Administrador enxerga).
     * {@code soAssinatura}: bloqueada, mas este usuário entra e usa só as rotas da assinatura ou do pagamento.
     */
    public record Decisao(boolean liberado, String motivo, String bloqueio, boolean soAssinatura) {
        static final Decisao LIBERADO = new Decisao(true, null, null, false);

        Decisao(boolean liberado, String motivo) {
            this(liberado, motivo, null, false);
        }

        /** Abre sessão (login, renovação) e autentica a requisição. */
        public boolean entra() {
            return liberado || soAssinatura;
        }
    }

    private final ContaLocalRepositorio contas;
    private final IntegracaoProperties propriedades;
    private final IntegracaoRepositorio repositorio;

    public AcessoPorDireitos(ContaLocalRepositorio contas, IntegracaoProperties propriedades, IntegracaoRepositorio repositorio) {
        this.contas = contas;
        this.propriedades = propriedades;
        this.repositorio = repositorio;
    }

    /** A decisão da consultoria, sem olhar quem pede. */
    public Decisao decidir(UUID consultoriaId) {
        return avaliar(contas.direitos(consultoriaId).orElse(null), Instant.now(), propriedades.toleranciaHoras(),
                propriedades.bloqueioAtivo());
    }

    /**
     * A decisão para este usuário: a regra única do login, da renovação e do filtro JWT. O aluno recebe texto próprio, sem falar
     * de cobrança; no bloqueio com código, quem tem {@code CONTA_LER} entra só para assinar ou pagar.
     */
    public Decisao decidir(Usuario usuario) {
        return decidir(usuario.getConsultoriaId(), usuario.getId(), usuario.getPapel(), usuario.isTecnico());
    }

    /** O mesmo para quem o filtro JWT já tem em cache (sem carregar a entidade). */
    public Decisao decidir(UUID consultoriaId, UUID usuarioId, Papel papel, boolean tecnico) {
        Decisao decisao = decidir(consultoriaId);
        if (decisao.liberado()) {
            return decisao;
        }
        String codigoDeQuemNaoPaga = ATRASO_PAGAMENTO.equals(decisao.bloqueio()) ? null : decisao.bloqueio();
        if (papel == Papel.ALUNO) {
            return new Decisao(false, MENSAGEM_ALUNO, codigoDeQuemNaoPaga, false);
        }
        if (decisao.bloqueio() != null && papel == Papel.TREINADOR && !tecnico
                && repositorio.podeVerConta(consultoriaId, usuarioId)) {
            String mensagem = ATRASO_PAGAMENTO.equals(decisao.bloqueio()) ? MENSAGEM_ATRASO_ADMINISTRADOR : MENSAGEM_TESTE_ADMINISTRADOR;
            return new Decisao(false, mensagem, decisao.bloqueio(), true);
        }
        return new Decisao(false, decisao.motivo(), codigoDeQuemNaoPaga, false);
    }

    /** A Central respondeu que o e-mail do cadastro já tinha usado o teste grátis (o aviso próprio do teste encerrado). */
    public boolean testeJaUsado(UUID consultoriaId) {
        return contas.testeJaUsado(consultoriaId);
    }

    /** Estado efetivo segundo o contrato, mesmo com o bloqueio desligado (a Central consulta para conciliar). */
    public boolean acessoEfetivo(UUID consultoriaId) {
        return avaliar(contas.direitos(consultoriaId).orElse(null), Instant.now(), propriedades.toleranciaHoras(), true).liberado();
    }

    static Decisao avaliar(DireitosLocais direitos, Instant agora, int toleranciaHoras) {
        return avaliar(direitos, agora, toleranciaHoras, true);
    }

    static Decisao avaliar(DireitosLocais direitos, Instant agora, int toleranciaHoras, boolean bloqueioAtivo) {
        if (direitos == null) {
            return Decisao.LIBERADO;
        }
        if (testeEncerrado(direitos, LocalDate.ofInstant(agora, Fuso.BRASILIA))) {
            return new Decisao(false, MENSAGEM_TESTE_EQUIPE, TESTE_ENCERRADO, false);
        }
        if (!bloqueioAtivo) {
            return Decisao.LIBERADO;
        }
        if (!direitos.acessoLiberado()) {
            String motivo = direitos.motivoBloqueio();
            if (ATRASO_PAGAMENTO.equals(motivo)) {
                return new Decisao(false, MENSAGEM_ATRASO_EQUIPE, ATRASO_PAGAMENTO, false);
            }
            return new Decisao(false, motivo == null || motivo.isBlank()
                    ? MENSAGEM_SUSPENSO
                    : "O acesso desta consultoria está suspenso: " + motivo);
        }
        if (Duration.between(direitos.confirmadoEm(), agora).compareTo(Duration.ofHours(toleranciaHoras)) > 0) {
            return new Decisao(false, "Não foi possível confirmar o plano desta consultoria. Fale com o suporte.");
        }
        return Decisao.LIBERADO;
    }

    /**
     * TRIAL do plano {@code TESTE} vencido (o {@code vigenteAte} é o último dia válido) ou BLOQUEADA pela Central com o motivo do
     * teste. TRIAL de outro plano (criado pelo operador) não expira sozinho (contrato 6.7.1): o bloqueio dele vem da Central.
     */
    public static boolean testeEncerrado(DireitosLocais direitos, LocalDate hoje) {
        return ("TRIAL".equals(direitos.situacao()) && "TESTE".equals(direitos.planoCodigo()) && direitos.vigenteAte() != null
                && direitos.vigenteAte().isBefore(hoje))
                || ("BLOQUEADA".equals(direitos.situacao()) && TESTE_ENCERRADO.equals(direitos.motivoBloqueio()));
    }
}
