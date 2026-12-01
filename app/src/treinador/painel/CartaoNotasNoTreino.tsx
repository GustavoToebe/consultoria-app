import type { Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { AvisosDeNotaNoTreino } from '../../api/avisosDeNota';
import { agruparAvisosPorAluno, DIAS_DOS_AVISOS, gruposDoCartao, resumoDosAvisos, TITULO_DOS_AVISOS, VAZIO_DOS_AVISOS } from '../../dominio/avisosDeNota';
import { SO_OS_MEUS, type Fonte } from '../../dominio/painelDoInicio';
import { espaco } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { Texto } from '../../ui/Texto';

/**
 * "Notas no treino" no Início (D7, regra `NOTA_NO_TREINO`): os alunos que escreveram nota num exercício nos últimos 14 dias,
 * agrupados por aluno ("Ana · 2 notas"), cada linha abre a ficha na aba Acompanhamento. Nunca mostra nem busca o texto da nota.
 * Recebe a `Fonte` pronta (a vaga `notas` do `useFontesDoPainel`); quem renderiza confere `PAINEL_VER`, `REGISTRO_LER` e a
 * chave `regrasAtencaoHabilitada`. Some enquanto carrega (não empurra o Início para depois sumir), com o recurso desligado e
 * sem avisos, a não ser que `regraLigada` diga que a regra está ligada (aí mostra o vazio). Sem "Visto": a API ainda não tem.
 */
export function CartaoNotasNoTreino({ fonte, hoje, meus, regraLigada = false, aoTentarDeNovo }: {
  fonte: Fonte<AvisosDeNotaNoTreino>;
  /** Dia de Brasília (`hojeEmBrasilia`). */
  hoje: string;
  meus: boolean;
  /** A regra `NOTA_NO_TREINO` está ligada: com zero avisos, o cartão aparece com o vazio em vez de sumir. */
  regraLigada?: boolean;
  aoTentarDeNovo: () => void;
}) {
  const avisos = fonte.situacao === 'pronta' && Array.isArray(fonte.dados?.avisos) ? fonte.dados.avisos : null;
  if (fonte.situacao === 'carregando' || fonte.situacao === 'desligada') return null;
  if (avisos && avisos.length === 0 && !regraLigada) return null;

  const { mostrados, resto } = gruposDoCartao(avisos ? agruparAvisosPorAluno(avisos, hoje) : []);
  const resumo = avisos ? resumoDosAvisos(avisos) : null;
  return (
    <Cartao titulo={TITULO_DOS_AVISOS} descricao={[resumo ?? `Últimos ${DIAS_DOS_AVISOS} dias.`, meus ? SO_OS_MEUS : null].filter(Boolean).join(' · ')}>
      {!avisos ? (
        <MensagemErro texto="As notas no treino não carregaram." tentarDeNovo={aoTentarDeNovo} />
      ) : avisos.length === 0 ? (
        <Texto variante="suave">{VAZIO_DOS_AVISOS}</Texto>
      ) : (
        <View style={estilos.corpo}>
          <ListaDeLinhas divisorias>
            {mostrados.map((g) => (
              <LinhaDaLista key={g.alunoId} href={g.href as Href} titulo={g.titulo}
                metadados={g.quando} descricao={g.exercicios ?? undefined} rotulo={g.falado} />
            ))}
          </ListaDeLinhas>
          {resto ? <Texto variante="pequeno">{resto}</Texto> : null}
        </View>
      )}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1) },
});
