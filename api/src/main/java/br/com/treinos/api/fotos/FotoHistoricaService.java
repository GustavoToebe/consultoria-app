package br.com.treinos.api.fotos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.vitrine.VitrineResultadoRepository;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;

/**
 * Fotos antigas do aluno, enviadas pela equipe com a data original (V171; dado sensível, LGPD). Mesmo cuidado do
 * {@link FotoService}: tira todo metadado, o HTTP do bucket fica FORA das transações do banco (a transação só reserva a
 * linha ou enfileira a remoção) e nada daqui vai a log: nem id de foto, nem de aluno, nem a data, nem o arquivo.
 */
@Service
public class FotoHistoricaService {

    /**
     * Fotos antigas novas por aluno em 24 h. Maior que o {@link FotoService#POR_DIA} do aluno: quem migra de outra plataforma
     * sobe dezenas de uma vez. shortcut: número sem medição, ajustar quando um treinador real migrar o primeiro lote.
     */
    public static final int POR_DIA = 100;
    private static final Duration JANELA_DO_DIA = Duration.ofHours(24);
    static final String RESUMO_ADICIONADA = "Adicionou uma foto antiga do aluno.";
    static final String RESUMO_REMOVIDA = "Removeu uma foto antiga do aluno.";

    /** Metadados que a exportação do titular leva: nunca os bytes. */
    public record FotoExportada(LocalDate data, String posicao, Instant enviadaEm) { }

    private final FotoHistoricaRepository historicas;
    private final FotoRemocaoRepositorio remocoes;
    private final ObjectProvider<ArmazenamentoDeFotos> armazenamento;
    private final FotosProperties propriedades;
    private final AlunoRepository alunos;
    private final Auditoria auditoria;
    private final VitrineResultadoRepository resultados;
    private final TransactionTemplate transacao;

    public FotoHistoricaService(FotoHistoricaRepository historicas, FotoRemocaoRepositorio remocoes,
                                ObjectProvider<ArmazenamentoDeFotos> armazenamento, FotosProperties propriedades,
                                AlunoRepository alunos, Auditoria auditoria, VitrineResultadoRepository resultados,
                                PlatformTransactionManager gerenteDeTransacao) {
        this.resultados = resultados;
        this.historicas = historicas;
        this.remocoes = remocoes;
        this.armazenamento = armazenamento;
        this.propriedades = propriedades;
        this.alunos = alunos;
        this.auditoria = auditoria;
        this.transacao = new TransactionTemplate(gerenteDeTransacao);
    }

    /**
     * Guarda a foto antiga do aluno e devolve o id. Ordem das recusas: fotos desligadas (503), data e posição (422), arquivo
     * (422/413), aluno de outra consultoria (404), anonimizado (409) e limite do dia (422). A data é a do dia de Brasília.
     */
    public UUID enviar(UsuarioAutenticado eu, UUID alunoId, String dataTexto, String posicaoTexto, byte[] recebido) {
        ArmazenamentoDeFotos bucket = exigirLigadas();
        LocalDate data = lerData(dataTexto);
        PosicaoDaFoto posicao = posicaoDe(posicaoTexto);
        List<ApiError.FieldError> problemas = new java.util.ArrayList<>();
        if (data == null) {
            problemas.add(new ApiError.FieldError("data", "Informe a data em que a foto foi tirada."));
        } else {
            // Mesma faixa de qualquer registro do que aconteceu (peso, lesão): de 1900 até hoje, em Brasília; futuro não.
            problemas.addAll(FaixaDeData.problemas(FaixaDeData.hoje(), FaixaDeData.REGISTRO.campo("data", "Data da foto", data)));
        }
        if (posicao == null) {
            problemas.add(new ApiError.FieldError("posicao", "Escolha a posição da foto."));
        }
        if (!problemas.isEmpty()) {
            throw new ValidacaoException("Confira os dados da foto.", "FOTO_HISTORICA_INVALIDA", problemas);
        }
        byte[] jpeg = FotoService.limpar(recebido);
        ObjetoDeFoto objeto = transacao.execute(s -> reservar(alunoId, data, posicao, eu.usuarioId(), jpeg.length));
        try {
            bucket.gravar(objeto.chave(), jpeg);
        } catch (RuntimeException falha) {
            // Pode ter gravado pela metade: tira a linha e manda apagar o objeto, que a remoção repete até dar certo.
            transacao.executeWithoutResult(s -> {
                historicas.deleteById(objeto.fotoId());
                remocoes.enfileirar(List.of(objeto));
            });
            throw FotoException.falhaNoArmazenamento();
        }
        transacao.executeWithoutResult(s ->
                auditoria.registrarEvento("FOTO_HISTORICA_ADICIONADA", "ALUNO", alunoId, RESUMO_ADICIONADA));
        return objeto.fotoId();
    }

