package br.com.treinos.api.notificacoes;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.tenant.TenantContext;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Os avisos que nascem só no sino (sem push): o texto é fixo, sem nome, valor nem dado de saúde, e vão ao responsável do aluno
 * se ele pode ver aquilo, senão aos administradores. Cada um roda na transação do evento, já no {@code TenantContext} dela.
 */
@Component
public class AvisosParaAEquipe {

    private final UsuarioRepository usuarios;
    private final PermissoesDoUsuario permissoes;
    private final AlunoRepository alunos;
    private final NotificacaoService notificacoes;

    AvisosParaAEquipe(UsuarioRepository usuarios, PermissoesDoUsuario permissoes, AlunoRepository alunos,
                      NotificacaoService notificacoes) {
        this.usuarios = usuarios;
        this.permissoes = permissoes;
        this.alunos = alunos;
        this.notificacoes = notificacoes;
    }

    /** A mesma data reenviada não repete; uma data nova é outro aviso. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void atrasoAvisado(UUID alunoId, UUID atualizacaoId, LocalDate novaData) {
        avisar(alunoId, AvisoDoSino.ATRASO, "Atraso avisado", "Um aluno avisou que vai atrasar a atualização.",
                "/treinador/atualizacoes/" + atualizacaoId, atualizacaoId + ":" + novaData);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void contratoAssinado(UUID alunoId, UUID contratoId) {
        avisar(alunoId, AvisoDoSino.CONTRATO, "Contrato assinado", "Um contrato foi assinado.",
                "/treinador/alunos/" + alunoId + "?aba=contratos", contratoId.toString());
    }

    /** Só o pagamento que o provedor confirmou: a baixa manual é da própria equipe. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void cobrancaPaga(UUID alunoId, UUID cobrancaId) {
        avisar(alunoId, AvisoDoSino.COBRANCA_PAGA, "Cobrança paga", "Um pagamento online foi confirmado.",
                "/treinador/financeiro?aba=cobrancas&alunoId=" + alunoId + "&cobranca=" + cobrancaId, cobrancaId.toString());
    }

    /** O responsável, se é membro ativo com todas as permissões; senão os administradores ativos. */
    public List<Usuario> quemRecebe(UUID consultoriaId, UUID responsavelId, Set<String> exigidas) {
        List<Usuario> doAluno = responsavelId == null ? List.of() : usuarios.findById(responsavelId).stream()
                .filter(u -> consultoriaId.equals(u.getConsultoriaId()) && u.isAtivo() && u.getPapel() == Papel.TREINADOR && !u.isTecnico())
                .filter(u -> permissoes.codigos(u).containsAll(exigidas)).toList();
        return !doAluno.isEmpty() ? doAluno : usuarios.findByConsultoriaIdAndPapelOrderByNomeAsc(consultoriaId, Papel.TREINADOR).stream()
                .filter(u -> u.isAtivo() && permissoes.administrador(u)).toList();
    }

    private void avisar(UUID alunoId, AvisoDoSino aviso, String titulo, String texto, String destino, String chave) {
        UUID consultoriaId = TenantContext.get();
        UUID responsavel = alunos.findById(alunoId).map(Aluno::getResponsavelId).orElse(null);
        quemRecebe(consultoriaId, responsavel, aviso.permissoes()).forEach(u -> notificacoes.registrarParaMembro(
                consultoriaId, u.getId(), aviso.tipos().getFirst(), titulo, texto, destino, chave));
    }
}
