import { router } from 'expo-router';
import { TriangleAlert } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import type { Atualizacao, TipoPlano } from '../../api/tipos';
import { TOPO_DO_APOIO } from '../../dominio/arranjoPrincipalComApoio';
import {
  abasDoPrescrito, contagemDaAba, descricaoDoPrescrito, dietaDoPrescrito, dietaLida, medicacaoDoPrescrito, mobilidadeDoPrescrito,
  ROTULO_DA_ABA_DO_PRESCRITO, suplementosDoPrescrito, TIPO_DA_ABA, tituloDoPrescrito, treinoDoPrescrito, versaoMudouDepoisDoEnvio,
  type AbaDoPrescrito,
} from '../../dominio/prescritoDaAtualizacao';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { LinkTexto } from '../../ui/LinkTexto';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { abrirPlano, rotaDaVisualizacao } from '../../dominio/permissoes';
import { AtalhosDosBlocos, useBlocosRecolhiveis } from './BlocosDoPrescrito';
import { atalhosDasRefeicoes, atalhosDosMomentos, DietaDoPrescrito, PorMomento } from './DietaDoPrescrito';
import { atalhosDosDias, DiasDoPrescrito } from './TreinoDoPrescrito';
import { usePrescricaoDaEpoca } from './usePrescricaoDaEpoca';

const SEM_PLANO: Record<TipoPlano, string> = { treino: 'treino publicado', dieta: 'dieta publicada', mobilidade: 'mobilidade publicada' };

/** Recuo do `Cartao` no PC: o topo grudado o devolve para cobrir a largura toda do cartão ao rolar. */
const RECUO_DO_CARTAO = espaco(2.5);

/**
 * "Prescrição no envio" na revisão da atualização (`docs/planos/prescricao-no-envio-22-12.md`; antes, o bloco D, 2.2, e
 * `docs/planos/prescricao-no-envio-10-12.md`): o treino, a dieta e a mobilidade da pasta desta atualização que o aluno via no
 * envio (sem envio, os de agora), só leitura. Na faixa do título, a versão ao lado do nome, o previsto e o enviado, e à
 * direita `acao` ("Ver ao lado", "Ver na aba") e "Abrir no editor". Abas com a contagem num selo ("Treino 5"; a vazia
 * apagada, mas clicável), numa faixa que rola quando não cabem; aba sem permissão some e uma só vira título. Cada sessão,
 * refeição ou momento é um cartão, em colunas pela largura (`BlocosEmColunas`). Se a versão publicada agora é outra, um aviso
 * leva à atual. Busca tudo ao abrir (a contagem das abas precisa); o erro de um tipo fica na aba dele, com "Tentar de novo",
 * e nunca derruba a tela.
 *
 * Sem rolagem própria: rola com a página. No PC (`curto` falso) as abas e os atalhos (dias, refeições) grudam no topo da
 * página ao rolar (`sticky`; o cabeçalho da tela rola junto, não há barra fixa; o cartão troca o `overflow: hidden` por `clip`, que recorta os cantos sem virar ele
 * mesmo a caixa da rolagem); no celular (`curto`), o tipo da série abreviado e nada gruda. Os atalhos só aparecem quando a
 * lista passa da altura da janela. `aoLado`: o painel estreito ao lado das Respostas, com os cartões em uma coluna e o cartão
 * crescendo até a base da linha (sem faixa vazia).
 */
