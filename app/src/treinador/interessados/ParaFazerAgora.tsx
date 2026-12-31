import { BadgeCheck, CalendarClock, CalendarX2, CircleCheck, Hourglass, Inbox, RotateCcw, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { AcaoParaFazer, ItemParaFazer, MotivoParaFazer } from '../../api/inscricoesTipos';
import { paraFazerAgora } from '../../api/rotas';
import { ACAO_PARA_FAZER, detalheDoParaFazer, seloDoParaFazer } from '../../dominio/atendimentoDoDia';
import { linkDoWhatsApp } from '../../dominio/inscricoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { pedidoDeContato } from './ComoFoi';
import type { PedidoDaFolha } from './FolhaDaInscricao';
import { useAbrirWhatsApp } from './useAbrirWhatsApp';

const NO_CARTAO = 5;
/** O máximo de uma página da API. */
const TODOS = 100;

const ICONES: Record<MotivoParaFazer, LucideIcon> = {
  PAGOU_FALTA_APROVAR: BadgeCheck, RETORNO_ATRASADO: CalendarX2, NOVA_SEM_CONTATO: Inbox, RETORNO_HOJE: CalendarClock,
  CHAMAR_DE_NOVO: RotateCcw, PARADA_SEM_RETORNO: Hourglass,
};
const OPCOES = [{ valor: 'equipe', rotulo: 'Toda a equipe' }, { valor: 'meus', rotulo: 'Meus' }] as const;

/**
 * "Para fazer agora": uma fila só, uma linha por pessoa, do motivo mais urgente ao menos (a ordem vem da API), com uma ação
 * por linha. Tocar no nome abre a inscrição. Mostra cinco e "Ver todos (n)". O filtro é só da fila: não muda a Lista nem o
 * endereço (começa em Meus quando a tela abriu assim).
 */
export function ParaFazerAgora({ meus, rodada, aoAbrir }: {
  /** Como a fila começa, enquanto a pessoa não escolher aqui. */
  meus: boolean;
  /** Muda depois de qualquer alteração na tela. */
  rodada: number;
  aoAbrir: (id: string, pedido?: PedidoDaFolha) => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { pode } = useSessao();
  const { cores } = useTema();
  const abrirWhatsApp = useAbrirWhatsApp();
  const [escolha, setEscolha] = useState<(typeof OPCOES)[number]['valor'] | null>(null);
  const [todos, setTodos] = useState(false);
  const soMeus = escolha ? escolha === 'meus' : meus;
  const fila = useCarregar(`para-fazer|${soMeus}|${todos}|${rodada}`, () => paraFazerAgora(soMeus, todos ? TODOS : NO_CARTAO));
  const dados = fila.dados;
  const itens = dados?.itens.slice(0, todos ? TODOS : NO_CARTAO) ?? [];

  const podeFazer = (acao: AcaoParaFazer) =>
    acao === 'ABRIR_WHATSAPP' || (pode('INSCRICAO_ALTERAR') && (acao !== 'APROVAR' || pode('ALUNO_ALTERAR')));
  const fazer = (i: ItemParaFazer) => {
    switch (i.acao) {
      case 'APROVAR': return aoAbrir(i.inscricaoId, { tipo: 'aprovar' });
      case 'ABRIR_WHATSAPP': return abrirWhatsApp({ id: i.inscricaoId, whatsapp: i.whatsapp, situacao: i.situacao }, () => aoAbrir(i.inscricaoId, pedidoDeContato('como_foi')));
      case 'MARCAR_RETORNO': return aoAbrir(i.inscricaoId, pedidoDeContato('marcar_retorno'));
      case 'REABRIR_E_CHAMAR': return aoAbrir(i.inscricaoId, { tipo: 'reabrir', chamar: true });
    }
  };
  const acaoDa = (i: ItemParaFazer) => {
    // Sem a permissão da ação, ainda dá para ver quem é.
    if (!podeFazer(i.acao)) return <Botao rotulo="Abrir" rotuloAcessivel={`Abrir ${i.nome}`} tipo="secundario" aoTocar={() => aoAbrir(i.inscricaoId)} />;
    const semNumero = i.acao === 'ABRIR_WHATSAPP' && !linkDoWhatsApp(i.whatsapp);
    return <Botao rotulo={ACAO_PARA_FAZER[i.acao]} rotuloAcessivel={`${ACAO_PARA_FAZER[i.acao]}: ${i.nome}`} tipo="secundario" desabilitado={semNumero}
      motivo="O número não tem DDD válido." aoTocar={() => fazer(i)} />;
  };

  return (
    <Cartao titulo="Para fazer agora"
      descricao={dados && dados.total > 0 ? `${dados.total} ${dados.total === 1 ? 'pessoa' : 'pessoas, da mais urgente à menos urgente'}.` : undefined}
      acoes={<Escolha descricao="De quem são" opcoes={[...OPCOES]} valor={soMeus ? 'meus' : 'equipe'} aoMudar={setEscolha} />}>
      {fila.erro ? <MensagemErro texto={textoDoErro(fila.erro)} erro={fila.erro} tentarDeNovo={fila.recarregar} /> : null}
      {!dados && !fila.erro ? <Esqueleto texto="Carregando o que há para fazer" cartoes={1} /> : null}
      {dados && dados.total === 0 ? (
        <View style={estilos.emDia}>
          <CircleCheck size={20} color={cores.sucesso} aria-hidden />
          <Texto variante="bloco">Tudo em dia</Texto>
        </View>
      ) : null}
      {itens.length > 0 ? (
        <View style={fila.dadosDeOutraChave && fila.carregando ? estilos.esmaecido : null}>
          <ListaDeLinhas>
            {itens.map((i) => (
              <LinhaDaLista key={i.inscricaoId} titulo={i.nome} selos={[{ ...seloDoParaFazer(i.motivo), Icone: ICONES[i.motivo], pilula: true }]}
                descricao={`${i.responsavelNome ?? (i.responsavelId ? 'Membro inativo' : 'Sem responsável')} · ${detalheDoParaFazer(i, hoje)}`}
                aoTocarTextos={() => aoAbrir(i.inscricaoId)} rotuloDosTextos={`Ver ${i.nome}`}
                hrefDosTextos={`/treinador/interessados/${i.inscricaoId}`} acoes={acaoDa(i)} />
            ))}
          </ListaDeLinhas>
        </View>
      ) : null}
      {/* shortcut: acima de 100 pessoas "Ver todos" mostra as 100 mais urgentes; paginar se uma equipe chegar lá (a fila anda conforme se resolve). */}
      {todos && dados && dados.total > itens.length ? <Texto variante="pequeno">Mostrando as {itens.length} mais urgentes de {dados.total}.</Texto> : null}
      {dados && dados.total > NO_CARTAO ? (
        <LinhaDeAcoes>
          <Botao rotulo={todos ? 'Mostrar menos' : `Ver todos (${dados.total})`} tipo="fantasma" aoTocar={() => setTodos(!todos)} />
        </LinhaDeAcoes>
      ) : null}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  emDia: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  esmaecido: { opacity: 0.6 },
});
