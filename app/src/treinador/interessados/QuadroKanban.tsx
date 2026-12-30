import { Ellipsis, GripVertical } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { ContagensInscricoes, FiltroDaFila, InscricaoResumo, SituacaoInscricao } from '../../api/inscricoesTipos';
import { etapaDaInscricao, listarInscricoes } from '../../api/rotas';
import { textoDeTentativas } from '../../dominio/atendimentoDoDia';
import { instanteRelativo } from '../../dominio/datasRelativas';
import { textoDoDestaque } from '../../dominio/destaquesDaInscricao';
import { centavosParaTela, dataParaTela, inteiroComMilhar } from '../../dominio/formatos';
import {
  destinoDaColuna,
  destinosDoCartao,
  estaAberta,
  ETAPAS_ABERTAS,
  FILTROS_INSCRICOES,
  linkDoWhatsApp,
  seloDaSituacao,
  seloDoRetorno,
  seloEsfriando,
  SITUACOES_ENCERRADAS,
  temDuplicidade,
  textoDaColuna,
  type DestinoDoCartao,
} from '../../dominio/inscricoes';
import { planoEscolhidoNaPagina } from '../../dominio/planosDaInscricao';
import { alvoSobOPonteiro } from '../../dominio/reordenar';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO } from '../../tema/tokens';
import { ItemArrastavel, useArraste, type Arraste } from '../../ui/ArrasteDaLista';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { pedidoDeContato } from './ComoFoi';
import type { PedidoDaFolha } from './FolhaDaInscricao';
import { useAbrirWhatsApp } from './useAbrirWhatsApp';

type ArrasteDoQuadro = Arraste<InscricaoResumo, SituacaoInscricao>;

// shortcut: rótulo trocado aqui, tirar quando `destinosDoCartao` (dominio/inscricoes.ts) já disser "Aprovar aluno".
const rotuloDoDestino = (d: DestinoDoCartao) => (d.tipo === 'aceitar' ? 'Aprovar aluno' : d.rotulo);

/** Cartões por vez em cada coluna; "Carregar mais" soma outro tanto, até o máximo de uma página da API. */
const POR_VEZ = 20;
const MAXIMO_NA_COLUNA = 100;
/** A partir desta largura do quadro as colunas ficam lado a lado; abaixo, uma de cada vez. */
const LARGURA_LADO_A_LADO = 760;

export type FiltrosDoQuadro = Omit<FiltroDaFila, 'situacao' | 'pagina' | 'tamanho'>;

/**
 * Kanban das inscrições: uma coluna por etapa aberta (e as encerradas, se pedidas), cada uma paginada no servidor.
 * Mover entre etapas abertas vai direto à API (com a versão do cartão); aprovar (inclusive soltar em Aceitas), encerrar e
 * reabrir abrem a folha da inscrição com a aprovação ou a confirmação. Arrastar (a peça `ui/ArrasteDaLista`, plano `docs/planos/arrastar-com-copia-translucida.md` D5:
 * no mouse o cartão inteiro depois de 4 px, no toque o toque longo; só com as colunas lado a lado) e o ⋯ do cartão
 * ("Ações de", teclado e leitor de tela) fazem o mesmo; o ⋯ também abre o WhatsApp e a resposta com modelo. O cartão só muda de coluna quando as colunas recarregam depois
 * da resposta: nunca fica num lugar falso. `etapas` (o filtro do endereço, `?etapas=`) limita o quadro a essas colunas,
 * sem "Mostrar aceitas e encerradas"; quem sai delas some do quadro. "Ver aceitos" leva à Lista, no grupo Aceitos.
 */
