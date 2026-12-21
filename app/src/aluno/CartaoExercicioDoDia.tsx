import type { Href } from 'expo-router';
import { CheckCircle2, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Configuracao, ExercicioPlano, UltimaCarga } from '../api/tipos';
import { linhasDoCardio, resumoTecnicasEDescanso } from '../dominio/agrupamento';
import { usaCargaDeTrabalho } from '../dominio/cargas';
import { MODALIDADES } from '../dominio/modalidades';
import { contaEmBlocos, placasDaBase, quantasSeries } from '../dominio/telaDoExercicio';
import { textoDasPlacas, textoDoRegistro } from '../dominio/cargaEmPlacas';
import { textoDaCarga } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { propsDeLink } from '../ui/propsDeLink';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { coresDoFeito } from './coresDoFeito';
import { ehExercicioDeCardio } from './serieDoAluno';

/**
 * Exercício na lista do dia: nome, modalidade, a carga de trabalho (a do dia ou, sem ela, a última registrada) e
 * quantas séries já foram feitas, com a técnica de cada série e o descanso ("Cluster na série 4 · descanso 90 s").
 * Toque abre o exercício. Com todas as séries feitas (a contagem da D6), o cartão fica verde (`coresDoFeito`: fundo tingido,
 * borda e o visto; pedido do Saraiva, 01/12); começado e não terminado continua neutro, com o "1/3 séries".
 */
export function CartaoExercicioDoDia({
  exercicio: e,
  posicao,
  contagem: { total, feitas },
  cargaDoDia,
  placas,
  ultima,
  feitaHoje = null,
  tipoTrabalho,
  metodologia,
  href,
  descansoNaSerie = true,
  aoAbrir,
}: {
  exercicio: ExercicioPlano;
  posicao: number;
  /** A contagem da D6 (`contagemDoExercicio`): a mesma do título do exercício e da faixa. */
  contagem: { total: number; feitas: number };
  cargaDoDia: number | null;
  /** O exercício está em placas (D22): a carga de trabalho do dia aparece em placas, a base segue em kg. */
  placas?: { pesoKg: number } | null;
  ultima: UltimaCarga | null;
  /** Melhor serie de trabalho concluida hoje: tem prioridade sobre a carga do dia e a ultima carga. */
  feitaHoje?: UltimaCarga | null;
  tipoTrabalho: string;
  metodologia?: Configuracao;
  /** Destino do exercício; na web vira `<a href>`. */
  href?: Href;
  /** Falso nos membros de grupo cujo descanso é o do grupo (depois da volta): o resumo não mostra o descanso por série. */
  descansoNaSerie?: boolean;
  aoAbrir: () => void;
}) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const completo = total > 0 && feitas >= total;
  const feito = completo ? coresDoFeito(cores, 'tudo') : null;
  // Só aquecimento: nada entra na contagem, mas as séries continuam planejadas.
  const planejadas = total || e.series.length;
  const cardio = ehExercicioDeCardio(e);
  const emBlocos = contaEmBlocos(e);
  const resumo = cardio
    ? null
    : resumoTecnicasEDescanso(descansoNaSerie ? e.series : e.series.map((s) => ({ ...s, descansoSegundos: null })), metodologia);
  // Cardio: a prescrição de cada bloco, na ordem, no lugar da carga (o aluno só marca "feito"). Antes só o primeiro aparecia.
  const blocosDeCardio = cardio ? linhasDoCardio(e.series) : [];
  const carga = usaCargaDeTrabalho(e)
    ? feitaHoje?.carga != null
      ? { rotulo: 'Carga hoje', valor: textoDoRegistro(feitaHoje, unidade, 'aluno') }
      : cargaDoDia !== null
      ? { rotulo: `Carga de trabalho (${tipoTrabalho}) hoje`, valor: placas ? textoDasPlacas(placasDaBase(cargaDoDia, placas.pesoKg) ?? 0) : textoDaCarga(cargaDoDia, unidade) }
      : { rotulo: 'Última carga', valor: ultima?.carga != null ? textoDoRegistro(ultima, unidade, 'aluno') : '—' }
    : null;

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Abrir ${e.nome}, ${feitas} de ${total} ${emBlocos ? 'blocos feitos' : 'séries feitas'}${completo ? ', concluído' : ''}`}
      {...(href ? propsDeLink(href, aoAbrir) : { onPress: aoAbrir })}
      style={({ pressed }) => [
        estilos.cartao,
        {
          backgroundColor: pressed ? cores.sobre : feito?.fundo ?? cores.superficie,
          borderColor: feito?.borda ?? cores.divisor,
        },
      ]}>
      <View style={estilos.topo}>
        <View style={estilos.nomes}>
          <Texto numerico style={estilos.nome}>
            {posicao + 1}. {e.nome}
          </Texto>
          {e.modalidade ? (
            <View style={[estilos.pilulaModalidade, { backgroundColor: cores.superficie3, borderColor: cores.divisor }]}>
              <Texto numerico variante="pequeno">{MODALIDADES[e.modalidade] ?? e.modalidade}</Texto>
            </View>
          ) : null}
          {resumo ? <Texto numerico variante="pequeno">{resumo}</Texto> : null}
          {blocosDeCardio.map((linha, i) => <Texto key={i} numerico variante="pequeno">{linha}</Texto>)}
        </View>
        {feito ? <CheckCircle2 size={22} color={feito.sinal} aria-hidden /> : <ChevronRight size={22} color={cores.textoSuave} />}
      </View>
      <View style={[estilos.rodape, { backgroundColor: feito ? 'transparent' : cores.superficie2, borderTopColor: cores.divisor }]}>
        {carga ? (
          <Texto numerico variante="suave" style={estilos.carga}>
            {carga.rotulo}: <Texto numerico style={estilos.valor}>{carga.valor}</Texto>
          </Texto>
        ) : (
          <Texto numerico variante="suave" style={estilos.carga}>
            {quantasSeries(planejadas, emBlocos)} {emBlocos ? (planejadas === 1 ? 'planejado' : 'planejados') : planejadas === 1 ? 'planejada' : 'planejadas'}
          </Texto>
        )}
        {total > 0 ? (
          <Selo texto={`${feitas}/${total} ${emBlocos ? 'blocos' : 'séries'}`} tipo="neutro" />
        ) : null}
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  cartao: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), padding: espaco(2) },
  nomes: { flex: 1, gap: 4 },
  nome: { fontFamily: fontes.semi, fontSize: 17, lineHeight: 23 },
  pilulaModalidade: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 8, paddingHorizontal: espaco(1), paddingVertical: 2 },
  rodape: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: espaco(1),
    borderTopWidth: 1,
    paddingHorizontal: espaco(2),
    paddingVertical: espaco(1.25),
  },
  carga: { flexShrink: 1 },
  valor: { fontFamily: fontes.negrito },
});
