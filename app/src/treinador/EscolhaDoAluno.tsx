import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { listarAlunos } from '../api/rotas';
import { useHojeEmBrasilia } from '../aluno/useDiaDeHoje';
import { distincoesDaLista } from '../dominio/agente';
import { dadosEmDia } from '../dominio/dadosEmDia';
import { espaco, LARGURA_MENU_LATERAL } from '../tema/tokens';
import { Campo } from '../ui/Campo';
import { textoDoErro } from '../ui/erros';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro, Vazio } from '../ui/Estados';
import { ItemDeLista } from '../ui/ItemDeLista';
import { Texto } from '../ui/Texto';
import { useAtrasado, useCarregar } from '../ui/useCarregar';

/**
 * A mesma lista da tela Alunos (ativos, 30 por vez, com busca no servidor), com o nome e, no nome repetido, o que separa um do outro; tocar
 * escolhe. Usada na conversa do Over e em "Gerar contrato" da tela Contratos.
 */
export function EscolhaDoAluno({ semAlunos, aoEscolher }: {
  /** O que fazer quando não há aluno ativo nenhum. */
  semAlunos: string;
  aoEscolher: (aluno: { id: string; nome: string }) => void;
}) {
  const { width } = useWindowDimensions();
  const hoje = useHojeEmBrasilia();
  const [busca, setBusca] = useState('');
  const termo = useAtrasado(busca.trim());
  const alunos = useCarregar(`escolha-do-aluno:${termo}`, () => listarAlunos({ busca: termo }));
  const dados = dadosEmDia(alunos.dados, alunos.carregando);
  const resultado = () => {
    if (alunos.erro) return <MensagemErro texto={`Não deu para carregar os alunos. ${textoDoErro(alunos.erro)}`} erro={alunos.erro} tentarDeNovo={alunos.recarregar} />;
    if (!dados) return <Esqueleto texto="Carregando alunos" cartoes={3} />;
    if (!dados.itens.length) {
      return termo ? <Vazio nivel={3} titulo="Nenhum aluno encontrado" texto="Confira o nome. A busca olha só os alunos ativos." />
        : <Vazio nivel={3} titulo="Nenhum aluno ativo" texto={semAlunos} />;
    }
    const distincoes = distincoesDaLista(dados.itens, hoje);
    return (
      <>
        <View role="list" aria-label="Alunos" style={estilos.lista}>
          {dados.itens.map((a) => <View key={a.id} role="listitem"><ItemDeLista titulo={a.nome} detalhe={distincoes.get(a.id)} aoTocar={() => aoEscolher({ id: a.id, nome: a.nome })} /></View>)}
        </View>
        {dados.total > dados.itens.length ? <Texto variante="pequeno">{`${dados.itens.length} de ${dados.total}. Digite o nome para achar os outros.`}</Texto> : null}
      </>
    );
  };
  return (
    <View style={estilos.comeco}>
      <Campo rotulo="Buscar aluno" valor={busca} aoMudar={setBusca} autoFocus={width >= LARGURA_MENU_LATERAL} autoCorrect={false} autoComplete="off" returnKeyType="search" />
      {resultado()}
    </View>
  );
}

const estilos = StyleSheet.create({
  comeco: { flexGrow: 1, gap: espaco(2) },
  lista: { gap: espaco(1) },
});
