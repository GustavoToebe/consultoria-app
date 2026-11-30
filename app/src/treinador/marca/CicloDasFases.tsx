import { Info } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { FaseDoCiclo } from '../../dominio/cicloMenstrual';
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
/**
 * Abaixo disto os dois campos de uma linha ficariam com menos de ~250 px: a grade vira uma coluna. 520 (era 560) para a
 * grade 2×2 já valer no ciclo mais estreito das três colunas (572, recuo de 20 de cada lado: 532).
 */
const LARGURA_DA_GRADE_LADO_A_LADO = 520;
const LINHAS_DA_GRADE = [FASES_DOS_TEXTOS.slice(0, 2), FASES_DOS_TEXTOS.slice(2)];

export type TextosDigitados = Record<ChaveDaFase, string>;

/**
 * "Ciclo menstrual: textos das fases" (Padrões do acompanhamento, 28/11): o aviso de que o app não recomenda nada logo
 * abaixo do título, os quatro campos em grade 2×2 (Menstrual · Folicular / Ovulatória · Lútea; uma coluna quando estreito:
 * duas linhas explícitas, nunca 3 + 1) e, embaixo, a `previa` quando quem usa a manda (nas três colunas ela mora ao lado).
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
  const ladoALado = largura >= LARGURA_DA_GRADE_LADO_A_LADO;
  return (
    // A chave recria o cartão ao cruzar os 900 px: o estado "recolhido" nasce de novo (sem botão, nunca fica fechado).
    // Esticado até a base da coluna quando lado a lado (empilhado não há sobra): o corpo (`preencher`), a grade, as linhas e
    // os quatro campos crescem juntos, e a sobra vai para as caixas de texto, não para o fim do cartão.
    <Cartao key={recolhivel ? 'recolhivel' : 'aberto'} titulo="Ciclo menstrual: textos das fases" recolhivel={recolhivel} preencher style={estilos.esticado}>
      <View style={estilos.aviso}>
        <View aria-hidden style={estilos.icone}><Info size={16} color={cores.textoSuave} strokeWidth={2} /></View>
        <Texto variante="suave" style={estilos.textoDoAviso}>O app não recomenda nada por conta própria: escreva só o que você orienta.</Texto>
      </View>
      <View style={estilos.grade} onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}>
        {LINHAS_DA_GRADE.map((linha) => (
          <View key={linha[0].chave} style={ladoALado ? estilos.linhaLadoALado : estilos.linhaEmpilhada}>
            {linha.map(({ chave, fase, rotulo }) => (
              <CampoDaFase key={chave} fase={fase} rotulo={rotulo} valor={fases[chave]} erro={erros[chave]} ladoALado={ladoALado}
                aoMudar={(valor) => aoMudar(chave, valor)} aoFocar={() => aoFocar(chave)} />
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

function CampoDaFase({ fase, rotulo, valor, erro, ladoALado, aoMudar, aoFocar }: {
  fase: FaseDoCiclo; rotulo: string; valor: string; erro?: string; ladoALado: boolean;
  aoMudar: (valor: string) => void; aoFocar: () => void;
}) {
  const { cores } = useTema();
  return (
    <View style={[estilos.campo, ladoALado ? estilos.campoLadoALado : null]}>
      <View style={estilos.rotulo}>
        <View aria-hidden style={[estilos.ponto, { backgroundColor: corDaFase(cores, fase) }]} />
        <Texto variante="rotulo">{rotulo}</Texto>
      </View>
      <CampoQueCresce rotulo={rotulo} rotuloOculto valor={valor} aoMudar={aoMudar} maxLength={MAXIMO_DO_TEXTO} linhas={3} maximoDeLinhas={12}
        erro={erro} onFocus={aoFocar} preencher />
      <ContadorDeCaracteres usados={valor.length} maximo={MAXIMO_DO_TEXTO} />
    </View>
  );
}

const estilos = StyleSheet.create({
  aviso: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  icone: { paddingTop: 2 },
  textoDoAviso: { flexShrink: 1 },
  esticado: { flexGrow: 1 },
  grade: { gap: espaco(2), flexGrow: 1 },
  linhaLadoALado: { flexDirection: 'row', gap: espaco(2), alignItems: 'stretch', flexGrow: 1 },
  linhaEmpilhada: { gap: espaco(2), flexGrow: 1 },
  campo: { gap: espaco(0.5), flexGrow: 1 },
  campoLadoALado: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  rotulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  ponto: { width: 10, height: 10, borderRadius: 5 },
  previa: { gap: espaco(1) },
});
