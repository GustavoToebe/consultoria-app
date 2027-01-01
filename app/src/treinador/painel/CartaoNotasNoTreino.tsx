import { RefreshCw } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AvisoDeNotaNoTreino, AvisosDeNotaNoTreino } from '../../api/avisosDeNota';
import { sessoesConcluidasDoAlunoParaTreinador } from '../../api/rotas';
import type { SessaoConcluidaDoServidor } from '../../api/tipos';
import {
  alunosNoCartao, colunasDoCartao, DIAS_DOS_AVISOS, gruposParaVer, NOTAS_NAO_CARREGARAM, notasNoCartao, PERIODOS_DAS_NOTAS, rotuloDeVerTodas,
  sessaoDaNota, TITULO_DAS_NOTAS, totalNaTela, TREINO_NAO_ENCONTRADO, vazioDasNotas,
} from '../../dominio/avisosDeNota';
import type { Fonte } from '../../dominio/painelDoInicio';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { Alvenaria } from '../../ui/Alvenaria';
import { useAviso } from '../../ui/Aviso';
import { Escolha } from '../../ui/Escolha';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { FolhaTreinoConcluido } from '../treinoConcluido/FolhaTreinoConcluido';
import { FunilComContador } from './FunilComContador';
import { GrupoDaNota } from './GrupoDaNota';
import { ListaDasNotas } from './ListaDasNotas';
import { RodapeVerTodos } from './RodapeVerTodos';
import { useVistoDasNotas } from './useVistoDasNotas';

/**
 * Corpo do bloco "Notas para ver" do Início (D7 e D15, regra `NOTA_NO_TREINO`; o título, o período e o Todos/Meus ficam na
 * faixa do `BlocoDoPainel`): as notas que a equipe ainda não viu, o aluno e o dia agrupados num cartão compacto (`GrupoDaNota`),
 * em colunas independentes (`ui/Alvenaria`: 1 no celular, 2 em telas médias, 3 nas largas; vão sempre igual e coluna pela ordem),
 * com as que falam de dor na frente. A largura decide quantos alunos cabem (`alunosNoCartao`: 3, 4 ou 6) e cada cartão mostra até 2
 * notas; "+1 nota" abre o modal já buscando aquele aluno, e o rodapé "Ver todas as notas (N)" (`RodapeVerTodos`) abre a lista inteira (até as 50 da API) no modal `ListaDasNotas`, com filtro, busca, "Marcar todas como vistas" e as já vistas. "Marcar como vista" vale para a equipe toda
 * (`useVistoDasNotas`). Tocar numa nota busca o treino concluído daquele dia (`GET /alunos/{id}/sessoes-concluidas`) e abre o
 * "Ver treino" (`FolhaTreinoConcluido`), que marca o "Visto"; ao fechar, o bloco recarrega e a nota sai. Treino ainda não
 * salvo: aviso na tela, a nota fica. A resposta de um toque antigo é descartada.
 */
