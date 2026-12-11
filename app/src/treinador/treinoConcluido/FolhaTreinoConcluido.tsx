import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { execucoesDoAluno, marcarNotasVistas, midiasDaSessaoParaTreinador, notasDeExercicioDoAlunoParaTreinador, trocasDeExercicioDoAluno } from '../../api/rotas';
import type { SessaoConcluidaDoServidor } from '../../api/tipos';
import { ROTULO_DO_RESULTADO } from '../../dominio/conclusaoNaTela';
import { dataParaTela } from '../../dominio/formatos';
import {
  deveMarcarNotasVistas, exerciciosDoTreino, nomeRegistrado, O_QUE_FICA_RESTRITO, ROTULO_DA_NOTA, ROTULO_DO_COMENTARIO, SELO_COM_NOTA,
  SEM_PERMISSAO_PARA_O_TEXTO, textoDaDuracaoDoTreino, textoDaRegraNotaNoTreino, textoDaSerieFeita, textoDoEsforco, textoDoInicio, tituloDoTreino,
  type ExercicioDoTreino,
} from '../../dominio/treinoConcluidoNaFicha';
import { pesosDasPlacas } from '../placasNaFicha';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { usePassoNoHistorico } from '../../ui/historicoDasFolhas';
import { LinkTexto } from '../../ui/LinkTexto';
import { LinhaDeDado, ListaDeDados } from '../../ui/ListaDeDados';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { FotoDoTreinoAberta, MidiasDoTreino, type FotosAbertas } from './MidiasDoTreino';

/** A rota das notas ainda não existe na produção (D13) ou o retorno está desligado: a tela segue sem as notas, sem erro. */
const semNotas = (e: unknown) => e instanceof ErroApi && (e.status === 403 || e.status === 404 || e.status === 503);

/**
 * O treino concluído aberto da lista (Acompanhamento › Treinos concluídos): o que o aluno informou ao salvar (data,
 * início, duração, resultado, esforço, o nome que deu ao treino e o comentário), os exercícios com as séries e a nota do
 * aluno embaixo de cada um, e as fotos e o vídeo. Cada parte é buscada só ao abrir; a nota e o comentário só existem na
 * tela (nunca em aviso ou log). Sem `ALUNO_SENSIVEL_LER` a linha vem `restrito` da API (decisão de 30/11): nota, comentário,
 * esforço, fotos e vídeo nem chegam, e a folha mostra "Conteúdo restrito à sua permissão" no lugar. Com a permissão e com nota,
 * abrir marca o "Visto" das notas (o aluno vê "Visto"). `topo`: o que vem antes dos dados (a lista de treinos concluídos do
 * Início põe o aluno, os recordes do treino e "Abrir ficha do aluno").
 */
export function FolhaTreinoConcluido({ alunoId, sessao, aoFechar, topo }: {
  alunoId: string; sessao: SessaoConcluidaDoServidor | null; aoFechar: () => void; topo?: ReactNode;
}) {
  return (
    <Folha visivel={!!sessao} titulo={sessao ? tituloDoTreino(sessao) : 'Treino'} aoFechar={aoFechar} lateral detalhe>
      {sessao ? <CorpoDoTreino key={sessao.id} alunoId={alunoId} sessao={sessao} topo={topo} /> : null}
    </Folha>
  );
}

