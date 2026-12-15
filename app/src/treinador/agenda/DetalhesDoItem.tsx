import { X } from 'lucide-react-native';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import type { AgendaPessoal } from '../../api/agendaTipos';
import { historicoDoCompromisso } from '../../api/rotas';
import { momentoDoHistorico, textoDoHistorico } from '../../dominio/agendaItem';
import { acoesDeSituacao } from '../../dominio/agendaPresencial';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LINHA_DA_FAIXA, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { LinhaDeAcoes, RodapeDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { type ItemDaAgenda, nomeDoTipo, seloDoParticipante } from './itemDaAgenda';
import { CabecalhoDoItem, ConfirmacaoDoItem, LinhasDoItem, LinkDaFicha, MensagemDoItem } from './PecasDoItem';
import { type ItemAberto, useItemAberto } from './useItemAberto';

/** Largura do painel de detalhes ao lado da agenda (o mesmo do painel da cobrança no financeiro). */
export const LARGURA_DO_PAINEL_DO_ITEM = 440;

/**
 * Os detalhes do item: título grande, as mesmas linhas do balão mais a descrição completa; no compromisso, um cartão por
 * aluno (iniciais, nome, situação, presença e "Abrir ficha") e o histórico. As ações vão no rodapé de quem desenha a casca.
 */
export function ConteudoDosDetalhes({ aberto }: { aberto: ItemAberto }) {
  const c = aberto.compromisso;
  return (
    <View style={estilos.conteudo}>
      <CabecalhoDoItem aberto={aberto} grande />
      <LinhasDoItem aberto={aberto} comDescricao />
      {aberto.ocorrencia && aberto.detalhe.erro ? (
        <MensagemErro texto={`Não deu para carregar a repetição e as notificações. ${textoDoErro(aberto.detalhe.erro)}`} erro={aberto.detalhe.erro}
          tentarDeNovo={aberto.detalhe.recarregar} />
      ) : null}
      {c ? <AlunosDoCompromisso aberto={aberto} /> : null}
      {aberto.item.origem === 'ANIVERSARIO' ? <LinkDaFicha alunoId={aberto.item.alunoId} nome={aberto.item.titulo} /> : null}
      {c ? <HistoricoDoCompromisso id={c.id} versao={c.versao} hoje={aberto.hoje} /> : null}
      <MensagemDoItem aberto={aberto} />
    </View>
  );
}

/** Um cartão por aluno, com a presença (só depois do início, com `AGENDA_ALTERAR`) e o link da ficha. */
function AlunosDoCompromisso({ aberto }: { aberto: ItemAberto }) {
  const c = aberto.compromisso;
  if (!c) return null;
  const varios = c.participantes.length > 1;
  return (
    <View style={estilos.secao}>
      <Texto variante="secao" nivel={3}>{varios ? `Alunos (${c.participantes.length})` : 'Aluno'}</Texto>
      {aberto.podeAlterar && !aberto.comecou && !c.cancelado ? (
        <Texto variante="pequeno">Realizado e falta ficam disponíveis a partir do horário do compromisso.</Texto>
      ) : null}
      <ListaDeLinhas>
        {c.participantes.map((p) => {
          const acoes = aberto.podeAlterar
            ? acoesDeSituacao({ situacao: p.situacao, inicio: c.inicio }, aberto.agora, { nome: p.nome, sozinho: !varios, cancelado: c.cancelado }).filter((a) => !a.motivo)
            : [];
          // As ações vão embaixo do nome, nunca ao lado: o painel tem 440 px e a `LinhaDaLista` decide a linha pela janela
          // (no PC poria nome e três botões lado a lado, e o nome virava uma letra por linha).
          return (
            <LinhaDaLista key={p.id} titulo={p.nome ?? 'Aluno'} selos={[seloDoParticipante(p.situacao)]} inicio={<IniciaisDePerfil nome={p.nome} tamanho={36} />}>
              <LinhaDeAcoes style={estilos.acoesDoAluno}>
                {acoes.map((a) => (
                  <Botao key={a.situacao} rotulo={a.rotulo} rotuloAcessivel={a.rotuloAcessivel} tipo={a.perigo ? 'perigo' : 'secundario'}
                    carregando={aberto.enviando === `${p.id}:${a.situacao}`} desabilitado={aberto.enviando !== null} motivo="Salvando."
                    aoTocar={() => aberto.marcar(p, a)} />
                ))}
                <LinkDaFicha alunoId={p.id} />
              </LinhaDeAcoes>
            </LinhaDaLista>
          );
        })}
      </ListaDeLinhas>
    </View>
  );
}

/** O histórico do compromisso (criado, remarcado, realizado...), relido a cada versão nova. */
function HistoricoDoCompromisso({ id, versao, hoje }: { id: string; versao: number; hoje: string }) {
  const { cores } = useTema();
  const h = useCarregar(`historico:${id}:${versao}`, () => historicoDoCompromisso(id));
  const eventos = h.dados?.eventos;
  return (
    <View style={estilos.secao}>
      <Texto variante="secao" nivel={3}>Histórico</Texto>
      {h.erro ? <MensagemErro texto={`Não deu para carregar o histórico. ${textoDoErro(h.erro)}`} erro={h.erro} tentarDeNovo={h.recarregar} />
        : !eventos ? <Texto variante="suave" accessibilityLiveRegion="polite">Carregando o histórico…</Texto>
          : !eventos.length ? <Texto variante="suave">Sem histórico para este compromisso.</Texto>
            : (
              <View style={estilos.historico}>
                {eventos.map((e, i) => (
                  <View key={`${e.tipo}:${e.em}:${i}`} style={estilos.passo}>
                    <Texto>{textoDoHistorico(e, hoje)}</Texto>
                    <Texto variante="pequeno" numerico cor={cores.textoSuave}>{momentoDoHistorico(e.em, hoje)}</Texto>
                  </View>
                ))}
              </View>
            )}
    </View>
  );
}

/** As ações do rodapé dos detalhes: Editar (secundário) e Excluir/Cancelar (perigo, com texto). */
function AcoesDosDetalhes({ aberto, aoEditar }: { aberto: ItemAberto; aoEditar?: () => void }) {
  const { remover } = aberto;
  const ocupado = aberto.enviando !== null;
  if (!aoEditar && !remover) return null;
  return <>
    {remover ? <Botao rotulo={remover.rotulo} tipo={remover.perigo ? 'perigo' : 'secundario'} aoTocar={remover.pedir}
      carregando={ocupado && !aberto.pergunta} desabilitado={!remover.disponivel || ocupado} motivo={ocupado ? 'Salvando.' : 'Carregando o evento.'} /> : null}
    {aoEditar ? <Botao rotulo="Editar" tipo="secundario" aoTocar={aoEditar} desabilitado={ocupado} motivo="Salvando." /> : null}
  </>;
}

/** Detalhes numa `Folha` de detalhe: na lateral ou no centro do PC conforme "Detalhes abrem"; no celular, a folha de baixo. */
export function FolhaDosDetalhes({ aberto, aoFechar, aoEditar }: { aberto: ItemAberto; aoFechar: () => void; aoEditar?: () => void }) {
  const acoes = <AcoesDosDetalhes aberto={aberto} aoEditar={aoEditar} />;
  return (
    <Folha visivel lateral detalhe titulo={nomeDoTipo(aberto.item)} aoFechar={aoFechar} rodape={aoEditar || aberto.remover ? acoes : undefined}>
      <ConteudoDosDetalhes aberto={aberto} />
      <ConfirmacaoDoItem aberto={aberto} emLinha={false} />
    </Folha>
  );
}

/**
 * `position: sticky` existe no react-native-web (CSS), não no tipo do React Native (o mesmo jeito do `DetalheDoEvento`):
 * o painel acompanha a rolagem da página e só o corpo dele rola (sem rolagem dupla na janela).
 */
const grudado = (alturaDaJanela: number) =>
  (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2), maxHeight: alturaDaJanela - espaco(4) } : {}) as unknown as ViewStyle;

