import { Download, RotateCw, ZoomIn, ZoomOut } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Image, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { erroDeConexao } from '../ui/erros';
import { IconeBotao } from '../ui/IconeBotao';
import { Texto } from '../ui/Texto';
import { PreviaFolhaDocumento } from '../ui/editor/PreviaFolhaDocumento';
import type { FormatoDoContrato } from '../api/contratos';

interface ComumDoVisualizador {
  aoBaixarPdf?: () => void;
  baixandoPdf?: boolean;
  /** Sem internet: o "Baixar PDF" continua à vista, desabilitado e com o motivo (quem chama sabe da rede pelo provedor dela). */
  semInternet?: boolean;
  /** Na barra, antes da contagem de páginas ("Documento · 5 páginas"). */
  titulo?: string;
  /** Peça pequena na barra, depois do título (o selo "Dados fictícios" da prévia do modelo). */
  aoLadoDoTitulo?: ReactNode;
  /** Ocupa a altura que o pai der e rola por dentro (a coluna da prévia do editor de modelo); sem isto, rola com a página. */
  preencher?: boolean;
}

/** O texto do contrato (origem MODELO) ou a prévia do modelo: a folha branca, sem número de páginas (o texto não é paginado). */
export interface TextoDoDocumento {
  conteudo: string;
  formato?: FormatoDoContrato | null;
  consultoriaNome?: string | null;
}

/**
 * O visualizador do documento do contrato (14/12, uma peça só para a ficha e a prévia do editor de modelo, testID
 * `visualizador-do-contrato`): as páginas PNG do PDF próprio (`totalPaginas` + `carregarPagina`) ou o texto numa folha branca
 * (`texto`), os dois com a mesma barra (título, zoom e "Baixar PDF").
 */
export type VisualizadorPdfProps = ComumDoVisualizador & (
  | { totalPaginas: number; carregarPagina: (pagina: number) => Promise<Blob>; texto?: undefined }
  | { texto: TextoDoDocumento; totalPaginas?: undefined; carregarPagina?: undefined }
);

export const MOTIVO_SEM_INTERNET = 'Sem internet: conecte-se para baixar o PDF.';

const ZOOM_MIN = 75;
const ZOOM_MAX = 175;
const ZOOM_PASSO = 25;
const LARGURA_BASE_PAGINA = 680;
const PROPORCAO_A4 = 1 / 1.414;

const ALFABETO_BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesParaBase64(bytes: Uint8Array): string {
  let saida = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplo = (a << 16) | (b << 8) | c;
    saida += ALFABETO_BASE64[(triplo >> 18) & 63];
    saida += ALFABETO_BASE64[(triplo >> 12) & 63];
    saida += i + 1 < bytes.length ? ALFABETO_BASE64[(triplo >> 6) & 63] : '=';
    saida += i + 2 < bytes.length ? ALFABETO_BASE64[triplo & 63] : '=';
  }
  return saida;
}

async function blobParaDataUri(blob: Blob): Promise<string> {
  if (typeof blob.arrayBuffer === 'function') {
    const buffer = await blob.arrayBuffer();
    const tipo = blob.type || 'image/png';
    return `data:${tipo};base64,${bytesParaBase64(new Uint8Array(buffer))}`;
  }
  if (typeof FileReader !== 'undefined') {
    return new Promise<string>((resolve, reject) => {
      const leitor = new FileReader();
      leitor.onloadend = () => {
        if (typeof leitor.result === 'string') resolve(leitor.result);
        else reject(new Error('Falha ao ler imagem da página.'));
      };
      leitor.onerror = () => reject(new Error('Falha ao ler imagem da página.'));
      leitor.readAsDataURL(blob);
    });
  }
  throw new Error('Falha ao ler imagem da página.');
}

async function blobParaUriExibivel(blob: Blob): Promise<{ uri: string; revogar?: () => void }> {
  if (
    Platform.OS === 'web' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    const objectUrl = URL.createObjectURL(blob);
    return {
      uri: objectUrl,
      revogar: () => {
        if (typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(objectUrl);
        }
      },
    };
  }
  const dataUri = await blobParaDataUri(blob);
  return { uri: dataUri };
}

