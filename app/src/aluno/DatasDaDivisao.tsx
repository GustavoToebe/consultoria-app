import { CalendarDays, Check } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { Sessao } from '../api/tipos';
import { dataComDia, primeiroDiaEscolhivel, type SituacaoDaData } from '../dominio/datasDaDivisao';
import { dataCurta } from '../dominio/formatos';
import { nomeComDia, podeRegistrarEm } from '../dominio/semana';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { Calendario, type Ancora } from '../ui/Calendario';
import { Esmaecido, LARGURA_ESMAECIDO, useEsmaecimento } from '../ui/FaixaDeChips';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';

/** Folga em volta da fileira: a rolagem corta o que passa dela, e o halo e o anel de foco do chip ficam fora dele. */
const FOLGA = 3;
const VAO = espaco(1);

/**
 * Fileira de chips com as datas da divisão (as do período com dia fixo, as que já têm registro e hoje), na tela do dia: é por
 * aqui que o aluno registra ou retoma um treino de outro dia (até 60 dias para trás) e o "Escolher data" abre o
 * calendário até hoje. Limpeza de 04/12: uma linha só, chips da mesma altura, rolagem lateral
 * quando não cabe (com o esmaecido da `FaixaDeChips`), sem ícone de calendário; "Hoje · dd/mm" é um chip igual aos outros.
 * A data aberta tem o destaque da cor de ação dos chips de sessão do editor de treino (`SeletorDeSessoes`: `acaoSuave` com
 * contorno `acao` e halo), rótulo semibold; o ✓ diz só "tem série registrada nesta data" (não é o ✓ da seleção). Dia fora
 * da janela aceita fica apagado e não toca. Ao abrir, a fileira rola até a data aberta se ela nascer fora da vista.
 */
