import { useState } from 'react';

import type { Encerramento, InscricaoResumo, MotivoEncerramento } from '../../api/inscricoesTipos';
import { encerrarInscricoes, responsavelDasInscricoes } from '../../api/rotas';
import { ENCERRAMENTOS, LIMITES_INSCRICAO, OPCOES_MOTIVO } from '../../dominio/inscricoes';
import { MAXIMO_NO_LOTE, textoDaSelecaoDeInscricoes } from '../../dominio/loteDeInteressados';
import { useAviso } from '../../ui/Aviso';
import { BarraDeLote } from '../../ui/BarraDeLote';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { textoDoErro } from '../../ui/erros';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';

const SEM_RESPONSAVEL = '';

/**
 * Modo "Selecionar" da Lista: os marcados, a barra de ações e as duas confirmações (trocar responsável e encerrar). A
 * `chave` é a da lista (nula = fora dela): mudou, a marcação cai. O `rodape` vai depois da `Tela`, no mesmo contêiner.
 */
export function useLoteDeInteressados({ chave, daPagina, responsaveis, aoMudar }: {
  chave: string | null;
  daPagina: readonly InscricaoResumo[];
  responsaveis: readonly { id: string; nome: string }[];
  aoMudar: () => void;
}) {
  const { avisar } = useAviso();
  const [ligado, setLigado] = useState(false);
  const [marcacao, setMarcacao] = useState<{ chave: string | null; ids: ReadonlySet<string> }>({ chave, ids: new Set() });
  const [painel, setPainel] = useState<'responsavel' | 'encerrar' | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [responsavel, setResponsavel] = useState<string | null>(null);
  const [situacao, setSituacao] = useState<Encerramento>('RECUSADA');
  const [motivo, setMotivo] = useState<MotivoEncerramento | null>(null);
  const [detalhe, setDetalhe] = useState('');
  const selecionando = ligado && chave !== null;
  const marcados: ReadonlySet<string> = marcacao.chave === chave ? marcacao.ids : new Set();
  const marcar = (ids: ReadonlySet<string>) => setMarcacao({ chave, ids });
  const sair = () => { setLigado(false); marcar(new Set()); };
  const alternar = (id: string) => {
    // Filtro novo carregando: a lista à vista é a do anterior; nada se marca nela.
    if (!daPagina.some((i) => i.id === id)) return;
    const novo = new Set(marcados);
    if (!novo.delete(id)) novo.add(id);
    marcar(novo);
  };
  const abrir = (qual: 'responsavel' | 'encerrar') => {
    setResponsavel(null); setSituacao('RECUSADA'); setMotivo(null); setDetalhe(''); setPainel(qual);
  };
  // Tudo ou nada na API: na falha nada mudou, a marcação fica e a lista recarrega (alguém pode ter mexido).
  const aplicar = (pedido: Promise<{ alteradas: number }>, feito: (n: number) => string) => {
    setSalvando(true);
    pedido.then(
      (r) => { setPainel(null); sair(); avisar(feito(r.alteradas), 'sucesso'); },
      (e: unknown) => { setPainel(null); avisar(textoDoErro(e), 'perigo'); },
    ).finally(() => { setSalvando(false); aoMudar(); });
  };
  const n = marcados.size;
  const motivoDoBloqueio = n === 0 ? 'Marque ao menos uma inscrição.' : n > MAXIMO_NO_LOTE ? `No máximo ${MAXIMO_NO_LOTE} por vez.` : undefined;

  const rodape = selecionando ? (
    <>
      <BarraDeLote texto={textoDaSelecaoDeInscricoes(n)}>
        <Botao rotulo="Selecionar página" tipo="secundario" desabilitado={daPagina.length === 0}
          aoTocar={() => marcar(new Set([...marcados, ...daPagina.map((i) => i.id)]))} />
        {n > 0 ? <Botao rotulo="Limpar marcação" tipo="fantasma" aoTocar={() => marcar(new Set())} /> : null}
        <Botao rotulo="Encerrar selecionadas" tipo="perigo" desabilitado={!!motivoDoBloqueio} motivo={motivoDoBloqueio} aoTocar={() => abrir('encerrar')} />
        <Botao rotulo="Trocar responsável" desabilitado={!!motivoDoBloqueio} motivo={motivoDoBloqueio} aoTocar={() => abrir('responsavel')} />
      </BarraDeLote>
      <PainelConfirmacao visivel={painel === 'responsavel'} titulo="Trocar responsável?" mensagem={`${textoDaSelecaoDeInscricoes(n)}.`}
        rotuloConfirmar="Trocar" carregando={salvando} desabilitado={responsavel === null} motivo="Escolha o responsável."
        aoCancelar={() => setPainel(null)}
        aoConfirmar={() => aplicar(responsavelDasInscricoes([...marcados], responsavel || null),
          (total) => total === 0 ? 'Nada mudou: já era o responsável.' : `Responsável trocado em ${total} ${total === 1 ? 'inscrição' : 'inscrições'}.`)}>
        <Escolha rotulo="Responsável" valor={responsavel} aoMudar={setResponsavel}
          opcoes={[{ valor: SEM_RESPONSAVEL, rotulo: 'Sem responsável' }, ...responsaveis.map((r) => ({ valor: r.id, rotulo: r.nome }))]} />
      </PainelConfirmacao>
      <PainelConfirmacao visivel={painel === 'encerrar'} titulo="Encerrar as selecionadas?" perigo
        mensagem={`${textoDaSelecaoDeInscricoes(n)}. Saem da fila de atendimento com o mesmo motivo; recusadas e desistentes sem atividade são apagadas depois de 180 dias.`}
        rotuloConfirmar={situacao === 'RECUSADA' ? 'Recusar' : 'Registrar desistência'} carregando={salvando}
        desabilitado={!motivo} motivo="Escolha o motivo." aoCancelar={() => setPainel(null)}
        aoConfirmar={() => {
          if (!motivo) return;
          aplicar(encerrarInscricoes([...marcados], { situacao, motivo, detalhe: detalhe.trim() || null }),
            (total) => `${total} ${total === 1 ? 'inscrição encerrada' : 'inscrições encerradas'}.`);
        }}>
        <Escolha rotulo="Como encerrar" opcoes={ENCERRAMENTOS} valor={situacao} aoMudar={setSituacao} />
        <Escolha rotulo="Motivo" opcoes={OPCOES_MOTIVO} valor={motivo} aoMudar={setMotivo} />
        <Campo rotulo="Detalhe (opcional)" valor={detalhe} aoMudar={setDetalhe} maxLength={LIMITES_INSCRICAO.motivoDetalhe} linhas={2} />
      </PainelConfirmacao>
    </>
  ) : null;

  return { selecionando, marcados, alternar, alternarModo: () => (ligado ? sair() : setLigado(true)), rodape };
}
