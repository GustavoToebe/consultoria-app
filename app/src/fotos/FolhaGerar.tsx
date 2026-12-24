import { Check, CircleCheck } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ErroApi, urlDaApi } from '../api/cliente';
import type { FotoDaLinha } from '../api/tipos';
import {
  ALTURA_FEED,
  ALTURA_STORIES,
  alturaDoFormato,
  comparacaoEmZip,
  formatoDaPrevia,
  LARGURA_IMAGEM,
  layoutDaImagem,
  nomeDaComparacao,
  rotuloDaData,
  type FormatoComparacao,
  type FormatoDaImagem,
  type ImagemDaComparacao,
  type PedidoDeComparacao,
} from '../dominio/comparacaoDeFotos';
import {
  ajustePadrao,
  ajustesDoPedido,
  ehPadrao,
  girarAjuste,
  limitarAjuste,
  zoomEm,
  zoomMinimo,
  zoomPorPasso,
  textoDoZoom,
  ZOOM_MAXIMO,
  type Enquadramento,
  type Geometria,
  type Tamanho,
} from '../dominio/enquadramento';
import { dataParaTela } from '../dominio/formatos';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, LARGURA_EDITOR, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Interruptor } from '../ui/Campos';
import { Escolha } from '../ui/Escolha';
import { MensagemErro } from '../ui/Estados';
import { Folha } from '../ui/Folha';
import { ImagemProtegida } from '../ui/ImagemProtegida';
import { coresDaEdicao } from '../ui/selecao';
import { Texto } from '../ui/Texto';
import { textoDoErro } from '../ui/erros';
import { baixarComparacao } from './baixarComparacao';
import { ControlesDoEnquadramento } from './ControlesDoEnquadramento';
import { PreviaDaImagem } from './PreviaDaImagem';
import { useGuiasDoGesto, type EstadoDaFoto } from './QuadroAjustavel';

/** Também no relatório da ficha: a mesma autorização vale para as fotos dele. */
export const AVISO_AUTORIZACAO = 'O aluno ainda não autorizou o uso das fotos. Ele autoriza em Conta › Uso das suas fotos.';
const AVISO_DE_SAIDA = 'Ao baixar ou compartilhar, a imagem sai do app e quem receber pode guardá-la.';

/** Largura útil do corpo a partir da qual prévia e controles ficam lado a lado (no celular, empilhados). */
const LARGURA_LADO_A_LADO = 640;
/** Coluna dos controles: no mínimo isto; na imagem única ela fica com o que a prévia não usa (sem vazio dos lados). */
const LARGURA_CONTROLES = 320;
const VAO_DAS_COLUNAS = espaco(3);
const VAO_DAS_PREVIAS = espaco(2);
/** O que a folha centralizada gasta além da prévia: cabeçalho, rodapé (status, aviso e ação), respiros, rótulo e dica. */
const FOLGA_DA_FOLHA = 250;
const ALTURA_MINIMA_PREVIA = 240;
/** No carrossel, cada prévia é menor para caberem duas por linha. */
const ALTURA_MAXIMA_CARROSSEL = 220;
const MINIATURA = 48;
const PROPORCAO_DA_FOTO = 3 / 4;
const NOME_DO_FORMATO: Record<FormatoDaImagem, string> = { STORIES: 'Stories', FEED: 'Feed retrato' };

interface Props {
  titulo: string;
  imagens: ImagemDaComparacao[];
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  gerar: (pedido: PedidoDeComparacao) => Promise<Blob>;
  autorizadoEm: string | null;
  ajustes: Record<string, Enquadramento>;
  aoMudarAjustes: (mudar: (atual: Record<string, Enquadramento>) => Record<string, Enquadramento>) => void;
  estados: Record<string, EstadoDaFoto>;
  aoMudarEstados: (mudar: (atual: Record<string, EstadoDaFoto>) => Record<string, EstadoDaFoto>) => void;
  aoFechar: () => void;
  aoRecarregar?: () => void;
}

