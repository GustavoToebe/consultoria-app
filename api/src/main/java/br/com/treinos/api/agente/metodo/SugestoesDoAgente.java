package br.com.treinos.api.agente.metodo;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agente.fontes.FontesDoAgente;
import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.agente.identidade.Secao;
import br.com.treinos.api.agente.metodo.AgenteSugestao.Origem;
import br.com.treinos.api.agente.metodo.AgenteSugestao.Situacao;
import br.com.treinos.api.agente.metodo.ContagensDosPlanos.Candidata;
import br.com.treinos.api.agente.metodo.MetodoDtos.Sugestao;
import br.com.treinos.api.agente.metodo.MetodoDtos.Sugestoes;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/**
 * "O que o Over percebeu": sugestão só vira combinado pelo aceite, e a recusada não volta (a chave é o texto). As das contas são
 * refeitas quando a tela abre (a que deixou de valer some, se ainda não foi decidida); as das fontes nascem na leitura delas.
 */
@Service
public class SugestoesDoAgente {

    public static final int POR_FONTE = 5;

    /** Sugestão lida de uma fonte; {@code onde}: "p. 3" ou "parte 2". */
    public record DaFonte(Secao secao, String texto, String onde) {
        @Override
        public String toString() {
            return "DaFonte[" + secao + "]";
        }
    }

    private final AgenteSugestaoRepository sugestoes;
    private final ContagensDosPlanos contagens;
    private final MemoriaDoAgente memoria;
    private final FontesDoAgente fontes;
    private final ConsultoriaRepository consultorias;
    private final Auditoria auditoria;
    private final TransactionTemplate transacao;

