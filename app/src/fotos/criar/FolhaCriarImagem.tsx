import { ChevronLeft, ChevronRight, CircleCheck, FolderHeart, Megaphone, ShieldCheck } from 'lucide-react-native';
import { useId, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';

import { urlDaApi } from '../../api/cliente';
import type { FotoDaLinha } from '../../api/tipos';
import { PreviaDaArte } from '../../arte/PreviaDaArte';
import { ALTURAS, FORMATOS_DA_ARTE, LARGURA_DA_ARTE, limparTexto, lugaresDasFotos, type FormatoDaArte } from '../../dominio/arte';
import {
  arteDaComparacao,
  comparacaoEmZip,
  indiceDoAntes,
  intervaloDas,
  nomeDaComparacao,
  problemaDoTitulo,
  rotuloDaData,
  sugestoesDeTitulo,
  type FormatoComparacao,
  type PedidoDeComparacao,
  type PosicaoDasFotos,
} from '../../dominio/comparacaoDeFotos';
import type { EscolhaDaImagem, RascunhoDaImagem } from '../../dominio/criarImagem';
import {
  ajustePadrao,
  ajustesDoPedido,
  ehPadrao,
  girarAjuste,
  limitarAjuste,
  textoDoZoom,
  ZOOM_MAXIMO,
  zoomEm,
  zoomMinimo,
  zoomPorPasso,
  type Enquadramento,
  type Geometria,
  type Tamanho,
} from '../../dominio/enquadramento';
import { dataParaTela } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_EDITOR, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Interruptor } from '../../ui/Campos';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { baixarComparacao } from '../baixarComparacao';
import { ControlesDoEnquadramento } from '../ControlesDoEnquadramento';
import { GuiasDoEnquadramento, QuadroAjustavel, useGuiasDoGesto, type EstadoDaFoto } from '../QuadroAjustavel';
import { AbaDasFotos } from './AbaDasFotos';
import { AbaDoTitulo } from './AbaDoTitulo';
import { MiniaturasDaFoto } from './MiniaturasDaFoto';

/** Também no relatório da ficha: a mesma autorização vale para as fotos dele. */
export const SEM_AUTORIZACAO = 'O aluno ainda não autorizou o uso das fotos para divulgação. Ele libera em Conta\u00a0› Privacidade\u00a0› Uso das suas fotos.';
const ACOMPANHAMENTO_NAO_VALE = 'Foto de acompanhamento não libera divulgação.';
const AVISO_DE_SAIDA = 'Ao baixar ou compartilhar, a imagem sai do app e quem receber pode guardá-la.';
const SOBRE_A_AUTORIZACAO = [
  { icone: Megaphone, texto: 'Vale só para divulgação da consultoria, em comparações de fotos.' },
  { icone: FolderHeart, texto: 'As fotos enviadas no acompanhamento não liberam divulgação sozinhas.' },
  { icone: ShieldCheck, texto: 'O aluno pode retirar a autorização na Conta. Depois disso, nenhuma imagem nova é gerada.' },
] as const;
const INSTRUCOES = 'Setas movem, mais e menos aproximam, colchetes giram, zero restaura.';

const NOMES: Record<FormatoDaArte, string> = { QUADRADO: 'Quadrado', FEED: 'Feed', STORIES: 'Stories' };
const MEDIDAS: Record<FormatoDaArte, string> = { QUADRADO: '1:1', FEED: 'vertical, 4:5', STORIES: '9:16' };

/** Largura útil do corpo a partir da qual prévia e controles ficam lado a lado (no celular, empilhados). */
const LARGURA_LADO_A_LADO = 640;
const LARGURA_CONTROLES = 360;
const VAO_DAS_COLUNAS = espaco(3);
/** O que a folha centralizada gasta além do corpo (cabeçalho, rodapé e respiros) e, no corpo, além da mesa (a dica e a linha da pose). */
const FORA_DO_CORPO = 222;
/** O motivo do botão bloqueado, embaixo dele. */
const ALTURA_DO_MOTIVO = 18;
const ALTURA_DA_DICA = 26;
const ALTURA_DA_NAVEGACAO = 52;
/** A aba mais alta (Título e marca) cabe aqui: trocar de aba não muda a altura da folha nem move a ação. */
const ALTURA_DO_CORPO = 640;
const LARGURA_DO_MOTIVO = 480;
const ALTURA_MINIMA_DA_MESA = 260;
const RESPIRO_DA_MESA = espaco(1.5);

