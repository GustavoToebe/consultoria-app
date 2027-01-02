package br.com.treinos.api.conversas;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.conversas.RespostasEModelosDtos.RespostaProntaRequest;
import br.com.treinos.api.conversas.RespostasEModelosDtos.RespostaProntaResponse;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;
import java.util.UUID;

/** As respostas prontas da consultoria: da equipe que responde, sem dono. */
@Service
public class RespostasProntasService {

    static final int MAXIMO = 50;

    private final RespostaProntaRepository respostas;
    private final ConsultoriaRepository consultorias;

    RespostasProntasService(RespostaProntaRepository respostas, ConsultoriaRepository consultorias) {
        this.respostas = respostas;
        this.consultorias = consultorias;
    }

    @Transactional(readOnly = true)
    public List<RespostaProntaResponse> listar() {
        return respostas.findAllByOrderByTituloAscIdAsc().stream().map(RespostasProntasService::resposta).toList();
    }

    @Transactional
    public RespostaProntaResponse criar(RespostaProntaRequest r) {
        consultorias.travar(TenantContext.get()); // antes de contar
        if (respostas.count() >= MAXIMO) {
            throw ConversasException.limiteDeRespostas();
        }
        return resposta(respostas.saveAndFlush(RespostaPronta.nova(limpo(r.titulo()), limpo(r.texto()))));
    }

    @Transactional
    public RespostaProntaResponse alterar(UUID id, RespostaProntaRequest r) {
        RespostaPronta resposta = achar(id);
        if (!Objects.equals(resposta.getVersao(), r.versao())) {
            throw new ConflictException("Outra pessoa ou aba alterou esta resposta. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
        resposta.mudar(limpo(r.titulo()), limpo(r.texto()));
        respostas.flush();
        return resposta(resposta);
    }

    @Transactional
    public void apagar(UUID id) {
        respostas.delete(achar(id));
    }

    private RespostaPronta achar(UUID id) {
        return respostas.findById(id).orElseThrow(() -> new NaoEncontradoException("Resposta pronta não encontrada."));
    }

    private static String limpo(String texto) {
        return texto.replace("\u0000", "").strip();
    }

    private static RespostaProntaResponse resposta(RespostaPronta r) {
        return new RespostaProntaResponse(r.getId(), r.getTitulo(), r.getTexto(), r.getVersao());
    }
}
