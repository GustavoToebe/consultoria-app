import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CartaoDaSecaoDaMobilidade, CartaoDasOrientacoesDaMobilidade } from '../../aluno/PecasDaMobilidade';
import { SEM_DADO } from '../../dominio/formatos';
import { mobilidadeParaApi, normalizarMobilidade } from '../../dominio/mobilidade';
import { espaco } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { AbasDasSecoes } from '../mobilidade/AbasDasSecoes';

const SEM_PROBLEMA: ReadonlySet<string> = new Set();

/**
 * A mobilidade do "Prescrição no envio" (29/12): uma seção por vez, nos chips do editor, com o cartão da seção que o aluno
 * vê; item sem prescrição mostra "—". Uma versão por instância (`key`), como o treino.
 */
export function MobilidadeDoPrescrito({ conteudo, secaoUid, aoMudarSecao }: { conteudo: unknown; secaoUid: string | undefined; aoMudarSecao: (uid: string) => void }) {
  const { avisar } = useAviso();
  const [mobilidade] = useState(() => normalizarMobilidade(conteudo));
  const indice = Math.max(0, mobilidade.secoes.findIndex((s) => s.uid === secaoUid));
  const api = mobilidadeParaApi(mobilidade);
  const secao = api.secoes[indice];
  const abrirVideo = (url: string) => void abrirLinkExterno(url).then((ok) => { if (!ok) avisar('Não foi possível abrir o vídeo.', 'perigo'); });
  return (
    <View style={estilos.pilha}>
      <CartaoDasOrientacoesDaMobilidade texto={api.orientacoes} />
      <AbasDasSecoes secoes={mobilidade.secoes} selecionada={secao.uid} comProblema={SEM_PROBLEMA} aoSelecionar={aoMudarSecao} />
      <CartaoDaSecaoDaMobilidade key={secao.uid} aoVerVideo={abrirVideo} tituloDaObservacao="Observação"
        secao={{ ...secao, itens: secao.itens.map((i) => ({ ...i, prescricao: i.prescricao ?? SEM_DADO })) }} />
    </View>
  );
}

const estilos = StyleSheet.create({ pilha: { gap: espaco(2) } });
