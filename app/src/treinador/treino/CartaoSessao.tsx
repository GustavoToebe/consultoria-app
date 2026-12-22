import { ArrowLeft, ArrowRight, Ellipsis, HeartPulse, Link2, NotebookTabs, Pencil, Plus, Save, Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Configuracao, Sessao } from '../../api/tipos';
import { diaETipoDaSessao } from '../../dominio/abasDasSessoes';
import { DIAS_CURTOS, TIPOS_SESSAO } from '../../dominio/editorTreino';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, LARGURA_TEXTO_CORRIDO, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CabecalhoDeGrupo } from '../../ui/CabecalhoDeGrupo';
import { Campo } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { IconeBotao } from '../../ui/IconeBotao';
import { acaoMoverPara } from '../acoesDeMover';
import { FolhaDeAcoes, type AcaoDoMenu } from '../FolhaDeAcoes';
import { BlocoAdicionar, BotaoDoBloco } from '../plano/BlocoAdicionar';
import { rotuloSalvarComo } from '../planejamento/modelos';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { LinhaDeContagens } from '../plano/SeloContagem';
import { contagensDaSessao, idDaSessao, type TotaisDaSessao } from './ContadoresDoTreino';

const DIAS = [
  { valor: null, rotulo: 'Sem dia' },
  ...DIAS_CURTOS.map((rotulo, i) => ({ valor: i + 1, rotulo })),
] as { valor: number | null; rotulo: string }[];

interface Props {
  sessao: Sessao;
  posicao: number;
  total: number;
  comProblema: boolean;
  aoMudar: (s: Sessao) => void;
  aoMover: (delta: -1 | 1) => void;
  /** "Mover para…" do ⋯: muda só a ordem das sessões, como o arraste (o dia fixo vai junto). */
  aoMoverPara: (para: number) => void;
  /** O nome de cada sessão do plano, na ordem. */
  nomes: readonly string[];
  aoRemover: () => void;
  removivel?: boolean;
  aoSalvarModelo?: () => void;
  aoNovoExercicio: () => void;
  /** "+ Adicionar cardio": a mesma folha da biblioteca, e o item nasce de cardio (`modalidade: 'CARDIO'`). */
  aoNovoCardio: () => void;
  /** Abre a folha "Modelos" do editor (sessões e exercícios prontos). */
  aoAbrirModelos?: () => void;
  /** "Criar grupo" (superset, circuito...): abre a escolha do tipo e dos exercícios. */
  aoCriarGrupo?: () => void;
  /** Por que não dá para criar grupo agora (poucos exercícios soltos); vazio = pode. */
  motivoSemGrupo?: string | null;
  /** `false` quando o bloco "Adicionar próximo exercício" vai no fim da lista da coluna da esquerda (duas colunas). */
  adicionarNoFim?: boolean;
  /**
   * Totais da sessão no cabeçalho (proposta de 27/11): "Segunda · Treino · 7 exercícios · 23 séries · 16 de trabalho" (os totais em selos desde 11/12).
   * Sem eles, só o dia e o tipo. O editor passa o `resumoDaSessaoPorContagem` que já calcula.
   */
  totais?: TotaisDaSessao;
  /** Simples com a sessão toda simples (`sessaoTodaSimples`): os totais sem o "N de trabalho". */
  semTrabalho?: boolean;
  /** Metodologia do plano: a cor do Working set no "N de trabalho" (sem ela, a padrão). */
  config?: Configuracao | null;
  /** Conteúdo logo abaixo da faixa (a faixa compacta do resumo abaixo de 1600 px); os totais já estão no cabeçalho. */
  resumo?: ReactNode;
  /** Há erro num campo da própria sessão (nome, tipo...): "Editar sessão" fica aberto para o campo estar à vista. */
  comErroNosDados?: boolean;
  /** Os exercícios (cartões) já montados pela tela do editor, ou o convite da sessão vazia. */
  children: ReactNode;
  /**
   * Visualização (o editor em leitura, 14/12): sem "Editar sessão", ⋯, "Excluir" nem adicionar; a observação e o texto de
   * cardio da sessão aparecem como texto embaixo da faixa.
   */
  leitura?: boolean;
}

/**
 * A sessão selecionada do plano (um dia). Cabeçalho (proposta de 27/11): o nome e, embaixo, "Segunda · Treino · 7
 * exercícios · 23 séries · 16 de trabalho"; as ações juntas à direita: "Editar sessão" (secundário; abre nome, dia, tipo
 * e observação logo abaixo da faixa, recolhido quando a sessão já tem nome; o nome acessível diz se há observação),
 * ⋯ ("Mover sessão para antes/depois" e "Mover para…", com mais de uma sessão, e "Salvar como dia de treino") e "Excluir sessão" (perigo). Embaixo, os
 * exercícios e, no fim, adicionar exercício, cardio, modelos e criar grupo. A sessão não tem moldura, só a faixa do título.
 */
