import { useLocalSearchParams } from 'expo-router';

import { receita } from '../../../../../api/rotas';
import { LARGURA_LISTA } from '../../../../../tema/tokens';
import { VisualizacaoDoModeloDeDieta } from '../../../../../treinador/dieta/VisualizacaoDaDieta';
import { ModeloSomenteLeitura } from '../../../../../treinador/planejamento/ModeloSomenteLeitura';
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
  if (carga.dados.tipo === 'PLANO_DIETA' || carga.dados.tipo === 'REFEICAO') return <VisualizacaoDoModeloDeDieta receita={carga.dados} />;
  return <ModeloSomenteLeitura receita={carga.dados} />;
}
