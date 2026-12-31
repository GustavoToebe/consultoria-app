import { Trash2, Video } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { FolhaDeCorte } from '../../aluno/salvar/FolhaDeCorte';
import { linkDoVideoDoExercicio, removerVideoDoExercicio, usoDosVideosDosExercicios } from '../../api/rotas';
import type { Exercicio } from '../../api/tipos';
import type { JanelaDeCorte } from '../../dominio/cortarVideo';
import { dataHoraParaTela } from '../../dominio/formatos';
import { AVISO_DE_AUTORIZACAO, tamanhoDoVideo, textoDoUso, VIDEO_DO_EXERCICIO, VideoRecusado } from '../../dominio/videoDoExercicio';
import { duracaoDoArquivo, podeRecodificar } from '../../servicos/converterVideo';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { AreaDeEnvio, ErrosDoEnvio } from '../../ui/AreaDeEnvio';
import { useAviso } from '../../ui/Aviso';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { VideoDoTreino } from '../treinoConcluido/VideoDoTreino';
import { enviarVideoDoExercicio, escolherArquivoDeVideo, prepararVideoDoExercicio, type VideoPronto } from './enviarVideoDoExercicio';

const WEB = Platform.OS === 'web';
const MAXIMO_MS = VIDEO_DO_EXERCICIO.segundos * 1000;
const ALTURA_DO_VIDEO = 300;

type Etapa =
  | { tipo: 'parado' }
  | { tipo: 'lendo' }
  /** Passou de 20 s: a folha de corte está aberta; `progresso` = o trecho está sendo preparado. */
  | { tipo: 'cortando'; arquivo: File; uri: string; duracaoMs: number; progresso: number | null }
  | { tipo: 'preparando'; progresso: number }
  | { tipo: 'enviando' };

const PARADO: Etapa = { tipo: 'parado' };
const textoDaFalha = (erro: unknown) => (erro instanceof VideoRecusado ? erro.message : textoDoErro(erro));

interface Props {
  /** Nulo no exercício novo: o vídeo só pode ser enviado depois de salvar. */
  exercicio: Exercicio | null;
  /** `BIBLIOTECA_ALTERAR`: sem ela só mostra. */
  podeAlterar: boolean;
  emColunas: boolean;
  aoMudar: (exercicio: Exercicio) => void;
}

/**
 * Cartão "Vídeo próprio" da folha do exercício: enviar, ver, trocar e remover o vídeo que o aluno vê antes do link do YouTube.
 * O arquivo é preparado no aparelho (até 20 s, menor lado 720, sem som nem metadados) e vai direto ao bucket. Some quando não há
 * vídeo e a pessoa não pode enviar (sem permissão, envio desligado no servidor). O envio continua se a folha fechar: o aviso diz
 * como terminou.
 */
