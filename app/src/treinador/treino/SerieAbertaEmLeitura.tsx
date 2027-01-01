import { StyleSheet, View } from 'react-native';

import type { Configuracao } from '../../api/tipos';
import { modoDoGrupo, rotuloDoTipoDaSerie, textoCardio, textoDosPercentuaisDoGrupo, textoEsforcoDoGrupo, textoTecnicaPorExtenso, type GrupoDeSeries } from '../../dominio/agrupamento';
import { resumoDoBloco } from '../../dominio/editorDeTreino';
import { linhaDoPerfil, linhasDoPerfil } from '../../dominio/perfilDeResistencia';
import { espaco } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { cargaDoBloco } from './cargaDaSerie';
import { LinhaDoFormulario } from './LinhaDoFormulario';

/**
 * A série aberta só para ler (visualização = editor em leitura, 14/12): as mesmas linhas da série aberta do editor
 * (`LinhaDoFormulario`: Tipo, Técnica, Volume, Repetições, Carga, Esforço, Descanso, Observação), com o valor em texto no
 * lugar do campo. O que falta é "—" (nunca um valor inventado). Cardio: o bloco por extenso numa linha.
 */
export function SerieAbertaEmLeitura({ grupo: g, config, semCarga = false }: { grupo: GrupoDeSeries; config: Configuracao; semCarga?: boolean }) {
  const unidade = useUnidadeDeCarga();
  const s = g.series[0];
  const n = g.series.length;
  const volume = `${n} ${n === 1 ? 'série' : 'séries'}`;
  const linhas: [string, string][] = s.cardio
    ? [['Volume', volume], ['Prescrição', textoCardio(s.cardio) || '—']]
    : [
      ['Tipo', rotuloDoTipoDaSerie(config, s.tipo) || '—'],
      ['Técnica', s.tecnica ? textoTecnicaPorExtenso(s.tecnica, config) || '—' : 'Nenhuma'],
      ['Volume', volume],
      ['Repetições', resumoDoBloco(g, config).repeticoes],
      ...(semCarga ? [] : [['Carga', (modoDoGrupo(g) === 'PERCENTUAL_WS' ? textoDosPercentuaisDoGrupo(g, config) : cargaDoBloco(g, config, unidade)) || '—'] as [string, string]]),
      ['Esforço', textoEsforcoDoGrupo(g) || '—'],
      ['Descanso', resumoDoBloco(g, config).descanso],
      ...(linhaDoPerfil(s.perfilDeResistencia) ? [['Perfil de resistência', linhasDoPerfil(s.perfilDeResistencia).join('\n')] as [string, string]] : []),
      ['Observação', s.alvoExtra?.trim() || '—'],
    ];
  return (
    <View style={estilos.corpo} testID="serie-aberta-leitura">
      {linhas.map(([nome, valor], i) => (
        <LinhaDoFormulario key={nome} nome={nome} ultima={i === linhas.length - 1}>
          <Texto numerico style={estilos.valor}>{valor}</Texto>
        </LinhaDoFormulario>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  // O mesmo recuo do corpo da série aberta do editor (`EditorDoGrupoDeSeries`).
  corpo: { paddingHorizontal: espaco(1.5), paddingTop: espaco(0.25), paddingBottom: espaco(1.5) },
  valor: { flexShrink: 1, paddingVertical: espaco(1) },
});
