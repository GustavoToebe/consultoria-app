import { useState } from 'react';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { listarAlunos, listarInscricoes } from '../../api/rotas';
import type { PessoaDaTarefa } from '../../api/tipos';
import { distincoesDaLista } from '../../dominio/agente';
import { dadosEmDia } from '../../dominio/dadosEmDia';
import { useSessao } from '../../sessao/SessaoProvider';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';

type TipoDaPessoa = PessoaDaTarefa['tipo'];

/** Os tipos de pessoa que quem está logado pode ligar à tarefa (a API confere o mesmo). */
export function useTiposDePessoa() {
  const { pode } = useSessao();
  return [
    ...(pode('ALUNO_LER') ? [{ valor: 'ALUNO' as const, rotulo: 'Aluno' }] : []),
    ...(pode('INSCRICAO_LER') ? [{ valor: 'INTERESSADO' as const, rotulo: 'Interessado' }] : []),
  ];
}

/** Aluno ativo ou interessado da tarefa, com a busca no servidor (30 por vez). Só monta com ao menos um tipo permitido. */
export function CampoDaPessoa({ pessoa, aoMudar }: { pessoa: PessoaDaTarefa | null; aoMudar: (pessoa: PessoaDaTarefa) => void }) {
  const tipos = useTiposDePessoa();
  const hoje = useHojeEmBrasilia();
  const [tipo, setTipo] = useState<TipoDaPessoa>((tipos.find((t) => t.valor === pessoa?.tipo) ?? tipos[0]).valor);
  const [busca, setBusca] = useState('');
  const termo = useAtrasado(busca.trim());
  const { dados: carregados, erro, carregando, recarregar } = useCarregar(`pessoa-da-tarefa:${tipo}:${termo}`, async () => {
    if (tipo === 'ALUNO') {
      const { itens, total } = await listarAlunos({ busca: termo });
      return { itens, total, detalhes: distincoesDaLista(itens, hoje) };
    }
    const { itens, total } = await listarInscricoes({ situacao: 'TODAS', meus: false, busca: termo, pagina: 0 });
    return { itens, total, detalhes: new Map(itens.map((i) => [i.id, i.whatsapp])) };
  });
  const dados = dadosEmDia(carregados, carregando);
  const doTipo = pessoa?.id && pessoa.tipo === tipo ? pessoa : null;
  const nome = tipo === 'ALUNO' ? 'Aluno' : 'Interessado';
  return (
    <>
      {tipos.length > 1 ? <Escolha<TipoDaPessoa> descricao="Tipo de pessoa" opcoes={tipos} valor={tipo} aoMudar={(t) => { setTipo(t); setBusca(''); }} /> : null}
      <EscolhaEmFolha<string | null> rotulo={nome} rotuloEmCima valor={doTipo?.id ?? null} rotuloDoValor={doTipo?.nome ?? `Escolher ${nome.toLowerCase()}`}
        opcoes={(dados?.itens ?? []).map((i) => ({ valor: i.id, rotulo: i.nome, detalhe: dados?.detalhes.get(i.id) }))}
        aoMudar={(id) => {
          const escolhida = dados?.itens.find((i) => i.id === id);
          if (escolhida) aoMudar({ tipo, id: escolhida.id, nome: escolhida.nome });
        }}
        busca={{ valor: busca, aoMudar: setBusca, rotulo: `Buscar ${nome.toLowerCase()}` }}
        carregando={carregando}
        textoVazio={erro ? '' : tipo === 'ALUNO' ? 'Nenhum aluno ativo com esse nome.' : 'Nenhum interessado com esse nome.'}
        rodape={erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} />
          : dados && dados.total > dados.itens.length ? <Texto variante="pequeno">{`${dados.itens.length} de ${dados.total}. Digite o nome para achar os outros.`}</Texto> : null} />
    </>
  );
}
