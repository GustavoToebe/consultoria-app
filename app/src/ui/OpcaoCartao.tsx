import { Check } from 'lucide-react-native';
import type { ReactNode, Ref } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO } from '../tema/tokens';
import { sobre } from './sobre';
import { Texto } from './Texto';

interface Props {
  titulo: string;
  descricao?: string;
  selecionada: boolean;
  /** Por que a opção não pode ser escolhida agora: fica à vista, desabilitada, com o motivo no lugar da descrição. */
  motivo?: string | null;
  aoEscolher: () => void;
  /** Quadrado de 40 px à esquerda (cor, letra ou miniatura). */
  amostra?: ReactNode;
  /** Título escrito em outra fonte (ex.: a fonte do nome da consultoria). */
  fonteDoTitulo?: string;
  /** Tamanho final do título em px, já com o tamanho de texto da pessoa descontado (opção "Grande" escrita grande). */
  tamanhoDoTitulo?: number;
  /** A opção abre um diálogo (a "Personalizada" da cor de ação): `aberto` diz se ele está aberto agora. */
  abreDialogo?: { aberto: boolean };
  /**
   * `linha` (padrão): amostra, textos e ✓ lado a lado. `coluna`: a amostra e o ✓ em cima, os textos embaixo, para caber em
   * célula estreita (as cinco cores da linha de baixo da cor de ação). `colunaLarga`: igual, com a margem interna
   * normal e a amostra sem recorte redondo (miniatura desenhada, em célula de 110 ou mais).
   */
  disposicao?: 'linha' | 'coluna' | 'colunaLarga';
  ref?: Ref<View>;
}

/**
 * Opção em cartão (nível 3): amostra opcional, título e descrição. Selecionada = borda de 2 px na cor do texto (não da
 * marca) e o ícone ✓. Tem papel de `radio`; o `GradeDeOpcoes` junta várias num grupo. Enche a célula da grade (`flexGrow`):
 * todas as opções de um grupo com a mesma altura, a amostra, os textos e o ✓ no mesmo lugar em todas.
 */
export function OpcaoCartao({ titulo, descricao: descricaoDaOpcao, selecionada, motivo, aoEscolher, amostra, fonteDoTitulo, tamanhoDoTitulo, abreDialogo, disposicao = 'linha', ref }: Props) {
  const { cores, fatorTexto } = useTema();
  const emColuna = disposicao !== 'linha';
  const descricao = motivo ?? descricaoDaOpcao;
  // O `Texto` multiplica pelo fator da pessoa; dividimos antes para o título sair exatamente no tamanho pedido.
  const estiloDoTitulo = tamanhoDoTitulo
    ? { fontSize: tamanhoDoTitulo / fatorTexto, lineHeight: (tamanhoDoTitulo * 1.4) / fatorTexto }
    : fonteDoTitulo
      ? { fontFamily: fonteDoTitulo, fontSize: 20, lineHeight: 26 }
      : undefined;
  const visto = selecionada ? <Check size={20} color={cores.texto} strokeWidth={3} /> : null;
  return (
    <Pressable
      ref={ref}
      aria-haspopup={abreDialogo ? 'dialog' : undefined}
      aria-expanded={abreDialogo ? abreDialogo.aberto : undefined}
      accessibilityRole="radio"
      disabled={!!motivo}
      accessibilityState={{ checked: selecionada, disabled: !!motivo }}
      // Na web o `accessibilityState` não vira `aria-checked`: sem isto o leitor de tela não sabe qual está escolhida.
      aria-checked={selecionada}
      // Sem o hífen opcional (U+00AD) que um título longo leva para quebrar na célula estreita: o nome lido é o de sempre.
      accessibilityLabel={(descricao ? `${titulo}. ${descricao}` : titulo).replace(/\u00AD/g, '')}
      onPress={aoEscolher}
      style={(estado) => [
        estilos.opcao,
        emColuna ? estilos.coluna : null,
        {
          // Seleção neutra (`ui/selecao.ts`): superfície de seleção, contorno forte de 2 px e ✓.
          backgroundColor: selecionada ? cores.sobre : motivo || sobre(estado) ? cores.superficie2 : cores.superficie,
          borderColor: selecionada ? cores.bordaCampo : cores.divisor,
          // A borda cresce 1 px para dentro: o conteúdo não pula ao selecionar.
          borderWidth: selecionada ? 2 : 1,
          padding: espaco(1.5) - (selecionada ? 1 : 0),
          // Em coluna, 4 de respiro: na célula de 80 (cinco numa grade de 434, em 1280) cabe "Grande" a 20 px (69 px) inteiro.
          ...(disposicao === 'coluna' ? { paddingHorizontal: espaco(0.5) - (selecionada ? 1 : 0) } : null),
        },
      ]}>
      {emColuna ? (
        // Sem amostra, o ✓ fica sozinho à direita, numa faixa reservada: o título começa na mesma altura com e sem ele.
        <View style={amostra ? estilos.topo : estilos.topoSemAmostra}>
          {amostra ? <View style={[estilos.amostra, disposicao === 'colunaLarga' ? estilos.semRecorte : null]}>{amostra}</View> : null}
          {visto}
        </View>
      ) : amostra ? <View style={estilos.amostra}>{amostra}</View> : null}
      <View style={emColuna ? estilos.textosEmColuna : estilos.textos}>
        <Texto variante="bloco" cor={motivo ? 'suave' : undefined} style={estiloDoTitulo}>{titulo}</Texto>
        {descricao ? <Texto variante="suave">{descricao}</Texto> : null}
      </View>
      {disposicao === 'linha' ? visto : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  opcao: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE + espaco(1), borderRadius: RAIO },
  // Em coluna, tudo começa no topo: a amostra e o ✓ na mesma altura em todas, mesmo com a célula mais alta que o conteúdo.
  coluna: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', gap: espaco(1) },
  topo: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', minHeight: 40 },
  topoSemAmostra: { flexDirection: 'row', justifyContent: 'flex-end', minHeight: 20 },
  amostra: { width: 40, height: 40, borderRadius: RAIO, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  semRecorte: { overflow: 'visible' },
  textos: { flex: 1, gap: 2 },
  textosEmColuna: { gap: 2 },
});
