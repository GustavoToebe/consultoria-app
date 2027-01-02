package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.AjusteDeCobrancaDtos.DescontoRequest;
import br.com.treinos.api.pagamentos.AjusteDeCobrancaDtos.NovoVencimentoRequest;
import br.com.treinos.api.pagamentos.AjusteDeCobrancaDtos.PreviaDoDesconto;
import br.com.treinos.api.pagamentos.AjusteDeCobrancaDtos.PreviaDoDescontoRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.BaixaEmLoteRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.BaixaManualRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.CancelarEmLoteRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaAvulsaRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancasAvulsasGeradas;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.MesComCobrancas;
import br.com.treinos.api.pagamentos.PagamentosDtos.MotivoRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.PaginaCobrancas;
import br.com.treinos.api.pagamentos.PagamentosDtos.ParcialRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.ParcialResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.PreviaDoParcial;
import br.com.treinos.api.pagamentos.PagamentosDtos.PreviaDoParcialRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.ResultadoDoLote;
import br.com.treinos.api.pagamentos.PagamentosDtos.SelecionadasRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Cobranças. As listas mostram aluno, então pedem também {@code ALUNO_LER}; baixa, desfazer, cancelar, estorno e
 * contestação pedem {@code FINANCEIRO_ALTERAR}. O corpo nunca traz valor, com uma exceção: a cobrança avulsa (D5), cujo valor e
 * descrição o treinador digita; nas demais o valor sai da contratação (o desconto traz só o desconto: o valor final é conta do
 * servidor). Estorno e contestação só registram o que aconteceu fora do
 * app (na InfinitePay ou no banco): nada aqui move dinheiro.
 */
@RestController
@ExigePagamentos
public class CobrancaController {

    private static final String LER = "hasAuthority('PERM_FINANCEIRO_LER') and hasAuthority('PERM_ALUNO_LER')";
    private static final String ALTERAR = LER + " and hasAuthority('PERM_FINANCEIRO_ALTERAR')";

    private final CobrancaService cobrancas;
    private final BaixaEmLote lote;
    private final CancelamentoEmLote cancelamentos;
    private final CobrancaAvulsaService avulsas;
    private final ExportacaoFinanceiraService exportacao;
    private final AjusteDeCobrancaService ajustes;
    private final PagamentoParcialService parciais;

    public CobrancaController(CobrancaService cobrancas, BaixaEmLote lote, CancelamentoEmLote cancelamentos,
                              CobrancaAvulsaService avulsas, ExportacaoFinanceiraService exportacao,
                              AjusteDeCobrancaService ajustes, PagamentoParcialService parciais) {
        this.parciais = parciais;
        this.ajustes = ajustes;
        this.cobrancas = cobrancas;
        this.lote = lote;
        this.cancelamentos = cancelamentos;
        this.avulsas = avulsas;
        this.exportacao = exportacao;
    }

    /**
     * {@code meus=true}: só os alunos cujo responsável é quem pede (preferência de listagem, não restrição de acesso).
     * Filtros opcionais, combinados com E: {@code situacao} repetível (VENCIDA = aberta com vencimento antes de hoje;
     * A_VENCER = aberta com vencimento de hoje em diante; ABERTA inclui as duas),
     * vencimento {@code de}/{@code ate}, {@code busca} no nome do aluno, {@code alunoId}, {@code planoId} e {@code forma}
     * ({@code MANUAL} ou {@code ONLINE}), emissão {@code emissaoDe}/{@code emissaoAte} (dia de criação da cobrança, Brasília)
     * e pagamento {@code pagoDe}/{@code pagoAte} (data da baixa). Nenhum abre dado que a rota já não mostrava.
     */
    @PreAuthorize(LER)
    @GetMapping("/financeiro/cobrancas")
    public PaginaCobrancas listar(@RequestParam(required = false) List<String> situacao,
                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
                                  @RequestParam(required = false) String busca,
                                  @RequestParam(required = false) String alunoId,
                                  @RequestParam(required = false) String planoId,
                                  @RequestParam(required = false) String forma,
                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate emissaoDe,
                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate emissaoAte,
                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate pagoDe,
                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate pagoAte,
                                  @RequestParam(defaultValue = "false") boolean meus,
                                  @RequestParam(defaultValue = "0") int pagina,
                                  @AuthenticationPrincipal UsuarioAutenticado eu) {
        return cobrancas.listar(new CobrancaService.FiltroDeCobrancas(situacao, de, ate, busca, alunoId, planoId, forma,
                emissaoDe, emissaoAte, pagoDe, pagoAte), br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(meus, eu.usuarioId()), pagina);
    }

