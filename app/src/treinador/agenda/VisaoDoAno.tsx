import { ChevronRight } from 'lucide-react-native';
import { useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { type ContagemDoDia, DIAS_DA_SEMANA_CURTOS, dataComDiaDaSemana, larguraDoMesNoAno, mesesDoAno, mesesPorLinhaDoAno } from '../../dominio/agendaCalendario';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LINHA_DA_FAIXA, RAIO } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { TracoDeHoje } from '../../ui/TracoDeHoje';

/** Cada dia do mini mês tem o alvo de toque inteiro. */
const CELULA = ALVO_TOQUE;
/** Largura mínima do mês: os 7 dias, uma folga e a borda do bloco (até 3 px, com as bordas reforçadas). */
const LARGURA_DO_MES = CELULA * 7 + espaco(1) + 6;
const VAO = espaco(2);

interface Props {
  ano: number;
  hoje: string;
  contagem: ReadonlyMap<string, ContagemDoDia>;
  aoAbrirDia: (data: string) => void;
  aoAbrirMes: (primeiroDia: string) => void;
}

function resumoDoDia(c: ContagemDoDia | undefined): string {
  if (!c) return 'nada marcado';
  const partes: string[] = [];
  if (c.compromissos) partes.push(`${c.compromissos} ${c.compromissos === 1 ? 'compromisso' : 'compromissos'}`);
  if (c.eventos) partes.push(`${c.eventos} ${c.eventos === 1 ? 'evento' : 'eventos'}`);
  if (c.atualizacoes) partes.push(`${c.atualizacoes} ${c.atualizacoes === 1 ? 'atualização' : 'atualizações'}`);
  return partes.join(', ');
}

/**
 * Ano: os 12 meses em mini calendários, por linha o maior divisor de 12 que cabe (1 no celular; 2, 3, 4 ou 6 no PC, linhas
 * sempre cheias), rolando com a tela. Sem faixa vazia (08/12): com mais de um mês por linha, os meses dividem a linha
 * inteira (`larguraDoMesNoAno`) e os dias dividem o mês, com a altura de sempre; a linha deixa os meses com a mesma altura.
 * No celular (um por linha) os dias seguem com a largura do alvo de toque, centrados. Dia com algo marcado ganha um ponto embaixo e o número em negrito; o toque abre o
 * Dia; o nome do mês abre o Mês. A contagem vem do resumo da API (só números) mais as atualizações do ano. Cada mês é um
 * bloco, com o nome (o botão que abre o Mês) na faixa.
 */
export function VisaoDoAno({ ano, hoje, contagem, aoAbrirDia, aoAbrirMes }: Props) {
  const { cores, bordas, marcaTexto } = useTema();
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
                  <Pressable key={c.data} accessibilityRole="button" onPress={() => aoAbrirDia(c.data)}
                    accessibilityLabel={`${dataComDiaDaSemana(c.data)}${c.hoje ? ', hoje' : ''}, ${resumoDoDia(conta)}. Abrir o dia`}
                    style={(e) => [dia, sobre(e) && { backgroundColor: cores.sobre }]}>
                    {/* Hoje: o número na cor da marca, sem círculo invertido, e o traço embaixo (a cor não fala sozinha). */}
                    <View style={estilos.numero}>
                      <Texto variante="pequeno" numerico cor={c.hoje ? marcaTexto : cores.texto} style={conta || c.hoje ? estilos.forte : undefined}>{String(c.dia)}</Texto>
                      {c.hoje ? <TracoDeHoje /> : null}
                    </View>
                    <View style={[estilos.marca, conta && { backgroundColor: cores.texto }]} />
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      )) : null}
    </View>
    </View>
  );
}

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
  dia: { width: CELULA, height: CELULA, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO, gap: 1 },
  diaEsticado: { flex: 1, minWidth: 0, minHeight: CELULA, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO, gap: 1 },
  numero: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  forte: { fontFamily: fontes.semi },
  marca: { width: 5, height: 5, borderRadius: 3 },
});