export function CartaoSessao(p: Props) {
  const { cores, marca, bordas, preferencias } = useTema();
  const { width } = useWindowDimensions();
  const largo = width >= LARGURA_MENU_LATERAL;
  const s = p.sessao;
  const mudar = (parcial: Partial<Sessao>) => p.aoMudar({ ...s, ...parcial });
  // Recolhido quando já tem nome; aberto na sessão nova e enquanto um campo dele tiver erro (ir à primeira pendência).
  const [escolhaDosDados, setEscolhaDosDados] = useState<boolean | null>(null);
  const dadosAbertos = !!p.comErroNosDados || (escolhaDosDados ?? !s.nome.trim());
  // O texto livre de cardio da sessão só aparece enquanto existir; cardio novo é um exercício de cardio ("+ Adicionar cardio").
  const [comTextoDeCardio] = useState(!!s.cardio);
  const [menu, setMenu] = useState(false);
  // R1128-C11 (01/12): as setas ← → do cabeçalho pareciam "voltar"; mudar a ordem das sessões passou para o ⋯, com nome.
  const acoesDoMenu = [
    p.posicao > 0 ? { rotulo: 'Mover sessão para antes', detalhe: 'Troca de lugar com a sessão anterior.', Icone: ArrowLeft, aoTocar: () => p.aoMover(-1) } : null,
    p.posicao < p.total - 1 ? { rotulo: 'Mover sessão para depois', detalhe: 'Troca de lugar com a sessão seguinte.', Icone: ArrowRight, aoTocar: () => p.aoMover(1) } : null,
    acaoMoverPara(p),
    p.aoSalvarModelo ? { rotulo: rotuloSalvarComo('SESSAO_TREINO'), detalhe: 'Guarda uma cópia no Planejamento.', Icone: Save, aoTocar: p.aoSalvarModelo } : null,
  ].filter((a) => a !== null);
  // "Excluir sessão" (26/11): botão de perigo ao lado do ⋯, como "Excluir seção" na mobilidade; no editor de sessão única (modelo de sessão) não há.
  const excluivel = p.removivel !== false;
  const titulo = s.nome || `Sessão ${p.posicao + 1}`;

  const cabecalho = (
        <CabecalhoDeGrupo
          titulo={titulo}
          resumo={diaETipoDaSessao(s)}
          // 11/12: os totais em selos depois de "Segunda · Treino" (o mesmo desenho das Sessões e do Resumo da sessão).
          contagens={p.totais ? <LinhaDeContagens rotulo="Totais da sessão" contagens={contagensDaSessao(p.totais, p.semTrabalho, p.config, preferencias)} /> : undefined}
          selo={p.comProblema && !p.leitura ? { texto: 'Corrigir', tipo: 'perigo' } : undefined}
          // Com os botões de texto, no celular as ações descem para a linha de baixo em vez de apertar o título.
          acoesJuntas={largo}
          acoes={p.leitura ? undefined :
            <>
              <BotaoEditarSessao sessao={s} aberto={dadosAbertos} aoAlternar={() => setEscolhaDosDados(!dadosAbertos)} />
              {/* ⋯ e "Excluir sessão" andam juntos: no celular quem desce de linha é o "Editar sessão", não o "Excluir". */}
              <View style={estilos.acoesJuntas}>
                {acoesDoMenu.length ? <IconeBotao moldura Icone={Ellipsis} rotulo={`Mais ações da sessão ${s.nome || p.posicao + 1}`} aoTocar={() => setMenu(true)} /> : null}
                {excluivel ? <Botao tipo="perigo" rotulo="Excluir sessão" rotuloAcessivel={`Excluir sessão: ${titulo}`} Icone={Trash2} aoTocar={p.aoRemover} /> : null}
              </View>
            </>
          }
        />
  );
  const corpo = <>
      {p.resumo}
      {p.leitura ? (
        [s.cardio?.trim() ? `Cardio: ${s.cardio.trim()}` : null, s.observacao?.trim() || null].filter(Boolean).map((t) => (
          <Texto key={t} style={estilos.leitura}>{t}</Texto>
        ))
      ) : dadosAbertos ? (
          <View style={[estilos.areaDosDados, { borderColor: cores.borda }]} nativeID={idDosDados(s.uid)}>
            <View style={[estilos.linhaSessao, largo ? null : estilos.coluna]}>
              <View style={largo ? estilos.nome : null}>
                <Campo rotulo="Nome da sessão" valor={s.nome} aoMudar={(nome) => mudar({ nome })} maxLength={80} placeholder="Ex.: Segunda - Costas" />
              </View>
              <View style={estilos.escolhas}>
                <EscolhaEmFolha rotulo="Dia" titulo="Dia da semana" opcoes={DIAS} valor={s.diaSemana} aoMudar={(diaSemana) => mudar({ diaSemana })} />
                <EscolhaEmFolha rotulo="Tipo" titulo="Tipo da sessão" opcoes={TIPOS_SESSAO} valor={s.tipo} aoMudar={(t) => mudar({ tipo: t, frequenciaSemanal: t === 'ACESSORIOS' ? s.frequenciaSemanal : null })} />
              </View>
            </View>
            {s.tipo === 'ACESSORIOS' ? (
              <View style={estilos.campoCurto}>
                <CampoNumerico rotulo="Vezes por semana" inteiro valor={s.frequenciaSemanal} aoMudar={(frequenciaSemanal) => mudar({ frequenciaSemanal })} />
              </View>
            ) : null}
            {comTextoDeCardio ? (
              <Campo
                rotulo="Cardio da sessão (texto)"
                valor={s.cardio ?? ''}
                aoMudar={(t) => mudar({ cardio: t || null })}
                ajuda="Texto livre. Para prescrever duração, ritmo e zona, use “Adicionar cardio”."
                maxLength={500}
              />
            ) : null}
            <Campo
              rotulo="Observação da sessão (opcional)"
              valor={s.observacao ?? ''}
              aoMudar={(t) => mudar({ observacao: t || null })}
              linhas={2}
              maxLength={1000}
            />
          </View>
      ) : null}
      <View style={estilos.exercicios}>{p.children}</View>
      {!p.leitura && p.adicionarNoFim !== false && s.exercicios.length > 0 ? (
        <AdicionarProximoExercicio aoNovoExercicio={p.aoNovoExercicio} aoNovoCardio={p.aoNovoCardio} aoAbrirModelos={p.aoAbrirModelos} aoCriarGrupo={p.aoCriarGrupo} motivoSemGrupo={p.motivoSemGrupo} />
      ) : null}
      {menu ? <FolhaDeAcoes titulo={titulo} aoFechar={() => setMenu(false)} acoes={acoesDoMenu} /> : null}
  </>;
  // Barra de 4 px na cor da marca à esquerda da faixa: onde a sessão começa (protótipo de 30/10). É identidade, não status.
  return (
    <AlvoDeRolagem chave={s.uid} style={estilos.cresce}>
      <View style={estilos.semMoldura} nativeID={idDaSessao(s.uid)}>
        <View style={[estilos.faixaSolta, { borderWidth: bordas.bloco, borderColor: p.comProblema ? cores.perigo : cores.borda, borderLeftWidth: BARRA_DA_SESSAO, borderLeftColor: marca }]}>{cabecalho}</View>
        {corpo}
      </View>
    </AlvoDeRolagem>
  );
}

