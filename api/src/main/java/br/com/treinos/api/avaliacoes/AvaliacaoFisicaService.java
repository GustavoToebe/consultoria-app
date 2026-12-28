package br.com.treinos.api.avaliacoes;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.auditoria.Auditar;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.avaliacoes.AvaliacaoFisicaDtos.AvaliacaoRequest;
import br.com.treinos.api.avaliacoes.AvaliacaoFisicaDtos.AvaliacaoResponse;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.EquipeService;
import br.com.treinos.api.execucao.RegistroPeso;
import br.com.treinos.api.execucao.RegistroPesoRepository;
import br.com.treinos.api.fotos.FotosDaAvaliacaoService;
import br.com.treinos.api.fotos.VistaDaFoto;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Avaliação física (perímetros por data). A equipe grava; o que o aluno informa só entra pela coleta revisada. O sistema guarda e
 * compara: nada de percentual de gordura, classificação ou interpretação. O peso vem do registro de peso da mesma data
 * (não é guardado de novo). Medidas são dado sensível (LGPD): nunca em log, a auditoria leva só o resumo fixo.
 */
@Service
public class AvaliacaoFisicaService {

    static final String CODIGO_INVALIDA = "AVALIACAO_INVALIDA";

    private final AvaliacaoFisicaRepository avaliacoes;
    private final AlunoRepository alunos;
    private final RegistroPesoRepository pesos;
    private final Auditoria auditoria;
    private final FotosDaAvaliacaoService fotos;
    private final ColetaDeAvaliacaoRepository coletas;
    private final EquipeService equipe;
    private final UsuarioRepository usuarios;

    public AvaliacaoFisicaService(AvaliacaoFisicaRepository avaliacoes, AlunoRepository alunos,
                                  RegistroPesoRepository pesos, Auditoria auditoria, FotosDaAvaliacaoService fotos,
                                  ColetaDeAvaliacaoRepository coletas, EquipeService equipe, UsuarioRepository usuarios) {
        this.avaliacoes = avaliacoes;
        this.alunos = alunos;
        this.pesos = pesos;
        this.auditoria = auditoria;
        this.fotos = fotos;
        this.coletas = coletas;
        this.equipe = equipe;
        this.usuarios = usuarios;
    }

    /** Da mais recente para a mais antiga. Aluno de outra consultoria = 404. Também alimenta a exportação (LGPD). */
    @Transactional(readOnly = true)
    public List<AvaliacaoResponse> listar(UUID alunoId) {
        Exigir.existe(alunos.findById(alunoId), () -> new NaoEncontradoException("Aluno não encontrado."));
        Map<LocalDate, BigDecimal> pesoPorData = new HashMap<>();
        for (RegistroPeso p : pesos.findByAlunoIdOrderByDataAsc(alunoId)) {
            pesoPorData.put(p.getData(), p.getPesoKg());
        }
        var lista = avaliacoes.findByAlunoIdOrderByDataDesc(alunoId);
        var fotosDoAluno = fotos.doAluno(alunoId);
        Map<UUID, String> nomes = nomes(lista);
        return lista.stream()
                // Na mesma data, a do profissional vem antes da informada pelo aluno.
                .sorted(Comparator.comparing(AvaliacaoFisica::getData).reversed().thenComparing(AvaliacaoFisica::getOrigem))
                .map(a -> resposta(a, pesoPorData.get(a.getData()), fotosDoAluno, nomes)).toList();
    }

