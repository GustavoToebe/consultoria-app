import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { textoDoErroDaImportacao } from '../../dominio/importacaoAssistida';
import { linhasEmVolta } from '../../dominio/importacaoDaFicha';
import { conteudoDoArquivo, type ArquivoResumo } from '../../servicos/importacaoAssistida';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA, RAIO } from '../../tema/tokens';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { ImagemProtegida } from '../../ui/ImagemProtegida';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

export interface Origem {
  arquivo: ArquivoResumo;
  /** O pedaço do documento que gerou a dúvida; sem ele, a página inteira. */
  trecho?: string | null;
  /** O nome que gerou a dúvida: acha a linha quando o trecho não está igual no texto. */
  termo?: string | null;
}

const IMAGENS = ['JPG', 'PNG'];
const DE_TEXTO = ['TEXTO_LIVRE', 'CSV'];

/** Leitura do Blob como texto na web e no celular (o Blob do React Native não tem `text()`). */
const textoDoBlob = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const leitor = new FileReader();
  leitor.onload = () => resolve(String(leitor.result));
  leitor.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
  leitor.readAsText(blob);
});

/**
 * De onde veio (3A): a imagem da página ou, no texto, as linhas em volta do trecho. PDF, Word e Excel não são desenhados
 * no aparelho: fica o trecho lido.
 */
export function OrigemDoArquivo({ sessaoId, origem, aoFechar }: { sessaoId: string; origem: Origem; aoFechar: () => void }) {
  const { width } = useWindowDimensions();
  const { cores } = useTema();
  const { arquivo, trecho, termo } = origem;
  const formato = arquivo.formato.toUpperCase();
  const largura = Math.min(width, LARGURA_FOLHA_LARGA) - espaco(8);
  return (
    <Folha visivel titulo="Origem" subtitulo={arquivo.nomeOriginal} aoFechar={aoFechar} largura={LARGURA_FOLHA_LARGA}>
      <View style={estilos.blocos}>
        {trecho ? (
          <View style={estilos.bloco}>
            <Texto variante="bloco">Trecho lido</Texto>
            <Texto>{trecho}</Texto>
          </View>
        ) : null}
        {IMAGENS.includes(formato) ? (
          <ImagemProtegida chave={`origem:${arquivo.id}:${arquivo.tamanhoBytes}`} carregar={() => conteudoDoArquivo(sessaoId, arquivo.id)}
            descricao={`Página ${arquivo.nomeOriginal}`} tamanho={largura} altura={largura} alturaMaxima={largura * 2} ajuste="contain" proporcional />
        ) : DE_TEXTO.includes(formato) ? (
          <TextoDeOrigem sessaoId={sessaoId} arquivo={arquivo} buscas={[trecho ?? '', termo ?? '']} />
        ) : (
          <Texto variante="suave" style={[estilos.aviso, { backgroundColor: cores.superficie2 }]}>
            Este formato não é desenhado aqui. Abra o original no seu aparelho para conferir a página.
          </Texto>
        )}
      </View>
    </Folha>
  );
}

function TextoDeOrigem({ sessaoId, arquivo, buscas }: { sessaoId: string; arquivo: ArquivoResumo; buscas: string[] }) {
  const { cores } = useTema();
  const carregado = useCarregar(`origem:${arquivo.id}`, async () => textoDoBlob(await conteudoDoArquivo(sessaoId, arquivo.id)));
  if (carregado.erro) return <MensagemErro texto={textoDoErroDaImportacao(carregado.erro)} erro={carregado.erro} tentarDeNovo={carregado.recarregar} />;
  if (carregado.dados === undefined) return <Esqueleto />;
  if (!carregado.dados.trim()) return <Texto variante="suave">O arquivo está vazio.</Texto>;
  const achados = buscas.map((b) => linhasEmVolta(carregado.dados!, b));
  const { linhas, marcada } = achados.find((a) => a.marcada >= 0) ?? achados[0];
  return (
    <View style={[estilos.texto, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      {linhas.map((linha, i) => (
        <Texto key={i} style={i === marcada ? [estilos.marcada, { backgroundColor: cores.superficie3 }] : undefined}>{linha || ' '}</Texto>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(2) },
  bloco: { gap: espaco(0.5) },
  aviso: { padding: espaco(1.5), borderRadius: RAIO },
  texto: { padding: espaco(1.5), borderRadius: RAIO, borderWidth: 1, gap: espaco(0.25) },
  marcada: { borderRadius: 4, paddingHorizontal: espaco(0.5) },
});
