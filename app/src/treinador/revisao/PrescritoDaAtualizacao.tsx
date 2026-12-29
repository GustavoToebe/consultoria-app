import { router } from 'expo-router';
import { TriangleAlert } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import type { Atualizacao, TipoPlano } from '../../api/tipos';
import { abrirPlano, rotaDaVisualizacao } from '../../dominio/permissoes';
import {
  abasDoPrescrito, contagemDaAba, descricaoDoPrescrito, dietaLida, listaEDetalhe, medicacaoDoPrescrito,
  ROTULO_DA_ABA_DO_PRESCRITO, suplementosDoPrescrito, TIPO_DA_ABA, tituloDoPrescrito, versaoMudouDepoisDoEnvio,
  type AbaDoPrescrito,
} from '../../dominio/prescritoDaAtualizacao';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { ProvedorDoFundoDaArea } from '../../ui/fundoDaArea';
import { LinkTexto } from '../../ui/LinkTexto';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { ID_DA_BARRA, semFocoDebaixoDaBarra } from '../plano/TelaDoEditor';
import { DietaDoPrescrito, PorMomento } from './DietaDoPrescrito';
import { MobilidadeDoPrescrito } from './MobilidadeDoPrescrito';
import { TreinoDoPrescrito } from './TreinoDoPrescrito';
import { usePrescricaoDaEpoca } from './usePrescricaoDaEpoca';

const SEM_PLANO: Record<TipoPlano, string> = { treino: 'treino publicado', dieta: 'dieta publicada', mobilidade: 'mobilidade publicada' };

/** Recuo do `Cartao` no PC: o topo grudado o devolve para cobrir a largura toda do cartão ao rolar. */
const RECUO_DO_CARTAO = espaco(2.5);

/**
 * "Prescrição no envio" na revisão da atualização (`docs/planos/prescricao-no-envio-22-12.md`, decisão de 29/12): o treino, a
 * dieta e a mobilidade da pasta desta atualização que o aluno via no envio (sem envio, os de agora), só leitura e nas mesmas
 * peças da tela do treino em leitura. No topo, o plano, a versão, o previsto e o enviado, e à direita `acao` ("Ver ao lado",
 * "Ver na aba") e "Abrir no editor". Abas com a contagem num selo; a vazia apagada, com 0, mas clicável; aba sem permissão
 * some e uma só vira título. Se a versão publicada agora é outra, um aviso leva à atual. Busca tudo ao abrir (a contagem das
 * abas precisa); o erro de um tipo fica na aba dele, com "Tentar de novo", e nunca derruba a tela.
 *
 * No PC, a lista à esquerda e o item aberto à direita, pela largura medida (`listaEDetalhe`), e as abas grudam no topo ao
 * rolar (`sticky`; o cartão troca o `overflow: hidden` por `clip`, que recorta os cantos sem virar ele mesmo a caixa da
 * rolagem). No celular (`curto`) e no painel ao lado das Respostas (`aoLado`, que cresce até a base da linha), uma coluna, com
 * cada item abrindo e fechando. Sem rolagem própria: rola com a página.
 */
