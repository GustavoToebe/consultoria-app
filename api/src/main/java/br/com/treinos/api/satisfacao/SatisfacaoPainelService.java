package br.com.treinos.api.satisfacao;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.MediaDaArea;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.NotaPorArea;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.Painel;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.PaginaDeRespostas;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.RespostaDaLista;
import br.com.treinos.api.web.Fuso;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * O resultado para o treinador (D6): NPS, faixas, taxa de resposta, média por área e a lista. O período são dias de Brasília
 * (os dois nulos = todo o período; no máximo 366 dias). Sem base, número é {@code null} (o app mostra "—"), nunca 0. O telefone só
 * sai na resposta em que o aluno autorizou contato e que ainda é de um aluno ativo e não anonimizado. Com a trava "só os próprios
 * alunos" ({@link AlunosDoEscopo#responsavelTravado}) a lista e todo número saem só dos alunos de quem pede.
 */
@Service
public class SatisfacaoPainelService {

    static final int POUCAS_RESPOSTAS = 5;
    private static final int JANELA_MAXIMA_DIAS = 366;
    private static final int TAMANHO_MAXIMO = 50;
    private static final Instant DESDE_SEMPRE = Instant.EPOCH;
    private static final Instant ATE_SEMPRE = Instant.parse("3000-01-01T00:00:00Z");

    private final SatisfacaoConviteRepository convites;
    private final SatisfacaoRespostaRepository respostas;
    private final SatisfacaoRespostaAreaRepository areasDaResposta;
    private final AlunoRepository alunos;
    private final UsuarioRepository usuarios;

    public SatisfacaoPainelService(SatisfacaoConviteRepository convites, SatisfacaoRespostaRepository respostas,
                                   SatisfacaoRespostaAreaRepository areasDaResposta, AlunoRepository alunos, UsuarioRepository usuarios) {
        this.convites = convites;
        this.respostas = respostas;
        this.areasDaResposta = areasDaResposta;
        this.alunos = alunos;
        this.usuarios = usuarios;
    }

    @Transactional(readOnly = true)
    public Painel painel(LocalDate de, LocalDate ate) {
        Instant[] janela = janela(de, ate);
        UUID responsavel = AlunosDoEscopo.responsavelTravado();
        List<Integer> notas = respostas.notasNoPeriodo(janela[0], janela[1], responsavel);
        int promotores = (int) notas.stream().filter(n -> n >= 9).count();
        int detratores = (int) notas.stream().filter(n -> n <= 6).count();
        int neutros = notas.size() - promotores - detratores;
        Integer nps = notas.isEmpty() ? null : (int) Math.round((promotores - detratores) * 100.0 / notas.size());
        long convidados = convites.convidadosNoPeriodo(janela[0], janela[1], responsavel);
        long respondidos = convites.respondidosNoPeriodo(janela[0], janela[1], responsavel);
        Double taxa = convidados == 0 ? null : respondidos * 1.0 / convidados;
        return new Painel(notas.size(), nps, promotores, neutros, detratores, convidados, respondidos, taxa,
                respostas.comAtencaoNoPeriodo(janela[0], janela[1], responsavel), notas.size() < POUCAS_RESPOSTAS, medias(janela, responsavel));
    }

    /** Média por área do período, da menor para a maior (sem avaliação por último); N/A fora da média. */
    private List<MediaDaArea> medias(Instant[] janela, UUID responsavel) {
        Map<AreaDeSatisfacao, List<SatisfacaoRespostaArea>> porArea = new EnumMap<>(AreaDeSatisfacao.class);
        for (SatisfacaoRespostaArea a : areasDaResposta.doPeriodo(janela[0], janela[1], responsavel)) {
            AreaDeSatisfacao.ler(a.getAreaCodigo()).ifPresent(area -> porArea.computeIfAbsent(area, k -> new ArrayList<>()).add(a));
        }
        List<MediaDaArea> saida = new ArrayList<>();
        porArea.forEach((area, linhas) -> {
            List<Integer> avaliadas = linhas.stream().filter(l -> !l.isNaoSeAplica()).map(SatisfacaoRespostaArea::getNota).toList();
            Double media = avaliadas.isEmpty() ? null : BigDecimal.valueOf(avaliadas.stream().mapToInt(Integer::intValue).average().orElse(0))
                    .setScale(1, RoundingMode.HALF_UP).doubleValue();
            saida.add(new MediaDaArea(area.name(), area.nome(), media, avaliadas.size(), linhas.size() - avaliadas.size()));
        });
        saida.sort(Comparator.comparing(MediaDaArea::media, Comparator.nullsLast(Comparator.naturalOrder())));
        return saida;
    }

