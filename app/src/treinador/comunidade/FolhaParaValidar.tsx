import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, type TextInput, useWindowDimensions, View } from 'react-native';

import { linkDaTentativaDaEquipe, listarFilaDeValidacao, recusarTentativa, validarTentativa } from '../../api/comunidade';
import type { CorrecaoDeTentativa, FilaDeValidacao, TentativaDoCampeonato, TentativaParaValidar } from '../../api/comunidadeTipos';
import { foiCorrigida, oQueVale, seloDaTentativa, semCarga, textoDaMarca, textoDoMotivoDaRecusa } from '../../dominio/campeonatoDeMarca';
import { errosDaCorrecao, MOTIVOS_DA_RECUSA, OBSERVACAO_DA_RECUSA_MAXIMA, proximaDaFila } from '../../dominio/desafios';
import { dataHoraParaTela } from '../../dominio/formatos';
import type { UnidadeDeCarga } from '../../dominio/unidadeDeCarga';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_DUAS_COLUNAS } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { codigoApi, focarPrimeiroComErro, separarErros } from '../../ui/erros';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeDado, ListaDeDados, SubtituloDeDados } from '../../ui/ListaDeDados';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { VideoDoTreino } from '../treinoConcluido/VideoDoTreino';
import { CampoDaCarga } from './CampoDaCarga';
import { focarNaWeb } from './focarNaWeb';

const LARGURA_DA_FILA = 1100;

/** O que se está decidindo sobre a tentativa aberta: some ao passar para outra (o `id` não bate). */
interface Decisao {
  id: string; modo: 'ver' | 'corrigir' | 'recusar'; cargaKg: number | null; repeticoes: number | null; motivo: string | null; observacao: string; tentou: boolean;
}
const decisaoInicial = (t: TentativaParaValidar): Decisao =>
  ({ id: t.id, modo: 'ver', cargaKg: t.cargaKg, repeticoes: t.repeticoes, motivo: null, observacao: '', tentou: false });

/**
 * A fila "Para validar": o vídeo grande ao lado do que o aluno declarou, das regras e das tentativas anteriores, e as três
 * decisões no rodapé. Decidiu, abre a próxima (`proximaDaFila`); acabou, fecha. A `Folha` fica montada ao trocar de vídeo.
 * O endereço do vídeo só é pedido no toque. Corrigir e recusar são etapas da própria folha: o valor enviado continua à vista.
 */
