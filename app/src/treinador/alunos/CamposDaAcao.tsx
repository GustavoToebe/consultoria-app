import { StyleSheet, View } from 'react-native';

import { opcoesDeQuestionario, responsaveisEquipe } from '../../api/rotas';
import { listarTagsDeAlunos } from '../../api/tagsDeAlunos';
import type { ModoDasTagsEmLote } from '../../api/tipos';
import type { OpcaoSuspensa } from '../../dominio/escolhaSuspensa';
import { QUESTIONARIO_PADRAO, type AcaoColetiva, type CamposDaManutencao, type RegraDaPausa, type SituacaoDoCadastro } from '../../dominio/manutencaoColetiva';
import { espaco } from '../../tema/tokens';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { SelecaoMultiplaSuspensa } from '../../ui/SelecaoMultiplaSuspensa';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** Listas de até 8 opções abrem sem busca (P3); acima disso, com. */
const OPCOES_SEM_BUSCA = 8;

interface Props {
  acao: AcaoColetiva;
  campos: CamposDaManutencao;
  aoMudar: (campos: CamposDaManutencao) => void;
  desabilitado: boolean;
}

/**
 * Os campos da ação escolhida na Manutenção coletiva. As listas (equipe, questionários, tags) só são buscadas quando a ação
 * que as usa está escolhida; erro numa delas mostra o porquê com "Tentar de novo" e o "Aplicar" segue travado pelo motivo.
 * Acesso, convites e liberar não têm campo: só a explicação, que a folha mostra.
 */
export function CamposDaAcao({ acao, campos, aoMudar, desabilitado }: Props) {
  const mudar = (parte: Partial<CamposDaManutencao>) => aoMudar({ ...campos, ...parte });
  if (acao === 'tags') return <CamposDasTags campos={campos} mudar={mudar} />;
  if (acao === 'responsavel') return <CampoDoResponsavel valor={campos.responsavelId} aoMudar={(responsavelId) => mudar({ responsavelId })} desabilitado={desabilitado} />;
  if (acao === 'questionario') return <CampoDoQuestionario valor={campos.questionario} aoMudar={(questionario) => mudar({ questionario })} desabilitado={desabilitado} />;
  if (acao === 'situacao') {
    return (
      <Escolha<SituacaoDoCadastro | null> rotulo="Situação" valor={campos.situacao} aoMudar={(situacao) => mudar({ situacao })} segmentosIguais
        opcoes={[{ valor: 'INATIVAR', rotulo: 'Inativar' }, { valor: 'REATIVAR', rotulo: 'Reativar' }]} />
    );
  }
  if (acao === 'pausa') {
    return (
      <Escolha<RegraDaPausa | null> rotulo="Pausa automática por atraso" valor={campos.pausa} aoMudar={(pausa) => mudar({ pausa })} segmentosIguais
        opcoes={[{ valor: 'SEGUIR', rotulo: 'Seguir regra da consultoria' }, { valor: 'NUNCA', rotulo: 'Nunca pausar automaticamente' }]} />
    );
  }
  return null;
}

function CamposDasTags({ campos, mudar }: { campos: CamposDaManutencao; mudar: (parte: Partial<CamposDaManutencao>) => void }) {
  const tags = useCarregar('manutencao-tags', () => listarTagsDeAlunos());
  const opcoes = (tags.dados ?? []).map((t) => ({ valor: t.id, rotulo: t.nome }));
  return (
    <View style={estilos.grupo}>
      <Escolha<ModoDasTagsEmLote> rotulo="Como aplicar" valor={campos.modoDasTags} aoMudar={(modoDasTags) => mudar({ modoDasTags })} segmentosIguais
        opcoes={[{ valor: 'ADICIONAR', rotulo: 'Adicionar' }, { valor: 'REMOVER', rotulo: 'Remover' }, { valor: 'SUBSTITUIR', rotulo: 'Substituir' }]} />
      {tags.erro ? <MensagemErro texto={textoDoErro(tags.erro)} erro={tags.erro} tentarDeNovo={tags.recarregar} />
        : !tags.dados ? <Texto variante="suave">Carregando as tags…</Texto>
          : opcoes.length === 0 ? <Texto variante="suave">A consultoria ainda não tem tags. Crie em Configurações › Tags dos alunos ou na ficha de um aluno.</Texto>
            : (
              <SelecaoMultiplaSuspensa rotulo="Tags" opcoes={opcoes} marcados={new Set(campos.tagIds)} rotuloDeTodos="Nenhuma tag"
                rotuloDaBusca="Buscar tag" style={estilos.largura} aoMudar={(marcadas) => mudar({ tagIds: opcoes.filter((o) => marcadas.has(o.valor)).map((o) => o.valor) })} />
            )}
    </View>
  );
}

function CampoDoResponsavel({ valor, aoMudar, desabilitado }: { valor: string | null; aoMudar: (v: string | null) => void; desabilitado: boolean }) {
  const equipe = useCarregar('manutencao-responsaveis', () => responsaveisEquipe());
  if (equipe.erro) return <MensagemErro texto={textoDoErro(equipe.erro)} erro={equipe.erro} tentarDeNovo={equipe.recarregar} />;
  if (!equipe.dados) return <Texto variante="suave">Carregando a equipe…</Texto>;
  const opcoes: OpcaoSuspensa<string | null>[] = equipe.dados.map((r) => ({ valor: r.id, rotulo: r.nome }));
  return (
    <EscolhaSuspensa rotulo="Novo responsável" valor={valor} opcoes={opcoes} aoMudar={aoMudar} desabilitado={desabilitado}
      semBusca={opcoes.length <= OPCOES_SEM_BUSCA} rotuloDaBusca="Buscar pessoa" textoVazio="Ninguém com esse nome." />
  );
}

function CampoDoQuestionario({ valor, aoMudar, desabilitado }: { valor: string | null; aoMudar: (v: string | null) => void; desabilitado: boolean }) {
  const questionarios = useCarregar('manutencao-questionarios', () => opcoesDeQuestionario());
  if (questionarios.erro) return <MensagemErro texto={textoDoErro(questionarios.erro)} erro={questionarios.erro} tentarDeNovo={questionarios.recarregar} />;
  if (!questionarios.dados) return <Texto variante="suave">Carregando os questionários…</Texto>;
  const opcoes: OpcaoSuspensa<string | null>[] = [
    { valor: QUESTIONARIO_PADRAO, rotulo: 'Padrão da consultoria' },
    ...questionarios.dados.map((q) => ({ valor: q.id, rotulo: q.padrao ? `${q.nome} (padrão)` : q.nome })),
  ];
  return (
    <EscolhaSuspensa rotulo="Questionário" valor={valor} opcoes={opcoes} aoMudar={aoMudar} desabilitado={desabilitado}
      semBusca={opcoes.length <= OPCOES_SEM_BUSCA} rotuloDaBusca="Buscar questionário" textoVazio="Nenhum questionário com esse nome." />
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(2) },
  // O campo fechado tem a largura do conteúdo; na folha, os campos ocupam a largura toda (P1).
  largura: { alignSelf: 'stretch' },
});
