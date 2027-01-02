package br.com.treinos.api.cuidados;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.cuidados.CuidadoDtos.OrientacaoRequest;
import br.com.treinos.api.cuidados.CuidadoDtos.OrientacaoResponse;
import br.com.treinos.api.cuidados.OrientacaoDeCuidado.Alvo;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** Orientações da consultoria (A4): valem para todos os alunos; o nível e a orientação do próprio cuidado vencem. */
@Service
public class OrientacaoService {

    static final List<String> MARCAS = List.of("IMPACTO", "ACIMA_DA_CABECA", "CARGA_NA_COLUNA");
    private static final Set<CuidadoSaude.Tipo> CONDICOES = Set.of(CuidadoSaude.Tipo.OUTRA_ALERGIA, CuidadoSaude.Tipo.CONDICAO_DE_SAUDE,
            CuidadoSaude.Tipo.CIRURGIA, CuidadoSaude.Tipo.MEDICAMENTO, CuidadoSaude.Tipo.GESTACAO_E_POS_PARTO,
            CuidadoSaude.Tipo.OUTRA_RESTRICAO);

    private final OrientacaoDeCuidadoRepository orientacoes;
    private final Auditoria auditoria;
    private final ExercicioRepository exercicios;

    public OrientacaoService(OrientacaoDeCuidadoRepository orientacoes, Auditoria auditoria, ExercicioRepository exercicios) {
        this.orientacoes = orientacoes;
        this.auditoria = auditoria;
        this.exercicios = exercicios;
    }

    @Transactional(readOnly = true)
    public List<OrientacaoResponse> listar() {
        return orientacoes.findAll().stream().map(OrientacaoService::resposta).toList();
    }

    /** Tudo vazio apaga a orientação. {@code versao} nula = a tela não via nenhuma gravada. */
    @Transactional
    public List<OrientacaoResponse> salvar(OrientacaoRequest r, UUID usuarioId) {
        exigirAlvo(r.alvoTipo(), r.alvoCodigo());
        var atual = orientacoes.findByAlvoTipoAndAlvoCodigo(r.alvoTipo(), r.alvoCodigo()).orElse(null);
        if (atual == null ? r.versao() != null : r.versao() == null || r.versao() != atual.getVersao()) {
            throw new ConflictException("Outra pessoa alterou este registro. Recarregue para ver a versão atual.", "CONFLITO_EDICAO");
        }
        String texto = Buscas.opcional(r.texto());
        String evitar = Buscas.opcional(r.evitar());
        String preferir = Buscas.opcional(r.preferir());
        // Só região e condição cruzam com exercício.
        String marcas = r.alvoTipo() == Alvo.ALERGENO || r.evitarMarcas() == null ? null
                : MARCAS.stream().filter(r.evitarMarcas()::contains).collect(Collectors.joining(","));
        marcas = marcas == null || marcas.isEmpty() ? null : marcas;
        String evitados = r.alvoTipo() == Alvo.ALERGENO ? null : exercicios(r.evitarExercicios(), "evitarExercicios");
        String preferidos = r.alvoTipo() == Alvo.ALERGENO ? null : exercicios(r.preferirExercicios(), "preferirExercicios");
        if (texto == null && evitar == null && preferir == null && marcas == null && evitados == null && preferidos == null
                && r.nivelPadrao() == null) {
            if (atual != null) {
                orientacoes.delete(atual);
                auditar();
            }
        } else {
            var o = atual == null ? new OrientacaoDeCuidado(r.alvoTipo(), r.alvoCodigo()) : atual;
            o.escrever(texto, r.nivelPadrao(), evitar, preferir, marcas, usuarioId);
            o.ligar(evitados, preferidos);
            orientacoes.saveAndFlush(o);
            auditar();
        }
        orientacoes.flush();
        return listar();
    }

    /** Os ids para gravar; o de outra consultoria (ou inexistente) é recusado ({@code @TenantId} não o acha). */
    private String exercicios(List<UUID> ids, String campo) {
        if (ids == null || ids.isEmpty()) {
            return null;
        }
        Set<UUID> unicos = new LinkedHashSet<>(ids);
        if (exercicios.findAllById(unicos).size() != unicos.size()) {
            throw new ValidacaoException("Escolha um exercício da biblioteca.", "CUIDADO_INVALIDO",
                    List.of(new ApiError.FieldError(campo, "Escolha um exercício da biblioteca.")));
        }
        return unicos.stream().map(UUID::toString).collect(Collectors.joining(","));
    }

    /** Resumo fixo: nem o alvo nem o texto vão à auditoria. */
    private void auditar() {
        auditoria.registrarEvento("CUIDADO_ALTERADO", "ORIENTACAO_DE_CUIDADO", null, "Alterou uma orientação de cuidado.");
    }

    private static void exigirAlvo(Alvo tipo, String codigo) {
        boolean existe = switch (tipo) {
            case ALERGENO -> Arrays.stream(CuidadoSaude.Alergeno.values()).anyMatch(a -> a.name().equals(codigo));
            case REGIAO -> Arrays.stream(CuidadoSaude.Regiao.values())
                    .anyMatch(x -> x != CuidadoSaude.Regiao.OUTRA && x.name().equals(codigo));
            case CONDICAO -> CONDICOES.stream().anyMatch(t -> t.name().equals(codigo));
        };
        if (!existe) {
            throw new ValidacaoException("Escolha um item da lista.", "CUIDADO_INVALIDO",
                    List.of(new ApiError.FieldError("alvoCodigo", "Escolha um item da lista.")));
        }
    }

    private static OrientacaoResponse resposta(OrientacaoDeCuidado o) {
        return new OrientacaoResponse(o.getAlvoTipo(), o.getAlvoCodigo(), o.getTexto(), o.getNivelPadrao(), o.getEvitar(), o.getPreferir(),
                o.getEvitarMarcas() == null ? List.of() : List.of(o.getEvitarMarcas().split(",")),
                Orientacoes.ids(o.getEvitarExercicios()), Orientacoes.ids(o.getPreferirExercicios()), o.getVersao());
    }
}
