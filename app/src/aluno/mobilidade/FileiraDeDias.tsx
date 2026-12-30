import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { dataCurta } from '../../dominio/formatos';
import { legendaDoDia } from '../../dominio/mobilidadePassoAPasso';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/**
 * Os dias da mobilidade (até 7) numa fileira só, sem rolagem: ✓ verde no dia com algo feito, o número nos outros e, embaixo,
 * o dia da semana. Com `aoAbrir` é um grupo de rádio e o dia aberto ganha a cor de ação; sem ele (o fim) só informa.
 * É só da mobilidade: a aba Dieta usa os chips de `DatasDaMobilidade`.
 */
export function FileiraDeDias({ datas, hoje, aberto, comAlgoFeito, aoAbrir }: {
  datas: readonly string[];
  hoje: string;
  aberto?: string;
  comAlgoFeito: (data: string) => boolean;
  aoAbrir?: (data: string) => void;
}) {
  const { cores } = useTema();
  const dia = (d: string) => {
    const feito = comAlgoFeito(d);
    const escolhido = d === aberto;
    const rotulo = `Mobilidade, ${dataCurta(d)}${d === hoje ? ', hoje' : ''}${feito ? ', com algo feito' : ''}`;
    const conteudo = (passando: boolean) => (
      <>
        <View style={[estilos.caixa, {
          backgroundColor: feito ? cores.sucessoSuave : escolhido ? cores.acaoSuave : passando ? cores.sobre : cores.superficie2,
          borderColor: escolhido ? cores.acao : feito ? cores.sucesso : cores.borda,
          borderWidth: escolhido ? 2 : 1,
        }]}>
          {feito ? <Check size={18} color={cores.sucesso} strokeWidth={3} aria-hidden /> : (
            <Texto numerico style={[estilos.numero, { color: escolhido ? cores.acao : cores.texto }]}>{Number(d.slice(8))}</Texto>
          )}
        </View>
        <Texto variante="pequeno" numerico numberOfLines={1} cor={escolhido ? cores.texto : undefined}
          style={[estilos.legenda, escolhido ? { fontFamily: fontes.semi } : null]}>{legendaDoDia(d, hoje, feito)}</Texto>
      </>
    );
    return aoAbrir ? (
      <Pressable key={d} accessibilityRole="radio" accessibilityLabel={rotulo} aria-checked={escolhido} accessibilityState={{ checked: escolhido }}
        onPress={() => { if (!escolhido) aoAbrir(d); }} style={estilos.dia}>
        {(estado) => conteudo(sobre(estado))}
      </Pressable>
    ) : <View key={d} role="listitem" accessible accessibilityLabel={rotulo} style={estilos.dia}>{conteudo(false)}</View>;
  };
  return (
    <View style={estilos.fileira} role={aoAbrir ? 'radiogroup' : 'list'} aria-label={aoAbrir ? 'Dia da mobilidade' : 'Dias com mobilidade'}>
      {datas.map(dia)}
    </View>
  );
}

const estilos = StyleSheet.create({
  // O recuo do alvo (4 de cada lado) sai da margem: em 390 cada dia tem ~47 px de toque e a caixa alinha com o cartão.
  fileira: { flexDirection: 'row', marginHorizontal: -espaco(0.5) },
  dia: { flex: 1, minWidth: 0, maxWidth: 88, paddingHorizontal: espaco(0.5), gap: espaco(0.5) },
  caixa: { height: ALVO_TOQUE, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fontes.semi, fontSize: 16 },
  legenda: { textAlign: 'center', fontSize: 12, lineHeight: 16 },
});
