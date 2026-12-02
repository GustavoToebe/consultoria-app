import { ArrowLeft } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { listarReceitas } from '../../api/rotas';
import type { Receita } from '../../api/tipos';
import {
  ABAS_DE_MODELOS_DE_DIETA, contagemPorAba, filtroEfetivo, filtrosDeObjetivo, modelosDaAba, modelosDaLista, resumoDoModelo, TODOS_OS_OBJETIVOS,
  type AbaDeModelosDeDieta,
} from '../../dominio/listaDeModelosDeDieta';
import { idDaTecla, receitaEscolhida } from '../../dominio/listaDeReceitas';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { usePassoNoHistorico } from '../../ui/historicoDasFolhas';
import { sobre } from '../../ui/sobre';
import { SeloComDica } from '../../ui/SeloComDica';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { rotuloSalvarComo } from '../planejamento/modelos';
import { PreviaDoModeloDeDieta } from './PreviaDoModeloDeDieta';

/** Folha grande, como a "Usar semana de treino": 1100 px no PC; abaixo de 1200 px de janela, 92% dela. */
const LARGURA_DA_FOLHA = 1100;
const JANELA_DA_LARGURA_CHEIA = 1200;
/**
 * O que a folha gasta fora das duas partes (cabeçalho, rodapé com o aviso, respiros e a margem da janela): as partes têm
 * altura fixa para o rodapé não subir e descer enquanto se busca ou filtra; cada uma rola sozinha.
 * shortcut: o mesmo número da "Usar semana de treino" (aviso em duas linhas), sem medir; se o rodapé subir ou o corpo da
 * folha rolar em 1366×768 no e2e, medir de novo.
 */
const FORA_DAS_PARTES = 270;
const ALTURA_MAXIMA_DAS_PARTES = 720;
const ALTURA_MINIMA_DAS_PARTES = 320;

/** Fiel ao `aplicarReceitaDeDieta`: troca `refeicoes` e `variacoes`; o resto do plano fica. O editor oferece "Desfazer". */
const AVISO = 'As refeições do plano, e as variações por dia, serão trocadas pelas do modelo. O objetivo, as orientações, as observações, a água e a suplementação ficam.';

/**
 * "Modelo de dieta" do editor de dieta (01/12, no padrão da "Usar semana de treino"): no PC uma folha larga em duas partes,
 * a lista à esquerda (busca, abas Todos · Padrão do app · Da consultoria com a contagem, chips de objetivo e uma linha por
 * modelo com a kcal do dia) e a prévia fixa à direita (`PreviaDoModeloDeDieta`); o rodapé fixo avisa o que muda e usa o
 * escolhido. A lista é um `listbox` (APG): só o escolhido entra no Tab, setas, Home e End trocam a escolha e Enter usa. No
 * celular é um passo de cada vez: a lista e, ao tocar, a prévia com "Voltar à lista"; o X, o voltar do aparelho e o do
 * navegador voltam à lista antes de fechar. O editor oferece "Desfazer" depois de usar.
 */
