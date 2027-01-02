package br.com.treinos.api.auth;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

public interface UsuarioRepository extends JpaRepository<Usuario, UUID> {

    // As listas e contagens da equipe deixam de fora o usuário técnico "Suporte da Central" (V149): ele não aparece, não conta
    // no limite nem como administrador, não é responsável padrão nem recebe push.
    @Query("select u from Usuario u where u.consultoriaId = :consultoriaId and u.papel = :papel and u.tecnico = false order by u.nome asc")
    java.util.List<Usuario> findByConsultoriaIdAndPapelOrderByNomeAsc(UUID consultoriaId, Papel papel);
    java.util.List<Usuario> findByConsultoriaIdAndPerfilId(UUID consultoriaId,UUID perfilId);
    @Query("select count(u) from Usuario u where u.consultoriaId = :consultoriaId and u.perfilId = :perfilId and u.tecnico = false")
    long countByConsultoriaIdAndPerfilId(UUID consultoriaId,UUID perfilId);
    @Query("select count(u) from Usuario u where u.consultoriaId = :consultoriaId and u.papel = :papel and u.ativo = true and u.tecnico = false")
    long countByConsultoriaIdAndPapelAndAtivoTrue(UUID consultoriaId, Papel papel);

    /**
     * Responsável de aluno criado por quem age: ele mesmo; numa sessão de suporte da Central (ou sem sessão), o primeiro treinador
     * ativo da equipe, porque o usuário técnico nunca é responsável (D3 do plano do suporte). Nulo se a equipe não tem treinador ativo.
     */
    default UUID responsavelDosNovos(UUID consultoriaId, br.com.treinos.api.security.UsuarioAutenticado quemAge) {
        if (quemAge != null && !quemAge.suporte()) return quemAge.usuarioId();
        return findByConsultoriaIdAndPapelOrderByNomeAsc(consultoriaId, Papel.TREINADOR).stream()
                .filter(Usuario::isAtivo).findFirst().map(Usuario::getId).orElse(null);
    }

    /** O usuário técnico "Suporte da Central" da consultoria (V149), se já foi criado. */
    @Query("select u from Usuario u where u.consultoriaId = :consultoriaId and u.tecnico = true")
    Optional<Usuario> tecnicoDa(UUID consultoriaId);

    /**
     * Limite de alunos do membro (nulo = sem limite, ou membro de outra consultoria). Consulta escalar: não passa pelo cache do
     * Hibernate, então vê o que outra transação acabou de gravar. {@code Usuario} não tem {@code @TenantId}: filtra a consultoria.
     */
    @Query("select u.limiteDeAlunos from Usuario u where u.id = :id and u.consultoriaId = :consultoriaId")
    Optional<Integer> limiteDeAlunos(UUID id, UUID consultoriaId);

    /** Reserva o dia da janela do fim do teste: 1 só para quem chegar primeiro (dois aparelhos ao mesmo tempo ficam em fila na linha). */
    @Modifying
    @Query("update Usuario u set u.avisoDoTesteEm = :hoje where u.id = :id and u.consultoriaId = :consultoriaId "
            + "and (u.avisoDoTesteEm is null or u.avisoDoTesteEm < :hoje)")
    int reservarAvisoDoTeste(UUID id, UUID consultoriaId, java.time.LocalDate hoje);

    /**
     * Todas as contas do e-mail (V146: uma por consultoria, no máximo), da mais antiga para a mais nova. O e-mail já chega
     * normalizado ({@code Emails.normalizar}); o índice único é em {@code (lower(email), consultoria_id)}. Nunca o usuário técnico:
     * esta busca é a porta do login, do código por e-mail, da redefinição de senha e da escolha de conta.
     */
    @Query("select u from Usuario u where lower(u.email) = :email and u.tecnico = false order by u.criadoEm, u.id")
    java.util.List<Usuario> buscarTodosPorEmail(String email);

    /** O e-mail já tem conta nesta consultoria (a unicidade é por consultoria, V146). */
    @Query("select count(u) > 0 from Usuario u where u.consultoriaId = :consultoriaId and lower(u.email) = :email")
    boolean existeEmailNaConsultoria(UUID consultoriaId, String email);

    /** O e-mail já é de um treinador em alguma consultoria (cadastro público de treinador: um treinador por e-mail). */
    @Query("select count(u) > 0 from Usuario u where u.papel = br.com.treinos.api.auth.Papel.TREINADOR and lower(u.email) = :email")
    boolean existeTreinadorComEmail(String email);

    /**
     * Trava a linha do usuário: refresh, troca de senha e desativação ficam em série (como a Central). Sem a trava,
     * dois refresh simultâneos do mesmo token poderiam gerar duas sessões.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from Usuario u where u.id = :id")
    Optional<Usuario> buscarParaAlterar(UUID id);

    /** A mesma trava, só em usuário desta consultoria (repasse: duas primeiras definições ao mesmo tempo). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from Usuario u where u.id = :id and u.consultoriaId = :consultoriaId")
    Optional<Usuario> travarDaConsultoria(UUID id, UUID consultoriaId);
}
