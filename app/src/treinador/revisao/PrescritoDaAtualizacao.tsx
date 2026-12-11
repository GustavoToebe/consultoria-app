import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import type { Atualizacao, VersaoDetalhe } from '../../api/tipos';
import { TOPO_DO_APOIO } from '../../dominio/arranjoPrincipalComApoio';
import { textoDaAgua, totalDoDia } from '../../dominio/dieta';
import {
  abasDoPrescrito, contagemDaAba, descricaoDoPrescrito, dietaDoPrescrito, dietaLida, medicacaoDoPrescrito, ROTULO_DA_ABA_DO_PRESCRITO,
  rotuloDaAbaDoPrescrito, suplementosDoPrescrito, TIPO_DA_ABA, tituloDoPrescrito, treinoDoPrescrito, type AbaDoPrescrito, type GrupoPorMomento,
  type LinhaDoPrescrito,
} from '../../dominio/prescritoDaAtualizacao';
import { SEM_DADO } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { kcalComParcial, ValoresDaDieta } from '../../ui/ValoresDaDieta';
import { abrirPlano } from '../../dominio/permissoes';
import { AtalhosDosDias, DiasDoPrescrito, useDiasDoTreino } from './TreinoDoPrescrito';
import { usePrescricaoDaEpoca } from './usePrescricaoDaEpoca';

const SEM_PLANO: Record<'treino' | 'dieta', string> = { treino: 'treino publicado', dieta: 'dieta publicada' };

/** Recuo do `Cartao` no PC: o topo grudado o devolve para cobrir a largura toda do cartão ao rolar. */
const RECUO_DO_CARTAO = espaco(2.5);

/**
 * "Prescrição no envio" na revisão da atualização (bloco D, 2.2; reorganizado em `docs/planos/prescricao-no-envio-10-12.md`):
 * o treino e a dieta da pasta desta atualização que o aluno via no envio (sem envio, os de agora), só leitura, ao lado
 * das respostas. Abas com a contagem ("Treino · 7 dias"; a vazia apagada, mas clicável); aba sem permissão some e uma só
 * vira título. Busca o treino e a dieta ao abrir (a contagem das abas precisa dos dois); o erro de um tipo fica na aba
 * dele, com "Tentar de novo", e nunca derruba a tela.
 *
 * `rolagemPropria`: lado a lado, o apoio tem a altura da janela e o painel rola por dentro da caixa de quem o põe; então
 * as abas e os atalhos dos dias grudam no topo dessa rolagem (`sticky`; o cartão troca o `overflow: hidden` por `clip`,
 * que recorta os cantos sem virar ele mesmo a caixa da rolagem). Empilhado, o painel não rola: só a página.
 */
