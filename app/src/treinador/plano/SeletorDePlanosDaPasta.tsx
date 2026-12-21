import { router, type Href } from 'expo-router';
import { ChevronDown } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { listarPastas } from '../../api/rotas';
import type { PastaResumo, PlanoResumo, TipoPlano } from '../../api/tipos';
import { DICA_NAO_SALVO } from '../../dominio/editorDaPasta';
import { PERMISSOES_DO_PLANO } from '../../dominio/permissoes';
import { opcoesDoSeletorDePlanos, pontoDoSelo, type OpcaoDoSeletor, type PontoDoSeletor } from '../../dominio/seletorDePlanosDaPasta';
import type { SeloDaLinhaDoPlano } from '../../dominio/linhaDoPlano';
import type { Cores } from '../../tema/tokens';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { EscolhaSuspensa, type GatilhoDaEscolha } from '../../ui/EscolhaSuspensa';
import { textoDoErro } from '../../ui/erros';
import { AvisoSairSemSalvar, useSairSemPerguntar } from '../../ui/GuardaDeSaida';
import { coresDoSegmento } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { FolhaNovoPlano, podeCriarPlano, rotaDoEditor } from '../CartaoPlanos';
import { usePlanosDaPasta } from '../usePlanosDaPasta';
import { preCarregarEditor } from './cacheDosPlanos';
import { useRolagem } from '../../ui/RolagemComTopo';
import { chaveDoItem, guardarRolagem, useItensDaSessao } from './sessaoDaPasta';
import { descartarItemDaPasta } from './usePlanoEditor';

const MENU: Record<TipoPlano, string> = { treino: 'Treinos desta pasta', dieta: 'Dietas desta pasta', mobilidade: 'Mobilidades desta pasta' };

interface Props {
  tipo: TipoPlano;
  /** O plano aberto no editor (o selo do tipo dele sai daqui, mais novo que a lista). Sem `pastaId`, nada aparece. */
  plano: PlanoResumo;
  /**
   * O editor não salva sozinho: com alteração pendente, trocar pergunta "Salvar e trocar / Descartar / Cancelar". Nulo =
   * o editor do destino ainda carrega (nada pendente; o pré-carregamento dos outros espera ele ficar pronto).
   */
  editor: { pendente: boolean; salvar: () => Promise<boolean>; falhaAoSalvar: () => string | null } | null;
  /** Celular (a barra do editor): as opções dividem a largura. */
  compacto?: boolean;
}

/** Largura fixa de cada opção no PC: "Mobilidade", o ponto e a seta do menu cabem; trocar de plano não mexe em nada. */
const LARGURA_DA_OPCAO = 148;
const TAMANHO_DO_PONTO = 8;
/** O indicador da opção aberta desliza até a nova (curto; sem animação com "Reduzir animações"). */
const DURACAO_DO_INDICADOR = 180;

/** `naoSalvo` (18/12): a aba tem alteração que o servidor ainda não tem; vale por cima do selo do plano. */
type PontoDaAba = PontoDoSeletor | 'naoSalvo';

function corDoPonto(ponto: PontoDaAba, cores: Pick<Cores, 'atencao' | 'sucesso' | 'bordaCampo'>) {
  return ponto === 'rascunho' || ponto === 'naoSalvo' ? cores.atencao : ponto === 'naoCriado' ? cores.bordaCampo : cores.sucesso;
}

/** Ponto de estado de tamanho fixo (cheio, ou anel em "agendado" e "não criado"); sem estado, o lugar fica vazio. */
function Ponto({ ponto }: { ponto: PontoDaAba | null }) {
  const { cores } = useTema();
  if (!ponto) return <View style={estilos.ponto} />;
  const cor = corDoPonto(ponto, cores);
  const anel = ponto === 'agendado' || ponto === 'naoCriado';
  return <View aria-hidden testID={`ponto-${ponto}`} style={[estilos.ponto, anel ? { borderWidth: 2, borderColor: cor } : { backgroundColor: cor }]} />;
}

