import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Plus, Trash2 } from 'lucide-react-native';
import { IconeBotao } from '../../ui/IconeBotao';
import type { SituacaoDoEditor } from '../../dominio/barraDoEditor';
import { CabecalhoDoItem } from '../plano/CabecalhoDoItem';
import { TelaDoEditor, useCabecalhoUnico } from '../plano/TelaDoEditor';
import type { PreviaDoPlano } from '../plano/FolhaVerComoAluno';
import { TopoDoModelo } from '../plano/TopoModelo';
import { useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { alterarReceita, listarReceitas } from '../../api/rotas';
import type { Configuracao, ConteudoPastaModelo, Receita, Serie } from '../../api/tipos';
import { normalizarDieta } from '../../dominio/dieta';
import { LIMITE_DESCRICAO_DO_MODELO } from '../../dominio/modelos';
import { todasAsSessoes } from '../../dominio/semanasDoTreino';
import { SUBTITULO_DO_MODELO, tituloDoModelo } from '../../dominio/planoDoAluno';
import { secoesDaDieta } from '../../dominio/variacoesDaDieta';
import { limparAquecimento } from '../../dominio/camposDoAquecimento';
import { mover, normalizarTreino, novoExercicio, seriesDaReceita, seriesParaReceita } from '../../dominio/editorTreino';
import { validarExercicio } from '../../dominio/validacaoDoTreino';
import { ehReceitaDeCardio } from '../../dominio/receitasDeCardio';
import { planoDaReceitaDeSeries } from '../../dominio/previaDoAluno';
import { mobilidadeParaApi, normalizarMobilidade } from '../../dominio/mobilidade';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { NoPlano } from '../../ui/NoPlano';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { useAtalhosDeDesfazer } from '../../ui/useAtalhosDeDesfazer';
import { desfazer as desfazerNoHistorico, historicoVazio, refazer as refazerNoHistorico, registrar, rotuloDoDesfazer, rotuloDoRefazer, type Historico } from '../../dominio/historicoDoEditor';
import { rotuloDasSeries } from '../../dominio/rotuloDaMudanca';
import { useCarregar } from '../../ui/useCarregar';
import { useSecoesAbertas } from '../../ui/useSecoesAbertas';
import { FolhaReceitas } from '../FolhaReceitas';
import { metodologiaParaSalvar, problemasDaMetodologia, type MetodologiaEmEdicao } from '../../dominio/edicaoMetodologia';
import { CartaoMetodologia } from '../marca/CartaoMetodologia';
import { listaDeProblemas, motivoDoSalvar } from '../marca/problemasDaTela';
import { SobreOModelo } from '../mobilidade/SobreAMobilidade';
import { AvisoDoAquecimento } from '../treino/AvisoDoAquecimento';
import { ContextoDosBlocosNovos, useBlocosNovos } from '../treino/blocosNovos';
import { EditorDoCardio } from '../treino/EditorDoCardio';
import { EditorSeries } from '../treino/EditorSeries';

/**
 * Editor dos modelos do Planejamento que não têm editor próprio (séries, metodologia, pacote); a mobilidade tem o seu. A receita
 * de séries que é só de cardio abre no editor de cardio, nunca na tabela de séries.
 */
export function EditorModelo({ receita: r, aoRecarregar, salvoAs, aoSalvar }: { receita: Receita; aoRecarregar: () => void; salvoAs: Date | null; aoSalvar: (quando: Date) => void }) {
  const [nome, setNome] = useState(r.nome); const [descricao, setDescricao] = useState(r.descricao ?? '');
  // O conteúdo em edição e o histórico do desfazer (R1128-C08) andam juntos; `salvo` é o que o servidor tem.
  const [edicao, setEdicao] = useState(() => ({ conteudo: r.tipo === 'SERIES' ? { series: seriesDaReceita(r.conteudo) } as unknown : r.conteudo, historico: historicoVazio<unknown>() }));
  const conteudo = edicao.conteudo;
  // Pelo que está salvo: tirar todos os blocos não vira a receita para séries.
  const cardio = r.tipo === 'SERIES' && ehReceitaDeCardio(r.conteudo);
  const blocosNovos = useBlocosNovos();
  const [salvo, setSalvo] = useState({ conteudo, nome: r.nome, descricao: r.descricao ?? '' });
  const [salvando, setSalvando] = useState(false); const [erro, setErro] = useState<unknown>(null);
  // Nada é salvo sozinho: qualquer mudança fica pendente até "Salvar modelo" e sair da tela pergunta antes ("Salvar e sair"
  // está entre as opções). Desfazer até o salvo não deixa nada pendente.
  const pendente = conteudo !== salvo.conteudo || nome !== salvo.nome || descricao !== salvo.descricao;
  const mudarConteudo = (novo: unknown) => setEdicao((e) => {
    if (novo === e.conteudo) return e;
    const nomeDaMudanca = r.tipo === 'SERIES'
      ? rotuloDasSeries((e.conteudo as { series: Serie[] }).series, (novo as { series: Serie[] }).series)
      : { rotulo: 'Alteração', chave: 'conteudo' };
    return { conteudo: novo, historico: registrar(e.historico as Historico<unknown>, e.conteudo, nomeDaMudanca?.rotulo ?? 'Alteração', Date.now(), nomeDaMudanca?.chave) };
  });
  const desfazer = () => setEdicao((e) => { const x = desfazerNoHistorico(e.historico, e.conteudo); return x ? { conteudo: x.conteudo, historico: x.historico } : e; });
  const refazer = () => setEdicao((e) => { const x = refazerNoHistorico(e.historico, e.conteudo); return x ? { conteudo: x.conteudo, historico: x.historico } : e; });
  // O botão e os atalhos só na receita de séries (o editor de séries, R1128-C08); metodologia e pacote ficam como estavam.
  const comDesfazer = r.tipo === 'SERIES';
  useAtalhosDeDesfazer(comDesfazer ? desfazer : () => undefined, comDesfazer ? refazer : () => undefined);
  const cabecalhoUnico = useCabecalhoUnico();
  const [adicionar, setAdicionar] = useState<'PLANO_TREINO' | 'PLANO_DIETA' | 'MOBILIDADE' | null>(null);
  const { avisar } = useAviso();
  // Modelo de séries usa a metodologia da consultoria (a primeira, como o servidor faz nos planos), não a do sistema:
  // a regra de % do FS e as faixas de repetição são as do treinador. Sem nenhuma, vale a padrão.
  const metodologias = useCarregar(r.tipo === 'SERIES' ? 'metodologias' : null, () => listarReceitas('METODOLOGIA'));
  const configDaConsultoria = (metodologias.dados?.[0]?.conteudo as Configuracao | undefined) ?? CONFIGURACAO_PADRAO;
  const pasta = conteudo as ConteudoPastaModelo;
  // Itens do pacote nascem fechados (um só nasce aberto); o que acaba de entrar no pacote abre. Id = posição na lista.
  const itensAbertos = useSecoesAbertas(r.tipo === 'PASTA_PLANO' ? pasta.planos.map((_, i) => String(i)) : []);
  const metodologia = r.tipo === 'METODOLOGIA' ? (conteudo as MetodologiaEmEdicao) : null;
  // Séries do modelo: as mesmas regras da publicação (a API as confere também na receita), por campo no editor.
  const errosDasSeries = r.tipo === 'SERIES'
    ? validarExercicio({ ...novoExercicio(), nome: 'Modelo', modalidade: cardio ? 'CARDIO' : null, series: (conteudo as { series: ReturnType<typeof seriesDaReceita> }).series }, configDaConsultoria).erros.filter((e) => e.caminho.startsWith('series[')).length
    : 0;
  // Um só motivo para o "Salvar modelo" desabilitado, o mesmo em todo tipo.
  const motivo = !nome.trim() ? 'Informe o nome do modelo.'
    : r.tipo === 'SERIES' && !(conteudo as { series: unknown[] }).series.length ? (cardio ? 'Adicione ao menos um bloco.' : 'Adicione ao menos uma série.')
      : cardio && errosDasSeries > 0 ? 'Complete ou corrija os blocos antes de salvar.'
      : r.tipo === 'SERIES' && errosDasSeries > 0 ? `Corrija ${errosDasSeries === 1 ? '1 problema' : `${errosDasSeries} problemas`} nas séries (marcados em vermelho) antes de salvar.`
      : metodologia ? motivoDoSalvar(listaDeProblemas(metodologia, problemasDaMetodologia(metodologia))) : null;
  const paraApi = (c: unknown) => r.tipo === 'SERIES' ? seriesParaReceita((c as { series: ReturnType<typeof seriesDaReceita> }).series)
    : r.tipo === 'METODOLOGIA' ? metodologiaParaSalvar(c as MetodologiaEmEdicao) : c;
  /** Devolve `true` se salvou (o "Salvar e sair" da guarda espera a resposta). */
  const salvar = async (): Promise<boolean> => {
    if (motivo !== null) return false;
    setSalvando(true); setErro(null);
    try { await alterarReceita(r.id, { ...r, nome: nome.trim(), descricao: descricao.trim() || null, conteudo: paraApi(conteudo) }); setSalvo({ conteudo, nome, descricao }); aoSalvar(new Date()); avisar('Modelo salvo.', 'sucesso'); aoRecarregar(); return true; }
    catch (e) { setErro(e); return false; } finally { setSalvando(false); }
  };
  useGuardaDeSaida(pendente, salvar, { nome });
  // "Sobre o modelo" em todo tipo (28/11): Nome (1/3) e Descrição (2/3) na mesma linha.
  const erroDoNome = nome.trim() ? null : 'Informe o nome do modelo.';
  const cartaoDoNome = <SobreOModelo nome={nome} descricao={descricao} maximoDaDescricao={LIMITE_DESCRICAO_DO_MODELO} erroDoNome={erroDoNome}
    aoMudarNome={setNome} aoMudarDescricao={setDescricao} />;
  // Receita de séries (D7 de 01/12): "Ver como o aluno" mostra as séries num exercício de exemplo, já aberto nele.
  const previa = r.tipo === 'SERIES'
    ? (): PreviaDoPlano => ({ tipo: 'treino', abrirEm: 'exercicio', estado: planoDaReceitaDeSeries({ id: r.id, nome }, (conteudo as { series: ReturnType<typeof seriesDaReceita> }).series, configDaConsultoria) })
    : undefined;
  const situacao: SituacaoDoEditor = salvando ? 'salvando' : erro ? 'erro' : pendente ? 'pendente' : 'salvo';
  // O aviso do molde no subtítulo do cabeçalho, como no modelo de treino (28/11), não mais numa faixa no corpo.
  const doModelo: ComponentProps<typeof Cabecalho> = {
    titulo: tituloDoModelo(r.tipo, cardio), subtitulo: SUBTITULO_DO_MODELO, voltar: '/treinador/planejamento',
    descricao: 'O molde que você reaproveita: monte aqui e aplique a um aluno, que recebe uma cópia sem ligação com o modelo.',
    trilha: [{ rotulo: 'Planejamento', href: '/treinador/planejamento' }, { rotulo: tituloDoModelo(r.tipo, cardio) }],
  };
  // O arranjo do editor de treino (10/12): na web a partir de 768 px, as ações na linha do título, que rola com a página.
  const topo = (comCabecalho: boolean) => (
    <TopoDoModelo situacao={situacao} salvoAs={salvoAs} mensagemDeErro={erro ? textoDoErro(erro) : null} salvando={salvando}
      desabilitado={motivo !== null} motivo={motivo ?? undefined} aoSalvar={() => void salvar()} aoRecarregar={aoRecarregar} receita={r} previa={previa}
      desfazer={comDesfazer ? { rotulo: rotuloDoDesfazer(edicao.historico), aoDesfazer: desfazer, rotuloRefazer: rotuloDoRefazer(edicao.historico), aoRefazer: refazer } : undefined}
      cabecalho={comCabecalho ? doModelo : undefined} />
  );
  return <TelaDoEditor
    cabecalhoRola
    cabecalho={cabecalhoUnico ? topo(true) : <Cabecalho {...doModelo} />}
    barra={cabecalhoUnico ? null : topo(false)}>
    {cartaoDoNome}
    {erro ? <Botao rotulo="Recarregar modelo (descartar alterações)" tipo="secundario" aoTocar={aoRecarregar} /> : null}
    {metodologia ? <CartaoMetodologia configuracao={metodologia} aoMudar={mudarConteudo} codigosSalvos={codigosDaVersaoSalva(r.conteudo)} /> : null}
    {cardio ? <Cartao titulo="Prescrição do cardio"><ContextoDosBlocosNovos value={blocosNovos}>
      <EditorDoCardio series={(conteudo as { series: Serie[] }).series} medidas={null} aoMudar={(series) => mudarConteudo({ series })} />
    </ContextoDosBlocosNovos></Cartao> : null}
    {r.tipo === 'SERIES' && !cardio ? <AvisoDoAquecimento series={(conteudo as { series: Serie[] }).series} config={configDaConsultoria}
      aoLimpar={() => mudarConteudo({ series: limparAquecimento((conteudo as { series: Serie[] }).series, configDaConsultoria) })} /> : null}
    {r.tipo === 'SERIES' && !cardio ? <Cartao titulo="Séries"><EditorSeries series={(conteudo as { series: ReturnType<typeof seriesDaReceita> }).series} config={configDaConsultoria} cardio={false} aoMudar={(series) => mudarConteudo({ series })} /></Cartao> : null}
    {r.tipo === 'PASTA_PLANO' ? <Cartao titulo="Planos do pacote" descricao="Cópias dos modelos de semana, dieta e mobilidade. Mudar o modelo original depois não muda o pacote: para atualizar um item, remova e adicione de novo.">
      {pasta.planos.length === 0 ? <Texto variante="suave">Pacote vazio. Adicione uma semana de treino, uma dieta ou uma mobilidade.</Texto> : null}
      {pasta.planos.map((p, i) => <ItemDoPacote key={i} posicao={i} total={pasta.planos.length} plano={p}
        aberto={itensAbertos.estaAberta(String(i))} aoAlternar={() => itensAbertos.alternar(String(i))}
        aoTitulo={(titulo) => mudarConteudo({ planos: pasta.planos.map((x, n) => n === i ? { ...x, titulo } : x) })}
        aoMover={(d) => mudarConteudo({ planos: mover(pasta.planos, i, d) })}
        aoRemover={() => mudarConteudo({ planos: pasta.planos.filter((_, n) => n !== i) })} />)}
      <View style={estilos.acoes}>
        <Botao rotulo="Adicionar semana de treino" tipo="acao" Icone={Plus} desabilitado={pasta.planos.length >= 30} motivo="No máximo 30 planos." aoTocar={() => setAdicionar('PLANO_TREINO')} />
        <Botao rotulo="Adicionar dieta" tipo="acao" Icone={Plus} desabilitado={pasta.planos.length >= 30} motivo="No máximo 30 planos." aoTocar={() => setAdicionar('PLANO_DIETA')} />
        <NoPlano funcionalidade="MOBILIDADE"><Botao rotulo="Adicionar mobilidade" tipo="acao" Icone={Plus} desabilitado={pasta.planos.length >= 30} motivo="No máximo 30 planos." aoTocar={() => setAdicionar('MOBILIDADE')} /></NoPlano>
      </View>
      {adicionar ? <FolhaReceitas tipo={adicionar} titulo="Adicionar ao pacote" aoFechar={() => setAdicionar(null)} aoUsar={(modelo) => {
        mudarConteudo({ planos: [...pasta.planos, { titulo: modelo.nome, treino: adicionar === 'PLANO_TREINO' ? normalizarTreino(modelo.conteudo) : null, dieta: adicionar === 'PLANO_DIETA' ? normalizarDieta(modelo.conteudo) : null, mobilidade: adicionar === 'MOBILIDADE' ? mobilidadeParaApi(normalizarMobilidade(modelo.conteudo)) : null }] }); itensAbertos.abrir(String(pasta.planos.length)); setAdicionar(null);
      }} /> : null}
    </Cartao> : null}
  </TelaDoEditor>;
}

type PlanoDoPacote = ConteudoPastaModelo['planos'][number];

/** Um plano do pacote: linha de resumo (setas movem, chevron abre o título, lixeira remove com confirmação). */
function ItemDoPacote({ posicao, total, plano: p, aberto, aoAlternar, aoTitulo, aoMover, aoRemover }: {
  posicao: number; total: number; plano: PlanoDoPacote; aberto: boolean; aoAlternar: () => void; aoTitulo: (t: string) => void; aoMover: (d: -1 | 1) => void; aoRemover: () => void;
}) {
  const { cores } = useTema();
  const [removendo, setRemovendo] = useState(false);
  const tipo = p.treino ? 'Semana de treino' : p.mobilidade ? 'Mobilidade' : 'Dieta';
  const partes = p.treino ? todasAsSessoes(p.treino).map((x) => x.nome || 'Sessão') : p.mobilidade ? p.mobilidade.secoes.map((sec) => sec.titulo || 'Seção') : p.dieta ? partesDaDieta(p.dieta) : [];
  return <View style={[estilos.item, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
    <CabecalhoDoItem titulo={`${posicao + 1}. ${p.titulo || tipo}`} resumo={`${tipo} · ${partes.join(' · ') || 'vazio'}`} aberto={aberto} aoAlternar={aoAlternar}
      nomeDoItem="plano" posicao={posicao} total={total} aoMover={aoMover}
      remover={<IconeBotao Icone={Trash2} rotulo={`Remover ${p.titulo || tipo} do pacote`} aoTocar={() => setRemovendo(true)} />} />
    {aberto ? <Campo rotulo="Título do plano" valor={p.titulo} maxLength={120} aoMudar={aoTitulo} /> : null}
    <PainelConfirmacao visivel={removendo} titulo={`Remover “${p.titulo || tipo}” do pacote?`} mensagem="O plano sai do pacote. Nada é salvo até você tocar em Salvar modelo."
      rotuloConfirmar="Remover do pacote" perigo aoCancelar={() => setRemovendo(false)} aoConfirmar={() => { setRemovendo(false); aoRemover(); }} />
  </View>;
}

const estilos = StyleSheet.create({
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  item: { borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.5), gap: espaco(1), paddingBottom: espaco(1) },
});

/** Códigos dos tipos da metodologia como estão salvos (o `r.conteudo` da receita, antes da edição). */
function codigosDaVersaoSalva(conteudo: unknown): string[] {
  const tipos = (conteudo as { tipos?: unknown } | null)?.tipos;
  return Array.isArray(tipos) ? tipos.map((t) => (t as { codigo?: unknown })?.codigo).filter((x): x is string => typeof x === 'string') : [];
}

/** Itens da dieta no pacote: as refeições; com variações por dia (a raiz fica vazia), o nome de cada variação. */
function partesDaDieta(dieta: unknown): string[] {
  return secoesDaDieta(normalizarDieta(dieta)).flatMap((s) => (s.uid === null ? s.refeicoes.map((ref) => ref.nome || 'Refeição') : [s.rotulo?.trim() || 'Variação']));
}
