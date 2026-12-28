import { Camera, FileText, FileUp, Images } from 'lucide-react-native';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ZonaSoltarArquivos, type ArquivoPendenteImportacao } from '../../desktop/ZonaSoltarArquivos';
import { DICA_DO_LOTE, FORMATOS_DA_IMPORTACAO, FORMATOS_DA_IMPORTACAO_COM_IMAGEM, LIMITES_DA_IMPORTACAO } from '../../dominio/importacaoAssistida';
import { MENSAGEM_FORA_DO_TESTE } from '../../dominio/recursoForaDoTeste';
import { ehDesktop } from '../../plataforma/ambiente';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { AreaDeEnvio, type ErroDoEnvio } from '../../ui/AreaDeEnvio';
import { Botao } from '../../ui/Botao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useSoltarArquivos } from '../../ui/useSoltarArquivos';
import { converterItensDesktopParaFiles } from './converterArquivoDesktop';

interface Escolhido { nome: string; tamanho: string | null; situacao: string; aoRemover: () => void }

/**
 * A `ui/AreaDeEnvio` das leituras (importação assistida e "Trazer pronto" dos editores): os formatos e limites delas, "Colar
 * texto", a galeria do celular e o teste grátis. `umSo` (22/12, "Trazer pronto"): um arquivo por vez, sem "Colar texto" (lá é a
 * outra aba); com o `escolhido`, o nome, o tamanho, "Trocar" e "Remover" no lugar da área. Não lê arquivo nem fala com a API.
 */
export function AreaDeSoltarArquivos({ aoEscolher, aoSoltar, aoColar, colando = false, enviando, ocupado, espera, comImagem = false, aviso, bloqueada = false, umSo, escolhido, erros, aoGaleria, aoCamera }: {
  aoEscolher: () => void;
  /** Só no celular e com a leitura por imagem: abre a galeria, com várias de uma vez. */
  aoGaleria?: () => void;
  /** Só no celular e com a leitura por imagem: fotografa a página. */
  aoCamera?: () => void;
  /** Só na web: os arquivos soltos sobre a área. */
  aoSoltar: (arquivos: File[]) => void;
  aoColar?: () => void;
  /** O campo do texto colado está aberto (o botão vira "Fechar o texto"). */
  colando?: boolean;
  /** Os arquivos estão subindo: o "Escolher arquivos" mostra o carregando. */
  enviando: boolean;
  /** Alguma ação em andamento: soltar não faz nada. */
  ocupado: boolean;
  /** O motivo do `ocupado`, quando não é o envio (a biblioteca carregando). */
  espera?: string | null;
  /** Leitura por imagem ligada (4.2): JPG e PNG entram na lista de formatos e a frase do PDF escaneado sai. */
  comImagem?: boolean;
  /** Embaixo dos formatos (o aviso de privacidade da leitura por imagem, 10/12). */
  aviso?: ReactNode;
  /** Teste grátis: os dois botões desabilitados e soltar não faz nada (quem usa mostra o aviso com o motivo). */
  bloqueada?: boolean;
  /** Um arquivo por vez: os formatos e o limite dele. */
  umSo?: { formatos: string; limite: string };
  /** Com `umSo`: o arquivo da vez; `situacao` diz se está sendo lido ou se já foi. */
  escolhido?: Escolhido;
  erros?: readonly ErroDoEnvio[];
}) {
  const { cores } = useTema();
  const [convertendoDesktop, setConvertendoDesktop] = useState(false);
  const [erroDesktop, setErroDesktop] = useState<string | null>(null);
  const filtrosDesktop = useMemo(
    () => [
      {
        nome: comImagem ? 'Documentos, planilhas e imagens' : 'Documentos e planilhas',
        extensoes: comImagem
          ? ['pdf', 'xlsx', 'csv', 'txt', 'docx', 'jpg', 'jpeg', 'png']
          : ['pdf', 'xlsx', 'csv', 'txt', 'docx'],
      },
    ],
    [comImagem],
  );
  if (escolhido) return <ArquivoDaVez {...escolhido} aoEscolher={aoEscolher} aoSoltar={aoSoltar} enviando={enviando} travada={ocupado || bloqueada} />;
  const motivo = bloqueada ? MENSAGEM_FORA_DO_TESTE : espera ?? 'Aguarde a ação em andamento terminar.';
  if (ehDesktop() && !bloqueada) {
    const confirmarDesktop = async (itens: ArquivoPendenteImportacao[]) => {
      if (ocupado || convertendoDesktop) return;
      setErroDesktop(null);
      setConvertendoDesktop(true);
      try {
        const arquivos = await converterItensDesktopParaFiles(itens);
        if (arquivos.length > 0) {
          aoSoltar(umSo ? [arquivos[0]] : arquivos);
        }
      } catch {
        setErroDesktop('Não foi possível ler os arquivos selecionados. Tente novamente.');
      } finally {
        setConvertendoDesktop(false);
      }
    };
    const formatosTexto = umSo?.formatos ?? (comImagem ? FORMATOS_DA_IMPORTACAO_COM_IMAGEM : FORMATOS_DA_IMPORTACAO);
    const limiteTexto = umSo?.limite ?? LIMITES_DA_IMPORTACAO;
    return (
      <View testID="area-de-soltar" style={estilos.desktopContainer}>
        <ZonaSoltarArquivos
          multiplos={!umSo}
          filtros={filtrosDesktop}
          titulo={umSo ? 'Arraste o arquivo aqui' : 'Arraste os arquivos aqui'}
          descricao={`${formatosTexto} · ${limiteTexto}`}
          rotuloConfirmar={umSo ? 'Enviar arquivo' : 'Enviar arquivos'}
          carregando={enviando || convertendoDesktop}
          desabilitado={ocupado && !enviando}
          aoConfirmar={confirmarDesktop}
        />
        {erroDesktop ? (
          <Texto variante="pequeno" cor={cores.perigo} accessibilityLiveRegion="polite" style={estilos.centro}>
            {erroDesktop}
          </Texto>
        ) : null}
        {aoColar ? (
          <LinhaDeAcoes style={estilos.botoes}>
            <Botao rotulo={colando ? 'Fechar o texto' : 'Colar texto'} tipo="secundario" Icone={FileText} aoTocar={aoColar} />
          </LinhaDeAcoes>
        ) : null}
        {aviso}
        {umSo ? null : <Texto variante="pequeno" style={estilos.centro}>{comImagem ? DICA_DO_LOTE : 'PDF escaneado, sem texto selecionável, é sinalizado na leitura.'}</Texto>}
      </View>
    );
  }
  return (
    <AreaDeEnvio testID="area-de-soltar" Icone={FileUp} varios={!umSo} oQue={umSo ? 'o arquivo' : 'os arquivos'} botao={umSo ? 'Escolher arquivo' : 'Escolher arquivos'}
      formatos={umSo?.formatos ?? (comImagem ? FORMATOS_DA_IMPORTACAO_COM_IMAGEM : FORMATOS_DA_IMPORTACAO)} limite={umSo?.limite ?? LIMITES_DA_IMPORTACAO}
      aoEscolher={aoEscolher} aoSoltar={aoSoltar} carregando={enviando} desabilitada={bloqueada || (ocupado && !enviando)} motivo={motivo} erros={erros}
      acoes={<>
        {aoCamera ? <Botao rotulo="Tirar foto" tipo="secundario" Icone={Camera} desabilitado={bloqueada || ocupado} motivo={motivo} aoTocar={aoCamera} /> : null}
        {aoGaleria ? <Botao rotulo="Escolher da galeria" tipo="secundario" Icone={Images} desabilitado={bloqueada || ocupado} motivo={motivo} aoTocar={aoGaleria} /> : null}
        {aoColar ? <Botao rotulo={colando ? 'Fechar o texto' : 'Colar texto'} tipo="secundario" Icone={FileText}
          desabilitado={bloqueada} motivo={bloqueada ? MENSAGEM_FORA_DO_TESTE : undefined} aoTocar={aoColar} /> : null}
      </>}>
      {aviso}
      {umSo ? null : <Texto variante="pequeno" style={estilos.centro}>{comImagem ? DICA_DO_LOTE : 'PDF escaneado, sem texto selecionável, é sinalizado na leitura.'}</Texto>}
    </AreaDeEnvio>
  );
}

