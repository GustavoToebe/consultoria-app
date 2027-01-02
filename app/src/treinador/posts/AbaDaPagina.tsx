import { StyleSheet, View } from 'react-native';

import type { ColunaDaPagina, DocumentoDoPost, FocoDaImagem, PaginaDoPost, PosicaoDoTexto, TipoDePagina } from '../../api/posts';
import { CAMPOS_DO_TIPO, colunasDaPagina, limiteDosItens, LIMITES_DO_POST, posicoesDoTexto, textoDoProblema, TIPOS_DE_PAGINA, type ProblemaDaPagina } from '../../dominio/post';
import { comItens, temTextoDeAluno } from '../../dominio/feedbackEmPost';
import { quantosNumeros } from '../../dominio/geracaoDoPost';
import { espaco } from '../../tema/tokens';
import { AreaDeFoto } from '../../ui/AreaDeFoto';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Alerta } from '../../ui/Estados';
import { ImagemProtegida } from '../../ui/ImagemProtegida';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Texto } from '../../ui/Texto';
import { ItensDaPagina } from './ItensDaPagina';

const FOCOS: { valor: FocoDaImagem; rotulo: string }[] = [
  { valor: 'CENTRO', rotulo: 'Meio' }, { valor: 'CIMA', rotulo: 'Parte de cima' }, { valor: 'BAIXO', rotulo: 'Parte de baixo' },
  { valor: 'ESQUERDA', rotulo: 'Lado esquerdo' }, { valor: 'DIREITA', rotulo: 'Lado direito' },
];
const POSICOES: Record<PosicaoDoTexto, string> = { TOPO: 'Em cima', MEIO: 'No meio', BASE: 'Embaixo' };
/** Os campos que mudam de nome com o tipo da página. */
const ROTULOS: Partial<Record<TipoDePagina, { titulo?: string; texto: string; ajuda?: string }>> = {
  FRASE: { titulo: 'Frase', texto: 'Quem disse', ajuda: 'Opcional. Sai embaixo da frase.' },
  CHAMADA_FINAL: { texto: 'O que a pessoa faz agora', ajuda: 'Um convite só, curto. Sai em destaque.' },
};
/** O que a arte escreve quando a coluna do Mito x Realidade não tem título. */
export const COLUNAS_DO_MITO = ['Mito', 'Realidade'];
const LADO = 160;

export interface EnvioDaImagem { enviando: boolean; erro: string | null; tentarDeNovo?: () => void }