export function QuadroKanban({ filtros, contagens, rodada, etapas, aoAbrir, aoMudou, aoVerAceitos }: {
  filtros: FiltrosDoQuadro;
  /** Só estas colunas, na ordem dada; ausente = as etapas abertas (e as encerradas, se pedidas). */
  etapas?: readonly SituacaoInscricao[];
  contagens: ContagensInscricoes | undefined;
  /** Muda depois de qualquer alteração na tela: as colunas recarregam. */
  rodada: number;
  aoAbrir: (id: string, pedido?: PedidoDaFolha) => void;
  aoMudou: () => void;
  aoVerAceitos: () => void;
}) {
  const { avisar } = useAviso();
  const [largura, setLargura] = useState(0);
  const [encerradas, setEncerradas] = useState(false);
  const [ativa, setAtiva] = useState<SituacaoInscricao>('NOVA');
  const [mover, setMover] = useState<InscricaoResumo | null>(null);
  const [movendo, setMovendo] = useState<string | null>(null);
  const ladoALado = largura >= LARGURA_LADO_A_LADO;
  const situacoes: SituacaoInscricao[] = etapas?.length ? [...etapas] : [...ETAPAS_ABERTAS, ...(encerradas ? SITUACOES_ENCERRADAS : [])];
  const colunaAtiva = situacoes.includes(ativa) ? ativa : situacoes[0];
  const visiveis = ladoALado ? situacoes : situacoes.filter((s) => s === colunaAtiva);
  const rotulo = (s: SituacaoInscricao) => FILTROS_INSCRICOES.find((f) => f.valor === s)?.rotulo ?? seloDaSituacao(s).texto;
  const contagem = (s: SituacaoInscricao) => contagens?.porSituacao[s];

  const executar = (item: InscricaoResumo, destino: DestinoDoCartao) => {
    setMover(null);
    // Um pedido de cada vez por cartão: o segundo sairia com a versão velha e voltaria 409.
    if (movendo === item.id) return;
    // Soltar em Aceitas (ou "Aprovar aluno" no ⋯) não move nada: abre a aprovação na folha, que cadastra o aluno.
    if (destino.tipo === 'aceitar') return aoAbrir(item.id, { tipo: 'aprovar' });
    if (destino.tipo === 'encerrar') return aoAbrir(item.id, { tipo: 'encerrar', situacao: destino.situacao });
    if (destino.tipo === 'reabrir') return aoAbrir(item.id, { tipo: 'reabrir' });
    const anterior = item.situacao;
    const falhou = (e: unknown) => {
      setMovendo(null);
      if (codigoApi(e) === 'CONFLITO_EDICAO') avisar('A inscrição foi alterada em outro lugar. Recarregamos o quadro.', 'neutro');
      else avisar(textoDoErro(e), 'perigo');
      aoMudou();
    };
    setMovendo(item.id);
    etapaDaInscricao(item.id, destino.situacao, item.versao).then((r) => {
      setMovendo(null);
      // Desfazer só entre etapas abertas: volta à etapa de antes com a versão da resposta (409 = alterada em outro lugar).
      const desfazer = estaAberta(anterior)
        ? { rotulo: 'Desfazer', aoTocar: () => etapaDaInscricao(item.id, anterior, r.versao).then(() => { avisar(`Voltou para ${rotulo(anterior)}.`, 'neutro'); aoMudou(); }, falhou) }
        : undefined;
      avisar(`Movido para ${destino.rotulo}.`, 'sucesso', desfazer);
      aoMudou();
    }, falhou);
  };

  // Arrastar entre colunas (D5): o alvo é a coluna sob o ponteiro, pela faixa de x (as colunas têm alturas diferentes).
  const arraste = useArraste<InscricaoResumo, SituacaoInscricao>({
    ativo: ladoALado,
    encaixar: false,
    destino: (_de, ponto, colunas) => alvoSobOPonteiro([...colunas], ponto, true),
    aoSoltar: (item, alvo) => {
      const destino = destinoDaColuna(item.situacao, alvo);
      if (destino) executar(item, destino);
      else if (alvo !== item.situacao) avisar('Esta inscrição não pode ir para essa coluna. Use o ⋯ do cartão.', 'neutro');
      return !!destino;
    },
  });
  const recebe = (s: SituacaoInscricao) => !!arraste.de && destinoDaColuna(arraste.de.situacao, s) !== null;

  return (
    <View style={estilos.quadro} onLayout={(e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width)}>
      <View style={estilos.topo}>
        {!ladoALado ? (
          <View style={estilos.caber}>
            <Escolha rotulo="Coluna" valor={colunaAtiva} aoMudar={setAtiva}
              opcoes={situacoes.map((s) => ({ valor: s, rotulo: contagem(s) === undefined ? rotulo(s) : `${rotulo(s)} · ${inteiroComMilhar(contagem(s)!)}` }))} />
          </View>
        ) : null}
        {etapas?.length ? null : <CaixaSelecao rotulo="Mostrar aceitas e encerradas" marcado={encerradas} aoMudar={setEncerradas} />}
        <Botao rotulo={contagens ? `Ver aceitos (${inteiroComMilhar(contagens.porSituacao.ACEITA)})` : 'Ver aceitos'} tipo="secundario" aoTocar={aoVerAceitos} />
      </View>
      <Texto variante="pequeno">{ladoALado ? 'Arraste pelo ⋮⋮ ou use o ⋯ do cartão.' : 'Use o ⋯ do cartão para mudar de etapa.'}</Texto>
      <View style={ladoALado ? estilos.colunasLado : estilos.colunasPilha}>
        {visiveis.map((s) => (
          <View key={s} ref={arraste.alvo(s)} collapsable={false} style={ladoALado ? estilos.colunaLado : null}>
            <Coluna situacao={s} titulo={rotulo(s)} total={contagem(s)} valor={contagens?.valorPropostasPorSituacao?.[s]} filtros={filtros} rodada={rodada} movendo={movendo}
              arraste={arraste} recebe={recebe(s)} aoAbrir={aoAbrir} aoMover={setMover} />
          </View>
        ))}
      </View>
      <Folha visivel={!!mover} titulo={mover ? `Ações de ${mover.nome}` : 'Ações'} aoFechar={() => setMover(null)}>
        {mover ? (
          <View style={estilos.destinos}>
            <ContatoDoCartao item={mover} aoFechar={() => setMover(null)} aoPerguntar={() => aoAbrir(mover.id, pedidoDeContato('como_foi'))}
              aoResponder={() => { setMover(null); aoAbrir(mover.id, { tipo: 'responder_modelo' }); }} />
            <DestinosDoCartao situacao={mover.situacao} rotuloDaEtapa={seloDaSituacao(mover.situacao).texto} aoEscolher={(d) => executar(mover, d)} />
          </View>
        ) : null}
      </Folha>
    </View>
  );
}

