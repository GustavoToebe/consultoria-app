package br.com.treinos.api.cuidados;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.cuidados.CuidadoDtos.LiberacaoResponse;
import br.com.treinos.api.cuidados.CuidadoDtos.LiberacoesResponse;
import br.com.treinos.api.exames.RegrasDoExame;
import br.com.treinos.api.fotos.ArquivosDeExame;
import br.com.treinos.api.fotos.JpegSemMetadados;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Liberação médica: data ou anexo, com validade, só como registro. O anexo segue o caminho do original do exame
 * ({@link ArquivosDeExame}: mesmo bucket, prefixo e fila de remoção), com o id da linha e sem o nome original. O HTTP do bucket fica
 * fora das transações. Nada do arquivo vai a log, auditoria ou mensagem de erro.
 */
@Service
public class LiberacaoMedicaService {

    private static final String CODIGO = "LIBERACAO_INVALIDA";

    private final LiberacaoMedicaRepository liberacoes;
    private final AlunoRepository alunos;
    private final UsuarioRepository usuarios;
    private final Auditoria auditoria;
    private final ArquivosDeExame arquivos;
    private final TransactionTemplate transacao;

    public LiberacaoMedicaService(LiberacaoMedicaRepository liberacoes, AlunoRepository alunos, UsuarioRepository usuarios,
                                  Auditoria auditoria, ArquivosDeExame arquivos, PlatformTransactionManager transacoes) {
        this.liberacoes = liberacoes;
        this.alunos = alunos;
        this.usuarios = usuarios;
        this.auditoria = auditoria;
        this.arquivos = arquivos;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @Transactional(readOnly = true)
    public LiberacoesResponse listar(UUID alunoId) {
        return new LiberacoesResponse(arquivos.disponivel(), exportar(alunoId));
    }

    /** As mesmas linhas, sem o anexo: também é o que vai na exportação do aluno. */
    @Transactional(readOnly = true)
    public List<LiberacaoResponse> exportar(UUID alunoId) {
        if (alunos.findById(alunoId).isEmpty()) {
            throw new NaoEncontradoException("Aluno não encontrado.");
        }
        return liberacoes.doAluno(alunoId).stream().map(this::resposta).toList();
    }

    /**
     * {@code arquivo} nulo = sem anexo, e então a data é obrigatória. O reenvio do mesmo {@code pedidoId} devolve a já registrada,
     * sem gravar outro anexo.
     */
    public LiberacaoResponse registrar(UUID alunoId, LocalDate data, LocalDate validade, byte[] arquivo, UUID pedidoId, UUID usuarioId) {
        exigirDatas(data, validade, arquivo != null);
        UUID id = UUID.randomUUID();
        if (arquivo == null) {
            return transacao.execute(t -> {
                exigirAlunoParaGravar(alunoId);
                LiberacaoResponse feita = jaFeita(alunoId, pedidoId, data, validade, null, null);
                if (feita != null) {
                    return feita;
                }
                exigirTeto(alunoId);
                return gravar(new LiberacaoMedica(id, alunoId, data, validade, null, null, usuarioId, pedidoId));
            });
        }
        if (arquivo.length > RegrasDoExame.ARQUIVO_BYTES_MAXIMO) {
            throw LiberacaoException.arquivoGrande();
        }
        String tipo = RegrasDoExame.tipoDoArquivo(arquivo);
        if (tipo == null) {
            throw LiberacaoException.arquivoInvalido();
        }
        byte[] bytes = "JPEG".equals(tipo) ? semMetadados(arquivo) : arquivo;
        if (!arquivos.disponivel()) {
            throw LiberacaoException.arquivoIndisponivel();
        }
        String extensao = RegrasDoExame.extensao(tipo);
        UUID consultoriaId = TenantContext.get();
        LiberacaoResponse anterior = transacao.execute(t -> {
            UUID consultoria = exigirAlunoParaGravar(alunoId);
            LiberacaoResponse feita = jaFeita(alunoId, pedidoId, data, validade, tipo, bytes.length);
            if (feita == null) {
                exigirTeto(alunoId);
                arquivos.reservar(consultoria, id);
            }
            return feita;
        });
        if (anterior != null) {
            return anterior;
        }
        try {
            arquivos.gravar(consultoriaId, id, extensao, bytes);
        } catch (RuntimeException falha) {
            throw LiberacaoException.arquivoIndisponivel();
        }
        try {
            LiberacaoResponse resposta = transacao.execute(t -> {
                exigirAlunoParaGravar(alunoId); // confere de novo: entre a reserva e aqui o aluno pode ter sido anonimizado
                LiberacaoResponse outra = jaFeita(alunoId, pedidoId, data, validade, tipo, bytes.length);
                if (outra != null) {
                    return outra;
                }
                exigirTeto(alunoId);
                LiberacaoResponse feita = gravar(new LiberacaoMedica(id, alunoId, data, validade, tipo, bytes.length, usuarioId, pedidoId));
                arquivos.confirmar(consultoriaId, id);
                return feita;
            });
            if (!resposta.id().equals(id)) {
                arquivos.apagarExtensao(consultoriaId, id, extensao); // outro envio do mesmo pedido chegou primeiro
            }
            return resposta;
        } catch (RuntimeException falha) {
            arquivos.apagarExtensao(consultoriaId, id, extensao);
            throw falha;
        }
    }

    /** A registrada por este pedido, ou {@code null}. O mesmo pedido com outro conteúdo é 409. */
    private LiberacaoResponse jaFeita(UUID alunoId, UUID pedidoId, LocalDate data, LocalDate validade, String tipo, Integer tamanho) {
        if (pedidoId == null) {
            return null;
        }
        return liberacoes.findByAlunoIdAndPedidoId(alunoId, pedidoId).map(l -> {
            if (!Objects.equals(l.getData(), data) || !Objects.equals(l.getValidade(), validade)
                    || !Objects.equals(l.getArquivoTipo(), tipo) || !Objects.equals(l.getArquivoTamanho(), tamanho)) {
                throw new ConflictException("Este registro já foi salvo com outros dados. Recarregue para ver o que ficou gravado.",
                        "PEDIDO_JA_USADO");
            }
            return resposta(l);
        }).orElse(null);
    }

    /** O anexo para baixar; 404 se a liberação não é deste aluno ou não tem anexo. */
    public Anexo anexo(UUID alunoId, UUID id) {
        LiberacaoMedica l = transacao.execute(t -> buscar(alunoId, id));
        if (l.getArquivoTipo() == null) {
            throw new NaoEncontradoException("Liberação sem anexo.");
        }
        try {
            return new Anexo(l.getArquivoTipo(),
                    arquivos.ler(TenantContext.get(), id, RegrasDoExame.extensao(l.getArquivoTipo())));
        } catch (NaoEncontradoException naoExiste) {
            throw naoExiste;
        } catch (RuntimeException falha) {
            throw LiberacaoException.arquivoIndisponivel();
        }
    }

    @Transactional
    public void excluir(UUID alunoId, UUID id) {
        LiberacaoMedica l = buscar(alunoId, id);
        if (l.getArquivoTipo() != null) {
            arquivos.enfileirarRemocao(TenantContext.get(), List.of(id));
        }
        liberacoes.delete(l);
        auditoria.registrarEvento("LIBERACAO_MEDICA_REMOVIDA", "LIBERACAO_MEDICA", id, "Removeu uma liberação médica.");
    }

    /** Anonimização e "Excluir minha conta": saem as linhas e os anexos vão para a fila de remoção do bucket. */
    @Transactional
    public void apagarDoAluno(UUID consultoriaId, UUID alunoId) {
        List<LiberacaoMedica> doAluno = liberacoes.doAluno(alunoId);
        arquivos.enfileirarRemocao(consultoriaId,
                doAluno.stream().filter(l -> l.getArquivoTipo() != null).map(LiberacaoMedica::getId).toList());
        liberacoes.deleteAll(doAluno);
    }

    private LiberacaoResponse gravar(LiberacaoMedica l) {
        liberacoes.saveAndFlush(l);
        auditoria.registrarEvento("LIBERACAO_MEDICA_REGISTRADA", "LIBERACAO_MEDICA", l.getId(), "Registrou uma liberação médica.");
        return resposta(l);
    }

    private LiberacaoResponse resposta(LiberacaoMedica l) {
        String quem = usuarios.findById(l.getRegistradoPor()).filter(u -> u.getConsultoriaId().equals(TenantContext.get()))
                .map(u -> u.getNome()).orElse(null);
        return new LiberacaoResponse(l.getId(), l.getData(), l.getValidade(), l.getArquivoTipo(), quem, l.getCriadoEm());
    }

    private static void exigirDatas(LocalDate data, LocalDate validade, boolean comArquivo) {
        FaixaDeData.exigir(CODIGO, FaixaDeData.REGISTRO.campo("data", "Data da liberação", data),
                FaixaDeData.DATA_COM_FUTURO.campo("validade", "Validade", validade));
        if (data == null && !comArquivo) {
            throw invalido("data", "Informe a data ou anexe a liberação.");
        }
        if (data != null && validade != null && validade.isBefore(data)) {
            throw invalido("validade", "A validade não pode ser antes da data.");
        }
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException(mensagem, CODIGO, List.of(new ApiError.FieldError(campo, mensagem)));
    }

    private static byte[] semMetadados(byte[] jpeg) {
        try {
            return JpegSemMetadados.limpar(jpeg);
        } catch (IllegalArgumentException e) {
            throw LiberacaoException.arquivoInvalido();
        }
    }

    private LiberacaoMedica buscar(UUID alunoId, UUID id) {
        return liberacoes.findByIdAndAlunoId(id, alunoId)
                .orElseThrow(() -> new NaoEncontradoException("Liberação médica não encontrada."));
    }

    /** Trava o aluno e devolve a consultoria dele (sempre do banco). */
    private UUID exigirAlunoParaGravar(UUID alunoId) {
        var aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        return aluno.getConsultoriaId();
    }

    /** O mesmo teto dos exames. */
    private void exigirTeto(UUID alunoId) {
        if (liberacoes.countByAlunoId(alunoId) >= RegrasDoExame.EXAMES_POR_ALUNO) {
            throw LiberacaoException.limite();
        }
    }

    /** O anexo lido do bucket (classe, não record: o Error Prone recusa array em record). */
    public static final class Anexo {
        private final String tipo;
        private final byte[] bytes;

        Anexo(String tipo, byte[] bytes) {
            this.tipo = tipo;
            this.bytes = bytes;
        }

        public String tipo() {
            return tipo;
        }

        public byte[] bytes() {
            return bytes;
        }
    }
}
