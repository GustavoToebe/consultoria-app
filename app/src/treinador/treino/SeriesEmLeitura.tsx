import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import type { Configuracao, PerfilPrescrito, Serie } from '../../api/tipos';
import { agrupar, textoCardio, textoEsforcoDoGrupo, textoTecnicaPorExtenso, tituloDoGrupoDeSeries, type GrupoDeSeries } from '../../dominio/agrupamento';
import { resumoDoBloco } from '../../dominio/editorDeTreino';
import { nomeDoTipo } from '../../dominio/metodologia';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { linhaDoPerfilNaSerie, linhasDoPerfil } from '../../dominio/perfilDeResistencia';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { cargaDoBloco } from './cargaDaSerie';
import { SerieAbertaEmLeitura } from './SerieAbertaEmLeitura';
import { LARGURA_DAS_COLUNAS, TabelaDeBlocos, type LinhaDoBloco } from './TabelaDeBlocos';
import { useCorDosTipos } from '../../ui/useCorDosTipos';

function notaDaSerie({ series: [s] }: GrupoDeSeries, cfg: Configuracao): string | undefined {
  const partes = s.cardio ? [textoCardio(s.cardio)] : [textoTecnicaPorExtenso(s.tecnica, cfg), s.alvoExtra?.trim()];
  return partes.filter(Boolean).join(' · ') || undefined;
}

/**
 * As séries só para ler (a receita de séries da folha "Usar receita" e a visualização do treino, Frente 4): a mesma tabela
 * do editor (`TabelaDeBlocos`, cartão pintado na cor do tipo pela preferência "Cor das séries"), sem alça, ⋯ nem "+ Nova
 * série". Abrir uma linha mostra as linhas da série aberta do editor com os valores (`SerieAbertaEmLeitura`, 14/12).
 * Nenhuma validação: quem lê não corrige nada aqui. `semPendencias` tira o "● Falta o descanso" (o descanso vazio fica "—").
 * `direta` ("Prescrição no envio", 29/12): nada a abrir; o que a linha aberta mostraria a mais (esforço, técnica por extenso,
 * observação, perfil de resistência próprio, prescrição do cardio) já vem na linha.
 */
export function SeriesEmLeitura({ series, config, semCarga = false, semPendencias = false, direta = false, perfilDoExercicio }: {
  series: Serie[];
  config: Configuracao | null;
  /** Exercício sem carga (elástico, peso corporal): sem a coluna Carga. */
  semCarga?: boolean;
  semPendencias?: boolean;
  direta?: boolean;
  perfilDoExercicio?: PerfilPrescrito | null;
}) {
  const unidade = useUnidadeDeCarga();
  const cfg = config ?? CONFIGURACAO_PADRAO;
  const corDosTipos = useCorDosTipos(cfg);
  const grupos = agrupar(series);
  const [aberta, setAberta] = useState<string | null>(null);
  const [largura, setLargura] = useState<number | null>(null);
  const medir = (e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width);
  const linhas: LinhaDoBloco[] = grupos.map((g, i) => {
    const s = g.series[0];
    const tipo = s.cardio ? undefined : nomeDoTipo(cfg, s.tipo) || undefined;
    const c = corDosTipos.daSerie(s.cardio ? null : s.tipo);
    // Na leitura direta não há série para abrir: o pedido próprio vem inteiro, com o recado.
    const perfil = (direta && linhasDoPerfil(s.perfilDeResistencia).join(' · ')) || linhaDoPerfilNaSerie(perfilDoExercicio, series, s);
    return {
      valor: s.uid,
      rotulo: `Série ${i + 1}${tipo ? ` · ${tipo}` : ''}`,
      serie: `Série ${i + 1}`,
      tipo,
      cor: c.cor,
      categoria: c.categoria ?? undefined,
      marcador: c.marcador,
      carga: s.cardio ? '—' : cargaDoBloco(g, cfg, unidade),
      resumo: resumoDoBloco(g, cfg, { ignorarDescanso: semPendencias }),
      ...(direta
        ? { esforco: textoEsforcoDoGrupo(g).replace('até a falha', 'falha') || undefined, nota: [notaDaSerie(g, cfg), perfil].filter(Boolean).join('\n') || undefined }
        : { perfil }),
      edicao: `Série ${i + 1}${s.cardio ? '' : `, ${tituloDoGrupoDeSeries(g, cfg)}`}`,
    };
  });
  const grupoAberto = grupos.find((g) => g.series[0].uid === aberta);
  return (
    <View onLayout={medir}>
      <TabelaDeBlocos linhas={linhas} ativa={aberta} aoMudar={setAberta} semCarga={semCarga} empilhado={largura !== null && largura < LARGURA_DAS_COLUNAS}
        somenteLeitura={direta} duasPontas={direta}
        detalhe={grupoAberto ? <SerieAbertaEmLeitura grupo={grupoAberto} config={cfg} semCarga={semCarga} /> : undefined} />
    </View>
  );
}