/** Falar com a pessoa direto do quadro: a conversa no WhatsApp ou a resposta com modelo, já aberta na folha da inscrição. */
function ContatoDoCartao({ item, aoFechar, aoPerguntar, aoResponder }: { item: InscricaoResumo; aoFechar: () => void; aoPerguntar: () => void; aoResponder: () => void }) {
  const { pode } = useSessao();
  const abrirWhatsApp = useAbrirWhatsApp();
  const temNumero = !!linkDoWhatsApp(item.whatsapp);
  return (
    <View style={estilos.grupo} role="group" aria-label="Contato">
      <Texto variante="rotulo">Contato</Texto>
      <ItemDeLista titulo="Abrir WhatsApp" detalhe={temNumero ? undefined : 'O número não tem DDD válido.'} desabilitado={!temNumero}
        aoTocar={() => { aoFechar(); abrirWhatsApp(item, aoPerguntar); }} />
      {pode('INSCRICAO_ALTERAR') ? <ItemDeLista titulo="Responder com modelo" aoTocar={aoResponder} /> : null}
    </View>
  );
}

/**
 * Mudar de etapa e decidir pelo ⋯ (P3 de `docs/design-e-front.md` 4.6): uma ação por linha, todas da mesma largura
 * (`ItemDeLista`, como a `FolhaDeAcoes`), em dois grupos. "Mudar de etapa" vale na hora; aceitar, encerrar e reabrir
 * só abrem a confirmação na folha da inscrição (encerrar e reabrir pedem o motivo), por isso ficam à parte, com
 * Recusar e Desistiu em vermelho como o painel deles.
 */
