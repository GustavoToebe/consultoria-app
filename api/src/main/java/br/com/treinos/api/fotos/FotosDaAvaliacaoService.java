package br.com.treinos.api.fotos;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.function.Supplier;

/**
 * Fotos por vista da avaliação física e da coleta (dado sensível, LGPD). Mesmo cuidado do {@link FotoHistoricaService}: tira
 * todo metadado, o HTTP do bucket fica fora das transações, nada vai a log. Uma foto por vista: a nova substitui a anterior.
 * Quem chama autoriza; o {@code destino} roda já com o aluno travado e devolve onde a foto entra (ou recusa).
 */
@Service
public class FotosDaAvaliacaoService {

    /** Fotos novas por aluno em 24 h: seis vistas com folga para refazer. */
    public static final int POR_DIA = 40;

    /** Onde a foto entra: exatamente um dos dois ids preenchido. */
    public record Destino(UUID coletaId, UUID avaliacaoId) {
        public static Destino coleta(UUID id) { return new Destino(id, null); }
        public static Destino avaliacao(UUID id) { return new Destino(null, id); }
    }

    /** O que as respostas levam: o id (para baixar os bytes) e a vista. */
    public record Referencia(UUID id, VistaDaFoto vista, UUID coletaId, UUID avaliacaoId) { }

    private final FotoDaAvaliacaoRepository fotos;
    private final FotoRemocaoRepositorio remocoes;
    private final ObjectProvider<ArmazenamentoDeFotos> armazenamento;
    private final FotosProperties propriedades;
    private final AlunoRepository alunos;
    private final LimiteTentativas limite;
    private final TransactionTemplate transacao;

    public FotosDaAvaliacaoService(FotoDaAvaliacaoRepository fotos, FotoRemocaoRepositorio remocoes,
                                   ObjectProvider<ArmazenamentoDeFotos> armazenamento, FotosProperties propriedades,
                                   AlunoRepository alunos, PlatformTransactionManager gerenteDeTransacao, LimiteTentativas limite) {
        this.fotos = fotos;
        this.remocoes = remocoes;
        this.armazenamento = armazenamento;
        this.propriedades = propriedades;
        this.alunos = alunos;
        this.limite = limite;
        this.transacao = new TransactionTemplate(gerenteDeTransacao);
    }

    public boolean ligadas() {
        return propriedades.habilitado();
    }

    /** Guarda a foto e devolve o id. Sem transação de quem chama. */
    public UUID adicionar(UUID alunoId, VistaDaFoto vista, byte[] recebido, Supplier<Destino> destino) {
        return adicionar(alunoId, vista, recebido, destino, () -> { });
    }

    /** {@code naTroca} roda na transação que conclui a troca (a auditoria exige uma). */
    public UUID adicionar(UUID alunoId, VistaDaFoto vista, byte[] recebido, Supplier<Destino> destino, Runnable naTroca) {
        ArmazenamentoDeFotos bucket = exigirLigadas();
        byte[] jpeg = FotoService.limpar(recebido);
        // 1ª transação só reserva: a foto anterior da vista só sai depois de a nova estar no bucket.
        ObjetoDeFoto objeto = transacao.execute(s -> {
            Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
            if (aluno.isAnonimizado()) {
                throw new ConflictException("Este aluno foi anonimizado e não pode receber fotos.", "ALUNO_ANONIMIZADO");
            }
            Destino onde = destino.get();
            if (!limite.fotoDaAvaliacaoCabe(alunoId, POR_DIA)) {
                throw FotoException.limiteDaAvaliacao();
            }
            UUID id = fotos.saveAndFlush(new FotoDaAvaliacao(alunoId, onde.coletaId(), onde.avaliacaoId(), vista, jpeg.length)).getId();
            return new ObjetoDeFoto(aluno.getConsultoriaId(), id);
        });
        try {
            bucket.gravar(objeto.chave(), jpeg);
        } catch (RuntimeException falha) {
            transacao.executeWithoutResult(s -> {
                fotos.deleteById(objeto.fotoId());
                remocoes.enfileirar(List.of(objeto));
            });
            throw FotoException.falhaNoArmazenamento();
        }
        transacao.executeWithoutResult(s -> {
            substituirAnteriores(alunoId, objeto);
            naTroca.run();
        });
        return objeto.fotoId();
    }

