import { Pause, Play, Plus, Square } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { abrirNaPrincipal, pedirPelaPrincipal } from '../../desktop/painelFlutuante';
import { agirNoRelogio, usePassou, useRelogio } from '../../desktop/relogioDesktop';
import { textoDaDuracao } from '../../dominio/agendaPresencial';
import { textoDaAtualizacao } from '../../dominio/copiaDoInicio';
import { compromissosDoPainel, DIAS_DOS_COMPROMISSOS, tarefasDoPainel, type DestinoDoPainel, type ResumoDoPainel } from '../../dominio/painelFlutuante';
import { contagemEmTexto, numerosDoFoco, restanteEm, temporizadorEmTexto, type AcaoDoRelogio, type Contagem } from '../../dominio/relogio';
import { TITULO_MAXIMO } from '../../dominio/tarefas';
import { ErroPonteDesktop } from '../../plataforma/ponteDesktop';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CaixaRedonda } from '../../ui/CaixaRedonda';
import { Campo } from '../../ui/Campo';
import { IconeBotao } from '../../ui/IconeBotao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { usePedidoDaTarefa } from '../tarefas/usePedidoDaTarefa';

// As três abas do painel. O erro aparece numa linha na própria aba: o painel não tem avisos flutuantes.

const textoDaFalha = (e: unknown) => (e instanceof ErroPonteDesktop && e.codigo === 'PEDIDO_DO_PAINEL' ? e.mensagem : 'Não deu certo. Tente de novo.');
const abrir = (destino: DestinoDoPainel) => void abrirNaPrincipal(destino).catch(() => undefined);

const Erro = ({ texto }: { texto: string | null }) => {
  const { cores } = useTema();
  return texto ? <Texto accessibilityRole="alert" variante="pequeno" cor={cores.perigo}>{texto}</Texto> : null;
};

function Linha({ rotulo, aoTocar, children }: { rotulo: string; aoTocar: () => void; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} onPress={aoTocar}
      style={(e) => [estilos.linha, { borderBottomColor: cores.divisor }, sobre(e) && { backgroundColor: cores.sobre }]}>
      {children}
    </Pressable>
  );
}

export function AbaHoje({ resumo, oculto }: { resumo: ResumoDoPainel; oculto: boolean }) {
  const { atualizadoEm, semConexao, hoje } = resumo;
  const compromissos = compromissosDoPainel(resumo, oculto);
  const numeros = ([
    ['Para revisar', resumo.paraRevisar, 'ATUALIZACOES'],
    ['Mensagens não lidas', resumo.naoLidas, 'MENSAGENS'],
    ['Inscrições novas', resumo.interessados, 'INTERESSADOS'],
  ] as const).filter(([, numero]) => numero !== null);
  const situacao = [semConexao ? 'Sem conexão' : null, atualizadoEm ? textoDaAtualizacao(atualizadoEm, hoje) : null].filter(Boolean).join(' · ');
  return (
    <View style={estilos.grupos}>
      {situacao ? <Texto variante="pequeno">{situacao}</Texto> : atualizadoEm === null ? <Texto variante="pequeno">Carregando o resumo</Texto> : null}
      {resumo.compromissos ? (
        <View>
          <Texto variante="rotulo" nivel={2}>Próximos compromissos</Texto>
          {compromissos.length ? compromissos.map((c) => (
            <Linha key={c.id} rotulo={`${c.quando}, ${c.titulo}. Abrir a agenda`} aoTocar={() => abrir('AGENDA')}>
              <View style={estilos.textos}>
                <Texto numberOfLines={2}>{c.titulo}</Texto>
                <Texto variante="pequeno">{c.quando}</Texto>
              </View>
            </Linha>
          )) : <Texto variante="suave" style={estilos.vazio}>{`Nada nos próximos ${DIAS_DOS_COMPROMISSOS} dias.`}</Texto>}
        </View>
      ) : null}
      {numeros.length ? (
        <View>
          {numeros.map(([rotulo, numero, destino]) => (
            <Linha key={destino} rotulo={`${rotulo}: ${numero}`} aoTocar={() => abrir(destino)}>
              <Texto style={estilos.textos}>{rotulo}</Texto>
              <Texto numerico variante="subtitulo">{String(numero)}</Texto>
            </Linha>
          ))}
        </View>
      ) : null}
      <Botao rotulo="Abrir o Overtraining" tipo="secundario" aoTocar={() => abrir('INICIO')} />
    </View>
  );
}

