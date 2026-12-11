import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { Configuracao, Serie } from '../../api/tipos';
import { agrupar, descreverGrupo, tituloDoGrupoDeSeries } from '../../dominio/agrupamento';
import { corDoTipoDeSerie } from '../../dominio/corDaSerie';
import { resumoDoBloco } from '../../dominio/editorDeTreino';
import { nomeDoTipo, papelDe } from '../../dominio/metodologia';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { corDaSerie } from '../../ui/pinturaDaSerie';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { cargaDoBloco } from './cargaDaSerie';
import { LARGURA_DAS_COLUNAS, TabelaDeBlocos, type LinhaDoBloco } from './TabelaDeBlocos';

/**
 * As séries só para ler (a receita de séries da folha "Usar receita" e a visualização do treino, Frente 4): a mesma tabela
 * do editor (`TabelaDeBlocos`, cartão pintado na cor do tipo pela preferência "Cor das séries"), sem alça, ⋯ nem "+ Nova
 * série". Abrir uma linha mostra a prescrição do bloco por extenso (com o RIR e a observação, que a linha fechada não tem).
 * Nenhuma validação: quem lê não corrige nada aqui. `semPendencias` tira o "● Falta o descanso" (o descanso vazio fica "—").
 */
export function SeriesEmLeitura({ series, config, semCarga = false, semPendencias = false }: {
  series: Serie[];
  config: Configuracao | null;
  /** Exercício sem carga (elástico, peso corporal): sem a coluna Carga. */
  semCarga?: boolean;
  semPendencias?: boolean;
}) {
  const { cores, identificacao, preferencias } = useTema();
  const unidade = useUnidadeDeCarga();
  const cfg = config ?? CONFIGURACAO_PADRAO;
  const grupos = agrupar(series);
  const [aberta, setAberta] = useState<string | null>(null);
  const [largura, setLargura] = useState<number | null>(null);
  const medir = (e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width);
  const linhas: LinhaDoBloco[] = grupos.map((g, i) => {
    const s = g.series[0];
    const tipo = s.cardio ? undefined : nomeDoTipo(cfg, s.tipo) || undefined;
    const c = corDaSerie(preferencias?.corDasSeries ?? 'TIPO', s.cardio ? null : corDoTipoDeSerie(s.tipo, papelDe(cfg, s.tipo)), identificacao, cores);
    return {
      valor: s.uid,
      rotulo: `Série ${i + 1}${tipo ? ` · ${tipo}` : ''}`,
      serie: `Série ${i + 1}`,
      tipo,
      cor: c.cor,
      categoria: c.categoria ?? undefined,
      carga: s.cardio ? '—' : cargaDoBloco(g, cfg, unidade),
      resumo: resumoDoBloco(g, cfg, { ignorarDescanso: semPendencias }),
      edicao: `Série ${i + 1}${s.cardio ? '' : `, ${tituloDoGrupoDeSeries(g, cfg)}`}`,
    };
  });
  const grupoAberto = grupos.find((g) => g.series[0].uid === aberta);
  return (
    <View onLayout={medir}>
      <TabelaDeBlocos linhas={linhas} ativa={aberta} aoMudar={setAberta} semCarga={semCarga} empilhado={largura !== null && largura < LARGURA_DAS_COLUNAS}
        detalhe={grupoAberto ? <Texto numerico style={estilos.detalhe}>{descreverGrupo(grupoAberto, config, { unidade })}</Texto> : undefined} />
    </View>
  );
}

const estilos = StyleSheet.create({
  detalhe: { paddingHorizontal: espaco(1.5), paddingBottom: espaco(1.25) },
});
