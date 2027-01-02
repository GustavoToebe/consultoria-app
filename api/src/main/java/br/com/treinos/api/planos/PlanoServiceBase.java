package br.com.treinos.api.planos;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.pastas.PastaPlano;
import br.com.treinos.api.pastas.PastaRepository;
import br.com.treinos.api.planos.liberacao.LiberacaoDePlano;
import org.springframework.beans.factory.annotation.Autowired;
import br.com.treinos.api.planos.dto.PlanoDtos.CriarPlanoRequest;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoDetalhe;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoPublicado;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoResumo;
import br.com.treinos.api.planos.dto.PlanoDtos.PublicarRequest;
import br.com.treinos.api.planos.dto.PlanoDtos.ReplicarRequest;
import br.com.treinos.api.planos.dto.PlanoDtos.SalvarRascunhoRequest;
import br.com.treinos.api.planos.dto.PlanoDtos.VersaoDetalhe;
import br.com.treinos.api.planos.dto.PlanoDtos.VersaoResumo;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Stream;

/**
 * Ciclo de vida comum aos planos de treino e de dieta: rascunho editável com lock otimista, validação,
 * publicação em versão imutável (o plano publicado vira o vigente do aluno e desliga o anterior na mesma transação),
 * replicação para o próximo ciclo e consulta das versões. Tudo isolado pela consultoria ({@code @TenantId}): plano ou
 * aluno de outra consultoria simplesmente não é encontrado (404).
 *
 * @param <P> entidade do plano
 * @param <V> entidade da versão publicada
 * @param <C> conteúdo (JSON) do plano
 */
public abstract class PlanoServiceBase<P extends PlanoBase, V extends VersaoBase, C> {

    /** Versão publicada vigente de um aluno, com o conteúdo já convertido. */
    public record VersaoAtiva<P, V, C>(P plano, V versao, C conteudo) {
    }

    /** O que está no ar numa pasta agora ({@link #noArNaPasta}). */
    public record NoAr(UUID planoId, int numero) {
    }

    private final PlanoRepositorio<P> planos;
    private final VersaoRepositorio<V> versoes;
    private final AlunoRepository alunos;
    private final PastaRepository pastas;
    protected final JsonMapper json;
    private final Class<C> classe;
    private final String nomeDoPlano;

    protected PlanoServiceBase(PlanoRepositorio<P> planos, VersaoRepositorio<V> versoes, AlunoRepository alunos,
                               PastaRepository pastas, JsonMapper json, Class<C> classe, String nomeDoPlano) {
        this.planos = planos;
        this.versoes = versoes;
        this.alunos = alunos;
        this.pastas = pastas;
        this.json = json;
        this.classe = classe;
        this.nomeDoPlano = nomeDoPlano;
    }

    private LiberacaoDePlano liberacao;

    /** Injetado por setter para os serviços de cada tipo não mudarem de construtor. */
    @Autowired
    void setLiberacao(LiberacaoDePlano liberacao) {
        this.liberacao = liberacao;
    }

    private Auditoria auditoria;

    /** Por setter, como a liberação. */
    @Autowired
    void setAuditoria(Auditoria auditoria) {
        this.auditoria = auditoria;
    }

    protected abstract P novoPlano(UUID alunoId, String titulo, LocalDate inicio, LocalDate fim, String rascunho);

    protected abstract V novaVersao(P plano, int numero, String conteudo, UUID publicadoPor, Instant quando);

    protected abstract C vazio();

    protected abstract C comUidsNovos(C conteudo);

    protected abstract C daReceita(UUID receitaId);

    protected abstract ResultadoValidacao validar(C conteudo, LocalDate inicio, LocalDate fim);

    /** A validação do plano de um aluno: a dieta acrescenta o aviso do que ele não pode comer. Padrão: só o conteúdo. */
    protected ResultadoValidacao validarDoAluno(P plano, C conteudo) {
        return validar(conteudo, plano.getInicio(), plano.getFim());
    }

    /** Publicação que passou pela validação, com os avisos já confirmados; na mesma transação. */
    protected void aoPublicar(P plano, C conteudo, String assinaturaDosAlertas, UUID usuarioId) {
    }