export function PrescritoDaAtualizacao({ atualizacao, curto, acao, aoLado }: {
  atualizacao: Pick<Atualizacao, 'id' | 'pastaId' | 'enviadaEm' | 'dataAtualizacao'>;
  curto: boolean;
  acao?: ReactNode;
  aoLado?: boolean;
}) {
  const { pastaId, enviadaEm } = atualizacao;
  const { pode, temFuncionalidade } = useSessao();
  const { cores, preferencias } = useTema();
  const janela = useWindowDimensions();
  const abas = abasDoPrescrito(pode, temFuncionalidade('MOBILIDADE'));
  const [escolhida, setEscolhida] = useState<AbaDoPrescrito | null>(null);
  const [variacao, setVariacao] = useState<string | null>(null);
  const [alturaDoTopo, setAlturaDoTopo] = useState(0);
  const [alturaDaLista, setAlturaDaLista] = useState(0);
  const aba = escolhida && abas.includes(escolhida) ? escolhida : abas[0] ?? null;
  const cargas = {
    treino: usePrescricaoDaEpoca(atualizacao, abas.includes('treino') ? 'treino' : null),
    dieta: usePrescricaoDaEpoca(atualizacao, abas.includes('dieta') ? 'dieta' : null),
    mobilidade: usePrescricaoDaEpoca(atualizacao, abas.includes('mobilidade') ? 'mobilidade' : null),
  };
  // undefined = buscando (ou ainda com a resposta de outra atualização)
  const respostaDe = (t: TipoPlano) => (cargas[t].erro || cargas[t].dadosDeOutraChave ? undefined : cargas[t].dados);
  const tipo = aba ? TIPO_DA_ABA[aba] : 'treino';
  const carga = cargas[tipo];
  const resposta = respostaDe(tipo);
  // null = nada publicado na pasta até o envio
  const versao = resposta && (resposta.versao ?? null);
  const mudou = versaoMudouDepoisDoEnvio(enviadaEm, resposta);
  const treino = aba === 'treino' && versao ? treinoDoPrescrito(versao.conteudo, curto, preferencias) : null;
  const dias = treino?.dias ?? (aba === 'mobilidade' && versao ? mobilidadeDoPrescrito(versao.conteudo) : []);
  const folgas = treino?.folgas ?? [];
  const dieta = tipo === 'dieta' && versao ? dietaLida(versao.conteudo) : null;
  const secoes = aba === 'dieta' && dieta ? dietaDoPrescrito(dieta) : [];
  const secao = secoes.find((s) => s.chave === variacao) ?? secoes[0];
  const refeicoes = secao?.refeicoes ?? [];
  const momentos = dieta && aba === 'suplementos' ? suplementosDoPrescrito(dieta) : dieta && aba === 'medicacao' ? medicacaoDoPrescrito(dieta) : [];
  const estadoDosDias = useBlocosRecolhiveis(dias.map((d) => d.chave), versao?.id ?? '');
  const estadoDasRefeicoes = useBlocosRecolhiveis(refeicoes.map((r) => r.chave), versao?.id ?? '');
  // Suplementos e medicação: os momentos não recolhem; o estado só guarda o nó de cada um para o atalho.
  const estadoDosMomentos = useBlocosRecolhiveis([], `${versao?.id ?? ''}|${aba ?? ''}`);
  if (!aba) return null;
  const titulo = tituloDoPrescrito(enviadaEm);
  const contagem = (a: AbaDoPrescrito) => {
    const r = respostaDe(TIPO_DA_ABA[a]);
    return contagemDaAba(a, r && (r.versao?.conteudo ?? null));
  };
  const nada = enviadaEm ? 'Nada prescrito no envio' : 'Nada prescrito agora';
  const vazia = !!versao && !!contagem(aba)?.vazia;
  const grudado = !curto && Platform.OS === 'web';
  // Até onde o dia para ao rolar: logo abaixo do topo grudado (PC) ou da barra do app (celular).
  const margem = grudado ? alturaDoTopo + espaco(1) : TOPO_DO_APOIO;
  // Coube tudo na janela: sem atalhos. Com algum cartão fechado eles ficam (é onde se expande tudo de novo).
  const naoCabe = alturaDaLista > janela.height - TOPO_DO_APOIO;
  const comAtalhos = (estado: typeof estadoDosDias) => naoCabe || estado.fechados.size > 0;
  const editor = versao ? abrirPlano(tipo, versao.planoId, pode) : null;
  return (
    <Cartao titulo={abas.length === 1 ? `${titulo}: ${ROTULO_DA_ABA_DO_PRESCRITO[aba]}` : titulo} descricao={descricaoDoPrescrito(atualizacao)}
      aoLadoDoTitulo={versao ? <View testID="versao-do-prescrito" style={estilos.versao}><Selo texto={`${versao.titulo} · versão ${versao.numero}`} pilula /></View> : undefined}
      acoes={acao || editor ? (
        <>
          {acao}
          {/* Quem edita vai ao editor; quem só vê, à visualização, com o rótulo "Abrir" (3.1 do modo somente leitura). */}
          {editor ? <Botao rotulo={editor.rotulo} tipo="secundario" tamanho="pequeno" style={acao ? ACAO_DO_TOPO : undefined} aoTocar={() => router.push(editor.href as never)} /> : null}
        </>
      ) : undefined}
      style={[grudado ? CORTE_SEM_ROLAGEM : null, aoLado ? estilos.esticar : null]}>
      <View style={estilos.conteudo}>
        <View onLayout={(e) => setAlturaDoTopo(e.nativeEvent.layout.height)}
          style={[estilos.topo, grudado ? [GRUDADO, { backgroundColor: cores.superficie }] : null]}>
          {abas.length > 1 ? (
            <Abas fundo={cores.superficie} ativa={aba} aoMudar={setEscolhida} abas={abas.map((valor) => {
              const c = contagem(valor);
              return { valor, rotulo: ROTULO_DA_ABA_DO_PRESCRITO[valor], contagem: c?.numero ?? undefined, apagada: !!c?.vazia };
            })} />
          ) : null}
          {dias.length > 0 && comAtalhos(estadoDosDias) ? (
            <AtalhosDosBlocos atalhos={atalhosDosDias(dias, aba === 'mobilidade')} estado={estadoDosDias} margem={margem}
              rotuloDoGrupo={aba === 'mobilidade' ? 'Ir para a seção' : 'Ir para o dia'}
              recolher={aba === 'mobilidade' ? { genero: 'a', oQue: 'seções' } : { genero: 'o', oQue: 'dias' }} />
          ) : null}
          {refeicoes.length > 0 && comAtalhos(estadoDasRefeicoes) ? (
            <AtalhosDosBlocos atalhos={atalhosDasRefeicoes(refeicoes, curto)} estado={estadoDasRefeicoes} margem={margem} rotuloDoGrupo="Ir para a refeição" recolher={{ genero: 'a', oQue: 'refeições' }} />
          ) : null}
          {momentos.length > 1 && naoCabe ? (
            <AtalhosDosBlocos atalhos={atalhosDosMomentos(momentos)} estado={estadoDosMomentos} margem={margem} rotuloDoGrupo="Ir para o momento" />
          ) : null}
        </View>
        {mudou ? (
          <View role="note" testID="plano-mudou" style={[estilos.aviso, { backgroundColor: cores.atencaoSuave, borderColor: cores.atencao }]}>
            <TriangleAlert size={16} color={cores.atencao} strokeWidth={2} aria-hidden />
            <Texto cor={cores.texto} style={estilos.textoDoAviso}>O plano mudou depois deste envio.</Texto>
            <LinkTexto texto="Ver a versão atual" href={rotaDaVisualizacao(tipo, mudou.planoId) as never} />
          </View>
        ) : null}
        {!pastaId ? <Texto variante="suave">Esta atualização não tem pasta.</Texto> : null}
        {carga.erro ? <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} /> : null}
        {pastaId && !carga.erro && versao === undefined ? <Texto variante="suave">Carregando o que está prescrito…</Texto> : null}
        {versao === null ? <Texto variante="suave">{`${nada}: a pasta desta atualização não ${enviadaEm ? 'tinha' : 'tem'} ${SEM_PLANO[tipo]}.`}</Texto> : null}
        {vazia ? <Texto variante="suave">{`${nada}.`}</Texto> : null}
        {versao && !vazia ? (
          <View onLayout={(e) => setAlturaDaLista(e.nativeEvent.layout.height)}>
            {tipo !== 'dieta' ? <DiasDoPrescrito dias={dias} folgas={folgas} estado={estadoDosDias} margem={margem} umaColuna={aoLado} /> : null}
            {dieta && secao ? <DietaDoPrescrito secoes={secoes} secao={secao} aoMudarSecao={setVariacao} aguaLitros={dieta.aguaLitros} estado={estadoDasRefeicoes} margem={margem} umaColuna={aoLado} /> : null}
            {momentos.length > 0 ? <PorMomento grupos={momentos} estado={estadoDosMomentos} umaColuna={aoLado} /> : null}
          </View>
        ) : null}
      </View>
    </Cartao>
  );
}

/** "Ver ao lado" e "Abrir no editor" (ou "Abrir") lado a lado com a mesma largura, a do rótulo maior. */
export const ACAO_DO_TOPO: ViewStyle = { minWidth: 112, flexDirection: 'column', alignItems: 'stretch' };

/** `position: sticky` e `overflow: clip` existem no react-native-web (CSS), mas não no tipo do React Native. */
const GRUDADO = { position: 'sticky', top: 0, zIndex: 1, marginHorizontal: -RECUO_DO_CARTAO, paddingHorizontal: RECUO_DO_CARTAO, paddingBottom: espaco(1) } as unknown as ViewStyle;
const CORTE_SEM_ROLAGEM = { overflow: 'clip' } as unknown as ViewStyle;

const estilos = StyleSheet.create({
  conteudo: { gap: espaco(2) },
  esticar: { flexGrow: 1 },
  topo: { gap: espaco(1) },
  versao: { flexShrink: 1, minWidth: 0 },
  aviso: { alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.25), paddingVertical: espaco(0.5) },
  textoDoAviso: { flexShrink: 1 },
});
