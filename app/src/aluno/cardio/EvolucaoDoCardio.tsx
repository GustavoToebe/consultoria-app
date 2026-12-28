import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { TipoDeRegistroDeCardio } from '../../api/tipos';
import { tempoCurto } from '../../dominio/cardio';
import {
  recordesDoCardio, rotuloDoRitmo, serieDoCardio, tiposRegistrados, totaisDoCardio, type Recorde, type RegistroDaEvolucao, type TotalDoCardio,
} from '../../dominio/evolucaoDoCardio';
import { marcasDoEixo } from '../../dominio/grafico';
import { dataNaTabela } from '../../dominio/periodoDaEvolucao';
import { distanciaDoRegistro, ritmoDoRegistro, unidadeDaDistancia } from '../../dominio/registroDeCardio';
import { textoDoHistoricoVazio } from '../../dominio/relatorio';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { GraficoDeTreinos } from '../../treinador/treinoConcluido/GraficoDeTreinos';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { GraficoLinha } from '../../ui/GraficoLinha';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

/** Área em que os períodos ficam lado a lado e, embaixo, os recordes ao lado dos dois gráficos. */
const EM_COLUNAS = 860;
/** shortcut: os gráficos mostram os 30 cardios mais recentes do tipo; escolher o período quando alguém pedir. */
const NOS_GRAFICOS = 30;
const SEM_LETRAS: ReadonlyMap<string, string> = new Map();

/**
 * Evolução do cardio (docs/planos/cardio-evolucao.md): os totais da semana e do mês por tipo e, do tipo escolhido, os
 * recordes e os gráficos de distância e ritmo. A mesma peça no Histórico do aluno e na ficha do treinador; quem chama busca os
 * registros e trata vazio, erro e sem internet. Todo valor dos gráficos está também no balão de cada ponto.
 */
export function EvolucaoDoCardio({ registros, hoje, papel }: { registros: readonly RegistroDaEvolucao[]; hoje: string; papel: 'ALUNO' | 'TREINADOR' }) {
  const { largura, aoMedir } = useFaixaDeLargura();
  const [escolhido, setEscolhido] = useState<TipoDeRegistroDeCardio | null>(null);
  const tipos = tiposRegistrados(registros);
  if (!tipos.length) return null;
  const { semana, mes } = totaisDoCardio(registros, hoje);
  const maisRecente = registros.filter((r) => !r.removido).reduce((m, r) => (r.data > m.data ? r : m)).tipo;
  const tipo = tipos.find((t) => t.tipo === escolhido) ?? tipos.find((t) => t.tipo === maisRecente) ?? tipos[0];
  const emLinha = largura >= EM_COLUNAS ? estilos.emLinha : null;
  const coluna = emLinha ? estilos.coluna : null;
  return (
    <View onLayout={aoMedir} style={estilos.blocos}>
      <View style={[estilos.par, emLinha]}>
        <Numeros titulo="Esta semana" linhas={semana.map(linhaDoTotal)} vazio="Nenhum cardio nesta semana." style={coluna} />
        <Numeros titulo="Este mês" linhas={mes.map(linhaDoTotal)} vazio="Nenhum cardio neste mês." style={coluna} />
      </View>
      {tipos.length > 1 ? (
        <EscolhaSuspensa<TipoDeRegistroDeCardio> rotulo="Tipo de cardio" semBusca valor={tipo.tipo} aoMudar={setEscolhido} style={estilos.tipo}
          opcoes={tipos.map((t) => ({ valor: t.tipo, rotulo: t.rotulo }))} />
      ) : null}
      <View style={[estilos.par, emLinha]}>
        <Numeros titulo={tipos.length > 1 ? 'Recordes' : `Recordes · ${tipo.rotulo}`} linhas={linhasDosRecordes(registros, tipo.tipo, hoje)} style={coluna} />
        {/* A chave fecha o balão aberto ao trocar de tipo. */}
        <View style={emLinha ? estilos.graficos : null}><Graficos key={tipo.tipo} registros={registros} tipo={tipo.tipo} hoje={hoje} papel={papel} emLinha={!!emLinha} /></View>
      </View>
    </View>
  );
}

interface LinhaDeNumero { rotulo: string; valor: string; detalhe: string }

/** A distância é o número; no tipo sem distância, o tempo. */
function linhaDoTotal(t: TotalDoCardio): LinhaDeNumero {
  const tempo = tempoCurto(t.minutos * 60);
  const quantos = t.registros === 1 ? '1 cardio' : `${t.registros} cardios`;
  return { rotulo: t.rotulo, valor: t.distanciaM ? distanciaDoRegistro(t.tipo, t.distanciaM) : tempo, detalhe: t.distanciaM ? `${tempo} · ${quantos}` : quantos };
}

function linhasDosRecordes(registros: readonly RegistroDaEvolucao[], tipo: TipoDeRegistroDeCardio, hoje: string): LinhaDeNumero[] {
  const { maiorDistancia, maiorTempo, melhorRitmo } = recordesDoCardio(registros, tipo);
  const melhor = rotuloDoRitmo(tipo) === 'Velocidade média' ? 'Maior velocidade' : 'Melhor ritmo';
  const linha = (rotulo: string, r: Recorde | null) => (r ? [{ rotulo, valor: r.texto, detalhe: `em ${dataNaTabela(r.data, hoje)}` }] : []);
  return [...linha('Maior distância', maiorDistancia), ...linha('Maior tempo', maiorTempo), ...melhorRitmo.flatMap((r) => linha(`${melhor} a partir de ${r.aPartirDeKm} km`, r))];
}