function DestinosDoCartao({ situacao, rotuloDaEtapa, aoEscolher }: {
  situacao: SituacaoInscricao;
  rotuloDaEtapa: string;
  aoEscolher: (destino: DestinoDoCartao) => void;
}) {
  const destinos = destinosDoCartao(situacao);
  if (destinos.length === 0) return <Texto variante="suave">Inscrição aceita: abra a ficha do aluno.</Texto>;
  const etapas = destinos.filter((d) => d.tipo === 'etapa');
  const decisoes = destinos.filter((d) => d.tipo !== 'etapa');
  const linha = (d: DestinoDoCartao) => (
    <ItemDeLista key={`${d.tipo}:${'situacao' in d ? d.situacao : ''}`} titulo={rotuloDoDestino(d)} perigo={d.tipo === 'encerrar'} aoTocar={() => aoEscolher(d)} />
  );
  // Encerrada só tem "Reabrir atendimento": o grupo dispensa o título (a etapa atual já diz por quê).
  const tituloDasDecisoes = etapas.length ? 'Aprovar ou encerrar' : null;
  return (
    <View style={estilos.destinos}>
      <Texto variante="suave">Etapa atual: {rotuloDaEtapa}.</Texto>
      {etapas.length ? (
        <View style={estilos.grupo} role="group" aria-label="Mudar de etapa">
          <Texto variante="rotulo">Mudar de etapa</Texto>
          <Texto variante="pequeno">Muda na hora.</Texto>
          {etapas.map(linha)}
        </View>
      ) : null}
      <View style={estilos.grupo} role="group" aria-label={tituloDasDecisoes ?? 'Reabrir'}>
        {tituloDasDecisoes ? <Texto variante="rotulo">{tituloDasDecisoes}</Texto> : null}
        <Texto variante="pequeno">Abre a aprovação ou a confirmação antes de valer.</Texto>
        {decisoes.map(linha)}
      </View>
    </View>
  );
}