/**
 * "Adicionar próximo exercício" (protótipo de 30/10): o fim da lista é um bloco tracejado com as ações de acrescentar.
 * No fim do cartão da sessão (coluna única) ou da lista da coluna da esquerda (duas colunas).
 */
export type AcoesDeAdicionar = Pick<Props, 'aoNovoExercicio' | 'aoNovoCardio' | 'aoAbrirModelos' | 'aoCriarGrupo' | 'motivoSemGrupo'>;

export function AdicionarProximoExercicio({ acao, ...p }: AcoesDeAdicionar & { acao?: ReactNode }) {
  // Um destaque só por área (25/11, como o "Adicionar alimento" da dieta): o exercício em `acao`, o resto neutro.
  // Desde 26/11 os botões ficam um embaixo do outro, na largura toda (`BotaoDoBloco`).
  return (
    <BlocoAdicionar titulo="Adicionar próximo exercício" descricao="Escolha da biblioteca da consultoria ou use um modelo pronto." acao={acao}>
      <BotaoDoBloco rotulo="Adicionar exercício" tipo="acao" Icone={Plus} aoTocar={p.aoNovoExercicio} />
      <BotaoDoBloco rotulo="Adicionar cardio" tipo="secundario" Icone={HeartPulse} aoTocar={p.aoNovoCardio} />
      {p.aoAbrirModelos ? <BotaoDoBloco rotulo="Modelos prontos" tipo="secundario" Icone={NotebookTabs} aoTocar={p.aoAbrirModelos} /> : null}
      {p.aoCriarGrupo ? <BotaoDoBloco rotulo="Criar grupo" tipo="secundario" Icone={Link2} aoTocar={p.aoCriarGrupo} desabilitado={!!p.motivoSemGrupo} motivo={p.motivoSemGrupo ?? undefined} /> : null}
    </BlocoAdicionar>
  );
}