export function PrescritoDaAtualizacao({ atualizacao, rolagemPropria = false }: {
  atualizacao: Pick<Atualizacao, 'id' | 'pastaId' | 'enviadaEm'>;
  rolagemPropria?: boolean;
}) {
  const { pastaId } = atualizacao;
  const { pode } = useSessao();
  const { cores } = useTema();
  const abas = abasDoPrescrito(pode);
  const [escolhida, setEscolhida] = useState<AbaDoPrescrito | null>(null);
  const [alturaDoTopo, setAlturaDoTopo] = useState(0);
  const aba = escolhida && abas.includes(escolhida) ? escolhida : abas[0] ?? null;
  const cargas = {
    treino: usePrescricaoDaEpoca(atualizacao, abas.includes('treino') ? 'treino' : null),
    dieta: usePrescricaoDaEpoca(atualizacao, abas.some((a) => TIPO_DA_ABA[a] === 'dieta') ? 'dieta' : null),
  };
  // undefined = buscando (ou ainda com a versão de outra atualização); null = nada publicado na pasta até o envio
  const versaoDe = (tipo: 'treino' | 'dieta') => (cargas[tipo].erro || cargas[tipo].dadosDeOutraChave ? undefined : cargas[tipo].dados);
  const tipo = aba ? TIPO_DA_ABA[aba] : 'treino';
  const versao = versaoDe(tipo);
  const carga = cargas[tipo];
  // Tipo da série por extenso lado a lado (PC) e abreviado empilhado (celular): o arranjo que a tela mede na área de conteúdo.
  const dias = aba === 'treino' && versao ? treinoDoPrescrito(versao.conteudo, !rolagemPropria) : [];
  const estadoDosDias = useDiasDoTreino(dias, versao?.id ?? '');
  if (!aba) return null;
  const titulo = tituloDoPrescrito(atualizacao.enviadaEm);
  const contagem = (a: AbaDoPrescrito) => {
    const v = versaoDe(TIPO_DA_ABA[a]);
    return contagemDaAba(a, v === undefined ? undefined : v?.conteudo ?? null);
  };
  const grudado = rolagemPropria && Platform.OS === 'web';
  // Até onde o dia para ao rolar: logo abaixo do topo grudado (lado a lado) ou da barra do app (empilhado).
  const margem = grudado ? alturaDoTopo + espaco(1) : TOPO_DO_APOIO;
  return (
    <Cartao titulo={abas.length === 1 ? `${titulo}: ${ROTULO_DA_ABA_DO_PRESCRITO[aba]}` : titulo} descricao={descricaoDoPrescrito(atualizacao.enviadaEm)}
      style={grudado ? CORTE_SEM_ROLAGEM : undefined}
      acoes={versao ? (
        <>
          <Selo texto={`${versao.titulo} · versão ${versao.numero}`} pilula />
          {/* Quem edita vai ao editor; quem só vê, à visualização, com o rótulo "Abrir" (3.1 do modo somente leitura). */}
          <Botao rotulo={abrirPlano(tipo, versao.planoId, pode).rotulo} tipo="secundario" tamanho="pequeno"
            aoTocar={() => router.push(abrirPlano(tipo, versao.planoId, pode).href as never)} />
        </>
      ) : undefined}>
      <View style={estilos.conteudo}>
        <View onLayout={(e) => setAlturaDoTopo(e.nativeEvent.layout.height)}
          style={[estilos.topo, grudado ? [GRUDADO, { backgroundColor: cores.superficie }] : null]}>
          {abas.length > 1 ? (
            <Abas fundo={cores.superficie} ativa={aba} aoMudar={setEscolhida} abas={abas.map((valor) => {
              const c = contagem(valor);
              return { valor, rotulo: rotuloDaAbaDoPrescrito(valor, c), apagada: !!c?.vazia };
            })} />
          ) : null}
          {dias.length > 0 ? <AtalhosDosDias dias={dias} estado={estadoDosDias} margem={margem} /> : null}
        </View>
        {!pastaId ? <Texto variante="suave">Esta atualização não tem pasta.</Texto> : null}
        {carga.erro ? <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} /> : null}
        {pastaId && !carga.erro && versao === undefined ? <Texto variante="suave">Carregando o que está prescrito…</Texto> : null}
        {versao === null ? <Texto variante="suave">{atualizacao.enviadaEm
          ? `A pasta desta atualização não tinha ${SEM_PLANO[tipo]} no envio.` : `A pasta desta atualização não tem ${SEM_PLANO[tipo]}.`}</Texto> : null}
        {versao && aba === 'treino' ? <DiasDoPrescrito dias={dias} estado={estadoDosDias} margem={margem} /> : null}
        {versao && aba !== 'treino' ? <ConteudoDaDieta aba={aba} versao={versao} /> : null}
      </View>
    </Cartao>
  );
}

function ConteudoDaDieta({ aba, versao }: { aba: Exclude<AbaDoPrescrito, 'treino'>; versao: VersaoDetalhe<unknown> }) {
  const dieta = dietaLida(versao.conteudo);
  if (aba === 'suplementos') return <PorMomento grupos={suplementosDoPrescrito(dieta)} vazio="Nenhum suplemento na dieta publicada." />;
  if (aba === 'medicacao') return <PorMomento grupos={medicacaoDoPrescrito(dieta)} vazio="Nenhuma medicação ou ergogênico na dieta publicada." />;
  return <Dieta dieta={dieta} />;
}

/**
 * Uma linha por item: o nome à esquerda (quebra sem empurrar) e a quantidade à direita, alinhada, em algarismos
 * tabulares da mesma fonte do texto; divisória suave entre os itens. Quantidade ausente = "—", nunca inventada.
 */