/** No máximo tantas páginas pedidas ao servidor ao mesmo tempo (a API renderiza poucas por vez e responde 503 acima disso). */
export const PAGINAS_EM_ANDAMENTO = 2;
/** Espera antes de cada repetição quando a API responde 503 (`PDF_OCUPADO`) ou 429: 1 chamada + até 3 repetições. */
export const ESPERAS_AO_REPETIR_MS = [1000, 2000, 3000];

type Fila = <T>(tarefa: () => Promise<T>) => Promise<T>;

/** Semáforo simples: a vaga liberada passa direto para o próximo da espera, então nunca há mais de `limite` em andamento. */
function criarFila(limite: number): Fila {
  let emAndamento = 0;
  const aguardando: (() => void)[] = [];
  return async (tarefa) => {
    if (emAndamento < limite) emAndamento += 1;
    else await new Promise<void>((liberar) => aguardando.push(liberar));
    try {
      return await tarefa();
    } finally {
      const proximo = aguardando.shift();
      if (proximo) proximo();
      else emAndamento -= 1;
    }
  };
}

const servidorOcupado = (erro: unknown) => {
  const status = (erro as { status?: number } | null)?.status;
  return status === 503 || status === 429;
};

class Cancelado extends Error {}

/** Na web, a página só é pedida quando chega perto da tela; sem IntersectionObserver (celular, jest), só a fila vale. */
const observaVisibilidade = () => Platform.OS === 'web' && typeof IntersectionObserver !== 'undefined';

type Situacao = 'carregando' | 'pronto' | 'erro';
type Registrar = (pagina: number, situacao: Situacao, erro?: unknown) => void;

interface PaginaPdfProps {
  pagina: number;
  totalPaginas: number;
  zoom: number;
  /** Largura medida da página em px (zoom já aplicado); nula antes de medir a área. */
  largura: number | null;
  carregarPaginaRef: RefObject<(pagina: number) => Promise<Blob>>;
  fila: Fila;
  registrar: Registrar;
}

function PaginaPdf({ pagina, totalPaginas, zoom, largura, carregarPaginaRef, fila, registrar }: PaginaPdfProps) {
  const { cores, modo } = useTema();
  const molduraRef = useRef<View>(null);
  const [visivel, setVisivel] = useState(() => !observaVisibilidade());
  const [tentativa, setTentativa] = useState(0);
  const [estado, setEstado] = useState<{
    pagina: number;
    tentativa: number;
    status: Situacao;
    uri: string | null;
    erro?: unknown;
  }>({ pagina, tentativa: 0, status: 'carregando', uri: null });

  const tentarNovamente = useCallback(() => {
    setTentativa((t) => t + 1);
  }, []);

  useEffect(() => {
    if (visivel) return;
    const no = molduraRef.current as unknown as Element | null;
    if (!no) {
      setVisivel(true);
      return;
    }
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) {
          setVisivel(true);
          observador.disconnect();
        }
      },
      { rootMargin: '600px 0px' },
    );
    observador.observe(no);
    return () => observador.disconnect();
  }, [visivel]);

  useEffect(() => {
    if (!visivel) return;
    let ativo = true;
    let revogarAtual: (() => void) | undefined;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let acordar: (() => void) | undefined;

    const esperar = (ms: number) =>
      new Promise<void>((resolver) => {
        acordar = resolver;
        espera = setTimeout(resolver, ms);
      });

    const buscarComRepeticao = async (): Promise<Blob> => {
      for (let i = 0; ; i += 1) {
        if (!ativo) throw new Cancelado();
        try {
          return await carregarPaginaRef.current(pagina);
        } catch (erro) {
          if (!servidorOcupado(erro) || i >= ESPERAS_AO_REPETIR_MS.length) throw erro;
          await esperar(ESPERAS_AO_REPETIR_MS[i]);
        }
      }
    };

    fila(buscarComRepeticao)
      .then((blob) => blobParaUriExibivel(blob))
      .then(({ uri: novaUri, revogar }) => {
        if (!ativo) {
          revogar?.();
          return;
        }
        revogarAtual = revogar;
        setEstado({ pagina, tentativa, status: 'pronto', uri: novaUri });
      })
      .catch((erro: unknown) => {
        if (!ativo) return;
        setEstado({ pagina, tentativa, status: 'erro', uri: null, erro });
      });

    return () => {
      ativo = false;
      // Desmontou esperando para repetir: solta a vaga da fila na hora.
      if (espera) clearTimeout(espera);
      acordar?.();
      revogarAtual?.();
    };
  }, [carregarPaginaRef, fila, pagina, tentativa, visivel]);

  const atual = estado.pagina === pagina && estado.tentativa === tentativa;
  const carregando = !atual || estado.status === 'carregando';
  const erro = atual && estado.status === 'erro';
  const uri = atual ? estado.uri : null;

  // Só a página que já chegou perto da tela conta para o "nenhuma carregou" do visualizador.
  const situacao: Situacao | null = !visivel ? null : carregando ? 'carregando' : erro || !uri ? 'erro' : 'pronto';
  const erroAtual = erro ? estado.erro : undefined;
  useEffect(() => {
    if (situacao) registrar(pagina, situacao, erroAtual);
  }, [registrar, pagina, situacao, erroAtual]);

  // Medida a área, a página tem largura fixa (o zoom passa da coluna e rola na horizontal); antes, o teto de sempre.
  const dimensao = largura !== null ? { width: largura } : { maxWidth: Math.round((LARGURA_BASE_PAGINA * zoom) / 100) };
  const fundoFolha = modo === 'ESCURO' ? cores.superficie2 : cores.superficie;

  return (
    <View ref={molduraRef} style={[estilos.molduraPagina, dimensao, { borderColor: cores.divisor, backgroundColor: fundoFolha }]}>
      {carregando ? (
        <View style={estilos.carregandoPagina}>
          <Esqueleto cartoes={1} texto={`Carregando página ${pagina} de ${totalPaginas}`} />
        </View>
      ) : erro || !uri ? (
        <View style={estilos.erroPagina}>
          <Texto variante="pequeno" cor={cores.perigo}>
            Não foi possível carregar a página {pagina}.
          </Texto>
          <Botao
            rotulo="Tentar de novo"
            rotuloAcessivel={`Tentar de novo carregar a página ${pagina}`}
            tipo="secundario"
            tamanho="pequeno"
            Icone={RotateCw}
            aoTocar={tentarNovamente}
          />
        </View>
      ) : (
        <Image
          source={{ uri }}
          resizeMode="contain"
          accessibilityLabel={`Página ${pagina} de ${totalPaginas} do documento`}
          style={estilos.imagemPagina}
        />
      )}
      <View style={[estilos.rodapePagina, { borderTopColor: cores.divisor }]}>
        <Texto variante="pequeno" numerico>
          {`Página ${pagina} de ${totalPaginas}`}
        </Texto>
      </View>
    </View>
  );
}

