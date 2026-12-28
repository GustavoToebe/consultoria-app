import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import type { DocumentoDoPost, FocoDaImagem, PaginaDoPost } from '../../api/posts';
import { PreviaDaArte, type LugarNaTela } from '../../arte/PreviaDaArte';
import { arteDoPost, escritoNaPagina, FOTO_DO_AUTOR, logoDaPagina, type MarcaDoPost } from '../../dominio/post';
import { useEnderecoDoBlob } from '../../ui/ImagemProtegida';
import { useCarregar } from '../../ui/useCarregar';

/** O mesmo foco do arquivo (`ExportacaoDePostService.enquadramento`): a imagem encosta numa das bordas. */
const LUGAR_DO_FOCO: Record<FocoDaImagem, 'center' | 'top' | 'bottom' | 'left' | 'right'> = { CENTRO: 'center', CIMA: 'top', BAIXO: 'bottom', ESQUERDA: 'left', DIREITA: 'right' };

/** Uma página do post no tamanho pedido, igual ao arquivo que sai. `baixar` devolve a imagem do post pelo id. */
export function PreviaDaPagina({ documento, pagina, marca, largura, nome, baixar }: {
  documento: DocumentoDoPost;
  pagina: PaginaDoPost;
  marca: MarcaDoPost;
  largura: number;
  nome: string;
  baixar: (imagemId: string) => Promise<Blob>;
}) {
  const logoUrl = logoDaPagina(documento, pagina, marca);
  const arte = arteDoPost(documento, pagina, documento.formato, { nome: marca.nome, temLogo: !!logoUrl });
  const escrito = escritoNaPagina(pagina);
  return (
    <PreviaDaArte arte={arte} largura={largura} nome={escrito ? `${nome}: ${escrito}` : nome} logoUrl={logoUrl}
      foto={(indice, lugar) => indice === FOTO_DO_AUTOR
        ? <ImagemDaPagina key={`foto-${indice}`} id={documento.autor.imagemId!} foco="CENTRO" lugar={lugar} descricao="Foto de quem assina" baixar={baixar} />
        : <ImagemDaPagina key={`foto-${indice}`} id={pagina.imagemId!} foco={pagina.foco} lugar={lugar} descricao={pagina.textoAlternativo} baixar={baixar} />} />
  );
}

function ImagemDaPagina({ id, foco, lugar, descricao, baixar }: {
  id: string; foco: FocoDaImagem; lugar: LugarNaTela; descricao: string; baixar: (imagemId: string) => Promise<Blob>;
}) {
  const { dados } = useCarregar(id, baixar);
  const { endereco } = useEnderecoDoBlob(dados);
  return (
    <View style={[estilos.absoluto, lugar]}>
      {endereco ? <Image source={{ uri: endereco }} contentFit="cover" contentPosition={LUGAR_DO_FOCO[foco]} accessibilityLabel={descricao || 'Imagem da página'} style={StyleSheet.absoluteFill} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({ absoluto: { position: 'absolute', overflow: 'hidden' } });
