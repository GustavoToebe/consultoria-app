import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { ResponsavelEquipe } from '../../api/equipeTipos';
import type { InscricaoDetalhe, RetornoInscricao } from '../../api/inscricoesTipos';
import { alterarRetorno, concluirRetorno, marcarRetorno } from '../../api/rotas';
import { dataHoraParaTela, dataParaTela, SEM_DADO } from '../../dominio/formatos';
import { estaAberta, seloDoRetorno } from '../../dominio/inscricoes';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import type { Executar } from './executar';
import { FormularioDoRetorno } from './FormularioDoRetorno';
import { ProximoPasso } from './ProximoPasso';

/**
 * Retornos (próxima ação): o que fazer, quando e quem faz. Entra no resumo diário do responsável; atrasado em vermelho,
 * hoje em âmbar. Concluir guarda quem e quando e pergunta o próximo no mesmo lugar (`ProximoPasso`); reagendar muda data,
 * texto ou responsável.
 */
export function RetornosDaInscricao({ dados, podeAlterar, responsaveis, executar, ocupado }: {
  dados: InscricaoDetalhe;
  podeAlterar: boolean;
  responsaveis: readonly ResponsavelEquipe[];
  executar: Executar;
  ocupado: string | null;
}) {
  const hoje = useHojeEmBrasilia();
  const [editando, setEditando] = useState<RetornoInscricao | 'novo' | null>(null);
  const [verConcluidos, setVerConcluidos] = useState(false);
  // Concluídos agora, à espera de "marcar próximo" ou "dispensar": ficam no lugar deles até a escolha.
  const [aSeguir, setASeguir] = useState<readonly string[]>([]);
  const tirar = (id: string) => setASeguir((ids) => ids.filter((x) => x !== id));
  const pendentes = dados.retornos.filter((r) => !r.concluidoEm || aSeguir.includes(r.id)).sort((a, b) => a.data.localeCompare(b.data));
  const concluidos = dados.retornos.filter((r) => r.concluidoEm && !aSeguir.includes(r.id));
  const pode = podeAlterar && estaAberta(dados.situacao);
  return (
    <Cartao titulo="Retornos" nivel={3}
      aoLadoDoTitulo={<DicaDeTexto rotulo="Sobre os retornos" texto="No dia (ou atrasado), a pessoa aparece em Para fazer agora. Quem ligou os avisos de Interessados também recebe um resumo às 8h." />}>
      {pendentes.length === 0 && !editando ? <Texto variante="suave">Nenhum retorno marcado.</Texto> : null}
      {pendentes.map((r) => (editando !== 'novo' && editando?.id === r.id ? (
        <FormularioDoRetorno key={r.id} inicial={{ ...r, responsavelId: r.responsavelId ?? responsaveis.find((p) => p.id === dados.responsavelId)?.id ?? null }} rotuloSalvar="Salvar retorno" responsaveis={responsaveis} ocupado={ocupado === 'retorno'}
          aoCancelar={() => setEditando(null)}
          aoSalvar={(corpo) => executar('retorno', () => alterarRetorno(r.id, { ...corpo, versao: r.versao }), 'Retorno reagendado.', () => setEditando(null))} />
      ) : (
        <ItemDoRetorno key={r.id} retorno={r} hoje={hoje}>
          {pode && r.concluidoEm ? (
            <ProximoPasso anterior={r} responsaveis={responsaveis} ocupado={!!ocupado} aoDispensar={() => tirar(r.id)}
              aoMarcar={(corpo) => executar('retorno', () => marcarRetorno(dados.id, corpo), `Retorno marcado para ${dataParaTela(corpo.data)}.`, () => tirar(r.id))} />
          ) : pode ? (
            <LinhaDeAcoes>
              <Botao rotulo="Concluir" tipo="secundario" carregando={ocupado === `concluir:${r.id}`} desabilitado={!!ocupado}
                aoTocar={() => executar(`concluir:${r.id}`, () => concluirRetorno(r.id, r.versao), null, () => setASeguir((ids) => [...ids, r.id]))} />
              <Botao rotulo="Reagendar" tipo="secundario" aoTocar={() => setEditando(r)} />
            </LinhaDeAcoes>
          ) : null}
        </ItemDoRetorno>
      )))}
      {editando === 'novo' ? (
        <FormularioDoRetorno inicial={{ descricao: '', data: null, responsavelId: null }} rotuloSalvar="Marcar" responsaveis={responsaveis} ocupado={ocupado === 'retorno'}
          aoCancelar={() => setEditando(null)}
          aoSalvar={(corpo) => executar('retorno', () => marcarRetorno(dados.id, corpo), 'Retorno marcado.', () => setEditando(null))} />
      ) : null}
      {pode && editando === null ? (
        <LinhaDeAcoes><Botao rotulo="Marcar retorno" tipo="secundario" aoTocar={() => setEditando('novo')} /></LinhaDeAcoes>
      ) : null}
      {concluidos.length > 0 ? (
        <LinhaDeAcoes>
          <Botao rotulo={verConcluidos ? 'Esconder concluídos' : `Ver concluídos (${concluidos.length})`} tipo="fantasma"
            aoTocar={() => setVerConcluidos(!verConcluidos)} />
        </LinhaDeAcoes>
      ) : null}
      {verConcluidos ? concluidos.map((r) => (
        <ItemDoRetorno key={r.id} retorno={r} hoje={hoje}>
          <Texto variante="pequeno">Concluído por {r.concluidoPorNome ?? SEM_DADO} em {dataHoraParaTela(r.concluidoEm)}.</Texto>
        </ItemDoRetorno>
      )) : null}
    </Cartao>
  );
}

function ItemDoRetorno({ retorno, hoje, children }: { retorno: RetornoInscricao; hoje: string; children?: ReactNode }) {
  const { cores } = useTema();
  const selo = retorno.concluidoEm ? null : seloDoRetorno(retorno.data, hoje);
  return (
    <View style={[estilos.item, { borderColor: cores.borda, backgroundColor: cores.superficie2 }]}>
      <View style={estilos.linha}>
        <Texto variante="bloco" numerico>{dataParaTela(retorno.data)}</Texto>
        {selo ? <Selo texto={selo.texto} tipo={selo.tipo} /> : null}
        {retorno.concluidoEm ? <Selo texto="Concluído" tipo="sucesso" /> : null}
      </View>
      <Texto>{retorno.descricao}</Texto>
      <Texto variante="pequeno">{retorno.responsavelNome ?? (retorno.responsavelId ? 'Membro inativo' : 'Sem responsável')}</Texto>
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  item: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.5) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
});