export function VisualizadorPdf({
  totalPaginas = 0,
  carregarPagina,
  texto,
  aoBaixarPdf,
  baixandoPdf = false,
  semInternet = false,
  titulo,
  aoLadoDoTitulo,
  preencher = false,
}: VisualizadorPdfProps) {
  const { cores } = useTema();
  const [zoom, setZoom] = useState(100);
  const [larguraArea, setLarguraArea] = useState(0);
  // Altura da folha do texto sem o zoom (o `transform` não muda a medida): a caixa de fora é ela vezes a escala.
  const [alturaDoTexto, setAlturaDoTexto] = useState(0);
  // "Tentar de novo" geral: a rodada nova remonta as páginas (key) e zera as situações.
  const [rodada, setRodada] = useState(0);
  const [situacoes, setSituacoes] = useState<Record<number, { situacao: Situacao; erro?: unknown }>>({});
  const registrar = useCallback<Registrar>((pagina, situacao, erro) => {
    setSituacoes((s) => (s[pagina]?.situacao === situacao && s[pagina]?.erro === erro ? s : { ...s, [pagina]: { situacao, erro } }));
  }, []);
  const tentarTudoDeNovo = useCallback(() => {
    setSituacoes({});
    setRodada((r) => r + 1);
  }, []);
  // A fila é deste visualizador; a função mais recente fica numa ref para o re-render do pai (digitação, estado) não
  // refazer as buscas. Trocar de documento é com `key` no chamador (o visualizador remonta).
  const [fila] = useState(() => criarFila(PAGINAS_EM_ANDAMENTO));
  const semPaginas = useCallback(() => Promise.reject(new Error('sem páginas')), []);
  const carregarPaginaRef = useRef<(pagina: number) => Promise<Blob>>(carregarPagina ?? semPaginas);
  useEffect(() => {
    carregarPaginaRef.current = carregarPagina ?? semPaginas;
  }, [carregarPagina, semPaginas]);

  const paginas = texto ? [] : Array.from({ length: Math.max(0, totalPaginas) }, (_, idx) => idx + 1);
  const rotuloContagem = texto ? null : totalPaginas === 1 ? '1 página' : `${totalPaginas} páginas`;

  // Nenhuma página carregou: nenhuma pronta, nenhuma carregando e ao menos uma com erro (as que não chegaram perto da tela
  // não foram pedidas e não contam). Aí vai um erro só, em vez de um por página.
  const vistas = Object.values(situacoes);
  const falhaTotal = vistas.length > 0 && vistas.every((v) => v.situacao === 'erro');
  const erroDaFalha = vistas.find((v) => v.erro !== undefined)?.erro;

  const larguraUtil = larguraArea - 2 * PADDING_AREA;
  const larguraPagina = larguraUtil > 0 ? Math.round((Math.min(LARGURA_BASE_PAGINA, larguraUtil) * zoom) / 100) : null;
  const passaDaColuna = larguraPagina !== null && larguraPagina > larguraUtil;
  const larguraDoTexto = larguraUtil > 0 ? Math.min(LARGURA_BASE_PAGINA, larguraUtil) : null;
  const escala = zoom / 100;

  const areaDoTexto = texto ? (
    <ScrollView
      horizontal
      onLayout={(e) => setLarguraArea(e.nativeEvent.layout.width)}
      accessibilityLabel="Documento"
      tabIndex={passaDaColuna && Platform.OS === 'web' ? 0 : undefined}
      style={{ backgroundColor: cores.fundo }}
      contentContainerStyle={estilos.areaPaginas}>
      {larguraDoTexto !== null ? (
        <View style={{ width: Math.round(larguraDoTexto * escala), height: alturaDoTexto ? Math.round(alturaDoTexto * escala) : undefined }}>
          <View
            onLayout={(e) => setAlturaDoTexto(Math.round(e.nativeEvent.layout.height))}
            style={{ width: larguraDoTexto, transform: [{ scale: escala }], transformOrigin: 'top left' }}>
            <PreviaFolhaDocumento papel conteudo={texto.conteudo} formato={texto.formato} consultoriaNome={texto.consultoriaNome}
              selecionavel permitirLinks={false} />
          </View>
        </View>
      ) : null}
    </ScrollView>
  ) : null;

  return (
    <View
      testID="visualizador-do-contrato"
      style={[
        estilos.container,
        preencher ? estilos.preencher : null,
        { backgroundColor: cores.superficie, borderColor: cores.divisor },
      ]}>
      <View
        style={[
          estilos.barraTopo,
          { backgroundColor: cores.superficie2, borderBottomColor: cores.divisor },
        ]}>
        {/* "Documento · 5 páginas" numa linha; a contagem é um texto à parte (o leitor e os testes a acham sozinha). */}
        <View style={estilos.ladoEsquerdo}>
          {titulo ? (
            <Texto variante="secao" nivel={3} style={{ color: cores.texto }}>
              {titulo}
            </Texto>
          ) : null}
          {titulo && rotuloContagem ? <Texto variante="pequeno" aria-hidden style={{ color: cores.textoSuave }}>·</Texto> : null}
          {rotuloContagem ? (
            <Texto variante="pequeno" numerico style={{ color: cores.textoSuave }}>
              {rotuloContagem}
            </Texto>
          ) : null}
          {aoLadoDoTitulo ?? null}
        </View>

        <View style={estilos.controles}>
          <View style={estilos.grupoZoom}>
            <IconeBotao
              Icone={ZoomOut}
              rotulo="Diminuir zoom"
              compacto
              moldura
              desabilitado={zoom <= ZOOM_MIN}
              motivo={`Zoom mínimo de ${ZOOM_MIN}%`}
              aoTocar={() => setZoom((z) => Math.max(ZOOM_MIN, z - ZOOM_PASSO))}
            />
            <Texto
              variante="pequeno"
              numerico
              accessibilityLabel={`Zoom de ${zoom}%`}
              accessibilityLiveRegion="polite"
              style={[estilos.rotuloZoom, { color: cores.texto }]}>
              {`${zoom}%`}
            </Texto>
            <IconeBotao
              Icone={ZoomIn}
              rotulo="Aumentar zoom"
              compacto
              moldura
              desabilitado={zoom >= ZOOM_MAX}
              motivo={`Zoom máximo de ${ZOOM_MAX}%`}
              aoTocar={() => setZoom((z) => Math.min(ZOOM_MAX, z + ZOOM_PASSO))}
            />
          </View>

          {aoBaixarPdf ? (
            <Botao
              rotulo="Baixar PDF"
              tipo="secundario"
              tamanho="pequeno"
              Icone={Download}
              carregando={baixandoPdf}
              desabilitado={semInternet}
              motivo={MOTIVO_SEM_INTERNET}
              aoTocar={aoBaixarPdf}
            />
          ) : null}
        </View>
      </View>

      {texto ? (
        preencher ? <ScrollView style={estilos.preencher}>{areaDoTexto}</ScrollView> : areaDoTexto
      ) : paginas.length === 0 ? (
        <View style={[estilos.areaMensagem, { backgroundColor: cores.fundo }]}>
          <Texto variante="pequeno">Nenhuma página disponível para exibição.</Texto>
        </View>
      ) : falhaTotal ? (
        <View style={[estilos.areaMensagem, { backgroundColor: cores.fundo }]}>
          <MensagemErro
            texto={
              erroDeConexao(erroDaFalha)
                ? 'Não foi possível mostrar o documento. Confira a internet e tente de novo.'
                : `Não foi possível mostrar o documento.${aoBaixarPdf && !semInternet ? ' Você ainda pode lê-lo em "Baixar PDF".' : ''}`
            }
            erro={erroDaFalha}
            tentarDeNovo={tentarTudoDeNovo}
          />
        </View>
      ) : (
        // Rola na horizontal quando o zoom passa da coluna (390 px, ficha estreita); menor que ela, a página fica centrada.
        <ScrollView
          horizontal
          onLayout={(e) => setLarguraArea(e.nativeEvent.layout.width)}
          accessibilityLabel="Páginas do documento"
          tabIndex={passaDaColuna && Platform.OS === 'web' ? 0 : undefined}
          style={{ backgroundColor: cores.fundo }}
          contentContainerStyle={estilos.areaPaginas}>
          {paginas.map((numeroPagina) => (
            <PaginaPdf
              key={`${rodada}:${numeroPagina}`}
              pagina={numeroPagina}
              totalPaginas={totalPaginas}
              zoom={zoom}
              largura={larguraPagina}
              carregarPaginaRef={carregarPaginaRef}
              fila={fila}
              registrar={registrar}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const PADDING_AREA = espaco(2);

const estilos = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: RAIO,
    overflow: 'hidden',
  },
  barraTopo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaco(1),
    paddingHorizontal: espaco(2),
    paddingVertical: espaco(1),
    borderBottomWidth: 1,
  },
  ladoEsquerdo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: espaco(0.75),
    rowGap: 2,
    flexShrink: 1,
  },
  preencher: {
    flex: 1,
    minHeight: 0,
  },
  controles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: espaco(1.5),
  },
  grupoZoom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(0.5),
  },
  rotuloZoom: {
    minWidth: 44,
    textAlign: 'center',
    fontFamily: fontes.monoSemi,
  },
  areaPaginas: {
    // `flexGrow` enche a largura visível; com a página mais larga, o conteúdo cresce e rola.
    flexGrow: 1,
    flexDirection: 'column',
    padding: PADDING_AREA,
    gap: espaco(2),
    alignItems: 'center',
  },
  areaMensagem: {
    padding: PADDING_AREA,
  },
  molduraPagina: {
    width: '100%',
    borderWidth: 1,
    borderRadius: RAIO,
    overflow: 'hidden',
  },
  carregandoPagina: {
    // Altura de folha A4 já antes de carregar: com esqueletos baixos todas as páginas "apareceriam" juntas na tela.
    width: '100%',
    aspectRatio: PROPORCAO_A4,
    padding: espaco(2),
  },
  erroPagina: {
    padding: espaco(3),
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco(1.5),
    minHeight: 180,
  },
  imagemPagina: {
    width: '100%',
    aspectRatio: PROPORCAO_A4,
  },
  rodapePagina: {
    borderTopWidth: 1,
    paddingHorizontal: espaco(1.5),
    paddingVertical: espaco(0.75),
    alignItems: 'flex-end',
  },
});
