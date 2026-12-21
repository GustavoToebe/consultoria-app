import { StyleSheet, View } from 'react-native';

import type { Configuracao } from '../../api/tipos';
import { minutosDoCardio, SEM_GRUPO, textoDoCardioPorTipo, textoSemDuracao, type CardioDoResumo, type GrupoNoResumo, type ResumoDoTreino } from '../../dominio/volumeDoTreino';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { fundoPintado, superficiePintada } from '../../ui/superficiePintada';
import { Texto } from '../../ui/Texto';
import { MarcadorDoTipo } from '../../ui/CamadaDaSerie';
import { useCorDosTipos } from '../../ui/useCorDosTipos';

/**
 * As peças do "Resumo da sessão" que o "Resumo da semana" repete (11/12, pedido do Saraiva): os ladrilhos das séries por
 * tipo, as barras das séries de trabalho por grupo e o bloco do cardio. Um desenho só para os dois resumos; os números vêm
 * de `resumoDoTreino` (uma regra para sessão e semana). Lista vazia é "—".
 */

/**
 * Séries por tipo em ladrilhos com o número grande, pintados na cor do tipo (cartão de indicador pintado, 23/11,
 * `ui/superficiePintada`; tipo sem cor fica neutro). `coluna`: dois por linha (a coluna fixa do resumo, o bloco da semana).
 */
