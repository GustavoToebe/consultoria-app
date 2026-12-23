import { ChevronDown, Plus, Repeat, Trash2, TriangleAlert } from 'lucide-react-native';
import { useRef } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';

import type { Exame, SerieDoMarcador } from '../api/exames';
import {
  anteriorDoMarcador, avisoDaUnidade, comMarcadores, GRUPOS_DE_MARCADORES, linhaVazia, LIMITES_DO_EXAME, marcadorPeloNome, TEXTO_CONFIRA_NO_LAUDO, textoDoAnterior,
  type LinhaDoRascunho, type MarcadorConhecido,
} from '../dominio/exames';
import { plural } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { CaixaSelecao } from '../ui/CaixaSelecao';
import { Campo } from '../ui/Campo';
import { EscolhaSuspensa } from '../ui/EscolhaSuspensa';
import { IconeBotao } from '../ui/IconeBotao';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Texto } from '../ui/Texto';
import { CampoComSugestoes } from './CampoComSugestoes';

type Coluna = 'nome' | 'valor' | 'unidade' | 'faixa';

/** A partir daqui as quatro colunas, o anterior e a lixeira cabem numa linha com o nome inteiro; abaixo, cada linha é um cartão. */
const LARGURA_DA_TABELA = 960;

const OPCOES_DE_GRUPO = GRUPOS_DE_MARCADORES.map((g) => ({ valor: g.nome as string | null, rotulo: g.nome, detalhe: plural(g.marcadores.length, 'marcador', 'marcadores') }));

/**
 * Os valores do laudo, para digitar rápido: no PC uma tabela, no celular um cartão por linha. Enter anda para o próximo campo e, no
 * último, para a próxima linha (ou cria uma): o laudo inteiro sem mouse. O resultado anterior aparece ao lado em cinza, sem seta
 * nem cor, e a unidade diferente da anterior só avisa: o app não converte, não compara e não interpreta.
 */