export function FolhaUsarModeloDeDieta({ aoUsar, aoFechar }: { aoUsar: (r: Receita) => void; aoFechar: () => void }) {
  const { width, height } = useWindowDimensions();
  const { cores } = useTema();
  const duasPartes = width >= LARGURA_MENU_LATERAL;
  const largura = width >= JANELA_DA_LARGURA_CHEIA ? LARGURA_DA_FOLHA : Math.round(width * 0.92);
  const alturaDasPartes = Math.min(ALTURA_MAXIMA_DAS_PARTES, Math.max(ALTURA_MINIMA_DAS_PARTES, Math.round(height * 0.9) - FORA_DAS_PARTES));
  const { dados, erro, recarregar } = useCarregar('receitas:PLANO_DIETA', () => listarReceitas('PLANO_DIETA'));
  const [busca, setBusca] = useState('');
  const [aba, setAba] = useState<AbaDeModelosDeDieta>('TODOS');
  const [filtro, setFiltro] = useState(TODOS_OS_OBJETIVOS);
  const [idEscolhido, setIdEscolhido] = useState<string | null>(null);
  // Celular: a prévia é um passo da folha. No PC a prévia está sempre à vista e o passo não vale.
  const [naPrevia, setNaPrevia] = useState(false);
  const previaNoCelular = naPrevia && !duasPartes;

  const modelos = useMemo(() => (dados ?? []).filter((r) => r.tipo === 'PLANO_DIETA'), [dados]);
  const contagem = contagemPorAba(modelos, busca);
  const daAba = useMemo(() => modelosDaAba(modelos, aba), [modelos, aba]);
  const filtros = useMemo(() => filtrosDeObjetivo(daAba), [daAba]);
  const chip = filtroEfetivo(daAba, filtro);
  const lista = modelosDaLista(modelos, { aba, busca, filtro });
  const escolhido = receitaEscolhida(lista, idEscolhido);

  const voltarALista = () => setNaPrevia(false);
  usePassoNoHistorico(previaNoCelular, voltarALista);

  // Foco (web): setas movem a escolha e o foco juntos; ao abrir a prévia no celular o foco vai ao "Voltar" e, ao voltar, ao
  // modelo escolhido. Os nós ficam por id, para achar a opção depois de a escolha mudar.
  const opcoes = useRef(new Map<string, View | null>());
  const voltar = useRef<View>(null);
  const focar = (no: View | null | undefined) => {
    const el = no as unknown as HTMLElement | null | undefined;
    el?.focus?.();
    el?.scrollIntoView?.({ block: 'nearest' });
  };
  const jaAbriuPrevia = useRef(false);
  useEffect(() => {
    if (Platform.OS !== 'web' || duasPartes) return;
    if (previaNoCelular) {
      jaAbriuPrevia.current = true;
      (voltar.current as unknown as HTMLElement | null)?.querySelector?.<HTMLElement>('button, [role="button"]')?.focus();
    } else if (jaAbriuPrevia.current) {
      focar(document.querySelector<HTMLElement>('[role="listbox"][aria-label="Modelos de dieta"] [aria-selected="true"]') as unknown as View | null);
    }
  }, [previaNoCelular, duasPartes]);

  // Teclado da lista (web): escuta na captura do documento, como a "Usar semana", porque o `Pressable` do react-native-web
  // para a propagação; o Enter não chega a virar o toque da opção.
  const teclado = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    teclado.current = (e: KeyboardEvent) => {
      const alvo = e.target as unknown as View;
      const id = [...opcoes.current.entries()].find(([, no]) => no === alvo)?.[0];
      if (!id) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const r = lista.find((x) => x.id === id);
        if (!r) return;
        if (!duasPartes) { setIdEscolhido(r.id); setNaPrevia(true); return; }
        aoUsar(r);
        return;
      }
      const proximo = idDaTecla(lista, id, e.key);
      if (proximo === null) return;
      e.preventDefault();
      e.stopPropagation();
      setIdEscolhido(proximo);
      focar(opcoes.current.get(proximo));
    };
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const ouvir = (e: KeyboardEvent) => teclado.current(e);
    document.addEventListener('keydown', ouvir, true);
    return () => document.removeEventListener('keydown', ouvir, true);
  }, []);

  const tocar = (r: Receita) => {
    setIdEscolhido(r.id);
    if (!duasPartes) setNaPrevia(true);
  };

  const rotuloDoChip = filtros.find((f) => f.valor === chip)?.rotulo ?? '';
  const vazioDaLista = !lista.length ? (
    chip !== TODOS_OS_OBJETIVOS
      ? <Vazio texto={`Nenhum modelo de ${rotuloDoChip.toLowerCase()} nessa busca.`} acao={{ rotulo: 'Mostrar todos os objetivos', aoTocar: () => setFiltro(TODOS_OS_OBJETIVOS) }} />
      : busca.trim()
        ? <Vazio texto="Nenhum modelo com essa busca." acao={{ rotulo: 'Limpar busca', aoTocar: () => setBusca('') }} />
        : aba === 'CONSULTORIA'
          ? <Vazio texto={`Nenhum modelo da consultoria ainda. Numa dieta pronta, use “${rotuloSalvarComo('PLANO_DIETA')}” para ele aparecer aqui.`} />
          : <Vazio texto="Nenhum modelo padrão do app." />
  ) : null;

  const listaDeModelos = (
    <View {...({ role: 'listbox' } as object)} aria-label="Modelos de dieta" style={estilos.lista}>
      {lista.map((r) => (
        <LinhaDoModelo key={r.id} modelo={r} escolhido={escolhido?.id === r.id}
          guardar={(no) => { opcoes.current.set(r.id, no); }} aoTocar={() => tocar(r)} />
      ))}
    </View>
  );

  const controles = (
    <View style={estilos.controles}>
      <Campo rotulo="Buscar modelo" valor={busca} aoMudar={setBusca} placeholder="Nome ou descrição (ex.: 1800, manutenção)" autoCorrect={false} />
      <Abas abas={ABAS_DE_MODELOS_DE_DIETA.map((a) => ({ ...a, contagem: contagem[a.valor] }))} ativa={aba} aoMudar={setAba} />
      {filtros.length ? <Escolha compacta chips descricao="Filtrar por objetivo" opcoes={filtros} valor={chip} aoMudar={setFiltro} /> : null}
    </View>
  );

  const previa = escolhido
    ? <PreviaDoModeloDeDieta key={escolhido.id} modelo={escolhido} />
    : <Texto variante="suave">A prévia aparece quando houver um modelo na lista.</Texto>;

  const comRodape = duasPartes ? !!dados && modelos.length > 0 : previaNoCelular;
  const rodape = comRodape ? (
    <>
      <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
      <Botao rotulo="Usar este modelo" rotuloAcessivel={escolhido ? `Usar este modelo: ${escolhido.nome}` : undefined}
        desabilitado={!escolhido} motivo={escolhido ? undefined : 'Escolha um modelo na lista.'} aoTocar={() => { if (escolhido) aoUsar(escolhido); }} />
    </>
  ) : undefined;

  const corpo = () => {
    if (erro && !dados) return <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} />;
    if (!dados) return <Esqueleto texto="Carregando os modelos de dieta" />;
    if (!modelos.length) {
      return <Vazio titulo="Nenhum modelo de dieta ainda" texto={`Crie um no Planejamento ou, numa dieta pronta, use “${rotuloSalvarComo('PLANO_DIETA')}” para reaproveitar aqui.`} />;
    }
    if (previaNoCelular) {
      return (
        <View style={estilos.passo}>
          <View ref={voltar} collapsable={false} style={estilos.voltar}>
            <Botao rotulo="Voltar à lista" tipo="secundario" Icone={ArrowLeft} aoTocar={voltarALista} />
          </View>
          {previa}
        </View>
      );
    }
    if (!duasPartes) return <View style={estilos.passo}>{controles}{vazioDaLista ?? listaDeModelos}</View>;
    return (
      <View style={[estilos.partes, { height: alturaDasPartes }]}>
        <View style={estilos.esquerda}>
          {controles}
          <ScrollView style={estilos.rolagem} contentContainerStyle={estilos.rolagemDaLista}>{vazioDaLista ?? listaDeModelos}</ScrollView>
        </View>
        <View role="region" aria-label="Prévia do modelo" style={[estilos.direita, { borderLeftColor: cores.divisor }]}>
          <ScrollView style={estilos.rolagem} contentContainerStyle={estilos.rolagemDaPrevia}>{previa}</ScrollView>
        </View>
      </View>
    );
  };

  return (
    <Folha visivel titulo="Modelo de dieta" aoFechar={previaNoCelular ? voltarALista : aoFechar} largura={largura}
      rodape={rodape} statusDoRodape={comRodape ? <Texto variante="suave">{AVISO}</Texto> : undefined}>
      {corpo()}
    </Folha>
  );
}

