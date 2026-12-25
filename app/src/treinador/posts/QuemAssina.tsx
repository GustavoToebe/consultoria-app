import { StyleSheet, View } from 'react-native';

import type { AutorDoPost, DocumentoDoPost } from '../../api/posts';
import { arrobaDe, LIMITES_DO_POST, type MarcaDoPost } from '../../dominio/post';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { AreaDeFoto } from '../../ui/AreaDeFoto';
import { Campo } from '../../ui/Campo';
import { ImagemProtegida } from '../../ui/ImagemProtegida';
import { Texto } from '../../ui/Texto';
import type { EnvioDaImagem } from './AbaDaPagina';

const LADO = 120;

/** O alto do "Post de texto": a foto, o nome e o @. Tudo opcional: sem eles saem a logo e o nome da consultoria. */
export function QuemAssina({ documento, marca, envio, baixar, aoMudar, aoEscolherFoto, aoSoltarFoto }: {
  documento: DocumentoDoPost;
  marca: MarcaDoPost;
  envio: EnvioDaImagem;
  baixar: (imagemId: string) => Promise<Blob>;
  aoMudar: (mudanca: Partial<AutorDoPost>) => void;
  aoEscolherFoto: () => void;
  aoSoltarFoto?: (arquivo: File) => void;
}) {
  const { cores } = useTema();
  const { nome, arroba, imagemId } = documento.autor;
  const comLogo = !!(marca.logoUrl || marca.logoEscuraUrl) && documento.tamanhoDaMarca !== 'SO_NOME';
  return (
    <View role="group" aria-label="Quem assina" style={estilos.grupo}>
      <View>
        <Texto variante="rotulo" cor={cores.texto}>Quem assina</Texto>
        <Texto variante="suave">{`Aparece no alto de todas as páginas. Sem foto, sai ${comLogo ? 'a logo' : 'a inicial do nome'}.`}</Texto>
      </View>
      <View style={estilos.linha}>
        <View style={estilos.foto}>
          <AreaDeFoto rotulo="Foto de quem assina" dica="Opcional" lado={LADO} carregando={envio.enviando} erro={envio.erro} aoTentarDeNovo={envio.tentarDeNovo}
            previa={imagemId ? <ImagemProtegida chave={imagemId} carregar={() => baixar(imagemId)} descricao="Foto de quem assina" tamanho={LADO} /> : null}
            aoEscolher={aoEscolherFoto} aoSoltarArquivo={aoSoltarFoto} aoRemover={() => aoMudar({ imagemId: null })} />
        </View>
        <View style={estilos.campos}>
          <Campo rotulo="Nome" rotuloAcessivel="Nome de quem assina" valor={nome} aoMudar={(novo) => aoMudar({ nome: novo })} maxLength={LIMITES_DO_POST.nomeDoAutor} ajuda={nome.trim() ? undefined : `Vazio, sai ${marca.nome || 'o nome da consultoria'}.`} />
          <Campo rotulo="@ do perfil" valor={arroba} aoMudar={(escrito) => aoMudar({ arroba: arrobaDe(escrito) })} autoCapitalize="none" autoCorrect={false} autoComplete="off" spellCheck={false} ajuda="O @ entra sozinho." />
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1.5) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  foto: { width: LADO },
  campos: { flexGrow: 1, flexShrink: 1, flexBasis: 150, minWidth: 0, gap: espaco(1.5) },
});