type Aba = 'fotos' | 'titulo' | 'enquadrar';

interface Props {
  poses: readonly PosicaoDasFotos[];
  escolha: EscolhaDaImagem;
  rascunho: RascunhoDaImagem;
  aoMudar: (mudar: (atual: RascunhoDaImagem) => RascunhoDaImagem) => void;
  /** Tamanho natural de cada foto (ou erro), do `onLoad`: de quem abriu, para o pedido prender o ajuste certo ao reabrir. */
  estados: Record<string, EstadoDaFoto>;
  aoMudarEstados: (mudar: (atual: Record<string, EstadoDaFoto>) => Record<string, EstadoDaFoto>) => void;
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  gerar: (pedido: PedidoDeComparacao) => Promise<Blob>;
  autorizadoEm: string | null;
  aoFechar: () => void;
  aoRecarregar?: () => void;
}

/**
 * "Criar imagem" (P4): a imagem de divulgação das fotos do aluno. À esquerda (em cima, no celular) a prévia numa mesa de
 * tamanho fixo, sempre com o que o arquivo terá; ao lado, o formato e três abas: Fotos, Título e marca, Enquadrar. No rodapé, a
 * autorização do aluno com a finalidade, antes de baixar. O arquivo é montado no servidor, da mesma `Arte` da prévia.
 */
