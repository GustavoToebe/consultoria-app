import { Check, ChevronDown } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { semAcento } from '../dominio/telas';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { Campo, MensagemDeErro } from './Campo';
import { Esqueleto } from './Esqueleto';
import { Folha } from './Folha';
import { sobre } from './sobre';
import { coresDoDesabilitado } from './desabilitado';
import { Texto } from './Texto';

export interface OpcaoDaFolha<T> {
  valor: T;
  rotulo: string;
  /** Linha pequena abaixo do rótulo. */
  detalhe?: string;
  /** Não pode ser escolhida: fica cinza e o `motivo` toma o lugar do `detalhe` (como o `motivo` da `Escolha`). */
  desabilitada?: boolean;
  motivo?: string;
}

interface Props<T> {
  rotulo: string;
  valor: T;
  opcoes: readonly OpcaoDaFolha<T>[];
  aoMudar: (valor: T) => void;
  /** Título da folha; padrão o rótulo. */
  titulo?: string;
  /** Texto do botão quando o valor não está nas opções (ex.: "Todas"). */
  rotuloDoValor?: string;
  /**
   * Busca no topo da folha. Sem `busca`, filtra as opções aqui (sem acento) quando há mais de oito; com `busca`
   * (valor e aoMudar) quem chama filtra, por exemplo pela API.
   */
  busca?: { valor: string; aoMudar: (texto: string) => void; rotulo?: string };
  /** Conteúdo depois da lista (paginação, erro, "Organizar..."). */
  rodape?: ReactNode;
  textoVazio?: string;
  /**
   * Valor digitado (ex.: hora fora da grade de 15 min): a busca local aparece sempre, com o `rotulo` dado, e o texto vira
   * uma opção no topo da lista (Enter escolhe) ou um aviso de por que não vale. A regra é de quem chama (`dominio/`).
   */
  digitado?: { rotulo: string; opcao: (texto: string) => { opcao: OpcaoDaFolha<T> } | { aviso: string } | null };
  /** Mostra o esqueleto no lugar de "nenhuma opção" enquanto as opções chegam. */
  carregando?: boolean;
  desabilitado?: boolean;
  /** Estilo do botão (ex.: `alignSelf: 'flex-end'` quando fica ao lado de um campo com rótulo). */
  style?: StyleProp<ViewStyle>;
  /**
   * Rótulo em cima do botão, como o do `Campo` (formulário em grade: Editar layout, 11/12), e o botão na largura toda só com
   * o valor. O nome acessível continua "Rótulo: valor. Escolher.". Sem isto, o rótulo vai dentro do botão (filtros).
   */
  rotuloEmCima?: boolean;
  /** O rótulo fica fora e quem chama o desenha (a ficha, lote F, com o `RotuloDoCampo`): o botão mostra só o valor. */
  rotuloFora?: boolean;
  /** Só o texto do valor, sem caixa nem seta ("Adicionar aluno" ao lado dos chips, na linha do topo da janela "Criar"). */
  soTexto?: boolean;
}

/** A partir de quantas opções a lista ganha busca própria. */
export const OPCOES_PARA_BUSCAR = 8;

/**
 * Escolha com muitas opções (pessoa da equipe, grupo muscular, aluno): um botão "Rótulo: valor" com cara de campo
 * (fundo `campo`, borda `bordaCampo` de 3:1, como o `select` do protótipo de 30/10) que abre uma folha
 * com busca e uma lista de rádio com alvo de 44 px. Substitui faixas de chips com quatro ou cinco linhas. Até oito
 * opções, sem busca, use `Escolha`.
 */
