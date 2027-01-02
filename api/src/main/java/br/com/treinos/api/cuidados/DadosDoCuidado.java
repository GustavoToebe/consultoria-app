package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CuidadoSaude.Alergeno;
import br.com.treinos.api.cuidados.CuidadoSaude.Lado;
import br.com.treinos.api.cuidados.CuidadoSaude.Nivel;
import br.com.treinos.api.cuidados.CuidadoSaude.Regiao;
import br.com.treinos.api.cuidados.CuidadoSaude.Situacao;
import br.com.treinos.api.cuidados.CuidadoSaude.Tipo;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

/** O que a pessoa informa sobre um cuidado. {@code equals} diz se algo mudou; {@code toString} nunca mostra o conteúdo. */
@Embeddable
public record DadosDoCuidado(
        @Enumerated(EnumType.STRING) @Column(nullable = false) Tipo tipo,
        @Enumerated(EnumType.STRING) Alergeno codigo,
        @Column(name = "alimento_id") UUID alimentoId,
        @Column(name = "catalogo_alimento_id") UUID catalogoAlimentoId,
        @Column(name = "grupo_do_alimento") String grupoDoAlimento,
        @Column(name = "nome_do_alimento") String nomeDoAlimento,
        @Column(name = "o_que") String oQue,
        @Enumerated(EnumType.STRING) Regiao regiao,
        @Column(name = "regiao_texto") String regiaoTexto,
        @Enumerated(EnumType.STRING) Lado lado,
        @Column(name = "gravidade_informada") String gravidadeInformada,
        Integer intensidade,
        LocalDate inicio,
        LocalDate fim,
        @Enumerated(EnumType.STRING) @Column(nullable = false) Situacao situacao,
        @Column(name = "em_recuperacao", nullable = false) boolean emRecuperacao,
        @Enumerated(EnumType.STRING) Nivel nivel,
        String orientacao,
        @Column(name = "anotacao_interna") String anotacaoInterna) {

    /** O que afeta o alerta (A5): mudando, a dispensa anterior deixa de valer. Texto, datas e anotações não entram. */
    boolean mesmoAlerta(DadosDoCuidado o) {
        return tipo == o.tipo && codigo == o.codigo && Objects.equals(alimentoId, o.alimentoId)
                && Objects.equals(catalogoAlimentoId, o.catalogoAlimentoId) && Objects.equals(grupoDoAlimento, o.grupoDoAlimento)
                && Objects.equals(nomeDoAlimento, o.nomeDoAlimento)
                && regiao == o.regiao && Objects.equals(regiaoTexto, o.regiaoTexto) && lado == o.lado && nivel == o.nivel
                && ativo() == o.ativo();
    }

    /** Informado ou confirmado: confirmar não muda o que já alertava (a dispensa continua valendo). */
    boolean ativo() {
        return situacao == Situacao.INFORMADO || situacao == Situacao.CONFIRMADO;
    }

    DadosDoCuidado comSituacao(Situacao nova) {
        return new DadosDoCuidado(tipo, codigo, alimentoId, catalogoAlimentoId, grupoDoAlimento, nomeDoAlimento, oQue, regiao, regiaoTexto,
                lado, gravidadeInformada, intensidade, inicio, fim, nova, emRecuperacao, nivel, orientacao, anotacaoInterna);
    }

    DadosDoCuidado comNivel(Nivel novo) {
        return new DadosDoCuidado(tipo, codigo, alimentoId, catalogoAlimentoId, grupoDoAlimento, nomeDoAlimento, oQue, regiao, regiaoTexto,
                lado, gravidadeInformada, intensidade, inicio, fim, situacao, emRecuperacao, novo, orientacao, anotacaoInterna);
    }

    /** O título curto, como o {@code tituloDoCuidado} do app; lesão e dor dizem onde. */
    String titulo() {
        if (regiao != null) {
            String onde = regiao == Regiao.OUTRA ? regiaoTexto : regiao.rotulo();
            return tipo.rotulo() + ": " + onde + (lado == null ? "" : " " + lado.name().toLowerCase(java.util.Locale.ROOT));
        }
        return nomeDoAlimento != null ? nomeDoAlimento : oQue != null ? oQue : codigo != null ? codigo.rotulo()
                : grupoDoAlimento != null ? grupoDoAlimento : tipo.rotulo();
    }

    DadosDoCuidado resolvido(LocalDate novoFim) {
        return new DadosDoCuidado(tipo, codigo, alimentoId, catalogoAlimentoId, grupoDoAlimento, nomeDoAlimento, oQue, regiao, regiaoTexto,
                lado, gravidadeInformada, intensidade, inicio, novoFim, Situacao.RESOLVIDO, false, nivel, orientacao, anotacaoInterna);
    }

    @Override
    public String toString() {
        return "DadosDoCuidado[***]";
    }
}