export function CartaoNotasNoTreino({ fonte, hoje, dias = DIAS_DOS_AVISOS, aoAtualizar }: {
  fonte: Fonte<AvisosDeNotaNoTreino>;
  /** O "Período" que vale (o mesmo da consulta). */
  dias?: number;
  /** Dia de Brasília (`hojeEmBrasilia`). */
  hoje: string;
  /** Recarrega os avisos (depois do "Ver treino", do "visto" e no "Tentar de novo"). */
  aoAtualizar: () => void;
}) {
  const { avisar } = useAviso();
  const podeMarcar = useSessao().pode('REGISTRO_REAGIR');
  const { largura, aoMedir } = useFaixaDeLargura();
  /** O modal aberto e a busca com que ele começa: vazia no "Ver todas", o nome do aluno no "+1 nota". */
  const [lista, setLista] = useState<{ busca: string } | null>(null);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [aberto, setAberto] = useState<{ alunoId: string; sessao: SessaoConcluidaDoServidor; exercicioUid: string } | null>(null);
  // Só o último toque vale: a resposta que chega depois de outro toque é descartada.
  const ultimoToque = useRef(0);

  const dados = fonte.situacao === 'pronta' && Array.isArray(fonte.dados?.avisos) ? fonte.dados : null;
  const recebidos = dados?.avisos ?? null;
  const { avisos, marcar, marcarTodas, devolver } = useVistoDasNotas(recebidos, aoAtualizar);
  if (!dados || !avisos) return <MensagemErro texto={NOTAS_NAO_CARREGARAM} tentarDeNovo={aoAtualizar} />;

  const abrir = async (nota: AvisoDeNotaNoTreino) => {
    const toque = ++ultimoToque.current;
    setLista(null);
    setAbrindo(nota.id);
    try {
      const { sessoes } = await sessoesConcluidasDoAlunoParaTreinador(nota.alunoId, nota.data, nota.data);
      if (toque !== ultimoToque.current) return;
      const sessao = sessaoDaNota(sessoes, nota);
      if (sessao) setAberto({ alunoId: nota.alunoId, sessao, exercicioUid: nota.exercicioUid });
      else avisar(TREINO_NAO_ENCONTRADO, 'atencao');
    } catch (e) {
      if (toque === ultimoToque.current) avisar(textoDoErro(e), 'perigo');
    } finally {
      if (toque === ultimoToque.current) setAbrindo(null);
    }
  };
  const abrirPorChave = (chave: string) => {
    const nota = avisos.find((a) => a.id === chave);
    if (nota) void abrir(nota);
  };

  const noBloco = gruposParaVer(avisos, hoje).slice(0, alunosNoCartao(largura));
  const mostradas = noBloco.reduce((s, g) => s + notasNoCartao(g.notas).length, 0);
  const total = totalNaTela(dados.totalParaVer, dados.avisos, avisos);
  const verTodas = rotuloDeVerTodas(total, mostradas);
  return (
    <View style={estilos.corpo}>
      {noBloco.length ? (
        // Cartões compactos lado a lado, cada um com a própria altura: sem área vazia dentro deles nem vão entre nome e data.
        <View role="list" onLayout={aoMedir}>
          <Alvenaria vao={espaco(1)} colunas={colunasDoCartao(noBloco.length)} pecas={noBloco.map((g) => ({
            // Peso igual: a coluna sai da ordem (1º, 2º e 3º no topo; 4º, 5º e 6º embaixo).
            chave: g.chave, peso: 1,
            conteudo: <GrupoDaNota grupo={g} modo="cartao" abrindo={abrindo} aoAbrir={abrirPorChave} aoMarcar={(ids) => void marcar(ids)} podeMarcar={podeMarcar}
              aoVerMais={() => setLista({ busca: g.alunoNome })} />,
          }))} />
        </View>
      ) : verTodas ? null : <Texto variante="suave">{vazioDasNotas(dias)}</Texto>}
      {verTodas ? <RodapeVerTodos rotulo={verTodas} aoTocar={() => setLista({ busca: '' })} /> : null}
      {lista ? (
        <ListaDasNotas dias={dias} buscaInicial={lista.busca} avisos={avisos} total={total} hoje={hoje} abrindo={abrindo} aoAbrir={abrirPorChave} aoFechar={() => setLista(null)}
          aoMarcar={(ids) => void marcar(ids)} aoMarcarTodas={(ids) => void marcarTodas(ids)} aoDevolver={(id) => void devolver([id])} podeMarcar={podeMarcar} />
      ) : null}
      <FolhaTreinoConcluido alunoId={aberto?.alunoId ?? ''} sessao={aberto?.sessao ?? null} exercicioUid={aberto?.exercicioUid}
        aoFechar={() => {
          setAberto(null);
          aoAtualizar();
        }} />
    </View>
  );
}

/** As ações da faixa: atualizar e o funil (de quem são os alunos e o período), com o número de filtros valendo. */
export function AcoesDasNotas({ rotuloDoFiltro, filtrosAtivos, aoAtualizar, aoFiltrar }: {
  rotuloDoFiltro: string; filtrosAtivos: number; aoAtualizar: () => void; aoFiltrar: () => void;
}) {
  return (
    <>
      <IconeBotao Icone={RefreshCw} rotulo={`Atualizar ${TITULO_DAS_NOTAS}`} dica="Atualizar" aoTocar={aoAtualizar} />
      <FunilComContador rotulo={rotuloDoFiltro} dica="Filtrar as notas" ativos={filtrosAtivos} aoTocar={aoFiltrar} />
    </>
  );
}

/** Filtro do bloco: cada toque vale na hora, como no da Agenda. "Só dor" e a busca ficam na lista ("Ver todas"). */
export function FolhaFiltroDasNotas({ visivel, meus, dias, aoMudarMeus, aoMudarDias, aoFechar }: {
  visivel: boolean; meus: boolean; dias: number; aoMudarMeus: (meus: boolean) => void; aoMudarDias: (dias: number) => void; aoFechar: () => void;
}) {
  return (
    <Folha visivel={visivel} titulo="Filtrar as notas" aoFechar={aoFechar}>
      <View style={estilos.filtro}>
        <Escolha rotulo="Alunos" valor={meus ? 'meus' : 'todos'} opcoes={[{ valor: 'todos', rotulo: 'Todos' }, { valor: 'meus', rotulo: 'Só os meus' }]}
          aoMudar={(v) => aoMudarMeus(v === 'meus')} />
        <Escolha rotulo="Período" valor={String(dias)} opcoes={PERIODOS_DAS_NOTAS.map((p) => ({ valor: String(p.dias), rotulo: p.rotulo }))}
          aoMudar={(v) => aoMudarDias(Number(v))} />
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { flexGrow: 1, gap: espaco(1) },
  filtro: { gap: espaco(2) },
});
