package br.com.treinos.api.agente;

import br.com.treinos.api.agente.AgenteDtos.AcaoProposta;
import br.com.treinos.api.agente.AgenteDtos.Alteracao;
import br.com.treinos.api.agente.AgenteDtos.ConfirmarProposta;
import br.com.treinos.api.agente.AgenteDtos.ConversaCriada;
import br.com.treinos.api.agente.AgenteDtos.ConversaDetalhe;
import br.com.treinos.api.agente.AgenteDtos.ConversaResumo;
import br.com.treinos.api.agente.AgenteDtos.EnviarMensagem;
import br.com.treinos.api.agente.AgenteDtos.NovaConversa;
import br.com.treinos.api.agente.AgenteDtos.PropostaLiberada;
import br.com.treinos.api.agente.AgenteDtos.RespostaDoAgente;
import br.com.treinos.api.agente.AgenteDtos.SaldoDeCreditos;
import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Assistente operacional de IA: conversa, créditos e Desfazer. Conversa é só de quem a abriu (404 para os outros). Toda resposta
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
        UUID id = agente.criarConversa(corpo == null ? null : corpo.alunoContextoId());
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
        return semCache(agente.enviar(id, corpo.texto(), corpo.alunoContextoId()));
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

    // ações sensíveis: só a própria pessoa (404 para os outros); a permissão de cada ação é conferida no serviço
    @PreAuthorize(USAR)
    @GetMapping("/agente/propostas/{id}")
    public ResponseEntity<AcaoProposta> proposta(@PathVariable UUID id) {
        return semCache(propostas.ver(id));
    }

    /** Etapa 1 devolve a {@link AcaoProposta} relida; etapa 2, a {@link PropostaLiberada} com a requisição a fazer uma vez. */
    @PreAuthorize(USAR)
    @PostMapping("/agente/propostas/{id}/confirmar")
    public ResponseEntity<?> confirmarProposta(@PathVariable UUID id, @RequestBody @Valid ConfirmarProposta corpo) {
        return corpo.etapa() == 1 ? semCache(propostas.confirmar(id))
                : semCache(new PropostaLiberada(propostas.reconfirmar(id, corpo.nomeDigitado())));
    }

    @PreAuthorize(USAR)
    @PostMapping("/agente/propostas/{id}/recusar")
    public ResponseEntity<AcaoProposta> recusarProposta(@PathVariable UUID id) {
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
