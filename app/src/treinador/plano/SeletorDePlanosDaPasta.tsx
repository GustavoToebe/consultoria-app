import { router, type Href } from 'expo-router';
import { ChevronDown } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { listarPastas } from '../../api/rotas';
import type { PastaResumo, PlanoResumo, TipoPlano } from '../../api/tipos';
import { PERMISSOES_DO_PLANO } from '../../dominio/permissoes';
import { opcoesDoSeletorDePlanos, type OpcaoDoSeletor } from '../../dominio/seletorDePlanosDaPasta';
import type { SeloDaLinhaDoPlano } from '../../dominio/linhaDoPlano';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { EscolhaSuspensa, type GatilhoDaEscolha } from '../../ui/EscolhaSuspensa';
import { textoDoErro } from '../../ui/erros';
import { useSairSemPerguntar } from '../../ui/GuardaDeSaida';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { coresDoSegmento } from '../../ui/selecao';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { FolhaNovoPlano, podeCriarPlano, rotaDoEditor } from '../CartaoPlanos';
import { usePlanosDaPasta } from '../usePlanosDaPasta';

const MENU: Record<TipoPlano, string> = { treino: 'Treinos desta pasta', dieta: 'Dietas desta pasta', mobilidade: 'Mobilidades desta pasta' };

interface Props {
  tipo: TipoPlano;
  /** O plano aberto no editor (o selo do tipo dele sai daqui, mais novo que a lista). Sem `pastaId`, nada aparece. */
  plano: PlanoResumo;
  /** O editor não salva sozinho: com alteração pendente, trocar pergunta "Salvar e trocar / Descartar / Cancelar". */
  editor: { pendente: boolean; salvar: () => Promise<boolean>; falhaAoSalvar: () => string | null };
  /** Celular (a barra do editor): as opções dividem a largura, com o selo embaixo do nome. */
  compacto?: boolean;
}

type Focavel = { focus: () => void };

/**
 * "Treino · Dieta · Mobilidade" da MESMA pasta no cabeçalho dos editores do aluno (pedido de 11/12): só navegação. Cada
 * opção diz o estado do tipo na pasta com o selo da Folha da pasta; o tipo aberto fica marcado. Um plano abre direto; mais
 * de um, ou nenhum (quem pode criar), abre a lista ancorada (`EscolhaSuspensa`). Teclado: grupo de abas da APG (←/→,
 * Home/End movem o foco; Enter ou Espaço abre). Regras em `dominio/seletorDePlanosDaPasta`; o endereço é sempre o
 * `rotaDoEditor`, e a troca é `replace` (mesma aba, sem empilhar editores).
 */