export function CartaoDoVideoProprio({ exercicio, podeAlterar, emColunas, aoMudar }: Props) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const uso = useCarregarDaSessao('videos-dos-exercicios-uso', () => usoDosVideosDosExercicios());
  const [etapa, setEtapa] = useState<Etapa>(PARADO);
  const [erro, setErro] = useState<string | null>(null);
  // Preparado e ainda não aceito: "Tentar de novo" reenvia sem comprimir outra vez.
  const [pronto, setPronto] = useState<VideoPronto | null>(null);
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const cancelar = useRef<AbortController | null>(null);
  const montado = useRef(false);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      cancelar.current?.abort();
    };
  }, []);
  const uriDoCorte = etapa.tipo === 'cortando' ? etapa.uri : null;
  useEffect(() => () => { if (uriDoCorte) URL.revokeObjectURL(uriDoCorte); }, [uriDoCorte]);

  const video = exercicio?.videoProprio ?? null;
  // Sem saber do uso (a busca falhou), o envio aparece: quem decide é o servidor.
  const envia = WEB && podeAlterar && (uso.dados?.habilitado ?? !!uso.erro);
  if (!video && !envia) return null;

  const ocupado = etapa.tipo !== 'parado';

  const enviar = async (alvo: Exercicio, v: VideoPronto) => {
    setErro(null);
    setPronto(v);
    setEtapa({ tipo: 'enviando' });
    try {
      const atualizado = await enviarVideoDoExercicio(alvo.id, v);
      setPronto(null);
      aoMudar(atualizado);
      uso.recarregar();
      avisar(montado.current ? 'Vídeo salvo.' : `Vídeo de ${alvo.nome} salvo.`, 'sucesso');
    } catch (e) {
      setErro(textoDaFalha(e));
      if (!montado.current) avisar(`O vídeo de ${alvo.nome} não foi enviado. ${textoDaFalha(e)}`, 'perigo');
    } finally {
      setEtapa(PARADO);
    }
  };

  /** Nulo = cancelado. A falha sobe para quem sabe onde mostrá-la. */
  const preparar = async (arquivo: File, janela: JanelaDeCorte | null, aoAvancar: (p: number) => void): Promise<VideoPronto | null> => {
    const controle = new AbortController();
    cancelar.current = controle;
    try {
      return await prepararVideoDoExercicio(arquivo, janela, aoAvancar, controle.signal);
    } catch (e) {
      if (controle.signal.aborted) return null;
      throw e;
    }
  };

  const receber = async (obter: () => Promise<File | null>) => {
    if (ocupado || !exercicio) return;
    setErro(null);
    setPronto(null);
    setEtapa({ tipo: 'lendo' });
    try {
      const arquivo = await obter();
      if (!arquivo) return setEtapa(PARADO);
      const duracaoMs = Math.round((await duracaoDoArquivo(arquivo)) * 1000);
      if (!montado.current) return;
      // Um quadro a mais que os 20 s não pede corte: o servidor aceita essa sobra.
      if (duracaoMs > MAXIMO_MS + 100) {
        if (!(await podeRecodificar())) throw new VideoRecusado('sem-corte');
        return setEtapa({ tipo: 'cortando', arquivo, uri: URL.createObjectURL(arquivo), duracaoMs, progresso: null });
      }
      setEtapa({ tipo: 'preparando', progresso: 0 });
      const v = await preparar(arquivo, null, (progresso) => setEtapa({ tipo: 'preparando', progresso }));
      if (v) await enviar(exercicio, v);
      else setEtapa(PARADO);
    } catch (e) {
      setErro(textoDaFalha(e));
      setEtapa(PARADO);
    }
  };

  const usarTrecho = async (janela: JanelaDeCorte) => {
    if (etapa.tipo !== 'cortando' || !exercicio) return;
    const aberta = etapa;
    setErro(null);
    setEtapa({ ...aberta, progresso: 0 });
    try {
      const v = await preparar(aberta.arquivo, janela, (progresso) => setEtapa({ ...aberta, progresso }));
      if (v) await enviar(exercicio, v);
    } catch (e) {
      // A folha continua aberta: outro trecho pode resolver.
      setErro(textoDaFalha(e));
      setEtapa({ ...aberta, progresso: null });
    }
  };
  const desistir = () => {
    cancelar.current?.abort();
    setErro(null);
    setEtapa(PARADO);
  };

  const remover = () => {
    if (!exercicio) return;
    setRemovendo(true);
    removerVideoDoExercicio(exercicio.id).then(
      (atualizado) => {
        aoMudar(atualizado);
        uso.recarregar();
        avisar('Vídeo removido.', 'sucesso');
      },
      (e: unknown) => avisar(textoDoErro(e), 'perigo'),
    ).finally(() => {
      setRemovendo(false);
      setConfirmarRemocao(false);
    });
  };

  const escolher = () => void receber(escolherArquivoDeVideo);
  const soltar = (arquivos: File[]) => void receber(async () => arquivos[0] ?? null);
  const tentarDeNovo = pronto && exercicio && !ocupado
    ? <Botao rotulo="Tentar de novo" tipo="secundario" aoTocar={() => void enviar(exercicio, pronto)} /> : null;
  const erros = erro && etapa.tipo !== 'cortando' ? [{ motivo: erro }] : [];
  const linhaDoUso = envia && uso.dados ? <Texto variante="pequeno" numerico>{textoDoUso(uso.dados)}</Texto> : null;

  let corpo;
  if (!exercicio) {
    corpo = <Texto variante="suave">Depois de salvar, você pode enviar um vídeo deste exercício.</Texto>;
  } else if (etapa.tipo === 'preparando' || etapa.tipo === 'enviando') {
    const porcento = etapa.tipo === 'preparando' ? Math.floor(etapa.progresso * 100) : null;
    corpo = (
      <View style={[estilos.andamento, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
        <Texto variante="bloco" numerico aria-live="polite">{porcento === null ? 'Enviando o vídeo…' : 'Preparando o vídeo…'}</Texto>
        {porcento === null ? (
          <Texto variante="suave" style={estilos.centro}>Pode fechar esta janela: o envio continua enquanto o app estiver aberto.</Texto>
        ) : (
          <>
            <View style={estilos.barra}>
              <BarraProgresso feitas={porcento} total={100} cor={cores.texto} trilho={cores.superficie3} rotulo="Preparando o vídeo" valorEmTexto={`${porcento}%`} />
            </View>
            <Texto variante="suave" numerico style={estilos.centro}>{`${porcento}% · comprimindo e tirando o som neste aparelho`}</Texto>
            <Botao rotulo="Cancelar" tipo="secundario" aoTocar={desistir} style={estilos.noCentro} />
          </>
        )}
      </View>
    );
  } else if (video) {
    corpo = (
      <View style={emColunas ? estilos.ladoALado : estilos.empilhado}>
        <View style={emColunas ? estilos.metade : null}>
          <VideoDoTreino key={video.videoId} midia={{ id: video.videoId, duracaoSegundos: video.duracaoSegundos }}
            buscarLink={() => linkDoVideoDoExercicio(exercicio.id)} emRepeticao altura={ALTURA_DO_VIDEO} />
        </View>
        <View style={[estilos.detalhes, emColunas ? estilos.metade : null]}>
          <View style={estilos.textos}>
            <Texto numerico>{`${video.duracaoSegundos} s · ${tamanhoDoVideo(video.tamanho)}`}</Texto>
            <Texto variante="suave" numerico>{`Enviado em ${dataHoraParaTela(video.enviadoEm)}`}</Texto>
          </View>
          <ErrosDoEnvio erros={erros} />
          {podeAlterar ? (
            <LinhaDeAcoes>
              {tentarDeNovo}
              {envia ? <Botao rotulo="Trocar vídeo" tipo="secundario" Icone={Video} carregando={etapa.tipo === 'lendo'} aoTocar={escolher} /> : null}
              <Botao rotulo="Remover vídeo" tipo="perigo" Icone={Trash2} desabilitado={ocupado} motivo={ocupado ? 'Aguarde o envio terminar.' : undefined}
                aoTocar={() => setConfirmarRemocao(true)} />
            </LinhaDeAcoes>
          ) : null}
          {podeAlterar ? (
            <View style={estilos.textos}>
              <Texto variante="pequeno">Trocar ou remover vale também para os planos já publicados.</Texto>
              {envia ? <Texto variante="pequeno">{AVISO_DE_AUTORIZACAO}</Texto> : null}
              {linhaDoUso}
            </View>
          ) : null}
        </View>
      </View>
    );
  } else {
    corpo = (
      <>
        <AreaDeEnvio testID="area-do-video" Icone={Video} oQue="o vídeo" botao="Enviar vídeo" formatos="Vídeo do celular ou MP4" limite={`até ${VIDEO_DO_EXERCICIO.segundos} s, sem som`}
          aoEscolher={escolher} aoSoltar={soltar} carregando={etapa.tipo === 'lendo'} erros={erros} acoes={tentarDeNovo}>
          <Texto variante="pequeno" style={estilos.centro}>{AVISO_DE_AUTORIZACAO}</Texto>
        </AreaDeEnvio>
        <View style={estilos.textos}>
          <Texto variante="suave">O aluno vê este vídeo antes do link do YouTube, e depois de aberto uma vez ele toca sem internet.</Texto>
          {linhaDoUso}
        </View>
      </>
    );
  }

  return (
    <Cartao titulo="Vídeo próprio" nivel={3}>
      {corpo}
      <FolhaDeCorte aberta={etapa.tipo === 'cortando'} uri={uriDoCorte ?? ''} duracaoMs={etapa.tipo === 'cortando' ? etapa.duracaoMs : 0} maximoMs={MAXIMO_MS}
        cortando={etapa.tipo === 'cortando' && etapa.progresso !== null} progresso={etapa.tipo === 'cortando' ? etapa.progresso : null} cancelavel
        erro={etapa.tipo === 'cortando' ? erro : null} aoUsar={(j) => void usarTrecho(j)} aoCancelar={desistir} />
      <PainelConfirmacao visivel={confirmarRemocao} titulo="Remover o vídeo?"
        mensagem={`O vídeo some para os alunos, inclusive nos planos já publicados.${exercicio?.videoUrl ? ' O link do YouTube volta a aparecer.' : ''}`}
        rotuloConfirmar="Remover" perigo carregando={removendo} aoConfirmar={remover} aoCancelar={() => setConfirmarRemocao(false)} />
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  andamento: { minHeight: 200, borderWidth: 1, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center', gap: espaco(1.5), padding: espaco(2) },
  barra: { width: '100%', maxWidth: 320 },
  centro: { textAlign: 'center' },
  noCentro: { alignSelf: 'center' },
  empilhado: { gap: espaco(2) },
  ladoALado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) },
  metade: { flex: 1, minWidth: 0 },
  detalhes: { gap: espaco(2) },
  textos: { gap: espaco(0.5) },
});