export function FolhaParaValidar({ fila, campeonato, aoMudar, aoFechar }: {
  fila: FilaDeValidacao;
  /** Começar pelo primeiro vídeo deste campeonato; nulo = o primeiro da fila. */
  campeonato: string | null;
  aoMudar: (nova: FilaDeValidacao) => void;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const unidade = useUnidadeDeCarga();
  const { width, height } = useWindowDimensions();
  const { itens } = fila;
  const [id, setId] = useState(() => (itens.find((t) => t.desafioId === campeonato) ?? itens[0]).id);
  const indice = Math.max(0, itens.findIndex((t) => t.id === id));
  const t = itens[indice];
  const [guardada, setGuardada] = useState(() => decisaoInicial(t));
  const d = guardada.id === t.id ? guardada : decisaoInicial(t);
  const mudar = (parte: Partial<Decisao>) => { setErro({ campos: {}, geral: null }); setGuardada({ ...d, ...parte }); };
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<{ campos: Record<string, string>; geral: string | null }>({ campos: {}, geral: null });
  const ancora = useRef<View>(null);
  const campoCarga = useRef<TextInput>(null);
  const campoRepeticoes = useRef<TextInput>(null);
  const motivos = useRef<{ focus: () => void }>(null);

  // A cada vídeo o foco vai ao título (o botão tocado pode ter sumido), como no `ModalDaCobranca`.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const titulo = (ancora.current as unknown as HTMLElement | null)?.closest('[role="dialog"]')?.querySelector<HTMLElement>('[role="heading"]');
    if (!titulo) return;
    titulo.tabIndex = -1;
    titulo.focus();
  }, [t.id]);

  const irPara = (i: number) => { setErro({ campos: {}, geral: null }); setId(itens[i].id); };
  const voltar = (rotulo: string) => { mudar({ modo: 'ver', cargaKg: t.cargaKg, repeticoes: t.repeticoes, motivo: null, observacao: '', tentou: false }); setTimeout(() => focarNaWeb(rotulo), 0); };

  const decidir = async (chamar: () => Promise<FilaDeValidacao>, feito: string) => {
    if (enviando) return;
    setEnviando(true);
    setErro({ campos: {}, geral: null });
    try {
      let nova: FilaDeValidacao;
      let jaDecidida = false;
      try {
        nova = await chamar();
      } catch (e) {
        if (codigoApi(e) !== 'TENTATIVA_JA_DECIDIDA') throw e;
        jaDecidida = true;
        nova = await listarFilaDeValidacao();
      }
      const proxima = proximaDaFila(itens, t.id, nova.itens);
      const fim = proxima ? '' : ' Não há mais vídeos para validar.';
      if (jaDecidida) avisar(`Outra pessoa da equipe já decidiu este vídeo. A decisão dela continua valendo.${fim}`, 'atencao');
      else avisar(`${feito}${fim}`, 'sucesso');
      if (proxima) setId(proxima);
      else aoFechar();
      aoMudar(nova);
    } catch (e) {
      const separado = separarErros(e, d.modo === 'corrigir' ? ['cargaKg', 'repeticoes'] : d.modo === 'recusar' ? ['observacao'] : []);
      setErro(separado);
    }
    setEnviando(false);
  };

  const pesoDoCorpo = semCarga(t);
  const errosDoCampo = d.modo === 'corrigir' ? errosDaCorrecao(d, t, unidade) : {};
  const erroDe = (campo: 'cargaKg' | 'repeticoes') => (d.tentou ? errosDoCampo[campo] : undefined) ?? erro.campos[campo];
  const semMudanca = d.cargaKg === t.cargaKg && d.repeticoes === t.repeticoes;
  const corrigir = () => {
    mudar({ tentou: true });
    if (Object.keys(errosDoCampo).length) return focarPrimeiroComErro(errosDoCampo as Record<string, string>, [['cargaKg', campoCarga], ['repeticoes', campoRepeticoes]]);
    const correcao: CorrecaoDeTentativa = {
      ...(d.cargaKg !== null && d.cargaKg !== t.cargaKg ? { cargaKg: d.cargaKg } : null),
      ...(d.repeticoes !== null && d.repeticoes !== t.repeticoes ? { repeticoes: d.repeticoes } : null),
    };
    void decidir(() => validarTentativa(t.id, correcao), 'Vídeo validado com a correção.');
  };

  const duasColunas = width >= LARGURA_DUAS_COLUNAS;
  const altura = Math.round(duasColunas ? Math.min(600, Math.max(280, height * 0.6)) : Math.min(480, height * 0.42));

  const acoes = d.modo === 'corrigir' ? (
    <>
      <Botao rotulo="Voltar" tipo="secundario" desabilitado={enviando} aoTocar={() => voltar('Corrigir e validar')} />
      <Botao rotulo="Validar com a correção" tipo="primario" carregando={enviando} desabilitado={semMudanca} motivo="Mude a carga ou as repetições."
        aoTocar={corrigir} />
    </>
  ) : d.modo === 'recusar' ? (
    <>
      <Botao rotulo="Voltar" tipo="secundario" desabilitado={enviando} aoTocar={() => voltar('Recusar')} />
      <Botao rotulo="Recusar vídeo" tipo="perigo" carregando={enviando} desabilitado={!d.motivo} motivo="Escolha o motivo."
        aoTocar={() => void decidir(() => recusarTentativa(t.id, { motivo: d.motivo as string, observacao: d.observacao.trim() || null }), 'Vídeo recusado.')} />
    </>
  ) : (
    <>
      <Botao rotulo="Recusar" tipo="perigo" desabilitado={enviando}
        aoTocar={() => { mudar({ modo: 'recusar' }); setTimeout(() => motivos.current?.focus(), 0); }} />
      <Botao rotulo="Corrigir e validar" tipo="secundario" desabilitado={enviando} aoTocar={() => mudar({ modo: 'corrigir' })} />
      <Botao rotulo="Validar" tipo="primario" carregando={enviando} aoTocar={() => void decidir(() => validarTentativa(t.id, {}), 'Vídeo validado.')} />
    </>
  );

  return (
    <Folha visivel titulo="Para validar" subtitulo={`${t.alunoNome} · ${indice + 1} de ${fila.total}`} largura={LARGURA_DA_FILA} telaCheiaNoCelular
      acaoNoTopo={itens.length > 1 ? (
        <View style={estilos.navegar}>
          <IconeBotao Icone={ChevronLeft} rotulo="Vídeo anterior" moldura desabilitado={enviando || indice === 0} motivo="Este é o primeiro da fila." aoTocar={() => irPara(indice - 1)} />
          <IconeBotao Icone={ChevronRight} rotulo="Próximo vídeo" moldura desabilitado={enviando || indice === itens.length - 1} motivo="Este é o último da fila." aoTocar={() => irPara(indice + 1)} />
        </View>
      ) : undefined}
      statusDoRodape={erro.geral ? <MensagemErro texto={erro.geral} /> : undefined}
      rodape={acoes} aoFechar={aoFechar}>
      <View ref={ancora} collapsable={false} style={[estilos.colunas, duasColunas && estilos.ladoALado]}>
        <View style={duasColunas ? estilos.video : undefined}>
          <VideoDoTreino key={t.id} midia={{ id: t.id, duracaoSegundos: null }} altura={altura} buscarLink={() => linkDaTentativaDaEquipe(t.id)} />
        </View>
        <View style={[estilos.dados, duasColunas && estilos.dadosAoLado]}>
          <View>
            <Texto variante="suave">{d.modo === 'ver' ? 'O aluno declarou' : 'Enviado pelo aluno'}</Texto>
            <Texto variante="titulo" numerico>{textoDaMarca(t.cargaKg, t.repeticoes, t.criterio, unidade)}</Texto>
          </View>
          {t.lesaoAtiva ? <Alerta tom="atencao" texto="Este aluno tem lesão ou dor ativa nos Cuidados de saúde." /> : null}

          {d.modo === 'corrigir' ? (
            <CamposEmLinha>
              {pesoDoCorpo ? null : (
                <CampoDaCarga ref={campoCarga} rotulo="Carga certa" valor={d.cargaKg} aoMudar={(cargaKg) => mudar({ cargaKg })} erro={erroDe('cargaKg')} autoFocus />
              )}
              <CampoNumerico ref={campoRepeticoes} rotulo="Repetições certas" inteiro valor={d.repeticoes} aoMudar={(repeticoes) => mudar({ repeticoes })}
                erro={erroDe('repeticoes')} autoFocus={pesoDoCorpo} />
            </CamposEmLinha>
          ) : null}
          {d.modo === 'recusar' ? (
            <View style={estilos.grupo}>
              <EscolhaEmCartoes ref={motivos} rotulo="Motivo da recusa" valor={d.motivo} aoMudar={(motivo) => mudar({ motivo })}
                opcoes={MOTIVOS_DA_RECUSA.map((valor) => ({ valor: valor as string, titulo: textoDoMotivoDaRecusa(valor) }))} />
              <Campo rotulo="Recado para o aluno (opcional)" valor={d.observacao} aoMudar={(observacao) => mudar({ observacao })} linhas={2}
                maxLength={OBSERVACAO_DA_RECUSA_MAXIMA} erro={erro.campos.observacao} />
            </View>
          ) : null}

          <ListaDeDados>
            <LinhaDeDado rotulo="Campeonato" valor={t.titulo} />
            <LinhaDeDado rotulo="Exercício" valor={t.exercicioNome} />
            <LinhaDeDado rotulo="O que vale" valor={oQueVale(t, unidade)} numerico />
            <LinhaDeDado rotulo="Enviado em" valor={dataHoraParaTela(t.enviadaEm)} numerico />
          </ListaDeDados>
          <View style={estilos.grupo}>
            <SubtituloDeDados>Regras</SubtituloDeDados>
            <Texto>{t.regras}</Texto>
          </View>
          {t.anteriores.length ? <Anteriores tentativas={t.anteriores} criterio={t.criterio} unidade={unidade} /> : null}
        </View>
      </View>
    </Folha>
  );
}

