import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import type { Atualizacao } from '../../api/tipos';
import { TOPO_DO_APOIO } from '../../dominio/arranjoPrincipalComApoio';
import {
  abasDoPrescrito, contagemDaAba, descricaoDoPrescrito, dietaDoPrescrito, dietaLida, medicacaoDoPrescrito, ROTULO_DA_ABA_DO_PRESCRITO,
  suplementosDoPrescrito, TIPO_DA_ABA, tituloDoPrescrito, treinoDoPrescrito, type AbaDoPrescrito,
} from '../../dominio/prescritoDaAtualizacao';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { abrirPlano } from '../../dominio/permissoes';
import { AtalhosDosBlocos, useBlocosRecolhiveis } from './BlocosDoPrescrito';
import { atalhosDasRefeicoes, atalhosDosMomentos, DietaDoPrescrito, PorMomento } from './DietaDoPrescrito';
import { atalhosDosDias, blocosDosDias, DiasDoPrescrito } from './TreinoDoPrescrito';
import { usePrescricaoDaEpoca } from './usePrescricaoDaEpoca';

const SEM_PLANO: Record<'treino' | 'dieta', string> = { treino: 'treino publicado', dieta: 'dieta publicada' };

/** Recuo do `Cartao` no PC: o topo grudado o devolve para cobrir a largura toda do cartão ao rolar. */
const RECUO_DO_CARTAO = espaco(2.5);

/**
 * "Prescrição no envio" na revisão da atualização (bloco D, 2.2; reorganizado em `docs/planos/prescricao-no-envio-10-12.md`;
 * aba da área principal desde `docs/planos/revisao-atualizacao-telas-pequenas-11-12.md`): o treino e a dieta da pasta desta
 * atualização que o aluno via no envio (sem envio, os de agora), só leitura. Abas com a contagem num selo ("Treino 7"; a vazia apagada, mas clicável), numa faixa que rola quando não
 * cabem; aba sem permissão some e uma só vira título. Na linha de cima, o selo da versão e "Abrir no editor", com a mesma
 * altura. Busca o treino e a dieta ao abrir (a contagem das abas precisa dos dois); o erro de um tipo fica na aba
 * dele, com "Tentar de novo", e nunca derruba a tela.
 *
 * Sem rolagem própria: rola com a página. No PC (`curto` falso) as abas e os atalhos (dias, refeições) grudam no topo da
 * página ao rolar (`sticky`; o cabeçalho da tela rola junto, não há barra fixa; o cartão troca o `overflow: hidden` por `clip`, que recorta os cantos sem virar ele
 * mesmo a caixa da rolagem); no celular (`curto`), o tipo da série abreviado e nada gruda. `acao`: o botão da faixa do título
 * ("Ver ao lado", "Ver na aba"). `esticar`: o cartão cresce até a base da linha (ao lado das Respostas, sem faixa vazia).
 */
