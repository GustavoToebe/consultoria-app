package br.com.treinos.api.marcacaodieta;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.TenantId;

import java.util.UUID;

/** "Marcar alimentos da dieta" do aluno. Só leitura pelo JPA (a gravação é do {@link MarcacaoDaDietaUpsert}); sem linha = ligada. */
@Entity
@Immutable
@Table(name = "preferencia_de_marcacao")
public class PreferenciaDeMarcacao {

    @Id
    @Column(name = "aluno_id")
    private UUID alunoId;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(nullable = false)
    private boolean ativa;

    protected PreferenciaDeMarcacao() {
    }

    public UUID getAlunoId() { return alunoId; }
    public boolean isAtiva() { return ativa; }
}
