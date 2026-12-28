package br.com.treinos.api.agente.fontes;

import br.com.treinos.api.web.Buscas;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;

import java.util.UUID;

/** Uma parte do texto lido (V361), já limpa. {@code bloqueado} = hormônio ou ergogênico: nunca vai ao provedor. */
@Entity
@Table(name = "agente_fonte_trecho")
public class AgenteFonteTrecho {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    UUID consultoriaId;
    @Column(name = "fonte_id", nullable = false, updatable = false)
    UUID fonteId;
    int ordem;
    String titulo;
    Integer pagina;
    String texto;
    String busca;
    boolean bloqueado;
    @Version
    long versao;

    protected AgenteFonteTrecho() {
    }

    AgenteFonteTrecho(UUID fonteId, int ordem, String titulo, Integer pagina, String texto) {
        this.fonteId = fonteId;
        this.ordem = ordem;
        this.pagina = pagina;
        escrever(titulo, texto);
    }

    /** O texto (já limpo) e o que sai dele: a coluna de busca e o bloqueio. */
    void escrever(String novoTitulo, String novoTexto) {
        titulo = novoTitulo;
        texto = novoTexto;
        busca = Buscas.semAcento(novoTitulo == null ? novoTexto : novoTitulo + " " + novoTexto);
        bloqueado = LimpezaDaFonte.sobreHormonio(busca);
    }
}