interface PropsDoPainel {
  item: ItemDaAgenda;
  hoje: string;
  agendas?: readonly AgendaPessoal[] | null;
  aoFechar: () => void;
  aoEditar?: (item: ItemDaAgenda) => void;
  aoAlterado: () => void;
}

/**
 * Detalhes "Na lateral" dentro da Agenda larga: região fixa à direita do calendário (não é diálogo: a grade continua usável
 * ao lado), faixa do título com o X, corpo que rola sozinho e o rodapé de ações à vista. Ao abrir o foco vai ao título; o X e
 * o Esc fecham e devolvem o foco a quem abriu. Mesmo molde do painel da Auditoria (`DetalheDoEvento`).
 */
export function PainelDoItemNaPagina({ item, hoje, agendas, aoFechar, aoEditar, aoAlterado }: PropsDoPainel) {
  const aberto = useItemAberto(item, { hoje, agendas, aoAlterado, aoFechar });
  const { cores, bordas } = useTema();
  const { height } = useWindowDimensions();
  const tituloRef = useRef<View>(null);
  const [quemAbriu] = useState(() => (Platform.OS === 'web' && typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null));
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    (tituloRef.current as unknown as HTMLElement | null)?.focus?.();
  }, [item.chave]);
  const fechar = () => {
    aoFechar();
    if (quemAbriu?.isConnected) requestAnimationFrame(() => quemAbriu.focus());
  };
  const teclado = Platform.OS === 'web' ? {
    onKeyDown: (e: { key: string; target: unknown; currentTarget: unknown }) => {
      if (e.key === 'Escape' && (e.currentTarget as HTMLElement).contains(e.target as Node)) fechar();
    },
  } : {};
  const editavel = aoEditar && aberto.podeAlterar && (item.origem === 'COMPROMISSO' || item.origem === 'EVENTO');
  const rodape: ReactNode = <AcoesDosDetalhes aberto={aberto} aoEditar={editavel ? () => aoEditar(item) : undefined} />;
  return (
    <View role="region" aria-label={`Detalhes: ${item.titulo}`} testID="painel-do-item" {...teclado}
      style={[estilos.painel, grudado(height), { backgroundColor: cores.superficie, borderColor: cores.divisor, borderWidth: bordas.bloco }]}>
      <View style={[estilos.topo, { backgroundColor: cores.superficie3, borderBottomColor: cores.bordaCampo }]}>
        <View ref={tituloRef} style={estilos.flex} {...(Platform.OS === 'web' ? { tabIndex: -1 } : {})}>
          <Texto variante="bloco" nivel={2}>{nomeDoTipo(item)}</Texto>
        </View>
        <IconeBotao Icone={X} rotulo="Fechar os detalhes" aoTocar={fechar} moldura />
      </View>
      <ScrollView style={estilos.corpo} contentContainerStyle={estilos.rolagem}>
        <ConteudoDosDetalhes aberto={aberto} />
      </ScrollView>
      {editavel || aberto.remover ? (
        <View style={[estilos.rodape, { borderColor: cores.divisor }]}>
          <RodapeDeAcoes empilhar={false}>{rodape}</RodapeDeAcoes>
        </View>
      ) : null}
      <ConfirmacaoDoItem aberto={aberto} emLinha={false} />
    </View>
  );
}

const estilos = StyleSheet.create({
  conteudo: { gap: espaco(2) },
  secao: { gap: espaco(1) },
  // O mesmo recuo da linha (`LinhaDaLista`), com as ações alinhadas ao nome, depois das iniciais (36 + o vão de 12).
  acoesDoAluno: { paddingLeft: espaco(1.5) + 36 + espaco(1.5), paddingRight: espaco(1.5), paddingBottom: espaco(1.5) },
  historico: { gap: espaco(1.5) },
  passo: { gap: 2 },
  flex: { flex: 1, minWidth: 0 },
  painel: { width: LARGURA_DO_PAINEL_DO_ITEM, flexShrink: 0, alignSelf: 'flex-start', borderRadius: RAIO, overflow: 'hidden' },
  topo: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1),
    paddingLeft: espaco(2), paddingRight: espaco(1.5), paddingVertical: espaco(1), borderBottomWidth: LINHA_DA_FAIXA,
  },
  corpo: { flexShrink: 1 },
  rolagem: { padding: espaco(2) },
  rodape: { padding: espaco(2), borderTopWidth: 1 },
});
