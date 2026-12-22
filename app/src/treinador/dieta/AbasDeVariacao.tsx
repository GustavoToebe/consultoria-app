import { ArrowLeft, ArrowRight, CircleAlert, Ellipsis, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { VariacaoDaDieta } from '../../api/tipos';
import { textoDosDiasCurtos } from '../../dominio/variacoesDaDieta';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { ChipArrastavel } from '../../ui/ChipArrastavel';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { IconeBotao } from '../../ui/IconeBotao';
import { AbasDasOpcoes } from '../../ui/MarcadorDeOpcao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { acaoMoverPara } from '../acoesDeMover';
import { FolhaDeAcoes } from '../FolhaDeAcoes';

interface Props {
  variacoes: VariacaoDaDieta[];
  aberta: string;
  comProblema: ReadonlySet<string>;
  nomeDe: (v: VariacaoDaDieta) => string;
  aoAbrir: (uid: string) => void;
  /** Sem ele (o editor em leitura), não há "+ Nova variação". */
  aoCriar?: () => void;
  /** Motivo do "+ Nova variação" travado (no limite); `null` = liberado. */
  motivoDoCriar: string | null;
  /** Reordenar (21/12): a alça em cada aba e o ⋯ da aberta. Sem ele, a ordem fica. */
  aoMover?: (de: number, para: number) => void;
}

/**
 * As variações em abas, no mesmo desenho das opções da refeição (a faixa é a `ui/AbasDasOpcoes`): o círculo com o número
 * (o mesmo da faixa da semana), o nome e, em texto secundário, os dias ("· Ter, Qui e Sáb"); no fim, fora da rolagem,
 * "+ Nova variação" como aba de contorno tracejado. O nome acessível começa pelo nome da variação.
 */
export function AbasDeVariacao({ variacoes, aberta, comProblema, nomeDe, aoAbrir, aoCriar, motivoDoCriar, aoMover }: Props) {
  const { cores } = useTema();
  const reordena = !!aoMover && variacoes.length > 1;
  const arraste = useArrasteDaLista({ total: reordena ? variacoes.length : 0, eixo: 'horizontal', folga: 0, aoSoltar: (de, para) => aoMover?.(de, para) });
  const [menu, setMenu] = useState(false);
  const indice = variacoes.findIndex((v) => v.uid === aberta);
  const atual = variacoes[indice];
  return (
    <View>
    <AbasDasOpcoes rotulo="Variações da dieta" aberta={aberta} aoAbrir={aoAbrir}
      depois={aoCriar ? <NovaVariacao aoTocar={aoCriar} motivo={motivoDoCriar} /> : undefined}
      acaoDaAberta={reordena && atual ? arraste.de !== null ? <View /> : <IconeBotao compacto Icone={Ellipsis} rotulo={`Mais ações da variação ${nomeDe(atual)}`} aoTocar={() => setMenu(true)} /> : undefined}
      envolver={arraste.ativo ? (aba, valor, i) => <ChipArrastavel arraste={arraste} indice={i} aberta={valor === aberta}>{aba}</ChipArrastavel> : undefined}
      abas={variacoes.map((v, i) => {
        const erro = comProblema.has(v.uid);
        const dias = textoDosDiasCurtos(v.dias);
        return {
          valor: v.uid,
          letra: String(i + 1),
          titulo: nomeDe(v),
          rotuloAcessivel: `${nomeDe(v)}, ${dias}${erro ? ', precisa corrigir' : ''}`,
          antes: erro ? <CircleAlert size={16} color={cores.perigo} strokeWidth={2.5} /> : undefined,
          detalhe: <Texto variante="suave" numberOfLines={1}>· {dias}</Texto>,
        };
      })} />
      {menu && atual ? (
        <FolhaDeAcoes titulo={nomeDe(atual)} aoFechar={() => setMenu(false)} acoes={[
          { rotulo: 'Mover para a esquerda', detalhe: indice === 0 ? 'Já é a primeira.' : `Passa para a posição ${indice}.`,
            Icone: ArrowLeft, desabilitado: indice === 0, aoTocar: () => aoMover?.(indice, indice - 1) },
          { rotulo: 'Mover para a direita', detalhe: indice === variacoes.length - 1 ? 'Já é a última.' : `Passa para a posição ${indice + 2}.`,
            Icone: ArrowRight, desabilitado: indice === variacoes.length - 1, aoTocar: () => aoMover?.(indice, indice + 1) },
          acaoMoverPara({ posicao: indice, total: variacoes.length, aoMoverPara: (para) => arraste.moverPara(indice, para), nomes: variacoes.map(nomeDe) }),
        ]} />
      ) : null}
    </View>
  );
}

/** A aba de criar: contorno tracejado, texto e ícone `acao` sem fundo (discreto); no limite, apagada e com o motivo na dica. */
function NovaVariacao({ aoTocar, motivo }: { aoTocar: () => void; motivo: string | null }) {
  const { cores } = useTema();
  const cinza = coresDoDesabilitado(cores);
  const travado = motivo !== null;
  const cor = travado ? cinza.texto : cores.acao;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: travado }} aria-disabled={travado}
      accessibilityHint={motivo ?? undefined} onPress={travado ? undefined : aoTocar}
      style={(st) => [estilos.nova, { borderColor: travado ? cinza.borda : cores.bordaCampo, backgroundColor: !travado && sobre(st) ? cores.acaoSuave : 'transparent' }]}>
      <Plus size={16} color={cor} strokeWidth={2.5} />
      <Texto style={[estilos.rotulo, { color: cor }]}>Nova variação</Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  nova: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: ALVO_TOQUE,
    paddingHorizontal: espaco(1.5), borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO_CONTROLE, marginBottom: espaco(0.5),
  },
  rotulo: { fontFamily: fontes.semi, fontSize: 15 },
});