function Linhas({ linhas, vazio }: { linhas: LinhaDoPrescrito[]; vazio: string }) {
  const { cores } = useTema();
  if (linhas.length === 0) return <Texto variante="suave">{vazio}</Texto>;
  return (
    <View role="list">
      {linhas.map((l, i) => (
        <View key={l.chave} role="listitem" testID="linha-do-prescrito" style={[estilos.linha, i > 0 ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
          <Texto style={[estilos.nomeDoItem, { color: cores.texto }]}>{l.nome}</Texto>
          <Texto testID="quantidade" style={[estilos.quantidade, { color: l.detalhe ? cores.texto : cores.textoSuave }]}>{l.detalhe ?? SEM_DADO}</Texto>
        </View>
      ))}
    </View>
  );
}

/** Suplementos e medicação: um grupo por momento ("Primeira refeição"), no mesmo padrão de linhas da dieta. */
function PorMomento({ grupos, vazio }: { grupos: GrupoPorMomento[]; vazio: string }) {
  if (grupos.length === 0) return <Texto variante="suave">{vazio}</Texto>;
  return (
    <View style={estilos.grupos}>
      {grupos.map((g) => (
        <View key={g.chave} style={estilos.grupo}>
          <Texto variante="rotulo" nivel={3}>{g.momento}</Texto>
          <Linhas linhas={g.itens} vazio="" />
        </View>
      ))}
    </View>
  );
}

function Dieta({ dieta }: { dieta: ReturnType<typeof dietaLida> }) {
  const { cores } = useTema();
  const secoes = dietaDoPrescrito(dieta);
  const agua = textoDaAgua(dieta.aguaLitros);
  return (
    <View style={estilos.grupos}>
      {secoes.map((s) => (
        <View key={s.chave} style={estilos.grupos}>
          {s.rotulo ? <Texto variante="secao" nivel={3}>{s.rotulo}</Texto> : null}
          {s.refeicoes.length === 0 ? <Texto variante="suave">Sem refeições.</Texto> : null}
          {s.refeicoes.map((r) => (
            <View key={r.chave} style={estilos.grupo}>
              <View style={estilos.cabecalhoDaRefeicao}>
                <Texto nivel={s.rotulo ? undefined : 3} style={[estilos.refeicao, { color: cores.texto }]}>
                  {r.nome}
                  {r.horario ? <Texto variante="suave" style={estilos.tabular}>{` · ${r.horario}`}</Texto> : null}
                </Texto>
                {r.totais && r.totais.kcal !== null ? <Texto variante="pequeno" style={estilos.tabular}>{kcalComParcial(r.totais)}</Texto> : null}
              </View>
              <Linhas linhas={r.itens} vazio="Sem itens." />
              {r.outrasOpcoes > 0 ? <Texto variante="pequeno">{r.outrasOpcoes === 1 ? 'Mais 1 opção para o aluno escolher.' : `Mais ${r.outrasOpcoes} opções para o aluno escolher.`}</Texto> : null}
            </View>
          ))}
          {s.refeicoes.length > 0 ? (
            <View style={[estilos.total, { borderTopColor: cores.divisor }]}>
              <Texto variante="rotulo">Total do dia (opção A)</Texto>
              <ValoresDaDieta totais={totalDoDia(s.paraOTotal)} inicio />
            </View>
          ) : null}
        </View>
      ))}
      {agua ? <Texto variante="pequeno" style={estilos.tabular}>{`Água: ${agua}`}</Texto> : null}
    </View>
  );
}

/** `position: sticky` e `overflow: clip` existem no react-native-web (CSS), mas não no tipo do React Native. */
const GRUDADO = { position: 'sticky', top: 0, zIndex: 1, marginHorizontal: -RECUO_DO_CARTAO, paddingHorizontal: RECUO_DO_CARTAO, paddingBottom: espaco(1) } as unknown as ViewStyle;
const CORTE_SEM_ROLAGEM = { overflow: 'clip' } as unknown as ViewStyle;

const estilos = StyleSheet.create({
  conteudo: { gap: espaco(2) },
  topo: { gap: espaco(1) },
  grupos: { gap: espaco(3) },
  grupo: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(2), paddingVertical: espaco(1) },
  nomeDoItem: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 20 },
  quantidade: { flexShrink: 0, textAlign: 'right', fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'] },
  cabecalhoDaRefeicao: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: espaco(2) },
  refeicao: { flexShrink: 1, fontFamily: fontes.semi, fontSize: 15, lineHeight: 21 },
  tabular: { fontVariant: ['tabular-nums'] },
  total: { gap: espaco(0.5), paddingTop: espaco(1.5), borderTopWidth: 1 },
});
