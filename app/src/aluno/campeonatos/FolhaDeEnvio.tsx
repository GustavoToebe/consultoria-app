import { Film, Trash2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import type { Desafio, MarcaDoDesafio } from '../../api/comunidadeTipos';
import {
  errosDaTentativa, formatoDeVideoAceito, motivoSemEnvio, oQueVale, prazoDoEnvio, rascunhoVazio, semCarga, tentativasUsadas, VIDEO_DE_OUTRO_FORMATO, type ErrosDaTentativa,
} from '../../dominio/campeonatoDeMarca';
import { problemaDaMidia, type MidiaEscolhida } from '../../dominio/salvarTreino';
import { textoDaDuracaoAoVivo } from '../../dominio/treinoAoVivo';
import { kgParaTela, mascaraDaCarga, telaParaKg } from '../../dominio/unidadeDeCarga';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { focarPrimeiroComErro } from '../../ui/erros';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { FotoRecusada } from '../atualizacao/fotos/prepararFoto';
import { Alerta } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { useVideoComCorte } from '../salvar/useVideoComCorte';
import { chaveDaTentativa, esquecerRascunho, guardarRascunho, lerRascunho, soltarVideo, type RascunhoDaTentativa } from '../../offline/rascunhosDeTentativa';

interface Props {
  desafio: Desafio;
  marca: MarcaDoDesafio;
  /** Dono do rascunho guardado no aparelho. */
  usuarioId: string;
  online: boolean;
  enviando: boolean;
  /** Falha do último envio; o que foi preenchido continua aqui. */
  erro: string | null;
  aoEnviar: (r: RascunhoDaTentativa) => void;
  aoFechar: () => void;
}

/**
 * "Enviar marca": carga, repetições e o vídeo (o seletor e o corte do vídeo do treino). Monta só aberta; o que se preenche fica no
 * rascunho guardado no aparelho a cada mudança. Fechar durante o envio não o interrompe. Sem internet dá para preencher, nunca para enviar.
 */
export function FolhaDeEnvio({ desafio, marca, usuarioId, online, enviando, erro, aoEnviar, aoFechar }: Props) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const [form, setForm] = useState(() => lerRascunho(chaveDaTentativa(usuarioId, desafio.id)));
  const [descartando, setDescartando] = useState(false);
  const [falhaAoDescartar, setFalhaAoDescartar] = useState<string | null>(null);
  const [erros, setErros] = useState<ErrosDaTentativa>({});
  const [escolhendo, setEscolhendo] = useState(false);
  // O mais recente: o vídeo que chega depois de um `await` não desfaz o que foi digitado enquanto isso.
  const atual = useRef(form);
  // Texto que não é número ("6x2") não vira valor: o campo mostra o erro e o envio espera.
  const legivel = useRef({ cargaKg: true, repeticoes: true });
  const refCarga = useRef<TextInput>(null);
  const refRepeticoes = useRef<TextInput>(null);
  const refVideo = useRef<View>(null);

  const mudar = (parcial: Partial<RascunhoDaTentativa>) => {
    atual.current = { ...atual.current, ...parcial };
    guardarRascunho(usuarioId, desafio, atual.current);
    setForm(atual.current);
    setErros((antes) => ({ ...antes, ...Object.fromEntries(Object.keys(parcial).map((k) => [k, undefined])) }));
  };
  const receber = (v: MidiaEscolhida) => {
    const problema = formatoDeVideoAceito(v.arquivo?.type || null) ? problemaDaMidia(v, []) : VIDEO_DE_OUTRO_FORMATO;
    if (problema) {
      soltarVideo(v);
      setErros((antes) => ({ ...antes, video: problema }));
      return;
    }
    soltarVideo(atual.current.video);
    mudar({ video: v });
  };
  const seletor = useVideoComCorte(receber);
  const escolher = async () => {
    if (escolhendo) return;
    setEscolhendo(true);
    try {
      const v = await seletor.escolher();
      if (v) receber(v);
    } catch (e) {
      setErros((antes) => ({ ...antes, video: e instanceof FotoRecusada ? e.message : 'Não deu para abrir o vídeo. Tente de novo.' }));
    } finally {
      setEscolhendo(false);
    }
  };
  const apagarVideo = () => {
    soltarVideo(form.video);
    mudar({ video: null });
  };
  const enviar = () => {
    const achados = errosDaTentativa({ ...form, temVideo: !!form.video }, marca, unidade);
    if (!legivel.current.cargaKg) achados.cargaKg = 'Número inválido.';
    if (!legivel.current.repeticoes) achados.repeticoes = 'Use só números inteiros.';
    setErros(achados);
    if (Object.keys(achados).length) focarPrimeiroComErro(achados, [['cargaKg', refCarga], ['repeticoes', refRepeticoes], ['video', refVideo]]);
    else aoEnviar(form);
  };

  // Só fecha depois de apagado: falhando, o painel continua aberto dizendo.
  const descartar = () => {
    setFalhaAoDescartar(null);
    esquecerRascunho(usuarioId, desafio.id).then(
      () => { setDescartando(false); aoFechar(); },
      () => setFalhaAoDescartar('Não foi possível apagar deste aparelho. Tente de novo.'),
    );
  };

  const motivo = motivoSemEnvio(desafio) ?? (online ? null : 'Sem conexão com a internet.');
  return (
    <Folha visivel titulo="Enviar marca" subtitulo={desafio.titulo} aoFechar={aoFechar}
      statusDoRodape={erro && !enviando ? <MensagemDeErro erro={erro} />
        : enviando ? <Texto accessibilityLiveRegion="polite">Enviando o vídeo. Não feche o app até terminar.</Texto> : null}
      rodape={<>
        <Botao rotulo="Fechar" tipo="secundario" aoTocar={aoFechar} />
        <Botao rotulo="Enviar marca" carregando={enviando} desabilitado={!!motivo} motivo={motivo ?? undefined} aoTocar={enviar} />
      </>}>
      <View style={estilos.blocos}>
        {online ? null : (
          <Alerta tom="atencao" titulo="Sem conexão"
            texto="Você pode preencher agora, mas a marca só vai quando a internet voltar e você tocar em Enviar marca. O que preencheu continua aqui para enviar depois." />
        )}
        <View style={estilos.bloco}>
          <Texto variante="bloco">{`${marca.exercicioNome} · ${oQueVale(marca, unidade)}`}</Texto>
          <Texto variante="suave" numerico>{`Tentativa ${Math.min(tentativasUsadas(desafio) + 1, marca.tentativasMaximas)} de ${marca.tentativasMaximas}. ${prazoDoEnvio(desafio)}`}</Texto>
        </View>
        <View pointerEvents={enviando ? 'none' : 'auto'} aria-busy={enviando || undefined} style={estilos.campos}>
          {semCarga(marca) ? null : (
            <View style={estilos.campo}>
              <CampoNumerico ref={refCarga} rotulo="Carga" sufixo={unidade} mascara={mascaraDaCarga(unidade)} valor={kgParaTela(form.cargaKg, unidade)}
                aoMudar={(v) => mudar({ cargaKg: telaParaKg(v, unidade) })} aoValidade={(ok) => { legivel.current.cargaKg = ok; }} erro={erros.cargaKg} />
            </View>
          )}
          <View style={estilos.campo}>
            <CampoNumerico ref={refRepeticoes} rotulo="Repetições" inteiro valor={form.repeticoes} aoMudar={(v) => mudar({ repeticoes: v })}
              aoValidade={(ok) => { legivel.current.repeticoes = ok; }} erro={erros.repeticoes} />
          </View>
        </View>
        <View style={estilos.bloco}>
          <Texto variante="rotulo" cor={cores.texto}>Vídeo</Texto>
          {form.video ? (
            <View style={[estilos.video, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
              <Film size={20} color={cores.textoSuave} aria-hidden />
              <Texto numerico style={estilos.nomeDoVideo}>{`Vídeo de ${textoDaDuracaoAoVivo(Math.round(form.video.duracaoSegundos ?? 0))}`}</Texto>
              <LinhaDeAcoes>
                <Botao ref={refVideo} rotulo="Trocar vídeo" tipo="secundario" tamanho="pequeno" carregando={escolhendo} desabilitado={enviando} aoTocar={() => void escolher()} />
                <Botao rotulo="Apagar vídeo" tipo="secundario" tamanho="pequeno" Icone={Trash2} desabilitado={enviando} aoTocar={apagarVideo} />
              </LinhaDeAcoes>
            </View>
          ) : (
            <LinhaDeAcoes>
              <Botao ref={refVideo} rotulo="Escolher vídeo" tipo="secundario" Icone={Film} carregando={escolhendo} aoTocar={() => void escolher()} />
            </LinhaDeAcoes>
          )}
          {erros.video ? <MensagemDeErro erro={erros.video} /> : null}
          <Texto>MP4 ou MOV, de até 30 segundos e 25 MB. Só a equipe vê, a não ser que você escolha mostrar aos participantes.</Texto>
        </View>
        {rascunhoVazio(form) ? null : (
          <LinhaDeAcoes>
            <Botao rotulo="Descartar" rotuloAcessivel="Descartar o que foi preenchido" tipo="secundario" Icone={Trash2} desabilitado={enviando} aoTocar={() => setDescartando(true)} />
          </LinhaDeAcoes>
        )}
        {desafio.descricao ? (
          <View style={estilos.bloco}>
            <Texto variante="secao" nivel={3}>Regras</Texto>
            <Texto>{desafio.descricao}</Texto>
          </View>
        ) : null}
      </View>
      {/* Dentro da folha: no iPhone um segundo Modal só abre por cima se nascer do primeiro. */}
      {seletor.folhaDeCorte}
      <PainelConfirmacao visivel={descartando} titulo="Descartar o que foi preenchido?" mensagem="A carga, as repetições e o vídeo escolhido saem deste aparelho. O vídeo da sua galeria continua lá."
        rotuloConfirmar="Descartar" perigo aoCancelar={() => { setDescartando(false); setFalhaAoDescartar(null); }} aoConfirmar={descartar}>
        {falhaAoDescartar ? <MensagemDeErro erro={falhaAoDescartar} /> : null}
      </PainelConfirmacao>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(3) },
  bloco: { gap: espaco(1) },
  campos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  campo: { flexGrow: 1, flexBasis: 140, minWidth: 0 },
  video: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  nomeDoVideo: { flexGrow: 1 },
});
