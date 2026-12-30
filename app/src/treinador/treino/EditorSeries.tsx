import { NotebookTabs, Plus } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { Configuracao, PapelDaSerie, PerfilPrescrito, Serie, TipoDeTecnica } from '../../api/tipos';
import { agrupar, tituloDoGrupoDeSeries, type GrupoDeSeries } from '../../dominio/agrupamento';
import { adicionarSerie, alterarGrupoComANova, LIMITE_SERIES, mudarQuantidade, novoExercicio, removerGrupo, type AlteracaoDeGrupo } from '../../dominio/editorTreino';
import { uidDaAbaAposMudar } from '../../dominio/inspetorDoTreino';
import { agruparComBloco, membrosAposMudar, membrosDoBloco, moverBloco } from '../../dominio/blocoAberto';
import { restPauseNestaSerie } from '../../dominio/exemplosDePrescricao';
import { resumoDoBloco } from '../../dominio/editorDeTreino';
import { codigoTrabalho, nomeDoTipo, tecnicaNaMetodologia } from '../../dominio/metodologia';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { linhaDoPerfilNaSerie } from '../../dominio/perfilDeResistencia';
import { validarExercicio } from '../../dominio/validacaoDoTreino';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { focarCampoDaLinhaAberta } from '../../ui/focarCampoDaLinhaAberta';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { cargaDoBloco, FALTA_A_CARGA } from './cargaDaSerie';
import { AvisoDoCampo, ErroDoCampo } from './CamposDaPrescricao';
import { EditorGrupo, faltaCargaNoGrupo, nivelDoGrupo, type Nivel } from './EditorDoGrupoDeSeries';
import { LARGURA_DAS_COLUNAS, TabelaDeBlocos, type LinhaDoBloco } from './TabelaDeBlocos';
import { useCorDosTipos, type CorDaSerieNaTela } from '../../ui/useCorDosTipos';
import { reordenarPorPassos } from '../../dominio/reordenar';
import { opcoesDeTecnica, opcoesDeTipo, problemasDoExercicioSemSeries, problemasPorSerie } from './opcoesDoEditor';

interface Props {
  series: Serie[];
  config: Configuracao | null;
  /** Exercício de cardio: só a prescrição de cardio, sem tipo, técnica, carga nem RIR. */
  cardio: boolean;
  aoMudar: (series: Serie[]) => void;
  /**
   * Aba aberta controlada por quem usa (o editor de treino guarda uma por exercício, para o "ir ao primeiro" abrir a série
   * com problema): uid de uma série qualquer do grupo; nulo ou desconhecido = o primeiro grupo. Sem `aoAbrirGrupo`, o
   * componente guarda a aba sozinho (receita de séries do Planejamento).
   */
  grupoAbertoUid?: string | null;
  aoAbrirGrupo?: (serieUid: string | null) => void;
  /** Exercício sem carga (elástico, peso corporal): a faixa da carga fica só com o RIR. */
  semCarga?: boolean;
  /** `false` no membro de superset/circuito cujo descanso é depois da volta: a série não acusa "Falta o descanso". */
  descansoPorSerie?: boolean;
  /** O pedido de perfil de resistência do exercício: vale nas séries sem um próprio. */
  perfilDoExercicio?: PerfilPrescrito | null;
  /** Abre a folha de receitas; com ela, o estado vazio oferece "Usar receita" antes dos botões de tipo (D13). */
  aoUsarReceita?: () => void;
  /** Só para ver (o exercício avançado no modo Simples): a tabela sem abrir, mover, arrastar nem "+ Nova série". */
  somenteLeitura?: boolean;
}

/** A ordem dos botões de 1 clique do "+ Nova série" (FS, WS, Back off, Aquecimento), pelo papel do tipo. */
const ORDEM_DOS_PAPEIS: PapelDaSerie[] = ['PREPARACAO', 'TRABALHO', 'POS_TRABALHO', 'AQUECIMENTO', 'OUTRO'];
/** As técnicas que ganham botão próprio: criam uma série de trabalho já com a técnica. */
const TECNICAS_DE_1_CLIQUE: TipoDeTecnica[] = ['REST_PAUSE', 'CLUSTER', 'DROP_SET'];

