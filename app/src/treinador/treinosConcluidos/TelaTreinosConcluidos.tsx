import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight, CircleAlert, CircleCheck, MessageSquareText, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeIso } from '../../aluno/useDiaDeHoje';
import { desmarcarTreinoVisto, marcarTreinoVisto, treinosConcluidos } from '../../api/rotas';
import { listarTagsDeAlunos } from '../../api/tagsDeAlunos';
import type { TreinoConcluidoDaLista } from '../../api/tipos';
import {
  chaveDaLinha, consultaDosConcluidos, duracaoDaLinha, faladoDaLinha, filtrando, lerEnderecoDosConcluidos, PERIODO_DOS_CONCLUIDOS, quandoConcluiu,
  resumoDosConcluidos, SELO_OBSERVACAO, seloDeRecorde, sessaoDaLinha, seriesDaLinha, situacaoDasSeries, temObservacaoNaLinha, TITULO_DOS_CONCLUIDOS, VAZIO_COM_FILTROS,
  VAZIO_DOS_CONCLUIDOS,
} from '../../dominio/treinosConcluidos';
import { NOTA_SEM_RETORNO } from '../../dominio/painelDoInicio';
import { TAMANHO_DA_PAGINA } from '../../dominio/paginacao';
import { textoDaDuracaoDoTreino } from '../../dominio/treinoConcluidoNaFicha';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Cabecalho } from '../../ui/Cabecalho';
import { esquecerDaSessao } from '../../ui/cacheDaSessao';
import { Cartao } from '../../ui/Cartao';
import { ChipsDeUmaOpcao, ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { BORDA_DA_LINHA, ESPACO_ENTRE_COLUNAS, estiloDaColuna, LARGURA_DA_SETA, RECUO_DA_LINHA, type ColunaDaLista } from '../../ui/colunasDaLista';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { CabecalhoDasColunas, LARGURA_DAS_COLUNAS } from '../../ui/LinhaDaLista';
import { InicioDaPaginacao, Paginacao } from '../../ui/Paginacao';
import { Selo } from '../../ui/Selo';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { sobre } from '../../ui/sobre';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { ModalDoTreinoConcluido } from './ModalDoTreinoConcluido';

const ALVO = 'inicio-dos-treinos-concluidos';
const DESCRICAO = 'Todos os treinos que os alunos concluíram nos últimos 7 dias, do mais recente ao mais antigo. O total é o mesmo do quadro "Concluídos" do Início. Toque num treino para ver o registro.';
const TABULAR = { fontVariant: ['tabular-nums' as const] };
const TODOS = '';
const MOSTRAR = [{ valor: 'recorde', rotulo: 'Só com recorde' }, { valor: 'observacao', rotulo: 'Só com observação' }] as const;
type Mostrar = (typeof MOSTRAR)[number]['valor'];

const COLUNAS: readonly ColunaDaLista[] = [
  { chave: 'aluno', rotulo: 'Aluno', peso: 2, minima: 200 },
  { chave: 'sessao', rotulo: 'Sessão', peso: 1.6 },
  { chave: 'quando', rotulo: 'Concluído em', peso: 1, minima: 140 }, // "19/10 · 07:52" inteiro em número tabular
  { chave: 'duracao', rotulo: 'Duração', peso: 0.8 },
  { chave: 'series', rotulo: 'Séries', peso: 0.9 },
  { chave: 'selos', rotulo: 'Selos', peso: 1.3 },
];

/**
 * Treinos concluídos dos últimos 7 dias (Frente 5), aberta pelo quadro "Concluídos" do Início no mesmo escopo (Meus/Todos).
 * Segue a Folha de Recordes do Início (título, linha de resumo com o escopo, iniciais e o vazio) e a Satisfação (filtros e
 * página no endereço, `Paginacao`, `Vazio`). No PC a lista é tabela (colunas a partir de `LARGURA_DAS_COLUNAS`, alinhadas ao
 * `CabecalhoDasColunas`); no celular cada treino empilha. Tocar no treino (inclusive no selo de recorde) abre o registro só de
 * leitura num modal (`ModalDoTreinoConcluido`, 11/12), que passa pelos treinos da página sem fechar. Selos em chip na cor
 * (recordes na cor de conquista, a do quadro "Recordes" do Início; observação em âmbar), séries em verde completas e âmbar
 * incompletas, sempre com o texto e o ícone. A guarda da rota e a API pedem `REGISTRO_LER` + `ALUNO_LER`; a API só devolve
 * alunos que a pessoa alcança. Com `REGISTRO_REAGIR`, o treino aberto tem "Marcar como visto" e "Visto e próximo" (01/01/2027), o mesmo
 * visto da ficha.
 */
export function TelaTreinosConcluidos() {
  const parametros = useLocalSearchParams<{ meus?: string; aluno?: string; tag?: string; recorde?: string; observacao?: string; pagina?: string }>();
  const f = lerEnderecoDosConcluidos(parametros);
  const carga = useCarregar(`treinos-concluidos-lista:${consultaDosConcluidos(f, TAMANHO_DA_PAGINA)}`, () => treinosConcluidos(consultaDosConcluidos(f, TAMANHO_DA_PAGINA)));
  const tags = useCarregar('tags-de-alunos', () => listarTagsDeAlunos());
  // O treino aberto pela chave: os vizinhos (Anterior/Próximo) e a ordem são os da página carregada, com os filtros da lista.
  const [aberto, setAberto] = useState<string | null>(null);
  const largo = useWindowDimensions().width >= LARGURA_DAS_COLUNAS;
  const { retornoHabilitado, pode, usuario } = useSessao();
  const { avisar } = useAviso();
  const hoje = useHojeIso();
  // O visto dado aqui, por cima do que a página trouxe: o "Visto e próximo" não espera a resposta, e duas que se cruzam não se apagam.
  const [vistos, setVistos] = useState<Readonly<Record<string, { vistoEm: string | null; vistoPorNome: string | null }>>>({});
  const [salvando, setSalvando] = useState<readonly string[]>([]);
  const dados = carga.dados;
  const velha = carga.dadosDeOutraChave;

  // Trocar um filtro volta à primeira página; o endereço muda sem empilhar histórico (o voltar da ficha traz a lista onde estava).
  // A escolha de aluno e de tag vem de uma Folha no celular: o endereço muda depois que ela devolve a entrada do histórico.
  const mudar = (novo: Partial<Record<'aluno' | 'tag' | 'recorde' | 'observacao', string | undefined>>) =>
    depoisDeFecharAsFolhas(() => router.setParams({ ...novo, pagina: undefined }));
  const limpar = () => mudar({ aluno: undefined, tag: undefined, recorde: undefined, observacao: undefined });
  const mostrar: Mostrar[] = [...(f.comRecorde ? ['recorde' as const] : []), ...(f.comObservacao ? ['observacao' as const] : [])];

  const opcoesDeAluno = [{ valor: TODOS, rotulo: 'Todos os alunos' }, ...(dados?.alunos ?? []).map((a) => ({ valor: a.id, rotulo: a.nome }))];
  // O aluno do endereço que não concluiu nada no período (ou está fora do alcance) ainda aparece escolhido, para dar para tirar.
  if (f.alunoId && !opcoesDeAluno.some((o) => o.valor === f.alunoId)) opcoesDeAluno.push({ valor: f.alunoId, rotulo: 'Aluno escolhido' });
  const itens = dados && !velha ? dados.itens : [];
  const posicao = aberto ? itens.findIndex((t) => chaveDaLinha(t) === aberto) : -1;
  const ir = (passo: -1 | 1) => {
    const vizinho = itens[posicao + passo];
    if (vizinho) setAberto(chaveDaLinha(vizinho));
  };
  const doModal = posicao >= 0 ? itens[posicao] : null;
  const idDoModal = doModal?.sessao.id;
  const treinoDoModal = doModal && idDoModal && vistos[idDoModal] ? { ...doModal, sessao: { ...doModal.sessao, ...vistos[idDoModal] } } : doModal;
  const gravarVisto = async (t: TreinoConcluidoDaLista, sessaoId: string, marcar: boolean) => {
    setSalvando((s) => [...s, sessaoId]);
    try {
      if (!marcar) await desmarcarTreinoVisto(t.aluno.id, sessaoId);
      const vistoEm = marcar ? (await marcarTreinoVisto(t.aluno.id, sessaoId)).vistoEm : null;
      setVistos((v) => ({ ...v, [sessaoId]: { vistoEm, vistoPorNome: marcar ? usuario?.nome ?? null : null } }));
      // A ficha deste aluno lê a mesma marca.
      esquecerDaSessao(`treinos-concluidos:${t.aluno.id}:`);
    } catch (e) {
      // O treino vai no aviso: com o "Visto e próximo", o aberto já é outro.
      avisar(`${marcar ? 'Não deu para marcar como visto' : 'Não deu para tirar o visto'}: ${sessaoDaLinha(t)}, ${t.aluno.nome}. ${textoDoErro(e)}`, 'perigo');
    } finally {
      setSalvando((s) => s.filter((x) => x !== sessaoId));
    }
  };
  const visto = treinoDoModal && idDoModal && pode('REGISTRO_REAGIR') ? {
    hoje,
    salvando: salvando.includes(idDoModal),
    aoAlternar: () => void gravarVisto(treinoDoModal, idDoModal, !treinoDoModal.sessao.vistoEm),
    // O já visto só passa adiante: aqui nunca se desmarca.
    aoVerEPassar: () => {
      if (!treinoDoModal.sessao.vistoEm && !salvando.includes(idDoModal)) void gravarVisto(treinoDoModal, idDoModal, true);
      if (posicao < itens.length - 1) ir(1);
      else setAberto(null);
    },
  } : undefined;
  const opcoesDeTag = [{ valor: TODOS, rotulo: 'Todas as tags' }, ...(tags.dados ?? []).map((t) => ({ valor: t.id, rotulo: t.nome }))];

  const corpo = () => {
    // Retorno desligado: a API dá 503 e a sessão apaga o retorno; a tela diz por quê, nunca o erro (como o bloco do Início).
    if (!retornoHabilitado) return <Vazio texto={NOTA_SEM_RETORNO} nivel={3} />;
    if (carga.erro) return <MensagemErro texto={`Não foi possível carregar os treinos concluídos. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} />;
    if (!dados) return <Esqueleto texto="Carregando os treinos concluídos" cartoes={2} />;
    if (dados.itens.length === 0 && !velha) {
      if (f.pagina > 1 && dados.total > 0) return <Vazio titulo="Esta página ficou vazia" texto="Os treinos mudaram desde que você abriu a lista." acao={{ rotulo: 'Ir para a primeira página', aoTocar: () => router.setParams({ pagina: undefined }) }} nivel={3} />;
      return filtrando(f)
        ? <Vazio texto={VAZIO_COM_FILTROS} acao={{ rotulo: 'Limpar filtros', aoTocar: limpar }} nivel={3} />
        : <Vazio texto={VAZIO_DOS_CONCLUIDOS} nivel={3} />;
    }
    const p = Math.max(1, Math.ceil(dados.total / TAMANHO_DA_PAGINA));
    return (
      <View style={velha ? estilos.esmaecido : null} pointerEvents={velha ? 'none' : 'auto'}>
        <InicioDaPaginacao chave={ALVO} texto={p > 1 ? `Treinos concluídos, página ${f.pagina} de ${p}` : null}>
          {largo ? <CabecalhoDasColunas colunas={COLUNAS} /> : null}
          <View role="list">
            {dados.itens.map((t) => <LinhaDoTreino key={chaveDaLinha(t)} treino={t} largo={largo} aoAbrir={() => setAberto(chaveDaLinha(t))} />)}
          </View>
        </InicioDaPaginacao>
      </View>
    );
  };

  return (
    <Tela bordas={['top']}>
      <Cabecalho titulo={TITULO_DOS_CONCLUIDOS} descricao={DESCRICAO} voltar="/treinador"
        trilha={[{ rotulo: 'Início', href: '/treinador' }, { rotulo: 'Treinos concluídos' }]} />
      <Cartao>
        <View style={estilos.filtros}>
          <ChipsDeUmaOpcao rotulo="Período" opcoes={[{ valor: '7', rotulo: PERIODO_DOS_CONCLUIDOS }]} valor="7" aoMudar={() => undefined} />
          <View style={estilos.escolhas}>
            <EscolhaSuspensa rotulo="Aluno" valor={f.alunoId ?? TODOS} opcoes={opcoesDeAluno} rotuloDaBusca="Buscar aluno" textoVazio="Nenhum aluno encontrado."
              aoMudar={(v) => mudar({ aluno: v || undefined })} style={estilos.escolha} />
            <EscolhaSuspensa rotulo="Tag do aluno" valor={f.tagId ?? TODOS} opcoes={opcoesDeTag} rotuloDaBusca="Buscar tag" textoVazio="Nenhuma tag encontrada."
              aoMudar={(v) => mudar({ tag: v || undefined })} style={estilos.escolha} />
          </View>
          <ChipsMultiplos<Mostrar> rotulo="Mostrar" opcoes={MOSTRAR} marcados={mostrar}
            aoMudar={(m) => mudar({ recorde: m.includes('recorde') ? '1' : undefined, observacao: m.includes('observacao') ? '1' : undefined })} />
        </View>
        {dados && !velha ? <Texto variante="suave" numerico>{resumoDosConcluidos(dados, f)}</Texto> : null}
        {corpo()}
        {dados && !velha ? <Paginacao total={dados.total} pagina={f.pagina} aoMudar={(n) => router.setParams({ pagina: n > 1 ? String(n) : undefined })} rotulo="Paginação dos treinos concluídos" alvo={ALVO} /> : null}
      </Cartao>
      <ModalDoTreinoConcluido treino={treinoDoModal} visto={visto} posicao={posicao} total={itens.length}
        numero={(f.pagina - 1) * TAMANHO_DA_PAGINA + posicao + 1} totalDaLista={dados?.total ?? itens.length} aoIr={ir} aoFechar={() => setAberto(null)} />
    </Tela>
  );
}

/**
 * Um treino: no PC, linha de tabela com as colunas (a mesma geometria da `LinhaDaLista` em colunas: borda de 1 px, recuo e seta,
 * para cair sob o `CabecalhoDasColunas`); no celular, empilhado. A linha inteira é um botão que abre o registro na própria tela
 * (por isso não é a `LinhaDaLista` com `href`, que é link para outra tela); os selos são texto dentro dele, nunca outro alvo.
 */
function LinhaDoTreino({ treino: t, largo, aoAbrir }: { treino: TreinoConcluidoDaLista; largo: boolean; aoAbrir: () => void }) {
  const { cores } = useTema();
  const quando = quandoConcluiu(t).texto;
  const recorde = seloDeRecorde(t);
  const observacao = temObservacaoNaLinha(t);
  const selos = (recorde || observacao) ? (
    <View style={estilos.selos}>
      {recorde ? <Selo texto={recorde} Icone={Trophy} categoria={{ cor: cores.conquista, fundo: cores.conquistaSuave }} forte /> : null}
      {observacao ? <Selo texto={SELO_OBSERVACAO} tipo="atencao" Icone={MessageSquareText} /> : null}
    </View>
  ) : null;
  const aluno = (
    <View style={estilos.aluno}>
      <IniciaisDePerfil nome={t.aluno.nome} tamanho={36} />
      <Texto variante="bloco" numberOfLines={2} style={estilos.encolhe}>{t.aluno.nome}</Texto>
    </View>
  );
  return (
    <View role="listitem" style={[estilos.item, { borderBottomColor: cores.divisor }]}>
      {/* Linha com recorde: barra fina na cor de conquista à esquerda, fora do fluxo (as colunas não andam). */}
      {recorde ? <View aria-hidden style={[estilos.barraDoRecorde, { backgroundColor: cores.conquista }]} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={faladoDaLinha(t)} onPress={aoAbrir}
        style={(e) => [estilos.alvo, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
        {largo ? (
          <View style={estilos.conteudo}>
            <View style={estilos.colunas}>
              {COLUNAS.map((c) => (
                <View key={c.chave} style={[estilos.celula, estiloDaColuna(c)]}>
                  {c.chave === 'aluno' ? aluno
                    : c.chave === 'sessao' ? <Texto numberOfLines={2}>{sessaoDaLinha(t)}</Texto>
                      : c.chave === 'quando' ? <Texto style={TABULAR} numberOfLines={1}>{quando}</Texto>
                        : c.chave === 'duracao' ? <Texto style={TABULAR} numberOfLines={1}>{duracaoDaLinha(t)}</Texto>
                          : c.chave === 'series' ? <SeriesDaLinha treino={t} />
                            : selos}
                </View>
              ))}
            </View>
            <ChevronRight size={LARGURA_DA_SETA} color={cores.textoSuave} aria-hidden />
          </View>
        ) : (
          <View style={estilos.conteudo}>
            <View style={estilos.empilhado}>
              <View style={estilos.topo}>
                {aluno}
                <Texto variante="pequeno" style={TABULAR}>{quando}</Texto>
              </View>
              <Texto>{sessaoDaLinha(t)}</Texto>
              <View style={estilos.duracaoESeries}>
                {textoDaDuracaoDoTreino(t.sessao) ? <Texto variante="pequeno" style={TABULAR}>{`${textoDaDuracaoDoTreino(t.sessao)} ·`}</Texto> : null}
                <SeriesDaLinha treino={t} pequeno />
              </View>
              {selos}
            </View>
            <ChevronRight size={LARGURA_DA_SETA} color={cores.textoSuave} aria-hidden />
          </View>
        )}
      </Pressable>
    </View>
  );
}

/** "8 de 9 séries": completas em verde com ✓, incompletas em âmbar com o alerta; sem o previsto, neutro (o texto é o mesmo). */
function SeriesDaLinha({ treino, pequeno }: { treino: TreinoConcluidoDaLista; pequeno?: boolean }) {
  const { cores } = useTema();
  const situacao = situacaoDasSeries(treino);
  const cor = situacao === 'completas' ? cores.sucesso : situacao === 'incompletas' ? cores.atencao : undefined;
  const Icone = situacao === 'completas' ? CircleCheck : CircleAlert;
  return (
    <View style={estilos.series}>
      {cor ? <Icone size={pequeno ? 14 : 16} color={cor} strokeWidth={2.25} aria-hidden /> : null}
      <Texto variante={pequeno ? 'pequeno' : 'corpo'} cor={cor} style={[TABULAR, cor ? estilos.seriesNaCor : null]} numberOfLines={1}>{seriesDaLinha(treino)}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  filtros: { gap: espaco(2) },
  escolhas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  escolha: { flexGrow: 1, flexBasis: 280 },
  esmaecido: { opacity: 0.6 },
  // A mesma geometria da `LinhaDaLista` em colunas (borda de 1 px transparente dos lados, divisória embaixo, recuo e seta).
  item: { borderWidth: BORDA_DA_LINHA, borderColor: 'transparent' },
  barraDoRecorde: { position: 'absolute', left: 0, top: espaco(1), bottom: espaco(1), width: 3, borderRadius: 2 },
  series: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), minWidth: 0 },
  seriesNaCor: { fontFamily: fontes.medio, flexShrink: 1 },
  duracaoESeries: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  alvo: { padding: RECUO_DA_LINHA, justifyContent: 'center', minHeight: 56 },
  conteudo: { flexDirection: 'row', alignItems: 'center', gap: RECUO_DA_LINHA },
  colunas: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: ESPACO_ENTRE_COLUNAS },
  celula: { justifyContent: 'center' },
  aluno: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minWidth: 0, flexShrink: 1 },
  encolhe: { flexShrink: 1 },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  empilhado: { flex: 1, minWidth: 0, gap: espaco(0.75) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
});
