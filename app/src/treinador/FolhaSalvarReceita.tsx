import { useState } from 'react';

import { alterarReceita, listarPastasModelos, listarReceitas } from '../api/rotas';
import type { PastaModelo, Receita, TipoReceita } from '../api/tipos';
import { LIMITE_DESCRICAO_DO_MODELO } from '../dominio/modelos';
import { useSessao } from '../sessao/SessaoProvider';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Campo } from '../ui/Campo';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { avisoModeloSalvo } from './planejamento/modelos';
import { SeletorDeColecao } from './planejamento/SeletorDeColecao';

/**
 * Nome, descrição e coleção para guardar algo do editor como modelo do Planejamento. As coleções são as da área do `tipo`,
 * com "Nova coleção" ali mesmo; quem não pode ler modelos não vê o campo e o modelo entra em "Sem coleção". `aoSalvar` cria
 * o modelo e o devolve; se a rota dele não leva a coleção (semana, dieta, mobilidade e pacote), ela entra em seguida, e a
 * falha só dessa parte não perde o que foi salvo: a folha fecha (tentar de novo criaria outro) e o aviso diz onde escolher.
 */
export function FolhaSalvarReceita({
  tipo,
  titulo,
  explicacao,
  cardio = false,
  aoSalvar,
  aoFechar,
}: {
  tipo: TipoReceita;
  titulo: string;
  explicacao?: string;
  /** Receita de séries só de cardio: o aviso de salvo diz "receita de cardio". */
  cardio?: boolean;
  aoSalvar: (nome: string, descricao: string | null, pastaId: string | null) => Promise<Receita>;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const veModelos = useSessao().pode('MODELO_LER');
  const colecoes = useCarregar(veModelos ? 'pastas-modelos' : null, listarPastasModelos);
  const modelos = useCarregar(veModelos ? 'planejamento' : null, () => listarReceitas());
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [colecao, setColecao] = useState<string | null>(null);
  // A coleção criada aqui entra na lista na hora, sem buscar tudo de novo.
  const [criadas, setCriadas] = useState<PastaModelo[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      const receita = await aoSalvar(nome.trim(), descricao.trim() || null, colecao);
      const semColecao = colecao !== null && receita.pastaId !== colecao
        && !(await alterarReceita(receita.id, { ...receita, pastaId: colecao }).then(() => true, () => false));
      aoFechar();
      avisar(avisoModeloSalvo(tipo, semColecao, cardio), semColecao ? 'neutro' : 'sucesso');
    } catch (e) {
      setSalvando(false);
      setErro(e);
    }
  };
  return (
    <Folha
      visivel
      titulo={titulo}
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo="Salvar modelo" aoTocar={() => void salvar()} carregando={salvando} desabilitado={!nome.trim()} motivo="Informe o nome do modelo." />
        </>
      }>
      {explicacao ? <Texto variante="suave">{explicacao}</Texto> : null}
      <Campo rotulo="Nome do modelo" valor={nome} aoMudar={setNome} maxLength={120} />
      <Campo rotulo="Descrição (opcional)" valor={descricao} aoMudar={setDescricao} linhas={2} maxLength={LIMITE_DESCRICAO_DO_MODELO} />
      {!veModelos ? null : colecoes.erro ? (
        <MensagemErro texto="Não deu para carregar as coleções. Dá para salvar assim: o modelo fica em “Sem coleção”." erro={colecoes.erro} tentarDeNovo={colecoes.recarregar} />
      ) : (
        <SeletorDeColecao valor={colecao} tipo={tipo} colecoes={[...(colecoes.dados ?? []), ...criadas]} modelos={modelos.dados} aoEscolher={setColecao}
          aoCriar={(c) => { setCriadas((atual) => [...atual, c]); setColecao(c.id); }} />
      )}
      {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
    </Folha>
  );
}
