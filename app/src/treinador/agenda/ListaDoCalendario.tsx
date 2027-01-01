import { ClipboardCheck } from 'lucide-react-native';
import { type ReactElement, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AtualizacaoDaLista } from '../../api/tipos';
import { rotuloDoDia } from '../../dominio/agenda';
import { agruparPorDia, type DiaDoCalendario, type ItemDoCalendario } from '../../dominio/agendaCalendario';
import { horarioDoItemDoCalendario } from '../../dominio/agendaDoInicio';
import { nomeDoCompromisso, resumoDoDia, textoDaOcorrencia } from '../../dominio/agendaPresencial';
import { estadoDoItem } from '../../dominio/agendaPorDia';
import { caminhoAtualizacaoTreinador } from '../../dominio/atualizacao';
import { dataSemAnoCorrente } from '../../dominio/datasRelativas';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CabecalhoDeGrupo } from '../../ui/CabecalhoDeGrupo';
import { Cartao } from '../../ui/Cartao';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { Texto } from '../../ui/Texto';
import { IconeDoGoogle } from '../googleAgenda/PecasDoGoogle';
import { type AoAbrirItem, IconeDoTipo, MarcaDoTipo, nomeDoTipo, rotuloDoItem, seloDaAtualizacaoNaAgenda, seloDoCompromissoComIcone, seloDoItem, useCorDaAgenda } from './itemDaAgenda';

interface Props {
  itens: readonly ItemDoCalendario[];
  de: string;
  ate: string;
  hoje: string;
  /** Só do grupo "Sem data", que é link ("Só os meus" vai junto para a lista de atualizações). */
  meus?: boolean;
  /** Nome de cada agenda pessoal pelo id (os metadados do evento dizem de qual agenda ele é). */
  nomesDasAgendas: ReadonlyMap<string, string>;
  /** Atualizações sem data, no grupo "Sem data" (só quando o período inclui hoje, como antes). */
  semData?: readonly AtualizacaoDaLista[];
  aoAbrir: AoAbrirItem;
  /** Chave do item aberto na folha: a linha dele fica marcada (seleção neutra). */
  escolhido?: string | null;
  /** Lista contínua: só os dias com algo, e hoje sempre (é onde a pessoa está). */
  soComItens?: boolean;
}

/** "Hoje, 19/10", "Amanhã, 20/10", "Quarta-feira, 21/10". */
export const tituloDoDia = (data: string, hoje: string) => `${rotuloDoDia(data, hoje)}, ${dataSemAnoCorrente(data, hoje)}`;

/**
 * Dia e Semana no celular (e o dia escolhido no Mês compacto): um cartão por dia com compromisso, com a faixa do dia e o
 * resumo; o dia vazio é uma linha compacta com divisória ("Quinta-feira, 12/11 · Nada marcado"), para a semana caber na
 * tela sem esconder nenhuma data. Cada linha começa com o ícone do tipo num pedaço do bloco da grade (`MarcaDoTipo`); o
 * título começa pelo horário e o status vai num selo escrito, depois. Todo item abre o balão (22/12).
 */
export function ListaDoCalendario({ itens, de, ate, hoje, meus = false, nomesDasAgendas, semData = [], aoAbrir, escolhido = null, soComItens = false }: Props) {
  const { cores } = useTema();
  const todos = agruparPorDia(itens, de, ate);
  const dias = soComItens ? todos.filter((d) => d.itens.length > 0 || d.data === hoje) : todos;
  const comSemData = semData.length > 0 && de <= hoje && hoje <= ate;
  return (
    <View>
      {dias.map((dia) => {
        if (!dia.itens.length) return (
          <View key={dia.data} style={[estilos.diaVazio, { borderBottomColor: cores.divisor }]}>
            <Texto variante="bloco">{tituloDoDia(dia.data, hoje)}</Texto>
            <Texto variante="suave" aria-hidden>·</Texto>
            <Texto variante="suave">{resumoDoDia(0, 0)}</Texto>
          </View>
        );
        return <CartaoDoDia key={dia.data} dia={dia} hoje={hoje} nomesDasAgendas={nomesDasAgendas} aoAbrir={aoAbrir} escolhido={escolhido} />;
      })}
      {comSemData ? <View style={estilos.noMeio}><CartaoSemData semData={semData} meus={meus} /></View> : null}
    </View>
  );
}