    SugestoesDoAgente(AgenteSugestaoRepository sugestoes, ContagensDosPlanos contagens, MemoriaDoAgente memoria, FontesDoAgente fontes,
                      ConsultoriaRepository consultorias, Auditoria auditoria, PlatformTransactionManager transacoes) {
        this.sugestoes = sugestoes;
        this.contagens = contagens;
        this.memoria = memoria;
        this.fontes = fontes;
        this.consultorias = consultorias;
        this.auditoria = auditoria;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /** As pendentes; desligado, nem conta. */
    public Sugestoes listar() {
        if (!memoria.sugestoesAtivas()) return new Sugestoes(false, List.of());
        List<Candidata> candidatas = contagens.calcular(); // fora da trava da consultoria
        return transacao.execute(s -> {
            consultorias.travar(TenantContext.get());
            sincronizar(candidatas);
            return new Sugestoes(true, pendentes());
        });
    }

    /** Aceita como está ou editada; aceitar de novo não grava outra vez. */
    @Transactional
    public Sugestao aceitar(UUID id, Secao secao, String texto, UUID usuarioId) {
        AgenteSugestao s = travada(id);
        if (s.situacao == Situacao.RECUSADA) throw jaDecidida();
        if (s.situacao == Situacao.PENDENTE) {
            Secao para = secao == null ? s.secao : secao;
            var guardada = memoria.guardar(null, para, texto == null ? s.texto : texto, usuarioId);
            s.secao = guardada.secao();
            s.texto = guardada.texto();
            s.decidir(Situacao.ACEITA, Instant.now());
            auditoria.registrarEvento("AGENTE_SUGESTAO_ACEITA", "AGENTE_SUGESTAO", id, "Aceitou uma sugestão do assistente.");
        }
        return dto(s, s.motivo);
    }

    @Transactional
    public void recusar(UUID id) {
        AgenteSugestao s = travada(id);
        if (s.situacao == Situacao.ACEITA) throw jaDecidida();
        if (s.situacao == Situacao.PENDENTE) {
            s.decidir(Situacao.RECUSADA, Instant.now());
            auditoria.registrarEvento("AGENTE_SUGESTAO_RECUSADA", "AGENTE_SUGESTAO", id, "Recusou uma sugestão do assistente.");
        }
    }

    /** Dentro da transação da leitura da fonte, com a consultoria já travada. */
    @Transactional
    public void daFonte(UUID fonteId, List<DaFonte> lidas) {
        Predicate<String> aceitavel = memoria.aceitavel();
        Set<String> combinados = combinados();
        for (DaFonte d : lidas) {
            String chave = MemoriaDoAgente.normalizar(d.texto());
            if (!aceitavel.test(d.texto()) || combinados.contains(chave) || sugestoes.findByChave(chave).isPresent()) continue;
            sugestoes.saveAndFlush(new AgenteSugestao(chave, d.secao(), d.texto(), d.onde(), Origem.FONTE, fonteId, Instant.now()));
        }
    }

    /** Já é um combinado ou já foi recusada: o chat não oferece de novo. */
    @Transactional(readOnly = true)
    public boolean jaConhecida(String texto) {
        String chave = MemoriaDoAgente.normalizar(texto);
        return combinados().contains(chave)
                || sugestoes.findByChave(chave).filter(s -> s.situacao == Situacao.RECUSADA).isPresent();
    }

    private void sincronizar(List<Candidata> candidatas) {
        Predicate<String> aceitavel = memoria.aceitavel();
        Set<String> combinados = combinados();
        Map<String, Candidata> valem = new LinkedHashMap<>();
        for (Candidata c : candidatas) {
            String chave = MemoriaDoAgente.normalizar(c.texto());
            if (aceitavel.test(c.texto()) && !combinados.contains(chave)) valem.putIfAbsent(chave, c);
        }
        for (AgenteSugestao s : sugestoes.findAllByOrderByCriadaEmAsc()) {
            Candidata c = valem.remove(s.chave);
            if (s.situacao != Situacao.PENDENTE || s.origem == Origem.FONTE) continue;
            if (c == null) sugestoes.delete(s);
            else {
                s.motivo = c.motivo();
                s.origem = c.origem();
            }
        }
        Instant agora = Instant.now();
        int i = 0;
        for (var c : valem.entrySet()) {
            sugestoes.save(new AgenteSugestao(c.getKey(), c.getValue().secao(), c.getValue().texto(), c.getValue().motivo(),
                    c.getValue().origem(), null, agora.plusNanos(1000L * i++)));
        }
        sugestoes.flush();
    }

    /** O que hoje ainda pode ser mostrado: aluno cadastrado depois, combinado já escrito à mão e fonte excluída ficam de fora. */
    private List<Sugestao> pendentes() {
        Predicate<String> aceitavel = memoria.aceitavel();
        Set<String> combinados = combinados();
        List<AgenteSugestao> abertas = sugestoes.findAllByOrderByCriadaEmAsc().stream()
                .filter(s -> s.situacao == Situacao.PENDENTE && aceitavel.test(s.texto) && !combinados.contains(s.chave)).toList();
        Map<UUID, String> nomes = fontes.nomes(abertas.stream().map(s -> s.fonteId).filter(Objects::nonNull).distinct().toList());
        return abertas.stream().filter(s -> s.origem != Origem.FONTE || nomes.containsKey(s.fonteId))
                .map(s -> dto(s, s.origem == Origem.FONTE ? "Visto na fonte \"" + nomes.get(s.fonteId) + "\", " + s.motivo + "."
                        : s.motivo)).toList();
    }

    private Set<String> combinados() {
        return memoria.preferencias().stream().map(p -> MemoriaDoAgente.normalizar(p.texto())).collect(Collectors.toSet());
    }

    private AgenteSugestao travada(UUID id) {
        consultorias.travar(TenantContext.get());
        return sugestoes.findById(id).orElseThrow(() -> new NaoEncontradoException("Sugestão não encontrada."));
    }

    private static ConflictException jaDecidida() {
        return new ConflictException("Esta sugestão já foi decidida.", "SUGESTAO_JA_DECIDIDA");
    }

    private static Sugestao dto(AgenteSugestao s, String motivo) {
        // os motivos contados dizem "N de TOTAL alunos" da consultoria inteira; o da fonte só cita o arquivo
        String visivel = AlunosDoEscopo.ativo() && s.origem != Origem.FONTE ? "Percebido no uso da consultoria." : motivo;
        return new Sugestao(s.id, s.secao, s.texto, visivel, s.origem);
    }
}