function Coluna({ situacao, titulo, total, valor, filtros, rodada, movendo, arraste, recebe, aoAbrir, aoMover }: {
  situacao: SituacaoInscricao;
  titulo: string;
  total: number | undefined;
  /** Soma das propostas da coluna, em centavos. */
  valor: number | undefined;
  filtros: FiltrosDoQuadro;
  rodada: number;
  movendo: string | null;
  arraste: ArrasteDoQuadro;
  /** O cartão em arraste pode ir para esta coluna. */
  recebe: boolean;
  aoAbrir: (id: string) => void;
  aoMover: (item: InscricaoResumo) => void;
}) {
  const { cores } = useTema();
  const [limite, setLimite] = useState(POR_VEZ);
  const chave = `kanban:${situacao}:${JSON.stringify(filtros)}:${rodada}:${limite}`;
  const lista = useCarregar(chave, () => listarInscricoes({ ...filtros, situacao, pagina: 0, tamanho: limite }));
  const itens = lista.dados?.itens ?? [];
  const totalDaColuna = total ?? lista.dados?.total;
  const mostrando = textoDaColuna(itens.length, totalDaColuna);
  const cabe = (totalDaColuna ?? 0) > itens.length && limite < MAXIMO_NA_COLUNA;
  // Destino de agora (D5): borda na cor de ação, fundo `acaoSuave` e o espaço tracejado no topo, onde o cartão entra.
  const destacada = recebe && arraste.para === situacao;
  const vazia = !!lista.dados && itens.length === 0;
  return (
    <View style={[estilos.coluna, destacada ? { borderColor: cores.acao, backgroundColor: cores.acaoSuave } : { borderColor: cores.borda, backgroundColor: cores.superficie }]}
      accessibilityRole="list" accessibilityLabel={`${titulo}: ${inteiroComMilhar(totalDaColuna ?? itens.length)}`}>
      <View style={[estilos.cabecalho, { backgroundColor: cores.superficie3 }]}>
        <Texto variante="bloco" nivel={2}>{titulo}</Texto>
        <Texto variante="suave" numerico>
          {totalDaColuna === undefined ? '—' : inteiroComMilhar(totalDaColuna)}{valor ? ` · ${centavosParaTela(valor)}` : ''}
        </Texto>
      </View>
      {mostrando ? <Texto variante="pequeno">{mostrando}</Texto> : null}
      {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} /> : null}
      {!lista.dados && !lista.erro ? <Esqueleto /> : null}
      {destacada ? (
        <View aria-hidden style={[estilos.entrada, { borderColor: cores.acao, minHeight: arraste.origem?.h ?? ALVO_TOQUE * 2 }]}>
          <Texto variante="rotulo" cor={cores.acao}>Solte aqui</Texto>
        </View>
      ) : vazia ? <Texto variante="suave">{recebe ? 'Solte aqui' : 'Nenhuma inscrição.'}</Texto> : null}
      {itens.map((i) => (
        <CartaoDoQuadro key={i.id} item={i} arraste={arraste} movendo={movendo === i.id} aoAbrir={() => aoAbrir(i.id)} aoMover={() => aoMover(i)} />
      ))}
      {cabe ? <Botao rotulo="Carregar mais" tipo="secundario" aoTocar={() => setLimite(Math.min(MAXIMO_NA_COLUNA, limite + POR_VEZ))} carregando={lista.carregando} /> : null}
      {!cabe && (totalDaColuna ?? 0) > itens.length ? <Texto variante="pequeno">Para ver todas, use a busca ou a visão Lista.</Texto> : null}
    </View>
  );
}

/**
 * Cartão do quadro (D5): ⋮⋮ à esquerda do nome (só o sinal: no mouse o cartão inteiro arrasta depois de 4 px e clicar abre
 * a inscrição; no toque, toque longo) e o ⋯ no canto, com o contato e os destinos ("Ações de").
 */
