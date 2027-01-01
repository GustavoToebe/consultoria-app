package br.com.treinos.api.inscricoes;

import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.inscricoes.Crm.MotivoEncerramento;
import br.com.treinos.api.web.Fuso;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * "Para fazer agora": uma fila só, cada inscrição uma vez, pelo motivo mais urgente. Calculada no servidor para a contagem e
 * a lista baterem. As regras são as que já existem: retorno atrasado ou de hoje, e o "esfriando" ({@link FiltrosDaFila},
 * o mesmo {@code seloEsfriando} do app). Aceitas não entram e a lista de interessados é compartilhada; com a trava "só os próprios
 * alunos", só os motivos de retorno são recortados: contam os retornos de quem pede.
 */
@Service
public class ParaFazerAgoraService {

    /** Na ordem da urgência. */
    public enum Motivo { PAGOU_FALTA_APROVAR, RETORNO_ATRASADO, NOVA_SEM_CONTATO, RETORNO_HOJE, CHAMAR_DE_NOVO, PARADA_SEM_RETORNO }

    /** A única ação principal de cada motivo. */
    public enum Acao { APROVAR, ABRIR_WHATSAPP, MARCAR_RETORNO, REABRIR_E_CHAMAR }

    /**
     * {@code retorno*}: só nos motivos de retorno. {@code motivoEncerramento} e {@code chamarDeNovoEm}: só em
     * {@code CHAMAR_DE_NOVO}. {@code responsavelId}: o do retorno nos motivos de retorno, senão o da inscrição.
     */
    public record Item(UUID inscricaoId, String nome, String whatsapp, SituacaoInscricao situacao, Long versao,
                       Motivo motivo, Acao acao, Instant ultimaAtividadeEm, UUID retornoId, LocalDate retornoData,
                       String retornoDescricao, UUID responsavelId, String responsavelNome,
                       MotivoEncerramento motivoEncerramento, LocalDate chamarDeNovoEm) {
    }

    public record ParaFazer(List<Item> itens, long total) {
    }

    private record Candidata(Inscricao inscricao, Motivo motivo, InscricaoRetorno retorno) {
    }

    private final InscricaoRepository inscricoes;
    private final InscricaoRetornoRepository retornos;
    private final ResponsaveisDaInscricao responsaveis;
    private final InscricaoContatoRepository contatos;
    private final InscricaoEventoRepository eventos;

    ParaFazerAgoraService(InscricaoRepository inscricoes, InscricaoRetornoRepository retornos,
                          ResponsaveisDaInscricao responsaveis, InscricaoContatoRepository contatos,
                          InscricaoEventoRepository eventos) {
        this.inscricoes = inscricoes;
        this.retornos = retornos;
        this.responsaveis = responsaveis;
        this.contatos = contatos;
        this.eventos = eventos;
    }

