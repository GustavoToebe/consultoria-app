package br.com.treinos.api.inscricoes;

import br.com.treinos.api.inscricoes.InscricaoDtos.AceitarRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.AceiteResponse;
import br.com.treinos.api.inscricoes.InscricaoDtos.AlterarInscricaoRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.AprovacaoResponse;
import br.com.treinos.api.inscricoes.InscricaoDtos.AprovarRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.ConfiguracaoRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.ConfiguracaoResponse;
import br.com.treinos.api.inscricoes.InscricaoDtos.Contagens;
import br.com.treinos.api.inscricoes.InscricaoDtos.CriarFichaRapidaRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.CriarInscricaoManualRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.EncerrarRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.EtapaRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.GerarCobrancaOnlineRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.Indicadores;
import br.com.treinos.api.inscricoes.InscricaoDtos.InscricaoDetalhe;
import br.com.treinos.api.inscricoes.InscricaoDtos.LinkDeInscricaoResponse;
import br.com.treinos.api.inscricoes.InscricaoDtos.LoteEncerrarRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.LoteResponsavelRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.LoteResultado;
import br.com.treinos.api.inscricoes.InscricaoDtos.MensagemRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.NotaRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.NovoLinkRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.OrigemRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.PaginaInscricoes;
import br.com.treinos.api.inscricoes.InscricaoDtos.PlanoDeReferencia;
import br.com.treinos.api.inscricoes.InscricaoDtos.PropostaRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.ReabrirRequest;
import br.com.treinos.api.alunos.dto.AlunoDtos.Profissoes;
import br.com.treinos.api.inscricoes.InscricaoDtos.RelacaoRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.Semelhantes;
import br.com.treinos.api.inscricoes.FilaDeInscricoesService.Filtro;
import br.com.treinos.api.pagamentos.ExigePagamentos;
import br.com.treinos.api.pagamentos.ExigeRecebimentoOnline;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Fila de interessados (o CRM) e o link de inscrição da consultoria da sessão. Ler (fila, contagens, detalhe,
 * semelhantes, indicadores) com {@code INSCRICAO_LER}; cadastrar à mão, atender (andamento, etapa, encerrar, reabrir, notas, proposta,
 * origem, mesma pessoa, mensagem preparada) e configurar o link com {@code INSCRICAO_ALTERAR}; aceitar
 * e aprovar (aceitar em 1 passo) criam um aluno e pedem também {@code ALUNO_ALTERAR} (e o convite, {@code ALUNO_CONVITE}, conferido
 * no serviço antes de qualquer efeito). O link de pagamento (gerar e cancelar) pede também {@code FINANCEIRO_ALTERAR}.
 * Retornos e respostas prontas têm controller próprio.
 */
@RestController
@RequestMapping("/inscricoes")
public class InscricaoController {

    private final InscricaoService inscricoes;
    private final FilaDeInscricoesService fila;
    private final AtendimentoService atendimento;
    private final IndicadoresDeInscricoes indicadores;
    private final ConfiguracaoInscricaoService configuracao;
    private final AprovacaoDaInscricao aprovacao;
    private final CobrancaOnlineDaInscricao cobrancaOnline;

