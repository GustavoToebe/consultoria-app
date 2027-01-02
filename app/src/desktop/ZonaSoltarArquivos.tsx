import { FileText, FileUp, X } from 'lucide-react-native';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ehDesktop } from '../plataforma/ambiente';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { AreaDeEnvio, type ErroDoEnvio } from '../ui/AreaDeEnvio';
import { Botao } from '../ui/Botao';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import {
  selecionarArquivosDesktop,
  type ArquivoSelecionadoDesktop,
  type FiltroArquivoDesktop,
} from './arquivosDesktop';

export interface ArquivoPendenteImportacao {
  /** Identificador único do item na lista local de prévia. */
  id: string;
  /** Nome do arquivo exibido na prévia. */
  nome: string;
  /** Tamanho do arquivo em bytes, quando informado pelo sistema ou navegador. */
  tamanhoBytes?: number;
  /** Extensão normalizada sem ponto (ex.: `'xlsx'`, `'csv'`, `'pdf'`). */
  extensao?: string;
  /** Origem da seleção do arquivo. */
  origem: 'arrastar_soltar' | 'desktop_nativo' | 'seletor_web';
  /** Metadados do arquivo selecionado via diálogo nativo do desktop. */
  arquivoDesktop?: ArquivoSelecionadoDesktop;
  /** Objeto `File` do navegador (arrastar/soltar ou seletor web). */
  arquivoWeb?: File;
}

export interface ZonaSoltarArquivosProps {
  /**
   * Chamado somente quando o usuário confirma explicitamente a seleção no botão de ação.
   * Nunca é disparado automaticamente ao soltar ou selecionar arquivos.
   */
  aoConfirmar: (arquivos: ArquivoPendenteImportacao[]) => void | Promise<void>;
  /** Chamado opcionalmente quando o usuário cancela/limpa a seleção. */
  aoCancelar?: () => void;
  /** Filtros de tipos de arquivos aceitos (também enviados ao seletor nativo do desktop). */
  filtros?: FiltroArquivoDesktop[];
  /** Permite selecionar vários arquivos. Padrão: `true`. */
  multiplos?: boolean;
  /** O que se envia, com artigo ("a planilha"), os formatos e o limite: os textos da `ui/AreaDeEnvio`. */
  oQue: string;
  formatos: string;
  limite: string;
  /** O que quem usa recusou depois de confirmar; aparece dentro da área. */
  erros?: readonly ErroDoEnvio[];
  /** Outras entradas ao lado do botão ("Colar texto") e avisos embaixo dos formatos. */
  acoes?: ReactNode;
  children?: ReactNode;
  /** Rótulo do botão de confirmação. Padrão: `'Confirmar e continuar'`. */
  rotuloConfirmar?: string;
  /** Rótulo do botão de cancelar/limpar. Padrão: `'Cancelar'`. */
  rotuloCancelar?: string;
  /** Indica operação externa em andamento (ex.: importação em curso). */
  carregando?: boolean;
  /** Desabilita toda interação com a zona. */
  desabilitado?: boolean;
  /** Limite máximo de arquivos mantidos na prévia (opcional). */
  maximoArquivos?: number;
  testID?: string;
}

let sequenciaIdLocal = 0;

function proximoIdLocal(): string {
  sequenciaIdLocal += 1;
  return `arq-${sequenciaIdLocal}`;
}

function extrairExtensao(nome: string): string | undefined {
  const indice = nome.lastIndexOf('.');
  if (indice <= 0 || indice === nome.length - 1) {
    return undefined;
  }
  const ext = nome.slice(indice + 1).trim().toLowerCase();
  return ext || undefined;
}

/**
 * Formata um tamanho em bytes para exibição humana em português (`B`, `KB`, `MB`).
 * Quando o tamanho não é informado ou é inválido, retorna `'—'`.
 */
