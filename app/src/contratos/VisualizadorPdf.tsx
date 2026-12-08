import { Download, RotateCw, ZoomIn, ZoomOut } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Esqueleto } from '../ui/Esqueleto';
import { IconeBotao } from '../ui/IconeBotao';
import { Texto } from '../ui/Texto';

export interface VisualizadorPdfProps {
  totalPaginas: number;
  carregarPagina: (pagina: number) => Promise<Blob>;
  aoBaixarPdf?: () => void;
  baixandoPdf?: boolean;
  titulo?: string;
}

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

interface PaginaPdfProps {
  pagina: number;
  totalPaginas: number;
  zoom: number;
  carregarPagina: (pagina: number) => Promise<Blob>;
}

function PaginaPdf({ pagina, totalPaginas, zoom, carregarPagina }: PaginaPdfProps) {
  const { cores, modo } = useTema();
  const [tentativa, setTentativa] = useState(0);
  const [estado, setEstado] = useState<{
    pagina: number;
    tentativa: number;
    status: 'carregando' | 'pronto' | 'erro';
    uri: string | null;
  }>({ pagina, tentativa: 0, status: 'carregando', uri: null });

  const tentarNovamente = useCallback(() => {
    setTentativa((t) => t + 1);
  }, []);

  useEffect(() => {
    let ativo = true;
    let revogarAtual: (() => void) | undefined;

    carregarPagina(pagina)
      .then((blob) => blobParaUriExibivel(blob))
      .then(({ uri: novaUri, revogar }) => {
        if (!ativo) {
          revogar?.();
          return;
        }
        revogarAtual = revogar;
        setEstado({ pagina, tentativa, status: 'pronto', uri: novaUri });
      })
      .catch(() => {
        if (!ativo) return;
        setEstado({ pagina, tentativa, status: 'erro', uri: null });
      });

    return () => {
      ativo = false;
      revogarAtual?.();
    };
  }, [carregarPagina, pagina, tentativa]);

  const atual = estado.pagina === pagina && estado.tentativa === tentativa;
  const carregando = !atual || estado.status === 'carregando';
  const erro = atual && estado.status === 'erro';
  const uri = atual ? estado.uri : null;

  const larguraMaxima = Math.round((LARGURA_BASE_PAGINA * zoom) / 100);
  const fundoFolha = modo === 'ESCURO' ? cores.superficie2 : '#FFFFFF';

  return (
    <View style={[estilos.molduraPagina, { maxWidth: larguraMaxima, borderColor: cores.divisor, backgroundColor: fundoFolha }]}>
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
            rotulo="Tentar novamente"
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
  totalPaginas,
  carregarPagina,
  aoBaixarPdf,
  baixandoPdf = false,
  titulo,
}: VisualizadorPdfProps) {
  const { cores } = useTema();
  const [zoom, setZoom] = useState(100);

  const paginas = Array.from({ length: Math.max(0, totalPaginas) }, (_, idx) => idx + 1);
  const rotuloContagem = totalPaginas === 1 ? '1 página' : `${totalPaginas} páginas`;

  return (
    <View
      style={[
        estilos.container,
        { backgroundColor: cores.superficie, borderColor: cores.divisor },
      ]}>
      <View
        style={[
          estilos.barraTopo,
          { backgroundColor: cores.superficie2, borderBottomColor: cores.divisor },
        ]}>
        <View style={estilos.ladoEsquerdo}>
          {titulo ? (
            <Texto variante="secao" nivel={3} style={{ color: cores.texto }}>
              {titulo}
            </Texto>
          ) : null}
          <Texto variante="pequeno" numerico style={{ color: cores.textoSuave }}>
            {rotuloContagem}
          </Texto>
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
            <Texto variante="pequeno" numerico style={[estilos.rotuloZoom, { color: cores.texto }]}>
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
              aoTocar={aoBaixarPdf}
            />
          ) : null}
        </View>
      </View>

      <View style={[estilos.areaPaginas, { backgroundColor: cores.fundo }]}>
        {paginas.length === 0 ? (
          <Texto variante="pequeno">Nenhuma página disponível para exibição.</Texto>
        ) : (
          paginas.map((numeroPagina) => (
            <PaginaPdf
              key={numeroPagina}
              pagina={numeroPagina}
              totalPaginas={totalPaginas}
              zoom={zoom}
              carregarPagina={carregarPagina}
            />
          ))
        )}
      </View>
    </View>
  );
}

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
    gap: 2,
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
    padding: espaco(2),
    gap: espaco(2),
    alignItems: 'center',
  },
  molduraPagina: {
    width: '100%',
    borderWidth: 1,
    borderRadius: RAIO,
    overflow: 'hidden',
  },
  carregandoPagina: {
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
