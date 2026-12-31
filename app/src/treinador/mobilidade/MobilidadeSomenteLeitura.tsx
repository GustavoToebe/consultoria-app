import { StyleSheet, View } from 'react-native';

import { CartaoDaSecaoDaMobilidade, CartaoDasOrientacoesDaMobilidade } from '../../aluno/PecasDaMobilidade';
import { type ConteudoMobilidade, mobilidadeParaApi } from '../../dominio/mobilidade';
import { espaco } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Vazio } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';

/** O aviso de leitura, o mesmo padrão do questionário sem `QUESTIONARIO_ALTERAR` ("Você pode ver …, mas não alterá-lo."). */
export function AvisoDeLeitura({ oQue }: { oQue: string }) {
  return <Texto variante="suave">Você pode ver {oQue}, mas não alterá-lo.</Texto>;
}

/**
 * A mobilidade (do aluno ou modelo) só para ler (R1130-C26; desde o passo 5 da Frente 4 as duas rotas usam
 * `VisualizacaoDaMobilidade`, e isto só sobra para a leitura antiga do `ModeloSomenteLeitura`): os cartões da tela do aluno (`aluno/PecasDaMobilidade`), sem
 * nenhum controle de escrita. O conteúdo passa por `mobilidadeParaApi`, como na prévia do editor. "Ver vídeo" abre fora do
 * app, sem token nem cookie, como na tela do aluno.
 */
export function MobilidadeEmLeitura({ conteudo }: { conteudo: ConteudoMobilidade }) {
  const { avisar } = useAviso();
  const api = mobilidadeParaApi(conteudo);
  const abrirVideo = (url: string) => {
    void abrirLinkExterno(url).then((ok) => { if (!ok) avisar('Não foi possível abrir o vídeo.', 'perigo'); });
  };
  if (!api.orientacoes?.trim() && api.secoes.length === 0) return <Vazio titulo="Sem itens" texto="Ainda não há seções nem itens de mobilidade." />;
  return (
    <View style={estilos.pilha}>
      <CartaoDasOrientacoesDaMobilidade texto={api.orientacoes} />
      {api.secoes.map((s) => <CartaoDaSecaoDaMobilidade key={s.uid} secao={s} aoVerVideo={abrirVideo} tituloDaObservacao="Observação" />)}
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
});