    /** Nome de quem mediu, só de gente desta consultoria (quem saiu da equipe continua com o nome na avaliação antiga). */
    private Map<UUID, String> nomes(List<AvaliacaoFisica> lista) {
        var ids = lista.stream().map(AvaliacaoFisica::getResponsavelId).filter(Objects::nonNull).collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return Map.of();
        }
        UUID consultoriaId = TenantContext.get();
        return usuarios.findAllById(ids).stream().filter(u -> consultoriaId.equals(u.getConsultoriaId()))
                .collect(Collectors.toMap(Usuario::getId, Usuario::getNome));
    }

    private static AvaliacaoResponse resposta(AvaliacaoFisica a, BigDecimal peso, List<FotosDaAvaliacaoService.Referencia> fotos,
                                              Map<UUID, String> nomes) {
        return new AvaliacaoResponse(a.getId(), a.getData(), a.medidas(), a.getObservacao(), peso, a.getVersao(), a.getCriadoEm(),
                a.getAlteradoEm(), a.getUnidade(), a.getOrigem(), a.getResponsavelId(), a.getResponsavelId() == null ? null : nomes.get(a.getResponsavelId()),
                fotos.stream().filter(f -> a.getId().equals(f.avaliacaoId())).map(AvaliacaoFisicaDtos.Foto::de).toList());
    }

    @Transactional
    @Auditar(acao = "AVALIACAO_FISICA_REGISTRADA", entidade = "AVALIACAO_FISICA", resumo = "Registrou uma avaliação física.")
    public AvaliacaoResponse registrar(UUID alunoId, AvaliacaoRequest r, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId);
        var valida = validar(r, false);
        UUID responsavel = r.responsavelId() == null ? usuarioId : exigirDaEquipe(r.responsavelId());
        if (avaliacoes.existsByAlunoIdAndDataAndOrigem(alunoId, valida.data(), Origem.PROFISSIONAL)) {
            throw dataEmUso();
        }
        AvaliacaoFisica a = new AvaliacaoFisica(alunoId, Origem.PROFISSIONAL, usuarioId);
        a.preencher(valida.data(), valida.medidas(), valida.unidade(), responsavel, valida.observacao(), usuarioId);
        return resposta(gravar(a));
    }

    /** Uma avaliação lida de um documento; {@code medidas} pelas chaves de {@link Medidas}. */
    public record Importada(LocalDate data, Map<String, BigDecimal> medidas, String observacao) {
        @Override
        public String toString() {
            return "Importada";
        }
    }

    /**
     * Avaliações da importação assistida, na transação de quem chama. Sem data, fora das regras ou em data já usada não
     * entra: nada é completado nem sobrescrito. Devolve quantas entraram.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public int importar(UUID alunoId, List<Importada> lista, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId);
        int gravadas = 0;
        for (Importada i : lista) {
            var pedido = new AvaliacaoRequest(i.data(), Medidas.de(i.medidas()), i.observacao(), null, Unidade.CM, null);
            if (!ValidacaoDaAvaliacao.problemas(pedido, LocalDate.now(Fuso.BRASILIA)).isEmpty()
                    || avaliacoes.existsByAlunoIdAndDataAndOrigem(alunoId, i.data(), Origem.PROFISSIONAL)) {
                continue;
            }
            var valida = ValidacaoDaAvaliacao.normalizar(pedido);
            AvaliacaoFisica a = new AvaliacaoFisica(alunoId, Origem.PROFISSIONAL, usuarioId);
            a.preencher(valida.data(), valida.medidas(), valida.unidade(), usuarioId, valida.observacao(), usuarioId);
            auditoria.registrarEvento("AVALIACAO_FISICA_REGISTRADA", "AVALIACAO_FISICA", gravar(a).getId(),
                    "Registrou uma avaliação física.");
            gravadas++;
        }
        return gravadas;
    }

    @Transactional
    @Auditar(acao = "AVALIACAO_FISICA_ALTERADA", entidade = "AVALIACAO_FISICA", resumo = "Alterou uma avaliação física.")
    public AvaliacaoResponse alterar(UUID id, AvaliacaoRequest r, UUID usuarioId) {
        AvaliacaoFisica a = buscar(id);
        exigirAlunoParaGravar(a.getAlunoId());
        conferirVersao(a, r.versao());
        var valida = validar(r, fotos.doAluno(a.getAlunoId()).stream().anyMatch(f -> id.equals(f.avaliacaoId())));
        UUID responsavel = r.responsavelId() == null || r.responsavelId().equals(a.getResponsavelId())
                ? a.getResponsavelId() : exigirDaEquipe(r.responsavelId());
        if (avaliacoes.existsByAlunoIdAndDataAndOrigemAndIdNot(a.getAlunoId(), valida.data(), a.getOrigem(), id)) {
            throw dataEmUso();
        }
        a.preencher(valida.data(), valida.medidas(), valida.unidade(), responsavel, valida.observacao(), usuarioId);
        return resposta(gravar(a));
    }

    /** Foto de uma vista na avaliação (a nova substitui). Sem transação: o envio ao bucket fica fora dela. */
    public UUID adicionarFoto(UUID id, VistaDaFoto vista, byte[] arquivo) {
        UUID alunoId = buscar(id).getAlunoId();
        return fotos.adicionar(alunoId, vista, arquivo, () -> {
            buscar(id);
            return FotosDaAvaliacaoService.Destino.avaliacao(id);
        }, () -> auditoria.registrarEvento("AVALIACAO_FOTO_ADICIONADA", "AVALIACAO_FISICA", id,
                "Adicionou uma foto a uma avaliação física."));
    }

    /** Só foto de avaliação: a da coleta é do aluno até a revisão. */
    @Transactional
    public void removerFoto(UUID alunoId, UUID fotoId) {
        var foto = fotos.remover(alunoId, fotoId, f -> f.avaliacaoId() != null);
        auditoria.registrarEvento("AVALIACAO_FOTO_REMOVIDA", "AVALIACAO_FISICA", foto.avaliacaoId(),
                "Removeu uma foto de uma avaliação física.");
    }

    private UUID exigirDaEquipe(UUID responsavelId) {
        if (equipe.responsaveis().stream().noneMatch(m -> m.id().equals(responsavelId))) {
            throw new ValidacaoException("Confira os dados da avaliação.", CODIGO_INVALIDA,
                    List.of(new ApiError.FieldError("responsavelId", "Escolha alguém da equipe.")));
        }
        return responsavelId;
    }

    /** {@code versao} opcional: quando vem e não é a atual, 409 (outra aba editou antes). */
    @Transactional
    public void excluir(UUID id, Long versao) {
        AvaliacaoFisica a = buscar(id);
        if (versao != null) {
            conferirVersao(a, versao);
        }
        fotos.apagarDaAvaliacao(id);
        // A coleta que virou esta avaliação não guarda mais o que o aluno informou.
        coletas.findByAvaliacaoId(id).forEach(ColetaDeAvaliacao::esquecer);
        coletas.flush();
        avaliacoes.delete(a);
        avaliacoes.flush();
        auditoria.registrarEvento("AVALIACAO_FISICA_EXCLUIDA", "AVALIACAO_FISICA", id, "Excluiu uma avaliação física.");
    }

    /** Anonimização e "Excluir minha conta" (LGPD): fotos, coletas e medidas saem inteiras. Roda na transação de quem chama. */
    @Transactional
    public void apagarDoAluno(UUID alunoId) {
        fotos.apagarDoAluno(alunoId);
        coletas.deleteAll(coletas.findByAlunoIdOrderByCriadoEmDesc(alunoId));
        coletas.flush();
        avaliacoes.deleteAll(avaliacoes.findByAlunoIdOrderByDataDesc(alunoId));
        avaliacoes.flush();
    }

    private static ValidacaoDaAvaliacao.Valida validar(AvaliacaoRequest r, boolean temFotos) {
        List<ApiError.FieldError> problemas = ValidacaoDaAvaliacao.problemas(r, LocalDate.now(Fuso.BRASILIA), temFotos);
        if (!problemas.isEmpty()) {
            throw new ValidacaoException("Confira os dados da avaliação.", CODIGO_INVALIDA, problemas);
        }
        return ValidacaoDaAvaliacao.normalizar(r);
    }

    /** O índice único é a rede da corrida entre duas abas gravando a mesma data. */
    private AvaliacaoFisica gravar(AvaliacaoFisica a) {
        try {
            return avaliacoes.saveAndFlush(a);
        } catch (DataIntegrityViolationException corrida) {
            throw dataEmUso();
        }
    }

    private AvaliacaoResponse resposta(AvaliacaoFisica a) {
        BigDecimal peso = pesos.findByAlunoIdAndData(a.getAlunoId(), a.getData()).map(RegistroPeso::getPesoKg).orElse(null);
        return resposta(a, peso, fotos.doAluno(a.getAlunoId()), nomes(List.of(a)));
    }

    private static ValidacaoException dataEmUso() {
        return new ValidacaoException("Confira os dados da avaliação.", CODIGO_INVALIDA,
                List.of(new ApiError.FieldError("data", "Já existe uma avaliação nesta data. Edite a que já existe.")));
    }

    private AvaliacaoFisica buscar(UUID id) {
        return avaliacoes.findById(id).orElseThrow(() -> new NaoEncontradoException("Avaliação não encontrada."));
    }

    private static void conferirVersao(AvaliacaoFisica a, Long versao) {
        if (versao == null || !versao.equals(a.getVersao())) {
            throw new ConflictException("Outra pessoa ou aba alterou esta avaliação. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
    }

    /** Gravar dado novo: o aluno existe e não foi anonimizado (medida corporal num cadastro anonimizado contraria a LGPD). */
    private void exigirAlunoParaGravar(UUID alunoId) {
        AlunoService.exigirNaoAnonimizado(
                alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado.")));
    }
}