    /**
     * Do mais urgente ao menos; dentro do motivo, o mais antigo primeiro. Com {@code meus}, o retorno conta pelo dono
     * ({@link InscricaoRetorno#dono}) e o resto pelo responsável da inscrição.
     * shortcut: lê todas as abertas da consultoria e pagina em memória; levar para a consulta se passar de alguns milhares.
     */
    @Transactional(readOnly = true)
    public ParaFazer listar(UUID meus, int pagina, int tamanho) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Instant agora = Instant.now();
        Specification<Inscricao> quais = (root, query, cb) -> cb.or(
                root.get("situacao").in(SituacaoInscricao.ABERTAS),
                cb.and(cb.equal(root.get("situacao"), SituacaoInscricao.DESISTIU),
                        cb.lessThanOrEqualTo(root.<LocalDate>get("chamarDeNovoEm"), hoje)));
        List<Inscricao> lista = inscricoes.findAll(quais);
        Map<UUID, List<InscricaoRetorno>> pendentes = lista.isEmpty() ? Map.of()
                : retornos.pendentesDe(lista.stream().map(Inscricao::getId).toList()).stream()
                        .collect(Collectors.groupingBy(InscricaoRetorno::getInscricaoId));
        Set<UUID> contatadas = contatadas(lista);
        UUID dosRetornos = AlunosDoEscopo.responsavelDoFiltro(meus);
        List<Candidata> fila = new ArrayList<>();
        for (Inscricao i : lista) {
            Candidata c = avaliar(i, pendentes.getOrDefault(i.getId(), List.of()), contatadas.contains(i.getId()), meus,
                    dosRetornos, hoje, agora);
            if (c != null) fila.add(c);
        }
        fila.sort(Comparator.<Candidata, Motivo>comparing(Candidata::motivo)
                .thenComparing(c -> c.retorno() == null ? hoje : c.retorno().getData())
                .thenComparing(c -> c.inscricao().getUltimaAtividadeEm())
                .thenComparing(c -> c.inscricao().getId()));
        int porPagina = Math.clamp(tamanho, 1, 100);
        List<Candidata> corte = fila.stream().skip((long) Math.max(0, pagina) * porPagina).limit(porPagina).toList();
        Map<UUID, String> nomes = responsaveis.nomes(corte.stream().map(c -> dono(c.retorno(), c.inscricao())).toList());
        return new ParaFazer(corte.stream().map(c -> item(c, nomes)).toList(), fila.size());
    }

    /** O motivo mais urgente desta inscrição para quem pede; nulo = nada a fazer. {@code pendentes} vem pela data. */
    private static Candidata avaliar(Inscricao i, List<InscricaoRetorno> pendentes, boolean contatada, UUID meus,
                                     UUID dosRetornos, LocalDate hoje, Instant agora) {
        boolean minha = meus == null || meus.equals(i.getResponsavelId());
        if (i.getSituacao() == SituacaoInscricao.DESISTIU) {
            return minha ? new Candidata(i, Motivo.CHAMAR_DE_NOVO, null) : null;
        }
        if (minha && i.getPagamento().confirmado()) return new Candidata(i, Motivo.PAGOU_FALTA_APROVAR, null);
        InscricaoRetorno primeiro = pendentes.stream().filter(r -> dosRetornos == null || dosRetornos.equals(dono(r, i)))
                .findFirst().orElse(null);
        if (primeiro != null && primeiro.getData().isBefore(hoje)) return new Candidata(i, Motivo.RETORNO_ATRASADO, primeiro);
        boolean emDia = pendentes.stream().anyMatch(r -> !r.getData().isBefore(hoje));
        boolean parada = !emDia && i.getUltimaAtividadeEm().isBefore(agora.minus(i.getSituacao() == SituacaoInscricao.NOVA
                ? FiltrosDaFila.ESFRIA_NOVA : FiltrosDaFila.ESFRIA_EM_ATENDIMENTO));
        if (minha && parada && !contatada && i.getSituacao() == SituacaoInscricao.NOVA) {
            return new Candidata(i, Motivo.NOVA_SEM_CONTATO, null);
        }
        if (primeiro != null && primeiro.getData().equals(hoje)) return new Candidata(i, Motivo.RETORNO_HOJE, primeiro);
        // Com a trava o retorno de um colega não conta como motivo, mas a inscrição também não está "sem retorno".
        return minha && parada && (!AlunosDoEscopo.ativo() || pendentes.isEmpty())
                ? new Candidata(i, Motivo.PARADA_SEM_RETORNO, null) : null;
    }

    /**
     * Quem já abriu o WhatsApp ou registrou um contato no ciclo atual: não é mais "nova sem primeiro contato" (o mesmo
     * primeiro contato dos indicadores, mais o registrado à mão).
     */
    private Set<UUID> contatadas(List<Inscricao> lista) {
        if (lista.isEmpty()) return Set.of();
        List<UUID> ids = lista.stream().map(Inscricao::getId).toList();
        Set<UUID> contatadas = new HashSet<>(eventos.comEventoNoCiclo(Crm.TipoEvento.MENSAGEM_PREPARADA, ids));
        contatadas.addAll(contatos.comContatoNoCiclo(ids));
        return contatadas;
    }

    /** Do retorno nos motivos de retorno, senão o da inscrição. */
    private static UUID dono(InscricaoRetorno r, Inscricao i) {
        return r != null ? r.dono(i) : i.getResponsavelId();
    }

    private static Item item(Candidata c, Map<UUID, String> nomes) {
        Inscricao i = c.inscricao();
        InscricaoRetorno r = c.retorno();
        Acao acao = switch (c.motivo()) {
            case PAGOU_FALTA_APROVAR -> Acao.APROVAR;
            case RETORNO_ATRASADO, NOVA_SEM_CONTATO, RETORNO_HOJE -> Acao.ABRIR_WHATSAPP;
            case PARADA_SEM_RETORNO -> Acao.MARCAR_RETORNO;
            case CHAMAR_DE_NOVO -> Acao.REABRIR_E_CHAMAR;
        };
        boolean chamar = c.motivo() == Motivo.CHAMAR_DE_NOVO;
        UUID dono = dono(r, i);
        return new Item(i.getId(), i.getNome(), i.getWhatsapp(), i.getSituacao(), i.getVersao(), c.motivo(), acao,
                i.getUltimaAtividadeEm(), r == null ? null : r.getId(), r == null ? null : r.getData(),
                r == null ? null : r.getDescricao(), dono, nomes.get(dono), chamar ? i.getMotivoEncerramento() : null,
                chamar ? i.getChamarDeNovoEm() : null);
    }
}
