package br.com.treinos.api.satisfacao;

import br.com.treinos.api.push.PushDeSatisfacao;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.ConfiguracaoRequest;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.ConfiguracaoResponse;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.PaginaDeRespostas;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.Painel;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.PedirResponse;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.PreviaDoPedido;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

/**
 * Pesquisa de satisfação, lado da equipe. Ler: {@code SATISFACAO_LER}; ligar, configurar e pedir: {@code SATISFACAO_ALTERAR}. Nenhum
 * perfil padrão as tem (só o Administrador). Respostas levam texto livre do aluno: {@code no-store}.
 */
@RestController
public class SatisfacaoController {

    private static final String LER = "hasAuthority('PERM_SATISFACAO_LER')";
    private static final String ALTERAR = "hasAuthority('PERM_SATISFACAO_ALTERAR')";

    private final SatisfacaoConfiguracaoService configuracao;
    private final SatisfacaoPedidoService pedidos;
    private final SatisfacaoPainelService painel;
    private final PushDeSatisfacao push;

    public SatisfacaoController(SatisfacaoConfiguracaoService configuracao, SatisfacaoPedidoService pedidos,
                                SatisfacaoPainelService painel, PushDeSatisfacao push) {
        this.configuracao = configuracao;
        this.pedidos = pedidos;
        this.painel = painel;
        this.push = push;
    }

    @PreAuthorize(LER)
    @GetMapping("/satisfacao/configuracao")
    public ConfiguracaoResponse obter() {
        return configuracao.obter();
    }

    @PreAuthorize(ALTERAR)
    @PutMapping("/satisfacao/configuracao")
    public ConfiguracaoResponse salvar(@Valid @RequestBody ConfiguracaoRequest r) {
        return configuracao.salvar(r);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/satisfacao/pedir")
    public PedirResponse pedir(@AuthenticationPrincipal UsuarioAutenticado eu) {
        SatisfacaoPedidoService.Pedido pedido = pedidos.pedir();
        // Depois do commit dos convites e fora de transação: o push abre transação própria só para apagar token inválido.
        push.enviar(eu.consultoriaId(), pedido.usuarioIds());
        return pedido.resposta();
    }

    /** Só contagens, com a regra do envio: quantos receberiam agora e quantos ficam de fora (e por quê). */
    @PreAuthorize(ALTERAR)
    @GetMapping("/satisfacao/pedir/previa")
    public PreviaDoPedido previa() {
        return pedidos.previa();
    }

    @PreAuthorize(LER)
    @GetMapping("/satisfacao/painel")
    public ResponseEntity<Painel> painel(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(painel.painel(de, ate));
    }

    @PreAuthorize(LER)
    @GetMapping("/satisfacao/respostas")
    public ResponseEntity<PaginaDeRespostas> respostas(@RequestParam(required = false) String filtro,
                                                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
                                                       @RequestParam(defaultValue = "0") int pagina,
                                                       @RequestParam(defaultValue = "20") int tamanho) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(painel.listar(filtro, de, ate, pagina, tamanho));
    }
}
