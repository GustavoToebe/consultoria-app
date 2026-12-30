import { CheckCheck, Dumbbell } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeIso } from '../aluno/useDiaDeHoje';
import { desmarcarTreinoVisto, marcarTreinosVistos, marcarTreinoVisto, sessoesConcluidasDoAlunoParaTreinador } from '../api/rotas';
import { dataHoraParaTela, somarDias } from '../dominio/formatos';
import { textoDosMarcados, treinosParaVer } from '../dominio/painelDoTreinoConcluido';
import { textoDoTotalDeTreinos, treinosConcluidos } from '../dominio/retornoDoTreinador';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { DicaDoBotao } from '../ui/DicaDoBotao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro, Vazio } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { FolhaTreinoConcluido } from './treinoConcluido/FolhaTreinoConcluido';
import { LinhaDoTreinoConcluido } from './treinoConcluido/LinhaDoTreinoConcluido';
import { useCarregarDaFicha } from './cacheDaFicha';

/** Dias para trás na lista (hoje incluído): duas semanas, o padrão da rota. */
const DIAS = 14;
const MARCAR_TODOS = 'Marcar todos como vistos';

/** A chave e a busca do cartão (as mesmas do pré-carregamento da ficha). */
export function consultaDosTreinosConcluidos(alunoId: string, hoje: string) {
  return { hoje, chave: `treinos-concluidos:${alunoId}:${hoje}`, buscar: () => sessoesConcluidasDoAlunoParaTreinador(alunoId, somarDias(hoje, -(DIAS - 1)), hoje) };
}

/**
 * Treinos que o aluno concluiu nos últimos 14 dias (Engajamento 0.5; acabamento de 22/12), um cartão por treino
 * (`treinoConcluido/LinhaDoTreinoConcluido`) que abre o "Ver treino" (`FolhaTreinoConcluido`), com Anterior e Próximo pela ordem da lista.
 * O "Visto" (P4: a única reação, sem texto; com `REGISTRO_REAGIR`) desfaz ao tocar de novo; no título, quantos faltam ver e "Marcar todos
 * como vistos", que deixa os treinos com dor (o servidor também recusa e os devolve). Comentário, dor e mídia só chegam com
 * `ALUNO_SENSIVEL_LER`. Quem renderiza confere `REGISTRO_LER` e a chave do retorno. Sem treino na janela, o vazio do padrão dos cartões
 * no corpo; `esticar` (o último de uma pilha do Acompanhamento) cresce até a base, com a lista no topo e o vazio no meio da sobra.
 */