/** Um dia com itens: a faixa com a data e o resumo, e uma linha por item. */
export function CartaoDoDia({ dia, hoje, nomesDasAgendas, aoAbrir, escolhido = null }: { dia: DiaDoCalendario } & Pick<Props, 'hoje' | 'nomesDasAgendas' | 'aoAbrir' | 'escolhido'>) {
  const conta = (origem: ItemDoCalendario['origem']) => dia.itens.filter((i) => i.origem === origem).length;
  return (
    <Cartao style={estilos.noMeio}
      cabecalho={<CabecalhoDeGrupo titulo={tituloDoDia(dia.data, hoje)} resumo={resumoDoDia(conta('COMPROMISSO'), conta('ATUALIZACAO'), conta('EVENTO'), conta('RETORNO_INTERESSADO'), conta('GOOGLE'))} />}>
      <ListaDeLinhas>
        {dia.itens.map((item) => <Linha key={`${item.chave}@${dia.data}`} item={item} dia={dia.data} hoje={hoje}
          nomesDasAgendas={nomesDasAgendas} aoAbrir={aoAbrir} escolhido={item.chave === escolhido} />)}
      </ListaDeLinhas>
    </Cartao>
  );
}

/** As atualizações sem data (pasta sem fim), num cartão à parte: na lista, na grade e no mês, quando o período inclui hoje. */
export function CartaoSemData({ semData, meus }: { semData: readonly AtualizacaoDaLista[]; meus: boolean }) {
  const corDe = useCorDaAgenda();
  return (
    <Cartao cabecalho={<CabecalhoDeGrupo titulo="Sem data" resumo={resumoDoDia(0, semData.length)} />}>
      <ListaDeLinhas>
        {semData.map((a) => {
          const nome = a.nomeAluno ?? 'Aluno';
          return <LinhaDaLista key={`a:${a.pastaId ?? a.alunoId}`} titulo={nome} metadados="Atualização"
            inicio={<MarcaDoTipo cor="ARDOSIA"><ClipboardCheck size={16} color={corDe('ARDOSIA')} strokeWidth={2.25} /></MarcaDoTipo>}
            href={caminhoAtualizacaoTreinador(a, { situacao: 'PROXIMAS', meus })} rotulo={`Abrir atualização de ${nome}, sem data`} />;
        })}
      </ListaDeLinhas>
    </Cartao>
  );
}

