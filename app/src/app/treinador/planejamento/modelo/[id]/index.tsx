import { useLocalSearchParams } from 'expo-router';

import { receita } from '../../../../../api/rotas';
import { LARGURA_LISTA } from '../../../../../tema/tokens';
import { VisualizacaoDoModeloDeDieta } from '../../../../../treinador/dieta/VisualizacaoDaDieta';
import { VisualizacaoDoModeloDeMobilidade } from '../../../../../treinador/mobilidade/VisualizacaoDaMobilidade';
import { ModeloSomenteLeitura } from '../../../../../treinador/planejamento/ModeloSomenteLeitura';
import { VisualizacaoDoPacote } from '../../../../../treinador/planejamento/VisualizacaoDoPacote';
import { TIPOS_DA_VISUALIZACAO_DO_MODELO, VisualizacaoDoModelo } from '../../../../../treinador/planejamento/VisualizacaoDoModelo';
import { Cabecalho } from '../../../../../ui/Cabecalho';
import { Esqueleto } from '../../../../../ui/Esqueleto';
import { MensagemErro } from '../../../../../ui/Estados';
import { textoDoErro } from '../../../../../ui/erros';
import { Tela } from '../../../../../ui/Tela';
import { useCarregar } from '../../../../../ui/useCarregar';

/** Visualização do modelo (link direto), em qualquer tipo: abre com `MODELO_LER`; "Editar" leva ao `…/editar` de quem pode. */
export default function Modelo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const carga = useCarregar(`modelo:${id}`, () => receita(id));
  if (!carga.dados) return <Tela bordas={['top']} largura={LARGURA_LISTA}><Cabecalho titulo="Modelo" voltar="/treinador/planejamento" />{carga.erro ? <MensagemErro texto={textoDoErro(carga.erro)} tentarDeNovo={carga.recarregar} /> : <Esqueleto />}</Tela>;
  // Cada tipo com a visualização própria (passo 3: semana, dia, séries e metodologia; passo 4: dieta e refeição; passo 5: mobilidade e pacote); o resto, a leitura de antes.
  if (TIPOS_DA_VISUALIZACAO_DO_MODELO.has(carga.dados.tipo)) return <VisualizacaoDoModelo key={id} receita={carga.dados} />;
  if (carga.dados.tipo === 'MOBILIDADE') return <VisualizacaoDoModeloDeMobilidade receita={carga.dados} />;
  if (carga.dados.tipo === 'PASTA_PLANO') return <VisualizacaoDoPacote receita={carga.dados} />;
  if (carga.dados.tipo === 'PLANO_DIETA' || carga.dados.tipo === 'REFEICAO') return <VisualizacaoDoModeloDeDieta receita={carga.dados} />;
  return <ModeloSomenteLeitura receita={carga.dados} />;
}