/**
 * Séries do exercício: uma aba por grupo ("Série 2 · WS"), o "+ Nova série" tracejado depois das abas (que mostra os botões
 * de 1 clique, "+ FS", "+ WS", "+ Rest pause"...) e, embaixo, o grupo da aba aberta (`EditorDoGrupoDeSeries`): o formulário
 * em linhas (a prévia do aluno é o "Ver como o aluno" do cabeçalho, D7 de 01/12). Séries iguais e seguidas formam um grupo e
 * se editam juntas; o % e o RIR de cada série são próprios. Cada campo mostra o erro e o aviso da validação (a mesma da publicação).
 * O bloco aberto é congelado (R1128-C03, `dominio/blocoAberto`): enquanto está aberto, as mudanças valem só para as séries
 * dele e ele não junta com o vizinho; ao fechar (ou abrir outro), vale de novo o agrupamento.
 */
export function EditorSeries({ series, config, cardio, aoMudar: aoMudarFora, grupoAbertoUid, aoAbrirGrupo, semCarga = false, descansoPorSerie = true, aoUsarReceita, perfilDoExercicio, somenteLeitura = false }: Props) {
  const unidade = useUnidadeDeCarga();
  const cfg = config ?? CONFIGURACAO_PADRAO;
  const corDosTipos = useCorDosTipos(cfg);
  const modalidade = cardio ? 'CARDIO' : null;
  // A largura desta coluna, não da janela (no inspetor de 1280 a coluna é estreita): abaixo das colunas da tabela, a linha
  // vira divulgação (`empilhado`).
  const [largura, setLargura] = useState<number | null>(ultimaLargura);
  const medir = (e: LayoutChangeEvent) => { ultimaLargura = e.nativeEvent.layout.width; setLargura(ultimaLargura); };
  // Uma aba por grupo; quem controla é o editor de treino (D8) quando passa `aoAbrirGrupo`, mesmo antes do primeiro toque.
  const [abertoInterno, setAbertoInterno] = useState<string | null>(null);
  const controlado = aoAbrirGrupo !== undefined;

  const guardado = controlado ? grupoAbertoUid ?? null : abertoInterno;
  // Séries no padrão da dieta (19/11): tocar na série aberta fecha. Nada abre por padrão (11/12): nulo e o sentinela são
  // todas recolhidas; só a série nova, a receita e a pendência abrem a delas (uid desconhecido segue o "primeiro grupo").
  const fechado = guardado === null || guardado === NENHUM_BLOCO_ABERTO;
  // Quem é do bloco aberto, congelado na última mudança feita nele (o que estava no bloco ao abrir, mais as cópias do "+").
  const [membrosGuardados, setMembrosGuardados] = useState<string[] | null>(null);
  const membros = fechado ? null : membrosDoBloco(series, guardado, membrosGuardados);
  const grupos = agruparComBloco(series, membros);
  const grupoAberto = fechado ? null : (grupos.find((x) => guardado !== null && x.series.some((s) => s.uid === guardado)) ?? grupos[0] ?? null);
  const uidAberto = grupoAberto?.series[0].uid ?? null;
  // A série que a pessoa abriu (o guardado, se é do grupo; senão a 1ª): é a chave do editor e o que segue a aba depois de
  // uma mudança. Pela 1ª do grupo, juntar a aberta ao grupo de cima (o − de um bloco que a deixa igual à anterior) trocava
  // a chave e remontava o editor, perdendo o modo dos blocos e o foco (S10, `EditorSeries.chave.test.tsx`).
  const uidDaSerieAberta = guardado !== null && grupoAberto?.series.some((s) => s.uid === guardado) ? guardado : uidAberto;
  // Compara com o guardado, não com o exibido: nulo (ou a 2ª série do grupo) precisa virar o uid certo ao mover ou tirar séries.
  const definirAberto = (uid: string | null) => {
    if (uid === guardado) return;
    if (aoAbrirGrupo) aoAbrirGrupo(uid);
    else setAbertoInterno(uid);
  };
  /** Abrir outro bloco (ou fechar): o novo começa pelo agrupamento, sem o congelado do anterior. */
  const abrirBloco = (uid: string | null) => { setMembrosGuardados(null); definirAberto(uid); };
  /**
   * Toda mudança nas séries passa por aqui: a aba aberta segue o grupo (ou passa ao vizinho, se ele sumiu) e o bloco aberto
   * continua com as mesmas séries (mais as novas que a mudança somou a ele; `sair` tira as que a mudança separou).
   * `abrir` (série nova, receita, a nova que se separou) abre esse bloco, com `bloco` como membros se vier.
   */
  const aoMudar = (novas: Serie[], abrir?: string | null, opcoes: { sair?: string[]; bloco?: string[] } = {}) => {
    aoMudarFora(novas);
    // Tudo fechado continua fechado (arrastar não reabre a série 1); série nova e receita abrem a delas.
    if (abrir !== undefined) {
      setMembrosGuardados(opcoes.bloco ?? null);
      definirAberto(abrir);
    } else if (!fechado) {
      setMembrosGuardados(membrosAposMudar(series, novas, membros ?? [], opcoes.sair));
      definirAberto(uidDaAbaAposMudar(series, novas, uidDaSerieAberta));
    }
  };
  const cheio = series.length >= LIMITE_SERIES;
  const tipos = opcoesDeTipo(cfg, series);
  const validacao = useMemo(() => {
    const r = validarExercicio({ ...novoExercicio(), nome: 'Exercício', modalidade, series }, cfg);
    return {
      porSerieErros: problemasPorSerie(r.erros, r.avisos, series.length),
      daLista: problemasDoExercicioSemSeries(r.erros),
      avisosDaLista: problemasDoExercicioSemSeries(r.avisos),
    };
  }, [series, cfg, modalidade]);
  /** Série nova (e receita) abre a aba nova, a do último grupo (D12). */
  const doUltimo = (novas: Serie[]) => agrupar(novas).at(-1)?.series[0].uid ?? null;
  // Série criada (o "+ Nova série" e os de 1 clique) abre em edição com o foco no 1º campo (11/12), depois de o bloco aparecer.
  const raiz = useRef<View>(null);
  const [criadas, setCriadas] = useState(0);
  useEffect(() => { if (criadas) focarCampoDaLinhaAberta(raiz.current); }, [criadas]);
  const adicionar = (tipo: string | undefined, tecnica: TipoDeTecnica | null) => {
    const novas = adicionarSerie(series, cfg, tipo, tecnica, modalidade);
    setCriadas((n) => n + 1);
    aoMudar(novas, doUltimo(novas));
  };
  const motivoCheio = cheio ? `O exercício já tem ${LIMITE_SERIES} séries, o máximo.` : undefined;
  // A série que o "+ Nova série" acabou de somar ao bloco aberto: o tipo e a técnica escolhidos depois valem só para ela
  // (`alterarGrupoComANova`), sem reescrever as séries que já estavam no bloco. Abrir outro bloco esquece.
  const [uidDaNova, setUidDaNova] = useState<string | null>(null);
  const alterar = (g: GrupoDeSeries, m: AlteracaoDeGrupo) => {
    const r = alterarGrupoComANova(series, g, m, cfg, uidDaNova);
    // A nova que se separou fica sozinha no bloco aberto (sem juntar com o vizinho que tenha ficado igual a ela).
    if (r.separou && uidDaNova) aoMudar(r.series, uidDaNova, { bloco: [uidDaNova] });
    else aoMudar(r.series);
  };
  const iAberto = grupoAberto ? grupos.findIndex((g) => g.series[0].uid === uidAberto) : -1;
  const g = iAberto >= 0 ? grupos[iAberto] : null;
  const rotuloDaNova = cardio ? 'Novo cardio' : 'Nova série';
  // 27/11: "+ Nova série" (a última linha da tabela) já adiciona a série (a de trabalho da metodologia, `novaSerie`) e a
  // abre em edição; o tipo e a técnica se trocam nela. Os botões de 1 clique ("+ FS", "+ Cluster"…) ficam no estado vazio.
  const aoNova = () => {
    const novas = adicionarSerie(series, cfg, undefined, null, modalidade);
    setUidDaNova(novas.length > series.length ? novas[novas.length - 1].uid : null);
    setCriadas((n) => n + 1);
    aoMudar(novas, doUltimo(novas));
  };
  const nova = <Botao rotulo={rotuloDaNova} tipo="secundario" Icone={Plus} desabilitado={cheio} motivo={motivoCheio} aoTocar={aoNova} />;
  const botoesDaNova = cardio || cheio ? null : <BotoesDeNovaSerie config={cfg} aoAdicionar={adicionar} />;
  // Estreito (390): a linha vira divulgação e o editor abre logo abaixo da série escolhida (guia premium pág. 9).
  const empilhado = largura !== null && largura < LARGURA_DAS_COLUNAS;
  const editor = g ? <EditorGrupo key={uidDaSerieAberta} aoFechar={() => abrirBloco(NENHUM_BLOCO_ABERTO)} grupo={g} series={series} config={cfg} cardio={cardio} semCarga={semCarga} perfilDoExercicio={perfilDoExercicio}
    descansoSoDoGrupo={!descansoPorSerie}
    tipos={tipos} podeMais={!cheio} numero={iAberto + 1}
    porSerie={validacao.porSerieErros}
    aoAlterar={(m) => alterar(g, m)}
    aoMudarSeries={(novas, so) => aoMudar(novas, so, so ? { bloco: [so] } : undefined)}
    aoQuantidade={(n) => aoMudar(mudarQuantidade(series, g, n, cfg))}
    aoRestPauseNaUltima={() => aoMudar(restPauseNestaSerie(series, g, cfg), undefined, { sair: [g.series[g.series.length - 1].uid] })}
    aoRemover={() => aoMudar(removerGrupo(series, g))} /> : null;
  const linhas = grupos.map((x, i) => {
    const faltaCarga = !cardio && faltaCargaNoGrupo(validacao.porSerieErros, x);
    const tipo = cardio ? undefined : tipos.find((t) => t.valor === x.series[0].tipo)?.rotulo ?? nomeDoTipo(cfg, x.series[0].tipo);
    return {
      valor: x.series[0].uid,
      rotulo: `Série ${i + 1}${tipo ? ` · ${tipo}` : ''}`,
      serie: `Série ${i + 1}`,
      tipo,
      ...comCor(corDosTipos.daSerie(x.series[0].tipo)),
      carga: cardio ? '—' : faltaCarga ? FALTA_A_CARGA : cargaDoBloco(x, cfg, unidade),
      cargaFalta: faltaCarga,
      // Cardio e membro de grupo com o descanso depois da volta não acusam "Falta o descanso".
      resumo: resumoDoBloco(x, cfg, { ignorarDescanso: cardio || !descansoPorSerie }),
      perfil: cardio ? null : linhaDoPerfilNaSerie(perfilDoExercicio, series, x.series[0]),
      problema: problemaDaAba(nivelDoGrupo(validacao.porSerieErros, x)),
      edicao: `Editando série ${i + 1}${cardio ? '' : `, ${tituloDoGrupoDeSeries(x, cfg)}`}`,
    };
  });
  return <View ref={raiz} style={estilos.lista} onLayout={medir}>
    {grupos.length > 0 && somenteLeitura ? <TabelaDeBlocos somenteLeitura ativa={null} aoMudar={() => undefined} empilhado={empilhado} semCarga={semCarga} linhas={linhas} />
      : grupos.length > 0 ? <TabelaDeBlocos ativa={uidAberto} aoMudar={(uid) => { setUidDaNova(null); abrirBloco(uid ?? NENHUM_BLOCO_ABERTO); }}
      empilhado={empilhado} detalhe={editor}
      // "Mover para cima/baixo" do ⋯ de cada linha (a alternativa ao arrastar): o bloco anda e a aberta vai junto.
      aoMover={(i, d) => aoMudar(moverBloco(series, grupos, i, d))}
      // Arrastar (18/11): a mesma regra da seta, um vizinho por vez, achando o bloco pela 1ª série dele (nos blocos da tela).
      aoSoltar={(de, para) => {
        const uid = grupos[de]?.series[0].uid;
        const blocos = (s: Serie[]) => agruparComBloco(s, membros);
        aoMudar(reordenarPorPassos(series, para, (s) => blocos(s).findIndex((x) => x.series.some((y) => y.uid === uid)), (s, i, d) => moverBloco(s, blocos(s), i, d)));
      }}
      semCarga={semCarga}
      linhas={linhas}
      // Cheio, a linha sai do fim da tabela: o botão desabilitado com o motivo fica embaixo dela.
      nova={cheio ? undefined : { rotulo: rotuloDaNova, aoTocar: aoNova }} />
      : <View style={estilos.vazio}>
        <Texto variante="suave">Nenhuma série ainda.</Texto>
        {aoUsarReceita && !somenteLeitura ? <LinhaDeAcoes><Botao rotulo="Usar receita de séries" tipo="acao" Icone={NotebookTabs} aoTocar={aoUsarReceita} /></LinhaDeAcoes> : null}
        {somenteLeitura ? null : botoesDaNova ?? <LinhaDeAcoes>{nova}</LinhaDeAcoes>}
      </View>}
    {grupos.length > 0 && cheio && !somenteLeitura ? <LinhaDeAcoes>{nova}</LinhaDeAcoes> : null}
    <ErroDoCampo mensagem={validacao.daLista.series} />
    <AvisoDoCampo mensagem={validacao.avisosDaLista.series} />
  </View>;
}