    /**
     * Conteúdo como sai nas respostas do treinador (detalhe, versão): o plano pode esconder o que o perfil não vê.
     * Nunca vale para o que vai ao aluno ({@code versaoAtiva}, {@code versaoLiberadaDaPasta}). Padrão: igual.
     */
    protected C paraLeitura(C conteudo) {
        return conteudo;
    }

    /** Conteúdo que de fato vai para o rascunho, dado o que já estava nele (ex.: parte que o perfil não pode alterar). */
    protected C paraGravarRascunho(C novo, C atual, P plano) {
        return novo;
    }

    /**
     * Conteúdo que vai para a versão publicada (imutável), já validado. O plano pode completar com o que o servidor sabe
     * e o rascunho não precisa guardar (a dieta copia os fatores dos alimentos da biblioteca). O rascunho não muda.
     * Padrão: igual.
     */
    protected C paraPublicar(C conteudo) {
        return conteudo;
    }

    /**
     * O que o servidor guarda ao lado do plano e entra no conteúdo só na leitura (o treino: a ligação do exercício com a
     * biblioteca, item 52). O gravado e a versão publicada não mudam; cópia e publicação partem do gravado. Padrão: igual.
     */
    protected C comLigacoes(UUID planoId, C conteudo) {
        return conteudo;
    }

    /** Plano novo copiado de {@code origem} (replicar, copiar para outro aluno), já salvo; na mesma transação. */
    protected void aoCopiar(P origem, P novo) {
    }

    /** "Treino" ou "Dieta": liga a limpeza do título na publicação ({@link TituloDoPlanoPublicado}). Padrão {@code null}: título intocado. */
    protected String tipoDoTitulo() {
        return null;
    }

    /** Cópia do conteúdo de um plano de OUTRO aluno: o plano pode deixar de levar o que é pessoal. Padrão: igual. */
    protected C paraCopiaDeOutroAluno(C conteudo) {
        return conteudo;
    }

    @Transactional(readOnly = true)
    public List<PlanoResumo> listar(UUID alunoId) {
        exigirAluno(alunoId);
        return planos.findByAlunoIdOrderByCriadoEmDesc(alunoId).stream().filter(p -> !p.isArquivado()).map(PlanoResumo::de).toList();
    }

    @Transactional
    public PlanoDetalhe<C> criar(UUID alunoId, CriarPlanoRequest r) {
        exigirAlunoParaGravar(alunoId);
        if (r.receitaId() != null && r.copiarDoPlanoId() != null) {
            throw new BadRequestException("Escolha uma receita ou um plano para copiar, não os dois.");
        }
        C conteudo;
        P copiadoDe = null;
        if (r.receitaId() != null) {
            conteudo = daReceita(r.receitaId());
        } else if (r.copiarDoPlanoId() != null) {
            // Só dentro do mesmo aluno: para outro aluno existe a rota auditada de copiar (permissões e conteúdo próprios).
            P origem = buscar(r.copiarDoPlanoId());
            if (!alunoId.equals(origem.getAlunoId())) {
                throw new NaoEncontradoException(nomeDoPlano + " não encontrado.");
            }
            conteudo = comUidsNovos(ler(origem.getRascunho()));
            copiadoDe = origem;
        } else {
            conteudo = vazio();
        }
        PastaPlano pasta = pastaDoAluno(r.pastaId(), alunoId);
        if (pasta == null) exigirPeriodoNaFaixa(r.inicio(), r.fim());
        P novo = novoPlano(alunoId, r.titulo().trim(), pasta != null ? pasta.getInicio() : r.inicio(),
                pasta != null ? pasta.getFim() : r.fim(), escrever(conteudo));
        if (pasta != null) {
            novo.definirPasta(pasta.getId());
        }
        P salvo = planos.saveAndFlush(novo);
        if (copiadoDe != null) {
            aoCopiar(copiadoDe, salvo);
        }
        return detalhe(salvo);
    }