export function CartaoTreinosConcluidos({ alunoId, esticar }: { alunoId: string; esticar?: boolean }) {
  const { pode, usuario } = useSessao();
  const { avisar } = useAviso();
  const consulta = consultaDosTreinosConcluidos(alunoId, useHojeIso());
  const { hoje } = consulta;
  const { dados, erro, recarregar, definir } = useCarregarDaFicha(consulta.chave, consulta.buscar);
  /** O id do treino que está salvando o "Visto", ou `todos`. */
  const [salvando, setSalvando] = useState<string | null>(null);
  // Pelo id, não a linha: o painel mostra sempre o que a lista tem agora (o "Visto" marcado nele, por exemplo).
  const [aberto, setAberto] = useState<{ id: string; naMidia: boolean } | null>(null);
  const reagir = pode('REGISTRO_REAGIR');
  // A resposta de um "Visto" escreve por cima do que a lista tem na hora em que chega, não de quando foi tocado.
  const atuais = useRef(dados);
  useEffect(() => { atuais.current = dados; });

  const gravar = (ids: readonly string[], vistoEm: string | null) => {
    if (!atuais.current) return;
    const vistoPorNome = vistoEm ? usuario?.nome ?? null : null;
    atuais.current = { ...atuais.current, sessoes: atuais.current.sessoes.map((s) => (s.id && ids.includes(s.id) ? { ...s, vistoEm, vistoPorNome } : s)) };
    definir(atuais.current);
  };
  const salvar = async (quem: string, fazer: () => Promise<void>) => {
    setSalvando(quem);
    try {
      await fazer();
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
      recarregar();
    } finally {
      setSalvando(null);
    }
  };
  const alternar = (id: string, visto: boolean) => salvar(id, async () => {
    if (visto) await desmarcarTreinoVisto(alunoId, id);
    gravar([id], visto ? null : (await marcarTreinoVisto(alunoId, id)).vistoEm);
  });
  const marcarTodos = (ids: string[], comDor: number) => salvar('todos', async () => {
    const r = await marcarTreinosVistos(alunoId, ids);
    gravar(r.marcadas, r.vistoEm);
    const desfazer = () => void salvar('todos', async () => {
      await Promise.all(r.marcadas.map((id) => desmarcarTreinoVisto(alunoId, id)));
      gravar(r.marcadas, null);
    });
    avisar(textoDosMarcados(r.marcadas.length, comDor + r.mantidasPorDor.length), 'neutro', r.marcadas.length ? { rotulo: 'Desfazer', aoTocar: desfazer } : undefined);
  });

  const lista = dados ? treinosConcluidos(dados.sessoes) : [];
  // O vazio diz a frase uma vez só, no corpo (11/12, pedido do Gustavo: o padrão dos outros cartões); a faixa fica só com o título.
  const vazio = !!dados && !lista.length;
  const total = dados?.totalConcluidos ?? 0;
  const descricao = !dados ? `Últimos ${DIAS} dias.` : vazio ? undefined : `Últimos ${DIAS} dias · ${textoDoTotalDeTreinos(dados.totalConcluidos)}`;
  const { paraVer, marcaveis } = treinosParaVer(lista);
  const contar = reagir && paraVer.length > 0;
  const posicao = aberto ? lista.findIndex((s) => s.id === aberto.id) : -1;
  const doPainel = posicao >= 0 ? lista[posicao] : null;
  return (
    <>
    <Cartao titulo="Treinos concluídos" descricao={descricao} style={esticar ? estilos.esticar : undefined} preencher={esticar}
      aoLadoDoTitulo={contar ? <Selo texto={`${paraVer.length} para ver`} pilula /> : undefined}
      // Quem não vê o que o aluno escreveu não sabe quais falam de dor: vê e marca um por um.
      acoes={contar && pode('ALUNO_SENSIVEL_LER') ? (
        <DicaDoBotao rotulo={MARCAR_TODOS} motivo={marcaveis.length ? undefined : 'Treino com dor só sai um por um.'}>
          {(motivo) => <Botao tipo="fantasma" Icone={CheckCheck} rotulo={MARCAR_TODOS} desabilitado={!marcaveis.length} motivo={motivo} carregando={salvando === 'todos'}
            aoTocar={() => void marcarTodos(marcaveis.map((s) => s.id!), paraVer.length - marcaveis.length)} />}
        </DicaDoBotao>
      ) : undefined}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {dados === undefined && !erro ? <Esqueleto cartoes={1} /> : null}
      {/* O último sinal do "Treinando agora": fica na ficha mesmo depois de o aluno sair do grupo ativo. */}
      {dados?.ultimoSinalAoVivoEm ? <Texto variante="pequeno" numerico>Último sinal de treino ao vivo: {dataHoraParaTela(dados.ultimoSinalAoVivoEm)}</Texto> : null}
      {lista.length ? (
        <View role="list" style={estilos.lista}>
          {lista.map((s) => (
            <LinhaDoTreinoConcluido key={s.id} alunoId={alunoId} sessao={s} hoje={hoje} reagir={reagir} salvando={salvando === s.id}
              aoAbrir={() => setAberto({ id: s.id!, naMidia: false })} aoAbrirMidia={() => setAberto({ id: s.id!, naMidia: true })}
              aoAlternarVisto={() => void alternar(s.id!, !!s.vistoEm)} />
          ))}
        </View>
      ) : null}
      {vazio ? (
        <View style={esticar ? estilos.noMeio : undefined}>
          <Vazio Icone={Dumbbell} texto={`Nenhum treino concluído nos últimos ${DIAS} dias${total > 0 ? ` · ${textoDoTotalDeTreinos(total)}` : '.'}`} />
        </View>
      ) : null}
    </Cartao>
    {/* Fora do cartão: a folha fechada não desenha nada, mas como filho ela abria o corpo vazio (a faixa em branco embaixo do título). */}
    <FolhaTreinoConcluido alunoId={alunoId} sessao={doPainel} naMidia={aberto?.naMidia} aoFechar={() => setAberto(null)}
      navegacao={{ posicao, total: lista.length, aoIr: (passo) => { const vizinho = lista[posicao + passo]; if (vizinho) setAberto({ id: vizinho.id!, naMidia: false }); } }}
      visto={reagir && doPainel ? { salvando: salvando === doPainel.id, aoAlternar: () => void alternar(doPainel.id!, !!doPainel.vistoEm) } : undefined} />
    </>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  lista: { gap: espaco(1.5) },
  // Esticado, o corpo ocupa a sobra e o vazio fica no meio dela (como a Anamnese e os Contratos).
  noMeio: { flexGrow: 1, justifyContent: 'center' },
});
