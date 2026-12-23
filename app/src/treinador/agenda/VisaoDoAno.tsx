import { ChevronRight } from 'lucide-react-native';
import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { type ContagemDoDia, DIAS_DA_SEMANA_CURTOS, dataComDiaDaSemana, larguraDoMesNoAno, mesesDoAno, mesesPorLinhaDoAno } from '../../dominio/agendaCalendario';
import { COR_DA_INTENSIDADE, DEGRAUS_DA_INTENSIDADE, fundoDaIntensidade } from '../../dominio/agendaPorDia';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LINHA_DA_FAIXA, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { DicaEscura, elementoDaWeb, useDicaDePassar } from '../../ui/Balao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { elementoDoToque, useCorDaAgenda } from './itemDaAgenda';
import { NumeroDoDia } from './NumeroDoDia';

/** Cada dia do mini mês tem o alvo de toque inteiro. */
const CELULA = ALVO_TOQUE;
/** Largura mínima do mês: os 7 dias, uma folga e a borda do bloco (até 3 px, com as bordas reforçadas). */
const LARGURA_DO_MES = CELULA * 7 + espaco(1) + 6;
const VAO = espaco(2);

interface Props {
  ano: number;
  hoje: string;
  contagem: ReadonlyMap<string, ContagemDoDia>;
  /** Tocar no dia abre a lista dele, ao lado do que foi tocado. */
  aoVerDia: (data: string, origem: HTMLElement | null) => void;
  aoAbrirMes: (primeiroDia: string) => void;
}

function resumoDoDia(c: ContagemDoDia | undefined): string {
  if (!c) return 'nada marcado';
  const partes: string[] = [];
  if (c.compromissos) partes.push(`${c.compromissos} ${c.compromissos === 1 ? 'compromisso' : 'compromissos'}`);
  if (c.eventos) partes.push(`${c.eventos} ${c.eventos === 1 ? 'evento' : 'eventos'}`);
  if (c.extras) partes.push(`${c.extras} ${c.extras === 1 ? 'outro' : 'outros'}`);
  if (c.atualizacoes) partes.push(`${c.atualizacoes} ${c.atualizacoes === 1 ? 'atualização' : 'atualizações'}`);
  if (c.retornos) partes.push(`${c.retornos} ${c.retornos === 1 ? 'retorno' : 'retornos'}`);
  return partes.join(', ');
}

/**
 * Ano: os 12 meses em mini calendários, por linha o maior divisor de 12 que cabe (1 no celular; 2, 3, 4 ou 6 no PC, linhas
 * sempre cheias), rolando com a tela. Sem faixa vazia (08/12): com mais de um mês por linha, os meses dividem a linha
 * inteira (`larguraDoMesNoAno`) e os dias dividem o mês, com a altura de sempre; a linha deixa os meses com a mesma altura.
 * No celular (um por linha) os dias seguem com a largura do alvo de toque, centrados. Quanto mais itens, mais forte o
 * fundo do dia (`fundoDaIntensidade`; 22/12), com a legenda em cima e o resumo na dica de passar o mouse; o toque abre a lista
 * do dia; o nome do mês abre o Mês. A contagem vem do resumo da API (só números) mais as atualizações do ano. Cada mês é um
 * bloco, com o nome (o botão que abre o Mês) na faixa.
 */
