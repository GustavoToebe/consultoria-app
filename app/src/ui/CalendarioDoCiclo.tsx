import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { DiaDeCicloApi } from '../api/tipos';
import {
  diasDeMenstruacaoRegistrada, diaTemMarca, ehCicloNatural, faseNaData, janelasPrevistas, PREVISAO_DA_MENSTRUACAO, ROTULO_DA_FASE,
  type ConfigDoCiclo, type RegistroDeCiclo,
} from '../dominio/cicloMenstrual';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE, textoSobre } from '../tema/tokens';
import { corDaFase } from './FaixaDoCiclo';
import { sobre } from './sobre';
import { Texto } from './Texto';

const SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function rotuloDoMes(iso: string): string {
  const [ano, mes] = iso.split('-').map(Number);
  return `${MESES[mes - 1]} de ${ano}`;
}

export function mesSeguinte(iso: string, passo: number): string {
  const [ano, mes] = iso.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1 + passo, 1));
  return data.toISOString().slice(0, 10);
}

function celulas(mes: string): (string | null)[] {
  const [ano, m] = mes.split('-').map(Number);
  const folga = (new Date(Date.UTC(ano, m - 1, 1)).getUTCDay() + 6) % 7;
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  const dias = Array.from({ length: ultimo }, (_, i) => `${mes.slice(0, 8)}${String(i + 1).padStart(2, '0')}`);
  return [...Array.from({ length: folga }, () => null), ...dias];
}

/**
 * Mês do ciclo, leve: menstruação registrada em círculo cheio, janela da previsão em círculo tracejado, a fase estimada numa linha
 * embaixo do dia e um ponto no dia com registro. A legenda é texto, e o nome de cada dia diz o mesmo para o leitor de tela. O toque
 * devolve a data; sem `aoTocarDia` o calendário só mostra. Sem `dias` (a aluna não liberou), nem o ponto nem a legenda dele existem.
 */
