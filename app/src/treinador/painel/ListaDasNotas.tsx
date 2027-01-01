import { CheckCheck, Ellipsis, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { AvisoDeNotaNoTreino } from '../../api/avisosDeNota';
import {
  colunasDoModal, filtrarNotas, gruposParaVer, linhaDaNota, notasVistas, opcoesDoFiltro, resumoDoModal, rotuloDaVista, secoesDasNotas,
  textoDasNotasDeCima, textoDoMarcarTodas, TITULO_DAS_NOTAS, vazioDasNotas, vazioDasVistas, type FiltroDasNotas, type SecaoDeNotas,
} from '../../dominio/avisosDeNota';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { Alvenaria } from '../../ui/Alvenaria';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { Escolha } from '../../ui/Escolha';
import { Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { GrupoDaNota } from './GrupoDaNota';

/** Até ~1100 px (como o modal do interessado): dois cartões lado a lado e o topo numa linha. */
const LARGURA_DO_MODAL = 1100;
/** Cabeçalho, topo fixo (uma ou duas linhas) e recuos: o que não é lista na altura máxima da folha. Menor que o real, sobraria rolagem ao filtrar. */
const FORA_DA_LISTA = { umaLinha: 162, duasLinhas: 214 };
/** O cartão mais baixo (uma nota de uma linha) com o vão: a altura que a lista terá pelo menos, conhecida antes de medir. */
const ALTURA_DO_MENOR_CARTAO = 150;
const MARCAR_TODAS = 'Marcar todas como vistas';
const SO_HA_DOR = 'Nota de dor só sai uma por uma ou pelo botão do aluno.';

const vazio = (filtro: FiltroDasNotas, dias?: number): string =>
  filtro === 'ver' ? vazioDasNotas(dias) : filtro === 'dor' ? 'Nenhuma nota de dor para ver.' : vazioDasVistas(dias);

/**
 * O modal "Ver todas" das notas para ver. O topo fica fixo sob o título (só a lista rola): o resumo, o filtro com contagem
 * (Para ver, Só dor, Já vistas), a busca pelo aluno e "Marcar todas como vistas" (no celular, em "Mais ações"). Embaixo, "Precisa
 * de atenção" e "Outras notas", com os cartões em duas colunas independentes; em "Já vistas", quem viu e quando, com "Voltar
 * para a lista". O "marcar todas" vale só para o que está na tela e nunca leva nota de dor (o servidor também recusa).
 */
export function ListaDasNotas({ buscaInicial = '', dias, avisos, total, hoje, abrindo, aoAbrir, aoMarcar, aoMarcarTodas, aoDevolver, podeMarcar, aoFechar }: {
  /** O "+1 nota" do cartão abre já no aluno. */
  buscaInicial?: string;
  /** O "Período" do bloco, para os textos. */
  dias?: number;
  avisos: readonly AvisoDeNotaNoTreino[];
  /** Quantas há para ver, também as que ficaram fora dos 50 `avisos`. */
  total: number;
  hoje: string;
  abrindo: string | null;
  aoAbrir: (chave: string) => void;
  aoMarcar: (chaves: string[]) => void;
  aoMarcarTodas: (chaves: string[]) => void;
  aoDevolver: (chave: string) => void;
  /** Com `REGISTRO_REAGIR`: sem ela não há "Marcar como vista", "Marcar todas" nem "Voltar para a lista". */
  podeMarcar: boolean;
  aoFechar: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const [filtro, setFiltro] = useState<FiltroDasNotas>('ver');
  const [busca, setBusca] = useState(buscaInicial);
  const [porCima, setPorCima] = useState<'mais' | 'confirmar' | null>(null);
  const [alturaDaLista, setAlturaDaLista] = useState(0);
  const celular = width < LARGURA_MENU_LATERAL;
  const numaLinha = width >= LARGURA_DO_MODAL + espaco(4);

  const visiveis = filtrarNotas(avisos, filtro, busca);
  const semRecorte = filtro === 'ver' && !busca.trim();
  const marcaveis = filtro === 'vistas' ? [] : visiveis.filter((a) => !a.dor).map((a) => a.id);
  const motivo = marcaveis.length ? undefined : visiveis.length ? SO_HA_DOR : 'Não há nota para marcar.';
  const podeMarcarTodas = podeMarcar && filtro !== 'vistas';

  // PC: o modal é centralizado, então a altura que muda leva o topo junto e o clique se perde. Ao abrir, as colunas ainda não foram
  // medidas (vale a estimativa); ao filtrar ou buscar, vale também a altura da lista inteira.
  const grupos = gruposParaVer(avisos, hoje).length;
  const estimada = Math.ceil(grupos / (numaLinha ? 2 : 1)) * ALTURA_DO_MENOR_CARTAO;
  const cabe = (height - espaco(4)) * 0.9 - (numaLinha ? FORA_DA_LISTA.umaLinha : FORA_DA_LISTA.duasLinhas);
  const alturaMinima = celular ? 0 : Math.max(0, Math.min(cabe, Math.max(estimada, semRecorte ? 0 : alturaDaLista)));

  const resumo = (
    <View role="status" accessibilityLiveRegion="polite" style={estilos.resumo}>
      <Texto variante="suave" style={estilos.tabular}>{resumoDoModal(avisos, filtro, busca, total, dias)}</Texto>
    </View>
  );
  const marcarTodas = podeMarcarTodas && !celular ? (
    <DicaDoBotao rotulo={MARCAR_TODAS} motivo={motivo}>
      {(m) => <Botao tipo="fantasma" Icone={CheckCheck} rotulo={MARCAR_TODAS} desabilitado={!marcaveis.length} motivo={m} aoTocar={() => setPorCima('confirmar')} />}
    </DicaDoBotao>
  ) : null;
  const filtros = <Escolha<FiltroDasNotas> descricao="Quais notas" opcoes={opcoesDoFiltro(avisos, total)} valor={filtro} aoMudar={setFiltro} segmentosIguais={celular} />;
  const campo = (
    <View style={celular ? null : estilos.busca}>
      <Campo rotulo="Buscar pelo nome do aluno" rotuloOculto rotuloAcessivel="Buscar pelo nome do aluno" placeholder="Buscar aluno" valor={busca} aoMudar={setBusca}
        inputMode="search" autoCapitalize="none" autoCorrect={false} spellCheck={false} autoComplete="off" enterKeyHint="search" />
    </View>
  );

  return (
    <Folha visivel titulo={TITULO_DAS_NOTAS} aoFechar={aoFechar} largura={LARGURA_DO_MODAL} telaCheiaNoCelular
      acaoNoTopo={celular && podeMarcarTodas ? <IconeBotao Icone={Ellipsis} moldura rotulo="Mais ações das notas" aoTocar={() => setPorCima('mais')} /> : undefined}
      faixa={
        <View testID="topo-das-notas" style={[estilos.topo, numaLinha && estilos.linha]}>
          {numaLinha ? <>{resumo}{filtros}{campo}<View>{marcarTodas}</View></>
            : celular ? <>{resumo}{filtros}{campo}</>
              : <><View style={estilos.linha}>{resumo}<View style={estilos.fim}>{marcarTodas}</View></View><View style={estilos.linha}>{filtros}{campo}</View></>}
        </View>
      }>
      <View onLayout={(e) => { if (semRecorte) setAlturaDaLista(e.nativeEvent.layout.height); }}
        style={[estilos.corpo, { minHeight: alturaMinima }]}>
        {!visiveis.length ? (
          busca.trim()
            ? <Vazio texto="Nenhuma nota de aluno com esse nome neste filtro." acao={{ rotulo: 'Limpar busca', aoTocar: () => setBusca('') }} />
            : <Vazio texto={vazio(filtro, dias)} />
        ) : filtro === 'vistas' ? (
          <View role="list">
            <Alvenaria vao={espaco(1)} colunas={colunasDoModal(visiveis.length)} pecas={notasVistas(visiveis).map((a) => ({
              chave: a.id, peso: 1, conteudo: <NotaVista aviso={a} hoje={hoje} aoDevolver={podeMarcar ? () => aoDevolver(a.id) : undefined} />,
            }))} />
          </View>
        ) : secoesDasNotas(visiveis, hoje).map((s) => (
          <Secao key={s.chave} secao={s}>
            {s.grupos.map((g) => ({
              chave: g.chave,
              conteudo: <GrupoDaNota grupo={g} modo="modal" abrindo={abrindo} aoAbrir={aoAbrir} aoMarcar={aoMarcar} podeMarcar={podeMarcar} />,
            }))}
          </Secao>
        ))}
      </View>
      {porCima === 'mais' ? (
        <FolhaDeAcoes titulo="Mais ações" aoFechar={() => setPorCima(null)}
          acoes={[{ rotulo: MARCAR_TODAS, detalhe: motivo ?? textoDoMarcarTodas(marcaveis.length, visiveis.length - marcaveis.length), Icone: CheckCheck, desabilitado: !marcaveis.length, aoTocar: () => setPorCima('confirmar') }]} />
      ) : null}
      <PainelConfirmacao visivel={porCima === 'confirmar'} titulo={`${MARCAR_TODAS}?`}
        mensagem={`${textoDoMarcarTodas(marcaveis.length, visiveis.length - marcaveis.length)}. ${busca.trim() ? 'Só as desta busca. ' : ''}Vale para a equipe toda.`}
        rotuloConfirmar={`Marcar ${marcaveis.length}`} aoCancelar={() => setPorCima(null)}
        aoConfirmar={() => {
          setPorCima(null);
          aoMarcarTodas(marcaveis);
        }} />
    </Folha>
  );
}

/** Uma seção na largura toda, com os cartões em colunas independentes: vão fixo e coluna pela ordem (`ui/Alvenaria` com peso igual). */
function Secao({ secao, children }: { secao: SecaoDeNotas; children: { chave: string; conteudo: React.ReactNode }[] }) {
  const deCima = textoDasNotasDeCima(secao.noCartaoDeCima);
  return (
    <View testID={`notas-${secao.chave}`} style={estilos.secao}>
      <View>
        <Texto variante="rotulo" nivel={3}>{`${secao.titulo} (${secao.total})`}</Texto>
        {deCima ? <Texto variante="pequeno">{deCima}</Texto> : null}
      </View>
      {children.length ? <View role="list"><Alvenaria vao={espaco(1)} colunas={colunasDoModal(children.length)} pecas={children.map((c) => ({ ...c, peso: 1 }))} /></View> : null}
    </View>
  );
}

/** Uma nota do histórico: quem viu e quando ("Vista por Saraiva · hoje 15:02") e a volta para a lista da equipe. */
function NotaVista({ aviso, hoje, aoDevolver }: { aviso: AvisoDeNotaNoTreino; hoje: string; aoDevolver?: () => void }) {
  const { cores } = useTema();
  const l = linhaDaNota(aviso, hoje);
  return (
    <View role="listitem" style={[estilos.vista, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <View style={estilos.titulo}>
        <Texto variante="bloco" numberOfLines={1} style={estilos.encolhe}>{l.alunoNome}</Texto>
        <Texto variante="suave" numberOfLines={1} style={estilos.encolhe}>{l.exercicio}</Texto>
        {l.dor ? <Selo texto="Dor" tipo="atencao" /> : null}
      </View>
      {l.trecho ? <Texto numberOfLines={2}>{`“${l.trecho}”`}</Texto> : null}
      <View style={estilos.rodape}>
        <Texto variante="pequeno" style={[estilos.encolhe, estilos.tabular]}>{rotuloDaVista(l.vistaPor, aviso.vistoEm!, hoje)}</Texto>
        {aoDevolver ? <Botao tipo="fantasma" tamanho="pequeno" Icone={Undo2} rotulo="Voltar para a lista" rotuloAcessivel={`Voltar para a lista: ${l.alunoNome}, ${l.exercicio}`} aoTocar={aoDevolver} /> : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  topo: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  resumo: { flexShrink: 0 },
  busca: { flex: 1, minWidth: 0 },
  fim: { marginLeft: 'auto' },
  corpo: { gap: espaco(3) },
  secao: { gap: espaco(1) },
  vista: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5), paddingTop: espaco(1), gap: espaco(0.5) },
  titulo: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1) },
  // Números na fonte do app, com a mesma largura (não em mono).
  tabular: { fontVariant: ['tabular-nums'] },
  encolhe: { flexShrink: 1, minWidth: 0 },
  rodape: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), minHeight: espaco(5.5) },
});
