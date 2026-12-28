import { StyleSheet, View } from 'react-native';

import type { DocumentoDoPost, FocoDaImagem, PaginaDoPost } from '../../api/posts';
import { LIMITES_DO_POST, textoDoProblema, type ProblemaDaPagina } from '../../dominio/post';
import { espaco } from '../../tema/tokens';
import { AreaDeFoto } from '../../ui/AreaDeFoto';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Alerta } from '../../ui/Estados';
import { ImagemProtegida } from '../../ui/ImagemProtegida';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';

const FOCOS: { valor: FocoDaImagem; rotulo: string }[] = [
  { valor: 'CENTRO', rotulo: 'Meio' }, { valor: 'CIMA', rotulo: 'Parte de cima' }, { valor: 'BAIXO', rotulo: 'Parte de baixo' },
  { valor: 'ESQUERDA', rotulo: 'Lado esquerdo' }, { valor: 'DIREITA', rotulo: 'Lado direito' },
];
const LADO = 160;

export interface EnvioDaImagem { enviando: boolean; erro: string | null; tentarDeNovo?: () => void }

/** O que muda só na página aberta: texto, fundo, imagem e texto alternativo. */
export function AbaDaPagina({ documento, indice, problemas, envio, alternativoAberto, baixar, aoMudar, aoAbrirAlternativo, aoEscolherImagem, aoSoltarImagem }: {
  documento: DocumentoDoPost;
  indice: number;
  /** Vazio até a pessoa mexer nesta página ou tentar baixar. */
  problemas: readonly ProblemaDaPagina[];
  envio: EnvioDaImagem;
  baixar: (imagemId: string) => Promise<Blob>;
  aoMudar: (mudanca: Partial<PaginaDoPost>) => void;
  /** Fica como a pessoa deixou ao passar de uma página para outra. */
  alternativoAberto: boolean;
  aoAbrirAlternativo: (aberto: boolean) => void;
  aoEscolherImagem: () => void;
  aoSoltarImagem?: (arquivo: File) => void;
}) {
  const pagina = documento.paginas[indice];
  const { imagemId } = pagina;
  return (
    <View style={estilos.bloco}>
      {problemas.length ? <Alerta tom="atencao" titulo={`Confira a página ${indice + 1}`} texto={problemas.map(textoDoProblema).join('\n')} /> : null}
      <Campo rotulo="Título da página" valor={pagina.titulo} aoMudar={(titulo) => aoMudar({ titulo })} maxLength={LIMITES_DO_POST.tituloDaPagina} linhas={2} />
      <Campo rotulo="Texto da página" valor={pagina.texto} aoMudar={(texto) => aoMudar({ texto })} maxLength={LIMITES_DO_POST.textoDaPagina} linhas={4}
        ajuda={`${pagina.texto.length} de ${LIMITES_DO_POST.textoDaPagina}. Texto curto sai maior na imagem.`} />
      <Escolha rotulo="Fundo" distribuida="larguraToda" valor={pagina.fundo} aoMudar={(fundo) => aoMudar({ fundo })}
        opcoes={[{ valor: 'LISO', rotulo: 'Liso' }, { valor: 'DESTAQUE', rotulo: 'Destaque' }, { valor: 'IMAGEM', rotulo: 'Imagem' }]} />
      {pagina.fundo === 'IMAGEM' ? (
        <>
          <AreaDeFoto rotulo="Imagem da página" dica="Use só fotos que você tem autorização para publicar." lado={LADO} carregando={envio.enviando} erro={envio.erro}
            previa={imagemId ? <ImagemProtegida chave={imagemId} carregar={() => baixar(imagemId)} descricao={pagina.textoAlternativo || 'Imagem da página'} tamanho={LADO} /> : null}
            aoEscolher={aoEscolherImagem} aoSoltarArquivo={aoSoltarImagem} aoTentarDeNovo={envio.tentarDeNovo} aoRemover={() => aoMudar({ imagemId: null })} />
          {imagemId ? <EscolhaSuspensa rotulo="Parte da imagem que aparece" semBusca valor={pagina.foco} opcoes={FOCOS} aoMudar={(foco) => aoMudar({ foco })} /> : null}
        </>
      ) : null}
      <Escolha rotulo="Posição do texto" distribuida="larguraToda" valor={pagina.posicao} aoMudar={(posicao) => aoMudar({ posicao })}
        opcoes={[{ valor: 'TOPO', rotulo: 'Em cima' }, { valor: 'MEIO', rotulo: 'No meio' }, { valor: 'BASE', rotulo: 'Embaixo' }]} />
      <SecaoRecolhivel titulo="Texto alternativo" resumo={pagina.textoAlternativo.trim() || 'Vazio'} aberta={alternativoAberto} aoMudar={aoAbrirAlternativo}>
        <Campo rotulo="Texto alternativo da página" rotuloOculto valor={pagina.textoAlternativo} aoMudar={(textoAlternativo) => aoMudar({ textoAlternativo })} linhas={3} maxLength={LIMITES_DO_POST.textoAlternativo}
          ajuda="Descreve a imagem para quem usa leitor de tela. Cole na rede social ao publicar." />
      </SecaoRecolhivel>
    </View>
  );
}

const estilos = StyleSheet.create({ bloco: { gap: espaco(2.5) } });
