package br.com.treinos.api.profissionais;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.auth.VerificacaoHumana;
import br.com.treinos.api.comunidade.JpegDoMural;
import br.com.treinos.api.fotos.RespostaDeFoto;
import br.com.treinos.api.inscricoes.InscricaoService;
import br.com.treinos.api.profissionais.ProfissionaisDtos.InteresseRecebido;
import br.com.treinos.api.profissionais.ProfissionaisDtos.InteresseRequest;
import br.com.treinos.api.profissionais.ProfissionaisDtos.PerfilPublico;
import br.com.treinos.api.profissionais.ProfissionaisDtos.ProfissionaisResponse;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.vitrine.ExigeMarketplace;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.plataforma.comum.web.BadRequestException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Busca pública de profissionais (sem login), atrás da mesma chave da vitrine de consultorias. A consultoria sai sempre do código
 * do perfil, no servidor; código malformado, inexistente, retirado ou de consultoria suspensa dão o mesmo 404. O limite por IP vem
 * antes de qualquer consulta, e a resposta não é guardada em cache: perfil retirado some na hora.
 */
@ExigeMarketplace
@RestController
@RequestMapping("/publico/profissionais")
public class ProfissionaisPublicosController {

    static final int TAMANHO = 24;
    static final String RECEBIDO = "Recebemos seu contato. A equipe vai falar com você pelo WhatsApp.";

    private final ProfissionaisBusca perfisVisiveis;
    private final PerfilProfissionalService perfis;
    private final InscricaoService inscricoes;
    private final LimiteTentativas limite;
    private final VerificacaoHumana verificacao;

    public ProfissionaisPublicosController(ProfissionaisBusca busca, PerfilProfissionalService perfis, InscricaoService inscricoes,
                                           LimiteTentativas limite, VerificacaoHumana verificacao) {
        this.perfisVisiveis = busca;
        this.perfis = perfis;
        this.inscricoes = inscricoes;
        this.limite = limite;
        this.verificacao = verificacao;
    }

    @PreAuthorize("permitAll()")
    @GetMapping
    public ProfissionaisResponse buscar(@RequestParam(defaultValue = "false") boolean online,
                                        @RequestParam(defaultValue = "false") boolean presencial,
                                        @RequestParam(required = false) String uf, @RequestParam(required = false) String cidade,
                                        @RequestParam(required = false) String especialidade,
                                        @RequestParam(defaultValue = "false") boolean comPreco,
                                        @RequestParam(required = false) Long precoAte,
                                        @RequestParam(required = false) String busca,
                                        @RequestParam(defaultValue = "0") int pagina, HttpServletRequest http) {
        limite.marketplace(http.getRemoteAddr());
        int pag = Math.max(0, Math.min(pagina, 1_000_000));
        var resultado = perfisVisiveis.buscar(new ProfissionaisBusca.Filtro(online, presencial, Buscas.opcional(uf), Buscas.opcional(cidade),
                Buscas.opcional(especialidade), comPreco, precoAte == null || precoAte < 1 ? null : precoAte,
                Buscas.opcional(busca)), FaixaDeData.hoje(), pag, TAMANHO);
        return new ProfissionaisResponse(resultado.profissionais(), resultado.total(), pag, TAMANHO);
    }

    @PreAuthorize("permitAll()")
    @GetMapping("/{codigo}")
    public PerfilPublico perfil(@PathVariable String codigo, HttpServletRequest http) {
        limite.marketplace(http.getRemoteAddr());
        var alvo = alvo(codigo);
        return TenantContext.executarComo(alvo.consultoriaId(), () -> perfis.publicoDe(alvo.perfilId()));
    }

    @PreAuthorize("permitAll()")
    @GetMapping("/{codigo}/foto")
    public ResponseEntity<byte[]> foto(@PathVariable String codigo, @RequestParam(required = false) Integer largura,
                                       HttpServletRequest http) {
        limite.lojaFoto(http.getRemoteAddr());
        var alvo = alvo(codigo);
        return RespostaDeFoto.de(JpegDoMural.naLargura(largura,
                () -> TenantContext.executarComo(alvo.consultoriaId(), () -> perfis.foto(alvo.perfilId()))));
    }

    @PreAuthorize("permitAll()")
    @GetMapping("/{codigo}/capa")
    public ResponseEntity<byte[]> capa(@PathVariable String codigo, @RequestParam(required = false) Integer largura,
                                       HttpServletRequest http) {
        limite.lojaFoto(http.getRemoteAddr());
        var alvo = alvo(codigo);
        return RespostaDeFoto.de(JpegDoMural.naLargura(largura,
                () -> TenantContext.executarComo(alvo.consultoriaId(), () -> perfis.capa(alvo.perfilId()))));
    }

    /**
     * "Quero conversar": exige o consentimento, registra o interessado no CRM da consultoria do perfil (deduplicado pelo WhatsApp) e
     * só então devolve o número do profissional. Não envia mensagem nenhuma.
     */
    @PreAuthorize("permitAll()")
    @PostMapping("/{codigo}/interesse")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public InteresseRecebido interesse(@PathVariable String codigo, @RequestBody @Valid InteresseRequest request, HttpServletRequest http) {
        verificacao.exigir(request.turnstileToken(), http.getRemoteAddr());
        limite.inscricao(http.getRemoteAddr());
        if (!Boolean.TRUE.equals(request.ciencia())) {
            throw new BadRequestException("Confirme o envio dos seus dados à consultoria.", "CIENCIA_OBRIGATORIA");
        }
        String nome = request.nome().strip();
        if (nome.length() < 2) {
            throw new BadRequestException("Informe o nome com pelo menos 2 letras.");
        }
        var alvo = alvo(codigo);
        String whatsapp = TenantContext.executarComo(alvo.consultoriaId(), () -> {
            var contato = perfis.contato(alvo.perfilId());
            if (!contato.consentimento().equals(request.textoConsentimento())) {
                throw new ConflictException("O texto da autorização mudou. Recarregue a página e confira.", "CONSENTIMENTO_MUDOU");
            }
            inscricoes.registrarInteresse(nome, request.whatsapp(), contato.consentimento(), contato.usuarioId(), contato.nome());
            return contato.whatsapp();
        });
        return new InteresseRecebido(RECEBIDO, whatsapp);
    }

    private ProfissionaisBusca.Alvo alvo(String codigo) {
        return perfisVisiveis.visivel(codigo).orElseThrow(() -> new NaoEncontradoException("Página não encontrada."));
    }
}
