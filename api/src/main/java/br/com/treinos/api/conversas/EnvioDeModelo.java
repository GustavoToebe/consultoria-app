package br.com.treinos.api.conversas;

import br.com.treinos.api.conversas.ConversasDtos.Tipo;
import br.com.treinos.api.whatsapp.MetaCliente;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;

/** Como a fila manda um modelo aprovado: o único tipo que sai fora da janela de 24 horas. */
@Component
class EnvioDeModelo implements EnvioPorTipo {

    private final ModeloEnviadoRepository modelos;
    private final CifraDasConversas cifra;
    private final MetaCliente meta;
    private final JsonMapper json;

    EnvioDeModelo(ModeloEnviadoRepository modelos, CifraDasConversas cifra, MetaCliente meta, JsonMapper json) {
        this.modelos = modelos;
        this.cifra = cifra;
        this.meta = meta;
        this.json = json;
    }

    @Override
    public Tipo tipo() {
        return Tipo.MODELO;
    }

    @Override
    public Optional<Supplier<MetaCliente.EnvioDeTexto>> preparar(Mensagem mensagem, String token, String numero, String para) {
        return modelos.findById(mensagem.getId()).flatMap(m -> {
            String corpo = cifra.decifrar(mensagem.getConsultoriaId(), m.getVariaveisCifradas());
            if (corpo == null) {
                return Optional.empty();
            }
            List<String> variaveis = new ArrayList<>();
            json.readTree(corpo).forEach(v -> variaveis.add(v.asString("")));
            String nome = m.getNome();
            String idioma = m.getIdioma();
            Supplier<MetaCliente.EnvioDeTexto> envio = () -> meta.enviarModeloDaConversa(token, numero, para, nome, idioma, variaveis);
            return Optional.of(envio);
        });
    }
}