function CorpoDoTreino({ alunoId, sessao, topo }: { alunoId: string; sessao: SessaoConcluidaDoServidor; topo?: ReactNode }) {
  const { pode } = useSessao();
  const [aberta, setAberta] = useState<FotosAbertas | null>(null);
  // Na web, o voltar do navegador com a foto aberta volta ao treino (não fecha a folha).
  usePassoNoHistorico(aberta !== null, () => setAberta(null));
  const restrito = !!sessao.restrito;
  const exec = useCarregar(`treino-concluido:${alunoId}:${sessao.data}`, () => execucoesDoAluno(alunoId, sessao.data, sessao.data));
  // Restrito: as notas (e as mídias, que dariam 403) nem são buscadas.
  const notas = useCarregar(restrito ? null : `notas-treino:${alunoId}:${sessao.data}`, () => notasDeExercicioDoAlunoParaTreinador(alunoId, sessao.data, sessao.data));
  const sessaoId = sessao.id;
  // A troca "só hoje" no nome do exercício. Falhar (403 sem REGISTRO_LER, rede) só deixa o nome simples.
  // shortcut: a rota sem `de`/`ate` cobre os últimos 7 dias; treino mais antigo sai sem a frase da troca. Trocar quando `rotas.trocasDeExercicioDoAluno` aceitar o período.
  const trocas = useCarregar(`trocas-treino:${alunoId}`, () => trocasDeExercicioDoAluno(alunoId));
  const midias = useCarregar(!restrito && sessaoId && (sessao.midias ?? 0) > 0 ? `midias-treino:${alunoId}:${sessaoId}` : null, () => midiasDaSessaoParaTreinador(alunoId, sessaoId!));
  // "Visto" das notas depois que elas chegaram à tela: PUT próprio, idempotente, sem estado (falha ou rota ausente não mudam nada).
  const notasNaTela = notas.dados !== undefined;
  const marcar = deveMarcarNotasVistas(sessao);
  useEffect(() => {
    if (notasNaTela && marcar && sessaoId) void marcarNotasVistas(alunoId, sessaoId).catch(() => undefined);
  }, [notasNaTela, marcar, alunoId, sessaoId]);
  if (aberta && sessaoId) {
    return <FotoDoTreinoAberta alunoId={alunoId} sessaoId={sessaoId} abertas={aberta} aoMudar={(indice) => setAberta({ ...aberta, indice })} aoVoltar={() => setAberta(null)} />;
  }
  const nome = nomeRegistrado(sessao);
  const resultado = sessao.resultado ? ROTULO_DO_RESULTADO[sessao.resultado] : null;
  const esforco = textoDoEsforco(sessao.esforco);
  // Erro nas notas não segura os exercícios: aparecem sem as notas, com o erro e o "Tentar de novo" acima.
  const notasProntas = restrito || notas.dados !== undefined || notas.erro !== undefined;
  const trocasProntas = trocas.dados !== undefined || trocas.erro !== undefined;
  const exercicios = exec.dados && notasProntas && trocasProntas ? exerciciosDoTreino(exec.dados, sessao, notas.dados?.notas ?? [], trocas.dados?.trocas ?? []) : null;
  const erroDasNotas = notas.erro && !semNotas(notas.erro) ? notas.erro : undefined;
  const regra = sessao.comNota ? textoDaRegraNotaNoTreino(notas.dados?.regraNotaNoTreino) : null;
  // O link só para quem abre a tela das regras (mesma guarda da rota: `dominio/permissoes`).
  const verRegras = pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER');
  return (
    <View style={estilos.corpo}>
      {topo}
      <ListaDeDados>
        <LinhaDeDado rotulo="Data" valor={dataParaTela(sessao.data)} numerico />
        <LinhaDeDado rotulo="Início" valor={textoDoInicio(sessao)} numerico />
        <LinhaDeDado rotulo="Duração" valor={textoDaDuracaoDoTreino(sessao)} numerico />
        {resultado ? <LinhaDeDado rotulo="Resultado" valor={resultado} /> : null}
        {restrito ? null : <LinhaDeDado rotulo="Esforço" valor={esforco?.replace('Esforço ', '') ?? null} numerico />}
        {nome ? <LinhaDeDado rotulo="Treino do plano" valor={sessao.sessaoNome ?? null} /> : null}
      </ListaDeDados>

      {restrito ? (
        <View style={estilos.secao}>
          <Texto variante="rotulo">{O_QUE_FICA_RESTRITO}</Texto>
          <Texto variante="suave">{SEM_PERMISSAO_PARA_O_TEXTO}</Texto>
        </View>
      ) : null}

      {sessao.comentario?.trim() ? (
        <View style={estilos.secao}>
          <Texto variante="rotulo">{ROTULO_DO_COMENTARIO}</Texto>
          <Texto>{sessao.comentario.trim()}</Texto>
        </View>
      ) : null}

      <View style={estilos.secao}>
        <Texto variante="bloco" nivel={3}>Exercícios</Texto>
        {regra ? (
          <View style={estilos.regra}>
            <Texto variante="pequeno">{regra}</Texto>
            {verRegras ? <LinkTexto href="/treinador/regras-de-atencao" texto="Regras de atenção" /> : null}
          </View>
        ) : null}
        {exec.erro ? <MensagemErro texto={textoDoErro(exec.erro)} erro={exec.erro} tentarDeNovo={exec.recarregar} /> : null}
        {erroDasNotas ? <MensagemErro texto="Não foi possível carregar as notas do aluno." erro={erroDasNotas} tentarDeNovo={notas.recarregar} /> : null}
        {!exercicios && !exec.erro ? <Esqueleto texto="Carregando os exercícios" cartoes={1} /> : null}
        {exercicios && !exercicios.length ? <Texto variante="suave">Nenhuma série registrada neste treino.</Texto> : null}
        {exercicios?.map((e) => <ExercicioComNota key={e.chave} exercicio={e} />)}
      </View>

      {!restrito && sessaoId && (sessao.midias ?? 0) > 0 ? <MidiasDoTreino alunoId={alunoId} sessaoId={sessaoId} lista={midias} aoAbrirFoto={setAberta} /> : null}
    </View>
  );
}

function ExercicioComNota({ exercicio }: { exercicio: ExercicioDoTreino }) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const { nota } = exercicio;
  const pesos = pesosDasPlacas(exercicio.series);
  return (
    <View style={[estilos.exercicio, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
      <Texto numerico style={estilos.nome}>{exercicio.nome}</Texto>
      {exercicio.series.length ? <Texto numerico variante="suave">{exercicio.series.map((s) => textoDaSerieFeita(s, unidade)).join(' · ')}</Texto> : null}
      {pesos ? <Texto numerico variante="pequeno">Em placas: {pesos}</Texto> : null}
      {nota ? (
        nota.texto ? (
          <View style={estilos.nota}>
            <Texto variante="rotulo">{ROTULO_DA_NOTA}</Texto>
            <Texto variante="suave">{nota.texto}</Texto>
          </View>
        ) : (
          <View style={estilos.semTexto}>
            <Selo texto={SELO_COM_NOTA} />
            <Texto variante="pequeno">{SEM_PERMISSAO_PARA_O_TEXTO}</Texto>
          </View>
        )
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  secao: { gap: espaco(1) },
  exercicio: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.75) },
  nome: { fontFamily: fontes.semi },
  nota: { gap: 2, paddingTop: espaco(0.5) },
  semTexto: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), paddingTop: espaco(0.5) },
  regra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5) },
});
