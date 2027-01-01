import { Image } from 'expo-image';
import { ChevronLeft, ChevronRight, CircleCheck, FolderHeart, Megaphone, ShieldCheck } from 'lucide-react-native';
import { useId, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';

import { urlDaApi } from '../../api/cliente';
import type { FotoDaLinha } from '../../api/tipos';
import { PreviaDaArte } from '../../arte/PreviaDaArte';
import { limitesJuntas, moverJuntas, type Marcas } from '../../dominio/alinhamento';
import { ALTURAS, FORMATOS_DA_ARTE, LARGURA_DA_ARTE, limparTexto, lugaresDasFotos, type FormatoDaArte } from '../../dominio/arte';
import {
  arteDaComparacao,
  comparacaoEmZip,
  indiceDoAntes,
  intervaloDas,
  logoDaComparacao,
  nomeDaComparacao,
  problemaDoTitulo,
  proporcaoDoQuadro,
  rotuloDaData,
  sugestoesDeTitulo,
  type FormatoComparacao,
  type ImagemDaComparacao,
  type MolduraDaImagem,
  type PedidoDeComparacao,
  type PosicaoDasFotos,
} from '../../dominio/comparacaoDeFotos';
import {
  alinharImagem,
  comAjuste,
  escolhaDoRascunho,
  fotoInteiraDa,
  fotosAMarcar,
  realinharImagem,
  restaurarFotos,
  verFotoInteira,
  type EscolhaDaImagem,
  type RascunhoDaImagem,
} from '../../dominio/criarImagem';
import {
  ajustePadrao,
  ajustesDoPedido,
  fotoGirada,
  girar,
  girarAjuste,
  limitarAjuste,
  textoDoZoom,
  type Enquadramento,
  type Sentido,
  type Tamanho,
} from '../../dominio/enquadramento';
import { dataParaTela } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { useEnderecoDoBlob } from '../../ui/ImagemProtegida';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { baixarComparacao } from '../baixarComparacao';
import { GuiasDoEnquadramento, QuadroAjustavel, useGuiasDoGesto, type EstadoDaFoto, type Movimento } from '../QuadroAjustavel';
import { AbaDasFotos } from './AbaDasFotos';
import { AbaDeAjustar, type FotoDaVez } from './AbaDeAjustar';
import { AbaDoModelo, NOMES_DOS_FORMATOS } from './AbaDoModelo';
import { AbaDoTexto } from './AbaDoTexto';
import { AlinharCorpos, LARGURA_DA_CRIAR_IMAGEM } from './AlinharCorpos';
import { AlinharJuntoDaPrevia, alturaDoAlinhar, APROXIMADO } from './AlinharJuntoDaPrevia';

const SEM_AUTORIZACAO = 'O aluno ainda não autorizou o uso das fotos para divulgação. Ele libera em Conta\u00a0› Privacidade\u00a0› Uso das suas fotos.';
const ACOMPANHAMENTO_NAO_VALE = 'Foto de acompanhamento não libera divulgação.';
const AVISO_DE_SAIDA = 'Ao baixar ou compartilhar, a imagem sai do app e quem receber pode guardá-la.';
const SOBRE_A_AUTORIZACAO = [
  { icone: Megaphone, texto: 'Vale só para divulgação da consultoria, em comparações de fotos.' },
  { icone: FolderHeart, texto: 'As fotos enviadas no acompanhamento não liberam divulgação sozinhas.' },
  { icone: ShieldCheck, texto: 'O aluno pode retirar a autorização na Conta. Depois disso, nenhuma imagem nova é gerada.' },
] as const;
const INSTRUCOES = 'Setas movem, mais e menos aproximam, colchetes giram, zero restaura, Enter mostra os botões.';

/** Largura útil do corpo a partir da qual prévia e controles ficam lado a lado (no celular, empilhados). */
const LARGURA_LADO_A_LADO = 640;
const LARGURA_CONTROLES = 360;
const VAO_DAS_COLUNAS = espaco(3);
/** O que a folha centralizada gasta além do corpo: cabeçalho, rodapé e respiros. */
const FORA_DO_CORPO = 222;
/** O motivo do botão bloqueado, embaixo dele. */
const ALTURA_DO_MOTIVO = 18;
const ALTURA_DA_NAVEGACAO = 52;
/** A aba mais alta cabe aqui: trocar de aba não muda a altura da folha nem move a ação. */
const ALTURA_DO_CORPO = 720;
const LARGURA_DO_MOTIVO = 480;
const ALTURA_MINIMA_DA_MESA = 260;
const RESPIRO_DA_MESA = espaco(1.5);
/** Botões de mover: 5% do quadro por toque (as setas do teclado andam 2%, e com Shift 10%). */
const PASSO_DO_BOTAO = 0.05;

type Aba = 'modelo' | 'fotos' | 'ajustar' | 'texto';

const semInteira = (r: RascunhoDaImagem): RascunhoDaImagem => ({ ...r, fotoInteira: {} });
const mesmasFotos = (a: ImagemDaComparacao, b: ImagemDaComparacao) =>
  a.fotos.length === b.fotos.length && a.fotos.every((f) => b.fotos.some((o) => o.fotoId === f.fotoId));
/** O rascunho com o que o gesto mexeu e ainda não gravou. */
const comMovidas = (r: RascunhoDaImagem, movidas: Readonly<Record<string, Enquadramento>> | null): RascunhoDaImagem => ({
  ...r, ajustes: Object.entries(movidas ?? {}).reduce((mapa, [id, e]) => comAjuste(mapa, id, e), r.ajustes),
});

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
 * "Criar imagem" (P4): a imagem de divulgação das fotos do aluno. À esquerda (em cima, no celular) a prévia, numa mesa de
 * tamanho fixo, sempre com o que o arquivo terá, e o "Alinhar corpos" junto dela; ao lado, uma aba para cada decisão: Modelo
 * (moldura, formato e logo), Fotos, Ajustar e Texto. Tocar numa foto da prévia abre a Ajustar com os controles dela. No
 * rodapé, a autorização do aluno com a finalidade, antes de baixar. O arquivo é montado no servidor, da mesma `Arte` da prévia.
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
  const [aba, setAba] = useState<Aba>('modelo');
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
  /** As fotos que o "Alinhar corpos" está marcando; `null` = fechado. */
  const [marcando, setMarcando] = useState<string[] | null>(null);
  /** O último alinhamento, enquanto os ajustes (comparados por identidade) e as fotos ainda são os dele. */
  const [alinhamento, setAlinhamento] = useState<{ ajustes: RascunhoDaImagem['ajustes']; imagem: ImagemDaComparacao; aproximado: boolean } | null>(null);
  // Cada foto é baixada uma vez por abertura (a prévia, a outra pose e o "Alinhar corpos" usam a mesma). Só na memória.
  const baixadas = useRef(new Map<string, Promise<Blob>>());
  const buscar = (f: FotoDaLinha) => {
    const guardada = baixadas.current.get(f.fotoId);
    if (guardada) return guardada;
    const nova = baixar(f);
    baixadas.current.set(f.fotoId, nova);
    nova.catch(() => baixadas.current.delete(f.fotoId));
    return nova;
  };
  // "Mexer nas duas juntas" ao vivo: o gesto de uma foto põe o ajuste em todos os quadros, sem passar pelo estado.
  const quadrosNaTela = useRef<Record<string, ((e: Enquadramento) => void) | null>>({});
  const vivos = useRef<Record<string, Enquadramento> | null>(null);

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
  const corDaMarca = marca?.corPrimaria || corDoTema;
  const logoUrl = logoDaComparacao(r.moldura, corDaMarca, marca);
  const temLogo = !!logoUrl;
  const comMarca = preferencias.logoNaComparacao && (temLogo || r.moldura !== null);
  const antes = indiceDoAntes(imagem.fotos);
  const tamanhos: Record<string, Tamanho> = {};
  for (const [id, estado] of Object.entries(estados)) if (estado !== 'erro') tamanhos[id] = estado;
  /** A arte de uma imagem com um rascunho: o giro e o "Ver a foto inteira" mudam a proporção do quadro de todas as fotos dela. */
  const arteNo = (formato: FormatoDaArte, { chave, rotulo, fotos }: ImagemDaComparacao, com = r) => arteDaComparacao(formato, fotos.length, {
    proporcao: proporcaoDoQuadro(
      fotos.map((f) => tamanhos[f.fotoId] && fotoGirada(tamanhos[f.fotoId], com.ajustes[f.fotoId]?.rotacao ?? 0)),
      fotos.findIndex((f) => f.fotoId === fotoInteiraDa(com, { chave, rotulo, fotos })),
    ),
    moldura: com.moldura,
    titulo: (com.moldura && limparTexto(titulo)) || null,
    antes: r.etiquetas ? indiceDoAntes(fotos) : null,
    comMarca,
    logoLargura: temLogo ? logo.largura : 0,
    logoAltura: temLogo ? logo.altura : 0,
    nomeDaMarca: marca?.nome ?? '',
    corDaMarca,
    fonteDaMarca,
  });
  const quadroDe = (i: ImagemDaComparacao, com = r): Tamanho => lugaresDasFotos(arteNo(r.formato, i, com))[0];
  const arte = arteNo(r.formato, imagem);
  const lugares = lugaresDasFotos(arte);
  const formatos = r.todosOsFormatos ? FORMATOS_DA_ARTE : [r.formato];

  // A mesa tem sempre o mesmo tamanho: trocar o formato ou a moldura não move os controles nem a ação.
  const ladoALado = larguraUtil >= LARGURA_LADO_A_LADO;
  const larguraDaMesa = ladoALado ? larguraUtil - VAO_DAS_COLUNAS - LARGURA_CONTROLES : larguraUtil;
  const alturaDoCorpo = Math.min(Math.round(height * 0.9) - FORA_DO_CORPO - (autorizado ? 0 : ALTURA_DO_MOTIVO), ALTURA_DO_CORPO);
  const comDica = !preferencias.dicaDoEnquadramentoVista;
  const verDica = () => { if (comDica) escolherPreferencia({ dicaDoEnquadramentoVista: true }); };
  const alturaDaMesa = Math.max(ALTURA_MINIMA_DA_MESA, Math.min(larguraDaMesa, ladoALado
    ? alturaDoCorpo - (imagens.length > 1 ? ALTURA_DA_NAVEGACAO : 0) - alturaDoAlinhar(larguraDaMesa, comDica)
    : Math.round(height * 0.36)));
  const larguraDaPrevia = Math.floor(Math.min(
    larguraDaMesa - 2 * RESPIRO_DA_MESA,
    ((alturaDaMesa - 2 * RESPIRO_DA_MESA) * LARGURA_DA_ARTE) / ALTURAS[r.formato],
  ));

  // Ajuste das fotos: nenhum controle vale antes de todas terem tamanho, porque o quadro (o mesmo para todas) sai delas.
  const quadro = quadroDe(imagem);
  const estadosDaImagem = imagem.fotos.map((f) => estados[f.fotoId]);
  const motivo = estadosDaImagem.includes('erro') ? 'A foto não carregou. Toque em “Tentar de novo” nela.' : estadosDaImagem.some((e) => !e) ? 'A foto ainda está carregando.' : undefined;
  /** O que vale agora: o guardado, preso ao quadro de agora (girar ou ver inteira uma foto muda o quadro das outras). */
  const efetivo = (id: string) => {
    const guardado = r.ajustes[id] ?? ajustePadrao();
    return tamanhos[id] ? limitarAjuste(guardado, { foto: tamanhos[id], quadro, cobrir: true }) : guardado;
  };
  const tocada = imagem.fotos.find((f) => f.fotoId === fotoTocada);
  const idsDaImagem = imagem.fotos.map((f) => f.fotoId);
  const grupoDe = (id: string) => (r.juntas ? idsDaImagem : [id]);
  const noQuadro = (id: string) => ({ foto: tamanhos[id], ajuste: vivos.current?.[id] ?? efetivo(id) });

  const anunciar = (texto: string) => {
    // O mesmo texto duas vezes seguidas ("Foto girada") não seria lido de novo: alterna um espaço no fim.
    setAnuncio((a) => (a === texto ? `${texto} ` : texto));
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
  };
  const escolherFoto = (id: string) => {
    setFotoTocada(id);
    setAba('ajustar');
  };
  const mover = (id: string, m: Movimento) => {
    const grupo = grupoDe(id);
    const novos = moverJuntas(quadro, grupo.map(noQuadro), m);
    // Soma: a outra foto pode ter um movimento da roda que ainda não gravou.
    vivos.current = { ...vivos.current, ...Object.fromEntries(grupo.map((g, i) => [g, novos[i]])) };
    grupo.forEach((g, i) => quadrosNaTela.current[g]?.(novos[i]));
  };
  const soltar = () => {
    const movidas = vivos.current;
    vivos.current = null;
    if (movidas) aoMudar((atual) => comMovidas(atual, movidas));
  };
  /** Grava uma mudança que não é gesto. A roda grava com atraso e a desfaria: o pendente sai, e os quadros recebem o resultado aqui. */
  const gravar = (novo: RascunhoDaImagem) => {
    const pendente = vivos.current;
    vivos.current = null;
    aoMudar(() => novo);
    if (!pendente) return;
    const quadroNovo = quadroDe(imagem, novo);
    for (const id of idsDaImagem) quadrosNaTela.current[id]?.(limitarAjuste(novo.ajustes[id] ?? ajustePadrao(), { foto: tamanhos[id], quadro: quadroNovo, cobrir: true }));
  };
  /** Uma tecla, um botão ou o deslizante: move e já grava. */
  const passo = (id: string, m: Movimento, dizerZoom = false) => {
    mover(id, m);
    const zoom = vivos.current?.[id]?.zoom;
    soltar();
    escolherFoto(id);
    // A grade aparece um instante a cada mudança e some parada.
    guias.pulsar();
    if (dizerZoom && zoom) anunciar(`Zoom ${textoDoZoom(zoom)}`);
  };
  /** Alinhou (ou realinhou sozinho): guarda o resultado e diz se não deu para igualar tudo. */
  const aplicarAlinhamento = (novo: NonNullable<ReturnType<typeof alinharImagem>>) => {
    gravar(novo.rascunho);
    setAlinhamento({ ajustes: novo.rascunho.ajustes, imagem, aproximado: novo.aproximado });
    verDica();
  };
  const girarFoto = (id: string, sentido: Sentido) => {
    const base = comMovidas(r, vivos.current);
    const atual = noQuadro(id).ajuste;
    // O giro muda o quadro: a conta já é no quadro novo.
    const comGiro = { ...base, ajustes: { ...base.ajustes, [id]: { ...atual, rotacao: girar(atual.rotacao, sentido) } } };
    const girada = girarAjuste(atual, { foto: tamanhos[id], quadro: quadroDe(imagem, comGiro), cobrir: true }, sentido);
    const novo = { ...base, ajustes: comAjuste(base.ajustes, id, girada) };
    const realinhado = realinharImagem(novo, imagem, quadroDe(imagem, semInteira(novo)), tamanhos);
    if (realinhado) aplicarAlinhamento(realinhado);
    else gravar(novo);
    if (realinhado?.aproximado) avisar(APROXIMADO);
    escolherFoto(id);
    guias.pulsar();
    anunciar(realinhado ? 'Foto girada e corpos alinhados de novo' : 'Foto girada');
  };
  const restaurar = (id: string) => {
    gravar(restaurarFotos(comMovidas(r, vivos.current), grupoDe(id)));
    escolherFoto(id);
    anunciar('Enquadramento restaurado');
  };
  const alinharAgora = (com: RascunhoDaImagem) => {
    const novo = alinharImagem(com, imagem, quadroDe(imagem, semInteira(com)), tamanhos);
    if (!novo) return;
    aplicarAlinhamento(novo);
    anunciar(novo.aproximado ? APROXIMADO : 'Corpos alinhados');
  };
  const alinharCorpos = () => {
    const faltam = fotosAMarcar(r, imagem);
    if (faltam.length) setMarcando(faltam);
    else alinharAgora(r);
  };
  const concluirMarcas = (marcas: Record<string, Marcas>) => {
    setMarcando(null);
    alinharAgora({ ...r, marcas: { ...r.marcas, ...marcas } });
  };
  /**
   * Pose, datas, ordem: imagem com outras fotos, todas já marcadas, se alinha sozinha. Inverter a ordem não mexe em nada. Pôr ou
   * tirar a moldura muda a proporção do quadro, e aí vale para todas.
   */
  const mudarFotos = (mudanca: Partial<RascunhoDaImagem>) => {
    let novo = { ...r, ...mudanca };
    let aproximado = false;
    const outroQuadro = (novo.moldura === null) !== (r.moldura === null);
    for (const i of escolhaDoRascunho(poses, novo)?.imagens ?? []) {
      if (!outroQuadro && imagens.some((antiga) => mesmasFotos(antiga, i))) continue;
      const realinhado = realinharImagem(novo, i, quadroDe(i, semInteira(novo)), tamanhos);
      if (!realinhado) continue;
      novo = realinhado.rascunho;
      aproximado ||= realinhado.aproximado;
    }
    aoMudar(() => novo);
    if (aproximado) avisar(APROXIMADO);
  };

  /** Sem moldura o quadro é o da imagem: "Ver a foto inteira" não vale. */
  const mudarMoldura = (moldura: MolduraDaImagem | null) => mudarFotos({ moldura, ...(moldura ? {} : { fotoInteira: {} }) });

  const mostrarTitulo = () => {
    setAba('texto');
    // O campo só existe depois de a aba abrir.
    requestAnimationFrame(() => campoDoTitulo.current?.focus());
  };

  /** A dica é só da primeira vez, tenha a pessoa tocado em "Entendi" ou não. */
  const fechar = () => {
    verDica();
    aoFechar();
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
    // Sem quadros: o servidor prende o ajuste em cada formato, como a prévia. Prender aqui nos três de uma vez mudaria todos.
    const ajustes = ajustesDoPedido(r.ajustes, imagens.flatMap((i) => i.fotos.map((f) => ({ fotoId: f.fotoId, quadros: [] }))), tamanhos, true);
    const pedido: PedidoDeComparacao = {
      formato: formatoPedido,
      comLogo: comMarca,
      imagens: imagens.map((i) => {
        const fotoInteira = fotoInteiraDa(r, i);
        return { fotoIds: i.fotos.map((f) => f.fotoId), ...(fotoInteira ? { fotoInteira } : {}) };
      }),
      etiquetas: r.etiquetas,
      ...(ajustes.length ? { ajustes } : {}),
      ...(r.moldura ? { moldura: r.moldura, titulo: limparTexto(titulo) } : {}),
    };
    try {
      await baixarComparacao(await gerar(pedido), nomeDaComparacao(formatoPedido, imagens.length));
      setBaixando(false);
      if (Platform.OS === 'web') avisar(zip ? 'Imagens baixadas.' : 'Imagem baixada.', 'sucesso');
      fechar();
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
    `Prévia da imagem, ${NOMES_DOS_FORMATOS[r.formato]}`,
    r.moldura && titulo ? `título “${titulo}”` : null,
    comMarca && !temLogo ? marca?.nome : null,
  ].filter(Boolean).join(', ');
  const doAlinhamento = alinhamento && alinhamento.ajustes === r.ajustes && mesmasFotos(alinhamento.imagem, imagem) ? alinhamento : null;
  const idDaVez = tocada && !motivo ? tocada.fotoId : null;
  const fotoDaVez: FotoDaVez | null = tocada && idDaVez ? {
    rotulo: rotuloDaData(imagem.fotos, tocada.data),
    ajuste: efetivo(idDaVez),
    limites: limitesJuntas(quadro, grupoDe(idDaVez).map((g) => ({ foto: tamanhos[g], ajuste: efetivo(g) }))),
    ajustes: grupoDe(idDaVez).map(efetivo),
    inteira: r.moldura ? fotoInteiraDa(r, imagem) === idDaVez : null,
  } : null;

  /** As miniaturas da aba "Modelo": o quadrado de duas fotos, com o título e a marca de agora. */
  const amostra = (moldura: MolduraDaImagem | null) => {
    const daMoldura = logoDaComparacao(moldura, corDaMarca, marca);
    return {
      arte: arteDaComparacao('QUADRADO', 2, {
        moldura, titulo: (moldura && limparTexto(titulo)) || null, antes: null, comMarca: preferencias.logoNaComparacao,
        logoLargura: daMoldura ? 1 : 0, logoAltura: daMoldura ? 1 : 0, nomeDaMarca: marca?.nome ?? '', corDaMarca, fonteDaMarca, proporcao: 3 / 4,
      }),
      logoUrl: daMoldura ? urlDaApi(daMoldura) : null,
    };
  };

  return (
    <Folha visivel titulo="Criar imagem" aoFechar={fechar} largura={LARGURA_DA_CRIAR_IMAGEM} rodape={acao} statusDoRodape={statusDoRodape} telaCheiaNoCelular reservarBarra>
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
              <View style={estilos.letrasDoArquivo}>
                <PreviaDaArte
                  arte={arte}
                  largura={larguraDaPrevia}
                  nome={nomeDaPrevia}
                  logoUrl={logoUrl ? urlDaApi(logoUrl) : null}
                  aoMedirLogo={(l, a) => setLogo((atual) => (atual.largura === l && atual.altura === a ? atual : { largura: l, altura: a }))}
                  // Só depois de o quadro da foto a abrir: aí o `buscar` devolve o que já baixou, também após "Tentar de novo".
                  desfocada={(i, lugar) => {
                    const f = imagem.fotos[i];
                    return tamanhos[f.fotoId]
                      ? <FotoDesfocada key={f.fotoId} chave={f.fotoId} carregar={() => buscar(f)} rotacao={r.ajustes[f.fotoId]?.rotacao ?? 0} {...lugar} />
                      : null;
                  }}
                  foto={(i, estilo) => {
                    const f = imagem.fotos[i];
                    return (
                      <QuadroAjustavel
                        key={f.fotoId}
                        chave={`criar:${f.fotoId}`}
                        descricao={`${imagem.rotulo}, ${dataParaTela(f.data)}`}
                        rotuloDaData={rotuloDaData(imagem.fotos, f.data)}
                        carregar={() => buscar(f)}
                        estilo={estilo}
                        quadro={lugares[i]}
                        outrosQuadros={[]}
                        ajuste={r.ajustes[f.fotoId] ?? ajustePadrao()}
                        escolhida={f.fotoId === tocada?.fotoId}
                        marcarEscolhida={aba === 'ajustar'}
                        // No celular o arrasto nasce na horizontal, para a folha rolar; a foto escolhida anda para todo lado.
                        arrastoLivre={f.fotoId === tocada?.fotoId}
                        comparacao={{
                          pronta: !motivo,
                          registrar: (aplicar) => { quadrosNaTela.current[f.fotoId] = aplicar; },
                          mover: (m) => mover(f.fotoId, m),
                          soltar,
                          passo: (m, dizerZoom) => passo(f.fotoId, m, dizerZoom),
                          girar: (s) => girarFoto(f.fotoId, s),
                          restaurar: () => restaurar(f.fotoId),
                        }}
                        instrucoesId={instrucoesId}
                        aoAjustar={() => undefined}
                        aoCarregar={(estado) => {
                          // "Tentar de novo" baixa outra vez, mesmo quando o que falhou foi ler o arquivo que chegou.
                          if (estado === 'erro') baixadas.current.delete(f.fotoId);
                          // O tamanho não muda: conhecido, vale mesmo se a foto falhar ao reabrir.
                          aoMudarEstados((atual) => (atual[f.fotoId] === estado || (estado === 'erro' && atual[f.fotoId]) ? atual : { ...atual, [f.fotoId]: estado }));
                        }}
                        aoEscolher={() => escolherFoto(f.fotoId)}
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
            <AlinharJuntoDaPrevia motivo={motivo} alinhamento={doAlinhamento} comPontos={idsDaImagem.some((id) => r.marcas[id])} comDica={comDica} largura={larguraDaMesa}
              aoAlinhar={alinharCorpos} aoCorrigir={() => setMarcando(idsDaImagem)} aoEntender={verDica} />
            {Platform.OS === 'web' ? <View nativeID={instrucoesId} style={estilos.soParaLeitor}><Texto variante="pequeno">{INSTRUCOES}</Texto></View> : null}
            <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite" aria-live="polite">{anuncio}</Texto>
          </View>
        ) : null}
        <View style={[estilos.controles, ladoALado && { width: LARGURA_CONTROLES }]}>
          <Abas ativa={aba} aoMudar={setAba} vao={espaco(2)}
            abas={[
              { valor: 'modelo', rotulo: 'Modelo' }, { valor: 'fotos', rotulo: 'Fotos' }, { valor: 'ajustar', rotulo: 'Ajustar' },
              { valor: 'texto', rotulo: 'Texto', ...(problema && conferirTitulo ? { problema: 'perigo' as const } : {}) },
            ]}>
            {aba === 'modelo' ? (
              <AbaDoModelo moldura={r.moldura} amostra={amostra} formato={r.formato} todosOsFormatos={r.todosOsFormatos} comMarca={comMarca} temLogo={temLogo}
                aoMudarMoldura={mudarMoldura}
                aoMudarFormato={(formato) => mudar({ formato })}
                aoMudarTodos={(todosOsFormatos) => mudar({ todosOsFormatos })}
                aoMudarMarca={(logoNaComparacao) => escolherPreferencia({ logoNaComparacao })} />
            ) : null}
            {aba === 'fotos' ? <AbaDasFotos poses={poses} escolha={escolha} porPose={imagens.length > 1} aoMudar={mudarFotos} /> : null}
            {aba === 'ajustar' ? (
              <AbaDeAjustar parada={!!motivo} foto={fotoDaVez} duas={imagem.fotos.length === 2} juntas={r.juntas}
                aoZoom={(fator, dizer) => { if (idDaVez) passo(idDaVez, { fator }, dizer); }}
                aoGirar={(sentido) => { if (idDaVez) girarFoto(idDaVez, sentido); }}
                aoRestaurar={() => { if (idDaVez) restaurar(idDaVez); }}
                aoMexer={guias.aoAtivar}
                aoMudarJuntas={(juntas) => mudar({ juntas })}
                aoMudarInteira={(inteira) => { gravar(verFotoInteira(comMovidas(r, vivos.current), imagem.chave, inteira ? idDaVez : null)); guias.pulsar(); }}
                aoMover={(x, y) => { if (idDaVez) passo(idDaVez, { dx: x * PASSO_DO_BOTAO * quadro.largura, dy: y * PASSO_DO_BOTAO * quadro.altura }); }} />
            ) : null}
            {aba === 'texto' ? (
              <AbaDoTexto comMoldura={r.moldura !== null} titulo={titulo} erro={tituloRecusado ?? (conferirTitulo ? problema : null)} intervalo={intervalo}
                etiquetas={antes === null ? null : r.etiquetas} campoRef={campoDoTitulo}
                aoMudarTitulo={(t) => { setTituloRecusado(null); mudar({ titulo: t }); }}
                aoSairDoTitulo={() => setConferirTitulo(true)}
                aoMudarEtiquetas={(etiquetas) => mudar({ etiquetas })} />
            ) : null}
          </Abas>
        </View>
      </View>
      {marcando ? (
        <AlinharCorpos imagem={imagem} fotoIds={marcando} marcas={r.marcas} tamanhos={tamanhos} baixar={buscar}
          rotacoes={Object.fromEntries(idsDaImagem.map((id) => [id, r.ajustes[id]?.rotacao ?? 0]))}
          aoConcluir={concluirMarcas} aoFechar={() => setMarcando(null)} />
      ) : null}
    </Folha>
  );
}

/**
 * O que sobra em volta das fotos, como no arquivo: a foto inteira (girada como no quadro, sem o zoom nem o centro) cobrindo o
 * lugar, desfocada. O desfoque do navegador clareia a beirada: uma cópia que passa das bordas, por baixo, fecha o vão.
 */
function FotoDesfocada({ chave, carregar, rotacao, largura, altura, raio }: {
  chave: string; carregar: () => Promise<Blob>; rotacao: number; largura: number; altura: number; raio: number;
}) {
  const { endereco } = useEnderecoDoBlob(useCarregar(chave, carregar).dados);
  if (!endereco) return null;
  return [4 * raio, 0].map((sobra) => {
    const [l, a] = [largura + sobra, altura + sobra];
    const [w, h] = rotacao % 180 ? [a, l] : [l, a];
    return (
      <Image key={sobra} source={{ uri: endereco }} cachePolicy="none" contentFit="cover" blurRadius={raio}
        style={{ position: 'absolute', left: (largura - w) / 2, top: (altura - h) / 2, width: w, height: h, transform: [{ rotate: `${rotacao}deg` }] }} />
    );
  });
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  ladoALado: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DAS_COLUNAS },
  previa: { gap: espaco(1) },
  navegacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  mesa: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: RAIO_CONTROLE, overflow: 'hidden' },
  // Só na web: o arquivo é escrito sem aproximar os pares de letras, e o título sairia mais largo do que na prévia.
  letrasDoArquivo: { fontKerning: 'none' } as object,
  guias: { position: 'absolute', left: 0, right: 0 },
  centro: { textAlign: 'center', flexShrink: 1 },
  controles: { gap: espaco(2) },
  rodape: { gap: espaco(0.5), flexShrink: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), flexShrink: 1 },
  encolhe: { flexShrink: 1 },
  icone: { flexShrink: 0 },
  acao: { maxWidth: LARGURA_DO_MOTIVO },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