export function TabelaDeMarcadores({ linhas, aoMudar, erros, conhecidos, series, ultimo, dataDaColeta, abertoId, hoje, marcadasNoLaudo, desabilitado }: {
  linhas: readonly LinhaDoRascunho[];
  aoMudar: (mudanca: (linhas: readonly LinhaDoRascunho[]) => LinhaDoRascunho[]) => void;
  /** Mensagem do campo do nome, pela chave da linha. */
  erros: Record<string, string>;
  conhecidos: readonly MarcadorConhecido[];
  series: readonly SerieDoMarcador[];
  /** O exame de "Repetir marcadores do último exame"; sem ele, o botão não existe. */
  ultimo: Exame | undefined;
  /** ISO; nula enquanto a data não está completa. */
  dataDaColeta: string | null;
  abertoId: string | null;
  hoje: string;
  /** Linhas em que o laudo já marcava "fora da faixa" ao abrir: só elas oferecem corrigir a marca. */
  marcadasNoLaudo: ReadonlySet<string>;
  desabilitado: boolean;
}) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { width } = useWindowDimensions();
  const campos = useRef(new Map<string, TextInput>());
  const aFocar = useRef<string | null>(null);
  const tabela = width >= LARGURA_DA_TABELA;
  const comAnterior = series.some((s) => s.pontos.some((p) => p.exameId !== abertoId));
  const nomes = conhecidos.map((m) => m.nome);
  const cheia = linhas.length >= LIMITES_DO_EXAME.marcadores;

  const guardar = (chave: string, coluna: Coluna) => (no: TextInput | null) => {
    if (no) campos.current.set(`${chave}:${coluna}`, no);
    else campos.current.delete(`${chave}:${coluna}`);
  };
  // No próximo quadro: a linha nova já está na tela.
  const focar = (chave: string, coluna: Coluna) => requestAnimationFrame(() => campos.current.get(`${chave}:${coluna}`)?.focus());
  const mudarLinha = (chave: string, parte: Partial<LinhaDoRascunho>) => aoMudar((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...parte } : l)));

  const adicionar = () => {
    // Uma linha em branco basta: em vez de empilhar outra, o foco volta para ela.
    const branca = linhas.find((l) => !l.nome.trim() && !l.valor.trim());
    const nova = branca ?? linhaVazia();
    if (!branca) aoMudar((ls) => [...ls, nova]);
    focar(nova.chave, 'nome');
  };
  /** Enter no último campo da linha: a próxima linha (no valor, se o nome já veio pronto) ou uma nova. */
  const avancarDaLinha = (i: number) => {
    const proxima = linhas[i + 1];
    if (proxima) focar(proxima.chave, proxima.nome.trim() ? 'valor' : 'nome');
    else if (!cheia) adicionar();
  };
  const remover = (i: number) => {
    const vizinha = linhas[i + 1] ?? linhas[i - 1];
    aoMudar((ls) => ls.filter((l) => l.chave !== linhas[i].chave));
    // No celular, focar um campo abriria o teclado sem a pessoa pedir.
    if (vizinha && Platform.OS === 'web' && tabela) focar(vizinha.chave, 'valor');
  };
  const juntar = (marcadores: readonly MarcadorConhecido[], origem: string) => {
    const r = comMarcadores(linhas, marcadores);
    aFocar.current = r.novas[0] ?? null;
    if (r.novas.length === 0) {
      avisar(cheia ? `Use até ${LIMITES_DO_EXAME.marcadores} marcadores por exame.` : `Os marcadores ${origem} já estão na tabela.`);
      return;
    }
    aoMudar(() => r.linhas);
  };
  const focarJuntados = () => { if (aFocar.current) focar(aFocar.current, 'valor'); };

  const cabecalho = (
    <View style={estilos.linhaDaTabela} aria-hidden>
      <Texto variante="rotulo" style={estilos.colunaDoNome}>Marcador</Texto>
      <Texto variante="rotulo" style={estilos.colunaDoValor}>Valor</Texto>
      {comAnterior ? <View style={estilos.colunaDoAnterior} /> : null}
      <Texto variante="rotulo" style={estilos.colunaDaUnidade}>Unidade</Texto>
      <Texto variante="rotulo" style={estilos.colunaDaFaixa}>Referência do laudo (opcional)</Texto>
      <View style={estilos.colunaDaLixeira} />
    </View>
  );

  return (
    <View style={estilos.pilha}>
      {tabela && linhas.length > 0 ? cabecalho : null}
      {linhas.length > 0 ? (
        <View role="list" aria-label="Marcadores do exame" style={tabela ? estilos.linhasDaTabela : estilos.pilha}>
          {linhas.map((l, i) => {
            const n = i + 1;
            const anterior = anteriorDoMarcador(series, l.nome, dataDaColeta, abertoId);
            const daUnidade = avisoDaUnidade(l.unidade, anterior);
            const nome = (
              <CampoComSugestoes ref={guardar(l.chave, 'nome')} rotulo="Marcador" rotuloOculto={tabela} rotuloAcessivel={`Nome do marcador ${n}`} valor={l.nome}
                aoMudar={(v) => mudarLinha(l.chave, { nome: v })} nomes={nomes} criar maxLength={LIMITES_DO_EXAME.nome} erro={erros[l.chave]} placeholder="Ex.: Glicose"
                aoConfirmar={(v) => mudarLinha(l.chave, { nome: v, unidade: l.unidade.trim() ? l.unidade : marcadorPeloNome(conhecidos, v)?.unidade ?? '' })}
                aoAvancar={() => focar(l.chave, 'valor')} />
            );
            const valor = (
              <Campo ref={guardar(l.chave, 'valor')} rotulo="Valor" rotuloOculto={tabela} rotuloAcessivel={`Valor do marcador ${n}`} valor={l.valor} numerico
                aoMudar={(v) => mudarLinha(l.chave, { valor: v, conferirNoLaudo: false })} maxLength={LIMITES_DO_EXAME.valor} autoCorrect={false} returnKeyType="next" submitBehavior="submit"
                onSubmitEditing={() => focar(l.chave, 'unidade')} />
            );
            const unidade = (
              <Campo ref={guardar(l.chave, 'unidade')} rotulo="Unidade" rotuloOculto={tabela} rotuloAcessivel={`Unidade do marcador ${n}`} valor={l.unidade}
                aoMudar={(v) => mudarLinha(l.chave, { unidade: v })} maxLength={LIMITES_DO_EXAME.unidade} autoCorrect={false} autoCapitalize="none" returnKeyType="next" submitBehavior="submit"
                onSubmitEditing={() => focar(l.chave, 'faixa')} />
            );
            const faixa = (
              <Campo ref={guardar(l.chave, 'faixa')} rotulo="Referência do laudo (opcional)" rotuloOculto={tabela} rotuloAcessivel={`Referência do laudo do marcador ${n}`} valor={l.faixa}
                aoMudar={(v) => mudarLinha(l.chave, { faixa: v })} maxLength={LIMITES_DO_EXAME.faixa} autoCorrect={false} autoCapitalize="none" returnKeyType="next" submitBehavior="submit"
                onSubmitEditing={() => avancarDaLinha(i)} />
            );
            const lixeira = <IconeBotao Icone={Trash2} rotulo={`Remover o marcador ${n}`} aoTocar={() => remover(i)} desabilitado={desabilitado} />;
            const textoAnterior = anterior ? <Texto variante="pequeno" numerico>{textoDoAnterior(anterior, hoje)}</Texto> : null;
            const extras = (
              <>
                {[l.conferirNoLaudo ? TEXTO_CONFIRA_NO_LAUDO : null, daUnidade].map((texto) => (texto ? (
                  <View key={texto} role="status" style={estilos.aviso}>
                    <TriangleAlert size={14} color={cores.atencao} strokeWidth={2.5} aria-hidden />
                    <Texto variante="pequeno" cor={cores.atencao} style={estilos.textoDoAviso}>{texto}</Texto>
                  </View>
                ) : null))}
                {marcadasNoLaudo.has(l.chave) ? (
                  <CaixaSelecao rotulo="O laudo marca este valor como fora da faixa" marcado={l.foraDaFaixa} aoMudar={(foraDaFaixa) => mudarLinha(l.chave, { foraDaFaixa })} />
                ) : null}
              </>
            );
            return tabela ? (
              <View key={l.chave} role="listitem" style={estilos.item}>
                <View style={estilos.linhaDaTabela}>
                  <View style={estilos.colunaDoNome}>{nome}</View>
                  <View style={estilos.colunaDoValor}>{valor}</View>
                  {comAnterior ? <View style={[estilos.colunaDoAnterior, estilos.anteriorAoLado]}>{textoAnterior}</View> : null}
                  <View style={estilos.colunaDaUnidade}>{unidade}</View>
                  <View style={estilos.colunaDaFaixa}>{faixa}</View>
                  <View style={estilos.colunaDaLixeira}>{lixeira}</View>
                </View>
                {extras}
              </View>
            ) : (
              <View key={l.chave} role="listitem" style={[estilos.cartao, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
                <View style={estilos.topoDoCartao}><View style={estilos.cresce}>{nome}</View><View style={estilos.lixeiraDoCartao}>{lixeira}</View></View>
                <View style={estilos.par}>
                  <View style={estilos.cresce}>{valor}</View>
                  <View style={estilos.cresce}>{unidade}</View>
                </View>
                {textoAnterior}
                {faixa}
                {extras}
              </View>
            );
          })}
        </View>
      ) : null}
      <LinhaDeAcoes>
        <Botao rotulo="Adicionar marcador" tipo="acao" Icone={Plus} aoTocar={adicionar} desabilitado={desabilitado || cheia}
          motivo={cheia ? `Use até ${LIMITES_DO_EXAME.marcadores} marcadores por exame.` : undefined} />
        <EscolhaSuspensa<string | null> rotulo="Adicionar vários" valor={null} opcoes={OPCOES_DE_GRUPO} semBusca focarDepoisDeEscolher={focarJuntados}
          aoMudar={(grupo) => juntar((GRUPOS_DE_MARCADORES.find((g) => g.nome === grupo)?.marcadores ?? []).map((nome) => ({ nome, unidade: null })), `de ${grupo}`)}
          gatilho={({ abrir }) => <Botao rotulo="Adicionar vários" tipo="secundario" Icone={ChevronDown} aoTocar={abrir} desabilitado={desabilitado || cheia} />} />
        {ultimo ? (
          <Botao rotulo="Repetir marcadores do último exame" tipo="secundario" Icone={Repeat} desabilitado={desabilitado || cheia}
            aoTocar={() => { juntar(ultimo.marcadores.map((m) => ({ nome: m.nome, unidade: m.unidade })), 'do último exame'); focarJuntados(); }} />
        ) : null}
      </LinhaDeAcoes>
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(1.5) },
  linhasDaTabela: { gap: espaco(1) },
  item: { gap: espaco(0.5) },
  linhaDaTabela: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  colunaDoNome: { flex: 1, minWidth: 0 },
  colunaDoValor: { width: 136 },
  colunaDoAnterior: { width: 136 },
  anteriorAoLado: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  colunaDaUnidade: { width: 112 },
  colunaDaFaixa: { width: 208 },
  colunaDaLixeira: { width: ALVO_TOQUE },
  cartao: { gap: espaco(1.5), padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  topoDoCartao: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.5) },
  // Na altura do campo, abaixo do rótulo: a lista de sugestões que abre em linha não a empurra.
  lixeiraDoCartao: { paddingTop: espaco(2.75) },
  par: { flexDirection: 'row', gap: espaco(1.5) },
  cresce: { flex: 1, minWidth: 0 },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  textoDoAviso: { flexShrink: 1 },
});