    /** Plano sem pasta guarda o próprio período: faixa de planejamento (C76). Com pasta, quem dá o período é a pasta. */
    private static void exigirPeriodoNaFaixa(java.time.LocalDate inicio, java.time.LocalDate fim) {
        FaixaDeData.exigir("PERIODO_INVALIDO",
                FaixaDeData.PLANEJAMENTO.campo("inicio", "Início do plano", inicio),
                FaixaDeData.PLANEJAMENTO.campo("fim", "Fim do plano", fim));
    }

    /** Arquiva (some da lista). {@code versao}, se vier, é conferida: publicar sobe a versão, então o que foi publicado depois não sai. */
    @Transactional
    public void excluir(UUID id, Long versao) {
        P plano = buscar(id);
        if (versao != null) exigirMesmaVersao(plano, versao);
        if (plano.isArquivado()) return;
        plano.arquivar();
        planos.saveAndFlush(plano);
        auditoria.registrarEvento("PLANO_EXCLUIDO", "PLANO", id, "Excluiu um plano.");
    }

    @Transactional(readOnly = true)
    public PlanoDetalhe<C> detalhe(UUID id) {
        return detalhe(buscar(id));
    }

    @Transactional
    public PlanoDetalhe<C> salvarRascunho(UUID id, SalvarRascunhoRequest<C> r) {
        P plano = buscar(id);
        exigirMesmaVersao(plano, r.versao());
        // Plano em pasta: a pasta dá o período (como no criar); início e fim do corpo são ignorados.
        PastaPlano pasta = plano.getPastaId() == null ? null : pastas.findById(plano.getPastaId()).orElse(null);
        if (pasta == null) exigirPeriodoNaFaixa(r.inicio(), r.fim());
        plano.salvarRascunho(r.titulo().trim(), pasta != null ? pasta.getInicio() : r.inicio(),
                pasta != null ? pasta.getFim() : r.fim(),
                escrever(paraGravarRascunho(r.conteudo(), ler(plano.getRascunho()), plano)));
        return detalhe(planos.saveAndFlush(plano));
    }

    @Transactional(readOnly = true)
    public ResultadoValidacao validar(UUID id) {
        P plano = buscar(id);
        return validarDoAluno(plano, ler(plano.getRascunho()));
    }