    /**
     * Os meses de vencimento com cobrança e a quantidade de cada um, para o seletor de mês: os filtros de {@link #listar} menos
     * {@code de}/{@code ate} e a página, com o mesmo recorte de {@code meus}.
     */
    @PreAuthorize(LER)
    @GetMapping("/financeiro/cobrancas/meses")
    public List<MesComCobrancas> meses(@RequestParam(required = false) List<String> situacao,
                                       @RequestParam(required = false) String busca,
                                       @RequestParam(required = false) String alunoId,
                                       @RequestParam(required = false) String planoId,
                                       @RequestParam(required = false) String forma,
                                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate emissaoDe,
                                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate emissaoAte,
                                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate pagoDe,
                                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate pagoAte,
                                       @RequestParam(defaultValue = "false") boolean meus,
                                       @AuthenticationPrincipal UsuarioAutenticado eu) {
        return cobrancas.meses(new CobrancaService.FiltroDeCobrancas(situacao, null, null, busca, alunoId, planoId, forma,
                emissaoDe, emissaoAte, pagoDe, pagoAte), br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(meus, eu.usuarioId()));
    }

    @PreAuthorize(LER)
    @GetMapping("/alunos/{id}/cobrancas")
    public List<CobrancaResponse> doAluno(@PathVariable UUID id) {
        return cobrancas.doAluno(id);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/{id}/baixa-manual")
    public CobrancaResponse baixaManual(@PathVariable UUID id, @Valid @RequestBody BaixaManualRequest r,
                                        @AuthenticationPrincipal UsuarioAutenticado eu) {
        return cobrancas.baixaManual(id, r, eu.usuarioId());
    }

    /**
     * Registrar pagamentos em lote: o mesmo registro manual, sem valor (o servidor decide o de cada cobrança), até 100 itens
     * {@code {cobrancaId, versao}}. Cada item tem a sua transação; a resposta (200) traz um resultado por item, na ordem do
     * pedido, e o que falha não desfaz o resto.
     */
    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/baixa-em-lote")
    public ResultadoDoLote baixaEmLote(@Valid @RequestBody BaixaEmLoteRequest r,
                                       @AuthenticationPrincipal UsuarioAutenticado eu) {
        return lote.baixar(r, eu.usuarioId());
    }

    /** Cancelar em lote: o mesmo cancelamento de uma cobrança, {@code motivo} opcional, até 100 itens; um resultado por item. */
    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/cancelar-em-lote")
    public ResultadoDoLote cancelarEmLote(@Valid @RequestBody CancelarEmLoteRequest r) {
        return cancelamentos.cancelar(r);
    }

    /**
     * Cobrança avulsa a 1 a 100 alunos (tudo ou nada). O valor e a descrição vêm do corpo: é a segunda exceção à regra do valor
     * do servidor (a primeira é a saída {@code OUTRO}).
     */
    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/cobrancas-avulsas")
    public ResponseEntity<CobrancasAvulsasGeradas> gerarAvulsas(@RequestBody CobrancaAvulsaRequest r) {
        var resultado = avulsas.gerar(r);
        // 201 na primeira vez; o mesmo pedido de novo (D11) devolve o que já foi gerado em 200.
        return ResponseEntity.status(resultado.repetido() ? HttpStatus.OK : HttpStatus.CREATED).body(resultado.geradas());
    }

    /** O CSV só das cobranças escolhidas (as mesmas colunas da exportação por período); id de outra consultoria some. */
    @PreAuthorize(LER)
    @PostMapping("/financeiro/exportacao/selecionadas")
    public ResponseEntity<byte[]> exportarSelecionadas(@Valid @RequestBody SelecionadasRequest r) {
        return arquivo(exportacao.exportarSelecionadas(r.cobrancaIds()));
    }

    /** O CSV do que a lista mostra: os mesmos filtros de {@link #listar} (todas as páginas), com as colunas da exportação por período. */
    @PreAuthorize(LER)
    @GetMapping("/financeiro/exportacao/cobrancas")
    public ResponseEntity<byte[]> exportarFiltradas(@RequestParam(required = false) List<String> situacao,
                                                     @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                                     @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
                                                     @RequestParam(required = false) String busca,
                                                     @RequestParam(required = false) String alunoId,
                                                     @RequestParam(required = false) String planoId,
                                                     @RequestParam(required = false) String forma,
                                                     @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate emissaoDe,
                                                     @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate emissaoAte,
                                                     @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate pagoDe,
                                                     @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate pagoAte,
                                                     @RequestParam(defaultValue = "false") boolean meus,
                                                     @AuthenticationPrincipal UsuarioAutenticado eu) {
        return arquivo(exportacao.exportarFiltradas(new CobrancaService.FiltroDeCobrancas(situacao, de, ate, busca, alunoId, planoId,
                forma, emissaoDe, emissaoAte, pagoDe, pagoAte), br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(meus, eu.usuarioId())));
    }

    private static ResponseEntity<byte[]> arquivo(ExportacaoFinanceiraService.Csv csv) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + csv.nomeDoArquivo() + "\"")
                .cacheControl(CacheControl.noStore())
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(csv.conteudo());
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/{id}/desfazer-baixa")
    public CobrancaResponse desfazerBaixa(@PathVariable UUID id, @Valid @RequestBody MotivoRequest r) {
        return cobrancas.desfazerBaixa(id, r);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/{id}/cancelar")
    public CobrancaResponse cancelar(@PathVariable UUID id, @Valid @RequestBody MotivoRequest r) {
        return cobrancas.cancelar(id, r);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/{id}/estornar")
    public CobrancaResponse estornar(@PathVariable UUID id, @Valid @RequestBody MotivoRequest r) {
        return cobrancas.estornar(id, r);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/{id}/contestar")
    public CobrancaResponse contestar(@PathVariable UUID id, @Valid @RequestBody MotivoRequest r) {
        return cobrancas.contestar(id, r);
    }

    /** A contestação terminou a favor do treinador: a cobrança volta a ficar paga, com a mesma baixa. */
    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/{id}/manter-paga")
    public CobrancaResponse manterPaga(@PathVariable UUID id, @Valid @RequestBody MotivoRequest r) {
        return cobrancas.manterPaga(id, r);
    }

    /** Novo vencimento de uma cobrança aberta (a competência não muda); zera o link e refaz os lembretes pendentes. */
    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/{id}/vencimento")
    public CobrancaResponse mudarVencimento(@PathVariable UUID id, @Valid @RequestBody NovoVencimentoRequest r) {
        return ajustes.mudarVencimento(id, r);
    }

    /** A conta do desconto, só leitura. */
    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/{id}/desconto/previa")
    public PreviaDoDesconto previaDoDesconto(@PathVariable UUID id, @RequestBody PreviaDoDescontoRequest r) {
        return ajustes.previaDoDesconto(id, r);
    }

    /**
     * Desconto numa cobrança aberta: o corpo traz o desconto (em centavos ou percentual) e o servidor faz a conta do valor final,
     * mais uma exceção do tipo "o corpo traz o valor do desconto", como na renegociação.
     */
    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/{id}/desconto")
    public CobrancaResponse darDesconto(@PathVariable UUID id, @Valid @RequestBody DescontoRequest r) {
        return ajustes.darDesconto(id, r);
    }

    /** Quanto fica em aberto se entrar só essa parte, sem gravar nada. */
    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/{id}/pagamento-parcial/previa")
    public PreviaDoParcial previaDoParcial(@PathVariable UUID id, @RequestBody PreviaDoParcialRequest r) {
        return parciais.previa(id, r.valorCentavos());
    }

    /** O que entrou de uma cobrança aberta: o corpo traz o valor recebido. 201; o mesmo {@code pedidoId} de novo, 200. */
    @PreAuthorize(ALTERAR)
    @PostMapping("/cobrancas/{id}/pagamento-parcial")
    public ResponseEntity<ParcialResponse> pagarParte(@PathVariable UUID id, @Valid @RequestBody ParcialRequest r,
                                                      @AuthenticationPrincipal UsuarioAutenticado eu) {
        var feito = parciais.registrar(id, r, eu.usuarioId());
        return ResponseEntity.status(feito.repetido() ? HttpStatus.OK : HttpStatus.CREATED).body(feito.resposta());
    }
}
