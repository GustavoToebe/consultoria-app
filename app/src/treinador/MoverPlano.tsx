import { useState } from 'react';

import { moverPlano } from '../api/rotas';
import type { PastaResumo, PlanoResumo, TipoPlano } from '../api/tipos';
import { situacaoDaPasta, tituloDaFolhaDaPasta } from '../dominio/folhaDaPasta';
import { confirmacaoDeMover, conteudoDaPasta, pastasDeDestino, type ListasDePlanos } from '../dominio/moverPlano';
import { periodoCurto } from '../dominio/periodoCurto';
import { Botao } from '../ui/Botao';
import { EscolhaEmCartoes } from '../ui/EscolhaEmCartoes';
import { Alerta, MensagemErro, Vazio } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';

/**
 * "Mover para outra pasta" (menu ⋯ do plano): escolher a pasta aberta de destino (com o que cada uma já tem e o selo
 * "Vigente") e confirmar no painel, que mostra o período que o plano passa a ter. Regras em `dominio/moverPlano`.
 */
export function MoverPlano({ tipo, plano, origem, pastas, vigenteId, listas, hoje, aoFechar, aoMover, aoFalhar }: {
  tipo: TipoPlano; plano: PlanoResumo; origem: PastaResumo; pastas: readonly PastaResumo[]; vigenteId: string | null;
  listas: ListasDePlanos; hoje: string;
  aoFechar: () => void;
  aoMover: (destino: PastaResumo, origemVazia: boolean) => void;
  /** A API recusou (destino arquivado ou finalizado, plano mudado em outra aba): as listas buscam de novo. */
  aoFalhar: () => void;
}) {
  const destinos = pastasDeDestino(pastas, origem.id);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  // Destino que sumiu na recarga deixa de estar escolhido.
  const destino = destinos.find((p) => p.id === escolhida) ?? null;
  const texto = destino ? confirmacaoDeMover(tipo, plano, destino, listas, hoje, origem) : null;

  const mover = () => {
    if (!destino) return;
    setEnviando(true);
    setErro(null);
    moverPlano(tipo, plano.id, destino, plano.versao).then(
      (r) => aoMover(destino, r.origemVazia),
      (e: unknown) => {
        setEnviando(false);
        setConfirmando(false);
        setErro(e);
        aoFalhar();
      },
    );
  };

  return (
    <Folha visivel titulo={`Mover “${plano.titulo}”`} aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          {destinos.length ? <Botao rotulo="Mover plano" desabilitado={!destino} motivo="Escolha a pasta de destino." aoTocar={() => setConfirmando(true)} /> : null}
        </>
      }>
      {destinos.length ? (
        <EscolhaEmCartoes rotulo="Pasta de destino" valor={destino?.id ?? null} aoMudar={setEscolhida}
          opcoes={destinos.map((p) => ({
            valor: p.id,
            titulo: p.titulo,
            descricao: [periodoCurto(p, hoje) ?? 'Sem período', conteudoDaPasta(p.id, listas)].filter(Boolean).join(' · '),
            ...(situacaoDaPasta(p, pastas, p.id === vigenteId, hoje)?.texto === 'Vigente' ? { selo: 'Vigente', seloTipo: 'sucesso' as const } : {}),
          }))} />
      ) : (
        <Vazio titulo="Nenhuma outra pasta aberta" texto="Crie uma pasta nova ou reabra uma finalizada para mover o plano." />
      )}
      {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
      <PainelConfirmacao visivel={confirmando && !!destino}
        titulo={destino ? `Mover para a ${tituloDaFolhaDaPasta(destino, hoje).replace(/^Pasta/, 'pasta')}?` : ''}
        mensagem={texto?.mensagem} rotuloConfirmar="Mover" carregando={enviando}
        aoCancelar={() => setConfirmando(false)} aoConfirmar={mover}>
        {texto?.aviso ? <Alerta tom="atencao" texto={texto.aviso} /> : null}
      </PainelConfirmacao>
    </Folha>
  );
}
