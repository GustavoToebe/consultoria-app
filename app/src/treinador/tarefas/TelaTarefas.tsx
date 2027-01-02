import { ListChecks, Plus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, type TextInput, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { Tarefa } from '../../api/tipos';
import { gruposDeTarefas, TITULO_MAXIMO } from '../../dominio/tarefas';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_LISTA } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { erroDeConexao, textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { IconeBotao } from '../../ui/IconeBotao';
import { MostrarMais, useMostrarMais } from '../../ui/MostrarMais';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { BotaoDoPainel } from '../painelFlutuante/BotaoDoPainel';
import { FolhaDaTarefa } from './FolhaDaTarefa';
import { LinhaDaTarefa } from './LinhaDaTarefa';
import { usePedidoDaTarefa } from './usePedidoDaTarefa';
import { useTarefas } from './useTarefas';

/** A linha que saiu do lugar leva o foco junto: ele vai à bolinha indicada ou, sem ela, ao campo (só se ninguém mais o pegou). */
function devolverFoco(id: string | undefined, campo: TextInput | null) {
  if (Platform.OS !== 'web') return;
  setTimeout(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const bolinha = id ? document.querySelector<HTMLElement>(`[data-tarefa="${id}"] [role="checkbox"]`) : null;
    if (bolinha) bolinha.focus();
    else campo?.focus();
  }, 50);
}

/**
 * Tarefas do treinador (app de computador): o campo cria com Enter e segue pronto para a próxima; a lista vem por quando
 * (Atrasadas, Hoje, Depois, Sem data) e as concluídas ficam recolhidas. Sem fila: sem internet a escrita falha com erro e nada se perde.
 */