function Linha({ item, dia, hoje, nomesDasAgendas, aoAbrir, escolhido }: {
  item: ItemDoCalendario; dia: string; hoje: string; nomesDasAgendas: ReadonlyMap<string, string>; aoAbrir: AoAbrirItem;
  escolhido: boolean;
}) {
  const f = item.fonte;
  const corDe = useCorDaAgenda();
  const { cores } = useTema();
  // No PC o balão se ancora na linha inteira (abre embaixo dela), tocando no texto ou no "Abrir".
  const caixa = useRef<View>(null);
  const abrir = () => aoAbrir(item, caixa.current as unknown as HTMLElement | null);
  const naCaixa = (linha: ReactElement) => <View ref={caixa} collapsable={false}>{linha}</View>;
  // O estado muda o tom da marca, sempre junto do selo escrito (nunca só na cor).
  const marcador = <View style={estilos.marcador}>
    <MarcaDoTipo cor={item.cor} estado={estadoDoItem(item)}><IconeDoTipo item={item} cor={corDe(item.cor)} /></MarcaDoTipo>
    {item.google ? <IconeDoGoogle size={14} color={cores.textoSuave} /> : null}
  </View>;
  if (f.origem === 'ATUALIZACAO') {
    const selo = seloDaAtualizacaoNaAgenda(f.atualizacao, hoje);
    // O dia já está no título do cartão: o selo só entra quando diz algo a mais (adiada, atrasada).
    return naCaixa(<LinhaDaLista titulo={item.titulo} metadados="Atualização" inicio={marcador}
      selos={selo ? [{ texto: selo.curto, tipo: selo.tipo, Icone: selo.Icone }] : undefined}
      marcado={escolhido} aoTocarTextos={abrir}
      acoes={<Botao rotulo="Abrir" tipo="secundario" rotuloAcessivel={`Abrir atualização de ${item.titulo}, ${tituloDoDia(dia, hoje)}${selo ? `, ${selo.curto}` : ''}`}
        aoTocar={abrir} />} />);
  }
  if (f.origem === 'COMPROMISSO') {
    const c = f.compromisso;
    // Horário e quem antes; embaixo o que é (o tipo), o local e o responsável.
    const meta = [nomeDoCompromisso(c), c.local, c.responsavelNome ? `com ${c.responsavelNome}` : null, textoDaOcorrencia(c)].filter((p): p is string => !!p);
    return naCaixa(<LinhaDaLista titulo={`${horarioDoItemDoCalendario(item)} · ${item.titulo}`} metadados={meta.join(' · ')} selos={[seloDoCompromissoComIcone(c)]}
      inicio={marcador} marcado={escolhido} riscado={item.cancelado}
      aoTocarTextos={abrir}
      acoes={<Botao rotulo="Abrir" tipo="secundario" rotuloAcessivel={rotuloDoItem(item, hoje)} aoTocar={abrir} />} />);
  }
  if (f.origem === 'RETORNO_INTERESSADO') {
    const selo = seloDoItem(item, hoje);
    const meta = ['Interessado', f.retorno.descricao, f.retorno.responsavelNome ? `com ${f.retorno.responsavelNome}` : null].filter((p): p is string => !!p);
    return naCaixa(<LinhaDaLista titulo={item.titulo} metadados={meta.join(' · ')} inicio={marcador} selos={selo ? [selo] : undefined} marcado={escolhido}
      aoTocarTextos={abrir}
      acoes={<Botao rotulo="Abrir" tipo="secundario" rotuloAcessivel={rotuloDoItem(item, hoje)} aoTocar={abrir} />} />);
  }
  if (f.origem === 'EXTRA') {
    return naCaixa(<LinhaDaLista titulo={item.titulo} metadados={nomeDoTipo(item)} inicio={marcador} marcado={escolhido}
      aoTocarTextos={abrir}
      acoes={<Botao rotulo="Abrir" tipo="secundario" rotuloAcessivel={rotuloDoItem(item, hoje)} aoTocar={abrir} />} />);
  }
  if (f.origem === 'GOOGLE') {
    return naCaixa(<LinhaDaLista titulo={`${horarioDoItemDoCalendario(item)} · ${item.titulo}`} metadados={`Do Google, só leitura · ${f.evento.agenda}`} inicio={marcador} marcado={escolhido}
      aoTocarTextos={abrir}
      acoes={<Botao rotulo="Abrir" tipo="secundario" rotuloAcessivel={rotuloDoItem(item, hoje)} aoTocar={abrir} />} />);
  }
  const o = f.ocorrencia;
  const partes = ['Evento', o.local, nomesDasAgendas.get(o.agendaId)].filter((p): p is string => !!p);
  return naCaixa(<LinhaDaLista titulo={`${horarioDoItemDoCalendario(item)} · ${item.titulo}`} metadados={partes.join(' · ')} inicio={marcador} marcado={escolhido}
    aoTocarTextos={abrir}
    acoes={<Botao rotulo="Abrir" tipo="secundario" rotuloAcessivel={rotuloDoItem(item, hoje)} aoTocar={abrir} />} />);
}

const estilos = StyleSheet.create({
  marcador: { alignItems: 'center', gap: espaco(0.5) },
  // A lista não tem `gap`: o cartão leva o respiro dele e o dia vazio fica compacto, colado na divisória do vizinho.
  noMeio: { marginVertical: espaco(1.5) },
  // Dia sem nada: uma linha só, com a divisória embaixo, no lugar do cartão (o cartão fica para o dia com compromisso).
  diaVazio: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(1), paddingHorizontal: espaco(2), paddingVertical: espaco(1.5), borderBottomWidth: 1 },
});