/**
 * Um modelo da lista: o nome em negrito e, embaixo, a kcal do dia e o tamanho ("1820 kcal · 4 refeições", "1650 a 2100
 * kcal · 2 variações", "— kcal" quando falta kcal em algum item; `resumoDoModelo`). O escolhido tem o destaque do item
 * ativo (`superficie3`, a barrinha da marca), como na "Usar semana de treino".
 */
function LinhaDoModelo({ modelo: r, escolhido, guardar, aoTocar }: {
  modelo: Receita;
  escolhido: boolean;
  guardar: (no: View | null) => void;
  aoTocar: () => void;
}) {
  const { cores, marcaPeca } = useTema();
  const resumo = useMemo(() => resumoDoModelo(r.conteudo), [r.conteudo]);
  const [dicaAberta, setDicaAberta] = useState(false);
  // O selo "parcial" fica ao lado da opção (não dentro: um botão dentro da opção confundiria o leitor de tela). A lista rola e
  // cortaria um balão: o selo alterna e os itens sem kcal aparecem em linha, logo abaixo da opção.
  return (
    <View>
      <View style={estilos.envolveOpcao}>
      <Pressable ref={guardar} nativeID={`modelo-dieta-${r.id}`} role="option" aria-selected={escolhido} focusable={escolhido}
        accessibilityLabel={`${r.nome}: ${resumo.texto}${resumo.semKcal ? ', soma parcial' : ''}`}
        onPress={aoTocar}
        style={(estado) => [estilos.opcao, escolhido ? { backgroundColor: cores.superficie3 } : sobre(estado) ? { backgroundColor: cores.superficie2 } : null]}>
        {escolhido ? <View aria-hidden style={[estilos.indicador, { backgroundColor: marcaPeca }]} /> : null}
        <Texto style={estilos.nome}>{r.nome}</Texto>
        <Texto variante="pequeno" numerico aria-hidden>{resumo.texto}</Texto>
      </Pressable>
      {resumo.semKcal ? (
        <View style={estilos.seloDaOpcao}>
          <SeloComDica texto="parcial" rotulo="Parcial: itens sem valor" dica={resumo.semKcal} aoMudar={setDicaAberta} semBalao />
        </View>
      ) : null}
      </View>
      {resumo.semKcal && dicaAberta ? <Texto variante="pequeno" testID="itens-sem-valor" style={estilos.itensSemValor}>{resumo.semKcal}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  passo: { gap: espaco(2) },
  voltar: { alignItems: 'flex-start' },
  controles: { gap: espaco(1.5) },
  partes: { flexDirection: 'row', gap: espaco(2), minHeight: 0 },
  esquerda: { flexBasis: '40%', flexGrow: 0, flexShrink: 0, gap: espaco(1.5), minHeight: 0 },
  direita: { flex: 1, minWidth: 0, minHeight: 0, borderLeftWidth: 1, paddingLeft: espaco(2) },
  rolagem: { flex: 1, minHeight: 0 },
  // Folga de 2 px: o anel de foco da opção não é cortado pela rolagem.
  rolagemDaLista: { padding: 2 },
  rolagemDaPrevia: { paddingRight: espaco(1), paddingBottom: espaco(1) },
  lista: { gap: espaco(0.5) },
  envolveOpcao: { position: 'relative' },
  itensSemValor: { paddingLeft: espaco(2), paddingRight: espaco(1.5), paddingBottom: espaco(1) },
  // No canto de baixo da opção, à direita: o resumo é curto e não chega lá.
  seloDaOpcao: { position: 'absolute', right: espaco(1), bottom: 0 },
  opcao: { position: 'relative', gap: espaco(0.5), paddingVertical: espaco(1.25), paddingLeft: espaco(2), paddingRight: espaco(1.5), borderRadius: 8, minHeight: 44 },
  indicador: { position: 'absolute', left: 0, top: '50%', marginTop: -8, width: 3, height: 16, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  nome: { fontFamily: fontes.semi },
});
