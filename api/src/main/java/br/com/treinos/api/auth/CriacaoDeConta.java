package br.com.treinos.api.auth;

import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.web.Emails;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.Locale;

/** Cria consultoria e treinador numa transação (só tabelas globais, sem {@code @TenantId}). Também usado pelo seed. */
@Service
public class CriacaoDeConta {

    private static final int SLUG_MAXIMO = 50;

    private final ConsultoriaRepository consultorias;
    private final UsuarioRepository usuarios;
    private final PasswordEncoder passwordEncoder;

    public CriacaoDeConta(ConsultoriaRepository consultorias, UsuarioRepository usuarios,
                          PasswordEncoder passwordEncoder) {
        this.consultorias = consultorias;
        this.usuarios = usuarios;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public Usuario criarTreinador(String nomeConsultoria, String nome, String emailInformado, String senha) {
        return criarTreinador(nomeConsultoria, nome, emailInformado, senha, null);
    }

    @Transactional
    public Usuario criarTreinador(String nomeConsultoria, String nome, String emailInformado, String senha, String telefone) {
        String email = Emails.normalizar(emailInformado);
        RegrasSenha.validar(senha, email);
        if (usuarios.existeTreinadorComEmail(email)) {
            throw emailEmUso();
        }
        Consultoria consultoria = consultorias.save(nova(nomeConsultoria.trim(), slugUnico(nomeConsultoria)));
        try {
            Usuario novo = Usuario.treinador(consultoria.getId(), email, nome.trim(), passwordEncoder.encode(senha));
            if (telefone != null && !telefone.isBlank()) {
                novo.alterarTelefone(telefone.strip());
            }
            return usuarios.saveAndFlush(novo);
        } catch (DataIntegrityViolationException corrida) {
            // Desde a V146 o índice do e-mail é por consultoria e a consultoria aqui é nova: o que sobra é corrida no slug ou noutra
            // restrição, respondida como antes.
            throw emailEmUso();
        }
    }

    /**
     * Consultoria sem treinador, criada pela integração com a Central (o administrador entra por convite). Participa da
     * transação de quem chama. O gatilho do banco cria os perfis padrão, inclusive o Administrador.
     */
    public Consultoria criarConsultoria(String nome, String slug) {
        return consultorias.saveAndFlush(nova(nome.trim(), slug));
    }

    /** Consultoria nova nasce com o editor de treino no modo Simples (P1); as que já existiam ficaram Avançado pela V137. */
    private static Consultoria nova(String nome, String slug) {
        Consultoria consultoria = new Consultoria(nome, slug);
        consultoria.definirModoDoEditor(Consultoria.ModoDoEditor.SIMPLES);
        return consultoria;
    }

    private String slugUnico(String nome) {
        String base = slug(nome);
        String candidato = base;
        for (int n = 2; consultorias.existsBySlug(candidato); n++) {
            String sufixo = "-" + n;
            candidato = base.substring(0, Math.min(base.length(), SLUG_MAXIMO - sufixo.length())) + sufixo;
        }
        return candidato;
    }

    static String slug(String nome) {
        String semAcento = Normalizer.normalize(nome == null ? "" : nome, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "");
        String slug = semAcento.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-+|-+$)", "");
        if (slug.length() > SLUG_MAXIMO) {
            slug = slug.substring(0, SLUG_MAXIMO).replaceAll("-+$", "");
        }
        return slug.isEmpty() ? "consultoria" : slug;
    }

    static ConflictException emailEmUso() {
        return new ConflictException("Este e-mail já tem uma conta.", "EMAIL_EM_USO");
    }
}