export function PrescritoDaAtualizacao({ atualizacao, curto, acao, esticar }: {
  atualizacao: Pick<Atualizacao, 'id' | 'pastaId' | 'enviadaEm'>;
  curto: boolean;
  acao?: ReactNode;
  esticar?: boolean;
}) {
  const { pastaId } = atualizacao;
  const { pode } = useSessao();
  const { cores, preferencias } = useTema();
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
  const dias = aba === 'treino' && versao ? treinoDoPrescrito(versao.conteudo, curto, preferencias) : [];
  const dieta = aba && aba !== 'treino' && versao ? dietaLida(versao.conteudo) : null;
  const secoes = aba === 'dieta' && dieta ? dietaDoPrescrito(dieta) : [];
  const estadoDosDias = useBlocosRecolhiveis(blocosDosDias(dias), versao?.id ?? '');
  const refeicoes = atalhosDasRefeicoes(secoes, curto);
  const estadoDasRefeicoes = useBlocosRecolhiveis(refeicoes.map((r) => r.chave), versao?.id ?? '');
  // Suplementos e medicação: os momentos não recolhem; o estado só guarda o nó de cada um para o atalho.
  const momentos = dieta && aba === 'suplementos' ? suplementosDoPrescrito(dieta) : dieta && aba === 'medicacao' ? medicacaoDoPrescrito(dieta) : [];
  const estadoDosMomentos = useBlocosRecolhiveis([], `${versao?.id ?? ''}|${aba ?? ''}`);
  if (!aba) return null;
  const titulo = tituloDoPrescrito(atualizacao.enviadaEm);
  const contagem = (a: AbaDoPrescrito) => {
    const v = versaoDe(TIPO_DA_ABA[a]);
    return contagemDaAba(a, v === undefined ? undefined : v?.conteudo ?? null);
  };
  const grudado = !curto && Platform.OS === 'web';
  // Até onde o dia para ao rolar: logo abaixo do topo grudado (PC) ou da barra do app (celular).
  const margem = grudado ? alturaDoTopo + espaco(1) : TOPO_DO_APOIO;
  return (
    <Cartao titulo={abas.length === 1 ? `${titulo}: ${ROTULO_DA_ABA_DO_PRESCRITO[aba]}` : titulo} descricao={descricaoDoPrescrito(atualizacao.enviadaEm)}
      acoes={acao} style={[grudado ? CORTE_SEM_ROLAGEM : null, esticar ? estilos.esticar : null]}>
      <View style={estilos.conteudo}>
        {versao ? (
          <View testID="versao-do-prescrito" style={estilos.versao}>
            <View style={estilos.selo}><Selo texto={`${versao.titulo} · versão ${versao.numero}`} pilula naAlturaDoBotao /></View>
            {/* Quem edita vai ao editor; quem só vê, à visualização, com o rótulo "Abrir" (3.1 do modo somente leitura). */}
            <Botao rotulo={abrirPlano(tipo, versao.planoId, pode).rotulo} tipo="secundario" tamanho="pequeno" style={estilos.abrir}
              aoTocar={() => router.push(abrirPlano(tipo, versao.planoId, pode).href as never)} />
          </View>
        ) : null}
        <View onLayout={(e) => setAlturaDoTopo(e.nativeEvent.layout.height)}
          style={[estilos.topo, grudado ? [GRUDADO, { backgroundColor: cores.superficie }] : null]}>
          {abas.length > 1 ? (
            <Abas fundo={cores.superficie} ativa={aba} aoMudar={setEscolhida} abas={abas.map((valor) => {
              const c = contagem(valor);
              return { valor, rotulo: ROTULO_DA_ABA_DO_PRESCRITO[valor], contagem: c?.numero ?? undefined, apagada: !!c?.vazia };
            })} />
          ) : null}
          {dias.length > 0 ? (
            <AtalhosDosBlocos atalhos={atalhosDosDias(dias)} estado={estadoDosDias} margem={margem} rotuloDoGrupo="Ir para o dia" recolher={{ genero: 'o', oQue: 'dias' }} />
          ) : null}
          {refeicoes.length > 0 ? (
            <AtalhosDosBlocos atalhos={refeicoes} estado={estadoDasRefeicoes} margem={margem} rotuloDoGrupo="Ir para a refeição" recolher={{ genero: 'a', oQue: 'refeições' }} />
          ) : null}
          {momentos.length > 1 ? (
            <AtalhosDosBlocos atalhos={atalhosDosMomentos(momentos)} estado={estadoDosMomentos} margem={margem} rotuloDoGrupo="Ir para o momento" />
          ) : null}
        </View>
        {!pastaId ? <Texto variante="suave">Esta atualização não tem pasta.</Texto> : null}
        {carga.erro ? <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} /> : null}
        {pastaId && !carga.erro && versao === undefined ? <Texto variante="suave">Carregando o que está prescrito…</Texto> : null}
        {versao === null ? <Texto variante="suave">{atualizacao.enviadaEm
          ? `A pasta desta atualização não tinha ${SEM_PLANO[tipo]} no envio.` : `A pasta desta atualização não tem ${SEM_PLANO[tipo]}.`}</Texto> : null}
        {versao && aba === 'treino' ? <DiasDoPrescrito dias={dias} estado={estadoDosDias} margem={margem} /> : null}
        {dieta && aba === 'dieta' ? <DietaDoPrescrito secoes={secoes} aguaLitros={dieta.aguaLitros} estado={estadoDasRefeicoes} margem={margem} /> : null}
        {dieta && aba === 'suplementos' ? <PorMomento grupos={momentos} estado={estadoDosMomentos} vazio="Nenhum suplemento na dieta publicada." /> : null}
        {dieta && aba === 'medicacao' ? <PorMomento grupos={momentos} estado={estadoDosMomentos} vazio="Nenhuma medicação ou ergogênico na dieta publicada." /> : null}
      </View>
    </Cartao>
  );
}

/** `position: sticky` e `overflow: clip` existem no react-native-web (CSS), mas não no tipo do React Native. */
const GRUDADO = { position: 'sticky', top: 0, zIndex: 1, marginHorizontal: -RECUO_DO_CARTAO, paddingHorizontal: RECUO_DO_CARTAO, paddingBottom: espaco(1) } as unknown as ViewStyle;
const CORTE_SEM_ROLAGEM = { overflow: 'clip' } as unknown as ViewStyle;

const estilos = StyleSheet.create({
  conteudo: { gap: espaco(2) },
  esticar: { flexGrow: 1 },
  topo: { gap: espaco(1) },
  // Selo à esquerda e botão encostado à direita, centrados na mesma altura (32, a do desenho do `Botao pequeno`).
  versao: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  selo: { flexShrink: 1, minWidth: 0 },
  abrir: { alignSelf: 'center', flexShrink: 0 },
});
