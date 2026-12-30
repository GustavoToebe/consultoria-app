import { ChevronLeft, ChevronRight, CircleAlert, CircleCheck } from 'lucide-react-native';
import { Platform, StyleSheet, View } from 'react-native';

import type { AgendaPessoal } from '../../api/agendaTipos';
import { listarCompromissos, listarEventos } from '../../api/rotas';
import { type FaixaDaGrade, faixaDoItem, faixaMovida, itensNoHorario } from '../../dominio/agendaArraste';
import { itemDeCompromisso, itemDeEvento, type ItemDoCalendario } from '../../dominio/agendaCalendario';
import { diaDaLinha, situacaoDoHorario } from '../../dominio/agendaLinhas';
import { somarDias } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { GradeDeHorarios } from './GradeDeHorarios';

const LARGURA_DO_DIA = 352;
/** O que a coluna pede; numa janela baixa ela encolhe com o corpo da Folha. */
const ALTURA_DO_DIA = 480;
const NADA: readonly ItemDoCalendario[] = [];
const semAcao = () => undefined;

interface Props {
  /** AAAA-MM-DD; vazia enquanto a data digitada não vale. */
  data: string;
  hoje: string;
  /** De quem é o dia: o responsável do compromisso ou a própria pessoa; sem `id`, ninguém foi escolhido. */
  pessoa: { id: string; nome: string; ehVoce: boolean };
  /** O que está sendo criado ou editado, no horário do formulário; `null` com o horário incompleto ou o dia inteiro. */
  novo: ItemDoCalendario | null;
  diaInteiro: boolean;
  /** Ao editar, a chave do item gravado: o do formulário entra no lugar dele. */
  gravado: string | null;
  agendas: readonly AgendaPessoal[];
  /** Motivo de a data não mudar (escopo da série). */
  dataTravada: string | null;
  aoMudarData: (data: string) => void;
  aoMudarFaixa: (faixa: FaixaDaGrade) => void;
}

/**
 * O dia da pessoa, à direita da janela grande da Agenda (29/12): os itens daquele dia e o do formulário marcado entre eles.
 * Arrastar o item muda o horário, a borda muda a duração, e o clique ou o arraste num horário vazio leva o item para lá (pelo
 * teclado, os campos do topo). Mostra só o que quem está criando já vê na Agenda: os compromissos do responsável e, no próprio
 * dia, também os eventos pessoais. É só para olhar: os outros itens não abrem.
 */
export function DiaDaPessoa({ data, hoje, pessoa, novo, diaInteiro, gravado, agendas, dataTravada, aoMudarData, aoMudarFaixa }: Props) {
  const { cores } = useTema();
  const chave = data && pessoa.id ? `dia-da-pessoa:${pessoa.id}:${data}` : null;
  const dia = useCarregar(chave, async () => {
    const [compromissos, eventos] = await Promise.all([
      listarCompromissos({ de: data, ate: data, responsavel: pessoa.id }), pessoa.ehVoce ? listarEventos({ de: data, ate: data }) : [],
    ]);
    return { compromissos, eventos };
  });
  // O dia anterior continua na memória enquanto o novo carrega: aqui ele enganaria.
  const lido = chave && !dia.dadosDeOutraChave ? dia.dados : undefined;
  const itens = lido ? [...lido.compromissos.map(itemDeCompromisso), ...lido.eventos.map((e) => itemDeEvento(e, agendas))]
    .filter((i) => i.chave !== gravado && !i.cancelado) : NADA;
  const doDiaInteiro = itens.filter((i) => i.diaInteiro);
  const faixa = novo ? faixaDoItem(novo) : null;
  const situacao = situacaoDoHorario({
    comData: !!data, comPessoa: !!pessoa.id, lido: !!lido, diaInteiro, faixa, cruza: faixa ? itensNoHorario(itens, null, faixa) : [], ehVoce: pessoa.ehVoce, arrasta: Platform.OS === 'web',
  });
  const Icone = situacao?.tom === 'livre' ? CircleCheck : situacao?.tom === 'ocupado' ? CircleAlert : null;
  const titulo = data ? diaDaLinha(data, hoje) : 'Dia';
  return (
    <View role="region" aria-label={pessoa.ehVoce ? 'Seu dia' : `Dia de ${pessoa.nome || 'quem atende'}`} testID="dia-da-pessoa" style={[estilos.coluna, { borderLeftColor: cores.divisor }]}>
      <View style={estilos.altura} />
      <View style={estilos.dentro}>
        <View style={estilos.linha}>
          <View style={estilos.cresce}>
            <Texto nivel={3} style={estilos.titulo}>{titulo}</Texto>
            {pessoa.ehVoce || !pessoa.nome ? null : <Texto variante="pequeno" numberOfLines={1}>Agenda de {pessoa.nome}</Texto>}
          </View>
          {data ? <>
            <IconeBotao Icone={ChevronLeft} rotulo="Dia anterior" aoTocar={() => aoMudarData(somarDias(data, -1))} desabilitado={!!dataTravada} motivo={dataTravada ?? undefined} />
            <IconeBotao Icone={ChevronRight} rotulo="Próximo dia" aoTocar={() => aoMudarData(somarDias(data, 1))} desabilitado={!!dataTravada} motivo={dataTravada ?? undefined} />
          </> : null}
        </View>
        {doDiaInteiro.length ? <Texto variante="pequeno" numberOfLines={2}>Dia inteiro: {doDiaInteiro.map((i) => i.titulo).join(', ')}</Texto> : null}
        {dia.erro ? <MensagemErro texto={`O dia não carregou. ${textoDoErro(dia.erro)}`} erro={dia.erro} tentarDeNovo={dia.recarregar} /> : null}
        {data ? <GradeDeHorarios enxuta dias={[data]} itens={novo ? [...itens, novo] : itens} hoje={hoje} chaveDoPeriodo={data} escolhido={novo?.chave} revelar={faixa}
          diaTodoAberto={false} aoAbrirDiaTodo={semAcao} aoVerDia={semAcao}
          aoCriarNaFaixa={(nova, _ancora, clique) => aoMudarFaixa(clique && faixa ? faixaMovida(faixa, nova.data, nova.inicio - faixa.inicio) : nova)}
          aoMudarHorario={(_item, nova) => aoMudarFaixa(nova)} /> : null}
        <View accessibilityLiveRegion="polite" aria-live="polite" style={dia.erro ? null : estilos.rodape}>
          {situacao && !dia.erro ? <>
            {Icone ? <Icone size={16} color={situacao.tom === 'livre' ? cores.sucesso : cores.atencao} aria-hidden /> : null}
            <Texto variante="pequeno" style={estilos.cresce}>{situacao.texto}</Texto>
          </> : null}
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { width: LARGURA_DO_DIA, flexShrink: 0, borderLeftWidth: 1, overflow: 'hidden' },
  // Só dá a altura pedida: o conteúdo ocupa a coluna como ela ficou.
  altura: { height: ALTURA_DO_DIA },
  dentro: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, padding: espaco(2), gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center' },
  cresce: { flex: 1, minWidth: 0 },
  titulo: { fontFamily: fontes.semi },
  rodape: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: espaco(4) },
});
