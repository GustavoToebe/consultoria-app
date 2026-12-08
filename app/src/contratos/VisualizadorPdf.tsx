import { View } from 'react-native';

import { Botao } from '../ui/Botao';
import { Texto } from '../ui/Texto';

/**
 * STUB TEMPORÁRIO da branch `feat/app-contratos`:
 * Substituído pela implementação real da branch `feat/app-ui-editors-pdf` no merge.
 */
export interface VisualizadorPdfProps {
  totalPaginas: number;
  carregarPagina: (pagina: number) => Promise<Blob>;
  aoBaixarPdf?: () => void;
  baixandoPdf?: boolean;
  titulo?: string;
}

export function VisualizadorPdf({ totalPaginas, aoBaixarPdf, baixandoPdf, titulo }: VisualizadorPdfProps) {
  return (
    <View>
      {titulo ? <Texto variante="bloco">{titulo}</Texto> : null}
      <Texto variante="pequeno">{`${totalPaginas} ${totalPaginas === 1 ? 'página' : 'páginas'}`}</Texto>
      {aoBaixarPdf ? <Botao rotulo="Baixar PDF" tipo="secundario" carregando={baixandoPdf} aoTocar={aoBaixarPdf} /> : null}
    </View>
  );
}