/** O que muda só na página aberta: tipo, textos, fundo, imagem e texto alternativo. */
export function AbaDaPagina({ documento, indice, problemas, numeros, envio, alternativoAberto, baixar, aoMudar, aoAbrirAlternativo, aoEscolherImagem, aoSoltarImagem }: {
  documento: DocumentoDoPost;
  indice: number;
  /** Vazio até a pessoa mexer nesta página ou tentar baixar. */
  problemas: readonly ProblemaDaPagina[];
  /** Os números sem fonte que o Over escreveu nesta página, já em frase. */
  numeros: readonly string[];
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
  const { imagemId, tipo } = pagina;
  const campos = CAMPOS_DO_TIPO[tipo];
  const rotulos = ROTULOS[tipo];
  const posicoes = posicoesDoTexto(documento, pagina);
  return (
    <View style={estilos.bloco}>
      {numeros.length ? <Alerta tom="perigo" titulo={quantosNumeros(numeros.length)} texto={numeros.join('\n')} /> : null}
      {problemas.length ? <Alerta tom="atencao" titulo={`Confira a página ${indice + 1}`} texto={problemas.map(textoDoProblema).join('\n')} /> : null}
      <EscolhaSuspensa rotulo="Tipo da página" semBusca valor={tipo} opcoes={TIPOS_DE_PAGINA} aoMudar={(novo) => aoMudar({ tipo: novo })} />
      {temTextoDeAluno(pagina) ? <Texto variante="suave">Texto de aluno. Você pode encurtar, sem mudar o sentido. O app confere a autorização ao salvar e ao baixar.</Texto>
        : tipo === 'FEEDBACKS' ? <Alerta tom="atencao" titulo="Peça autorização ao aluno" texto="O app só confere o que vem da atualização, pelo botão Usar em um post. Para o que você digitar ou colar aqui, peça antes ao aluno. Tire nome, saúde, peso e medida." /> : null}
      <Campo rotulo={rotulos?.titulo ?? 'Título da página'} valor={pagina.titulo} aoMudar={(titulo) => aoMudar({ titulo })} maxLength={LIMITES_DO_POST.tituloDaPagina} linhas={2} />
      {campos.includes('texto') ? (
        <Campo rotulo={rotulos?.texto ?? 'Texto da página'} valor={pagina.texto} aoMudar={(texto) => aoMudar({ texto })} maxLength={LIMITES_DO_POST.textoDaPagina} linhas={rotulos ? 2 : 4}
          ajuda={rotulos?.ajuda ?? `${pagina.texto.length} de ${LIMITES_DO_POST.textoDaPagina}. Texto curto sai maior na imagem.`} />
      ) : null}
      {campos.includes('itens') ? (
        <ItensDaPagina rotulo={tipo === 'FEEDBACKS' ? 'Feedbacks' : 'Itens da lista'} itens={pagina.itens} maximo={limiteDosItens(tipo).quantos} tamanho={limiteDosItens(tipo).tamanho}
          linhasPorItem={tipo === 'FEEDBACKS' ? 3 : undefined} aoMudar={(itens, removido) => aoMudar(comItens(pagina, itens, removido))} />
      ) : null}
      {campos.includes('colunas') ? <Colunas pagina={pagina} aoMudar={(colunas) => aoMudar({ colunas })} /> : null}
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
      <Escolha rotulo="Posição do texto" distribuida="larguraToda" valor={posicoes.atual} aoMudar={(posicao) => aoMudar({ posicao })}
        opcoes={posicoes.opcoes.map((valor) => ({ valor, rotulo: POSICOES[valor] }))} />
      <SecaoRecolhivel titulo="Texto alternativo" resumo={pagina.textoAlternativo.trim() || 'Vazio'} aberta={alternativoAberto} aoMudar={aoAbrirAlternativo}>
        <Campo rotulo="Texto alternativo da página" rotuloOculto valor={pagina.textoAlternativo} aoMudar={(textoAlternativo) => aoMudar({ textoAlternativo })} linhas={3} maxLength={LIMITES_DO_POST.textoAlternativo}
          ajuda="Descreve a imagem para quem usa leitor de tela. Cole na rede social ao publicar." />
      </SecaoRecolhivel>
    </View>
  );
}

/** Os dois lados, um embaixo do outro: o título é opcional no Mito x Realidade, que já traz os nomes. */
function Colunas({ pagina, aoMudar }: { pagina: PaginaDoPost; aoMudar: (colunas: ColunaDaPagina[]) => void }) {
  const colunas = colunasDaPagina(pagina);
  const mudar = (i: number, mudanca: Partial<ColunaDaPagina>) => aoMudar(colunas.map((c, j) => (j === i ? { ...c, ...mudanca } : c)));
  return colunas.map((coluna, i) => {
    const padrao = pagina.tipo === 'MITO_REALIDADE' ? COLUNAS_DO_MITO[i] : '';
    const lado = i === 0 ? 'primeira' : 'segunda';
    return (
      <View key={lado} style={estilos.coluna}>
        <Campo rotulo={`Título da ${lado} coluna`} valor={coluna.titulo} aoMudar={(titulo) => mudar(i, { titulo })} maxLength={LIMITES_DO_POST.tituloDaColuna}
          ajuda={padrao && !coluna.titulo.trim() ? `Vazio, sai “${padrao}”.` : undefined} />
        <ItensDaPagina rotulo={`Itens da ${lado} coluna`} itens={coluna.itens} maximo={LIMITES_DO_POST.itensDaColuna} tamanho={LIMITES_DO_POST.itemDaColuna} aoMudar={(itens) => mudar(i, { itens })} />
      </View>
    );
  });
}

const estilos = StyleSheet.create({ bloco: { gap: espaco(2.5) }, coluna: { gap: espaco(1.5) } });