    /** {@code filtro}: TODAS, ATENCAO, CONTATO (autorizou contato) ou PROBLEMA (teve problema); outro valor é 400 {@code FILTRO_INVALIDO}. */
    @Transactional(readOnly = true)
    public PaginaDeRespostas listar(String filtro, LocalDate de, LocalDate ate, int pagina, int tamanho) {
        String f = filtro == null || filtro.isBlank() ? "TODAS" : filtro;
        if (!List.of("TODAS", "ATENCAO", "CONTATO", "PROBLEMA").contains(f)) {
            throw new BadRequestException("Filtro desconhecido.", "FILTRO_INVALIDO");
        }
        Instant[] janela = janela(de, ate);
        Page<SatisfacaoResposta> p = respostas.listar(janela[0], janela[1], f.equals("ATENCAO"), f.equals("CONTATO"), f.equals("PROBLEMA"),
                AlunosDoEscopo.responsavelTravado(), PageRequest.of(Math.max(0, pagina), Math.min(Math.max(1, tamanho), TAMANHO_MAXIMO)));
        List<UUID> alunoIds = p.getContent().stream().map(SatisfacaoResposta::getAlunoId).distinct().toList();
        Map<UUID, Aluno> alunosPorId = alunos.findAllById(alunoIds).stream().collect(Collectors.toMap(Aluno::getId, a -> a));
        Map<UUID, Usuario> usuariosPorId = usuarios.findAllById(alunosPorId.values().stream().map(Aluno::getUsuarioId)
                .filter(java.util.Objects::nonNull).toList()).stream().collect(Collectors.toMap(Usuario::getId, u -> u));
        Map<UUID, List<SatisfacaoRespostaArea>> areas = p.getContent().isEmpty() ? Map.of()
                : areasDaResposta.findByRespostaIdInOrderByOrdemAsc(p.getContent().stream().map(SatisfacaoResposta::getId).toList()).stream()
                        .collect(Collectors.groupingBy(SatisfacaoRespostaArea::getRespostaId, HashMap::new, Collectors.toList()));
        List<RespostaDaLista> itens = p.getContent().stream().map(r -> {
            Aluno a = alunosPorId.get(r.getAlunoId());
            boolean vivo = a != null && a.isAtivo() && !a.isAnonimizado();
            Usuario u = a == null || a.getUsuarioId() == null ? null : usuariosPorId.get(a.getUsuarioId());
            String telefone = vivo && r.isAutorizaContato() && u != null ? u.getTelefone() : null;
            return new RespostaDaLista(r.getId(), r.getAlunoId(), a == null ? null : a.getNome(), a != null && a.isAtivo(),
                    a == null || a.isAnonimizado(), telefone, r.getNotaGeral(), r.getMotivo(), r.isAutorizaContato(), r.isTeveProblema(),
                    r.getRelatoProblema(), r.isAtencao(), r.getCriadoEm(),
                    areas.getOrDefault(r.getId(), List.of()).stream()
                            .map(x -> new NotaPorArea(x.getAreaCodigo(), x.getAreaNome(), x.isNaoSeAplica(), x.getNota())).toList());
        }).toList();
        return new PaginaDeRespostas(itens, p.getTotalElements());
    }

    /** [início, fim) em instantes; dias de Brasília. Os dois nulos = tudo; um só ou fora de 366 dias é 400 {@code PERIODO_INVALIDO}. */
    static Instant[] janela(LocalDate de, LocalDate ate) {
        if (de == null && ate == null) {
            return new Instant[] {DESDE_SEMPRE, ATE_SEMPRE};
        }
        if (de == null || ate == null || de.isAfter(ate) || ChronoUnit.DAYS.between(de, ate) >= JANELA_MAXIMA_DIAS) {
            throw new BadRequestException("Escolha um período de até " + JANELA_MAXIMA_DIAS + " dias, ou todo o período.", "PERIODO_INVALIDO");
        }
        return new Instant[] {de.atStartOfDay(Fuso.BRASILIA).toInstant(), ate.plusDays(1).atStartOfDay(Fuso.BRASILIA).toInstant()};
    }
}
