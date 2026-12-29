import { CircleHelp, Filter, ListChecks } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Destaques } from '../../api/inscricoesTipos';
import { escolherDestaques } from '../../api/rotas';
import { alternarDestaque, MAXIMO_DE_DESTAQUES, perguntasParaEscolher } from '../../dominio/destaquesDaInscricao';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';

const COMO_FUNCIONA = ['A resposta aparece na linha da Lista e no cartão do Kanban.', 'Vira filtro em Interessados.', 'Só perguntas de escolha única e de sim ou não.'] as const;

/** Até três perguntas do formulário em destaque. Grava a lista inteira, separada da configuração do link. */
export function FolhaDosDestaques({ destaques, aoFechar, aoGravar }: { destaques: Destaques; aoFechar: () => void; aoGravar: (d: Destaques) => void }) {
  const { avisar } = useAviso();
  const gravados = destaques.escolhidas.map((p) => p.perguntaId);
  const [ids, setIds] = useState<readonly string[]>(gravados);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const perguntas = perguntasParaEscolher(destaques);
  const cheio = ids.length >= MAXIMO_DE_DESTAQUES;
  const mudou = ids.join() !== gravados.join();
  const salvar = () => {
    setSalvando(true);
    setErro(null);
    escolherDestaques([...ids]).then((d) => {
      avisar(d.escolhidas.length ? 'Perguntas em destaque salvas.' : 'Nenhuma pergunta em destaque.', 'sucesso');
      aoGravar(d);
      aoFechar();
    }, (e: unknown) => { setErro(e); setSalvando(false); });
  };
  return (
    <Folha visivel titulo="Perguntas em destaque" aoFechar={aoFechar} statusDoRodape={erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : undefined}
      rodape={perguntas.length ? (
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo="Salvar destaques" aoTocar={salvar} carregando={salvando} desabilitado={!mudou} motivo="Nada mudou." />
        </>
      ) : undefined}>
      {perguntas.length === 0 ? (
        <Vazio titulo="Nenhuma pergunta para destacar" texto="Inclua no formulário de inscrição uma pergunta de escolha única ou de sim ou não e publique." />
      ) : (
        <View style={estilos.corpo}>
          <ListaComIcones itens={comIcones(COMO_FUNCIONA, [ListChecks, Filter, CircleHelp])} />
          <View role="group" aria-label={`Perguntas, até ${MAXIMO_DE_DESTAQUES}`} style={estilos.perguntas}>
            <Texto variante="rotulo">Escolha até {MAXIMO_DE_DESTAQUES} ({ids.length} de {MAXIMO_DE_DESTAQUES})</Texto>
            {perguntas.map((p) => {
              const marcada = ids.includes(p.perguntaId);
              return (
                <CaixaSelecao key={p.perguntaId} rotulo={p.rotulo ?? 'Pergunta que saiu do formulário'} marcado={marcada} desabilitado={cheio && !marcada}
                  ajuda={cheio && !marcada ? 'Desmarque outra para escolher esta.' : p.noFormulario ? p.opcoes.map((o) => o.rotulo).join(' · ') : 'Saiu do formulário: vale para quem já respondeu.'}
                  aoMudar={() => setIds(alternarDestaque(ids, p.perguntaId))} />
              );
            })}
          </View>
        </View>
      )}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2.5) },
  perguntas: { gap: espaco(1) },
});
