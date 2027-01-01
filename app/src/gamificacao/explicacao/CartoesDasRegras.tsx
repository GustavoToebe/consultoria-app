import {
  Award, Ban, CalendarCheck, CalendarClock, CalendarDays, CalendarRange, CirclePause, CircleSlash, Dumbbell, Flame, Gauge, History, ListOrdered, Sparkles, Ticket,
  Trophy, UserCheck, UserX,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { RegrasDaGamificacao } from '../../api/gamificacaoTipos';
import {
  fontesDeXp, limitesDaTemporada, NUNCA_CONTA, regrasDaSemana, regrasDaSequencia, regrasDaTemporada, regrasDoRanking, semanaDeExemplo, textoDosParticipantes,
  type FonteDeXp, type Leitor,
} from '../../dominio/explicacaoDaGamificacao';
import { textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

const ICONE_DO_XP: Record<FonteDeXp, LucideIcon> = {
  TREINO: Dumbbell, PARCIAL: CircleSlash, SEMANA: CalendarCheck, RECORDE: Trophy, EMBLEMA: Award,
};

/** "A temporada" em andamento: as datas, o fechamento e o que fica dela. Sem temporada (regra permanente), nada. */
export function CartaoDaTemporada({ regras, leitor, largura }: { regras: RegrasDaGamificacao; leitor: Leitor; largura: number }) {
  if (!regras.temporada) return null;
  return (
    <Cartao titulo="A temporada">
      <ListaComIcones compacta colunas="auto" larguraDisponivel={largura}
        itens={comIcones(regrasDaTemporada(regras.temporada, leitor), [CalendarRange, CalendarDays, CalendarClock, History])} />
    </Cartao>
  );
}

/** "Como se ganha XP": uma linha por fonte, com os pontos à direita, e uma semana pronta de exemplo. */
export function CartaoDoXp({ regras }: { regras: RegrasDaGamificacao }) {
  const { cores } = useTema();
  const exemplo = semanaDeExemplo(regras.xp);
  return (
    <Cartao titulo="Como se ganha XP">
      <View role="list" style={estilos.fontes}>
        {fontesDeXp(regras.xp).map((f) => {
          const Icone = ICONE_DO_XP[f.fonte];
          return (
            <View key={f.fonte} testID={`xp-${f.fonte}`} role="listitem" style={[estilos.fonte, { backgroundColor: cores.superficie2 }]}>
              <Icone size={18} color={cores.textoSuave} aria-hidden />
              <View style={estilos.textos}>
                <Texto style={estilos.forte}>{f.nome}</Texto>
                <Texto variante="pequeno">{f.regra}</Texto>
              </View>
              <Texto numerico style={estilos.forte}>{`${f.pontos} XP`}</Texto>
            </View>
          );
        })}
      </View>
      <View testID="xp-exemplo" style={[estilos.exemplo, { borderColor: cores.divisor }]}>
        <Texto variante="rotulo">Exemplo de uma semana</Texto>
        <Texto>{`${exemplo.conta} = `}<Texto style={estilos.forte}>{`${textoDoXp(exemplo.total)} na semana`}</Texto></Texto>
      </View>
      <ListaComIcones itens={[
        ...(regras.xp.treinosNaSemana === undefined ? [] : comIcones(limitesDaTemporada(regras.xp.maximoNaSemana), [Gauge, Award])),
        { icone: Ban, texto: NUNCA_CONTA },
      ]} />
    </Cartao>
  );
}

/** "Semana cumprida e sequência": duas contas diferentes, cada uma com o próprio título. */
export function CartaoDaSequencia({ regras, leitor, largura }: { regras: RegrasDaGamificacao; leitor: Leitor; largura: number }) {
  return (
    <Cartao titulo="Semana cumprida e sequência">
      <ListaComIcones compacta colunas="auto" larguraDisponivel={largura} titulo="Semana cumprida"
        itens={comIcones(regrasDaSemana(regras), [CalendarCheck, CalendarDays, CircleSlash])} />
      <ListaComIcones compacta colunas="auto" larguraDisponivel={largura} titulo="Sequência"
        itens={comIcones(regrasDaSequencia(regras.sequencia, leitor), [Flame, Ticket, CirclePause, Ban])} />
    </Cartao>
  );
}

/** "Ranking da pré-temporada", ou da temporada. `desligado`: a consultoria desligou (só a equipe lê a explicação nesse caso). */
export function CartaoDoRanking({ regras, leitor, largura, desligado = false }: {
  regras: RegrasDaGamificacao; leitor: Leitor; largura: number; desligado?: boolean;
}) {
  const { participantes } = regras.ranking;
  return (
    <Cartao titulo={regras.modo === 'TEMPORADA' ? 'Ranking da temporada' : 'Ranking da pré-temporada'} aoLadoDoTitulo={desligado ? <Selo texto="Desligado" /> : null}
      resumo={desligado || participantes == null ? undefined : textoDosParticipantes(participantes)}>
      <ListaComIcones compacta colunas="auto" larguraDisponivel={largura}
        itens={comIcones(regrasDoRanking(regras, leitor), [UserCheck, UserX, ListOrdered, Sparkles])} />
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  fontes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  fonte: {
    flexGrow: 1, flexShrink: 1, flexBasis: 300, flexDirection: 'row', alignItems: 'center', gap: espaco(1.5),
    paddingHorizontal: espaco(1.5), paddingVertical: espaco(1), borderRadius: RAIO_CONTROLE,
  },
  textos: { flex: 1, minWidth: 0 },
  forte: { fontFamily: fontes.semi },
  exemplo: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1), gap: espaco(0.5) },
});