    /**
     * Erros bloqueiam (422 {@code PLANO_INVALIDO}); avisos sem confirmação também (422 {@code CONFIRMAR_AVISOS}).
     * Senão grava a versão n+1 (cópia do rascunho), liga este plano e desliga o anterior do aluno.
     */
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="PLANO_PUBLICADO",entidade="PLANO",resumo="Publicou uma nova versão de plano.")
    public PlanoDetalhe<C> publicar(UUID id, PublicarRequest r, UUID usuarioId) {
        P plano = buscar(id);
        exigirMesmaVersao(plano, r.versao());
        LiberacaoDePlano.exigirDataValida(r.liberarEm(), FaixaDeData.hoje());
        if (plano.getAlunoId() == null) {
            throw new BadRequestException("Modelo sem aluno não é publicado; crie um plano para o aluno a partir dele.");
        }
        if (plano.isArquivado()) throw new BadRequestException("Este plano foi removido da lista.");
        C conteudo = ler(plano.getRascunho());
        ResultadoValidacao resultado = validarDoAluno(plano, conteudo);
        if (resultado.temErros()) {
            throw new ValidacaoException("O plano tem erros que impedem a publicação.", "PLANO_INVALIDO",
                    ResultadoValidacao.comoCampos(resultado.erros()));
        }
        if (resultado.temAvisos() && (!r.confirmarAvisos() || resultado.alertaNaoVisto(r.assinaturaDosAlertas()))) {
            List<ApiError.FieldError> campos = new ArrayList<>(ResultadoValidacao.comoCampos(resultado.avisos()));
            if (resultado.assinaturaDosAlertas() != null) {
                campos.add(new ApiError.FieldError(ResultadoValidacao.CAMPO_DA_ASSINATURA, resultado.assinaturaDosAlertas()));
            }
            throw new ValidacaoException("Confira os avisos antes de publicar.", "CONFIRMAR_AVISOS", campos);
        }
        String tipo = tipoDoTitulo();
        if (tipo != null) {
            // Antes da versão: ela copia o título do plano. O título limpo vale também para o rascunho (mesmo plano).
            String nomeDoAluno = alunos.findById(plano.getAlunoId()).map(Aluno::getNome).orElse(null);
            plano.definirTituloAoPublicar(TituloDoPlanoPublicado.de(plano.getTitulo(), tipo, nomeDoAluno));
            // A pasta é o que o aluno vê no seletor de plano: mesma limpeza, "Plano de <aluno>" no nome padrão.
            if (plano.getPastaId() != null) {
                pastas.findById(plano.getPastaId()).ifPresent(p -> p.definirTituloAoPublicar(
                        TituloDoPlanoPublicado.de(p.getTitulo(), "Plano", nomeDoAluno)));
            }
        }
        aoPublicar(plano, conteudo, resultado.assinaturaDosAlertas(), usuarioId);
        Instant agora = Instant.now();
        int numero = plano.getVersaoPublicada() + 1;
        versoes.save(novaVersao(plano, numero, escrever(paraPublicar(conteudo)), usuarioId, agora));
        if (r.liberarEm() == null) {
            planos.desativarOutros(plano.getAlunoId(), plano.getId());
            plano.publicar(numero, agora);
        } else {
            // Com data: a versão existe, o aluno segue na anterior até a rotina (ou o "Liberar agora"); o vigente não é desligado.
            plano.agendar(numero, agora, r.liberarEm(), r.avisar());
        }
        P salvo = planos.saveAndFlush(plano);
        if (r.liberarEm() != null) {
            auditoria.registrarEvento("PLANO_AGENDADO", "PLANO", id, "Agendou a liberação de um plano para o aluno.");
        }
        if (r.liberarEm() == null && r.avisar()) {
            liberacao.avisar(plano.getAlunoId());
        }
        return detalhe(salvo);
    }

    /**
     * Muda o dia de um plano agendado (de amanhã em diante, dia de Brasília). Plano sem agendamento = 409
     * {@code PLANO_NAO_AGENDADO}; arquivado = 404. Trava a linha, como a rotina que libera.
     */
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="PLANO_LIBERACAO_ALTERADA",entidade="PLANO",resumo="Mudou a data de liberação de um plano.")
    public PlanoResumo alterarLiberacao(UUID id, LocalDate liberarEm) {
        if (liberarEm == null) {
            throw new BadRequestException("Informe a data de liberação.");
        }
        LiberacaoDePlano.exigirDataValida(liberarEm, FaixaDeData.hoje());
        P plano = agendado(id);
        plano.alterarLiberarEm(liberarEm);
        return PlanoResumo.de(planos.saveAndFlush(plano));
    }

    /** "Liberar agora" de um plano agendado: o aluno passa a ver já; {@code avisar} nulo = avisa. */
    @Transactional
    public PlanoResumo liberarAgora(UUID id, Boolean avisar) {
        P plano = agendado(id);
        liberacao.liberar(planos, plano, avisar == null || avisar);
        return PlanoResumo.de(plano);
    }

    /** O plano agendado, relido sob trava de linha: agendado de outra consultoria ou inexistente = 404; sem agendamento, 409. */
    private P agendado(UUID id) {
        P plano = planos.travarParaLiberar(id).orElseThrow(() -> new NaoEncontradoException(nomeDoPlano + " não encontrado."));
        if (plano.isArquivado()) {
            throw new NaoEncontradoException(nomeDoPlano + " não encontrado.");
        }
        if (!plano.isAgendado()) {
            throw new ConflictException("Este plano não está agendado.", "PLANO_NAO_AGENDADO");
        }
        return plano;
    }

    /**
     * "Replicar para o próximo ciclo" (e Renovar, Copiar para outro período, Copiar de, Duplicar nesta pasta): plano novo do
     * mesmo aluno a partir do RASCUNHO da origem, o que o treinador vê no editor (hotfix de 10/12: ler a versão publicada
     * perdia o que foi editado e não publicado, como uma variação da dieta), com uids novos.
     */
    @Transactional
    public PlanoDetalhe<C> replicar(UUID id, ReplicarRequest r) {
        P origem = buscar(id);
        exigirAlunoParaGravar(origem.getAlunoId());
        PastaPlano pasta = pastaDoAluno(r.pastaId(), origem.getAlunoId());
        if (pasta == null) exigirPeriodoNaFaixa(r.inicio(), r.fim());
        P novo = novoPlano(origem.getAlunoId(), r.titulo().trim(), pasta != null ? pasta.getInicio() : r.inicio(),
                pasta != null ? pasta.getFim() : r.fim(), escrever(comUidsNovos(ler(origem.getRascunho()))));
        if (pasta != null) {
            novo.definirPasta(pasta.getId());
        }
        P salvo = planos.saveAndFlush(novo);
        aoCopiar(origem, salvo);
        return detalhe(salvo);
    }

    /**
     * Confere, antes de qualquer efeito, se o plano pode ir para o aluno: origem existente, não arquivada e de um aluno
     * (404); destino existente (404) e não anonimizado (409); aluno diferente (400). Outra consultoria é 404 nos dois lados.
     */
    @Transactional(readOnly = true)
    public void exigirCopiavel(UUID origemId, UUID destinoId) {
        origemCopiavel(origemId, destinoId);
    }

    /**
     * Cópia para OUTRO aluno: plano novo na pasta do destino (que já existe), sempre rascunho, a partir da última versão
     * publicada da origem (o rascunho, se nunca foi publicada), com uids novos e sem o que é pessoal de cada tipo.
     */
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="PLANO_COPIADO",entidade="PLANO",resumo="Copiou um plano para outro aluno.")
    public PlanoDetalhe<C> copiarParaAluno(UUID origemId, UUID destinoId, UUID pastaId, String titulo) {
        return copiarParaAlunoSemAuditoria(origemId, destinoId, pastaId, titulo);
    }

    /**
     * A mesma cópia de {@link #copiarParaAluno}, sem a auditoria própria do plano: quem copia a pasta inteira grava uma
     * linha só ({@code PASTA_COPIADA}), em vez de uma por plano.
     */
    @Transactional
    public PlanoDetalhe<C> copiarParaAlunoSemAuditoria(UUID origemId, UUID destinoId, UUID pastaId, String titulo) {
        P origem = origemCopiavel(origemId, destinoId);
        PastaPlano pasta = Optional.ofNullable(pastaDoAluno(pastaId, destinoId)).orElseThrow(
                () -> new NaoEncontradoException("Pasta não encontrada."));
        String base = origem.getVersaoPublicada() == 0 ? origem.getRascunho()
                : versao(origem, origem.getVersaoPublicada()).getConteudo();
        P novo = novoPlano(destinoId, titulo.trim(), pasta.getInicio(), pasta.getFim(),
                escrever(paraCopiaDeOutroAluno(comUidsNovos(ler(base)))));
        novo.definirPasta(pasta.getId());
        P salvo = planos.saveAndFlush(novo);
        aoCopiar(origem, salvo);
        return detalhe(salvo);
    }

    @Transactional(readOnly = true)
    public VersaoDetalhe<C> versao(UUID id, int numero) {
        return detalheVersao(versao(buscar(id), numero));
    }

    @Transactional(readOnly = true)
    public C rascunho(UUID id) {
        return ler(buscar(id).getRascunho());
    }

    /**
     * Todos os planos do aluno com versão publicada (inclusive arquivados) e as versões publicadas, para a exportação de
     * dados. Passa por {@link #paraLeitura}: o que quem pede não pode ler (ergogênicos) sai de fora. Rascunho não entra.
     */
    @Transactional(readOnly = true)
    public List<PlanoPublicado<C>> publicadosDoAluno(UUID alunoId) {
        exigirAluno(alunoId);
        return planos.findByAlunoIdOrderByCriadoEmDesc(alunoId).stream().filter(p -> p.getVersaoPublicada() > 0)
                .map(p -> new PlanoPublicado<>(PlanoResumo.de(p),
                        versoes.findByPlanoIdOrderByNumeroAsc(p.getId()).stream().map(this::detalheVersao).toList()))
                .toList();
    }

    /**
     * Versão vigente do aluno (plano ativo já liberado), para as rotas {@code /aluno/**} e o PDF. É a versão LIBERADA, nunca a
     * agendada: o que o aluno vê vem de {@code versaoLiberada}, o ponto único que todos os leitores do aluno usam
     * ({@link #versaoLiberadaDaPasta}, {@link #publicadosEmPastas}, {@link #conteudosPublicados}, {@code PastaVigente} e as
     * junções por {@code ativo} só enxergam plano já liberado). O CHECK da V106 impede o banco de ter agendada como liberada.
     */
    @Transactional(readOnly = true)
    public Optional<VersaoAtiva<P, V, C>> versaoAtiva(UUID alunoId) {
        return planos.findByAlunoIdAndAtivoTrue(alunoId)
                .filter(p -> p.getVersaoLiberada() > 0)
                .flatMap(p -> versoes.findByPlanoIdAndNumero(p.getId(), p.getVersaoLiberada())
                        .map(v -> new VersaoAtiva<>(p, v, comLigacoes(p.getId(), ler(v.getConteudo())))));
    }

    /** Planos liberados e não arquivados do aluno que estão em alguma pasta (rascunho e plano só agendado nunca entram). */
    @Transactional(readOnly = true)
    public List<P> publicadosEmPastas(UUID alunoId) {
        return planos.findByAlunoIdOrderByCriadoEmDesc(alunoId).stream()
                .filter(p -> !p.isArquivado() && p.getVersaoLiberada() > 0 && p.getPastaId() != null)
                .toList();
    }

    /**
     * Conteúdo da versão liberada de cada plano liberado e não arquivado que o aluno consegue abrir: o ativo e os de
     * qualquer pasta (o app deixa consultar a pasta antiga).
     */
    @Transactional(readOnly = true)
    public List<C> conteudosPublicados(UUID alunoId) {
        return planos.findByAlunoIdOrderByCriadoEmDesc(alunoId).stream()
                .filter(p -> !p.isArquivado() && p.getVersaoLiberada() > 0 && (p.isAtivo() || p.getPastaId() != null))
                .flatMap(p -> versoes.findByPlanoIdAndNumero(p.getId(), p.getVersaoLiberada()).stream())
                .map(v -> comLigacoes(v.getPlanoId(), ler(v.getConteudo())))
                .toList();
    }

    /**
     * O que o ALUNO vê de uma pasta: a versão liberada mais recente entre os planos do aluno nela; sem plano liberado, vazio
     * (pasta só com plano agendado ainda não existe para ele).
     */
    @Transactional(readOnly = true)
    public Optional<VersaoAtiva<P, V, C>> versaoLiberadaDaPasta(UUID alunoId, UUID pastaId) {
        return planos.findByPastaId(pastaId).stream()
                .filter(p -> !p.isArquivado() && p.getVersaoLiberada() > 0 && alunoId.equals(p.getAlunoId()))
                .max(Comparator.comparing(PlanoBase::getPublicadoEm))
                .flatMap(p -> versoes.findByPlanoIdAndNumero(p.getId(), p.getVersaoLiberada())
                        .map(v -> new VersaoAtiva<>(p, v, comLigacoes(p.getId(), ler(v.getConteudo())))));
    }

    /**
     * O que o aluno via da pasta em {@code quando} (a revisão da atualização mostra a prescrição da época do envio): entre os
     * planos do aluno na pasta, arquivados inclusive (a versão é imutável e foi a que ele viu), a versão já liberada e publicada
     * até {@code quando}, a de publicação mais recente. Vazio = nada publicado na pasta até lá. Passa por {@link #paraLeitura}.
     * shortcut: não há histórico da liberação; versão agendada liberada depois de {@code quando} conta pela publicação, trocar
     * se a liberação passar a guardar a data por versão.
     */
    @Transactional(readOnly = true)
    public Optional<VersaoDetalhe<C>> versaoDaPastaEm(UUID alunoId, UUID pastaId, Instant quando) {
        return liberadaMaisRecente(alunoId, planos.findByPastaId(pastaId).stream(), quando).map(this::detalheVersao);
    }

    /** A mesma escolha de {@link #versaoDaPastaEm}, para agora e sem os planos arquivados (o treinador os tirou da pasta). */
    @Transactional(readOnly = true)
    public Optional<NoAr> noArNaPasta(UUID alunoId, UUID pastaId) {
        return liberadaMaisRecente(alunoId, planos.findByPastaId(pastaId).stream().filter(p -> !p.isArquivado()), Instant.now())
                .map(v -> new NoAr(v.getPlanoId(), v.getNumero()));
    }

    private Optional<V> liberadaMaisRecente(UUID alunoId, Stream<P> daPasta, Instant quando) {
        return daPasta.filter(p -> alunoId.equals(p.getAlunoId()) && p.getVersaoLiberada() > 0)
                .flatMap(p -> versoes.findFirstByPlanoIdAndNumeroLessThanEqualAndPublicadoEmLessThanEqualOrderByNumeroDesc(
                        p.getId(), p.getVersaoLiberada(), quando).stream())
                .max(Comparator.comparing(VersaoBase::getPublicadoEm));
    }

    public C ler(String conteudoJson) {
        return json.readValue(conteudoJson, classe);
    }

    protected String escrever(C conteudo) {
        return json.writeValueAsString(conteudo);
    }

    protected VersaoDetalhe<C> detalheVersao(V v) {
        return new VersaoDetalhe<>(v.getId(), v.getPlanoId(), v.getNumero(), v.getTitulo(), v.getInicio(), v.getFim(),
                v.getPublicadoEm(), paraLeitura(comLigacoes(v.getPlanoId(), ler(v.getConteudo()))));
    }

    private PlanoDetalhe<C> detalhe(P plano) {
        List<VersaoResumo> lista = versoes.findByPlanoIdOrderByNumeroAsc(plano.getId()).stream()
                .map(VersaoResumo::de).toList();
        return new PlanoDetalhe<>(PlanoResumo.de(plano), paraLeitura(comLigacoes(plano.getId(), ler(plano.getRascunho()))), lista);
    }

    private V versao(P plano, int numero) {
        return versoes.findByPlanoIdAndNumero(plano.getId(), numero)
                .orElseThrow(() -> new NaoEncontradoException("Versão não encontrada."));
    }

    private P buscar(UUID id) {
        return planos.findById(id).orElseThrow(() -> new NaoEncontradoException(nomeDoPlano + " não encontrado."));
    }

    /** Pasta pedida, que precisa ser do mesmo aluno; sem pasta, {@code null}. Outra pasta ou aluno → 404. */
    private PastaPlano pastaDoAluno(UUID pastaId, UUID alunoId) {
        if (pastaId == null) {
            return null;
        }
        return pastas.findById(pastaId).filter(p -> !p.isArquivado() && p.getAlunoId().equals(alunoId))
                .orElseThrow(() -> new NaoEncontradoException("Pasta não encontrada."));
    }

    private P origemCopiavel(UUID origemId, UUID destinoId) {
        P origem = buscar(origemId);
        if (origem.isArquivado() || origem.getAlunoId() == null) {
            throw new NaoEncontradoException(nomeDoPlano + " não encontrado.");
        }
        AlunoService.exigirNaoAnonimizado(
                alunos.findById(destinoId).filter(br.com.treinos.api.alunos.AlunosDoEscopo::alcanca).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado.")));
        if (origem.getAlunoId().equals(destinoId)) {
            throw new BadRequestException("Escolha outro aluno: para o mesmo aluno, use Replicar ou Novo plano.");
        }
        return origem;
    }

    private void exigirAluno(UUID alunoId) {
        Exigir.existe(alunos.findById(alunoId).filter(br.com.treinos.api.alunos.AlunosDoEscopo::alcanca), () -> new NaoEncontradoException("Aluno não encontrado."));
    }

    /** Plano novo (criar, aplicar modelo, replicar): o aluno existe e não foi anonimizado. */
    private void exigirAlunoParaGravar(UUID alunoId) {
        AlunoService.exigirNaoAnonimizado(alunos.findById(alunoId).filter(br.com.treinos.api.alunos.AlunosDoEscopo::alcanca)
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado.")));
    }

    private static void exigirMesmaVersao(PlanoBase plano, Long versao) {
        if (!plano.getVersao().equals(versao)) {
            throw new ConflictException("Outra pessoa ou aba alterou este plano. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
    }
}
