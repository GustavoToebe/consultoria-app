package br.com.treinos.api.execucao;

import br.com.treinos.api.execucao.dto.ExecucaoDtos.AjusteDoAparelho;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.AnilhaNoSuporte;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.EtapaRegistrada;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.MontagemDoAparelho;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.PerfilDeResistencia;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.SuporteDeAnilhas;

import java.math.BigDecimal;
import java.util.List;
import java.util.stream.Stream;

/**
 * Montagem do aparelho (V202, {@code docs/planos/registro-e-acompanhamento-21-12.md}, passo 2). Espelho de
 * {@code app/src/dominio/aparelho.ts}: os mesmos limites. A carga do registro é o total em kg dos dois lados; com um lado
 * só não há total (nada é inferido). Funções puras, sem acesso a banco.
 */
public final class RegrasDeMontagem {

    static final int APELIDO_MAXIMO = 40;
    static final int NOME_MAXIMO = 30;
    static final int AJUSTES_MAXIMO = 6;
    static final int POSICAO_MAXIMA = 99;
    static final int SUPORTES_MAXIMO = 6;
    static final int ANILHAS_POR_SUPORTE_MAXIMO = 12;
    static final int QUANTIDADE_MAXIMA = 20;
    static final int ROTULO_DO_PERFIL_MAXIMO = 20;
    static final int PERFIS_MAXIMO = 20;
    static final int PLACAS_DA_PILHA_MAXIMO = 60;
    private static final BigDecimal ANILHA_MAXIMA = new BigDecimal("1000");

    private RegrasDeMontagem() {
    }

    public static boolean valida(MontagemDoAparelho m) {
        if (m == null || !texto(m.aparelhoId(), 64) || !texto(m.apelido(), APELIDO_MAXIMO)
                || !cabe(m.ajustes(), AJUSTES_MAXIMO) || !cabe(m.esquerdo(), SUPORTES_MAXIMO) || !cabe(m.direito(), SUPORTES_MAXIMO)) {
            return false;
        }
        return m.ajustes().stream().allMatch(RegrasDeMontagem::ajusteValido)
                && m.esquerdo().stream().allMatch(RegrasDeMontagem::suporteValido)
                && m.direito().stream().allMatch(RegrasDeMontagem::suporteValido)
                && lado(m.esquerdo()).add(lado(m.direito())).compareTo(RegrasDeCargaExtra.CARGA_MAXIMA) <= 0
                && (m.perfil() == null || (texto(m.perfil().id(), 64) && texto(m.perfil().rotulo(), ROTULO_DO_PERFIL_MAXIMO)));
    }

    public static boolean temAnilhas(MontagemDoAparelho m) {
        return !m.esquerdo().isEmpty() || !m.direito().isEmpty();
    }

    /** A carga gravada confere com as anilhas: com os dois lados, é a soma deles; com um lado só (ou nenhum), não há o que conferir. */
    public static boolean cargaConfere(BigDecimal carga, MontagemDoAparelho m) {
        if (m.esquerdo().isEmpty() || m.direito().isEmpty()) {
            return true;
        }
        return carga != null && carga.compareTo(lado(m.esquerdo()).add(lado(m.direito()))) == 0;
    }

    /**
     * Série com etapas: as anilhas valem enquanto há etapa por fazer ou alguma etapa feita, sem carga extra, tem o total delas
     * (espelho de {@code montagemDasEtapas} em {@code app/src/dominio/etapas.ts}). {@code etapas} já vem conferida (posições
     * sem repetir); com um lado só não há total.
     */
    public static boolean etapasConferem(List<EtapaRegistrada> etapas, int quantas, MontagemDoAparelho m) {
        if (m.esquerdo().isEmpty() || m.direito().isEmpty() || etapas.size() < quantas) {
            return true;
        }
        BigDecimal total = lado(m.esquerdo()).add(lado(m.direito()));
        return etapas.stream().anyMatch(e -> "FEITA".equals(e.situacao()) && e.cargaExtra() == null && e.carga() != null
                && e.carga().compareTo(total) == 0);
    }

