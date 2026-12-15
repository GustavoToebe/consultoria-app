import { CalendarClock, CircleCheck, FileText, Mail, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { CobrancaResponse, LembretesDaCobranca } from '../../api/financeiroTipos';
import { competenciaNaLista } from '../../dominio/competenciaNaLista';
import { marcosDaCobranca, type MarcoDaCobranca, type TomDoMarco } from '../../dominio/folhaDaCobranca';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

const ICONES: Record<MarcoDaCobranca['chave'], LucideIcon> = { emissao: FileText, vencimento: CalendarClock, lembretes: Mail, pagamento: CircleCheck };
const BOLA = 28;
/** Cada marco precisa disto na horizontal ("Vencimento", "28/09/2026" e a nota em duas linhas); abaixo, a linha fica em pé. */
const MINIMO_DO_MARCO = 84;

/**
 * Emissão → Vencimento → Lembretes → Pagamento (D18, 14/12), com o chip da competência. A cor vem do tom do marco
 * (`dominio/folhaDaCobranca.marcosDaCobranca`) e nunca é o único sinal: cada marco tem ícone, rótulo, valor e nota.
 * `larguraDisponivel` vem de quem usa (a da área, pela janela, sem medir aqui): a linha não salta de em pé para deitada.
 */
export function LinhaDoTempoDaCobranca({ cobranca, lembretes, hoje, larguraDisponivel }: {
  cobranca: CobrancaResponse;
  lembretes: LembretesDaCobranca | undefined;
  hoje: string;
  larguraDisponivel: number;
}) {
  const { cores, fatorTexto } = useTema();
  const marcos = marcosDaCobranca(cobranca, lembretes, hoje);
  const deitada = larguraDisponivel >= escalar(4 * MINIMO_DO_MARCO, fatorTexto);
  const competencia = competenciaNaLista(cobranca);
  const textoDoChip = competencia.numerico ? `Competência ${competencia.texto}` : competencia.texto;
  return (
    <View style={estilos.bloco}>
      <View style={estilos.cabecalho}>
        <Texto variante="rotulo" nivel={3}>Linha do tempo</Texto>
        <View style={[estilos.chip, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie2 }]}
          accessibilityLabel={competencia.numerico ? `Competência: ${competencia.texto}` : textoDoChip}>
          <Texto variante="pequeno" numerico={competencia.numerico}>{textoDoChip}</Texto>
        </View>
      </View>
      <View role="list" style={deitada ? estilos.deitada : estilos.emPe}>
        {marcos.map((m, i) => <Marco key={m.chave} marco={m} deitada={deitada} ultimo={i === marcos.length - 1} proximo={marcos[i + 1]?.tom} />)}
      </View>
    </View>
  );
}

function Marco({ marco, deitada, ultimo, proximo }: { marco: MarcoDaCobranca; deitada: boolean; ultimo: boolean; proximo: TomDoMarco | undefined }) {
  const { cores } = useTema();
  const Icone = ICONES[marco.chave];
  const pinta: Record<TomDoMarco, { fundo: string; borda: string; icone: string; valor: string }> = {
    feito: { fundo: cores.superficie2, borda: cores.bordaCampo, icone: cores.texto, valor: cores.texto },
    pendente: { fundo: 'transparent', borda: cores.bordaCampo, icone: cores.textoSuave, valor: cores.textoSuave },
    sucesso: { fundo: cores.sucessoSuave, borda: cores.sucesso, icone: cores.sucesso, valor: cores.sucesso },
    atencao: { fundo: cores.atencaoSuave, borda: cores.atencao, icone: cores.atencao, valor: cores.atencao },
    perigo: { fundo: cores.perigoSuave, borda: cores.perigo, icone: cores.perigo, valor: cores.perigo },
  };
  const cor = pinta[marco.tom];
  // O traço até o próximo: cheio quando o próximo já aconteceu; tracejado quando ainda não chegou.
  const traco = proximo === undefined ? null : (
    <View style={[deitada ? estilos.tracoDeitado : estilos.tracoEmPe, { borderColor: cores.bordaCampo },
      proximo === 'pendente' ? estilos.tracejado : null]} />
  );
  const bola = (
    <View style={[estilos.bola, { backgroundColor: cor.fundo, borderColor: cor.borda }, marco.tom === 'pendente' ? estilos.tracejado : null]}>
      <Icone size={16} color={cor.icone} aria-hidden />
    </View>
  );
  const textos = (
    <View style={estilos.textos}>
      <Texto variante="pequeno">{marco.rotulo}</Texto>
      <Texto cor={cor.valor} numerico style={marco.tom === 'pendente' || marco.tom === 'feito' ? null : estilos.forte}>{marco.valor}</Texto>
      {marco.nota ? <Texto variante="pequeno" cor={marco.tom === 'feito' || marco.tom === 'pendente' ? undefined : cor.valor}>{marco.nota}</Texto> : null}
    </View>
  );
  const nome = `${marco.rotulo}: ${marco.valor}${marco.nota ? `, ${marco.nota}` : ''}`;
  if (deitada) {
    return (
      <View role="listitem" accessibilityLabel={nome} style={estilos.marcoDeitado}>
        <View style={estilos.linhaDaBola}>{bola}{traco}</View>
        {textos}
      </View>
    );
  }
  return (
    <View role="listitem" accessibilityLabel={nome} style={estilos.marcoEmPe}>
      <View style={estilos.colunaDaBola}>{bola}{traco}</View>
      <View style={[estilos.textosEmPe, ultimo && estilos.semFolga]}>{textos}</View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), flexWrap: 'wrap' },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: espaco(1.25), paddingVertical: espaco(0.25) },
  deitada: { flexDirection: 'row' },
  emPe: {},
  marcoDeitado: { flex: 1, minWidth: 0, gap: espaco(1) },
  linhaDaBola: { flexDirection: 'row', alignItems: 'center' },
  bola: { width: BOLA, height: BOLA, borderRadius: BOLA / 2, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tracoDeitado: { flex: 1, borderTopWidth: 2, marginHorizontal: espaco(0.5) },
  tracoEmPe: { flex: 1, borderLeftWidth: 2, minHeight: espaco(2), marginVertical: espaco(0.5) },
  tracejado: { borderStyle: 'dashed' },
  textos: { gap: 2, paddingRight: espaco(1), minWidth: 0 },
  marcoEmPe: { flexDirection: 'row', gap: espaco(1.5) },
  colunaDaBola: { alignItems: 'center', width: BOLA },
  textosEmPe: { flex: 1, paddingBottom: espaco(2), paddingTop: 4 },
  semFolga: { paddingBottom: 0 },
  forte: { fontFamily: fontes.semi },
});
