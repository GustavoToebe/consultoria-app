import { ClipboardType, FileSpreadsheet, FileText, Image, ScanText, TriangleAlert, type LucideIcon } from 'lucide-react-native';
import { Platform, Pressable, StyleSheet, View, type TextStyle } from 'react-native';

import type { FonteDoAgente, TipoDaFonte } from '../../../api/tipos';
import { Switch } from '../../../components/ui/switch';
import { ESCOLHA_ONDE_USAR, linhaDaFonte, SITUACAO_DA_FONTE, textoDosUsos } from '../../../dominio/fontesDoAgente';
import { plural } from '../../../dominio/formatos';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../../tema/tokens';
import { Selo } from '../../../ui/Selo';
import { coresDaSelecao } from '../../../ui/selecao';
import { sobre } from '../../../ui/sobre';
import { Texto } from '../../../ui/Texto';

export const ICONES_DOS_TIPOS: Readonly<Record<TipoDaFonte, LucideIcon>> = {
  PDF: FileText, DOCX: FileText, PLANILHA: FileSpreadsheet, TEXTO: ClipboardType, IMAGEM: Image, PDF_ESCANEADO: ScanText,
};

/** Nome de arquivo sem espaço quebra em vez de empurrar a tela para o lado. */
export const QUEBRA = Platform.OS === 'web' ? ({ overflowWrap: 'anywhere' } as TextStyle) : null;

/** A situação e o que pede conferência; o que está normal fica em texto neutro. */
export function SelosDaFonte({ fonte }: { fonte: FonteDoAgente }) {
  const s = SITUACAO_DA_FONTE[fonte.situacao];
  return (
    <View style={estilos.selos}>
      <Selo texto={s.texto} tipo={s.tipo} ponto />
      {fonte.resumoPendente && fonte.situacao === 'PRONTA' ? <Selo texto="Fazendo o resumo" /> : null}
      {fonte.nomesAConferir ? <Selo texto={plural(fonte.nomesAConferir, 'nome a conferir', 'nomes a conferir')} tipo="atencao" Icone={TriangleAlert} /> : null}
      {fonte.trechosBloqueados ? <Selo texto={plural(fonte.trechosBloqueados, 'trecho não usado', 'trechos não usados')} /> : null}
    </View>
  );
}

/** Uma fonte na lista: tocar abre o detalhe; o interruptor é um alvo à parte. */
export function CartaoDaFonte({ fonte, escolhida, aoAbrir, aoLigar }: {
  fonte: FonteDoAgente; escolhida: boolean; aoAbrir: () => void;
  /** Sem ele (quem só vê), "Ligada" é texto. */
  aoLigar?: (ligada: boolean) => void;
}) {
  const { cores } = useTema();
  const Icone = ICONES_DOS_TIPOS[fonte.tipo];
  const selecao = coresDaSelecao(cores, escolhida);
  const usos = textoDosUsos(fonte);
  const lida = fonte.situacao === 'PRONTA';
  const texto = fonte.motivo ?? fonte.resumo;
  return (
    <View role="listitem" style={[estilos.cartao, { backgroundColor: selecao.fundo, borderColor: escolhida ? selecao.borda : cores.divisor }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${fonte.nome}, ${linhaDaFonte(fonte)}, ${SITUACAO_DA_FONTE[fonte.situacao].texto}`} aria-current={escolhida || undefined}
        onPress={aoAbrir} style={(estado) => [estilos.toque, sobre(estado) ? { backgroundColor: cores.sobre } : null]}>
        <View style={estilos.titulo}>
          <View style={estilos.icone}><Icone size={20} color={cores.textoSuave} aria-hidden /></View>
          <View style={estilos.textos}>
            <Texto numberOfLines={2} style={estilos.nome} cor={fonte.ligada || !lida ? cores.texto : cores.textoSuave}>{fonte.nome}</Texto>
            <Texto variante="pequeno">{linhaDaFonte(fonte)}</Texto>
          </View>
        </View>
        <SelosDaFonte fonte={fonte} />
        {texto ? <Texto variante="suave" numberOfLines={3}>{texto}</Texto> : null}
      </Pressable>
      {lida ? (
        <View style={[estilos.pe, { borderTopColor: cores.divisor }]}>
          <View style={estilos.usos}>{usos ? <Texto variante="pequeno">{`Usar em ${usos}`}</Texto> : aoLigar ? <Selo texto={ESCOLHA_ONDE_USAR} tipo="atencao" Icone={TriangleAlert} /> : <Texto variante="pequeno">Sem uso marcado</Texto>}</View>
          <Texto variante="pequeno" aria-hidden={!!aoLigar}>{fonte.ligada ? 'Ligada' : 'Desligada'}</Texto>
          {aoLigar ? <Switch checked={fonte.ligada} onCheckedChange={aoLigar} accessibilityLabel={`Ligada: ${fonte.nome}`} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { flexGrow: 1, borderWidth: 1, borderRadius: RAIO_CONTROLE, overflow: 'hidden' },
  toque: { flexGrow: 1, gap: espaco(1), padding: espaco(1.5) },
  titulo: { flexDirection: 'row', gap: espaco(1.25) },
  icone: { paddingTop: 1 },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.25) },
  nome: { fontFamily: fontes.semi, ...QUEBRA },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.25), rowGap: espaco(0.75) },
  pe: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 44, borderTopWidth: 1, paddingLeft: espaco(1.5), paddingRight: espaco(1) },
  usos: { flex: 1, minWidth: 0 },
});