    private static BigDecimal lado(List<SuporteDeAnilhas> suportes) {
        return soma(suportes.stream().flatMap(s -> s.anilhas().stream()));
    }

    static BigDecimal soma(Stream<AnilhaNoSuporte> anilhas) {
        return anilhas.map(a -> a.kg().multiply(BigDecimal.valueOf(a.quantidade()))).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /** O cadastro do aparelho (apelido, ajustes e posições da alavanca), com os mesmos limites da montagem. */
    public static boolean cadastroValido(String id, String apelido, List<AjusteDoAparelho> ajustes, List<PerfilDeResistencia> perfis) {
        return texto(id, 64) && texto(apelido, APELIDO_MAXIMO) && cabe(ajustes, AJUSTES_MAXIMO) && cabe(perfis, PERFIS_MAXIMO)
                && ajustes.stream().allMatch(RegrasDeMontagem::ajusteValido)
                && perfis.stream().allMatch(p -> texto(p.id(), 64) && texto(p.rotulo(), ROTULO_DO_PERFIL_MAXIMO))
                && perfis.stream().map(PerfilDeResistencia::id).distinct().count() == perfis.size();
    }

    /**
     * A pilha de uma máquina de pino (espelho de {@code app/src/dominio/pilhaDaMaquina.ts}): de 1 a 60 placas, de cima para
     * baixo, com o peso em kg (até 1000) e o escrito na unidade da máquina (até 2500) sempre crescendo, com até 2 casas.
     */
    public static boolean pesosValidos(br.com.treinos.api.aparelhos.AparelhoDtos.PesosDaMaquina pesos) {
        if (!("kg".equals(pesos.unidade()) || "lb".equals(pesos.unidade()))
                || !cabe(pesos.placas(), PLACAS_DA_PILHA_MAXIMO) || pesos.placas().isEmpty()) {
            return false;
        }
        double kg = 0;
        double escrito = 0;
        for (var p : pesos.placas()) {
            if (!pesoDaPlaca(p.kg(), 1000) || !pesoDaPlaca(p.escrito(), 2500) || p.kg() <= kg || p.escrito() <= escrito) {
                return false;
            }
            kg = p.kg();
            escrito = p.escrito();
        }
        return true;
    }

    private static boolean pesoDaPlaca(Double valor, int maximo) {
        return valor != null && valor > 0 && valor <= maximo && BigDecimal.valueOf(valor).stripTrailingZeros().scale() <= 2;
    }

    private static boolean texto(String valor, int maximo) {
        return valor != null && !valor.isBlank() && valor.length() <= maximo
                // \u0000 é recusado pelo jsonb e derrubaria o lote inteiro da fila do aluno.
                && valor.chars().noneMatch(Character::isISOControl);
    }

    private static boolean cabe(List<?> lista, int maximo) {
        return lista != null && lista.size() <= maximo && lista.stream().allMatch(java.util.Objects::nonNull);
    }

    private static boolean ajusteValido(AjusteDoAparelho a) {
        return texto(a.nome(), NOME_MAXIMO) && a.posicao() != null && a.posicao() >= 0 && a.posicao() <= POSICAO_MAXIMA
                && (a.limite() == null || (a.limite() >= a.posicao() && a.limite() <= POSICAO_MAXIMA));
    }

    private static boolean suporteValido(SuporteDeAnilhas s) {
        return texto(s.nome(), NOME_MAXIMO) && cabe(s.anilhas(), ANILHAS_POR_SUPORTE_MAXIMO) && !s.anilhas().isEmpty()
                && s.anilhas().stream().allMatch(RegrasDeMontagem::anilhaValida);
    }

    static boolean anilhaValida(AnilhaNoSuporte a) {
        return a.kg() != null && a.kg().signum() > 0 && a.kg().compareTo(ANILHA_MAXIMA) <= 0 && a.kg().stripTrailingZeros().scale() <= 2
                && a.quantidade() != null && a.quantidade() > 0 && a.quantidade() <= QUANTIDADE_MAXIMA;
    }
}