/**
 * Os botões de 1 clique: um por tipo da metodologia (na ordem FS, WS, Back off, Aquecimento) e, se a metodologia tem a
 * técnica e há tipo de trabalho, "Rest pause", "Cluster" e "Drop-set", que já criam a série de trabalho com ela.
 */
function BotoesDeNovaSerie({ config, aoAdicionar }: { config: Configuracao; aoAdicionar: (tipo: string | undefined, tecnica: TipoDeTecnica | null) => void }) {
  const ws = codigoTrabalho(config);
  const porTipo = ORDEM_DOS_PAPEIS.flatMap((papel) => config.tipos.filter((t) => t.papel === papel && t.codigo.trim()));
  const tecnicas = ws ? opcoesDeTecnica(config).filter((o): o is { valor: TipoDeTecnica; rotulo: string } =>
    o.valor !== 'NENHUMA' && TECNICAS_DE_1_CLIQUE.includes(o.valor) && tecnicaNaMetodologia(config, o.valor)) : [];
  return <View style={estilos.juntos} role="group" aria-label="Adicionar série">
    <Texto variante="rotulo">Adicionar</Texto>
    <LinhaDeAcoes>
      {porTipo.map((t) => <Botao key={t.codigo} rotulo={nomeDoTipo(config, t.codigo)} rotuloAcessivel={`Adicionar ${nomeDoTipo(config, t.codigo)}`} tipo="secundario" Icone={Plus}
        aoTocar={() => aoAdicionar(t.codigo, null)} />)}
      {tecnicas.map((o) => <Botao key={o.valor} rotulo={o.rotulo} rotuloAcessivel={`Adicionar ${nomeDoTipo(config, ws)} com ${o.rotulo}`} tipo="secundario" Icone={Plus}
        aoTocar={() => aoAdicionar(ws ?? undefined, o.valor)} />)}
    </LinhaDeAcoes>
  </View>;
}

/** Cor da linha e do selo (o selo fica neutro no modo "Cor de ação"; cardio e "Outro" ficam sem cor). */
function comCor(c: CorDaSerieNaTela): Pick<LinhaDoBloco, 'cor' | 'categoria' | 'marcador'> {
  return { cor: c.cor, categoria: c.categoria ?? undefined, marcador: c.marcador };
}

function problemaDaAba(nivel: Nivel): 'perigo' | 'atencao' | undefined {
  return nivel === 'sucesso' ? undefined : nivel;
}

/** Nenhuma série aberta (tocar na aberta ou "Fechar edição"): nunca é uid de série (`novoUid` gera UUID). */
const NENHUM_BLOCO_ABERTO = 'nenhum-bloco-aberto';

/**
 * Última largura medida: o cartão do exercício remonta ao trocar de exercício, e todos têm a mesma largura (sem piscar).
 * shortcut: na 1ª montagem ainda não há medida e a tabela sai em colunas por um quadro também no estreito; se o salto
 * incomodar, medir mais acima.
 */
let ultimaLargura: number | null = null;

const estilos = StyleSheet.create({
  lista: { gap: espaco(1.5) },
  juntos: { gap: espaco(0.5) },
  vazio: { gap: espaco(1) },
});