/** Web: o estado na dica do navegador (`title`); no toque ele vai no nome acessível e no menu. */
function dicaNaWeb(no: unknown, texto: string | undefined) {
  if (Platform.OS !== 'web' || !no || typeof (no as HTMLElement).setAttribute !== 'function') return;
  if (texto) (no as HTMLElement).setAttribute('title', texto);
  else (no as HTMLElement).removeAttribute('title');
}

const SEM_EDITOR = { pendente: false, salvar: () => Promise.resolve(true), falhaAoSalvar: () => null };

type Focavel = { focus: () => void };

/**
 * "Treino · Dieta · Mobilidade" da MESMA pasta no cabeçalho dos editores do aluno (pedido de 11/12): só navegação. Mora na
 * moldura dos editores (`MolduraDoEditor`), que não desmonta na troca: o indicador da opção aberta desliza até a nova.
 * Larguras fixas: cada opção mostra o estado do tipo na pasta como um ponto (`pontoDoSelo`), com o texto do selo da Folha
 * na dica e no nome acessível. Um plano abre direto; mais de um, ou nenhum (quem pode criar), abre a lista ancorada
 * (`EscolhaSuspensa`). Teclado: grupo de abas da APG (←/→, Home/End movem o foco; Enter ou Espaço abre). Regras em
 * `dominio/seletorDePlanosDaPasta`; o endereço é sempre o `rotaDoEditor`, e a troca é `replace` (mesma aba, sem empilhar
 * editores). Com o editor pronto, pré-carrega os planos das outras opções (e a opção sob o mouse ou o foco).
 */
