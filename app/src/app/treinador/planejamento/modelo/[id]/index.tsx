import { useLocalSearchParams } from 'expo-router';

import { receita } from '../../../../../api/rotas';
import { LARGURA_LISTA } from '../../../../../tema/tokens';
import { VisualizacaoDoModeloDeMobilidade } from '../../../../../treinador/mobilidade/VisualizacaoDaMobilidade';
import { ModeloSomenteLeitura } from '../../../../../treinador/planejamento/ModeloSomenteLeitura';
import { VisualizacaoDoPacote } from '../../../../../treinador/planejamento/VisualizacaoDoPacote';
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
  // Cada tipo com a visualização própria (Frente 4: mobilidade e pacote no passo 5); o resto, a leitura de antes.
  if (carga.dados.tipo === 'MOBILIDADE') return <VisualizacaoDoModeloDeMobilidade receita={carga.dados} />;
  if (carga.dados.tipo === 'PASTA_PLANO') return <VisualizacaoDoPacote receita={carga.dados} />;
  return <ModeloSomenteLeitura receita={carga.dados} />;
}