export function AbaTarefas({ resumo, oculto }: { resumo: ResumoDoPainel; oculto: boolean }) {
  const { cores } = useTema();
  const { pedido, criada } = usePedidoDaTarefa();
  const [titulo, setTitulo] = useState('');
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Concluídas daqui que o resumo ainda traz: a bolinha segue marcada até a principal publicar a lista sem elas.
  const [marcadas, setMarcadas] = useState<readonly string[]>([]);
  const [desfazer, setDesfazer] = useState<string | null>(null);
  const tarefas = tarefasDoPainel(resumo, oculto);
  const sumiram = marcadas.filter((id) => !tarefas.some((t) => t.id === id));
  if (resumo.tarefas && sumiram.length) setMarcadas(marcadas.filter((id) => !sumiram.includes(id)));

  const criar = async () => {
    const limpo = titulo.trim();
    if (criando || !limpo) return;
    setCriando(true);
    setErro(null);
    try {
      // Nova tentativa do mesmo título leva o mesmo `pedidoId`: a resposta perdida não cria duas.
      await pedirPelaPrincipal({ tipo: 'CRIAR_TAREFA', titulo: limpo, pedidoId: pedido({ titulo: limpo }).pedidoId });
      criada();
      setTitulo('');
    } catch (e) {
      setErro(textoDaFalha(e));
    }
    setCriando(false);
  };

  // Uma resposta por vez em cada tarefa: o segundo toque não manda reabrir com o concluir a caminho.
  const emVoo = useRef(new Set<string>());
  const marcar = async (id: string, feita: boolean) => {
    if (emVoo.current.has(id)) return;
    emVoo.current.add(id);
    setErro(null);
    setDesfazer(null);
    setMarcadas((m) => (feita ? [...m, id] : m.filter((x) => x !== id)));
    try {
      await pedirPelaPrincipal({ tipo: feita ? 'CONCLUIR_TAREFA' : 'REABRIR_TAREFA', id });
      if (feita) setDesfazer(id);
    } catch (e) {
      setErro(textoDaFalha(e));
      setMarcadas((m) => (feita ? m.filter((x) => x !== id) : m));
      if (!feita) setDesfazer(id);
    }
    emVoo.current.delete(id);
  };

  return (
    <View style={estilos.grupos}>
      <Campo rotulo="Nova tarefa" rotuloOculto placeholder="Nova tarefa" valor={titulo} aoMudar={(t) => { setTitulo(t); setErro(null); }}
        maxLength={TITULO_MAXIMO} editable={!criando} blurOnSubmit={false} onSubmitEditing={() => void criar()} returnKeyType="done" autoComplete="off"
        acao={criando ? <View style={estilos.enviando}><ActivityIndicator size="small" color={cores.texto} accessibilityLabel="Criando tarefa" /></View>
          : <IconeBotao Icone={Plus} rotulo="Criar tarefa" cor={cores.acao} aoTocar={() => void criar()} />} />
      <Erro texto={erro} />
      {desfazer ? (
        <View style={estilos.desfazer}>
          <Texto accessibilityRole="alert" style={estilos.textos}>Tarefa concluída.</Texto>
          <Botao rotulo="Desfazer" tipo="secundario" tamanho="pequeno" aoTocar={() => void marcar(desfazer, false)} />
        </View>
      ) : null}
      {!resumo.tarefas ? <Texto variante="suave">{resumo.semConexao ? 'Sem conexão. As tarefas aparecem quando a internet voltar.' : 'Carregando as tarefas'}</Texto>
        : !tarefas.length ? <Texto variante="suave" style={estilos.vazio}>Nenhuma tarefa aberta.</Texto> : (
          <View role="list">
            {tarefas.map((t) => (
              <View key={t.id} role="listitem" style={[estilos.tarefa, { borderBottomColor: cores.divisor }]}>
                <CaixaRedonda rotulo={`Concluir ${t.titulo}`} marcado={marcadas.includes(t.id)} aoMudar={() => void marcar(t.id, !marcadas.includes(t.id))} />
                <View style={estilos.textos}>
                  <Texto numberOfLines={3}>{t.titulo}</Texto>
                  {t.legenda ? <Texto variante="pequeno" numberOfLines={1} cor={t.atrasada ? cores.atencao : undefined}>{t.legenda}</Texto> : null}
                </View>
              </View>
            ))}
          </View>
        )}
      <Botao rotulo="Abrir no app" tipo="secundario" aoTocar={() => abrir('TAREFAS')} />
    </View>
  );
}

const DURACOES = [15, 25, 50];
const PAUSA = 5;