    public InscricaoController(InscricaoService inscricoes, FilaDeInscricoesService fila, AtendimentoService atendimento,
                               IndicadoresDeInscricoes indicadores, ConfiguracaoInscricaoService configuracao,
                               AprovacaoDaInscricao aprovacao, CobrancaOnlineDaInscricao cobrancaOnline) {
        this.inscricoes = inscricoes;
        this.fila = fila;
        this.atendimento = atendimento;
        this.indicadores = indicadores;
        this.configuracao = configuracao;
        this.aprovacao = aprovacao;
        this.cobrancaOnline = cobrancaOnline;
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_LER')")
    @GetMapping("/configuracao")
    public ConfiguracaoResponse configuracao() {
        return configuracao.ler(configuracao.idDoPadrao());
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PutMapping("/configuracao")
    public ConfiguracaoResponse alterarConfiguracao(@RequestBody @Valid ConfiguracaoRequest request) {
        return configuracao.alterar(configuracao.idDoPadrao(), request);
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PutMapping("/configuracao/campos-ocultos")
    public ConfiguracaoResponse esconderCampos(@RequestBody @Valid InscricaoDtos.CamposOcultosRequest request) {
        return configuracao.esconderCampos(configuracao.idDoPadrao(), request);
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PostMapping("/configuracao/novo-link")
    public ConfiguracaoResponse novoLink(@RequestBody(required = false) NovoLinkRequest request) {
        return configuracao.novoLink(configuracao.idDoPadrao(), request);
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_LER')")
    @GetMapping("/links")
    public List<LinkDeInscricaoResponse> links() {
        return configuracao.listarLinks();
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PostMapping("/links/ficha-rapida")
    @ResponseStatus(HttpStatus.CREATED)
    public LinkDeInscricaoResponse criarFichaRapida(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                    @RequestBody(required = false) @Valid CriarFichaRapidaRequest request) {
        return configuracao.criarFichaRapida(request, eu.usuarioId());
    }

    /**
     * Fila filtrada (todos opcionais, combinados com E; {@link FiltrosDaFila}): {@code responsavel} e {@code origem}
     * repetíveis ({@code nenhum} e {@code NAO_INFORMADA} valem; {@code meus} junto de {@code responsavel} = 400), período
     * de entrada ({@code de}/{@code ate}) e de última atividade ({@code atividadeDe}/{@code atividadeAte}),
     * {@code semRetorno} e {@code esfriando}. {@code destaque=perguntaId:valor} repetível e {@code passoPendente} (aceitas
     * com primeiro passo por fazer). {@code ordem}: {@code FILA} (padrão), {@code SEM_ATIVIDADE}, {@code ENTRADA}
     * ou {@code RETORNO}. As contagens aceitam os mesmos filtros (sem a situação e a ordem), para o número de cada situação
     * bater com a lista e o Kanban.
     */
    @PreAuthorize("hasAuthority('PERM_INSCRICAO_LER')")
    @GetMapping
    public PaginaInscricoes listar(@AuthenticationPrincipal UsuarioAutenticado eu,
                                   @RequestParam(required = false) String situacao,
                                   @RequestParam(defaultValue = "false") boolean meus,
                                   @RequestParam(required = false) List<String> responsavel,
                                   @RequestParam(required = false) List<String> origem,
                                   @RequestParam(required = false) String busca,
                                   @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                   @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
                                   @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate atividadeDe,
                                   @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate atividadeAte,
                                   @RequestParam(required = false) UUID questionarioId,
                                   @RequestParam(defaultValue = "false") boolean semRetorno,
                                   @RequestParam(defaultValue = "false") boolean esfriando,
                                   @RequestParam(required = false) String ordem,
                                   @RequestParam(defaultValue = "false") boolean passoPendente,
                                   @RequestParam(defaultValue = "0") int pagina,
                                   @RequestParam(defaultValue = "30") int tamanho,
                                   // Como veio: um List<String> com um valor só seria partido na vírgula.
                                   @RequestParam MultiValueMap<String, String> parametros) {
        return fila.listar(new Filtro(situacao, meus ? eu.usuarioId() : null, responsavel, origem, busca, de, ate,
                atividadeDe, atividadeAte, questionarioId, semRetorno, esfriando, ordem, parametros.get("profissao"),
                parametros.get("destaque"), passoPendente), pagina, tamanho);
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_LER')")
    @GetMapping("/contagens")
    public Contagens contagens(@AuthenticationPrincipal UsuarioAutenticado eu,
                               @RequestParam(defaultValue = "false") boolean meus,
                               @RequestParam(required = false) List<String> responsavel,
                               @RequestParam(required = false) List<String> origem,
                               @RequestParam(required = false) String busca,
                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate atividadeDe,
                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate atividadeAte,
                               @RequestParam(required = false) UUID questionarioId,
                               @RequestParam(defaultValue = "false") boolean semRetorno,
                               @RequestParam(defaultValue = "false") boolean esfriando,
                               @RequestParam(defaultValue = "false") boolean passoPendente,
                               @RequestParam MultiValueMap<String, String> parametros) {
        return fila.contar(new Filtro(null, meus ? eu.usuarioId() : null, responsavel, origem, busca, de, ate, atividadeDe,
                atividadeAte, questionarioId, semRetorno, esfriando, null, parametros.get("profissao"),
                parametros.get("destaque"), passoPendente));
    }

    /** Opções do filtro "Profissão": os mesmos filtros da lista (menos o próprio), com a {@code situacao} dela. */
    @PreAuthorize("hasAuthority('PERM_INSCRICAO_LER')")
    @GetMapping("/profissoes")
    public Profissoes profissoes(@AuthenticationPrincipal UsuarioAutenticado eu,
                                 @RequestParam(required = false) String situacao,
                                 @RequestParam(defaultValue = "false") boolean meus,
                                 @RequestParam(required = false) List<String> responsavel,
                                 @RequestParam(required = false) List<String> origem,
                                 @RequestParam(required = false) String busca,
                                 @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                 @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
                                 @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate atividadeDe,
                                 @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate atividadeAte,
                                 @RequestParam(required = false) UUID questionarioId,
                                 @RequestParam(defaultValue = "false") boolean semRetorno,
                                 @RequestParam(defaultValue = "false") boolean esfriando,
                                 @RequestParam(defaultValue = "false") boolean passoPendente,
                                 @RequestParam MultiValueMap<String, String> parametros) {
        return fila.profissoes(new Filtro(situacao, meus ? eu.usuarioId() : null, responsavel, origem, busca, de, ate,
                atividadeDe, atividadeAte, questionarioId, semRetorno, esfriando, null, null,
                parametros.get("destaque"), passoPendente));
    }

    /** Troca o responsável de até 100 inscrições (nulo = sem responsável); tudo ou nada. */
    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PutMapping("/lote/responsavel")
    public LoteResultado responsavelEmLote(@AuthenticationPrincipal UsuarioAutenticado eu,
                                           @RequestBody @Valid LoteResponsavelRequest request) {
        return atendimento.trocarResponsavelEmLote(request, eu.usuarioId());
    }

    /** Recusa ou desistência de até 100 inscrições abertas, com um motivo só; tudo ou nada. */
    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PostMapping("/lote/encerrar")
    public LoteResultado encerrarEmLote(@AuthenticationPrincipal UsuarioAutenticado eu,
                                        @RequestBody @Valid LoteEncerrarRequest request) {
        return atendimento.encerrarEmLote(request, eu.usuarioId());
    }

    /** Cadastro à mão de um interessado que chegou fora do link. 201; o mesmo {@code pedidoId} de novo devolve o mesmo, em 200. */
    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PostMapping
    public ResponseEntity<InscricaoDetalhe> criar(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                  @RequestBody @Valid CriarInscricaoManualRequest request) {
        var r = inscricoes.criarManual(request, eu.usuarioId());
        return ResponseEntity.status(r.nova() ? HttpStatus.CREATED : HttpStatus.OK).body(r.inscricao());
    }

    /** Período em dias de Brasília ({@code de}/{@code ate}, até 366 dias; sem eles, os últimos 30). */
    @PreAuthorize("hasAuthority('PERM_INSCRICAO_LER')")
    @GetMapping("/indicadores")
    public Indicadores indicadores(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                   @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return indicadores.calcular(de, ate);
    }

    /** Planos do Financeiro como referência da proposta (vazio com o Financeiro desligado). */
    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @GetMapping("/planos-de-referencia")
    public List<PlanoDeReferencia> planosDeReferencia() {
        return atendimento.planosDeReferencia();
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_LER')")
    @GetMapping("/{id}")
    public InscricaoDetalhe detalhe(@PathVariable UUID id) {
        return inscricoes.detalhe(id);
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PutMapping("/{id}")
    public InscricaoDetalhe alterar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                    @RequestBody @Valid AlterarInscricaoRequest request) {
        return inscricoes.alterar(id, request, eu.usuarioId());
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PostMapping("/{id}/notas")
    public InscricaoDetalhe nota(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                 @RequestBody @Valid NotaRequest request) {
        return inscricoes.acrescentarNota(id, request, eu.usuarioId());
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PutMapping("/{id}/etapa")
    public InscricaoDetalhe etapa(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                  @RequestBody @Valid EtapaRequest request) {
        return inscricoes.mudarEtapa(id, request, eu.usuarioId());
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PostMapping("/{id}/encerrar")
    public InscricaoDetalhe encerrar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                     @RequestBody @Valid EncerrarRequest request) {
        return inscricoes.encerrar(id, request, eu.usuarioId());
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PostMapping("/{id}/reabrir")
    public InscricaoDetalhe reabrir(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                    @RequestBody @Valid ReabrirRequest request) {
        return inscricoes.reabrir(id, request, eu.usuarioId());
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PutMapping("/{id}/proposta")
    public InscricaoDetalhe proposta(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                     @RequestBody @Valid PropostaRequest request) {
        return atendimento.definirProposta(id, request, eu.usuarioId());
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PutMapping("/{id}/origem")
    public InscricaoDetalhe origem(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                   @RequestBody @Valid OrigemRequest request) {
        return atendimento.alterarOrigem(id, request, eu.usuarioId());
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_LER')")
    @GetMapping("/{id}/semelhantes")
    public Semelhantes semelhantes(@PathVariable UUID id) {
        return atendimento.semelhantes(id);
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PutMapping("/{id}/relacao")
    public InscricaoDetalhe relacionar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                       @RequestBody @Valid RelacaoRequest request) {
        return atendimento.relacionar(id, request, eu.usuarioId());
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @DeleteMapping("/{id}/relacao")
    public InscricaoDetalhe desfazerRelacao(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                            @RequestParam long versao) {
        return atendimento.desfazerRelacao(id, versao, eu.usuarioId());
    }

    /** Registra que a mensagem foi preparada (o texto não vem); 204. */
    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PostMapping("/{id}/mensagens")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void mensagem(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                         @RequestBody @Valid MensagemRequest request) {
        atendimento.mensagemPreparada(id, request, eu.usuarioId());
    }

    /** Link de pagamento antes do aceite, no valor da proposta ou do plano. A baixa vem do provedor, nunca daqui. */
    @ExigePagamentos
    @ExigeRecebimentoOnline
    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR') and hasAuthority('PERM_FINANCEIRO_ALTERAR')")
    @PostMapping("/{id}/cobranca-online")
    public InscricaoDetalhe gerarCobrancaOnline(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                                @RequestBody @Valid GerarCobrancaOnlineRequest request) {
        return cobrancaOnline.gerar(id, request, eu.usuarioId());
    }

    @ExigePagamentos
    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR') and hasAuthority('PERM_FINANCEIRO_ALTERAR')")
    @DeleteMapping("/{id}/cobranca-online/{cobrancaId}")
    public InscricaoDetalhe cancelarCobrancaOnline(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                                   @PathVariable UUID cobrancaId) {
        return cobrancaOnline.cancelar(id, cobrancaId, eu.usuarioId());
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR') and hasAuthority('PERM_ALUNO_ALTERAR')")
    @PostMapping("/{id}/aceitar")
    public AceiteResponse aceitar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                  @RequestBody @Valid AceitarRequest request) {
        return inscricoes.aceitar(id, request, eu.usuarioId());
    }

    /**
     * Aprovar aluno em 1 passo: cadastra, aceita, contrata e envia a anamnese numa transação só. Além das duas permissões da
     * rota, o serviço confere antes de qualquer efeito {@code FINANCEIRO_ALTERAR} (pago agora ou plano) e, com anamnese,
     * {@code ANAMNESE_LER}, {@code ANAMNESE_ALTERAR} e {@code ALUNO_SENSIVEL_LER}. A resposta leva o link da anamnese: {@code no-store}.
     */
    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR') and hasAuthority('PERM_ALUNO_ALTERAR')")
    @PostMapping("/{id}/aprovar")
    public ResponseEntity<AprovacaoResponse> aprovar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                                     @RequestBody @Valid AprovarRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(aprovacao.aprovar(id, request, eu.usuarioId()));
    }
}
