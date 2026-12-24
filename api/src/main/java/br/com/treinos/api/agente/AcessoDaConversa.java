package br.com.treinos.api.agente;

import br.com.treinos.api.agente.politica.OperacaoDoAgente;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.MotivoDoAcessoDesativado;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.termos.Termos;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Quem pode conversar com o assistente, o que de uma conversa ainda pode ser visto (permissão e carteira de AGORA) e o que não pode se
 * perder no meio do turno (isso e o aceite), tudo lido do banco.
 */
@Component
class AcessoDaConversa {

    /**
     * Tudo o que alguma consulta do assistente exige (a política). A mensagem não guarda o que ela leu (a proveniência vem no PR2),
     * então o histórico só volta a quem tem todas.
     */
    static final Set<String> LEITURAS = Arrays.stream(OperacaoDoAgente.values())
            .filter(o -> o.tipo() == OperacaoDoAgente.Tipo.CONSULTA)
            .flatMap(o -> o.permissoes().stream()).collect(Collectors.toUnmodifiableSet());

    private final UsuarioRepository usuarios;
    private final PermissoesDoUsuario permissoes;
    private final AlunoRepository alunos;
    private final AlunosDoEscopo escopo;
    private final AgenteEnvolvidosRepository envolvidos;
    private final JsonMapper json;

    AcessoDaConversa(UsuarioRepository usuarios, PermissoesDoUsuario permissoes, AlunoRepository alunos, AlunosDoEscopo escopo,
                     AgenteEnvolvidosRepository envolvidos, JsonMapper json) {
        this.usuarios = usuarios;
        this.permissoes = permissoes;
        this.alunos = alunos;
        this.escopo = escopo;
        this.envolvidos = envolvidos;
        this.json = json;
    }

    /** Quem conversa e lê conversa. A sessão de suporte da Central usa um usuário técnico de vários operadores: nem uma coisa nem outra. */
    UsuarioAutenticado pessoa() {
        UsuarioAutenticado eu = AgenteSessao.usuario();
        if (eu.suporte()) throw new AccessDeniedException("O suporte não usa o assistente.");
        return eu;
    }

    /**
     * Troca as autoridades da requisição pelas do banco agora (usuário inativo fica sem nenhuma), para as checagens do catálogo, das
     * ferramentas e de "só os próprios alunos" verem o valor novo.
     */
    void reler() {
        UsuarioAutenticado eu = AgenteSessao.usuario();
        List<GrantedAuthority> agora = usuarios.findById(eu.usuarioId())
                .filter(u -> u.isAtivo() && eu.consultoriaId().equals(u.getConsultoriaId()))
                .map(permissoes::autoridades).orElse(List.of());
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(eu, null, agora));
    }

    /**
     * Das conversas pedidas (já conferidas como da pessoa), as que podem ser mostradas e reenviadas ao provedor, cada uma com os alunos
     * de que fala. A conversa vale inteira ou nada: uma resposta pode repetir o que leu numa anterior. Sem mensagem, não há o que
     * esconder.
     */
    Map<UUID, Set<UUID>> visiveis(Collection<UUID> conversaIds) {
        Map<UUID, Set<UUID>> alunosDe = new HashMap<>();
        conversaIds.forEach(id -> alunosDe.put(id, new HashSet<>()));
        if (conversaIds.isEmpty()) return alunosDe;
        Set<UUID> comMensagem = new HashSet<>();
        for (Object[] m : envolvidos.dasConversas(conversaIds)) {
            UUID conversa = (UUID) m[0];
            comMensagem.add(conversa);
            if (m[1] != null) alunosDe.get(conversa).add((UUID) m[1]);
            if (m[2] != null) alunosDe.get(conversa).addAll(List.of(json.readValue((String) m[2], UUID[].class)));
        }
        boolean temTodas = LEITURAS.stream().allMatch(AcessoAtual::pode);
        Set<UUID> vedados = temTodas ? vedados(alunosDe.values().stream().flatMap(Set::stream).collect(Collectors.toSet())) : Set.of();
        alunosDe.entrySet().removeIf(c -> comMensagem.contains(c.getKey())
                && (!temTodas || c.getValue().stream().anyMatch(vedados::contains)));
        return alunosDe;
    }

    /**
     * Dos ids que são alunos (os demais são interessados ou ids que não existem), os que o histórico não mostra: fora da carteira,
     * inativo, anonimizado ou com o acesso desativado pela equipe. Aceite pendente e pausa por atraso não escondem.
     */
    private Set<UUID> vedados(Set<UUID> ids) {
        Set<UUID> alcancados = escopo.alcancaveis(ids);
        return alunos.findAllById(ids).stream().filter(a -> !alcancados.contains(a.getId()) || !disponivel(a)).map(Aluno::getId)
                .collect(Collectors.toSet());
    }

    /** Desativar o acesso (ou inativar) é como a equipe atende quem retira o consentimento. */
    private static boolean disponivel(Aluno a) {
        return a.isAtivo() && !a.isAnonimizado() && a.getAcessoDesativadoMotivo() != MotivoDoAcessoDesativado.MANUAL;
    }

    /** O que vale agora: as permissões, o alcance de todos os alunos e, por aluno, a carteira, a situação e o aceite. */
    private Set<String> provas(Set<UUID> alunoIds) {
        Set<String> provas = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(a -> !PermissoesDoUsuario.ESCOPO_SO_ALUNOS_PROPRIOS.equals(a)) // esta restringe: entra pelo avesso
                .collect(Collectors.toCollection(HashSet::new));
        if (!AlunosDoEscopo.ativo()) provas.add("TODOS_OS_ALUNOS");
        List<Aluno> lista = alunos.findAllById(alunoIds);
        Set<UUID> alcancados = escopo.alcancaveis(alunoIds);
        Set<UUID> aceitaram = envolvidos.quemAceitou(
                lista.stream().map(Aluno::getUsuarioId).filter(Objects::nonNull).toList(), Termos.VERSAO);
        for (Aluno a : lista) {
            if (alcancados.contains(a.getId())) provas.add("carteira " + a.getId());
            if (!disponivel(a)) continue;
            provas.add("aluno " + a.getId());
            // a pausa por atraso no meio do turno também derruba a resposta
            if (a.getAcessoDesativadoEm() == null && (a.getUsuarioId() == null || aceitaram.contains(a.getUsuarioId()))) {
                provas.add("aceite " + a.getId());
            }
        }
        return provas;
    }

    Vigia vigiar(Collection<UUID> alunoIds) {
        return new Vigia(alunoIds);
    }

    /** O que já valeu nesta mensagem e não pode deixar de valer até a resposta sair. */
    final class Vigia {

        private final Set<UUID> acompanhados = new HashSet<>();
        private final Set<String> valeram = new HashSet<>();

        private Vigia(Collection<UUID> alunoIds) {
            conferir(alunoIds);
        }

        /**
         * Relê do banco. Falso = a pessoa perdeu o uso, uma permissão, um aluno da carteira ou um aceite: nenhuma leitura nova e a
         * resposta não sai. Os alunos novos passam a ser acompanhados.
         */
        boolean continua(Collection<UUID> alunoIds) {
            reler();
            return conferir(alunoIds);
        }

        private boolean conferir(Collection<UUID> alunoIds) {
            alunoIds.stream().filter(Objects::nonNull).forEach(acompanhados::add);
            Set<String> agora = provas(acompanhados);
            boolean nadaSePerdeu = AcessoAtual.pode("AGENTE_USAR") && agora.containsAll(valeram);
            valeram.addAll(agora);
            return nadaSePerdeu;
        }
    }
}