function Tempo({ contagem, rotulo, grande }: { contagem: Contagem; rotulo: string; grande?: boolean }) {
  const passou = usePassou(contagem.rodando);
  return <Texto numerico variante={grande ? 'destaque' : 'numero'} accessibilityLabel={`${rotulo}: ${contagemEmTexto(restanteEm(contagem, passou))}`}>{contagemEmTexto(restanteEm(contagem, passou))}</Texto>;
}

export function AbaFocoDoPainel({ oculto }: { oculto: boolean }) {
  const { visao } = useRelogio();
  const [erro, setErro] = useState<string | null>(null);
  if (!visao) return <Texto variante="suave">Abrindo o relógio</Texto>;
  const agir = (acao: AcaoDoRelogio) => { setErro(null); void agirNoRelogio(acao).catch((e) => setErro(textoDaFalha(e))); };
  const { foco } = visao;
  const contando = foco?.fase === 'FOCO' || foco?.fase === 'PAUSA';
  const temporizadores = visao.temporizadores.filter((t) => t.contagem);
  return (
    <View style={estilos.grupos}>
      {contando ? (
        <View style={estilos.centro}>
          <Texto variante="rotulo" nivel={2}>{foco.fase === 'PAUSA' ? 'Pausa' : 'Em foco'}</Texto>
          {foco.tarefa && foco.fase === 'FOCO' ? <Texto numberOfLines={2}>{oculto ? 'Tarefa' : foco.tarefa.titulo}</Texto> : null}
          <Tempo contagem={foco.contagem} rotulo="Tempo restante" grande />
          <View style={estilos.botoes}>
            <Botao rotulo={foco.contagem.rodando ? 'Pausar' : 'Continuar'} Icone={foco.contagem.rodando ? Pause : Play} aoTocar={() => agir({ tipo: foco.contagem.rodando ? 'FOCO_PAUSAR' : 'FOCO_RETOMAR' })} />
            <Botao rotulo="Encerrar" tipo="secundario" Icone={Square} aoTocar={() => agir({ tipo: 'FOCO_ENCERRAR' })} />
          </View>
        </View>
      ) : foco ? (
        <View style={estilos.centro}>
          <Texto variante="rotulo" nivel={2}>{foco.fase === 'FIM_DA_PAUSA' ? 'A pausa acabou' : 'Sessão concluída'}</Texto>
          <View style={estilos.botoes}>
            {foco.fase === 'FIM_DO_FOCO' && foco.pausaMinutos ? <Botao rotulo={`Pausa de ${foco.pausaMinutos} min`} aoTocar={() => agir({ tipo: 'PAUSA_INICIAR' })} /> : null}
            <Botao rotulo="Encerrar" tipo="secundario" aoTocar={() => agir({ tipo: 'FOCO_ENCERRAR' })} />
          </View>
        </View>
      ) : (
        <View style={estilos.centro}>
          <Texto variante="rotulo" nivel={2}>Começar o foco</Texto>
          <View style={estilos.botoes}>
            {DURACOES.map((minutos) => (
              <Botao key={minutos} rotulo={`${minutos} min`} tipo="secundario" rotuloAcessivel={`Começar ${minutos} minutos de foco`}
                aoTocar={() => agir({ tipo: 'FOCO_INICIAR', minutos, pausaMinutos: PAUSA, tarefa: null })} />
            ))}
          </View>
        </View>
      )}
      <Erro texto={erro} />
      {temporizadores.length ? (
        <View>
          <Texto variante="rotulo" nivel={2}>Temporizadores</Texto>
          {temporizadores.map((t) => (
            <View key={t.id} style={estilos.temporizador}>
              <Texto style={estilos.textos} numberOfLines={1}>{(!oculto && t.nome) || temporizadorEmTexto(t.segundos)}</Texto>
              <Tempo contagem={t.contagem!} rotulo="Restante" />
            </View>
          ))}
        </View>
      ) : null}
      <Texto variante="suave">{`Hoje: ${textoDaDuracao(numerosDoFoco(visao).hoje)} de ${textoDaDuracao(visao.metaMinutos)}`}</Texto>
      <Botao rotulo="Abrir no app" tipo="secundario" aoTocar={() => abrir('FOCO')} />
    </View>
  );
}

const estilos = StyleSheet.create({
  grupos: { gap: espaco(2) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 44, paddingVertical: espaco(1), borderBottomWidth: 1 },
  textos: { flex: 1, minWidth: 0 },
  vazio: { paddingVertical: espaco(1) },
  enviando: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  desfazer: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  tarefa: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), marginLeft: -11, paddingVertical: espaco(0.5), borderBottomWidth: 1 },
  centro: { alignItems: 'center', gap: espaco(1) },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: espaco(1) },
  temporizador: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 44 },
});
