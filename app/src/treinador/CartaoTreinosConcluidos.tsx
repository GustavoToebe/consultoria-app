import { Check, Dumbbell, Eye, FileText } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { desmarcarTreinoVisto, marcarTreinoVisto, sessoesConcluidasDoAlunoParaTreinador } from '../api/rotas';
import type { SessaoConcluidaDoServidor, SessoesConcluidasResponse } from '../api/tipos';
import { dataRelativa } from '../dominio/datasRelativas';
import { hojeIso, somarDias } from '../dominio/formatos';
import { textoDoTotalDeTreinos, treinosConcluidos } from '../dominio/retornoDoTreinador';
import { metadadosDaLinha, SELO_COM_NOTA, tituloDoTreino } from '../dominio/treinoConcluidoNaFicha';
import { useSessao } from '../sessao/SessaoProvider';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro, Vazio } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { LinhaDaLista, ListaDeLinhas } from '../ui/LinhaDaLista';
import { FolhaTreinoConcluido } from './treinoConcluido/FolhaTreinoConcluido';
import { useCarregarDaFicha } from './cacheDaFicha';

/** Dias para trás na lista (hoje incluído): duas semanas, o padrão da rota. */
const DIAS = 14;

/**
 * Treinos que o aluno concluiu nos últimos 14 dias (Engajamento 0.5), com o que ele informou (resultado, duração, esforço,
 * quantas fotos e vídeos e, com `ALUNO_SENSIVEL_LER`, o comentário, que a API manda nulo sem ela), o selo "Com nota" (há
 * nota de exercício com texto; vale sem a permissão) e o "Visto" (P4: a única reação, sem texto; com `REGISTRO_REAGIR`).
 * Marcar de novo não duplica; "Visto" de novo desfaz (toque errado). "Ver treino" (ou tocar no nome) abre o treino com os
 * exercícios, as notas, as fotos e o vídeo (`treinoConcluido/FolhaTreinoConcluido`, 30/11). Quem renderiza confere
 * `REGISTRO_LER` e a chave do retorno. Sem treino na janela, o vazio do padrão dos cartões (ícone e texto, 11/12) no corpo;
 * `esticar` (o último de uma pilha do Acompanhamento) cresce até a base, com a lista no topo e o vazio no meio da sobra.
 */
/** A chave e a busca do cartão (as mesmas do pré-carregamento da ficha). */
export function consultaDosTreinosConcluidos(alunoId: string) {
  const hoje = hojeIso();
  return { hoje, chave: `treinos-concluidos:${alunoId}:${hoje}`, buscar: () => sessoesConcluidasDoAlunoParaTreinador(alunoId, somarDias(hoje, -(DIAS - 1)), hoje) };
}

export function CartaoTreinosConcluidos({ alunoId, esticar }: { alunoId: string; esticar?: boolean }) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const consulta = consultaDosTreinosConcluidos(alunoId);
  const { dados, erro, recarregar, definir } = useCarregarDaFicha(consulta.chave, consulta.buscar);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [aberto, setAberto] = useState<SessaoConcluidaDoServidor | null>(null);
  const reagir = pode('REGISTRO_REAGIR');

  const alternar = async (id: string, visto: boolean) => {
    if (!dados) return;
    setSalvando(id);
    try {
      const vistoEm = visto ? (await desmarcarTreinoVisto(alunoId, id), null) : (await marcarTreinoVisto(alunoId, id)).vistoEm;
      definir({ ...dados, sessoes: dados.sessoes.map((s) => (s.id === id ? { ...s, vistoEm } : s)) } satisfies SessoesConcluidasResponse);
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
      recarregar();
    } finally {
      setSalvando(null);
    }
  };

  const lista = dados ? treinosConcluidos(dados.sessoes) : [];
  // O vazio diz a frase uma vez só, no corpo (11/12, pedido do Gustavo: o padrão dos outros cartões); a faixa fica só com o título.
  const vazio = !!dados && !lista.length;
  const total = dados?.totalConcluidos ?? 0;
  const descricao = !dados ? `Últimos ${DIAS} dias.` : vazio ? undefined : `Últimos ${DIAS} dias · ${textoDoTotalDeTreinos(dados.totalConcluidos)}`;
  return (
    <>
    <Cartao titulo="Treinos concluídos" descricao={descricao} style={esticar ? estilos.esticar : undefined} preencher={esticar}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {dados === undefined && !erro ? <Esqueleto cartoes={1} /> : null}
      {lista.length ? (
        <ListaDeLinhas>
          {lista.map((s) => {
            const visto = !!s.vistoEm;
            const titulo = `${tituloDoTreino(s)} · ${dataRelativa(s.data)}`;
            const selos = [
              ...(s.comNota ? [{ texto: SELO_COM_NOTA, tipo: 'neutro' as const }] : []),
              ...(visto && !reagir ? [{ texto: 'Visto', tipo: 'sucesso' as const }] : []),
            ];
            return (
              <LinhaDaLista key={s.id} titulo={titulo} metadados={metadadosDaLinha(s) || undefined}
                descricao={s.comentario ?? undefined}
                selos={selos.length ? selos : undefined}
                aoTocarTextos={() => setAberto(s)}
                acoes={(
                  <>
                    <Botao rotulo="Ver treino" tipo="fantasma" Icone={FileText} rotuloAcessivel={`Ver treino: ${titulo}`} aoTocar={() => setAberto(s)} />
                    {reagir ? (
                      <Botao rotulo={visto ? 'Visto' : 'Marcar como visto'} tipo="secundario" Icone={visto ? Check : Eye}
                        rotuloAcessivel={visto ? `${titulo}: visto. Tocar desfaz.` : `Marcar ${titulo} como visto`}
                        carregando={salvando === s.id} aoTocar={() => void alternar(s.id!, visto)} />
                    ) : null}
                  </>
                )} />
            );
          })}
        </ListaDeLinhas>
      ) : null}
      {vazio ? (
        <View style={esticar ? estilos.noMeio : undefined}>
          <Vazio Icone={Dumbbell} texto={`Nenhum treino concluído nos últimos ${DIAS} dias${total > 0 ? ` · ${textoDoTotalDeTreinos(total)}` : '.'}`} />
        </View>
      ) : null}
    </Cartao>
    {/* Fora do cartão: a folha fechada não desenha nada, mas como filho ela abria o corpo vazio (a faixa em branco embaixo do título). */}
    <FolhaTreinoConcluido alunoId={alunoId} sessao={aberto} aoFechar={() => setAberto(null)} />
    </>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  // Esticado, o corpo ocupa a sobra e o vazio fica no meio dela (como a Anamnese e os Contratos).
  noMeio: { flexGrow: 1, justifyContent: 'center' },
});