function Anteriores({ tentativas, criterio, unidade }: { tentativas: TentativaDoCampeonato[]; criterio: TentativaParaValidar['criterio']; unidade: UnidadeDeCarga }) {
  const { cores } = useTema();
  return (
    <View>
      <SubtituloDeDados>Tentativas anteriores</SubtituloDeDados>
      {tentativas.map((a) => {
        const selo = seloDaTentativa(a.situacao);
        const nota = a.situacao === 'RECUSADA' ? [textoDoMotivoDaRecusa(a.motivo), a.observacao].filter(Boolean).join('. ')
          : foiCorrigida(a) ? `Enviada como ${textoDaMarca(a.cargaKg, a.repeticoes, criterio, unidade)}` : null;
        return (
          <View key={a.id} style={[estilos.anterior, { borderBottomColor: cores.divisor }]}>
            <View style={estilos.anteriorTexto}>
              <Texto numerico>{textoDaMarca(a.cargaValidadaKg ?? a.cargaKg, a.repeticoesValidadas ?? a.repeticoes, criterio, unidade)}</Texto>
              {nota ? <Texto variante="pequeno" numerico>{nota}</Texto> : null}
            </View>
            <Selo texto={selo.texto} tipo={selo.tipo} />
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  navegar: { flexDirection: 'row', gap: espaco(0.5) },
  colunas: { gap: espaco(2) },
  ladoALado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  video: { flex: 3, minWidth: 0 },
  dados: { gap: espaco(3) },
  dadosAoLado: { flex: 2, minWidth: 0 },
  grupo: { gap: espaco(1) },
  anterior: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5), paddingVertical: espaco(1), borderBottomWidth: StyleSheet.hairlineWidth },
  anteriorTexto: { flexShrink: 1, minWidth: 0 },
});