/**
 * "Gerar imagem" e "Gerar carrossel" (P4): prévia à esquerda na altura da folha (em "Os dois", Stories e Feed lado a lado)
 * e, à direita, os controles em três grupos: Formato, Enquadramento (a foto a ajustar em miniaturas, zoom, girar,
 * restaurar) e Marca. Rodapé: a autorização e o aviso de saída à esquerda, "Baixar" à direita. O enquadramento é rascunho
 * de quem abriu (`ajustes`), preso aos quadros de cada formato pedido e enviado no pedido; o arquivo é montado no servidor.
 */
export function FolhaGerar({ titulo, imagens, baixar, gerar, autorizadoEm, ajustes, aoMudarAjustes, estados, aoMudarEstados, aoFechar, aoRecarregar }: Props) {
  const { cores, preferencias, escolherPreferencia } = useTema();
  const { marca } = useSessao();
  const { width, height } = useWindowDimensions();
  // Mesmo corte da `Folha`: caixa centralizada a partir dele, folha de baixo no celular.
  const centralizada = width >= LARGURA_MENU_LATERAL;
  const [larguraUtil, setLarguraUtil] = useState(0);
  const temLogo = !!marca?.logoUrl;
  const [formato, setFormato] = useState<FormatoComparacao>('STORIES');
  const [comLogo, setComLogo] = useState(preferencias.logoNaComparacao && temLogo);
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [recusado, setRecusado] = useState(false);
  const guias = useGuiasDoGesto();
  const autorizado = !recusado && !!autorizadoEm;
  const grupos = imagens.map((imagem) => ({ fotoIds: imagem.fotos.map((foto) => foto.fotoId) }));
  const zip = comparacaoEmZip(formato, grupos.length);
  const visual = formatoDaPrevia(formato);
  const varias = imagens.length > 1;
  const formatosPedidos: FormatoDaImagem[] = formato === 'AMBOS' ? ['STORIES', 'FEED'] : [formato];
  // Imagem única em "Os dois": as duas prévias; no carrossel, a do Stories (seriam até 12 prévias).
  const formatosNaPrevia: FormatoDaImagem[] = varias ? [visual] : formatosPedidos;

  // Medidas. Imagem única: a prévia tem a altura que a folha deixa e a largura que a proporção pede; a coluna dos
  // controles fica com o resto (nada de vazio ao lado da prévia). Carrossel: duas prévias por linha, cada vaga pela largura
  // do Feed (trocar o formato não mexe no arranjo), e os controles com a largura fixa.
  const ladoALado = larguraUtil >= LARGURA_LADO_A_LADO;
  const alturaDaJanela = centralizada ? Math.round(height * 0.9) - FOLGA_DA_FOLHA : Math.round(height * 0.5);
  const proporcoes = formatosNaPrevia.map((f) => LARGURA_IMAGEM / alturaDoFormato(f));
  let alturaPrevia: number;
  let larguraDaVaga: number | null = null;
  if (varias) {
    const area = ladoALado ? larguraUtil - VAO_DAS_COLUNAS - LARGURA_CONTROLES : larguraUtil;
    const vaga = Math.floor((area - VAO_DAS_PREVIAS) / 2) - 2;
    alturaPrevia = Math.max(1, Math.min(ALTURA_MAXIMA_CARROSSEL, Math.floor((vaga * ALTURA_FEED) / LARGURA_IMAGEM)));
    larguraDaVaga = Math.round((alturaPrevia * LARGURA_IMAGEM) / ALTURA_FEED) + 2;
  } else {
    const area = (ladoALado ? larguraUtil - VAO_DAS_COLUNAS - LARGURA_CONTROLES : larguraUtil)
      - VAO_DAS_PREVIAS * (proporcoes.length - 1) - 2 * proporcoes.length;
    const pelaLargura = Math.floor(area / proporcoes.reduce((a, b) => a + b, 0));
    alturaPrevia = Math.max(1, Math.min(Math.max(ALTURA_MINIMA_PREVIA, alturaDaJanela), pelaLargura));
  }
  // Lado a lado, o lugar da prévia tem sempre a altura do Stories (o mais alto): o Feed e "Os dois", quando a largura os
  // deixa mais baixos, sobram embaixo, nunca dos lados, e a folha não muda de altura (a ação do rodapé não anda).
  const alturaDoLugar = varias || !ladoALado ? null
    : Math.max(1, Math.min(Math.max(ALTURA_MINIMA_PREVIA, alturaDaJanela), Math.floor((larguraUtil - VAO_DAS_COLUNAS - LARGURA_CONTROLES - 2) * ALTURA_STORIES / LARGURA_IMAGEM)));
  const larguraNaPrevia = (f: FormatoDaImagem) => Math.max(1, Math.round((alturaPrevia * LARGURA_IMAGEM) / alturaDoFormato(f)));
  // Imagem única lado a lado: a coluna mede exatamente as prévias (a dica embaixo quebra linha em vez de alargá-la).
  const larguraDasPrevias = formatosNaPrevia.reduce((soma, f) => soma + larguraNaPrevia(f) + 2, 0) + VAO_DAS_PREVIAS * (formatosNaPrevia.length - 1);
  const logoUrl = comLogo && temLogo && marca?.logoUrl ? urlDaApi(marca.logoUrl) : null;

  // Enquadramento: a foto escolhida, o tamanho natural de cada uma (do `onLoad` da prévia) e os quadros em que ela sai
  // em cada formato pedido ("Os dois": o ajuste vale no Stories e no Feed).
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [anuncio, setAnuncio] = useState('');
  const tamanhos: Record<string, Tamanho> = {};
  for (const [id, estado] of Object.entries(estados)) if (estado !== 'erro') tamanhos[id] = estado;
  const opcoesDeFoto: { foto: FotoDaLinha; rotulo: string }[] = [];
  for (const imagem of imagens) {
    for (const foto of imagem.fotos) {
      if (opcoesDeFoto.some((o) => o.foto.fotoId === foto.fotoId)) continue;
      const data = rotuloDaData(imagem.fotos, foto.data);
      opcoesDeFoto.push({ foto, rotulo: varias ? `${imagem.rotulo} · ${data}` : data });
    }
  }
  const fotoId = opcoesDeFoto.find((o) => o.foto.fotoId === escolhida)?.foto.fotoId ?? opcoesDeFoto[0]?.foto.fotoId ?? null;
  const imagemDaFoto = imagens.find((imagem) => imagem.fotos.some((f) => f.fotoId === fotoId));
  const quadroNo = (f: FormatoDaImagem, n: number): Tamanho => layoutDaImagem(f, n, false).fotos[0];
  const estadoDaFoto = fotoId ? estados[fotoId] : undefined;
  const geometria: Geometria | null = imagemDaFoto && estadoDaFoto && estadoDaFoto !== 'erro'
    ? {
      foto: estadoDaFoto,
      quadro: quadroNo(visual, imagemDaFoto.fotos.length),
      outrosQuadros: formatosPedidos.filter((f) => f !== visual).map((f) => quadroNo(f, imagemDaFoto.fotos.length)),
    }
    : null;
  const efetivo = geometria && fotoId ? limitarAjuste(ajustes[fotoId] ?? ajustePadrao(), geometria) : ajustePadrao();
  const minimo = geometria ? zoomMinimo(geometria.foto, efetivo.rotacao, [geometria.quadro, ...(geometria.outrosQuadros ?? [])]) : 1;
  const motivoDaFoto = estadoDaFoto === 'erro' ? 'A foto não carregou.' : !geometria ? 'A foto ainda está carregando.' : undefined;

  const ajustar = (id: string, novo: Enquadramento, texto?: string) => {
    aoMudarAjustes((atual) => {
      const resto = { ...atual };
      delete resto[id];
      return ehPadrao(novo) ? resto : { ...resto, [id]: novo };
    });
    setEscolhida(id);
    // A grade aparece um instante a cada mudança (tecla, botão, deslizante) e some parada; restaurar não a liga.
    if (!ehPadrao(novo)) guias.pulsar();
    if (texto) {
      // O mesmo texto duas vezes seguidas ("Foto girada") não seria lido de novo: alterna um espaço no fim.
      setAnuncio((a) => (a === texto ? `${texto} ` : texto));
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
    }
  };
  const pelosControles = (mudar: (e: Enquadramento, g: Geometria) => Enquadramento, texto?: (e: Enquadramento) => string) => {
    if (!geometria || !fotoId) return;
    const novo = mudar(efetivo, geometria);
    ajustar(fotoId, novo, texto?.(novo));
  };
  const dicaDoGesto = Platform.OS === 'web' && centralizada
    ? 'Arraste para enquadrar; a roda do mouse aproxima.'
    : 'Arraste para os lados para enquadrar; faça pinça ou use − e +.';

  const mudarLogo = (ligada: boolean) => {
    if (!temLogo) return;
    setComLogo(ligada);
    escolherPreferencia({ logoNaComparacao: ligada });
  };

  const baixarImagem = () => {
    setBaixando(true);
    setErro(null);
    const doPedido = ajustesDoPedido(
      ajustes,
      imagens.flatMap((imagem) => imagem.fotos.map((foto) => ({ fotoId: foto.fotoId, quadros: formatosPedidos.map((f) => quadroNo(f, imagem.fotos.length)) }))),
      tamanhos,
    );
    const pedido: PedidoDeComparacao = { formato, comLogo: comLogo && temLogo, imagens: grupos, ...(doPedido.length ? { ajustes: doPedido } : {}) };
    gerar(pedido).then(
      async (blob) => {
        await baixarComparacao(blob, nomeDaComparacao(formato, grupos.length));
        setBaixando(false);
        aoFechar();
      },
      (e: unknown) => {
        setBaixando(false);
        if (e instanceof ErroApi && e.codigo === 'USO_DE_IMAGEM_NAO_AUTORIZADO') {
          setRecusado(true);
          aoRecarregar?.();
          return;
        }
        setErro(e);
      },
    );
  };

  const verbo = Platform.OS === 'web' ? 'Baixar' : 'Compartilhar';
  const rotuloBaixar = zip ? `${verbo} imagens (.zip)` : `${verbo} imagem`;
  const explicacaoDosDois = varias
    ? `Sai um .zip com ${imagens.length} imagens em cada pasta, Stories e Feed. A prévia mostra o Stories.`
    : 'Sai um .zip com duas imagens: o Stories na pasta Stories e o Feed retrato na pasta Feed.';

  // A autorização aparece uma vez só: autorizado, como status no rodapé; sem autorização, como o motivo do botão.
  const acao = (
    <Botao
      rotulo={rotuloBaixar}
      desabilitado={!autorizado || grupos.length === 0}
      motivo={autorizado ? undefined : AVISO_AUTORIZACAO}
      carregando={baixando}
      aoTocar={baixarImagem}
    />
  );
  // Rodapé à esquerda: o erro do "Baixar" (cresce para cima, a ação não sai do lugar), a autorização e, embaixo, o aviso.
  const statusDoRodape = (
    <View style={estilos.rodape}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      {autorizado ? (
        <View style={estilos.status}>
          <CircleCheck size={16} color={cores.sucesso} strokeWidth={2.5} />
          <Texto variante="suave" style={estilos.encolhe}>Aluno autorizou em {dataParaTela(autorizadoEm)}</Texto>
        </View>
      ) : null}
      <Texto variante="pequeno">{AVISO_DE_SAIDA}</Texto>
    </View>
  );

  const previaDe = (imagem: ImagemDaComparacao, f: FormatoDaImagem, dois: boolean) => (
    <PreviaDaImagem
      chave={`${imagem.chave}:${f}`}
      rotulo={imagem.rotulo}
      fotos={imagem.fotos}
      formato={f}
      largura={larguraNaPrevia(f)}
      altura={alturaPrevia}
      logoUrl={logoUrl}
      baixar={baixar}
      nome={dois ? `Prévia da imagem, ${NOME_DO_FORMATO[f]}` : undefined}
      enquadrar={{
        ajustes,
        outrosFormatos: formatosPedidos.filter((outro) => outro !== f),
        escolhida: fotoId,
        aoAjustar: ajustar,
        aoCarregar: (id, estado) => aoMudarEstados((atual) => (atual[id] === estado ? atual : { ...atual, [id]: estado })),
        aoEscolher: setEscolhida,
        guias: guias.visiveis,
        aoAtivar: guias.aoAtivar,
        sufixoDoNome: dois && f === 'FEED' ? 'no Feed retrato' : undefined,
      }}
    />
  );

  return (
    <Folha visivel titulo={titulo} aoFechar={aoFechar} largura={LARGURA_EDITOR} rodape={acao} statusDoRodape={statusDoRodape}>
      <View style={[estilos.gerar, ladoALado && estilos.gerarLadoALado]} onLayout={(e) => setLarguraUtil(Math.floor(e.nativeEvent.layout.width))}>
        {larguraUtil > 0 ? (
          <View style={[estilos.coluna, ladoALado && (varias ? estilos.previasDoCarrossel : { width: larguraDasPrevias })]}>
            <View style={[estilos.previas, !ladoALado && estilos.previasNoCentro]}>
              {varias ? imagens.map((imagem) => (
                <View key={imagem.chave} style={[estilos.vaga, { width: larguraDaVaga ?? undefined }]}>
                  <Texto variante="rotulo" style={estilos.centro}>{imagem.rotulo}</Texto>
                  {previaDe(imagem, visual, false)}
                </View>
              )) : imagens.slice(0, 1).flatMap((imagem) => formatosNaPrevia.map((f) => (
                <View key={f} style={estilos.vaga}>
                  <Texto variante="rotulo" style={estilos.centro}>{formatosNaPrevia.length > 1 ? NOME_DO_FORMATO[f] : imagem.rotulo}</Texto>
                  <View style={alturaDoLugar ? { height: alturaDoLugar + 2 } : undefined}>{previaDe(imagem, f, formatosNaPrevia.length > 1)}</View>
                </View>
              )))}
            </View>
            {fotoId ? <Texto variante="pequeno" style={!ladoALado ? estilos.centro : undefined}>{dicaDoGesto}</Texto> : null}
          </View>
        ) : null}
        <View style={[estilos.controles, ladoALado && (varias ? { width: LARGURA_CONTROLES } : estilos.controlesQueCrescem)]}>
          <Grupo titulo="Formato">
            <Escolha
              descricao="Formato"
              valor={formato}
              aoMudar={setFormato}
              distribuida
              opcoes={[
                { valor: 'STORIES', rotulo: 'Stories' },
                { valor: 'FEED', rotulo: 'Feed retrato' },
                { valor: 'AMBOS', rotulo: 'Os dois' },
              ]}
            />
            {/* Lado a lado, o espaço da explicação fica reservado (invisível): trocar o formato não desce os grupos de baixo. */}
            {formato === 'AMBOS' ? <Texto variante="pequeno">{explicacaoDosDois}</Texto> : null}
            {formato !== 'AMBOS' && ladoALado ? <Texto variante="pequeno" aria-hidden style={estilos.reservado}>{explicacaoDosDois}</Texto> : null}
          </Grupo>
          {fotoId ? (
            <Grupo titulo="Enquadramento">
              <MiniaturasDaFoto
                opcoes={opcoesDeFoto}
                escolhida={fotoId}
                baixar={baixar}
                aoEscolher={setEscolhida}
              />
              <ControlesDoEnquadramento
                zoom={efetivo.zoom}
                minimo={minimo}
                maximo={ZOOM_MAXIMO}
                padrao={ehPadrao(efetivo)}
                motivo={motivoDaFoto}
                aoZoom={(z) => pelosControles((e, g) => zoomEm(e, g, z))}
                aoPasso={(d) => pelosControles((e, g) => zoomPorPasso(e, g, d), (e) => `Zoom ${textoDoZoom(e.zoom)}`)}
                aoGirar={(s) => pelosControles((e, g) => girarAjuste(e, g, s), () => 'Foto girada')}
                aoRestaurar={() => pelosControles(() => ajustePadrao(), () => 'Enquadramento restaurado')}
                aoMexer={guias.aoAtivar}
              />
              <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite" aria-live="polite">{anuncio}</Texto>
            </Grupo>
          ) : null}
          <Grupo titulo="Marca">
            {/* O `Interruptor` estica o rótulo até a borda; numa caixa do tamanho do conteúdo o switch fica junto dele. */}
            <View style={estilos.junto}>
              <Interruptor
                rotulo="Com a logo da consultoria"
                valor={comLogo && temLogo}
                aoMudar={mudarLogo}
                ajuda={temLogo ? undefined : 'A consultoria não tem logo.'}
              />
            </View>
          </Grupo>
        </View>
      </View>
    </Folha>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View style={estilos.grupo}>
      <Texto variante="secao" nivel={3}>{titulo}</Texto>
      {children}
    </View>
  );
}