export function EscolhaEmFolha<T extends string | number | null>({
  rotulo, valor, opcoes, aoMudar, titulo, rotuloDoValor, busca, rodape, textoVazio = 'Nenhuma opção encontrada.', carregando, desabilitado, style,
  digitado, rotuloEmCima: emCima, rotuloFora, soTexto,
}: Props<T>) {
  // Com o rótulo fora, o botão é o mesmo do rótulo em cima (só o valor); o rótulo some daqui.
  const rotuloEmCima = emCima || rotuloFora || soTexto;
  const { cores } = useTema();
  const [aberta, setAberta] = useState(false);
  const [filtro, setFiltro] = useState('');
  const escolhida = opcoes.find((o) => o.valor === valor);
  const textoDoValor = escolhida?.rotulo ?? rotuloDoValor ?? '—';
  const comBuscaLocal = !busca && (!!digitado || opcoes.length > OPCOES_PARA_BUSCAR);
  const termo = semAcento(filtro.trim());
  const filtradas = comBuscaLocal && termo ? opcoes.filter((o) => semAcento(`${o.rotulo} ${o.detalhe ?? ''}`).includes(termo)) : opcoes;
  // O digitado vai no topo; se já é uma das opções, é ela (sem repetir).
  const doTexto = digitado && filtro.trim() ? digitado.opcao(filtro) : null;
  const opcaoDoTexto = doTexto && 'opcao' in doTexto ? (opcoes.find((o) => o.valor === doTexto.opcao.valor) ?? doTexto.opcao) : null;
  const avisoDoTexto = doTexto && 'aviso' in doTexto ? doTexto.aviso : null;
  const visiveis = opcaoDoTexto ? [opcaoDoTexto, ...filtradas.filter((o) => o.valor !== opcaoDoTexto.valor)] : filtradas;
  const fechar = () => {
    setAberta(false);
    setFiltro('');
  };
  const escolher = (v: T) => {
    aoMudar(v);
    fechar();
  };
  const botao = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${rotulo}: ${textoDoValor}. Escolher.`}
      accessibilityState={{ disabled: !!desabilitado, expanded: aberta }}
      disabled={desabilitado}
      onPress={() => setAberta(true)}
      style={(estado) => [estilos.botao, { borderColor: desabilitado ? coresDoDesabilitado(cores).borda : cores.bordaCampo, backgroundColor: desabilitado ? coresDoDesabilitado(cores).fundo : sobre(estado) ? cores.sobre : cores.campo }, rotuloEmCima ? estilos.botaoLargo : null, soTexto ? [estilos.soTexto, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }] : null, style]}>
      <Texto style={[estilos.textoBotao, rotuloEmCima ? estilos.valorEmCima : null, soTexto ? estilos.textoSolto : null]} numberOfLines={1} cor={desabilitado || soTexto ? cores.textoSuave : undefined}>
        {rotuloEmCima ? null : <Texto variante="suave" style={estilos.rotuloDentro}>{rotulo}: </Texto>}
        {textoDoValor}
      </Texto>
      {/* Valor em semi e seta na cor do texto dizem "dá para abrir": no claro, o fundo do campo é quase o do desabilitado. */}
      {soTexto ? null : <ChevronDown size={18} color={desabilitado ? coresDoDesabilitado(cores).texto : cores.texto} strokeWidth={desabilitado ? 2 : 2.5} />}
    </Pressable>
  );
  return (
    <>
      {emCima && !rotuloFora ? (
        <View style={estilos.comRotulo}>
          {/* O rótulo visível fica fora da leitura: o nome do botão já começa por ele (WCAG 2.5.3). */}
          <Texto variante="rotulo" cor={cores.texto} accessible={false} aria-hidden>{rotulo}</Texto>
          {botao}
        </View>
      ) : botao}
      {aberta ? (
        <Folha visivel titulo={titulo ?? rotulo} aoFechar={fechar}>
          {busca ? <Campo rotulo={busca.rotulo ?? 'Buscar'} valor={busca.valor} aoMudar={busca.aoMudar} autoCorrect={false} /> : null}
          {comBuscaLocal ? <Campo rotulo={digitado?.rotulo ?? 'Buscar'} valor={filtro} aoMudar={setFiltro} autoCorrect={false}
            onSubmitEditing={opcaoDoTexto && !opcaoDoTexto.desabilitada ? () => escolher(opcaoDoTexto.valor) : undefined} /> : null}
          {avisoDoTexto ? <MensagemDeErro erro={avisoDoTexto} /> : null}
          <View accessibilityRole="radiogroup" accessibilityLabel={rotulo} style={estilos.lista}>
            {visiveis.length === 0 ? (carregando ? <Esqueleto texto="Carregando opções" cartoes={2} /> : <Texto variante="suave">{textoVazio}</Texto>) : null}
            {visiveis.map((o) => {
              const ativa = o.valor === valor;
              const detalhe = o.desabilitada ? (o.motivo ?? o.detalhe) : o.detalhe;
              const cinza = o.desabilitada ? coresDoDesabilitado(cores) : null;
              return (
                <Pressable
                  key={String(o.valor)}
                  accessibilityRole="radio"
                  accessibilityLabel={detalhe ? `${o.rotulo}, ${detalhe}` : o.rotulo}
                  accessibilityState={{ checked: ativa, disabled: !!o.desabilitada }}
                  aria-checked={ativa}
                  disabled={o.desabilitada}
                  onPress={() => escolher(o.valor)}
                  // Web: o Pressable com papel `radio` só trata Enter; o Espaço (padrão ARIA) escolhe também, sem rolar a página.
                  {...(Platform.OS === 'web' ? ({ onKeyDown: (e: { key: string; repeat?: boolean; preventDefault: () => void }) => { if (e.key === ' ') { e.preventDefault(); if (!e.repeat && !o.desabilitada) escolher(o.valor); } } } as object) : null)}
                  style={(estado) => [estilos.opcao, cinza ? { borderColor: cinza.borda, backgroundColor: cinza.fundo }
                    : { borderColor: ativa ? cores.bordaCampo : cores.divisor, backgroundColor: ativa ? cores.sobre : sobre(estado) ? cores.superficie2 : cores.superficie }]}>
                  <View style={estilos.textosOpcao}>
                    <Texto style={[estilos.rotuloOpcao, { color: cinza ? cinza.texto : cores.texto }]}>{o.rotulo}</Texto>
                    {detalhe ? <Texto variante="pequeno">{detalhe}</Texto> : null}
                  </View>
                  {ativa ? <Check size={18} color={cores.texto} strokeWidth={2.5} /> : null}
                </Pressable>
              );
            })}
          </View>
          {rodape}
        </Folha>
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  botao: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    minHeight: ALVO_TOQUE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
    paddingHorizontal: espaco(1.5),
    borderWidth: 1,
    borderRadius: RAIO_CONTROLE,
  },
  textoBotao: { fontFamily: fontes.semi, fontSize: 15, flexShrink: 1 },
  comRotulo: { gap: espaco(0.5) },
  botaoLargo: { alignSelf: 'stretch' },
  rotuloDentro: { fontFamily: fontes.normal, fontSize: 15 },
  valorEmCima: { flex: 1 },
  soTexto: { alignSelf: 'auto', borderWidth: 0, paddingHorizontal: espaco(0.5) },
  textoSolto: { fontFamily: fontes.normal, fontSize: 16 },
  lista: { gap: espaco(0.75) },
  opcao: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.75), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textosOpcao: { flex: 1, gap: 1 },
  rotuloOpcao: { fontFamily: fontes.semi },
});
