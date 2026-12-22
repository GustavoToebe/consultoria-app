import { Check } from 'lucide-react-native';
import type { Ref } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ConteudoDieta, VariacaoDaDieta } from '../../api/tipos';
import { DIAS_CURTOS, DIAS_SEMANA } from '../../dominio/editorTreino';
import { DIAS_DA_SEMANA, nomeDaVariacao } from '../../dominio/variacoesDaDieta';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE, type CorDeIdentificacao } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { useCorDaVariacao } from './corDaVariacao';

interface Props {
  conteudo: ConteudoDieta;
  aberta: VariacaoDaDieta;
  /** Sem ele (o editor em leitura), os dias só mostram a variação. */
  aoPassar?: (dia: number) => void;
  /** O primeiro dia, para "Escolher dias" levar o foco até aqui. */
  refDoPrimeiro?: Ref<View>;
}

/** Sete lado a lado pedem isto cada ("Variação 1" inteiro); com menos, 4 + 3 (celular). */
const MINIMO_DO_DIA = 84;
const VAO = espaco(0.75);

/**
 * Os sete dias logo abaixo das abas (22/12), cada um na cor e com o nome da variação dele: quem é de quem se lê sem abrir nada.
 * Tocar passa o dia para a variação aberta; todo dia tem sempre uma, então não há "desmarcar". Os da aberta têm o contorno na
 * cor e o ✓.
 */
export function FaixaDaSemana({ conteudo: c, aberta, aoPassar, refDoPrimeiro }: Props) {
  const corDa = useCorDaVariacao();
  const { largura, aoMedir } = useFaixaDeLargura();
  const porLinha = largura >= 7 * MINIMO_DO_DIA + 6 * VAO ? 7 : 4;
  const doDia = Math.floor((largura - VAO * (porLinha - 1)) / porLinha);
  return (
    <View style={estilos.raiz} onLayout={aoMedir}>
      {aoPassar ? <Texto variante="pequeno">{`Toque num dia para passá-lo para “${nomeDaVariacao(aberta)}”.`}</Texto> : null}
      <View style={estilos.linha} role="group" aria-label="Dias da semana e a variação de cada um">
        {DIAS_DA_SEMANA.map((dia) => {
          const i = c.variacoes.findIndex((v) => v.dias.includes(dia));
          return (
            <Dia key={dia} ref={dia === 1 ? refDoPrimeiro : undefined} dia={dia} variacao={i < 0 ? 'Sem variação' : nomeDaVariacao(c.variacoes[i])} cor={i < 0 ? undefined : corDa(i)}
              daAberta={i >= 0 && c.variacoes[i].uid === aberta.uid} largura={largura > 0 ? Math.min(doDia, LARGURA_MAXIMA_DO_DIA) : undefined}
              aoTocar={aoPassar ? () => aoPassar(dia) : undefined} />
          );
        })}
      </View>
    </View>
  );
}

const LARGURA_MAXIMA_DO_DIA = 180;

function Dia({ dia, variacao, cor, daAberta, largura, aoTocar, ref }: {
  dia: number; variacao: string; cor?: CorDeIdentificacao; daAberta: boolean; largura?: number; aoTocar?: () => void; ref?: Ref<View>;
}) {
  const { cores } = useTema();
  const tinta = cor?.cor ?? cores.textoSuave;
  const nome = `${DIAS_SEMANA[dia - 1]}: ${variacao}`;
  const forma = [estilos.dia, largura ? { width: largura } : estilos.igual, { borderColor: daAberta ? tinta : cores.divisor, backgroundColor: cor?.fundo ?? cores.superficie2 }];
  const miolo = (
    <>
      <View style={estilos.topo} aria-hidden>
        <Texto style={[estilos.curto, { color: cores.texto }]}>{DIAS_CURTOS[dia - 1]}</Texto>
        {daAberta ? <Check size={14} color={tinta} strokeWidth={3} /> : null}
      </View>
      <Texto numberOfLines={1} aria-hidden style={[estilos.variacao, { color: tinta }]}>{variacao}</Texto>
    </>
  );
  if (!aoTocar) return <View role="img" aria-label={nome} style={forma}>{miolo}</View>;
  return (
    <Pressable ref={ref} accessibilityRole="button" accessibilityLabel={nome} accessibilityState={{ selected: daAberta }} {...({ 'aria-pressed': daAberta } as object)} onPress={aoTocar}
      style={(st) => [forma, sobre(st) ? { borderColor: tinta } : null]}>
      {miolo}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaco(0.75) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: VAO },
  dia: { minHeight: ALVO_TOQUE, borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1), paddingVertical: espaco(0.75), justifyContent: 'center' },
  igual: { flexGrow: 1, flexBasis: MINIMO_DO_DIA },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 2 },
  curto: { fontFamily: fontes.semi, fontSize: 13, lineHeight: 18 },
  variacao: { fontFamily: fontes.medio, fontSize: 12, lineHeight: 16 },
});