export function PrescritoDaAtualizacao({ atualizacao, curto, acao, aoLado = false }: {
  atualizacao: Pick<Atualizacao, 'id' | 'pastaId' | 'enviadaEm' | 'dataAtualizacao'>;
  curto: boolean;
  acao?: ReactNode;
  aoLado?: boolean;
}) {
  const { pastaId, enviadaEm } = atualizacao;
  const { pode, temFuncionalidade } = useSessao();
  const { cores } = useTema();
  const abas = abasDoPrescrito(pode, temFuncionalidade('MOBILIDADE'));
  const [escolhida, setEscolhida] = useState<AbaDoPrescrito | null>(null);
  // A sessão, a variação e a seção abertas, por versão: trocar de aba e voltar cai no mesmo dia.
  const [lugares, setLugares] = useState<Record<string, string>>({});
  const [largura, setLargura] = useState<number | null>(null);
  const aba = escolhida && abas.includes(escolhida) ? escolhida : abas[0] ?? null;
  const cargas = {
    treino: usePrescricaoDaEpoca(atualizacao, abas.includes('treino') ? 'treino' : null),
    dieta: usePrescricaoDaEpoca(atualizacao, abas.includes('dieta') ? 'dieta' : null),
    mobilidade: usePrescricaoDaEpoca(atualizacao, abas.includes('mobilidade') ? 'mobilidade' : null),
  };
  const grudado = !curto && Platform.OS === 'web';
  const comAbas = abas.length > 1;
  const barra = useRef<View>(null);
  useEffect(() => (grudado && comAbas ? semFocoDebaixoDaBarra(barra.current as unknown as HTMLElement | null) : undefined), [grudado, comAbas]);
  if (!aba) return null;
  // undefined = buscando (ou ainda com a resposta de outra atualização)
  const respostaDe = (t: TipoPlano) => (cargas[t].erro || cargas[t].dadosDeOutraChave ? undefined : cargas[t].dados);
  const tipo = TIPO_DA_ABA[aba];
  const carga = cargas[tipo];
  const resposta = respostaDe(tipo);
  // null = nada publicado na pasta até o envio
  const versao = resposta && (resposta.versao ?? null);
  const mudou = versaoMudouDepoisDoEnvio(enviadaEm, resposta);
  const contagem = (a: AbaDoPrescrito) => {
    const r = respostaDe(TIPO_DA_ABA[a]);
    return contagemDaAba(a, r && (r.versao?.conteudo ?? null));
  };
  const nada = enviadaEm ? 'Nada prescrito no envio' : 'Nada prescrito agora';
  const vazia = !!versao && !!contagem(aba)?.vazia;
  const umaColuna = curto || aoLado;
  const duas = listaEDetalhe(largura, umaColuna);
  const editor = versao ? abrirPlano(tipo, versao.planoId, pode) : null;
  const lugar = versao ? lugares[versao.id] : undefined;
  const irPara = (uid: string) => { if (versao) setLugares((antes) => ({ ...antes, [versao.id]: uid })); };
  const conteudo = () => {
    if (!versao || vazia) return null;
    if (aba === 'suplementos') return <PorMomento grupos={suplementosDoPrescrito(dietaLida(versao.conteudo))} />;
    if (aba === 'medicacao') return <PorMomento grupos={medicacaoDoPrescrito(dietaLida(versao.conteudo))} />;
    if (aba === 'mobilidade') return <MobilidadeDoPrescrito key={versao.id} conteudo={versao.conteudo} secaoUid={lugar} aoMudarSecao={irPara} />;
    // As colunas dependem da largura: sem a medida, nada (um quadro), em vez de desenhar uma coluna e pular para duas.
    if (!umaColuna && largura === null) return null;
    return aba === 'dieta'
      ? <DietaDoPrescrito key={versao.id} conteudo={versao.conteudo} duas={duas} secaoUid={lugar} aoMudarSecao={irPara} />
      : <TreinoDoPrescrito key={versao.id} conteudo={versao.conteudo} duas={duas} sessaoUid={lugar} aoMudarSessao={irPara} />;
  };
  // No PC, tudo do topo numa linha: o plano, a versão e as datas. No estreito, o plano desce para a linha de baixo.
  const titulo = tituloDoPrescrito(enviadaEm);
  const descricao = descricaoDoPrescrito(atualizacao);
  return (
    <Cartao titulo={abas.length === 1 ? `${titulo}: ${ROTULO_DA_ABA_DO_PRESCRITO[aba]}` : versao && !umaColuna ? versao.titulo : titulo}
      descricao={umaColuna ? [versao?.titulo, versao && `Versão ${versao.numero}`, descricao].filter(Boolean).join(' · ') : undefined}
      aoLadoDoTitulo={umaColuna ? undefined : (
        <>
          {versao && abas.length === 1 ? <Texto variante="suave">{versao.titulo}</Texto> : null}
          {versao ? <Selo texto={`Versão ${versao.numero}`} pilula /> : null}
          <Texto variante="suave" style={estilos.quebra}>{descricao}</Texto>
        </>
      )}
      acoes={acao || editor ? (
        <>
          {acao}
          {/* Quem edita vai ao editor; quem só vê, à visualização, com o rótulo "Abrir" (3.1 do modo somente leitura). */}
          {editor ? <Botao rotulo={editor.rotulo} tipo="secundario" tamanho="pequeno" style={acao ? ACAO_DO_TOPO : undefined} aoTocar={() => router.push(editor.href as never)} /> : null}
        </>
      ) : undefined}
      style={[grudado ? CORTE_SEM_ROLAGEM : null, aoLado ? estilos.esticar : null]}>
      <ProvedorDoFundoDaArea value={cores.superficie}>
        <View testID="prescrito" style={estilos.conteudo} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
          {comAbas ? (
            <View ref={barra} nativeID={grudado && !aoLado ? ID_DA_BARRA : undefined} style={grudado ? [GRUDADO, { backgroundColor: cores.superficie }] : null}>
              <Abas fundo={cores.superficie} ativa={aba} aoMudar={setEscolhida} abas={abas.map((valor) => {
                const c = contagem(valor);
                return { valor, rotulo: ROTULO_DA_ABA_DO_PRESCRITO[valor], contagem: c?.numero, apagada: !!c?.vazia };
              })} />
            </View>
          ) : null}
          {mudou ? (
            <View role="note" testID="plano-mudou" style={[estilos.aviso, { backgroundColor: cores.atencaoSuave, borderColor: cores.atencao }]}>
              <TriangleAlert size={16} color={cores.atencao} strokeWidth={2} aria-hidden />
              <Texto cor={cores.texto} style={estilos.quebra}>O plano mudou depois deste envio.</Texto>
              <LinkTexto texto="Ver a versão atual" href={rotaDaVisualizacao(tipo, mudou.planoId) as never} />
            </View>
          ) : null}
          {!pastaId ? <Texto variante="suave">Esta atualização não tem pasta.</Texto> : null}
          {carga.erro ? <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} /> : null}
          {pastaId && !carga.erro && versao === undefined ? <Esqueleto texto="Carregando o que está prescrito" /> : null}
          {versao === null ? <Texto variante="suave">{`${nada}: a pasta desta atualização não ${enviadaEm ? 'tinha' : 'tem'} ${SEM_PLANO[tipo]}.`}</Texto> : null}
          {vazia ? <Texto variante="suave">{`${nada}.`}</Texto> : null}
          {conteudo()}
        </View>
      </ProvedorDoFundoDaArea>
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
  aviso: { alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.25), paddingVertical: espaco(0.5) },
  quebra: { flexShrink: 1 },
});
