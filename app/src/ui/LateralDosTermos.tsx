import { FileDown } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import type { TermosVigentes } from '../api/tipos';
import { imprimir } from '../pdf/imprimir';
import { logoComoDataUri } from '../pdf/logo';
import { documentoTermos } from '../pdf/pdfTermos';
import { useSessao } from '../sessao/SessaoProvider';
import { fontes } from '../tema/tokens';
import { useAviso } from './Aviso';
import { Botao } from './Botao';
import { Alerta } from './Estados';
import { textoDoErro } from './erros';
import { Texto } from './Texto';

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
  negrito: { fontFamily: fontes.semi },
});