export function FolhaCriarImagem({ poses, escolha, rascunho: r, aoMudar, estados, aoMudarEstados, baixar, gerar, autorizadoEm, aoFechar, aoRecarregar }: Props) {
  const { cores, marca: corDoTema, preferencias, escolherPreferencia } = useTema();
  const { marca } = useSessao();
  const { avisar } = useAviso();
  const { width, height } = useWindowDimensions();
  // Mesmo corte da `Folha`: caixa centralizada a partir dele, folha de baixo no celular.
  const centralizada = width >= LARGURA_MENU_LATERAL;
  const instrucoesId = useId();
  const campoDoTitulo = useRef<TextInput>(null);
  const [larguraUtil, setLarguraUtil] = useState(0);
  const [aba, setAba] = useState<Aba>('fotos');
  const [indice, setIndice] = useState(0);
  const [fotoTocada, setFotoTocada] = useState<string | null>(null);
  const [logo, setLogo] = useState({ largura: 1, altura: 1 });
  const [conferirTitulo, setConferirTitulo] = useState(false);
  const [tituloRecusado, setTituloRecusado] = useState<string | null>(null);
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [recusado, setRecusado] = useState(false);
  const [anuncio, setAnuncio] = useState('');
  const guias = useGuiasDoGesto();

  const mudar = (mudanca: Partial<RascunhoDaImagem>) => aoMudar((atual) => ({ ...atual, ...mudanca }));
  const autorizado = !recusado && !!autorizadoEm;

  // A imagem à vista e o que vai nela.
  const { imagens } = escolha;
  const naTela = Math.min(indice, imagens.length - 1);
  const imagem = imagens[naTela];
  const intervalo = intervaloDas(imagem.fotos);
  const titulo = r.titulo ?? sugestoesDeTitulo(intervalo)[0] ?? '';
  const fonteDaMarca = marca?.fonteTitulo ?? 'PADRAO';
  const problema = r.moldura ? problemaDoTitulo(titulo, fonteDaMarca) : null;
  const temLogo = !!marca?.logoUrl;
  const comMarca = preferencias.logoNaComparacao && (temLogo || r.moldura !== null);
  const antes = indiceDoAntes(imagem.fotos);
  const arteNo = (formato: FormatoDaArte, fotos: readonly FotoDaLinha[]) => arteDaComparacao(formato, fotos.length, {
    moldura: r.moldura,
    titulo: (r.moldura && limparTexto(titulo)) || null,
    antes: r.etiquetas ? indiceDoAntes(fotos) : null,
    comMarca,
    logoLargura: temLogo ? logo.largura : 0,
    logoAltura: temLogo ? logo.altura : 0,
    nomeDaMarca: marca?.nome ?? '',
    corDaMarca: marca?.corPrimaria || corDoTema,
    fonteDaMarca,
  });
  const arte = arteNo(r.formato, imagem.fotos);
  const lugares = lugaresDasFotos(arte);
  const formatos = r.todosOsFormatos ? FORMATOS_DA_ARTE : [r.formato];
  const outros = formatos.filter((f) => f !== r.formato);

  // A mesa tem sempre o mesmo tamanho: trocar o formato ou a moldura não move os controles nem a ação.
  const ladoALado = larguraUtil >= LARGURA_LADO_A_LADO;
  const larguraDaMesa = ladoALado ? larguraUtil - VAO_DAS_COLUNAS - LARGURA_CONTROLES : larguraUtil;
  const alturaDoCorpo = Math.min(Math.round(height * 0.9) - FORA_DO_CORPO - (autorizado ? 0 : ALTURA_DO_MOTIVO), ALTURA_DO_CORPO);
  const alturaDaMesa = Math.max(ALTURA_MINIMA_DA_MESA, Math.min(larguraDaMesa, ladoALado
    ? alturaDoCorpo - ALTURA_DA_DICA - (imagens.length > 1 ? ALTURA_DA_NAVEGACAO : 0)
    : Math.round(height * 0.38)));
  const larguraDaPrevia = Math.floor(Math.min(
    larguraDaMesa - 2 * RESPIRO_DA_MESA,
    ((alturaDaMesa - 2 * RESPIRO_DA_MESA) * LARGURA_DA_ARTE) / ALTURAS[r.formato],
  ));

  // Enquadramento: a foto escolhida e os lugares dela em cada formato que vai sair (o ajuste vale em todos).
  const foto = imagem.fotos.find((f) => f.fotoId === fotoTocada) ?? imagem.fotos[0];
  const lugar = imagem.fotos.indexOf(foto);
  const estadoDaFoto = estados[foto.fotoId];
  const geometria: Geometria | null = estadoDaFoto && estadoDaFoto !== 'erro'
    ? { foto: estadoDaFoto, quadro: lugares[lugar], outrosQuadros: outros.map((f) => lugaresDasFotos(arteNo(f, imagem.fotos))[lugar]) }
    : null;
  const efetivo = geometria ? limitarAjuste(r.ajustes[foto.fotoId] ?? ajustePadrao(), geometria) : ajustePadrao();
  const minimo = geometria ? zoomMinimo(geometria.foto, efetivo.rotacao, [geometria.quadro, ...(geometria.outrosQuadros ?? [])]) : 1;

  const ajustar = (id: string, novo: Enquadramento, texto?: string) => {
    aoMudar((atual) => {
      const ajustes = { ...atual.ajustes };
      delete ajustes[id];
      return { ...atual, ajustes: ehPadrao(novo) ? ajustes : { ...ajustes, [id]: novo } };
    });
    setFotoTocada(id);
    // A grade aparece um instante a cada mudança (tecla, botão, deslizante) e some parada; restaurar não a liga.
    if (!ehPadrao(novo)) guias.pulsar();
    if (texto) {
      // O mesmo texto duas vezes seguidas ("Foto girada") não seria lido de novo: alterna um espaço no fim.
      setAnuncio((a) => (a === texto ? `${texto} ` : texto));
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
    }
  };
  const pelosControles = (conta: (e: Enquadramento, g: Geometria) => Enquadramento, texto?: (e: Enquadramento) => string) => {
    if (!geometria) return;
    const novo = conta(efetivo, geometria);
    ajustar(foto.fotoId, novo, texto?.(novo));
  };
  // Tocar numa foto da prévia abre os controles dela.
  const escolherNaPrevia = (id: string) => { setFotoTocada(id); setAba('enquadrar'); };

  const mostrarTitulo = () => {
    setAba('titulo');
    // O campo só existe depois de a aba abrir.
    requestAnimationFrame(() => campoDoTitulo.current?.focus());
  };

  const formatoPedido: FormatoComparacao = r.todosOsFormatos ? 'TODOS' : r.formato;
  const baixarImagem = async () => {
    if (problema) {
      setConferirTitulo(true);
      mostrarTitulo();
      return;
    }
    setBaixando(true);
    setErro(null);
    const tamanhos: Record<string, Tamanho> = {};
    for (const [id, estado] of Object.entries(estados)) if (estado !== 'erro') tamanhos[id] = estado;
    const ajustes = ajustesDoPedido(r.ajustes, imagens.flatMap((i) => i.fotos.map((f, n) => ({
      fotoId: f.fotoId, quadros: formatos.map((formato) => lugaresDasFotos(arteNo(formato, i.fotos))[n]),
    }))), tamanhos);
    const pedido: PedidoDeComparacao = {
      formato: formatoPedido,
      comLogo: comMarca,
      imagens: imagens.map((i) => ({ fotoIds: i.fotos.map((f) => f.fotoId) })),
      etiquetas: r.etiquetas,
      ...(ajustes.length ? { ajustes } : {}),
      ...(r.moldura ? { moldura: r.moldura, titulo: limparTexto(titulo) } : {}),
    };
    try {
      await baixarComparacao(await gerar(pedido), nomeDaComparacao(formatoPedido, imagens.length));
      setBaixando(false);
      if (Platform.OS === 'web') avisar(zip ? 'Imagens baixadas.' : 'Imagem baixada.', 'sucesso');
      aoFechar();
    } catch (e: unknown) {
      setBaixando(false);
      const doTitulo = errosPorCampo(e).titulo;
      if (codigoApi(e) === 'USO_DE_IMAGEM_NAO_AUTORIZADO') {
        setRecusado(true);
        aoRecarregar?.();
      } else if (doTitulo) {
        setTituloRecusado(doTitulo);
        mostrarTitulo();
      } else {
        setErro(e);
      }
    }
  };

  const zip = comparacaoEmZip(formatoPedido, imagens.length);
  const verbo = Platform.OS === 'web' ? 'Baixar' : 'Compartilhar';
  const total = imagens.length * formatos.length;
  const acao = (
    <Botao rotulo={zip ? `${verbo} ${total} imagens (.zip)` : `${verbo} imagem`} desabilitado={!autorizado} motivo={autorizado ? undefined : SEM_AUTORIZACAO}
      style={centralizada ? estilos.acao : undefined} carregando={baixando} aoTocar={() => { void baixarImagem(); }} />
  );
  // À esquerda da ação: o erro do "Baixar", a autorização com a finalidade e o aviso. Sem autorização, ela é o motivo do botão.
  const statusDoRodape = (
    <View style={estilos.rodape}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      {autorizado ? (
        <View style={estilos.status}>
          <CircleCheck size={16} color={cores.sucesso} strokeWidth={2.5} style={estilos.icone} />
          <Texto variante="suave" style={estilos.encolhe}>Autorizado pelo aluno em {dataParaTela(autorizadoEm)} para divulgação da consultoria</Texto>
          <DicaDeTexto rotulo="Sobre a autorização" texto={SOBRE_A_AUTORIZACAO.map((i) => i.texto).join(' ')} itens={SOBRE_A_AUTORIZACAO} />
        </View>
      ) : null}
      <Texto variante="pequeno">{autorizado ? AVISO_DE_SAIDA : ACOMPANHAMENTO_NAO_VALE}</Texto>
    </View>
  );

  const nomeDaPrevia = [
    `Prévia da imagem, ${NOMES[r.formato]}`,
    r.moldura && titulo ? `título “${titulo}”` : null,
    comMarca && !temLogo ? marca?.nome : null,
  ].filter(Boolean).join(', ');
  const dicaDoGesto = Platform.OS === 'web' && centralizada
    ? 'Arraste a foto para enquadrar; a roda do mouse aproxima.'
    : 'Arraste para os lados ou faça pinça para enquadrar.';

  return (
    <Folha visivel titulo="Criar imagem" aoFechar={aoFechar} largura={LARGURA_EDITOR} rodape={acao} statusDoRodape={statusDoRodape} telaCheiaNoCelular reservarBarra>
      <View style={[estilos.corpo, ladoALado && [estilos.ladoALado, { minHeight: alturaDoCorpo }]]} onLayout={(e) => setLarguraUtil(Math.floor(e.nativeEvent.layout.width))}>
        {larguraUtil > 0 ? (
          <View style={[estilos.previa, { width: larguraDaMesa }]}>
            {imagens.length > 1 ? (
              <View style={estilos.navegacao}>
                <IconeBotao Icone={ChevronLeft} rotulo="Pose anterior" desabilitado={naTela === 0} motivo="Já é a primeira." aoTocar={() => setIndice(naTela - 1)} />
                <Texto variante="rotulo" role="status" style={estilos.centro}>{imagem.rotulo}, {naTela + 1} de {imagens.length}</Texto>
                <IconeBotao Icone={ChevronRight} rotulo="Próxima pose" desabilitado={naTela === imagens.length - 1} motivo="Já é a última." aoTocar={() => setIndice(naTela + 1)} />
              </View>
            ) : null}
            <View testID="mesa-da-previa" style={[estilos.mesa, { height: alturaDaMesa, backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
              <View>
                <PreviaDaArte
                  arte={arte}
                  largura={larguraDaPrevia}
                  nome={nomeDaPrevia}
                  logoUrl={temLogo && marca?.logoUrl ? urlDaApi(marca.logoUrl) : null}
                  aoMedirLogo={(l, a) => setLogo((atual) => (atual.largura === l && atual.altura === a ? atual : { largura: l, altura: a }))}
                  foto={(i, estilo) => {
                    const f = imagem.fotos[i];
                    return (
                      <QuadroAjustavel
                        key={f.fotoId}
                        chave={`criar:${f.fotoId}`}
                        descricao={`${imagem.rotulo}, ${dataParaTela(f.data)}`}
                        rotuloDaData={rotuloDaData(imagem.fotos, f.data)}
                        carregar={() => baixar(f)}
                        estilo={estilo}
                        quadro={lugares[i]}
                        outrosQuadros={outros.map((formato) => lugaresDasFotos(arteNo(formato, imagem.fotos))[i])}
                        ajuste={r.ajustes[f.fotoId] ?? ajustePadrao()}
                        escolhida={f.fotoId === foto.fotoId && aba === 'enquadrar'}
                        marcarEscolhida
                        instrucoesId={instrucoesId}
                        aoAjustar={(e, texto) => ajustar(f.fotoId, e, texto)}
                        aoCarregar={(estado) => aoMudarEstados((atual) => (atual[f.fotoId] === estado ? atual : { ...atual, [f.fotoId]: estado }))}
                        aoEscolher={() => escolherNaPrevia(f.fotoId)}
                        aoAtivar={guias.aoAtivar}
                      />
                    );
                  }}
                />
                {guias.visiveis ? (
                  <View pointerEvents="none" style={[estilos.guias, { top: `${(lugares[0].y / arte.altura) * 100}%`, height: `${(lugares[0].altura / arte.altura) * 100}%` }]}>
                    <GuiasDoEnquadramento />
                  </View>
                ) : null}
              </View>
            </View>
            <Texto variante="pequeno" style={estilos.centro}>{dicaDoGesto}</Texto>
            {Platform.OS === 'web' ? <View nativeID={instrucoesId} style={estilos.soParaLeitor}><Texto variante="pequeno">{INSTRUCOES}</Texto></View> : null}
            <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite" aria-live="polite">{anuncio}</Texto>
          </View>
        ) : null}
        <View style={[estilos.controles, ladoALado && { width: LARGURA_CONTROLES }]}>
          <View style={estilos.formato}>
            <Escolha rotulo="Formato" valor={r.formato} aoMudar={(formato) => mudar({ formato })} distribuida="larguraToda" segmentosIguais
              opcoes={FORMATOS_DA_ARTE.map((f) => ({ valor: f, rotulo: NOMES[f] }))} />
            <Texto variante="pequeno">{NOMES[r.formato]} {MEDIDAS[r.formato]} · {LARGURA_DA_ARTE} × {ALTURAS[r.formato]} px</Texto>
            <Interruptor rotulo="Baixar os três formatos" valor={r.todosOsFormatos} aoMudar={(v) => mudar({ todosOsFormatos: v })} />
          </View>
          <Abas ativa={aba} aoMudar={setAba} vao={espaco(2)}
            abas={[{ valor: 'fotos', rotulo: 'Fotos' }, { valor: 'titulo', rotulo: 'Título e marca', ...(problema && conferirTitulo ? { problema: 'perigo' as const } : {}) }, { valor: 'enquadrar', rotulo: 'Enquadrar' }]}>
            {aba === 'fotos' ? <AbaDasFotos poses={poses} escolha={escolha} porPose={imagens.length > 1} aoMudar={mudar} /> : null}
            {aba === 'titulo' ? (
              <AbaDoTitulo moldura={r.moldura} titulo={titulo} erro={tituloRecusado ?? (conferirTitulo ? problema : null)} intervalo={intervalo}
                etiquetas={antes === null ? null : r.etiquetas} comMarca={comMarca} temLogo={temLogo} campoRef={campoDoTitulo}
                aoMudarMoldura={(moldura) => mudar({ moldura })}
                aoMudarTitulo={(t) => { setTituloRecusado(null); mudar({ titulo: t }); }}
                aoSairDoTitulo={() => setConferirTitulo(true)}
                aoMudarEtiquetas={(etiquetas) => mudar({ etiquetas })}
                aoMudarMarca={(logoNaComparacao) => escolherPreferencia({ logoNaComparacao })} />
            ) : null}
            {aba === 'enquadrar' ? (
              <View style={estilos.enquadrar}>
                <MiniaturasDaFoto opcoes={imagem.fotos.map((f) => ({ foto: f, rotulo: rotuloDaData(imagem.fotos, f.data) }))} escolhida={foto.fotoId}
                  baixar={baixar} aoEscolher={setFotoTocada} />
                <ControlesDoEnquadramento
                  zoom={efetivo.zoom}
                  minimo={minimo}
                  maximo={ZOOM_MAXIMO}
                  padrao={ehPadrao(efetivo)}
                  motivo={estadoDaFoto === 'erro' ? 'A foto não carregou.' : !geometria ? 'A foto ainda está carregando.' : undefined}
                  aoZoom={(z) => pelosControles((e, g) => zoomEm(e, g, z))}
                  aoPasso={(d) => pelosControles((e, g) => zoomPorPasso(e, g, d), (e) => `Zoom ${textoDoZoom(e.zoom)}`)}
                  aoGirar={(s) => pelosControles((e, g) => girarAjuste(e, g, s), () => 'Foto girada')}
                  aoRestaurar={() => pelosControles(() => ajustePadrao(), () => 'Enquadramento restaurado')}
                  aoMexer={guias.aoAtivar}
                />
              </View>
            ) : null}
          </Abas>
        </View>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  ladoALado: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DAS_COLUNAS },
  previa: { gap: espaco(1) },
  navegacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  mesa: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: RAIO_CONTROLE, overflow: 'hidden' },
  guias: { position: 'absolute', left: 0, right: 0 },
  centro: { textAlign: 'center', flexShrink: 1 },
  controles: { gap: espaco(2) },
  formato: { gap: espaco(1) },
  enquadrar: { gap: espaco(2) },
  rodape: { gap: espaco(0.5), flexShrink: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), flexShrink: 1 },
  encolhe: { flexShrink: 1 },
  icone: { flexShrink: 0 },
  acao: { maxWidth: LARGURA_DO_MOTIVO },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