export function SeletorDePlanosDaPasta({ tipo, plano, editor, compacto = false }: Props) {
  const { cores } = useTema();
  const { pode, temFuncionalidade } = useSessao();
  const { avisar } = useAviso();
  const sairSemPerguntar = useSairSemPerguntar();
  // Sobe depois de criar um plano e a pessoa ficar ("Continuar editando"): as listas buscam de novo.
  const [geracao, setGeracao] = useState(0);
  const { cargas, planos, falhou } = usePlanosDaPasta(plano.alunoId, plano.pastaId, geracao);
  const [destino, setDestino] = useState<Href | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [falhaAoSalvar, setFalhaAoSalvar] = useState<string | null>(null);
  const [criando, setCriando] = useState<{ tipo: TipoPlano; pasta: PastaResumo } | null>(null);
  const [foco, setFoco] = useState<number | null>(null);
  const abas = useRef<(Focavel | null)[]>([]);
  const le = (t: TipoPlano) => pode(PERMISSOES_DO_PLANO[t].ler) && (t !== 'mobilidade' || temFuncionalidade('MOBILIDADE'));
  const opcoes = planos ? opcoesDoSeletorDePlanos({ planos, atual: { tipo, plano }, le, podeCriar: (t) => podeCriarPlano(t, pode, temFuncionalidade), falhou }) : null;
  if (!opcoes) return null;

  const ir = (para: Href) => sairSemPerguntar(() => router.replace(para));
  const trocar = (para: Href) => {
    if (editor.pendente) {
      setFalhaAoSalvar(null);
      setDestino(para);
    } else router.replace(para);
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
    else if (valor && valor !== plano.id) trocar(rotaDoEditor(o.tipo, valor));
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
      else if (o.acao.tipo === 'abrir') trocar(rotaDoEditor(o.tipo, o.acao.planoId));
    };
    const visual = parado && !o.atual ? coresDoDesabilitado(cores) : coresDoSegmento(cores, o.atual);
    return (
      <Pressable
        ref={(no) => { abas.current[i] = no as Focavel | null; }}
        role="tab"
        aria-selected={o.atual}
        aria-disabled={parado || undefined}
        aria-haspopup={comMenu ? 'listbox' : undefined}
        aria-expanded={comMenu ? !!gatilho?.aberta : undefined}
        accessibilityLabel={[o.rotulo, o.selo?.texto, o.acao.tipo === 'menu' ? `${o.acao.planos.length} planos` : null].filter(Boolean).join(', ')}
        accessibilityHint={motivo}
        tabIndex={i === noTab ? 0 : -1}
        onFocus={() => setFoco(i)}
        onPress={parado ? undefined : ativar}
        {...({ onKeyDown: teclar(i, parado ? () => undefined : ativar) } as object)}
        style={(estado) => [
          estilos.aba,
          compacto ? estilos.abaCompacta : null,
          { backgroundColor: !o.atual && !parado && sobre(estado) ? cores.sobre : o.atual ? visual.fundo : 'transparent', borderColor: o.atual ? visual.borda : 'transparent' },
        ]}>
        <View style={[estilos.conteudo, compacto ? estilos.conteudoCompacto : null]}>
          <View style={estilos.nome}>
            <Texto numberOfLines={1} style={[estilos.rotulo, { color: o.atual ? cores.texto : parado ? visual.texto : cores.textoSuave, fontFamily: o.atual ? fontes.semi : fontes.medio }]}>{o.rotulo}</Texto>
            {comMenu ? <ChevronDown size={16} color={cores.textoSuave} strokeWidth={2} /> : null}
          </View>
          {o.selo ? <Selo texto={o.selo.texto} tipo={o.selo.tipo} /> : null}
        </View>
      </Pressable>
    );
  };

  const corDoSelo = (s: SeloDaLinhaDoPlano | null) => (s?.tipo === 'atencao' ? cores.atencao : s?.tipo === 'sucesso' ? cores.sucesso : undefined);

  return (
    <>
      <View role="tablist" aria-label="Planos desta pasta" style={[estilos.trilha, compacto ? estilos.trilhaCompacta : null, { backgroundColor: cores.superficie2 }]}>
        {opcoes.map((o, i) => {
          const acao = o.acao;
          const doItem = compacto ? estilos.itemCompacto : null;
          if (acao.tipo === 'menu' || acao.tipo === 'criar') {
            return (
              <View key={o.tipo} style={doItem}>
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
          return <View key={o.tipo} style={doItem}>{aba(o, i)}</View>;
        })}
      </View>
      <PainelConfirmacao
        visivel={destino !== null}
        titulo="Trocar de plano sem salvar?"
        mensagem={falhaAoSalvar
          ? `Não deu para salvar: ${falhaAoSalvar} Cancele para corrigir, ou descarte as alterações e troque.`
          : 'Há alterações neste plano que ainda não foram salvas. Salve antes de trocar ou descarte as alterações.'}
        rotuloConfirmar="Descartar"
        rotuloCancelar="Cancelar"
        perigo
        acaoPrincipal={{ rotulo: 'Salvar e trocar', aoTocar: salvarETrocar, carregando: salvando }}
        aoConfirmar={() => {
          const para = destino;
          setDestino(null);
          if (para) ir(para);
        }}
        aoCancelar={() => setDestino(null)}
      />
      {criando ? (
        <FolhaNovoPlano tipo={criando.tipo} alunoId={plano.alunoId} pasta={criando.pasta} planos={cargas[criando.tipo].dados ?? []}
          aoFechar={() => setCriando(null)} aoCriar={() => setGeracao((g) => g + 1)} abrir={(para) => router.replace(para)} />
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  // A trilha do segmento (`ui/Escolha`): poço `superficie2`, o tipo aberto sobe para a superfície com o contorno forte.
  trilha: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: RAIO_CONTROLE + 3, alignSelf: 'flex-start', maxWidth: '100%' },
  trilhaCompacta: { alignSelf: 'stretch' },
  itemCompacto: { flex: 1, minWidth: 0 },
  aba: { minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(1.5), borderRadius: RAIO_CONTROLE, borderWidth: 1 },
  abaCompacta: { paddingHorizontal: espaco(0.75), paddingVertical: espaco(0.5) },
  conteudo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  conteudoCompacto: { flexDirection: 'column', gap: 2 },
  nome: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minWidth: 0 },
  rotulo: { fontSize: 14, flexShrink: 1 },
});
