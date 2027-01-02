import { ArrowLeftRight, CalendarDays, Gauge, MessageSquareText, Repeat, Trash2, Video, Weight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import type { AlternativaDeExercicio, Configuracao, ExercicioPlano, Sessao } from '../../api/tipos';
import { LARGURA_DO_RESUMO_DO_TREINO } from '../../dominio/colunasDoEditor';
import type { ResumoDaSessaoPorContagem } from '../../dominio/inspetorDoTreino';
import { indiceDeDestinoValido, linhaDeGrupo, moverNoSimples, podeArrastarNoSimples } from '../../dominio/listaSimples';
import { motivosAvancados } from '../../dominio/modoSimples';
import type { DestinoDoMover } from '../../dominio/moverParaOutraSessao';
import type { PontoParaRevisar } from '../../dominio/pontosParaRevisar';
import type { Problemas } from '../../dominio/validacaoDeSerie';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FAIXA_LARGA, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { AlcaDeArraste, type ForaDaLista, ItemArrastavel, LARGURA_DA_ALCA, useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { Cartao } from '../../ui/Cartao';
import { Folha } from '../../ui/Folha';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { Texto } from '../../ui/Texto';
import { acoesDeMover } from '../acoesDeMover';
import { FolhaDeAcoes, type AcaoDoMenu } from '../FolhaDeAcoes';
import { FixoAbaixoDaBarra } from '../plano/TelaDoEditor';
import { AdicionarProximoNoSimples } from './AdicionarProximoNoSimples';
import { larguraDosCampos } from './CamposDaLinhaSimples';
import { FolhaAlternativasDoExercicio } from './FolhaAlternativasDoExercicio';
import { FolhaNomeEVideo } from './FolhaNomeEVideo';
import { FolhaObservacaoDoExercicio } from './FolhaObservacaoDoExercicio';
import { LinhaDoExercicioSimples } from './LinhaDoExercicioSimples';
import { ResumoDaSessao } from './ResumoDaSessao';
import { SimplesCargaOpcional } from './SimplesCargaOpcional';
import { SimplesRirOpcional } from './SimplesRirOpcional';

/** A partir daqui (janela) a lista ganha a coluna da direita: resumo da sessão e prévia para o aluno (desenho de 1440). */
export const LARGURA_DA_COLUNA_DIREITA_DO_SIMPLES = 1440;

/** O editor usa o mesmo corte para não repetir o resumo na faixa do `CartaoSessao` quando a coluna existe. */
export function useColunaDireitaDoSimples(): boolean {
  return useWindowDimensions().width >= LARGURA_DA_COLUNA_DIREITA_DO_SIMPLES;
}

/**
 * A partir de 1600 px de janela (`LARGURA_FAIXA_LARGA`, 03/12): o nome com largura fixa (os campos ficam colados nele em
 * todas as linhas) e a observação como campo de texto na própria linha, com a sobra. O nome vai até 420 px quando a
 * observação ainda fica com 200; com menos lista, encolhe (o mesmo valor em todas as linhas) até 200.
 */
export const LARGURA_MAXIMA_DO_NOME = 420;
export const LARGURA_MINIMA_DO_NOME = 200;
export const LARGURA_MINIMA_DA_OBSERVACAO = 200;

/**
 * A largura do nome na linha a partir de 1600 px, ou nula (abaixo disso, ou sem lugar para nome e observação mínimos, como
 * com texto ampliado): a linha da rodada 2, com a observação embaixo do nome abrindo a folha. Conta o que é fixo na linha:
 * alça, número (28), campos, ⋯ (44), cinco vãos e o recuo e a borda da linha (~20). Sem a medida, o nome mínimo.
 */
export function larguraDoNomeNaLinha(janela: number, lista: number | null, fatorTexto = 1): number | null {
  if (janela < LARGURA_FAIXA_LARGA) return null;
  if (lista === null) return LARGURA_MINIMA_DO_NOME;
  const fixo = LARGURA_DA_ALCA + 28 + larguraDosCampos(false, fatorTexto) + 44 + 5 * espaco(1) + 20;
  const nome = Math.min(LARGURA_MAXIMA_DO_NOME, lista - fixo - LARGURA_MINIMA_DA_OBSERVACAO);
  return nome >= LARGURA_MINIMA_DO_NOME ? nome : null;
}

/** As folhas que o ⋯ da linha abre (e que o "ir à pendência" do editor pede por `abrirFolha`). */
export type FolhaDoSimples = 'observacao' | 'nomeEVideo' | 'alternativas' | 'carga' | 'rir';

/** A linha edita a carga (o "Carga (opcional)" do ⋯): exercício simples, fora de grupo, de força e com carga. */
const cargaNaLinha = (e: ExercicioPlano, config: Configuracao) =>
  !linhaDeGrupo(e) && e.modalidade !== 'CARDIO' && e.unidade !== 'nenhuma' && motivosAvancados(e, config).length === 0;

/**
 * Qual folha mostra o campo de uma pendência do exercício (chave relativa a ele); nula = o campo está na própria linha
 * (ou o exercício é "Avançado": o foco vai ao "Editar no Avançado"). A carga ("Falta a carga") vai à folha da carga.
 */
export function folhaDaPendencia(campo: string, exercicio: ExercicioPlano, config: Configuracao): FolhaDoSimples | null {
  if (campo === 'nome' || campo === 'videoUrl') return 'nomeEVideo';
  if (campo === 'observacao' || campo === 'cadencia' || campo === 'isometriaSegundos' || campo.startsWith('perfilDeResistencia')) return 'observacao';
  if (campo.startsWith('alternativas')) return 'alternativas';
  if (/^series\[\d+\]\.carga\b/.test(campo) && cargaNaLinha(exercicio, config)) return 'carga';
  return null;
}

/** O que a lista precisa de cada exercício: as mesmas ações do cartão do Avançado (`propsDoExercicio` do editor). */
export interface PropsDoExercicioNoSimples {
  aoMudar: (e: ExercicioPlano) => void;
  aoMover: (delta: -1 | 1) => void;
  /** Exclui (o editor oferece o Desfazer). */
  aoRemover: () => void;
  destinos?: DestinoDoMover[];
  aoMoverParaSessao?: (sessao: number) => void;
  aoEscolherDaBiblioteca: () => void;
  aoAdicionarAlternativa?: () => void;
  aoTrocarEmTodas?: (alternativa: AlternativaDeExercicio) => void;
  /** Problemas do exercício que não são de série (`nome`, `videoUrl`, `cadencia`, `alternativas[0].nome`…). */
  erros?: Problemas;
  comProblema: boolean;
  grupoMuscular?: string | null;
  equipamento?: string | null;
  /** "Adicionar à biblioteca" da linha: só no exercício fora dela e com `BIBLIOTECA_ALTERAR` (o editor decide). */
  aoAdicionarNaBiblioteca?: () => void;
}

export interface PropsDaListaSimples {
  sessao: Sessao;
  config: Configuracao;
  propsDe: (exercicio: ExercicioPlano, indice: number) => PropsDoExercicioNoSimples;
  selecionadoUid: string | null;
  aoSelecionar: (uid: string) => void;
  /**
   * Aplica a nova ordem dos exercícios da sessão (o `mudarExercicios` do editor, com histórico). Devolve o desfazer, se
   * houver; sem ele o "Desfazer" do aviso solta a linha de volta.
   */
  aoMudarExercicios: (fn: (exercicios: ExercicioPlano[]) => ExercicioPlano[]) => (() => void) | void;
  /** As abas das outras sessões, onde a linha arrastada também cai. */
  paraOutraSessao?: ForaDaLista;
  aoEditarNoAvancado: (uid: string) => void;
  aoNovoExercicio: () => void;
  aoNovoCardio: () => void;
  aoAbrirModelos?: () => void;
  /**
   * Abre a folha de um exercício (pendência). Cada pedido é um objeto novo: o mesmo objeto não reabre. Vale também ao
   * montar (pendência em outra sessão: a lista remonta com a sessão nova).
   */
  abrirFolha?: { uid: string; qual: FolhaDoSimples } | null;
  /** A lista abriu a folha pedida: o editor zera o pedido (voltar do Avançado não a reabre). */
  aoConsumirPedido?: () => void;
  /** A partir de 1440 px: a coluna da direita com o resumo (sem "Séries por tipo") e a prévia. */
  resumo?: ResumoDaSessaoPorContagem;
  /** Sessão toda simples (`sessaoTodaSimples`): o resumo da coluna sem "de trabalho". */
  semTrabalho?: boolean;
  pontos?: readonly PontoParaRevisar[];
  aoAbrirPonto?: (ponto: PontoParaRevisar) => void;
  /** "Adicionar à biblioteca" do Resumo da coluna: os exercícios da sessão fora dela (o editor decide se há). */
  aoAdicionarNaBiblioteca?: () => void;
}

/**
 * A lista única do modo Simples (`docs/planos/modo-simples-lista-unica.md`): "Exercícios · N", uma `LinhaDoExercicioSimples`
 * por exercício (arrastável, menos as de grupo, que nunca se desmontam nem recebem linha no meio: `moverNoSimples`), o
 * bloco "Adicionar próximo exercício" e, a partir de 1440 px, a coluna fixa da direita (só o Resumo da sessão; a prévia do aluno é o "Ver como o aluno" do topo).
 * Dona do ⋯ e das folhas de cada linha; o exercício da folha é relido da sessão a cada render (Desfazer e outra aba valem).
 * A largura medida decide o empilhado (390 px: nome em cima, campos numa grade de 2); antes da medida vale a da janela.
 */
export function ListaSimples(p: PropsDaListaSimples) {
  const { fatorTexto } = useTema();
  const janela = useWindowDimensions().width;
  const comColuna = useColunaDireitaDoSimples() && !!p.resumo;
  const [largura, setLargura] = useState<number | null>(null);
  const medir = (ev: LayoutChangeEvent) => setLargura(Math.round(ev.nativeEvent.layout.width));
  // Nome (ao menos 200, corta com reticências), alça, número, ⋯ e vãos ao lado dos três campos; menos que isso, empilha.
  const minimoEmLinha = larguraDosCampos(false, fatorTexto) + 200 + 24 + 28 + 44 + 5 * espaco(1);
  const empilhado = largura !== null ? largura < minimoEmLinha : janela < LARGURA_MENU_LATERAL;
  const larguraDoNome = empilhado ? null : larguraDoNomeNaLinha(janela, largura, fatorTexto);
  const [menuUid, setMenuUid] = useState<string | null>(null);
  // Pedido de folha vindo do editor (pendência): abre já ao montar e, depois, comparado com o anterior durante o render.
  const [folha, setFolha] = useState<{ uid: string; qual: FolhaDoSimples | 'sessao' } | null>(p.abrirFolha ?? null);
  const [pedidoAnterior, setPedidoAnterior] = useState(p.abrirFolha);
  if (p.abrirFolha !== pedidoAnterior) {
    setPedidoAnterior(p.abrirFolha);
    if (p.abrirFolha) setFolha(p.abrirFolha);
  }
  // Avisar o editor fica num efeito: mudar o estado dele durante o render desta lista não pode.
  const { abrirFolha, aoConsumirPedido } = p;
  useEffect(() => { if (abrirFolha) aoConsumirPedido?.(); }, [abrirFolha, aoConsumirPedido]);

  const exercicios = p.sessao.exercicios;
  const escolhido = exercicios.find((e) => e.uid === p.selecionadoUid) ?? exercicios[0] ?? null;
  const fechar = () => setFolha(null);
  const indiceDaFolha = folha ? exercicios.findIndex((e) => e.uid === folha.uid) : -1;
  const daFolha = indiceDaFolha >= 0 ? exercicios[indiceDaFolha] : null;
  const propsDaFolha = daFolha ? p.propsDe(daFolha, indiceDaFolha) : null;
  // Uma folha de cada vez: a da observação fecha antes de abrir a da biblioteca.
  const adicionarDaFolha = propsDaFolha?.aoAdicionarNaBiblioteca;
  const salvarNaBiblioteca = adicionarDaFolha && (() => { fechar(); adicionarDaFolha(); });
  const indiceDoMenu = menuUid ? exercicios.findIndex((e) => e.uid === menuUid) : -1;
  const doMenu = indiceDoMenu >= 0 ? exercicios[indiceDoMenu] : null;

  const arraste = useArrasteDaLista({
    total: exercicios.length,
    mensagem: (de, para) => (indiceDeDestinoValido(exercicios, de, para) === null ? 'Exercícios em grupo ficam juntos: a ordem não mudou.' : 'Ordem alterada.'),
    aoSoltar: (de, para) => {
      const destino = indiceDeDestinoValido(exercicios, de, para);
      // Destino inválido: nada muda e o aviso sai sem "Desfazer" (`null` = recusado, contrato do `useArrasteDaLista`).
      // Contra a lista atual (pode ter mudado), o mesmo vale: a mesma lista, sem alteração vazia no histórico.
      if (destino === null || destino === de) return null;
      return p.aoMudarExercicios((atuais) => moverNoSimples(atuais, de, para));
    },
    fora: p.paraOutraSessao,
  });

  const acoesDoMenu = (e: ExercicioPlano, i: number): AcaoDoMenu[] => {
    const q = p.propsDe(e, i);
    const nome = e.nome.trim() || 'o exercício';
    const noGrupo = linhaDeGrupo(e);
    const cardio = e.modalidade === 'CARDIO';
    const naLinha = !noGrupo && !cardio && motivosAvancados(e, p.config).length === 0;
    const abrir = (qual: FolhaDoSimples) => () => setFolha({ uid: e.uid, qual });
    return [
      { rotulo: 'Observação para o aluno', detalhe: e.observacao?.trim() ? 'Editar a observação' : 'Uma frase que o aluno lê no exercício.', Icone: MessageSquareText, aoTocar: abrir('observacao') },
      { rotulo: 'Nome de exibição e vídeo', detalhe: 'O nome que o aluno vê e o link do YouTube.', Icone: Video, aoTocar: abrir('nomeEVideo') },
      ...(!cardio && q.aoAdicionarAlternativa && q.aoTrocarEmTodas
        ? [{ rotulo: 'Alternativas de troca', detalhe: `Exercícios que o aluno pode pôr no lugar de ${nome} no dia.`, Icone: Repeat, aoTocar: abrir('alternativas') }] : []),
      { rotulo: 'Trocar exercício', detalhe: `Escolher outro da biblioteca no lugar de ${nome}.`, Icone: ArrowLeftRight, aoTocar: q.aoEscolherDaBiblioteca },
      ...(cargaNaLinha(e, p.config)
        ? [{ rotulo: 'Carga (opcional)', detalhe: `Uma carga para todas as séries de ${nome}.`, Icone: Weight, aoTocar: abrir('carga') }] : []),
      ...(naLinha
        ? [{ rotulo: 'RIR (opcional)', detalhe: `O mesmo RIR para todas as séries de ${nome}.`, Icone: Gauge, aoTocar: abrir('rir') }] : []),
      // Linha de grupo: nada que mova ou desmonte o grupo (mover, outra sessão, excluir ficam no Avançado).
      ...(noGrupo ? [] : [
        ...acoesDeMover({ nome, posicao: i, total: exercicios.length, aoMover: q.aoMover, aoMoverPara: (para) => arraste.moverPara(i, para), nomes: exercicios.map((x) => x.nome) }),
        ...(q.aoMoverParaSessao && q.destinos?.length
          ? [{ rotulo: 'Mover para outra sessão…', detalhe: `Leva ${nome} para outro dia do plano.`, Icone: CalendarDays, aoTocar: () => setFolha({ uid: e.uid, qual: 'sessao' }) }] : []),
        { rotulo: 'Excluir exercício', detalhe: 'Dá para desfazer logo depois.', Icone: Trash2, perigo: true, aoTocar: q.aoRemover },
      ]),
    ];
  };

  const lista = (
    <View style={[estilos.lista, comColuna ? estilos.flexivel : null]} onLayout={medir}>
      <Texto variante="rotulo" cor="suave" numerico>{`Exercícios · ${exercicios.length}`}</Texto>
      <View role="list" style={estilos.linhas}>
        {exercicios.map((e, i) => {
          const q = p.propsDe(e, i);
          return (
            <ItemArrastavel key={e.uid} arraste={arraste} indice={i}>
              <View role="listitem">
                <LinhaDoExercicioSimples exercicio={e} posicao={i} config={p.config} grupos={p.sessao.grupos}
                  selecionado={escolhido?.uid === e.uid} comProblema={q.comProblema} empilhado={empilhado} larguraDoNome={larguraDoNome}
                  grupoMuscular={q.grupoMuscular} equipamento={q.equipamento} aoAdicionarNaBiblioteca={q.aoAdicionarNaBiblioteca}
                  alca={podeArrastarNoSimples(e) ? <AlcaDeArraste arraste={arraste} indice={i} /> : null}
                  aoSelecionar={() => p.aoSelecionar(e.uid)} aoMudar={q.aoMudar}
                  aoAbrirMenu={() => setMenuUid(e.uid)} aoAbrirObservacao={() => setFolha({ uid: e.uid, qual: 'observacao' })} aoEditarNoAvancado={() => p.aoEditarNoAvancado(e.uid)} />
              </View>
            </ItemArrastavel>
          );
        })}
      </View>
      <AdicionarProximoNoSimples estreito={empilhado} aoNovoExercicio={p.aoNovoExercicio} aoNovoCardio={p.aoNovoCardio} aoAbrirModelos={p.aoAbrirModelos} />
    </View>
  );

  return (
    <>
      {comColuna && p.resumo ? (
        <View style={estilos.colunas}>
          {lista}
          <FixoAbaixoDaBarra rola style={estilos.colunaDireita} testID="coluna-direita-simples">
            <Cartao faixa titulo="Resumo da sessão">
              <ResumoDaSessao semTipos config={p.config} semTrabalho={p.semTrabalho} resumo={p.resumo} pontos={p.pontos} aoAbrirPonto={p.aoAbrirPonto} aoAdicionarNaBiblioteca={p.aoAdicionarNaBiblioteca} />
            </Cartao>
          </FixoAbaixoDaBarra>
        </View>
      ) : lista}
      {doMenu ? <FolhaDeAcoes titulo={doMenu.nome.trim() || 'Exercício sem nome'} aoFechar={() => setMenuUid(null)} acoes={acoesDoMenu(doMenu, indiceDoMenu)} /> : null}
      {daFolha && propsDaFolha && folha?.qual === 'observacao'
        ? <FolhaObservacaoDoExercicio exercicio={daFolha} erros={propsDaFolha.erros} aoMudar={propsDaFolha.aoMudar} aoSalvarNaBiblioteca={salvarNaBiblioteca} aoFechar={fechar} /> : null}
      {daFolha && propsDaFolha && folha?.qual === 'nomeEVideo'
        ? <FolhaNomeEVideo exercicio={daFolha} erros={propsDaFolha.erros} aoMudar={propsDaFolha.aoMudar} aoFechar={fechar} /> : null}
      {daFolha && propsDaFolha?.aoAdicionarAlternativa && propsDaFolha.aoTrocarEmTodas && folha?.qual === 'alternativas'
        ? <FolhaAlternativasDoExercicio exercicio={daFolha} erros={propsDaFolha.erros} aoMudar={propsDaFolha.aoMudar}
          aoAdicionar={propsDaFolha.aoAdicionarAlternativa} aoTrocarEmTodas={propsDaFolha.aoTrocarEmTodas} aoFechar={fechar} /> : null}
      {daFolha && propsDaFolha && folha?.qual === 'carga'
        ? <SimplesCargaOpcional exercicio={daFolha} config={p.config} aoMudar={propsDaFolha.aoMudar} aoFechar={fechar} /> : null}
      {daFolha && propsDaFolha && folha?.qual === 'rir'
        ? <SimplesRirOpcional exercicio={daFolha} config={p.config} aoMudar={propsDaFolha.aoMudar} aoFechar={fechar} /> : null}
      {/* Lista própria, não `FolhaDeAcoes`: a chave lá é o rótulo, e duas sessões podem ter o mesmo nome. */}
      {daFolha && propsDaFolha?.aoMoverParaSessao && folha?.qual === 'sessao' ? (
        <Folha visivel titulo={`Mover ${daFolha.nome.trim() || 'o exercício'} para…`} aoFechar={fechar}>
          {propsDaFolha.destinos?.map((d, i) => (
            <ItemDeLista key={i} titulo={d.rotulo} detalhe={d.detalhe} desabilitado={d.atual}
              aoTocar={() => { fechar(); propsDaFolha.aoMoverParaSessao?.(i); }} />
          ))}
        </Folha>
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  // Sem teto de largura (03/12): a lista vai até a coluna da direita.
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) },
  lista: { minWidth: 0, gap: espaco(1) },
  flexivel: { flex: 1 },
  linhas: { gap: espaco(1) },
  colunaDireita: { width: LARGURA_DO_RESUMO_DO_TREINO, flexShrink: 0, alignSelf: 'flex-start', gap: espaco(2.5) },
});
