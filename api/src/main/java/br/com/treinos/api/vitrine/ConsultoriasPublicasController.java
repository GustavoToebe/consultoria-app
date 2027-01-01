package br.com.treinos.api.vitrine;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.auth.VerificacaoHumana;
import br.com.treinos.api.comunidade.JpegDoMural;
import br.com.treinos.api.fotos.RespostaDeFoto;
import br.com.treinos.api.inscricoes.InscricaoService;
import br.com.treinos.api.profissionais.ProfissionaisDtos.InteresseRecebido;
import br.com.treinos.api.profissionais.ProfissionaisDtos.InteresseRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AvaliacoesResponse;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ConsultoriasResponse;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.PaginaDaConsultoria;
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

import java.util.UUID;

/**
 * Lista de consultorias e página de cada uma (sem login), a outra aba da busca de profissionais e com as mesmas travas: a
 * consultoria sai sempre do código, no servidor; código malformado, inexistente, página fora do ar e consultoria suspensa dão o mesmo
 * 404. O limite por IP vem antes de qualquer consulta e nada é guardado em cache: autorização retirada some na hora.
 */
@ExigeMarketplace
@RestController
@RequestMapping("/publico/consultorias")
public class ConsultoriasPublicasController {

    static final int TAMANHO = 24;
    private static final int PAGINA_MAXIMA = 1_000_000;
    static final String RECEBIDO = "Recebemos seu contato. A equipe vai falar com você pelo WhatsApp.";

    private final PaginaDaConsultoriaService paginas;
    private final InscricaoService inscricoes;
    private final LimiteTentativas limite;
    private final VerificacaoHumana verificacao;

    public ConsultoriasPublicasController(PaginaDaConsultoriaService paginas, InscricaoService inscricoes, LimiteTentativas limite,
                                          VerificacaoHumana verificacao) {
        this.paginas = paginas;
        this.inscricoes = inscricoes;
        this.limite = limite;
        this.verificacao = verificacao;
    }

    /** Os mesmos parâmetros de {@code /publico/profissionais}. */
    @PreAuthorize("permitAll()")
    @GetMapping
    public ConsultoriasResponse buscar(@RequestParam(defaultValue = "false") boolean online,
                                       @RequestParam(defaultValue = "false") boolean presencial,
                                       @RequestParam(required = false) String uf, @RequestParam(required = false) String cidade,
                                       @RequestParam(required = false) String especialidade,
                                       @RequestParam(defaultValue = "false") boolean comPreco,
                                       @RequestParam(required = false) Long precoAte,
                                       @RequestParam(required = false) String busca,
                                       @RequestParam(defaultValue = "0") int pagina, HttpServletRequest http) {
        limite.marketplace(http.getRemoteAddr());
        int pag = Math.max(0, Math.min(pagina, PAGINA_MAXIMA));
        return paginas.buscar(online, presencial, uf, cidade, especialidade, comPreco, precoAte, busca, pag, TAMANHO);
    }

    @PreAuthorize("permitAll()")
    @GetMapping("/{codigo}")
    public PaginaDaConsultoria pagina(@PathVariable String codigo, HttpServletRequest http) {
        limite.marketplace(http.getRemoteAddr());
        return paginas.naConsultoria(codigo, paginas::publica);
    }

    @PreAuthorize("permitAll()")
    @GetMapping("/{codigo}/avaliacoes")
    public AvaliacoesResponse avaliacoes(@PathVariable String codigo, @RequestParam(defaultValue = "0") int pagina,
                                         HttpServletRequest http) {
        limite.marketplace(http.getRemoteAddr());
        int pag = Math.max(0, Math.min(pagina, PAGINA_MAXIMA));
        return paginas.naConsultoria(codigo, () -> paginas.avaliacoesPublicas(pag));
    }

    @PreAuthorize("permitAll()")
    @GetMapping("/{codigo}/capa")
    public ResponseEntity<byte[]> capa(@PathVariable String codigo, @RequestParam(required = false) Integer largura,
                                       HttpServletRequest http) {
        limite.lojaFoto(http.getRemoteAddr());
        return RespostaDeFoto.de(JpegDoMural.naLargura(largura, () -> paginas.naConsultoria(codigo, paginas::capaPublica)));
    }

    @PreAuthorize("permitAll()")
    @GetMapping("/{codigo}/resultados/{id}")
    public ResponseEntity<byte[]> resultado(@PathVariable String codigo, @PathVariable UUID id,
                                            @RequestParam(required = false) Integer largura, HttpServletRequest http) {
        limite.lojaFoto(http.getRemoteAddr());
        return RespostaDeFoto.de(JpegDoMural.naLargura(largura, () -> paginas.naConsultoria(codigo, () -> paginas.resultadoPublico(id))));
    }

    /**
     * "Quero conversar" da consultoria: o mesmo caminho do profissional. Exige o consentimento, registra o interessado no CRM e só
     * então devolve o WhatsApp (nulo se ela não informou). Não envia mensagem nenhuma.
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
        String whatsapp = paginas.naConsultoria(codigo, () -> {
            var contato = paginas.contato();
            if (!contato.consentimento().equals(request.textoConsentimento())) {
                throw new ConflictException("O texto da autorização mudou. Recarregue a página e confira.", "CONSENTIMENTO_MUDOU");
            }
            inscricoes.registrarInteresseNaConsultoria(nome, request.whatsapp(), contato.consentimento());
            return contato.whatsapp();
        });
        return new InteresseRecebido(RECEBIDO, whatsapp);
    }
}
