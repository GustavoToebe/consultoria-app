package br.com.treinos.api.agente;

import br.com.treinos.api.agente.politica.OperacaoDoAgente.Sensibilidade;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.MotivoDoAcessoDesativado;
import br.com.treinos.api.alunos.SaudeNaIa;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.EnumSet;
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

    /** Marcas que a proveniência guarda junto das permissões (não são permissões do perfil). */
    static final String ACEITE = "ACEITE_DO_ALUNO";
    static final String TODOS_OS_ALUNOS = "TODOS_OS_ALUNOS";
    static final String ADMINISTRADOR = "PERFIL_ADMINISTRADOR";
    /** Seguida do id: aluno citado só para a anonimização, que a pessoa já não alcançava quando a resposta foi escrita. */
    static final String SEM_CARTEIRA = "SEM_CARTEIRA ";
    /**
     * Vai junto de toda resposta que exige {@link #RETORNOS}: ela já diz, por {@link #TODOS_OS_ALUNOS}, se leu os retornos da
     * consultoria. Sem a marca, vale como leitura da consultoria inteira.
     */
    static final String RETORNOS_CONFERIDOS = "RETORNOS_CONFERIDOS";
    /** Só a ferramenta de retornos de interessados a exige. */
    static final String RETORNOS = "INSCRICAO_LER";

    /**
     * De uma conversa: o que ela exige para ser vista hoje (soma de todas as mensagens), o que a resposta que a reenvia herda, os
     * alunos citados e, deles, os que exigem carteira, o aluno da conversa ({@code foco}) e aqueles de quem dado de saúde entrou
     * ({@code comAceite}).
     */
    record Proveniencia(Set<String> exigidas, Set<Sensibilidade> sensibilidades, Set<UUID> alunos, Set<UUID> carteira, Set<UUID> foco,
                        Set<UUID> comAceite) {
        private Proveniencia() {
            this(new HashSet<>(), EnumSet.noneOf(Sensibilidade.class), new HashSet<>(), new HashSet<>(), new HashSet<>(),
                    new HashSet<>());
        }
    }

    /** As conversas que podem ser mostradas e, com a trava "só os próprios alunos", as que deixam de existir para a pessoa. */
    record Vista(Map<UUID, Proveniencia> visiveis, Set<UUID> trancadas) {
    }

    private final UsuarioRepository usuarios;
    private final PermissoesDoUsuario permissoes;
    private final AlunoRepository alunos;
    private final AlunosDoEscopo escopo;
    private final MarcaService marcas;
    private final AgenteEnvolvidosRepository envolvidos;
    private final JsonMapper json;
    private final SaudeNaIa saude;

    AcessoDaConversa(UsuarioRepository usuarios, PermissoesDoUsuario permissoes, AlunoRepository alunos, AlunosDoEscopo escopo,
                     MarcaService marcas, AgenteEnvolvidosRepository envolvidos, JsonMapper json,
                     SaudeNaIa saude) {
        this.usuarios = usuarios;
        this.permissoes = permissoes;
        this.alunos = alunos;
        this.escopo = escopo;
        this.marcas = marcas;
        this.envolvidos = envolvidos;
        this.json = json;
        this.saude = saude;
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
     * Das conversas pedidas (já conferidas como da pessoa), as que podem ser mostradas e reenviadas ao provedor. A conversa vale
     * inteira ou nada: uma resposta pode repetir o que leu numa anterior. Sai da lista a que tem resposta sem proveniência, a de
     * aluno que ficou sem o aluno e a que exige permissão ou carteira que a pessoa não tem mais, ou que leu saúde de aluno que o portão de saúde barra
     * hoje. Sem mensagem, não há o que esconder.
     */
    Map<UUID, Proveniencia> visiveis(Collection<UUID> conversaIds) {
        return ver(conversaIds).visiveis();
    }

    /** 404 na conversa que a trava "só os próprios alunos" tira da pessoa: não se abre, não se continua e não se desfaz nada por ela. */
    void exigirAoAlcance(UUID conversaId) {
        if (ver(List.of(conversaId)).trancadas().contains(conversaId)) throw new NaoEncontradoException("Conversa não encontrada.");
    }

    /**
     * O {@link #visiveis} e o que a trava esconde por inteiro (nunca nas visíveis): a conversa que exige a consultoria inteira, que
     * cita aluno de fora da carteira (ou interessado que virou um) ou que não prova o que leu. Nada é apagado: sem a trava, volta.
     */
    Vista ver(Collection<UUID> conversaIds) {
        Map<UUID, Proveniencia> de = new HashMap<>();
        conversaIds.forEach(id -> de.put(id, new Proveniencia()));
        if (conversaIds.isEmpty()) return new Vista(de, Set.of());
        Set<UUID> ocultas = new HashSet<>();
        for (Object[] m : envolvidos.dasConversas(conversaIds)) {
            UUID conversa = (UUID) m[0];
            UUID aluno = (UUID) m[1];
            Proveniencia p = de.get(conversa);
            Set<UUID> semCarteira = new HashSet<>();
            if (m[4] != null) {
                List<String> daResposta = Arrays.asList(json.readValue((String) m[4], String[].class));
                if (daResposta.contains(RETORNOS) && !daResposta.contains(RETORNOS_CONFERIDOS)) p.exigidas().add(TODOS_OS_ALUNOS);
                for (String exigida : daResposta) {
                    if (exigida.startsWith(SEM_CARTEIRA)) semCarteira.add(UUID.fromString(exigida.substring(SEM_CARTEIRA.length())));
                    else p.exigidas().add(exigida);
                    if (aluno != null && ACEITE.equals(exigida)) p.comAceite().add(aluno);
                }
            } else if (AgenteMensagem.ASSISTENTE.equals(m[3]) && ((Number) m[6]).intValue() > 0) {
                ocultas.add(conversa); // resposta em branco é turno em andamento: não há o que provar
            }
            // por mensagem: estar isento numa resposta não isenta a outra que citou o mesmo aluno
            if (m[2] != null) {
                for (UUID citado : json.readValue((String) m[2], UUID[].class)) {
                    p.alunos().add(citado);
                    if (!semCarteira.contains(citado)) p.carteira().add(citado);
                }
            }
            if (aluno != null) {
                p.alunos().add(aluno);
                p.carteira().add(aluno);
                p.foco().add(aluno);
            }
            if (m[5] != null) {
                Sensibilidade[] lidas = json.readValue((String) m[5], Sensibilidade[].class);
                Collections.addAll(p.sensibilidades(), lidas);
                // resposta gravada sem a marca do aceite (dieta, objetivo): a sensibilidade basta
                if (aluno != null && Arrays.asList(lidas).contains(Sensibilidade.SAUDE)) p.comAceite().add(aluno);
            }
            if (m[7] == AgenteConversa.Tipo.ALUNO && m[8] == null) ocultas.add(conversa);
        }
        Set<UUID> citados = de.values().stream().flatMap(p -> p.alunos().stream()).collect(Collectors.toSet());
        Set<UUID> alcancados = escopo.alcancaveis(citados);
        Set<UUID> retirados = new HashSet<>();
        Set<UUID> fora = new HashSet<>();
        Set<UUID> inativos = new HashSet<>();
        // os ids que não são de aluno (interessados, ou que não existem) não vêm na lista e não escondem nada
        for (Aluno a : alunos.findAllById(citados)) {
            if (retirado(a)) retirados.add(a.getId());
            if (!alcancados.contains(a.getId())) fora.add(a.getId());
            if (!a.isAtivo()) inativos.add(a.getId());
        }
        Set<UUID> trancadas = new HashSet<>();
        if (AlunosDoEscopo.ativo()) {
            Set<UUID> alheios = new HashSet<>(fora);
            alheios.addAll(interessadosDeFora(citados));
            de.forEach((id, p) -> {
                if (ocultas.contains(id) || p.exigidas().contains(TODOS_OS_ALUNOS) || !Collections.disjoint(p.carteira(), alheios)) {
                    trancadas.add(id);
                }
            });
            de.keySet().removeAll(trancadas);
        }
        Set<UUID> semAceite = semPortao(de.values().stream().flatMap(p -> p.comAceite().stream()).collect(Collectors.toSet()));
        de.entrySet().removeIf(c -> ocultas.contains(c.getKey()) || !c.getValue().exigidas().stream().allMatch(this::vale)
                || !Collections.disjoint(c.getValue().alunos(), retirados)
                || !Collections.disjoint(c.getValue().carteira(), fora)
                || !Collections.disjoint(c.getValue().foco(), inativos)
                || !Collections.disjoint(c.getValue().comAceite(), semAceite));
        return new Vista(de, trancadas);
    }

    /** Destes ids citados, as inscrições que hoje são de um aluno fora da carteira. */
    private Set<UUID> interessadosDeFora(Set<UUID> citados) {
        if (citados.isEmpty()) return Set.of();
        List<Object[]> viraram = envolvidos.inscricoesComAluno(citados);
        Set<UUID> alcancados = escopo.alcancaveis(viraram.stream().map(i -> (UUID) i[1]).toList());
        return viraram.stream().filter(i -> !alcancados.contains((UUID) i[1])).map(i -> (UUID) i[0]).collect(Collectors.toSet());
    }

    /** O aceite é por aluno e é conferido à parte. */
    private boolean vale(String exigida) {
        if (TODOS_OS_ALUNOS.equals(exigida)) return !AlunosDoEscopo.ativo();
        if (ADMINISTRADOR.equals(exigida)) return administrador();
        return ACEITE.equals(exigida) || RETORNOS_CONFERIDOS.equals(exigida) || AcessoAtual.pode(exigida);
    }

    /** Destes alunos, os que o portão do dado de saúde ({@link SaudeNaIa}, o mesmo das ferramentas) barra hoje. */
    private Set<UUID> semPortao(Set<UUID> alunoIds) {
        return saude.barrados(alunos.findAllById(alunoIds));
    }

    private boolean administrador() {
        try {
            marcas.exigirAdministrador(AgenteSessao.usuario().usuarioId());
            return true;
        } catch (AccessDeniedException e) {
            return false;
        }
    }

    /**
     * Anonimizado ou com o acesso desativado pela equipe (como ela atende quem retira o consentimento): nenhum histórico que o cite
     * aparece. O inativo some só da conversa dele; aceite pendente, pausa por atraso, prazo encerrado e a opção da ficha só escondem o que
     * leu dado de saúde.
     */
    private static boolean retirado(Aluno a) {
        return a.isAnonimizado() || a.getAcessoDesativadoMotivo() == MotivoDoAcessoDesativado.MANUAL;
    }

    /** O que vale agora: as permissões, o alcance de todos os alunos e, por aluno, a carteira, a situação e o aceite. */
    private Set<String> provas(Set<UUID> alunoIds) {
        Set<String> provas = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(a -> !PermissoesDoUsuario.ESCOPO_SO_ALUNOS_PROPRIOS.equals(a)) // esta restringe: entra pelo avesso
                .collect(Collectors.toCollection(HashSet::new));
        if (!AlunosDoEscopo.ativo()) provas.add(TODOS_OS_ALUNOS);
        List<Aluno> lista = alunos.findAllById(alunoIds);
        Set<UUID> alcancados = escopo.alcancaveis(alunoIds);
        Set<UUID> barrados = saude.barrados(lista);
        for (Aluno a : lista) {
            if (alcancados.contains(a.getId())) provas.add("carteira " + a.getId());
            if (!a.isAtivo() || retirado(a)) continue;
            provas.add("aluno " + a.getId());
            // o mesmo portão das ferramentas: perdê-lo no meio do turno (aceite, atraso, prazo, ficha) derruba a resposta.
            // Sem conta não há prova a perder: nada de saúde dele chega a ser lido.
            if (!barrados.contains(a.getId())) provas.add("aceite " + a.getId());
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
