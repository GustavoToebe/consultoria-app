import { codigoApi } from '@plataforma/web';
import { Replace, UsersRound } from 'lucide-react-native';
import { useState } from 'react';

import { atribuirPod, listarPods } from '../../api/comunidade';
import type { AlunoDetalhe } from '../../api/tipos';
import { EscolhaDoGrupo } from '../../comunidade/EscolhaDoGrupo';
import { avisoDoPod, POD_TETO, traduzirErroDoPod } from '../../dominio/comunidade';
import { primeiroNome } from '../../dominio/gruposDeAlunos';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { LinhaDeDado } from '../../ui/ListaDeDados';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** Por que o aluno não entra num grupo agora (as mesmas recusas da API, ditas antes de tentar); `null` = pode. */
function motivoSemGrupo(aluno: AlunoDetalhe): string | null {
  if (aluno.anonimizado) return 'Aluno anonimizado não entra num grupo.';
  if (!aluno.ativo) return 'Aluno inativo não entra num grupo.';
  if (!aluno.temAcesso) return 'Só entra num grupo quem já tem acesso ao app.';
  return null;
}

type AoAlterar = (a: AlunoDetalhe) => void;

/** A folha monta a cada abertura: a lista (e o "N de 12") vem de novo, sem número velho. Abre no grupo atual do aluno. */
function FolhaDoGrupo({ aluno, aoAlterar, aoFechar }: { aluno: AlunoDetalhe; aoAlterar: AoAlterar; aoFechar: () => void }) {
  const { avisar } = useAviso();
  const pods = useCarregar('ficha-grupos-da-comunidade', () => listarPods());
  const atual = aluno.podId ?? null;
  const [escolhido, setEscolhido] = useState<string | null>(atual);
  const [salvando, setSalvando] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  const grupo = escolhido ? pods.dados?.find((p) => p.id === escolhido) ?? null : null;
  const aviso = avisoDoPod(grupo);
  const nome = primeiroNome(aluno.nome);

  const salvar = async () => {
    if (escolhido === atual || salvando) return;
    setSalvando(true);
    setRecusa(null);
    try {
      await atribuirPod(aluno.id, escolhido);
      // 204 sem corpo: a ficha passa a mostrar o grupo novo (o PUT não muda a `versao` do aluno).
      aoAlterar({ ...aluno, podId: escolhido, podNome: grupo?.nome ?? null });
      avisar(grupo ? `${nome} está no grupo ${grupo.nome}.` : `${nome} ficou sem grupo.`, 'sucesso');
      aoFechar();
    } catch (e) {
      setRecusa(traduzirErroDoPod(e).mensagem);
      // Lotou enquanto a folha estava aberta: a contagem vem de novo e a escolha volta ao atual, já que a cheia trava.
      if (codigoApi(e) === 'POD_CHEIO') {
        setEscolhido(atual);
        pods.recarregar();
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Folha visivel titulo="Grupo da comunidade" aoFechar={aoFechar}
      rodape={
        <LinhaDeAcoes>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo="Salvar grupo" tipo="primario" carregando={salvando} desabilitado={escolhido === atual}
            motivo={atual === null ? 'Escolha um grupo.' : 'Escolha outro grupo ou Sem grupo.'} aoTocar={() => void salvar()} />
        </LinhaDeAcoes>
      }>
      {recusa ? <Alerta tom="perigo" texto={recusa} /> : null}
      <ListaComIcones itens={[
        { icone: UsersRound, texto: `Em qual grupo ${nome} fica.` },
        { icone: Replace, texto: 'Cada aluno está em um grupo só: escolher outro substitui o atual.' },
      ]} />
      {pods.erro ? (
        <MensagemErro texto={textoDoErro(pods.erro)} erro={pods.erro} tentarDeNovo={pods.recarregar} />
      ) : !pods.dados ? (
        <Esqueleto cartoes={1} texto="Carregando os grupos" />
      ) : !pods.dados.length ? (
        <Vazio texto="Nenhum grupo criado ainda. Crie em Comunidade, na aba Mural, no botão Grupos." />
      ) : (
        <>
          <EscolhaDoGrupo rotulo="Grupo" rotuloDoNulo="Sem grupo" grupos={pods.dados} valor={escolhido} grupoAtualDoAluno={{ podId: atual }}
            aoMudar={(v) => { setEscolhido(v); setRecusa(null); }} />
          {grupo && grupo.membros !== null ? <Texto variante="suave" numerico>{`${grupo.membros} de ${POD_TETO} alunos neste grupo.`}</Texto> : null}
          {escolhido === null && atual !== null ? <Texto variante="suave">{`${nome} sai do grupo e passa a ver só o mural Geral.`}</Texto> : null}
          {aviso ? <Alerta tom="atencao" texto={aviso} /> : null}
        </>
      )}
    </Folha>
  );
}

/**
 * "Grupo da comunidade" nos Dados do aluno, só com `COMUNIDADE_MODERAR` (sem ela a API manda `podId`/`podNome` nulos e a
 * linha nem aparece): o grupo atual (o nome ou "Sem grupo") e "Mudar grupo"; aluno inativo, sem acesso ou anonimizado
 * não entra.
 */
export function GrupoDoAlunoNaFicha({ aluno, aoAlterar }: { aluno: AlunoDetalhe; aoAlterar: AoAlterar }) {
  const [aberta, setAberta] = useState(false);
  const motivo = motivoSemGrupo(aluno);
  // Linha da `ListaDeDados` (24/11): "Sem grupo" ou o nome do grupo como valor e "Mudar grupo" na coluna de ações.
  return (
    <LinhaDeDado rotulo="Grupo da comunidade" valor={aluno.podNome ?? 'Sem grupo'}
      acoes={(
        <>
          <Botao rotulo="Mudar grupo" tipo="secundario" tamanho="pequeno" desabilitado={!!motivo} motivo={motivo ?? undefined} aoTocar={() => setAberta(true)} />
          {aberta ? <FolhaDoGrupo aluno={aluno} aoAlterar={aoAlterar} aoFechar={() => setAberta(false)} /> : null}
        </>
      )} />
  );
}