export function DatasDaDivisao({
  sessao,
  datas,
  hoje,
  atual,
  situacaoEm,
  aoAbrir,
}: {
  sessao: Sessao;
  datas: string[];
  hoje: string;
  /** A data que a tela está mostrando. */
  atual: string;
  /** O que a divisão tem na data: concluída (✓ verde), em parte (◐ âmbar) ou nada. */
  situacaoEm: (data: string) => SituacaoDaData;
  aoAbrir: (data: string) => void;
}) {
  const { cores } = useTema();
  const titulo = nomeComDia(sessao);
  const rolagem = useRef<ScrollView>(null);
  const { direita, esquerda, medidas } = useEsmaecimento();
  const [largura, setLargura] = useState(0);
  const botaoEscolher = useRef<View>(null);
  const [ancora, setAncora] = useState<Ancora | null>(null);
  // Largura de cada chip. A posição da data aberta sai da soma das anteriores, e não do `x` do onLayout dela: na web o
  // onLayout só dispara quando o próprio chip muda de tamanho, e o ✓ que chega depois (registros carregados) empurra os seguintes.
  const [larguras, setLarguras] = useState<Readonly<Record<string, number>>>({});
  const medir = (d: string, e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setLarguras((antes) => (antes[d] === w ? antes : { ...antes, [d]: w }));
  };

  // Rola só o necessário para a data aberta caber inteira (sem o esmaecido por cima).
  useEffect(() => {
    const indice = datas.indexOf(atual);
    const anteriores = datas.slice(0, indice).map((d) => larguras[d]);
    const propria = larguras[atual];
    if (!largura || indice < 0 || propria === undefined || anteriores.some((w) => w === undefined)) return;
    const x = FOLGA + anteriores.reduce<number>((soma, w) => soma + (w ?? 0) + VAO, 0);
    const fim = x + propria + LARGURA_ESMAECIDO;
    if (fim > largura) rolagem.current?.scrollTo({ x: fim - largura, animated: false });
  }, [largura, larguras, datas, atual]);

  return (
    <View style={estilos.area}>
      <ScrollView
        ref={rolagem}
        horizontal
        showsHorizontalScrollIndicator={false}
        {...medidas}
        onLayout={(e) => { medidas.onLayout(e); setLargura(e.nativeEvent.layout.width); }}
        contentContainerStyle={estilos.fileira}>
        {datas.map((d) => (
          <ChipData
            key={d}
            rotulo={`${d === hoje ? `Hoje · ${dataCurta(d)}` : dataComDia(d)}${situacaoEm(d) === 'PARTE' ? ' · em parte' : ''}`}
            descricao={`${titulo}, ${dataCurta(d)}`}
            hoje={d === hoje}
            atual={d === atual}
            situacao={situacaoEm(d)}
            ativo={podeRegistrarEm(d, hoje)}
            aoTocar={() => aoAbrir(d)}
            aoMedir={(e) => medir(d, e)}
          />
        ))}
        <View ref={botaoEscolher} collapsable={false}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${titulo}, escolher outra data`}
            onPress={() => botaoEscolher.current?.measureInWindow((x, y, w, h) => setAncora({ x, y, w, h }))}
            style={(estado) => [estilos.chip, { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2, borderColor: cores.borda }]}>
            <CalendarDays size={14} color={cores.texto} aria-hidden />
            <Texto numberOfLines={1} style={[estilos.texto, { color: cores.texto, fontFamily: fontes.medio }]}>Escolher data</Texto>
          </Pressable>
        </View>
      </ScrollView>
      {direita ? <Esmaecido cor={cores.superficie} lado="direita" /> : null}
      {esquerda ? <Esmaecido cor={cores.superficie} lado="esquerda" /> : null}
      {ancora ? (
        <Calendario
          ancora={ancora}
          valor={atual}
          minimo={primeiroDiaEscolhivel(hoje)}
          maximo={hoje}
          aoFechar={() => setAncora(null)}
          aoEscolher={(d) => { setAncora(null); if (d !== atual) aoAbrir(d); }}
        />
      ) : null}
    </View>
  );
}

/** Uma data da fileira; também a data escolhida na prévia da cor de ação (`conta/PreviaDaAcaoDoAluno`). */
export function ChipData({
  rotulo,
  descricao,
  hoje,
  atual,
  situacao,
  ativo,
  aoTocar,
  aoMedir,
}: {
  rotulo: string;
  descricao: string;
  hoje: boolean;
  atual: boolean;
  situacao: SituacaoDaData;
  ativo: boolean;
  aoTocar: () => void;
  aoMedir?: (e: LayoutChangeEvent) => void;
}) {
  const { cores } = useTema();
  const corDoTexto = atual ? cores.acao : cores.texto;
  const corDoSinal = situacao === 'PARTE' ? cores.atencao : cores.sucesso;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${descricao}${hoje ? ', hoje' : ''}${situacao === 'TUDO' ? ', com registro' : situacao === 'PARTE' ? ', em parte' : ''}${atual ? ', aberta agora' : ''}${ativo ? '' : ', fora do período aceito'}`}
      accessibilityState={{ disabled: !ativo || atual, selected: atual }}
      // `aria-selected` não vale em botão (ARIA); a data aberta é dita por `aria-current`, como a divisão escolhida.
      aria-current={atual ? 'date' : undefined}
      disabled={!ativo || atual}
      onPress={aoTocar}
      onLayout={aoMedir}
      style={(estado) => [
        estilos.chip,
        atual
          ? { backgroundColor: cores.acaoSuave, borderColor: cores.acao, boxShadow: `0px 0px 0px ${FOLGA}px ${cores.acaoSuave}` }
          : { backgroundColor: ativo && sobre(estado) ? cores.sobre : cores.superficie2, borderColor: cores.borda },
        // Só o dia fora da janela fica apagado: a data aberta também não toca, mas não pode parecer desabilitada.
        ativo ? null : estilos.apagado,
      ]}>
      {situacao === 'TUDO' ? <Check size={14} color={atual ? corDoTexto : corDoSinal} strokeWidth={2.5} aria-hidden /> : null}
      {situacao === 'PARTE' ? <Texto aria-hidden style={[estilos.texto, { color: atual ? corDoTexto : corDoSinal }]}>◐</Texto> : null}
      <Texto numerico numberOfLines={1} style={[estilos.texto, { color: corDoTexto, fontFamily: atual ? fontes.semi : fontes.medio }]}>
        {rotulo}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  area: { position: 'relative', maxWidth: '100%' },
  fileira: { flexDirection: 'row', alignItems: 'center', gap: VAO, padding: FOLGA },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco(0.5),
    minHeight: ALVO_TOQUE,
    minWidth: ALVO_TOQUE,
    paddingHorizontal: espaco(1.5),
    borderRadius: RAIO,
    borderWidth: 1,
  },
  apagado: { opacity: 0.45 },
  texto: { fontSize: 14 },
});