export function SeletorDePlanosDaPasta({ tipo, plano, editor: editorDoPlano, compacto = false }: Props) {
  const { cores } = useTema();
  const { pode, temFuncionalidade } = useSessao();
  const { avisar } = useAviso();
  const sairSemPerguntar = useSairSemPerguntar();
  const { posicao } = useRolagem();
  const reduzido = useMovimentoReduzido();
  const editor = editorDoPlano ?? SEM_EDITOR;
  // Sobe depois de criar um plano e a pessoa ficar ("Continuar editando"): as listas buscam de novo.
  const [geracao, setGeracao] = useState(0);
  const { cargas, planos, falhou } = usePlanosDaPasta(plano.alunoId, plano.pastaId, geracao, { daSessao: true });
  // Abas com alteração não salva (os rascunhos da sessão da pasta; a aberta também pelo próprio editor, que chega antes).
  const itensDaSessao = useItensDaSessao();
  const naoSalvo = (t: TipoPlano) => (t === tipo && editor.pendente) || itensDaSessao.some((i) => i.tipo === t && i.pendente);
  const [destino, setDestino] = useState<Href | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [falhaAoSalvar, setFalhaAoSalvar] = useState<string | null>(null);
  const [criando, setCriando] = useState<{ tipo: TipoPlano; pasta: PastaResumo } | null>(null);
  const [foco, setFoco] = useState<number | null>(null);
  const abas = useRef<(Focavel | null)[]>([]);
  // Onde cada opção está na trilha (x e largura), para o indicador deslizar até a aberta.
  const [caixas, setCaixas] = useState<Partial<Record<TipoPlano, { x: number; largura: number }>>>({});
  const esquerda = useSharedValue(-1);
  const largura = useSharedValue(0);
  const le = (t: TipoPlano) => pode(PERMISSOES_DO_PLANO[t].ler) && (t !== 'mobilidade' || temFuncionalidade('MOBILIDADE'));
  const opcoes = planos ? opcoesDoSeletorDePlanos({ planos, atual: { tipo, plano }, le, podeCriar: (t) => podeCriarPlano(t, pode, temFuncionalidade), falhou }) : null;
  const caixaAtual = caixas[tipo];
  useEffect(() => {
    if (!caixaAtual) return;
    // A primeira posição entra sem animação (nada a deslizar); depois, desliza (ou pula, com movimento reduzido).
    const primeira = esquerda.get() < 0;
    esquerda.set(primeira || reduzido ? caixaAtual.x : withTiming(caixaAtual.x, { duration: DURACAO_DO_INDICADOR }));
    largura.set(primeira || reduzido ? caixaAtual.largura : withTiming(caixaAtual.largura, { duration: DURACAO_DO_INDICADOR }));
  }, [caixaAtual, reduzido, esquerda, largura]);
  const indicador = useAnimatedStyle(() => ({ left: esquerda.get(), width: largura.get(), opacity: esquerda.get() < 0 ? 0 : 1 }));
  // Os planos das outras opções, para pré-carregar depois que o editor aberto fica pronto (a troca abre na hora).
  const outros = (opcoes ?? []).filter((o) => !o.atual).flatMap((o) => (o.acao.tipo === 'abrir' ? [{ tipo: o.tipo, id: o.acao.planoId }]
    : o.acao.tipo === 'menu' ? o.acao.planos.map((p) => ({ tipo: o.tipo, id: p.id })) : []));
  const chaveDosOutros = outros.map((o) => `${o.tipo}:${o.id}`).join(',');
  const pronto = editorDoPlano !== null;
  const alunoId = plano.alunoId;
  useEffect(() => {
    if (!pronto || !chaveDosOutros) return;
    for (const par of chaveDosOutros.split(',')) {
      const [t, id] = par.split(':') as [TipoPlano, string];
      preCarregarEditor(t, id, alunoId, { pode });
    }
  }, [pronto, chaveDosOutros, alunoId, pode]);
  if (!opcoes) return null;

  const preCarregarOpcao = (o: OpcaoDoSeletor) => {
    if (o.acao.tipo === 'abrir') preCarregarEditor(o.tipo, o.acao.planoId, alunoId, { pode });
    else if (o.acao.tipo === 'menu') for (const p of o.acao.planos) preCarregarEditor(o.tipo, p.id, alunoId, { pode });
  };
  const medirOpcao = (t: TipoPlano) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setCaixas((c) => (c[t]?.x === x && c[t]?.largura === width ? c : { ...c, [t]: { x, largura: width } }));
  };

  // A rolagem é guardada aqui, antes de sair: ao desmontar, a área nova já pode ter rolado a página ao início.
  const ir = (para: Href) => {
    guardarRolagem(chaveDoItem(tipo, plano.id), posicao());
    sairSemPerguntar(() => router.replace(para));
  };
  // Outro tipo da mesma pasta: troca sem perguntar (o rascunho fica na sessão e volta como estava). Outro plano do MESMO
  // tipo tira este da tela: com alteração pendente, pergunta "Trocar de plano sem salvar?".
  const trocar = (para: Href, paraTipo: TipoPlano) => {
    if (paraTipo === tipo && editor.pendente) {
      setFalhaAoSalvar(null);
      setDestino(para);
    } else ir(para);
  };
  const salvarETrocar = () => {
    const para = destino;
    if (!para) return;
    setSalvando(true);
    void editor.salvar().then((ok) => {
      setSalvando(false);
      if (!ok) {
        setFalhaAoSalvar(editor.falhaAoSalvar() ?? 'Confira o título e as datas.');
        return;
      }
      setDestino(null);
      ir(para);
    });
  };
  // A folha do "Nova …" da Folha da pasta pede a pasta (título e período): buscada só ao escolher criar.
  const criar = (t: TipoPlano) => {
    listarPastas(plano.alunoId).then(
      (lista) => {
        const pasta = lista.find((p) => p.id === plano.pastaId);
        if (pasta) setCriando({ tipo: t, pasta });
        else avisar('A pasta deste plano não foi encontrada. Abra a ficha do aluno e tente de novo.', 'perigo');
      },
      (e: unknown) => avisar(textoDoErro(e), 'perigo'),
    );
  };
  const escolher = (o: OpcaoDoSeletor, valor: string | null) => {
    if (valor === 'criar') criar(o.tipo);
    else if (valor && valor !== plano.id) trocar(rotaDoEditor(o.tipo, valor), o.tipo);
  };

  const atual = Math.max(0, opcoes.findIndex((o) => o.atual));
  const noTab = foco !== null && foco < opcoes.length ? foco : atual;
  const teclar = (i: number, ativar: () => void) => (e: { key: string; preventDefault: () => void }) => {
    const n = opcoes.length;
    const alvo = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (alvo !== null) {
      e.preventDefault();
      setFoco(alvo);
      abas.current[alvo]?.focus();
    } else if (e.key === ' ') {
      // O Enter já chega ao `onPress`; o Espaço, numa aba, não (o react-native-web só o liga a botões).
      e.preventDefault();
      ativar();
    }
  };

  const aba = (o: OpcaoDoSeletor, i: number, gatilho?: GatilhoDaEscolha) => {
    const comMenu = !!gatilho;
    const parado = o.acao.tipo === 'carregando' || o.acao.tipo === 'indisponivel';
    const motivo = o.acao.tipo === 'indisponivel' ? o.acao.motivo : o.acao.tipo === 'carregando' ? 'Carregando os planos da pasta…' : undefined;
    const ativar = () => {
      if (gatilho) gatilho.abrir();
      else if (o.acao.tipo === 'abrir') trocar(rotaDoEditor(o.tipo, o.acao.planoId), o.tipo);
    };
    const visual = parado && !o.atual ? coresDoDesabilitado(cores) : coresDoSegmento(cores, o.atual);
    const pendente = naoSalvo(o.tipo);
    return (
      <Pressable
        ref={(no) => { abas.current[i] = no as Focavel | null; dicaNaWeb(no, motivo ?? (pendente ? DICA_NAO_SALVO : o.selo?.texto)); }}
        role="tab"
        aria-selected={o.atual}
        aria-disabled={parado || undefined}
        aria-haspopup={comMenu ? 'listbox' : undefined}
        aria-expanded={comMenu ? !!gatilho?.aberta : undefined}
        accessibilityLabel={[o.rotulo, pendente ? DICA_NAO_SALVO : null, o.selo?.texto, o.acao.tipo === 'menu' ? `${o.acao.planos.length} planos` : null].filter(Boolean).join(', ')}
        accessibilityHint={motivo}
        tabIndex={i === noTab ? 0 : -1}
        onFocus={() => { setFoco(i); preCarregarOpcao(o); }}
        onHoverIn={() => preCarregarOpcao(o)}
        onPress={parado ? undefined : ativar}
        {...({ onKeyDown: teclar(i, parado ? () => undefined : ativar) } as object)}
        // O fundo e o contorno da aberta são do indicador que desliza; aqui só o passar do mouse nas outras.
        style={(estado) => [
          estilos.aba,
          compacto ? estilos.abaCompacta : null,
          { backgroundColor: !o.atual && !parado && sobre(estado) ? cores.sobre : 'transparent' },
        ]}>
        <View style={estilos.conteudo}>
          <Ponto ponto={pendente ? 'naoSalvo' : pontoDoSelo(o.selo)} />
          <Texto numberOfLines={1} style={[estilos.rotulo, { color: o.atual ? cores.texto : parado ? visual.texto : cores.textoSuave, fontFamily: o.atual ? fontes.semi : fontes.medio }]}>{o.rotulo}</Texto>
          {comMenu ? <ChevronDown size={16} color={cores.textoSuave} strokeWidth={2} /> : null}
        </View>
      </Pressable>
    );
  };

  const corDoSelo = (s: SeloDaLinhaDoPlano | null) => (s?.tipo === 'atencao' ? cores.atencao : s?.tipo === 'sucesso' ? cores.sucesso : undefined);
  const daAberta = coresDoSegmento(cores, true);

  return (
    <>
      <View role="tablist" aria-label="Planos desta pasta" style={[estilos.trilha, compacto ? estilos.trilhaCompacta : null, { backgroundColor: cores.superficie2 }]}>
        <Animated.View pointerEvents="none" style={[estilos.indicador, { backgroundColor: daAberta.fundo, borderColor: daAberta.borda }, indicador]} />
        {opcoes.map((o, i) => {
          const acao = o.acao;
          const doItem = [compacto ? estilos.itemCompacto : estilos.itemFixo];
          if (acao.tipo === 'menu' || acao.tipo === 'criar') {
            return (
              <View key={o.tipo} style={doItem} onLayout={medirOpcao(o.tipo)}>
                <EscolhaSuspensa<string | null>
                  rotulo={o.rotulo}
                  titulo={acao.tipo === 'menu' ? MENU[o.tipo] : `${o.rotulo} desta pasta`}
                  semBusca
                  valor={o.atual ? plano.id : null}
                  opcoes={acao.tipo === 'menu'
                    ? acao.planos.map((p) => ({ valor: p.id, rotulo: p.titulo, detalhe: p.selo?.texto, cor: corDoSelo(p.selo) }))
                    : [{ valor: 'criar', rotulo: acao.rotulo }]}
                  aoMudar={(v) => escolher(o, v)}
                  gatilho={(g) => aba(o, i, g)}
                />
              </View>
            );
          }
          return <View key={o.tipo} style={doItem} onLayout={medirOpcao(o.tipo)}>{aba(o, i)}</View>;
        })}
      </View>
      <AvisoSairSemSalvar
        visivel={destino !== null}
        textos={{ titulo: 'Trocar de plano sem salvar?', sair: 'Descartar', continuar: 'Cancelar', salvar: 'Salvar e trocar' }}
        nome={plano.titulo}
        erro={falhaAoSalvar ? `Não deu para salvar: ${falhaAoSalvar} Cancele para corrigir, ou descarte as alterações e troque.` : null}
        aoSalvarESair={salvarETrocar}
        salvando={salvando}
        aoSair={() => {
          const para = destino;
          setDestino(null);
          // O plano que sai não fica pendente na sessão (a pergunta de saída não o mostraria depois).
          descartarItemDaPasta(chaveDoItem(tipo, plano.id));
          if (para) ir(para);
        }}
        aoContinuar={() => setDestino(null)}
      />
      {criando ? (
        <FolhaNovoPlano tipo={criando.tipo} alunoId={plano.alunoId} pasta={criando.pasta} planos={cargas[criando.tipo].dados ?? []}
          aoFechar={() => setCriando(null)} aoCriar={() => setGeracao((g) => g + 1)} abrir={(para) => router.replace(para)} />
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  // A trilha do segmento (`ui/Escolha`): poço `superficie2`; o indicador (superfície com o contorno forte) marca o tipo aberto.
  trilha: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: RAIO_CONTROLE + 3, alignSelf: 'flex-start', maxWidth: '100%' },
  trilhaCompacta: { alignSelf: 'stretch' },
  itemFixo: { width: LARGURA_DA_OPCAO, flexShrink: 1, minWidth: 0 },
  itemCompacto: { flex: 1, minWidth: 0 },
  indicador: { position: 'absolute', top: 3, bottom: 3, borderRadius: RAIO_CONTROLE, borderWidth: 1 },
  aba: { minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(1.5), borderRadius: RAIO_CONTROLE, borderWidth: 1, borderColor: 'transparent' },
  abaCompacta: { paddingHorizontal: espaco(0.75) },
  conteudo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.75), minWidth: 0 },
  ponto: { width: TAMANHO_DO_PONTO, height: TAMANHO_DO_PONTO, borderRadius: TAMANHO_DO_PONTO / 2, flexShrink: 0 },
  rotulo: { fontSize: 14, flexShrink: 1 },
});