/**
 * Qual foto os controles ajustam: miniatura com a data, a escolhida com a moldura de "em edição" (cor de ação e ✓), como a
 * borda dela na prévia. Grupo de rádio (APG): Tab entra na escolhida, as setas trocam.
 */
function MiniaturasDaFoto({ opcoes, escolhida, baixar, aoEscolher }: {
  opcoes: { foto: FotoDaLinha; rotulo: string }[];
  escolhida: string;
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  aoEscolher: (fotoId: string) => void;
}) {
  const { cores } = useTema();
  const edicao = coresDaEdicao(cores);
  const nos = useRef<Record<string, HTMLElement | null>>({});
  const teclar = (indice: number) => (ev: { key: string; preventDefault: () => void }) => {
    const passo = ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? -1 : 0;
    if (!passo) return;
    ev.preventDefault();
    const proxima = opcoes[(indice + passo + opcoes.length) % opcoes.length].foto.fotoId;
    aoEscolher(proxima);
    nos.current[proxima]?.focus?.();
  };
  return (
    <View role="radiogroup" accessibilityRole="radiogroup" accessibilityLabel="Foto a ajustar" style={estilos.miniaturas}>
      {opcoes.map(({ foto, rotulo }, indice) => {
        const marcada = foto.fotoId === escolhida;
        return (
          <Pressable
            key={foto.fotoId}
            ref={(no) => { nos.current[foto.fotoId] = no as unknown as HTMLElement | null; }}
            role="radio"
            accessibilityRole="radio"
            accessibilityLabel={rotulo}
            accessibilityState={{ checked: marcada }}
            aria-checked={marcada}
            onPress={() => aoEscolher(foto.fotoId)}
            {...(Platform.OS === 'web' ? { tabIndex: marcada ? 0 : -1, onKeyDown: teclar(indice) } : {})}
            style={[estilos.miniatura, marcada
              ? { borderColor: edicao.borda, backgroundColor: edicao.fundo, boxShadow: edicao.halo }
              : { borderColor: cores.divisor, backgroundColor: cores.superficie }]}>
            <View aria-hidden importantForAccessibility="no-hide-descendants">
              <ImagemProtegida chave={`miniatura:${foto.fotoId}`} carregar={() => baixar(foto)} descricao={rotulo}
                tamanho={MINIATURA} altura={Math.round(MINIATURA / PROPORCAO_DA_FOTO)} dentroDeBotao />
            </View>
            <View style={estilos.legenda}>
              {marcada ? <Check size={14} color={cores.acao} strokeWidth={2.5} /> : null}
              <Texto variante="pequeno" cor={marcada ? cores.texto : undefined} numberOfLines={1}>{rotulo}</Texto>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  gerar: { gap: espaco(3) },
  gerarLadoALado: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DAS_COLUNAS },
  coluna: { gap: espaco(1) },
  previasDoCarrossel: { flex: 1, minWidth: 0 },
  previas: { flexDirection: 'row', flexWrap: 'wrap', gap: VAO_DAS_PREVIAS },
  previasNoCentro: { justifyContent: 'center' },
  vaga: { alignItems: 'center', gap: espaco(1) },
  centro: { textAlign: 'center' },
  controles: { gap: espaco(3) },
  controlesQueCrescem: { flex: 1, minWidth: LARGURA_CONTROLES },
  grupo: { gap: espaco(1) },
  junto: { alignSelf: 'flex-start', maxWidth: '100%' },
  rodape: { gap: espaco(0.5), flexShrink: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), flexShrink: 1 },
  encolhe: { flexShrink: 1 },
  miniaturas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  miniatura: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(0.5), gap: espaco(0.5), alignItems: 'center', minWidth: 64 },
  legenda: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  reservado: { opacity: 0 },
});