export function SeriesPorTipo({ porTipo, config, coluna }: { porTipo: ResumoDoTreino['porTipo']; config?: Configuracao | null; coluna?: boolean }) {
  const { cores, variante } = useTema();
  const corDosTipos = useCorDosTipos(config);
  if (!porTipo.length) return <Texto variante="suave">—</Texto>;
  return (
    <View style={estilos.tipos}>
      {porTipo.map((t) => {
        const { categoria, marcador } = corDosTipos.doResumo(t.codigo);
        const cor = categoria?.cor ?? null;
        const p = cor ? superficiePintada(cor, cores.superficie2, variante, cores) : null;
        return (
          <View key={t.codigo} style={[estilos.tipo, coluna ? estilos.tipoEmColuna : null, { borderColor: p?.borda ?? cores.divisor }, p ? fundoPintado(p) : { backgroundColor: cores.superficie2 }]}
            accessible accessibilityLabel={`${t.nome || t.codigo}: ${t.quantidade}`}>
            <View style={estilos.cabecaDoTipo}>
              {marcador && categoria ? <MarcadorDoTipo marcador={marcador} tom={categoria} />
                : cor ? <View style={[estilos.bolinha, { backgroundColor: cor, boxShadow: `0px 0px 10px ${cor}` }]} /> : null}
              <Texto variante="pequeno" numberOfLines={1} style={estilos.flexivel}>{t.nome || t.codigo}</Texto>
            </View>
            <Texto numerico cor={p?.texto} style={estilos.numeroDoTipo}>{t.quantidade}</Texto>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Séries de trabalho por grupo em barras da cor de identificação (nunca de situação). "Sem grupo" (sempre o último) em tom
 * suave, para não parecer mais um grupo muscular. `naSemana`: ao lado do número, em quantas sessões o grupo aparece
 * ("Costas · 9 · 2×/semana"). `coluna`: uma barra por linha.
 */
export function SeriesPorGrupo({ grupos, coluna, naSemana }: { grupos: readonly (Omit<GrupoNoResumo, 'sessoes'> & { sessoes?: number })[]; coluna?: boolean; naSemana?: boolean }) {
  const { cores, identificacao } = useTema();
  if (!grupos.length) return <Texto variante="suave">—</Texto>;
  const maior = Math.max(1, ...grupos.map((g) => g.seriesDeTrabalho));
  return (
    <View style={estilos.grupos}>
      {grupos.map((g) => {
        const semGrupo = g.grupo === SEM_GRUPO;
        const vezes = naSemana && g.sessoes ? `${g.sessoes}×/semana` : null;
        return (
          <View key={g.grupo} style={[estilos.grupo, coluna ? estilos.grupoEmColuna : null]} accessible
            accessibilityLabel={`${g.grupo}: ${g.seriesDeTrabalho}${vezes ? `, em ${g.sessoes} ${g.sessoes === 1 ? 'sessão' : 'sessões'} da semana` : ''}`}>
            <Texto variante="pequeno" cor="suave" numberOfLines={1} style={estilos.nomeDoGrupo}>{g.grupo}</Texto>
            <View style={[estilos.trilho, { backgroundColor: cores.superficie2 }]}>
              <View style={[estilos.barra, { width: `${(g.seriesDeTrabalho / maior) * 100}%`, backgroundColor: semGrupo ? cores.bordaCampo : identificacao.CIANO.cor }]} />
            </View>
            <Texto numerico cor={semGrupo ? 'suave' : undefined} style={estilos.valor}>{g.seriesDeTrabalho}</Texto>
            {vezes ? <Texto variante="pequeno" cor="suave" numerico style={estilos.vezes}>{vezes}</Texto> : null}
          </View>
        );
      })}
    </View>
  );
}

const AJUDA_DO_CARDIO = 'Conta os cardios adicionados nas sessões; o que está escrito nas orientações não entra na soma.';

/**
 * O bloco "Cardio" dos dois resumos: na semana, o total em minutos e em quantas sessões, uma linha por tipo; na sessão, uma
 * linha só ao lado do título ("Cardio ⓘ  Contínuo · 50 min · 1 sem duração"). Bloco ou item sem tempo vira "N sem
 * duração", nunca um número inventado. O ⓘ diz o que conta.
 */
export function BlocoDoCardio({ cardio, naSemana }: { cardio: CardioDoResumo; naSemana?: boolean }) {
  const semDuracao = textoSemDuracao(cardio);
  const vazio = cardio.sessoes === 0;
  return (
    <View style={naSemana ? estilos.cardio : estilos.cardioEmLinha}>
      <View style={estilos.tituloDoCardio}>
        <Texto variante="rotulo" cor="suave">Cardio</Texto>
        <DicaDeTexto rotulo="Como o cardio é contado" texto={AJUDA_DO_CARDIO} />
      </View>
      {vazio ? <Texto variante="suave">Nenhum cardio adicionado nas sessões.</Texto> : null}
      {naSemana && !vazio ? (
        <View style={estilos.totalDoCardio}>
          <Texto numerico style={estilos.numeroDoTipo}>{`${minutosDoCardio(cardio.segundos)} min`}</Texto>
          <Texto variante="suave" numerico>{`em ${cardio.sessoes} ${cardio.sessoes === 1 ? 'sessão' : 'sessões'}`}</Texto>
        </View>
      ) : null}
      {cardio.porTipo.map((t) => <Texto key={t.tipo} numerico>{textoDoCardioPorTipo(t)}</Texto>)}
      {semDuracao ? <Texto variante="suave" numerico>{semDuracao}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  tipos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  tipo: { flexGrow: 1, flexBasis: 100, minWidth: 90, borderWidth: 1, borderRadius: 12, paddingVertical: espaco(1), paddingHorizontal: espaco(1.5), gap: 2 },
  // 2 × 2 na coluna: duas por linha, a ímpar estica.
  tipoEmColuna: { flexBasis: '40%', minWidth: 0 },
  cabecaDoTipo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  bolinha: { width: 7, height: 7, borderRadius: 4 },
  flexivel: { flexShrink: 1 },
  numeroDoTipo: { fontFamily: fontes.semi, fontSize: 22, lineHeight: 28 },
  grupos: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(3), rowGap: espaco(1) },
  grupo: { flexGrow: 1, flexBasis: 220, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: espaco(1.25) },
  grupoEmColuna: { flexBasis: '100%' },
  nomeDoGrupo: { width: 96 },
  trilho: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  barra: { height: 6, borderRadius: 3 },
  valor: { fontFamily: fontes.semi, minWidth: 18, textAlign: 'right' },
  vezes: { minWidth: 72, textAlign: 'right' },
  cardio: { gap: espaco(0.75) },
  // O ⓘ tem o alvo de 44 px; a margem negativa deixa a linha com a altura do rótulo (alinha com os títulos dos outros blocos).
  tituloDoCardio: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), marginVertical: -espaco(1.5) },
  cardioEmLinha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(2), rowGap: espaco(0.5) },
  totalDoCardio: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: espaco(1) },
});