export function TelaTarefas() {
  const hoje = useHojeEmBrasilia();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { dados, erro, recarregar, criar, concluir, reabrir } = useTarefas();
  const { pedido, criada } = usePedidoDaTarefa();
  const campo = useRef<TextInput>(null);
  const [titulo, setTitulo] = useState('');
  const [criando, setCriando] = useState(false);
  const [erroAoCriar, setErroAoCriar] = useState<string | null>(null);
  const [folha, setFolha] = useState<{ tarefa: Tarefa | null } | null>(null);
  // O que a bolinha mostra enquanto a resposta não chega; também é o que impede o segundo envio.
  const [emVoo, setEmVoo] = useState<Readonly<Record<string, boolean>>>({});
  const { limite, mostrarMais } = useMostrarMais('concluidas');

  const grupos = dados ? gruposDeTarefas(dados, hoje) : null;
  // shortcut: as abertas aparecem todas (lista pessoal, dezenas), paginar como as concluídas se alguém passar de umas centenas.
  const abertas = grupos ? [...grupos.atrasadas, ...grupos.hoje, ...grupos.depois, ...grupos.semData] : [];

  const criarRapida = async () => {
    if (criando) return;
    const limpo = titulo.trim();
    if (!limpo) { setErroAoCriar('Escreva o que precisa ser feito.'); campo.current?.focus(); return; }
    setCriando(true);
    setErroAoCriar(null);
    try {
      await criar(pedido({ titulo: limpo }));
      criada();
      setTitulo('');
      avisar('Tarefa criada.', 'sucesso');
    } catch (e) {
      setErroAoCriar(textoDoErro(e));
    }
    setCriando(false);
    campo.current?.focus();
  };

  const marcar = async (t: Tarefa, feita: boolean) => {
    if (t.id in emVoo) return;
    const posicao = abertas.findIndex((a) => a.id === t.id);
    const vizinha = (abertas[posicao + 1] ?? abertas[posicao - 1])?.id;
    setEmVoo((v) => ({ ...v, [t.id]: feita }));
    try {
      await (feita ? concluir(t.id) : reabrir(t.id));
      if (feita) avisar('Tarefa concluída.', 'sucesso', { rotulo: 'Desfazer', aoTocar: () => void marcar(t, false) });
      else avisar('Tarefa reaberta.');
      devolverFoco(feita ? vizinha : t.id, campo.current);
    } catch (e) {
      avisar(`Não deu para ${feita ? 'concluir' : 'reabrir'} a tarefa. ${textoDoErro(e)}`, 'perigo');
      if (!erroDeConexao(e)) recarregar();
    }
    setEmVoo(({ [t.id]: _, ...resto }) => resto);
  };

  const lista = (itens: readonly Tarefa[], atrasada = false) => (
    <View role="list">
      {itens.map((t) => <LinhaDaTarefa key={t.id} tarefa={t} hoje={hoje} atrasada={atrasada} marcada={emVoo[t.id] ?? !!t.concluidaEm}
        aoMarcar={() => void marcar(t, !t.concluidaEm)} aoAbrir={() => setFolha({ tarefa: t })} />)}
    </View>
  );
  const grupo = (nome: string, itens: readonly Tarefa[], atrasada = false) => (itens.length ? (
    <View style={estilos.grupo}>
      <Texto variante="rotulo" nivel={2}>{nome}</Texto>
      {lista(itens, atrasada)}
    </View>
  ) : null);

  return (
    <Tela bordas={['top']} largura={LARGURA_LISTA}>
      <Cabecalho titulo="Tarefas" descricao="A sua lista do que fazer, ligada ou não a um aluno ou interessado. Só você vê. As concluídas saem da lista depois de 90 dias." acoes={<BotaoDoPainel />} />
      {erro ? <MensagemErro texto={`${dados ? 'Não deu para atualizar as tarefas.' : 'Não deu para carregar as tarefas.'} ${textoDoErro(erro)}`} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!grupos ? (erro ? null : <Esqueleto texto="Carregando tarefas" cartoes={1} />) : (
        <Cartao style={estilos.cartao}>
          <View style={estilos.nova}>
            <View style={estilos.campo}>
              <Campo ref={campo} rotulo="Nova tarefa" rotuloOculto placeholder="Nova tarefa" valor={titulo} aoMudar={(t) => { setTitulo(t); setErroAoCriar(null); }} erro={erroAoCriar}
                maxLength={TITULO_MAXIMO} editable={!criando} blurOnSubmit={false} onSubmitEditing={() => void criarRapida()} returnKeyType="done" autoComplete="off"
                acao={criando ? <View style={estilos.enviando}><ActivityIndicator size="small" color={cores.texto} accessibilityLabel="Criando tarefa" /></View>
                  : <IconeBotao Icone={Plus} rotulo="Criar tarefa" cor={cores.acao} aoTocar={() => void criarRapida()} />} />
            </View>
            <Botao rotulo="Mais opções" rotuloAcessivel="Mais opções da nova tarefa" tipo="secundario" desabilitado={criando} motivo="Criando a tarefa." aoTocar={() => setFolha({ tarefa: null })} />
          </View>
          {grupo(grupos.atrasadas.length === 1 ? 'Atrasada' : 'Atrasadas', grupos.atrasadas, true)}
          {grupo('Hoje', grupos.hoje)}
          {grupo('Depois', grupos.depois)}
          {grupo('Sem data', grupos.semData)}
          {abertas.length ? null : <Vazio Icone={ListChecks} nivel={2} titulo={grupos.concluidas.length ? 'Tudo feito' : 'Nenhuma tarefa'}
            texto="Escreva acima o que precisa fazer e aperte Enter. Em Mais opções você põe o dia, a repetição e a pessoa." />}
          {grupos.concluidas.length ? (
            <View style={[estilos.concluidas, { borderTopColor: cores.divisor }]}>
              <SecaoRecolhivel titulo={`Concluídas · ${grupos.concluidas.length}`} seta="na-borda" nivel={2}>
                {lista(grupos.concluidas.slice(0, limite))}
                <MostrarMais limite={limite} total={grupos.concluidas.length} aoMostrarMais={mostrarMais} />
              </SecaoRecolhivel>
            </View>
          ) : null}
        </Cartao>
      )}
      {folha ? <FolhaDaTarefa tarefa={folha.tarefa} inicial={{ titulo: titulo.trim() }} aoFechar={() => setFolha(null)} aoSalvar={() => {
        if (!folha.tarefa) { setTitulo(''); criada(); }
        avisar(folha.tarefa ? 'Tarefa salva.' : 'Tarefa criada.', 'sucesso');
        setFolha(null);
      }} /> : null}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  // O vão entre grupos é o dobro do de dentro deles.
  cartao: { gap: espaco(3) },
  nova: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(1) },
  campo: { flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0 },
  enviando: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  grupo: { gap: espaco(0.5) },
  concluidas: { borderTopWidth: 1, paddingTop: espaco(1) },
});
