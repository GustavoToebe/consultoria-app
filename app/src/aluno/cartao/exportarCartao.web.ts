import type Svg from 'react-native-svg';

import { blobParaBase64, salvarArquivoComoDesktop } from '../../desktop/arquivosDesktop';
import { ehDesktop } from '../../plataforma/ambiente';
import { ErroDoCartao } from './erroDoCartao';
import { fontesDoSvg } from './estilos/carregarEstilo.web';
import { ID_DO_CARTAO } from '../CartaoDoTreino';

export type ModoDeSaida = 'stories' | 'compartilhar' | 'baixar';

export interface Dimensoes {
  largura: number;
  altura: number;
}

/** Outro cartão que sai pelo mesmo caminho (a patente nova): o `id` de quem o envolve e o título do compartilhar. */
export interface OutroCartao { id: string; titulo: string }

export const SEM_PERMISSAO_DA_GALERIA = '';
export const SALVE_PELO_COMPARTILHAR = '';

/**
 * Web: "Baixar" sempre; Stories e "Mais" só onde o navegador compartilha arquivo (celular, em geral). Recurso que não
 * existe não aparece (AGENTS): no PC sem compartilhar, os dois botões somem.
 */
export function modosDeSaida(): ModoDeSaida[] {
  try {
    const teste = new File([''], 'teste.png', { type: 'image/png' });
    return typeof navigator !== 'undefined' && navigator.canShare?.({ files: [teste] }) ? ['stories', 'compartilhar', 'baixar'] : ['baixar'];
  } catch {
    return ['baixar'];
  }
}

/**
 * Web: o `<svg>` da prévia (dentro de `ID_DO_CARTAO`) é serializado e desenhado num canvas na proporção escolhida, que
 * vira PNG. Tudo na página (a CSP só deixa `connect-src 'self'`): a imagem do SVG é um `data:` em `<img>`,
 * que a CSP permite em `img-src`. A logo e a foto já estão dentro do SVG como data URI (SVG como imagem não carrega
 * endereço externo nem `blob:`). As fontes dos estilos vão dentro dele (o SVG como imagem não usa as da página); o resto é a do sistema.
 */
const SEM_IMAGEM = 'Este navegador não conseguiu gerar a imagem. Feche outras abas e tente de novo.';

/** O Safari sem memória para o canvas não dá erro: não desenha nada e devolve um PNG todo transparente. Até o fundo transparente tem texto. */
function emBranco(canvas: HTMLCanvasElement): boolean {
  const amostra = document.createElement('canvas');
  [amostra.width, amostra.height] = [Math.round(canvas.width / 10), Math.round(canvas.height / 10)];
  const contexto = amostra.getContext('2d');
  if (!contexto) return true;
  contexto.drawImage(canvas, 0, 0, amostra.width, amostra.height);
  return !contexto.getImageData(0, 0, amostra.width, amostra.height).data.some((v, i) => i % 4 === 3 && v > 0);
}

async function gerarPng(d: Dimensoes, id = ID_DO_CARTAO): Promise<Blob> {
  const svg = document.getElementById(id)?.querySelector('svg');
  if (!svg) throw new ErroDoCartao('O cartão ainda não está pronto.');
  const copia = svg.cloneNode(true) as SVGSVGElement;
  copia.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copia.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  copia.setAttribute('width', String(d.largura));
  copia.setAttribute('height', String(d.altura));
  copia.removeAttribute('style');
  const faces = await fontesDoSvg(svg);
  if (faces) copia.prepend(Object.assign(document.createElementNS('http://www.w3.org/2000/svg', 'style'), { textContent: faces }));
  const xml = new XMLSerializer().serializeToString(copia);
  const imagem = new Image();
  imagem.width = d.largura;
  imagem.height = d.altura;
  imagem.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  await imagem.decode();
  const canvas = document.createElement('canvas');
  canvas.width = d.largura;
  canvas.height = d.altura;
  const contexto = canvas.getContext('2d');
  if (!contexto) throw new ErroDoCartao(SEM_IMAGEM);
  contexto.drawImage(imagem, 0, 0, d.largura, d.altura);
  const blob = emBranco(canvas) ? null : await new Promise<Blob | null>((resolver) => canvas.toBlob(resolver, 'image/png'));
  // Solta a memória já: o Safari soma os canvas até a próxima limpeza.
  canvas.width = canvas.height = 0;
  if (!blob?.size) throw new ErroDoCartao(SEM_IMAGEM);
  return blob;
}

/** O mesmo PNG do "Baixar", como `data:` (sem `fetch`: o `FileReader` lê o Blob na página). */
export async function pngDoCartao(_svg: Svg | null, d: Dimensoes): Promise<string> {
  const blob = await gerarPng(d);
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => (typeof leitor.result === 'string' ? resolver(leitor.result) : rejeitar(new ErroDoCartao('Não foi possível ler o cartão.')));
    leitor.onerror = () => rejeitar(new ErroDoCartao('Não foi possível ler o cartão.'));
    leitor.readAsDataURL(blob);
  });
}

export async function exportarCartao(_svg: Svg | null, nome: string, modo: ModoDeSaida, d: Dimensoes, outro?: OutroCartao): Promise<string | null> {
  const blob = await gerarPng(d, outro?.id);
  if (modo !== 'baixar') {
    const arquivo = new File([blob], nome, { type: 'image/png' });
    try {
      // shortcut: sem App ID da Meta, o Stories usa o compartilhar do sistema; trocar quando houver o App ID.
      await navigator.share({ files: [arquivo], title: outro?.titulo ?? 'Treino concluído' });
    } catch (erro) {
      // Fechar o compartilhar não é erro.
      if (erro instanceof DOMException && erro.name === 'AbortError') return null;
      // A imagem existe: o navegador é que recusou (o Safari, quando ela demora demais depois do toque).
      throw new ErroDoCartao('O navegador não abriu o compartilhar. Toque de novo ou use "Baixar imagem".');
    }
    return null;
  }
  if (ehDesktop()) {
    try {
      const conteudoBase64 = await blobParaBase64(blob);
      const resultado = await salvarArquivoComoDesktop({
        nomePadrao: 'overtraining-cartao.png',
        extensao: 'png',
        conteudoBase64,
      });
      if (resultado.salvo) {
        return 'Imagem salva.';
      }
      if (resultado.cancelado) {
        return null;
      }
    } catch {
      // Fallback transparente para o download web quando o comando nativo não estiver disponível.
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  document.body.append(link);
  link.click();
  link.remove();
  // shortcut: solta a URL depois de 60 s (na hora, o Safari baixa um arquivo vazio), trocar se um navegador demorar mais que isso.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'Imagem baixada.';
}