export function CalendarioDoCiclo({ mes, registros, dias, config, escolhido, aoTocarDia }: {
  mes: string;
  registros: readonly RegistroDeCiclo[];
  dias?: readonly DiaDeCicloApi[];
  config: ConfigDoCiclo;
  /** O dia aberto ao lado. */
  escolhido?: string;
  aoTocarDia?: (data: string) => void;
}) {
  const { cores } = useTema();
  const registrados = diasDeMenstruacaoRegistrada(registros, config.hoje);
  const janelas = janelasPrevistas(registros, config);
  const porData = new Map((dias ?? []).map((d) => [d.data, d]));
  const lidos = celulas(mes).map((data) => {
    if (!data) return null;
    const registrada = registrados.has(data);
    const previsto = !registrada && janelas.some((j) => data >= j.de && data <= j.ate);
    const fase = registrada || previsto ? null : faseNaData(registros, config, data).fase;
    return { data, registrada, previsto, fase, marca: diaTemMarca(porData.get(data)) };
  });
  const fases = (['FOLICULAR', 'OVULATORIA', 'LUTEA'] as const).filter((f) => lidos.some((d) => d?.fase === f));
  return (
    <View style={estilos.bloco}>
      <View style={estilos.grade}>
        {SEMANA.map((d) => <Texto key={d} variante="pequeno" style={estilos.cabeca}>{d}</Texto>)}
        {lidos.map((d, i) => {
          if (!d) return <View key={`v${i}`} style={estilos.celula} />;
          const { data, registrada, previsto, fase, marca } = d;
          // Dia depois de hoje (Brasília) não se registra: a API recusa (422). Fica desabilitado, com o motivo no rótulo.
          const futuro = data > config.hoje;
          const marcado = data === escolhido;
          const rotulo = [
            `${data.slice(8)} de ${rotuloDoMes(mes)}`, data === config.hoje ? 'hoje' : null, registrada ? 'menstruação' : null,
            previsto ? PREVISAO_DA_MENSTRUACAO.toLowerCase() : null, fase ? `${ROTULO_DA_FASE[fase]}, estimativa` : null, marca ? 'com registro' : null,
            futuro ? 'ainda não chegou' : null,
          ].filter(Boolean).join(', ');
          const conteudo = (
            <>
              <View style={[estilos.circulo, registrada ? { backgroundColor: cores.fase1 } : null, previsto ? { borderColor: cores.fase1, borderStyle: 'dashed' } : null,
                data === config.hoje ? { borderColor: cores.texto, borderStyle: 'solid', borderWidth: 2 } : null]}>
                <Texto numerico style={[estilos.numero, { color: registrada ? textoSobre(cores.fase1) : futuro ? cores.textoSuave : cores.texto }]}>{Number(data.slice(8))}</Texto>
              </View>
              {marca ? <View style={[estilos.ponto, { backgroundColor: cores.texto }]} /> : null}
              {fase ? <View style={[estilos.linhaDaFase, { backgroundColor: corDaFase(cores, fase) }]} /> : null}
            </>
          );
          if (!aoTocarDia) return <View key={data} accessible role="img" accessibilityLabel={rotulo} style={estilos.celula}>{conteudo}</View>;
          return (
            <Pressable key={data} accessibilityRole="button" accessibilityState={{ disabled: futuro, selected: marcado }} aria-pressed={marcado} disabled={futuro}
              accessibilityLabel={rotulo} onPress={() => aoTocarDia(data)} style={estilos.celula}>
              {(estado) => (
                <>
                  <View style={[estilos.fundo, marcado ? { backgroundColor: cores.sobre, borderColor: cores.bordaCampo } : sobre(estado) && !futuro ? { backgroundColor: cores.sobre } : null]} />
                  {conteudo}
                </>
              )}
            </Pressable>
          );
        })}
      </View>
      <View style={estilos.legenda}>
        <Item texto="Menstruação" amostra={<View style={[estilos.bolinha, { backgroundColor: cores.fase1, borderColor: cores.fase1 }]} />} />
        {ehCicloNatural(config.momentos, config.hoje) ? <Item texto="Previsão" amostra={<View style={[estilos.bolinha, { borderColor: cores.fase1, borderStyle: 'dashed' }]} />} /> : null}
        {fases.map((f) => <Item key={f} texto={ROTULO_DA_FASE[f]} amostra={<View style={[estilos.traco, { backgroundColor: corDaFase(cores, f) }]} />} />)}
        {dias ? <Item texto="Com registro" amostra={<View style={[estilos.pontoDaLegenda, { backgroundColor: cores.texto }]} />} /> : null}
      </View>
    </View>
  );
}

function Item({ texto, amostra }: { texto: string; amostra: ReactNode }) {
  return <View style={estilos.item}><View aria-hidden>{amostra}</View><Texto variante="pequeno">{texto}</Texto></View>;
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  grade: { flexDirection: 'row', flexWrap: 'wrap' },
  cabeca: { width: `${100 / 7}%`, textAlign: 'center' },
  celula: { width: `${100 / 7}%`, height: ALVO_TOQUE, alignItems: 'center', paddingTop: 3 },
  // A seleção fica por trás, recuada: a linha da fase passa inteira de um dia ao outro.
  fundo: { position: 'absolute', top: 0, bottom: 6, left: 1, right: 1, borderRadius: RAIO_CONTROLE, borderWidth: 1, borderColor: 'transparent' },
  circulo: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  numero: { fontSize: 14, lineHeight: 18 },
  ponto: { position: 'absolute', top: 2, left: '50%', marginLeft: 13, width: 6, height: 6, borderRadius: 3 },
  linhaDaFase: { position: 'absolute', left: 0, right: 0, bottom: 1, height: 3 },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(0.5) },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  bolinha: { width: 14, height: 14, borderRadius: 7, borderWidth: 1 },
  traco: { width: 16, height: 3, borderRadius: 2 },
  pontoDaLegenda: { width: 6, height: 6, borderRadius: 3 },
});