function CartaoDoQuadro({ item, arraste, movendo, aoAbrir, aoMover }: {
  item: InscricaoResumo;
  arraste: ArrasteDoQuadro;
  movendo: boolean;
  aoAbrir: () => void;
  aoMover: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { cores } = useTema();
  // Soltar depois de arrastar não pode valer também como clique (abriria a folha da inscrição por cima da mudança).
  const tocar = () => { if (!arraste.arrastouHaPouco()) aoAbrir(); };
  const retorno = item.proximoRetorno;
  const seloRetorno = retorno ? seloDoRetorno(retorno.data, hoje) : null;
  const esfriando = seloEsfriando(item);
  const tentativas = estaAberta(item.situacao) ? textoDeTentativas(item.tentativasSemResposta) : null;
  return (
    <ItemArrastavel arraste={arraste} indice={item}>
      {/* `pan-y`: na web por toque, o dedo sobre os cartões ainda rola a página. */}
      <GestureDetector gesture={arraste.gesto(item).enabled(arraste.ativo && !movendo)} touchAction="pan-y">
        <View style={[estilos.cartao, { borderColor: cores.borda, backgroundColor: cores.superficie2, opacity: movendo ? 0.5 : 1, paddingLeft: arraste.ativo ? espaco(0.5) : espaco(1) },
          Platform.OS === 'web' ? estilos.semSelecao : null]}>
          {arraste.ativo ? (
            <View aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.alca}>
              <GripVertical size={18} color={cores.textoSuave} strokeWidth={2} />
            </View>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel={`Abrir inscrição de ${item.nome}`} onPress={tocar} style={estilos.abrir}>
            {/* Nome → (a etapa é a coluna) → próximo retorno → responsável; o resto é contexto. Cor só na exceção. */}
            <Texto variante="bloco" numberOfLines={2}>{item.nome}</Texto>
            {item.profissao ? <Texto variante="pequeno" numberOfLines={1}>{item.profissao}</Texto> : null}
            {esfriando || retorno || item.ciclo > 1 || temDuplicidade(item.duplicidade) ? (
              <View style={estilos.selos}>
                {esfriando ? <Selo texto={esfriando} tipo="atencao" /> : null}
                {retorno ? <Selo texto={seloRetorno ? `Retorno: ${seloRetorno.texto}` : `Retorno ${dataParaTela(retorno.data)}`} tipo={seloRetorno?.tipo ?? 'neutro'} /> : null}
                {item.ciclo > 1 ? <Selo texto={`${item.ciclo}º atendimento`} tipo="neutro" /> : null}
                {temDuplicidade(item.duplicidade) ? <Selo texto="Possível duplicidade" tipo="atencao" /> : null}
              </View>
            ) : null}
            {tentativas ? <Texto variante="pequeno">{tentativas}</Texto> : null}
            {item.destaques.map((r) => <Texto key={r.perguntaId} variante="pequeno" numberOfLines={1}>{textoDoDestaque(r)}</Texto>)}
            <Texto variante="pequeno">{item.responsavelNome ?? (item.responsavelId ? 'Membro inativo' : 'Sem responsável')} · {instanteRelativo(item.ultimaAtividadeEm)}</Texto>
            {/* A proposta vale mais; sem ela, o plano que a pessoa escolheu na página (ou o texto de "Outro"). */}
            {item.propostaPlanoNome || planoEscolhidoNaPagina(item)
              ? <Texto variante="pequeno" numberOfLines={1}>Plano: {item.propostaPlanoNome ?? planoEscolhidoNaPagina(item)}</Texto> : null}
            {item.indicadoPor ? <Texto variante="pequeno" numberOfLines={1}>Indicado por: {item.indicadoPor}</Texto> : null}
          </Pressable>
          <IconeBotao Icone={Ellipsis} rotulo={`Ações de ${item.nome}`} aoTocar={aoMover} />
        </View>
      </GestureDetector>
    </ItemArrastavel>
  );
}

const estilos = StyleSheet.create({
  quadro: { gap: espaco(1.5) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: espaco(3), rowGap: espaco(1) },
  caber: { flexShrink: 1, maxWidth: '100%' },
  // Lado a lado as raias vão até a base da mais alta (sem faixa vazia, 09/12): a caixa da raia curta continua vazia embaixo
  // dos cartões, e o alvo de soltar cobre a altura toda.
  colunasLado: { flexDirection: 'row', gap: espaco(1.5), alignItems: 'stretch' },
  colunasPilha: { gap: espaco(1.5) },
  colunaLado: { flex: 1, minWidth: 0 },
  coluna: { flexGrow: 1, borderWidth: 1, borderRadius: RAIO, padding: espaco(1), gap: espaco(1) },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(1), justifyContent: 'space-between', alignItems: 'center', borderRadius: RAIO, paddingHorizontal: espaco(1), minHeight: ALVO_TOQUE },
  entrada: { borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO, alignItems: 'center', justifyContent: 'center' },
  cartao: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1, borderRadius: RAIO, paddingVertical: espaco(1), paddingRight: espaco(0.5), gap: espaco(0.5) },
  alca: { width: 20, minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  abrir: { flex: 1, minWidth: 0, gap: 2, minHeight: ALVO_TOQUE },
  semSelecao: { userSelect: 'none' } as never,
  selos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.5) },
  destinos: { gap: espaco(2) },
  grupo: { gap: espaco(1) },
});