/** Rótulo à esquerda, número e detalhe à direita, sem caixa: o valor nunca quebra. */
function Numeros({ titulo, linhas, vazio, style }: { titulo: string; linhas: readonly LinhaDeNumero[]; vazio?: string; style: object | null }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.grupo, style]}>
      <Texto variante="rotulo" nivel={3}>{titulo}</Texto>
      {linhas.length ? (
        <View role="list">
          {linhas.map((l, i) => (
            <View key={l.rotulo} role="listitem" accessibilityLabel={`${l.rotulo}: ${l.valor}. ${l.detalhe}`} style={[estilos.linha, i ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
              <Texto style={estilos.rotulo}>{l.rotulo}</Texto>
              <View style={estilos.numero}>
                <Texto variante="bloco" numerico>{l.valor}</Texto>
                <Texto variante="pequeno" numerico>{l.detalhe}</Texto>
              </View>
            </View>
          ))}
        </View>
      ) : <Texto variante="suave">{vazio}</Texto>}
    </View>
  );
}

function Graficos({ registros, tipo, hoje, papel, emLinha }: {
  registros: readonly RegistroDaEvolucao[]; tipo: TipoDeRegistroDeCardio; hoje: string; papel: 'ALUNO' | 'TREINADOR'; emLinha: boolean;
}) {
  const { preferencias } = useTema();
  const unidade = unidadeDaDistancia(tipo);
  const todos = serieDoCardio(registros, tipo).flatMap((p) => (p.distanciaM ? [{ ...p, distanciaM: p.distanciaM }] : []));
  if (!unidade) return <Texto variante="suave">Este tipo não tem distância, então não há gráfico.</Texto>;
  if (todos.length < 2) return <Texto variante="suave">Os gráficos aparecem a partir de dois registros com distância.</Texto>;
  if (!preferencias.graficos) return <Texto variante="suave">{textoDoHistoricoVazio({ temRegistros: true, graficosLigados: false, papel })}</Texto>;

  const serie = todos.slice(-NOS_GRAFICOS);
  const recorte = todos.length > NOS_GRAFICOS ? ` · ${NOS_GRAFICOS} mais recentes` : '';
  const data = (iso: string) => dataNaTabela(iso, hoje);
  const distancias = serie.map((p, i) => ({ chave: String(i), data: p.data, sessao: '', nome: '', valor: unidade === 'km' ? p.distanciaM / 1000 : p.distanciaM, parcial: false }));
  const maior = Math.max(...distancias.map((p) => p.valor));
  const marcas = marcasDoEixo(0, maior);
  if (marcas[marcas.length - 1] < maior) marcas.push(marcas[marcas.length - 1] + marcas[1]);

  // Em km/h (mais alto = mais rápido, em todo tipo), escrito como o ritmo do tipo: "10 km/h" vira "6:00" na corrida.
  const titulo = rotuloDoRitmo(tipo);
  const doRitmo = (kmh: number) => ritmoDoRegistro(tipo, 3600, Math.max(kmh, 0.1) * 1000) ?? '';
  const unidadeDoRitmo = doRitmo(1).slice(doRitmo(1).indexOf(' ') + 1);
  const comRitmo = serie.flatMap((p) => (p.velocidade ? [{ ...p, kmh: p.velocidade * 3.6 }] : []));
  const ritmos = comRitmo.map((p) => p.ritmo ?? '');
  const lado = emLinha ? estilos.coluna : null;
  return (
    <View style={[estilos.par, emLinha ? estilos.emLinha : null]}>
      <View style={[estilos.grupo, lado]}>
        <Texto variante="rotulo" nivel={3}>{`Distância por cardio${recorte}`}</Texto>
        <GraficoDeTreinos pontos={distancias} letras={SEM_LETRAS} marcas={marcas} unidade={unidade} rotuloDaData={data}
          descricao={`Gráfico da distância de ${serie.length} cardios, de ${data(serie[0].data)} a ${data(serie[serie.length - 1].data)}. Maior: ${distanciaDoRegistro(tipo, Math.max(...serie.map((p) => p.distanciaM)))}.`}
          dica={(p) => [data(p.data), distanciaDoRegistro(tipo, serie[Number(p.chave)].distanciaM)]} />
      </View>
      {titulo ? (
        <View style={[estilos.grupo, lado]}>
          <Texto variante="rotulo" nivel={3}>{`${titulo} por cardio (${unidadeDoRitmo})${recorte}`}</Texto>
          <GraficoLinha segmentos="retos" semArea semUltimo unidade={unidadeDoRitmo} formatarValor={(v) => doRitmo(v).split(' ')[0]}
            pontos={comRitmo.map((p) => ({ rotulo: data(p.data), valor: p.kmh }))}
            descricao={`Gráfico de ${titulo.toLowerCase()} de ${comRitmo.length} cardios. Primeiro: ${ritmos[0]}. Último: ${ritmos[ritmos.length - 1]}. Quanto mais alto, mais rápido.`}
            textoDaDica={(p, i) => [p.rotulo, `${ritmos[i]} em ${distanciaDoRegistro(tipo, comRitmo[i].distanciaM)}`]} />
          {titulo === 'Ritmo médio' ? <Texto variante="pequeno">Quanto mais alto, mais rápido.</Texto> : null}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(3) },
  par: { gap: espaco(3) },
  emLinha: { flexDirection: 'row', alignItems: 'flex-start' },
  coluna: { flex: 1, minWidth: 0 },
  graficos: { flex: 2, minWidth: 0 },
  grupo: { gap: espaco(1) },
  tipo: { maxWidth: 320 },
  linha: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(2), paddingVertical: espaco(1) },
  rotulo: { flexShrink: 1 },
  numero: { alignItems: 'flex-end', flexShrink: 0 },
});
