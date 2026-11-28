import { FileDown } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { TermosVigentes } from '../api/tipos';
import { partesDaVersao } from '../dominio/termos';
import { imprimir } from '../pdf/imprimir';
import { logoComoDataUri } from '../pdf/logo';
import { documentoTermos } from '../pdf/pdfTermos';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco, fontes } from '../tema/tokens';
import { useAviso } from './Aviso';
import { Botao } from './Botao';
import { Cartao } from './Cartao';
import { Alerta } from './Estados';
import { textoDoErro } from './erros';
import { useFixoAoRolar } from './IndiceDosTermos';
import { Selo } from './Selo';
import { Texto } from './Texto';

/**
 * Coluna à direita do texto dos termos na tela larga (`dominio/colunasDosTermos`, arranjo `tres`), parada ao rolar como o
 * índice: o cartão "Versão e aceite" (selo de rascunho só da equipe, a versão, a data do aceite e o "Baixar PDF") e, só
 * para a equipe, as notas para o advogado. Vale para os dois documentos, por isso fica fora do painel das abas.
 */
export function LateralDosTermos({ termos, equipe, largura }: { termos: TermosVigentes; equipe: boolean; largura: number }) {
  const fixo = useFixoAoRolar();
  const { versao, aceite } = partesDaVersao(termos.versao, termos.aceitoEm);
  return (
    <View testID="lateral-dos-termos" role="complementary" aria-label="Versão e notas dos termos" style={[estilos.lateral, { width: largura }, fixo]}>
      <Cartao titulo="Versão e aceite">
        <View style={estilos.versao}>
          {equipe && termos.rascunho ? <Selo texto="Rascunho em revisão" tipo="atencao" /> : null}
          <View>
            <Texto>{versao}</Texto>
            {aceite ? <Texto variante="suave">{aceite}</Texto> : null}
          </View>
          <BaixarPdf termos={termos} />
        </View>
      </Cartao>
      {equipe ? <NotasParaOAdvogado termos={termos} /> : null}
    </View>
  );
}

/** Nota de trabalho para o advogado: a API só a manda à equipe e nunca no texto (nem no PDF, montado do texto). */
export function NotasParaOAdvogado({ termos }: { termos: TermosVigentes }) {
  if (!termos.notasInternas?.length) return null;
  return (
    <Alerta tom="atencao" titulo="Notas para a revisão do advogado">
      <Texto>Só a equipe vê estas notas; o aluno, a página pública e o PDF não as mostram.</Texto>
      {termos.notasInternas.map((n, i) => (
        <Texto key={i}><Texto style={estilos.negrito}>{n.documentoTitulo}:</Texto> {n.texto}</Texto>
      ))}
    </Alerta>
  );
}

/** Os dois documentos num PDF, como a tela os mostra. Não depende da funcionalidade `PDF` do plano (é registro do aceite). */
export function BaixarPdf({ termos }: { termos: TermosVigentes }) {
  const { marca } = useSessao();
  const { avisar } = useAviso();
  const [gerando, setGerando] = useState(false);
  const baixar = () => {
    if (!marca) return;
    setGerando(true);
    logoComoDataUri(marca)
      .then((logoDataUri) => imprimir(documentoTermos({ marca, logoDataUri, termos, emitidoEm: new Date() })))
      .catch((e: unknown) => avisar(textoDoErro(e), 'perigo'))
      .finally(() => setGerando(false));
  };
  return (
    <Botao rotulo="Baixar PDF" tipo="secundario" Icone={FileDown} carregando={gerando} desabilitado={!marca}
      motivo={marca ? undefined : 'Carregando os dados da consultoria.'} aoTocar={baixar} />
  );
}

const estilos = StyleSheet.create({
  // `flex-start` (no pai) e `flexShrink: 0`: a coluna não estica até a altura do texto (o `sticky` precisa) nem encolhe.
  lateral: { flexShrink: 0, alignSelf: 'flex-start', gap: espaco(3) },
  versao: { gap: espaco(1.5), alignItems: 'flex-start' },
  negrito: { fontFamily: fontes.semi },
});
