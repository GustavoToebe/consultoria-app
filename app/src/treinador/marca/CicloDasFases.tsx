import { Info } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { FaseDoCiclo } from '../../dominio/cicloMenstrual';
import { fasesPorLinha } from '../../dominio/colunasDoAcompanhamento';
import { FASES_DOS_TEXTOS, type ChaveDaFase } from '../../dominio/padroesDoAcompanhamento';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { Cartao } from '../../ui/Cartao';
import { corDaFase } from '../../ui/FaixaDoCiclo';
import { Texto } from '../../ui/Texto';
import { ContadorDeCaracteres } from '../dieta/ContadorDeCaracteres';

/** Limite de cada texto (o mesmo que a tela sempre mandou). */
const MAXIMO_DO_TEXTO = 1000;
/** Linhas iniciais de cada caixa: 3 na grade 2×2 ou empilhada; 8 com as quatro numa linha só (o ciclo largo, ~450 cada). */
const LINHAS_DA_CAIXA = { 1: 3, 2: 3, 4: 8 } as const;
/** Linhas da grade: duas explícitas de 2 (2×2 ou empilhada, nunca 3 + 1) ou uma de 4. */
const LINHAS_DA_GRADE = { 1: [FASES_DOS_TEXTOS.slice(0, 2), FASES_DOS_TEXTOS.slice(2)], 2: [FASES_DOS_TEXTOS.slice(0, 2), FASES_DOS_TEXTOS.slice(2)], 4: [FASES_DOS_TEXTOS] } as const;

export type TextosDigitados = Record<ChaveDaFase, string>;

/**
 * "Ciclo menstrual: textos das fases" (Padrões do acompanhamento, 28/11): o aviso de que o app não recomenda nada logo
 * abaixo do título, os quatro campos em grade (`fasesPorLinha`: 2×2, Menstrual · Folicular / Ovulatória · Lútea; uma coluna
 * quando estreito, nunca 3 + 1; as quatro numa linha quando o ciclo é largo, 30/11, em vez de caixas de ~900 px) e, embaixo,
 * a `previa` quando quem usa a manda (nas três colunas ela mora ao lado). Esticado até a base da coluna, o cartão leva a
 * sobra embaixo do conteúdo: as caixas de texto têm a altura das linhas delas, não crescem para encher (30/11).
 * Só recolhe abaixo de 900 px de área (`recolhivel`; nasce fechado, regra de 18/11); daí em diante fica sempre aberto. Cada
 * rótulo leva a bolinha da cor da fase do app da aluna (`corDaFase`, a da faixa e do calendário do ciclo).
 */
export function CicloDasFases({ fases, aoMudar, aoFocar, erros, recolhivel, previa }: {
  fases: TextosDigitados;
  aoMudar: (chave: ChaveDaFase, valor: string) => void;
  /** O campo da fase ganhou o foco: a prévia passa para ela. */
  aoFocar: (chave: ChaveDaFase) => void;
  erros: Partial<Record<ChaveDaFase, string>>;
  recolhivel: boolean;
  previa?: ReactNode;
}) {
  const { cores } = useTema();
  const [largura, setLargura] = useState(0);
  const porLinha = fasesPorLinha(largura);
  const ladoALado = porLinha > 1;
  return (
    // A chave recria o cartão ao cruzar os 900 px: o estado "recolhido" nasce de novo (sem botão, nunca fica fechado).
    // Esticado até a base da coluna quando lado a lado (empilhado não há sobra): a sobra fica no fim do cartão.
    <Cartao key={recolhivel ? 'recolhivel' : 'aberto'} titulo="Ciclo menstrual: textos das fases" recolhivel={recolhivel} preencher style={estilos.esticado}>
      <View style={estilos.aviso}>
        <View aria-hidden style={estilos.icone}><Info size={16} color={cores.textoSuave} strokeWidth={2} /></View>
        <Texto variante="suave" style={estilos.textoDoAviso}>O app não recomenda nada por conta própria: escreva só o que você orienta.</Texto>
      </View>
      <View style={estilos.grade} onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}>
        {LINHAS_DA_GRADE[porLinha].map((linha) => (
          <View key={linha[0].chave} style={ladoALado ? estilos.linhaLadoALado : estilos.linhaEmpilhada}>
            {linha.map(({ chave, fase, rotulo }) => (
              <CampoDaFase key={chave} fase={fase} rotulo={rotulo} valor={fases[chave]} erro={erros[chave]} ladoALado={ladoALado}
                linhas={LINHAS_DA_CAIXA[porLinha]} aoMudar={(valor) => aoMudar(chave, valor)} aoFocar={() => aoFocar(chave)} />
            ))}
          </View>
        ))}
      </View>
      {previa ? (
        <View style={estilos.previa}>
          <Texto variante="rotulo">Como a aluna vê</Texto>
          {previa}
        </View>
      ) : null}
    </Cartao>
  );
}

function CampoDaFase({ fase, rotulo, valor, erro, ladoALado, linhas, aoMudar, aoFocar }: {
  fase: FaseDoCiclo; rotulo: string; valor: string; erro?: string; ladoALado: boolean; linhas: number;
  aoMudar: (valor: string) => void; aoFocar: () => void;
}) {
  const { cores } = useTema();
  return (
    <View style={[estilos.campo, ladoALado ? estilos.campoLadoALado : null]}>
      <View style={estilos.rotulo}>
        <View aria-hidden style={[estilos.ponto, { backgroundColor: corDaFase(cores, fase) }]} />
        <Texto variante="rotulo">{rotulo}</Texto>
      </View>
      <CampoQueCresce rotulo={rotulo} rotuloOculto valor={valor} aoMudar={aoMudar} maxLength={MAXIMO_DO_TEXTO} linhas={linhas} maximoDeLinhas={12}
        erro={erro} onFocus={aoFocar} />
      <ContadorDeCaracteres usados={valor.length} maximo={MAXIMO_DO_TEXTO} />
    </View>
  );
}

const estilos = StyleSheet.create({
  aviso: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  icone: { paddingTop: 2 },
  textoDoAviso: { flexShrink: 1 },
  esticado: { flexGrow: 1 },
  grade: { gap: espaco(2) },
  linhaLadoALado: { flexDirection: 'row', gap: espaco(2), alignItems: 'flex-start' },
  linhaEmpilhada: { gap: espaco(2) },
  campo: { gap: espaco(0.5) },
  campoLadoALado: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  rotulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  ponto: { width: 10, height: 10, borderRadius: 5 },
  previa: { gap: espaco(1) },
});