/** O arquivo escolhido, no lugar e na altura da área; soltar outro por cima troca. Componente à parte: o soltar liga no que acabou de montar. */
function ArquivoDaVez({ nome, tamanho, situacao, aoRemover, aoEscolher, aoSoltar, enviando, travada }: Escolhido & {
  aoEscolher: () => void; aoSoltar: (arquivos: File[]) => void; enviando: boolean; travada: boolean;
}) {
  const { cores } = useTema();
  const area = useRef<View>(null);
  const destacada = useSoltarArquivos(area, aoSoltar, travada);
  return (
    <View ref={area} collapsable={false} testID="area-de-soltar"
      style={[estilos.escolhido, { borderColor: destacada ? cores.acao : cores.bordaCampo, backgroundColor: destacada ? cores.acaoSuave : cores.superficie2 }]}>
      <FileText size={28} color={cores.textoSuave} strokeWidth={1.75} aria-hidden />
      <View style={estilos.dados}>
        <Texto variante="bloco" numberOfLines={2} style={estilos.centro}>{nome}</Texto>
        {tamanho ? <Texto variante="pequeno" numerico style={estilos.centro}>{tamanho}</Texto> : null}
      </View>
      <Texto variante="suave" style={estilos.centro} aria-live="polite" accessibilityLiveRegion="polite">{situacao}</Texto>
      <LinhaDeAcoes style={estilos.botoes}>
        <Botao rotulo="Trocar" rotuloAcessivel="Trocar o arquivo" tipo="secundario" carregando={enviando} aoTocar={aoEscolher} />
        <Botao rotulo="Remover" rotuloAcessivel="Remover o arquivo" tipo="fantasma" aoTocar={aoRemover} />
      </LinhaDeAcoes>
    </View>
  );
}

const estilos = StyleSheet.create({
  escolhido: {
    minHeight: 200, borderWidth: 2, borderStyle: 'dashed', borderRadius: RAIO,
    alignItems: 'center', justifyContent: 'center', gap: espaco(1), padding: espaco(1.5),
  },
  dados: { gap: espaco(0.25), maxWidth: '100%' },
  centro: { textAlign: 'center' },
  desktopContainer: { gap: espaco(1.5) },
  // Empilhados no celular, os dois botões ficam no eixo da área, como o texto.
  botoes: { justifyContent: 'center' },
});