/**
 * As mesmas ações do "Adicionar próximo exercício" num menu (10/12): o "+" do trilho da lista recolhida e a linha
 * "+ Adicionar" do bloco recolhido. O "Criar grupo" fica apagado com o motivo, como no bloco.
 */
export function acoesDeAdicionar(p: AcoesDeAdicionar): AcaoDoMenu[] {
  return [
    { rotulo: 'Adicionar exercício', Icone: Plus, aoTocar: p.aoNovoExercicio },
    { rotulo: 'Adicionar cardio', Icone: HeartPulse, aoTocar: p.aoNovoCardio },
    ...(p.aoAbrirModelos ? [{ rotulo: 'Modelos prontos', Icone: NotebookTabs, aoTocar: p.aoAbrirModelos }] : []),
    ...(p.aoCriarGrupo ? [{ rotulo: 'Criar grupo', Icone: Link2, aoTocar: p.aoCriarGrupo, desabilitado: !!p.motivoSemGrupo, detalhe: p.motivoSemGrupo ?? undefined }] : []),
  ];
}

/** Id (web) da área "Editar sessão", para o `aria-controls` do botão. */
const idDosDados = (uid: string) => `dados-da-sessao-${uid}`;

/** "Editar sessão", com o que já tem além do nome entre parênteses: o recolhido não esconde conteúdo sem avisar. */
function textoDosDados(s: Sessao): string {
  const tem = [s.cardio ? 'texto de cardio' : null, s.observacao ? 'observação' : null].filter(Boolean);
  return `Editar sessão${tem.length ? ` (com ${tem.join(' e ')})` : ''}`;
}

/**
 * "Editar sessão" no cabeçalho: o desenho do `Botao` secundário (superfície 2, borda, `bordaCampo` ao passar), mas com
 * `aria-expanded`, porque abre e fecha a área logo abaixo da faixa (o `Botao` não passa o estado de aberto).
 * Na tela, só "Editar sessão"; "(com observação)" vai no nome acessível.
 */
function BotaoEditarSessao({ sessao, aberto, aoAlternar }: { sessao: Sessao; aberto: boolean; aoAlternar: () => void }) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={textoDosDados(sessao)} accessibilityState={{ expanded: aberto }}
      aria-expanded={aberto} aria-controls={aberto ? idDosDados(sessao.uid) : undefined} onPress={aoAlternar}
      style={(estado) => [estilos.editar, { backgroundColor: cores.superficie2, borderColor: sobre(estado) || aberto ? cores.bordaCampo : cores.borda }]}>
      <Pencil size={18} color={cores.texto} strokeWidth={2} />
      <Texto style={[estilos.rotuloEditar, { color: cores.texto }]}>Editar sessão</Texto>
    </Pressable>
  );
}

/** Largura da barra na cor da marca à esquerda do cartão da sessão. */
const BARRA_DA_SESSAO = 4;

const estilos = StyleSheet.create({
  editar: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, maxWidth: '100%',
    paddingHorizontal: espaco(2), paddingVertical: espaco(0.75), borderRadius: RAIO_CONTROLE, borderWidth: 1,
  },
  rotuloEditar: { fontFamily: fontes.semi, fontSize: 15 },
  // O mesmo vão das ações do `CabecalhoDeGrupo`; quebra por dentro só se nem os quatro juntos couberem (telas abaixo de 390).
  acoesJuntas: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1), maxWidth: '100%' },
  // Os campos ocupam a largura da sessão (11/11), com o fio à esquerda do acordeão (como as instruções do exercício).
  areaDosDados: { gap: espaco(2), paddingLeft: espaco(1.5), borderLeftWidth: 2 },
  linhaSessao: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1.5) },
  coluna: { flexDirection: 'column', alignItems: 'stretch' },
  nome: { flexGrow: 1, flexShrink: 1, flexBasis: 240 },
  escolhas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  campoCurto: { width: 180 },
  exercicios: { gap: espaco(1), flexGrow: 1 },
  semMoldura: { gap: espaco(2), flexGrow: 1 },
  // A sessão fica com a sobra até a base da janela (11/12, editor vazio até a base): a "Monte esta sessão" cresce nela.
  cresce: { flexGrow: 1 },
  faixaSolta: { borderRadius: RAIO, overflow: 'hidden' },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
});
