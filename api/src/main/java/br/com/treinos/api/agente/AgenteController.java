package br.com.treinos.api.agente;

import br.com.treinos.api.agente.AgenteDtos.Alteracao;
import br.com.treinos.api.agente.AgenteDtos.AvaliarResposta;
import br.com.treinos.api.agente.AgenteDtos.ConfirmarProposta;
import br.com.treinos.api.agente.AgenteDtos.ConversaCriada;
import br.com.treinos.api.agente.AgenteDtos.ConversaDetalhe;
import br.com.treinos.api.agente.AgenteDtos.ConversaResumo;
import br.com.treinos.api.agente.AgenteDtos.EnviarMensagem;
import br.com.treinos.api.agente.AgenteDtos.Escolhas;
import br.com.treinos.api.agente.AgenteDtos.NovaConversa;
import br.com.treinos.api.agente.AgenteDtos.PararPedido;
import br.com.treinos.api.agente.AgenteDtos.PropostaDoPlano;
import br.com.treinos.api.agente.AgenteDtos.RespostaDoAgente;
import br.com.treinos.api.agente.AgenteDtos.SaldoDeCreditos;
import br.com.treinos.api.agente.AgenteDtos.SaudeNaConversa;
import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Assistente operacional de IA: conversa, propostas, créditos e Desfazer. Conversa é só de quem a abriu (404 para os outros). Toda resposta
 * é {@code no-store} (tem texto de plano e de aluno). Conversa, créditos e Desfazer pedem {@code AGENTE_USAR}; identidade e avatar, só o papel. A permissão de cada ação do assistente é conferida por ferramenta.
 */
@RestController
@ExigeAgente
public class AgenteController {

    /** Cada mensagem gasta créditos da consultoria: o papel não basta, o perfil precisa de {@code AGENTE_USAR} (só o Administrador a tem por padrão). */
    private static final String USAR = "hasRole('TREINADOR') and hasAuthority('PERM_AGENTE_USAR')";

    private final AgenteService agente;
    private final PropostasDoAgente propostas;
    private final MemoriaDoAgente memoria;

    public AgenteController(AgenteService agente, PropostasDoAgente propostas, MemoriaDoAgente memoria) {
        this.agente = agente;
        this.propostas = propostas;
        this.memoria = memoria;
    }

    @PreAuthorize(USAR)
    @PostMapping("/agente/conversas")
    public ResponseEntity<ConversaCriada> criarConversa(@RequestBody(required = false) NovaConversa corpo) {
        UUID id = agente.criarConversa(corpo == null ? null : corpo.alunoId());
        return semCache(new ConversaCriada(id));
    }

    @PreAuthorize(USAR)
    @GetMapping("/agente/conversas")
    public ResponseEntity<List<ConversaResumo>> conversas() {
        return semCache(agente.conversas());
    }

    @PreAuthorize(USAR)
    @GetMapping("/agente/conversas/{id}")
    public ResponseEntity<ConversaDetalhe> conversa(@PathVariable UUID id) {
        return semCache(agente.conversa(id));
    }

    @PreAuthorize(USAR)
    @PostMapping("/agente/conversas/{id}/mensagens")
    public ResponseEntity<RespostaDoAgente> enviar(@PathVariable UUID id, @RequestBody @Valid EnviarMensagem corpo) {
        return semCache(agente.enviar(id, corpo.texto(), corpo.forca(), corpo.pedidoId()));
    }

    /** O Parar de verdade: o turno daquele pedido não faz nova chamada. A conversa é só de quem a abriu (404). */
    @PreAuthorize(USAR)
    @PostMapping("/agente/conversas/{id}/parar")
    public ResponseEntity<Void> parar(@PathVariable UUID id, @RequestBody @Valid PararPedido corpo) {
        agente.parar(id, corpo.pedidoId());
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PreAuthorize(USAR)
    @PutMapping("/agente/mensagens/{id}/avaliacao")
    public ResponseEntity<Void> avaliar(@PathVariable UUID id, @RequestBody @Valid AvaliarResposta corpo) {
        agente.avaliar(id, corpo);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PreAuthorize(USAR)
    @GetMapping("/agente/alunos/{alunoId}/saude")
    public ResponseEntity<SaudeNaConversa> saudeDoAluno(@PathVariable UUID alunoId) {
        return semCache(new SaudeNaConversa(agente.saudeBloqueada(alunoId)));
    }

    @PreAuthorize(USAR)
    @GetMapping("/agente/creditos")
    public ResponseEntity<SaldoDeCreditos> creditos() {
        var s = agente.saldo();
        return semCache(new SaldoDeCreditos(s.franquiaMensal(), s.usadosNoCiclo(), s.disponivelMensal(), s.saldoAvulso(),
                s.disponivelTotal(), s.percentualDisponivel(), s.renovaEm()));
    }

    @PreAuthorize(USAR)
    @PostMapping("/agente/alteracoes/{id}/desfazer")
    public ResponseEntity<Alteracao> desfazer(@PathVariable UUID id) {
        return semCache(agente.desfazer(id));
    }

    // propostas: só de quem conversou (404 para os outros); permissão, carteira e versão do plano são conferidas no serviço
    @PreAuthorize(USAR)
    @GetMapping("/agente/propostas/{id}")
    public ResponseEntity<PropostaDoPlano> proposta(@PathVariable UUID id) {
        return semCache(propostas.ver(id));
    }

    /** Aplica no rascunho exatamente o que a prévia mostrou; o corpo só escolhe a pasta de um plano novo. Nunca publica. */
    @PreAuthorize(USAR)
    @PostMapping("/agente/propostas/{id}/confirmar")
    public ResponseEntity<PropostaDoPlano> confirmarProposta(@PathVariable UUID id,
                                                             @RequestBody(required = false) ConfirmarProposta corpo) {
        return semCache(propostas.confirmar(id, corpo == null ? null : corpo.pastaId()));
    }

    /** Plano novo: o que usar no lugar de cada item não encontrado. Devolve a prévia atualizada. */
    @PreAuthorize(USAR)
    @PostMapping("/agente/propostas/{id}/escolhas")
    public ResponseEntity<PropostaDoPlano> escolher(@PathVariable UUID id, @RequestBody @Valid Escolhas corpo) {
        return semCache(propostas.escolher(id, corpo.escolhas()));
    }

    @PreAuthorize(USAR)
    @PostMapping("/agente/propostas/{id}/recusar")
    public ResponseEntity<PropostaDoPlano> recusarProposta(@PathVariable UUID id) {
        return semCache(propostas.recusar(id));
    }

    /** Nome, estilo de avatar e tom: qualquer pessoa da equipe vê (o painel mostra o assistente). */
    @PreAuthorize("hasRole('TREINADOR')")
    @GetMapping("/agente/configuracao")
    public ResponseEntity<MemoriaDoAgente.Identidade> identidade() {
        return semCache(memoria.identidade());
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @GetMapping("/agente/configuracao/avatar")
    public ResponseEntity<byte[]> avatar() {
        var a = memoria.avatar();
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(a.tipo())).cacheControl(CacheControl.noStore()).body(a.bytes());
    }

    private static <T> ResponseEntity<T> semCache(T corpo) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(corpo);
    }
}