    /** Com a nova já no bucket: saem as mais antigas da mesma vista (a mais nova ganha, mesmo com dois envios juntos). */
    private void substituirAnteriores(UUID alunoId, ObjetoDeFoto objeto) {
        alunos.buscarParaAlterar(alunoId);
        FotoDaAvaliacao nova = fotos.findById(objeto.fotoId()).orElse(null);
        if (nova == null) {
            // Cancelada, anonimizada ou trocada enquanto subia: o objeto recém-gravado também sai.
            remocoes.enfileirar(List.of(objeto));
            return;
        }
        List<FotoDaAvaliacao> doDestino = nova.getColetaId() != null ? fotos.findByColetaId(nova.getColetaId())
                : fotos.findByAvaliacaoId(nova.getAvaliacaoId());
        apagar(doDestino.stream().filter(f -> f.getVista() == nova.getVista() && !f.getId().equals(nova.getId())
                && !f.getCriadaEm().isAfter(nova.getCriadaEm())).toList());
    }

    /** Os bytes da foto do aluno, se {@code permitida} disser que sim; senão, o mesmo 404 da inexistente. */
    @Transactional(readOnly = true)
    public byte[] ler(UUID alunoId, UUID fotoId, Predicate<Referencia> permitida) {
        FotoDaAvaliacao foto = buscar(alunoId, fotoId, permitida);
        return exigirLigadas().ler(ChaveDeFoto.de(foto.getConsultoriaId(), foto.getId()));
    }

    @Transactional
    public Referencia remover(UUID alunoId, UUID fotoId, Predicate<Referencia> permitida) {
        FotoDaAvaliacao foto = buscar(alunoId, fotoId, permitida);
        apagar(List.of(foto));
        return referencia(foto);
    }

    private FotoDaAvaliacao buscar(UUID alunoId, UUID fotoId, Predicate<Referencia> permitida) {
        return fotos.findById(fotoId).filter(f -> f.getAlunoId().equals(alunoId)).filter(f -> permitida.test(referencia(f)))
                .orElseThrow(() -> new NaoEncontradoException("Foto não encontrada."));
    }

    /** Todas as do aluno (avaliações e coletas), para montar as respostas numa consulta só. */
    @Transactional(readOnly = true)
    public List<Referencia> doAluno(UUID alunoId) {
        return fotos.findByAlunoId(alunoId).stream()
                // Durante a troca há duas na mesma vista: a antiga (já gravada) vem primeiro.
                .sorted(java.util.Comparator.comparing(FotoDaAvaliacao::getVista).thenComparing(FotoDaAvaliacao::getCriadaEm))
                .map(FotosDaAvaliacaoService::referencia).toList();
    }

    private static Referencia referencia(FotoDaAvaliacao f) {
        return new Referencia(f.getId(), f.getVista(), f.getColetaId(), f.getAvaliacaoId());
    }

    /** Revisão aceita: as fotos da coleta passam a ser da avaliação. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void incorporar(UUID coletaId, UUID avaliacaoId) {
        fotos.findByColetaId(coletaId).forEach(f -> f.incorporar(avaliacaoId));
        fotos.flush();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDaColeta(UUID coletaId) {
        apagar(fotos.findByColetaId(coletaId));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDaAvaliacao(UUID avaliacaoId) {
        apagar(fotos.findByAvaliacaoId(avaliacaoId));
    }

    /** Anonimização e exclusão da conta. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoAluno(UUID alunoId) {
        apagar(fotos.findByAlunoId(alunoId));
    }

    /** Linha fora do banco e objeto na fila de remoção do bucket, na transação de quem chama. */
    private void apagar(List<FotoDaAvaliacao> linhas) {
        if (linhas.isEmpty()) {
            return;
        }
        fotos.deleteAll(linhas);
        fotos.flush();
        remocoes.enfileirar(linhas.stream().map(f -> new ObjetoDeFoto(f.getConsultoriaId(), f.getId())).toList());
    }

    private ArmazenamentoDeFotos exigirLigadas() {
        ArmazenamentoDeFotos bucket = propriedades.habilitado() ? armazenamento.getIfAvailable() : null;
        if (bucket == null) {
            throw FotoException.indisponivel();
        }
        return bucket;
    }
}