export function formatarTamanhoArquivo(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) {
    return '—';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function montarConjuntoExtensoesPermitidas(filtros?: FiltroArquivoDesktop[]): Set<string> | null {
  if (!filtros || filtros.length === 0) {
    return null;
  }
  const conjunto = new Set<string>();
  for (const filtro of filtros) {
    for (const ext of filtro.extensoes) {
      const limpa = ext.trim().toLowerCase().replace(/^\.+/, '');
      if (limpa && limpa !== '*') {
        conjunto.add(limpa);
      }
    }
  }
  return conjunto.size > 0 ? conjunto : null;
}

function montarAcceptHtml(filtros?: FiltroArquivoDesktop[]): string | undefined {
  const permitidas = montarConjuntoExtensoesPermitidas(filtros);
  if (!permitidas) return undefined;
  return Array.from(permitidas)
    .map((ext) => `.${ext}`)
    .join(',');
}

/**
 * A `ui/AreaDeEnvio` com a seleção nativa (`selecionarArquivosDesktop` no desktop)
 * para importação de arquivos no Overtraining.
 * Exibe prévia com nome, tamanho e remoção individual, e nunca dispara envio automático ao soltar:
 * exige confirmação explícita do usuário via `aoConfirmar`.
 */
export function ZonaSoltarArquivos({
  aoConfirmar,
  aoCancelar,
  filtros,
  multiplos = true,
  oQue,
  formatos,
  limite,
  erros = [],
  acoes,
  children,
  rotuloConfirmar = 'Confirmar e continuar',
  rotuloCancelar = 'Cancelar',
  carregando = false,
  desabilitado = false,
  maximoArquivos,
  testID = 'zona-soltar-arquivos',
}: ZonaSoltarArquivosProps) {
  const { cores, bordas } = useTema();
  const [arquivos, setArquivos] = useState<ArquivoPendenteImportacao[]>([]);
  const [selecionando, setSelecionando] = useState(false);
  const [recusados, setRecusados] = useState<readonly ErroDoEnvio[]>([]);

  const inativo = desabilitado || carregando || selecionando;
  const noDesktop = ehDesktop();
  const extensoesPermitidas = useMemo(
    () => montarConjuntoExtensoesPermitidas(filtros),
    [filtros],
  );

  const incorporarArquivos = useCallback(
    (novos: ArquivoPendenteImportacao[]) => {
      if (novos.length === 0) return;

      const foraDoFormato: ErroDoEnvio[] = [];
      const validos: ArquivoPendenteImportacao[] = [];

      for (const item of novos) {
        if (extensoesPermitidas) {
          const ext = (item.extensao ?? extrairExtensao(item.nome))?.toLowerCase();
          if (!ext || !extensoesPermitidas.has(ext)) {
            foraDoFormato.push({ nome: item.nome, motivo: `Este formato não é aceito. Envie ${formatos}.` });
            continue;
          }
        }
        validos.push(item);
      }

      setRecusados(foraDoFormato);

      if (validos.length === 0) return;

      setArquivos((anteriores) => {
        const combinados = multiplos ? [...anteriores, ...validos] : [validos[0]];
        if (typeof maximoArquivos === 'number' && maximoArquivos > 0) {
          return combinados.slice(0, maximoArquivos);
        }
        return combinados;
      });
    },
    [extensoesPermitidas, formatos, maximoArquivos, multiplos],
  );

  const abrirSeletor = useCallback(async () => {
    if (inativo) return;
    setRecusados([]);

    if (noDesktop) {
      setSelecionando(true);
      try {
        const resultado = await selecionarArquivosDesktop({
          multiplos,
          filtros,
        });
        if (!resultado.cancelado && resultado.arquivos.length > 0) {
          const convertidos: ArquivoPendenteImportacao[] = resultado.arquivos.map((arq) => ({
            id: arq.arquivoId || proximoIdLocal(),
            nome: arq.nome,
            tamanhoBytes: arq.tamanhoBytes,
            extensao: arq.extensao ?? extrairExtensao(arq.nome),
            origem: 'desktop_nativo',
            arquivoDesktop: arq,
          }));
          incorporarArquivos(convertidos);
        }
      } catch {
        setRecusados([{ motivo: 'Não foi possível abrir o seletor de arquivos do sistema.' }]);
      } finally {
        setSelecionando(false);
      }
      return;
    }

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = multiplos;
      const accept = montarAcceptHtml(filtros);
      if (accept) {
        input.accept = accept;
      }
      input.onchange = () => {
        const lista = input.files ? Array.from(input.files) : [];
        const convertidos: ArquivoPendenteImportacao[] = lista.map((file) => ({
          id: proximoIdLocal(),
          nome: file.name,
          tamanhoBytes: typeof file.size === 'number' ? file.size : undefined,
          extensao: extrairExtensao(file.name),
          origem: 'seletor_web',
          arquivoWeb: file,
        }));
        incorporarArquivos(convertidos);
      };
      input.click();
    }
  }, [filtros, inativo, incorporarArquivos, multiplos, noDesktop]);

  const soltar = (soltos: File[]) => {
    if (inativo) return;
    incorporarArquivos(soltos.map((file) => ({
      id: proximoIdLocal(),
      nome: file.name,
      tamanhoBytes: file.size,
      extensao: extrairExtensao(file.name),
      origem: 'arrastar_soltar',
      arquivoWeb: file,
    })));
  };

  const removerArquivo = useCallback((id: string) => {
    setArquivos((anteriores) => anteriores.filter((item) => item.id !== id));
    setRecusados([]);
  }, []);

  const cancelarSelecao = useCallback(() => {
    setArquivos([]);
    setRecusados([]);
    aoCancelar?.();
  }, [aoCancelar]);

  const confirmarSelecao = useCallback(() => {
    if (arquivos.length === 0 || inativo) return;
    void aoConfirmar(arquivos);
  }, [aoConfirmar, arquivos, inativo]);

  return (
    <View style={estilos.container} testID={testID}>
      <AreaDeEnvio
        testID="zona-soltar-area"
        Icone={FileUp}
        oQue={oQue}
        botao={noDesktop ? 'Selecionar no computador' : 'Selecionar arquivos'}
        formatos={formatos}
        limite={limite}
        varios={multiplos}
        aoEscolher={() => void abrirSeletor()}
        aoSoltar={soltar}
        carregando={carregando || selecionando}
        desabilitada={desabilitado}
        motivo="Aguarde a ação em andamento terminar."
        erros={recusados.length ? recusados : erros}
        acoes={acoes}>
        {children}
      </AreaDeEnvio>

      {arquivos.length > 0 ? (
        <View
          testID="zona-soltar-previa"
          style={[
            estilos.cartaoPrevia,
            {
              backgroundColor: cores.superficie,
              borderColor: cores.divisor,
              borderWidth: bordas.bloco,
            },
          ]}
        >
          <View
            style={[
              estilos.cabecalhoPrevia,
              {
                backgroundColor: cores.superficie3,
                borderBottomColor: cores.divisor,
              },
            ]}
          >
            <Texto variante="pequeno" style={estilos.tituloPrevia}>
              {arquivos.length === 1
                ? '1 arquivo pronto para confirmar'
                : `${arquivos.length} arquivos prontos para confirmar`}
            </Texto>
          </View>

          <View style={estilos.listaArquivos}>
            {arquivos.map((item, indice) => (
              <View
                key={item.id}
                testID={`zona-soltar-item-${item.id}`}
                style={[
                  estilos.linhaArquivo,
                  indice < arquivos.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: cores.divisor,
                  },
                ]}
              >
                <FileText size={18} color={cores.textoSuave} strokeWidth={1.8} />
                <View style={estilos.infoArquivo}>
                  <Texto variante="corpo" numberOfLines={1} style={estilos.nomeArquivo}>
                    {item.nome}
                  </Texto>
                  <Texto variante="pequeno" cor="suave">
                    {formatarTamanhoArquivo(item.tamanhoBytes)}
                    {item.extensao ? ` · ${item.extensao.toUpperCase()}` : ''}
                  </Texto>
                </View>
                <Pressable
                  testID={`zona-soltar-remover-${item.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Remover ${item.nome}`}
                  disabled={inativo}
                  onPress={() => removerArquivo(item.id)}
                  style={(estado) => [
                    estilos.botaoRemover,
                    sobre(estado) && !inativo && { backgroundColor: cores.sobre },
                  ]}
                >
                  <X size={16} color={cores.textoSuave} strokeWidth={2} />
                </Pressable>
              </View>
            ))}
          </View>

          <View
            style={[
              estilos.rodapePrevia,
              { borderTopColor: cores.divisor },
            ]}
          >
            <Botao
              testID="zona-soltar-cancelar"
              rotulo={rotuloCancelar}
              tipo="secundario"
              aoTocar={cancelarSelecao}
              desabilitado={inativo}
            />
            <Botao
              testID="zona-soltar-confirmar"
              rotulo={rotuloConfirmar}
              tipo="primario"
              aoTocar={confirmarSelecao}
              desabilitado={inativo || arquivos.length === 0}
              carregando={carregando}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  container: {
    gap: espaco(2),
  },
  cartaoPrevia: {
    borderRadius: RAIO_CONTROLE,
    overflow: 'hidden',
  },
  cabecalhoPrevia: {
    paddingVertical: espaco(1),
    paddingHorizontal: espaco(1.75),
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tituloPrevia: {
    fontFamily: fontes.semi,
  },
  listaArquivos: {
    paddingHorizontal: espaco(1.5),
  },
  linhaArquivo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1.5),
    paddingVertical: espaco(1.25),
  },
  infoArquivo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  nomeArquivo: {
    fontFamily: fontes.medio,
  },
  botaoRemover: {
    width: 32,
    height: 32,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rodapePrevia: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: espaco(1.5),
    paddingVertical: espaco(1.5),
    paddingHorizontal: espaco(1.75),
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
