package br.com.treinos.api.painel;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.TelefoneDoAluno;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.cardio.RegistroCardioRepository;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.execucao.IndiceVersao;
import br.com.treinos.api.execucao.IndicesDeVersao;
import br.com.treinos.api.pastas.PastaVigente;
import br.com.treinos.api.reengajamento.AvisosDeReengajamento;
import br.com.treinos.api.reengajamento.ReengajamentoConfiguracao;
import br.com.treinos.api.reengajamento.ReengajamentoConfiguracaoRepository;
import br.com.treinos.api.reengajamento.TextoDoReengajamento;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tags.TagsDeAlunoDtos.TagResumo;
import br.com.treinos.api.tags.TagsDeAlunoService;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.web.Fuso;
import br.com.plataforma.comum.web.BadRequestException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * "Sem registro" (14/12, `docs/planos/sem-registro-cartao-e-tela-14-12.md`): a regra única de quem parou de registrar treino,
 * usada pelo {@code /painel} (cartão do Início e quadro do Treinos), pela tela própria ({@code GET /painel/sem-registro}) e pelo
 * selo do menu. Entra o aluno ativo do escopo, com acesso ao app, que já recebeu treino publicado e cujo dia de referência (o
 * último registro ou, sem nenhum, o dia do primeiro treino publicado, em Brasília) é anterior a hoje − N. Quem nunca recebeu
 * treino publicado não entra: não tem como treinar (decisão do Gustavo, 14/12). Os dias contam do dia de referência; a lista sai
 * com mais dias primeiro e, no empate, por nome. Nada aqui vai a log (nome e telefone são dado pessoal).
 *
 * <p>Cardio por conta própria também é registro (28/12): só adianta o dia de referência de quem já teria um (nunca põe ninguém
 * na lista). Automações e o painel herdam, por usarem {@link #parados}.
 */
@Service
public class SemRegistroService {

    /** Janela do "Voltaram a registrar" e do "Aviso automático enviado": hoje e os 6 dias antes. */
    public static final int JANELA_EM_DIAS = 7;

    /** Um aluno parado: {@code planoDesde} só quando nunca registrou (o dia do primeiro treino publicado). */
    public record Parado(Aluno aluno, LocalDate ultimoRegistro, LocalDate planoDesde, int dias) {
        @Override
        public String toString() {
            return "Parado[...]";
        }
    }

    /**
     * Por que está sem registro, para a conversa ser a certa: nunca abriu uma sessão no app (mesmo com histórico trazido de
     * fora), entrou e não registrou, ou registrava e parou (cardio por conta própria conta como registro).
     */
    public enum Motivo {
        NUNCA_ENTROU, NAO_REGISTROU, PAROU
    }

    public record PastaRef(UUID id, String titulo) {
    }

    public record Responsavel(UUID id, String nome) {
    }

    /** Linha da tela. {@code telefone} só com {@code ALUNO_LER} (a regra da ficha, que a rota já exige). */
    public record Item(UUID id, String nome, LocalDate ultimoRegistro, String ultimaSessao, LocalDate planoDesde, int dias,
                       Motivo motivo, Instant avisoEnviadoEm, String telefone, PastaRef pasta, Responsavel responsavel, List<TagResumo> tags) {
        @Override
        public String toString() {
            return "Item[...]";
        }
    }

    /** Voltou a registrar nos últimos 7 dias depois de ficar mais de N dias parado: o dia da volta e quantos dias ficou parado. */
    public record Voltou(UUID id, String nome, LocalDate voltouEm, int diasParado) {
        @Override
        public String toString() {
            return "Voltou[...]";
        }
    }

    /**
     * A tela: os parados (todos, sem teto), os que voltaram, quantos avisos automáticos saíram nos 7 dias e o texto do "Aviso
     * para quem sumiu" (o configurado, ou o padrão) com a consultoria já trocada; o app troca o {@code {primeiro_nome}}.
     */
    public record Tela(int dias, long total, List<Item> itens, List<Voltou> voltaram, long avisosEnviados7Dias, String mensagem) {
    }

    private final AlunoRepository alunos;
    private final ExecucaoSerieRepository execucoes;
    private final RegistroCardioRepository cardios;
    private final PlanoTreinoRepository planos;
    private final IndicesDeVersao indices;
    private final AvisosDeReengajamento avisos;
    private final PastaVigente pastaVigente;
    private final TagsDeAlunoService tags;
    private final UsuarioRepository usuarios;
    private final ConsultoriaRepository consultorias;
    private final ReengajamentoConfiguracaoRepository configuracoes;

    public SemRegistroService(AlunoRepository alunos, ExecucaoSerieRepository execucoes, RegistroCardioRepository cardios,
                              PlanoTreinoRepository planos, IndicesDeVersao indices, AvisosDeReengajamento avisos, PastaVigente pastaVigente,
                              TagsDeAlunoService tags, UsuarioRepository usuarios, ConsultoriaRepository consultorias,
                              ReengajamentoConfiguracaoRepository configuracoes) {
        this.alunos = alunos;
        this.execucoes = execucoes;
        this.cardios = cardios;
        this.planos = planos;
        this.indices = indices;
        this.avisos = avisos;
        this.pastaVigente = pastaVigente;
        this.tags = tags;
        this.usuarios = usuarios;
        this.consultorias = consultorias;
        this.configuracoes = configuracoes;
    }

    static void conferirDias(int dias) {
        if (dias < 1 || dias > PainelService.DIAS_SEM_REGISTRO_MAXIMO) {
            throw new BadRequestException("Dias sem registro precisa estar entre 1 e " + PainelService.DIAS_SEM_REGISTRO_MAXIMO + ".");
        }
    }

    /** Ativos do escopo com acesso ao app: só eles registram (a mesma base do {@code /painel}). */
    static List<Aluno> acompanhados(AlunoRepository alunos, boolean meus) {
        UUID responsavel = AlunosDoEscopo.responsavel(meus, meus ? ((UsuarioAutenticado) SecurityContextHolder.getContext()
                .getAuthentication().getPrincipal()).usuarioId() : null);
        return alunos.ativosDoEscopo(responsavel).stream().filter(a -> a.getUsuarioId() != null).toList();
    }

    /** A regra, sobre os acompanhados; {@code ultimo} é o último dia com série, já lido por quem chama. */
    public List<Parado> parados(List<Aluno> acompanhados, Map<UUID, LocalDate> ultimo, int dias, LocalDate hoje) {
        List<UUID> nunca = acompanhados.stream().map(Aluno::getId).filter(id -> ultimo.get(id) == null).toList();
        Map<UUID, LocalDate> planoDesde = new HashMap<>();
        if (!nunca.isEmpty()) {
            planos.primeiraPublicacao(nunca).forEach(p -> planoDesde.put(p.alunoId(), p.publicadoEm().atZone(Fuso.BRASILIA).toLocalDate()));
        }
        Map<UUID, LocalDate> avulso = new HashMap<>();
        if (!acompanhados.isEmpty()) {
            cardios.ultimoAvulso(acompanhados.stream().map(Aluno::getId).toList()).forEach(c -> avulso.put(c.alunoId(), c.data()));
        }
        LocalDate limite = hoje.minusDays(dias);
        List<Parado> lista = new ArrayList<>();
        for (Aluno a : acompanhados) {
            LocalDate u = ultimo.get(a.getId());
            LocalDate referencia = u != null ? u : planoDesde.get(a.getId());
            LocalDate c = avulso.get(a.getId());
            if (referencia != null && c != null && !c.isBefore(referencia)) {
                u = c;
                referencia = c;
            }
            if (referencia != null && referencia.isBefore(limite)) {
                lista.add(new Parado(a, u, u == null ? referencia : null, (int) ChronoUnit.DAYS.between(referencia, hoje)));
            }
        }
        // Mais dias primeiro; no empate, a ordem de nome que a consulta dos alunos já trouxe (sort estável).
        lista.sort(Comparator.comparingInt(Parado::dias).reversed());
        return lista;
    }

    private Map<UUID, LocalDate> ultimos(List<Aluno> acompanhados) {
        Map<UUID, LocalDate> ultimo = new HashMap<>();
        if (!acompanhados.isEmpty()) {
            execucoes.ultimoRegistro(acompanhados.stream().map(Aluno::getId).toList()).forEach(u -> ultimo.put(u.alunoId(), u.data()));
        }
        return ultimo;
    }

    /** Só o número (selo do menu): a mesma regra do cartão. */
    @Transactional(readOnly = true)
    public long contar(boolean meus, int dias) {
        conferirDias(dias);
        List<Aluno> base = acompanhados(alunos, meus);
        return parados(base, ultimos(base), dias, LocalDate.now(Fuso.BRASILIA)).size();
    }

    @Transactional(readOnly = true)
    public Tela tela(boolean meus, int dias) {
        conferirDias(dias);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        UUID consultoriaId = TenantContext.get();
        List<Aluno> base = acompanhados(alunos, meus);
        Map<UUID, LocalDate> ultimo = ultimos(base);
        List<Parado> parados = parados(base, ultimo, dias, hoje);
        List<UUID> ids = parados.stream().map(p -> p.aluno().getId()).toList();

        Map<UUID, LocalDate> comRegistro = new HashMap<>();
        parados.stream().filter(p -> p.ultimoRegistro() != null).forEach(p -> comRegistro.put(p.aluno().getId(), p.ultimoRegistro()));
        Map<UUID, Instant> avisados = avisos.doSumicoAtual(consultoriaId, comRegistro);
        Map<UUID, String> telefones = ids.isEmpty() ? Map.of() : alunos.telefones(ids).stream()
                .filter(t -> t.telefone() != null).collect(Collectors.toMap(TelefoneDoAluno::alunoId, TelefoneDoAluno::telefone, (x, y) -> x));
        Map<UUID, List<TagResumo>> tagsDosAlunos = ids.isEmpty() ? Map.of() : tags.dosAlunos(ids);
        Map<UUID, String> sessoes = sessoesDoUltimoDia(comRegistro.keySet());
        // Último registro que não é o dia de nenhuma série é o do cardio: a sessão lida seria de outro dia.
        comRegistro.forEach((id, dia) -> {
            if (!dia.equals(ultimo.get(id))) {
                sessoes.put(id, "Cardio avulso");
            }
        });
        List<UUID> responsaveis = parados.stream().map(p -> p.aluno().getResponsavelId()).filter(Objects::nonNull).distinct().toList();
        Map<UUID, String> nomesDaEquipe = responsaveis.isEmpty() ? Map.of() : usuarios.findAllById(responsaveis).stream()
                .collect(Collectors.toMap(Usuario::getId, Usuario::getNome));

        // Só os usuários dos alunos já filtrados pelo escopo; a data do login não sai da API, só o motivo.
        List<UUID> usuariosDosParados = parados.stream().map(p -> p.aluno().getUsuarioId()).toList();
        Set<UUID> jaEntraram = usuariosDosParados.isEmpty() ? Set.of() : usuarios.findAllById(usuariosDosParados).stream()
                .filter(u -> u.getUltimoLoginEm() != null).map(Usuario::getId).collect(Collectors.toSet());

        List<Item> itens = parados.stream().map(p -> {
            Aluno a = p.aluno();
            // shortcut: uma consulta de pasta vigente por aluno parado; trocar por consulta em lote se a lista passar de algumas centenas.
            PastaRef pasta = pastaVigente.ativa(a.getId()).map(x -> new PastaRef(x.getId(), x.getTitulo())).orElse(null);
            String nomeResp = a.getResponsavelId() == null ? null : nomesDaEquipe.get(a.getResponsavelId());
            Motivo motivo = !jaEntraram.contains(a.getUsuarioId()) ? Motivo.NUNCA_ENTROU
                    : p.ultimoRegistro() == null ? Motivo.NAO_REGISTROU : Motivo.PAROU;
            return new Item(a.getId(), a.getNome(), p.ultimoRegistro(), sessoes.get(a.getId()), p.planoDesde(), p.dias(), motivo,
                    avisados.get(a.getId()), telefones.get(a.getId()), pasta,
                    nomeResp == null ? null : new Responsavel(a.getResponsavelId(), nomeResp), tagsDosAlunos.getOrDefault(a.getId(), List.of()));
        }).toList();

        Instant inicioDaJanela = hoje.minusDays(JANELA_EM_DIAS - 1L).atStartOfDay(Fuso.BRASILIA).toInstant();
        long enviados = avisos.enviadosDesde(consultoriaId, base.stream().map(Aluno::getId).toList(), inicioDaJanela);
        return new Tela(dias, itens.size(), itens, voltaram(base, dias, hoje), enviados, mensagem());
    }

    private Map<UUID, String> sessoesDoUltimoDia(java.util.Collection<UUID> ids) {
        if (ids.isEmpty()) {
            return new HashMap<>();
        }
        List<ExecucaoSerieRepository.SessaoDoUltimoDia> linhas = execucoes.sessoesDoUltimoDia(ids);
        Map<UUID, IndiceVersao> indice = indices.carregar(linhas.stream().map(ExecucaoSerieRepository.SessaoDoUltimoDia::planoVersaoId).distinct().toList());
        Map<UUID, String> porAluno = new HashMap<>();
        for (ExecucaoSerieRepository.SessaoDoUltimoDia l : linhas) {
            IndiceVersao i = indice.get(l.planoVersaoId());
            String nome = i == null ? null : i.nomeSessao(l.sessaoUid());
            // Duas sessões no mesmo dia: os dois nomes, em ordem, sem repetir.
            if (nome != null) {
                porAluno.merge(l.alunoId(), nome, (x, y) -> x.equals(y) ? x : String.join(" + ", new java.util.TreeSet<>(List.of(x, y))));
            }
        }
        return porAluno;
    }

    /**
     * Voltaram a registrar: entre os acompanhados, quem tem registro nos últimos 7 dias num dia que vem mais de N dias depois do
     * registro anterior (ou, sem registro anterior, do primeiro treino publicado). Vale a volta mais recente da janela.
     */
    List<Voltou> voltaram(List<Aluno> base, int dias, LocalDate hoje) {
        if (base.isEmpty()) {
            return List.of();
        }
        LocalDate inicio = hoje.minusDays(JANELA_EM_DIAS - 1L);
        List<UUID> ids = base.stream().map(Aluno::getId).toList();
        Map<UUID, List<LocalDate>> naJanela = new HashMap<>();
        execucoes.diasComRegistro(ids, inicio).forEach(r -> naJanela.computeIfAbsent(r.alunoId(), k -> new ArrayList<>()).add(r.data()));
        cardios.diasComAvulso(ids, inicio).forEach(r -> naJanela.computeIfAbsent(r.alunoId(), k -> new ArrayList<>()).add(r.data()));
        if (naJanela.isEmpty()) {
            return List.of();
        }
        Map<UUID, LocalDate> antes = new HashMap<>();
        execucoes.ultimoRegistroAntes(naJanela.keySet(), inicio).forEach(r -> antes.put(r.alunoId(), r.data()));
        Map<UUID, LocalDate> plano = new HashMap<>();
        List<UUID> semAntes = naJanela.keySet().stream().filter(id -> !antes.containsKey(id)).toList();
        if (!semAntes.isEmpty()) {
            planos.primeiraPublicacao(semAntes).forEach(p -> plano.put(p.alunoId(), p.publicadoEm().atZone(Fuso.BRASILIA).toLocalDate()));
        }
        Map<UUID, LocalDate> avulsoAntes = new HashMap<>();
        cardios.ultimoAvulsoAntes(naJanela.keySet(), inicio).forEach(r -> avulsoAntes.put(r.alunoId(), r.data()));
        List<Voltou> lista = new ArrayList<>();
        for (Aluno a : base) {
            List<LocalDate> datas = naJanela.get(a.getId());
            if (datas == null) {
                continue;
            }
            datas.sort(Comparator.naturalOrder());
            LocalDate anterior = antes.containsKey(a.getId()) ? antes.get(a.getId()) : plano.get(a.getId());
            // Sem série nem treino publicado (só cardio avulso): nunca esteve parado, então não "voltou".
            if (anterior == null) {
                continue;
            }
            LocalDate c = avulsoAntes.get(a.getId());
            if (c != null && c.isAfter(anterior)) {
                anterior = c;
            }
            Voltou volta = null;
            for (LocalDate d : datas) {
                if (anterior.isBefore(d.minusDays(dias))) {
                    volta = new Voltou(a.getId(), a.getNome(), d, (int) ChronoUnit.DAYS.between(anterior, d));
                }
                if (d.isAfter(anterior)) {
                    anterior = d;
                }
            }
            if (volta != null) {
                lista.add(volta);
            }
        }
        lista.sort(Comparator.comparing(Voltou::voltouEm).reversed());
        return lista;
    }

    private String mensagem() {
        String texto = configuracoes.daConsultoria().map(ReengajamentoConfiguracao::getTexto).filter(t -> t != null && !t.isBlank())
                .orElse(TextoDoReengajamento.PADRAO);
        String consultoria = consultorias.findById(TenantContext.get()).map(Consultoria::getNome).orElse("");
        return texto.replace("{consultoria}", consultoria);
    }
}