export function VisaoDoAno({ ano, hoje, contagem, aoVerDia, aoAbrirMes }: Props) {
  const { cores, bordas } = useTema();
  const corDaIntensidade = useCorDaAgenda()(COR_DA_INTENSIDADE);
  const fundoDe = (total: number) => fundoDaIntensidade(corDaIntensidade, cores.superficie, total);
  // Uma dica só para os 365 dias: quem tem o mouse ou o foco do teclado diz a data e o elemento.
  const dica = useDicaDePassar(true);
  const [daDica, setDaDica] = useState<{ data: string; ancora: RefObject<View | null> } | null>(null);
  const apontar = (data: string, e: unknown) => {
    const no = alvoDoEvento(e);
    if (!no) return false;
    setDaDica({ data, ancora: { current: no as unknown as View } });
    return true;
  };
  const contaDaDica = daDica ? contagem.get(daDica.data) : undefined;
  const [largura, setLargura] = useState(0);
  // A primeira medida é antes da pintura: esperar o `onLayout` deixava um quadro vazio ao trocar para o Ano.
  const caixa = useRef<View>(null);
  useLayoutEffect(() => { setLargura(caixa.current?.getBoundingClientRect?.().width ?? 0); }, []);
  const porLinha = mesesPorLinhaDoAno(Math.floor((largura + VAO) / (LARGURA_DO_MES + VAO)));
  const meses = mesesDoAno(ano, hoje);
  // Mais de um mês por linha: o mês e os dias esticam até a linha acabar (nada de sobra à direita).
  const esticado = porLinha > 1;
  const dia = esticado ? estilos.diaEsticado : estilos.dia;
  const semanaDoMes = esticado ? estilos.semanaEsticada : estilos.semana;
  return (
    // Mede por fora: a largura de cada mês sai da linha inteira dividida pelas colunas escolhidas.
    // Cresce até a base da coluna principal quando a lateral da Agenda é mais alta (3440×1440: duas linhas de seis meses).
    <View ref={caixa} style={estilos.cresce} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
    <View style={estilos.legenda}>
      <Texto variante="pequeno" cor={cores.textoSuave}>Itens no dia</Texto>
      {DEGRAUS_DA_INTENSIDADE.map((d) => (
        <View key={d.texto} style={estilos.degrau}>
          <View aria-hidden style={[estilos.amostra, { backgroundColor: fundoDe(d.de), borderColor: cores.borda }]} />
          <Texto variante="pequeno">{d.texto}</Texto>
        </View>
      ))}
    </View>
    <View testID="grade-do-ano" style={[estilos.grade, esticado && estilos.cresce]}>
      {largura > 0 ? meses.map((m) => (
        <View key={m.mes} style={[estilos.mes, {
          width: esticado ? larguraDoMesNoAno(largura, porLinha, VAO) : '100%', borderWidth: bordas.bloco, borderColor: cores.borda, backgroundColor: cores.superficie,
        }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${m.nome} de ${ano}`} onPress={() => aoAbrirMes(m.primeiroDia)}
            style={(e) => [estilos.nomeDoMes, { backgroundColor: sobre(e) ? cores.superficie : cores.superficie3, borderBottomColor: cores.bordaCampo }]}>
            <Texto variante="bloco" nivel={3} style={estilos.capitalizado}>{m.nome}</Texto>
            <ChevronRight size={18} color={cores.textoSuave} aria-hidden />
          </Pressable>
          <View style={[semanaDoMes, estilos.primeiraSemana]} aria-hidden>
            {DIAS_DA_SEMANA_CURTOS.map((d) => <View key={d} style={dia}><Texto variante="pequeno" cor={cores.textoSuave}>{d.slice(0, 1).toUpperCase()}</Texto></View>)}
          </View>
          {m.semanas.map((semana) => (
            <View key={semana[0].data} style={[semanaDoMes, esticado && estilos.cresce]}>
              {semana.map((c) => {
                if (!c.doMes) return <View key={c.data} style={dia} />;
                const conta = contagem.get(c.data);
                return (
                  <Pressable key={c.data} accessibilityRole="button" onPress={(e) => { dica.sair(); aoVerDia(c.data, elementoDoToque(e)); }}
                    accessibilityLabel={`${dataComDiaDaSemana(c.data)}${c.hoje ? ', hoje' : ''}, ${resumoDoDia(conta)}. Ver o dia`}
                    onHoverIn={(e) => { if (conta && apontar(c.data, e)) dica.entrar(); }} onHoverOut={dica.sair}
                    onFocus={(e) => { if (conta && focoDoTeclado(e) && apontar(c.data, e)) dica.focar(); }} onBlur={dica.desfocar}
                    style={dia}>
                    {(e) => (
                      <View style={[estilos.fundo, { backgroundColor: conta ? fundoDe(conta.total) : undefined, borderColor: sobre(e) ? cores.bordaCampo : 'transparent' }]}>
                        <NumeroDoDia dia={c.dia} hoje={c.hoje} forte={!!conta} tamanho={26} />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      )) : null}
    </View>
    {dica.aberta && daDica && contaDaDica
      ? <DicaEscura key={daDica.data} ancora={daDica.ancora} texto={resumoDoDia(contaDaDica)} alinhar="centro" aoEntrar={dica.ficar} aoSair={dica.sair} testID="dica-do-dia" /> : null}
    </View>
  );
}

/** O elemento do dia que recebeu o evento (só na web; o react-native-web entrega o evento do DOM). */
const alvoDoEvento = (e: unknown): HTMLElement | null =>
  (Platform.OS === 'web' ? elementoDaWeb((e as { currentTarget?: unknown } | undefined)?.currentTarget) : null);
/** O foco do clique não abre a dica (a lista do dia já abre); o do Tab, sim. */
const focoDoTeclado = (e: unknown): boolean => !!alvoDoEvento(e)?.matches(':focus-visible');

const estilos = StyleSheet.create({
  // `stretch`: com altura sobrando, as linhas de meses crescem e as semanas de cada mês dividem a altura (nada vazio no fim do mês).
  grade: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'stretch', gap: VAO },
  cresce: { flexGrow: 1 },
  mes: { borderRadius: RAIO, overflow: 'hidden', paddingBottom: espaco(1), alignItems: 'center' },
  nomeDoMes: {
    alignSelf: 'stretch', minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1),
    paddingHorizontal: espaco(2), borderBottomWidth: LINHA_DA_FAIXA,
  },
  primeiraSemana: { marginTop: espaco(0.5) },
  capitalizado: { textTransform: 'capitalize' },
  // Esticado: as semanas vão de ponta a ponta do mês (com a folga de 4 px de cada lado) e os dias dividem a semana.
  semana: { flexDirection: 'row' },
  semanaEsticada: { flexDirection: 'row', alignSelf: 'stretch', marginHorizontal: espaco(0.5) },
  dia: { width: CELULA, height: CELULA, alignItems: 'center', justifyContent: 'center' },
  diaEsticado: { flex: 1, minWidth: 0, minHeight: CELULA, alignItems: 'center', justifyContent: 'center' },
  // 2 px de cada lado separam os dias pintados.
  fundo: { flex: 1, alignSelf: 'stretch', margin: 2, borderWidth: 1, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(2), rowGap: espaco(0.5), marginBottom: espaco(1.5) },
  degrau: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  amostra: { width: 16, height: 16, borderRadius: 4, borderWidth: 1 },
});