    private static LocalDate lerData(String texto) {
        try {
            return texto == null ? null : LocalDate.parse(texto.strip());
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private static PosicaoDaFoto posicaoDe(String texto) {
        if (texto == null) {
            return null;
        }
        for (PosicaoDaFoto p : PosicaoDaFoto.values()) {
            if (p.name().equals(texto.strip())) {
                return p;
            }
        }
        return null;
    }

    private ObjetoDeFoto reservar(UUID alunoId, LocalDate data, PosicaoDaFoto posicao, UUID usuarioId, int tamanho) {
        // Trava o aluno: duas fotos ao mesmo tempo não passam juntas do limite do dia. A consultoria do objeto vem desta linha do banco.
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        if (aluno.isAnonimizado()) {
            throw new ConflictException("Este aluno foi anonimizado e não pode receber fotos.", "ALUNO_ANONIMIZADO");
        }
        Instant agora = Instant.now();
        if (historicas.countByAlunoIdAndCriadaEmAfter(alunoId, agora.minus(JANELA_DO_DIA)) >= POR_DIA) {
            throw FotoException.limiteDasHistoricas();
        }
        UUID id = historicas.saveAndFlush(new FotoHistorica(alunoId, data, posicao, usuarioId, tamanho, agora)).getId();
        return new ObjetoDeFoto(aluno.getConsultoriaId(), id);
    }

    /** Apaga a linha e manda o objeto para a fila de remoção do bucket. Aluno ou foto de outra consultoria (ou de outro aluno): 404. */
    @Transactional
    public void remover(UUID alunoId, UUID fotoId) {
        alunos.buscarParaAlterar(alunoId); // em fila com quem está gravando um resultado da página com esta foto
        FotoHistorica foto = historicas.findById(fotoId).filter(f -> f.getAlunoId().equals(alunoId))
                .orElseThrow(() -> new NaoEncontradoException("Foto não encontrada."));
        historicas.delete(foto);
        historicas.flush();
        remocoes.enfileirar(List.of(ObjetoDeFoto.de(foto)));
        resultados.apagarDaFoto(fotoId);
        auditoria.registrarEvento("FOTO_HISTORICA_REMOVIDA", "ALUNO", alunoId, RESUMO_REMOVIDA);
    }

    /** O treinador vê pelo aluno da rota; a permissão é conferida nela. Outra consultoria ou outro aluno: 404. */
    @Transactional(readOnly = true)
    public byte[] lerDoTreinador(UUID alunoId, UUID fotoId) {
        return ler(alunoId, fotoId);
    }

    /** O aluno vê só as próprias (de outro aluno ou consultoria: 404). */
    @Transactional(readOnly = true)
    public byte[] lerDoAluno(UsuarioAutenticado eu, UUID fotoId) {
        return ler(AlunoAppService.alunoDaSessao(eu), fotoId);
    }

    private byte[] ler(UUID alunoId, UUID fotoId) {
        FotoHistorica foto = historicas.findById(fotoId).filter(f -> f.getAlunoId().equals(alunoId))
                .orElseThrow(() -> new NaoEncontradoException("Foto não encontrada."));
        return exigirLigadas().ler(ObjetoDeFoto.de(foto).chave());
    }

    private ArmazenamentoDeFotos exigirLigadas() {
        ArmazenamentoDeFotos bucket = propriedades.habilitado() ? armazenamento.getIfAvailable() : null;
        if (bucket == null) {
            throw FotoException.indisponivel();
        }
        return bucket;
    }

    /** Anonimização e exclusão da conta: as fotos antigas saem do banco e do bucket (pela fila). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void removerTodasDoAluno(UUID alunoId) {
        List<FotoHistorica> doAluno = historicas.findByAlunoId(alunoId);
        if (doAluno.isEmpty()) {
            return;
        }
        historicas.deleteAll(doAluno);
        historicas.flush();
        remocoes.enfileirar(doAluno.stream().map(ObjetoDeFoto::de).toList());
    }

    /** Exportação do titular: data, posição e quando entraram (sem os bytes). */
    @Transactional(readOnly = true)
    public List<FotoExportada> metadados(UUID alunoId) {
        return historicas.findByAlunoIdOrderByDataDaFotoAscCriadaEmAsc(alunoId).stream()
                .map(f -> new FotoExportada(f.getDataDaFoto(), f.getPosicao().rotulo(), f.getCriadaEm())).toList();
    }
}
