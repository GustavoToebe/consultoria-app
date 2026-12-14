import { Equal, Layers, Lightbulb, Percent, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { TipoEmEdicao } from '../../dominio/edicaoMetodologia';
import { escalar } from '../../dominio/preferencias';
import { celulasInvalidasDaRegra, resultadoDaRegra } from '../../dominio/prescricaoPadraoDoTipo';
import type { Problemas } from '../../dominio/validacaoDeSerie';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CampoNumerico } from '../../ui/Campos';
import { IconeBotao } from '../../ui/IconeBotao';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { BotaoDeAbrir } from '../treino/BotaoDeAbrir';
import { ErroDoCampo } from '../treino/CamposDaPrescricao';
import { ALTURA_DO_CONTROLE } from '../treino/LinhaDoFormulario';

type Regra = NonNullable<TipoEmEdicao['regraPercentuais']>;
type Faixa = Regra[string][number];

/** Caixa do número: cabe "200" em mono. */
const LARGURA_DO_NUMERO = 52;
/** "[70]–[85]": duas caixas e o travessão justo; o "%" fica no cabeçalho da coluna ("1ª (%)"). */
const LARGURA_DA_CELULA = 2 * LARGURA_DO_NUMERO + 12;
const VAO = espaco(1.5);
/** Entre colunas, bem mais que dentro da célula: o par mín.–máx. se lê como um só. */
const VAO_DAS_COLUNAS = espaco(2.5);
const MAXIMO_DE_SERIES = 10;

const rotuloDaQuantidade = (n: string | number) => `${n} ${String(n) === '1' ? 'série' : 'séries'}`;

/**
 * "Percentuais por quantidade" do tipo de preparação (11/12): uma tabela com uma linha por quantidade de séries. Cada linha
 * tem o nome ("3 séries"), o resultado ao vivo ("50% · 70% · 85–90% da WS") e a lixeira (com confirmação) em cima e, embaixo,
 * as células alinhadas nas colunas "1ª (%)", "2ª (%)"… (só as necessárias): o mínimo e o máximo opcional ("[70] – [85]";
 * máximo vazio = percentual único, "—" apagado). O resultado fica na linha do nome para a tabela caber no item da lista
 * (~400 px em 1280). Quando as colunas não cabem (celular, regra de 4+ séries), as células quebram linha com o "1ª" à
 * frente e o "%" atrás. Só aparece com a carga padrão em "% da WS" (ou com erro na regra, para dar como corrigir); nos
 * outros casos, uma linha apagada diz isso. Esconder não apaga a regra.
 */
export function PercentuaisPorQuantidade({ regra: gravada, emPercentual, problemas: p, ws, aoMudar }: {
  regra: TipoEmEdicao['regraPercentuais']; emPercentual: boolean; problemas: Problemas; ws: string; aoMudar: (r: TipoEmEdicao['regraPercentuais']) => void;
}) {
  const { fatorTexto } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  const [comoFunciona, setComoFunciona] = useState(false);
  const [remover, setRemover] = useState<string | null>(null);
  const regra: Regra = gravada ?? {};
  const chaves = Object.keys(regra).sort((a, b) => Number(a) - Number(b));
  const comErro = !!p.regraPercentuais || chaves.some((k) => p[`regraPercentuais.${k}`]);
  const proxima = Array.from({ length: MAXIMO_DE_SERIES }, (_, i) => i + 1).find((n) => !chaves.includes(String(n)));
  const colunas = Math.max(0, ...chaves.map((k) => regra[k].length));
  const px = (n: number) => escalar(n, fatorTexto);
  const tabela = largura > 0 && largura >= px(colunas * LARGURA_DA_CELULA) + VAO_DAS_COLUNAS * (colunas - 1);
  const mudarFaixa = (chave: string, i: number, parte: Partial<Faixa>) => aoMudar({ ...regra, [chave]: regra[chave].map((f, j) => (i === j ? { ...f, ...parte } : f)) });
  const confirmarRemocao = () => {
    if (remover === null) return;
    const nova = { ...regra };
    delete nova[remover];
    setRemover(null);
    aoMudar(Object.keys(nova).length ? nova : null);
  };

  // A linha "Cada série recebe a sua faixa…" é a dica do bloco (`CartaoDoTipo`); aqui, o "Como funciona" logo embaixo dela.
  const cabecalho = <View style={estilos.comoFunciona}>
    <BotaoDeAbrir texto="Como funciona" pequeno aberto={comoFunciona} aoAlternar={() => setComoFunciona(!comoFunciona)} />
    {comoFunciona ? <ListaComIcones itens={[
      { icone: Layers, texto: 'Cada série recebe a sua faixa da carga de trabalho.' },
      { icone: Equal, texto: 'Máximo vazio = percentual único.' },
      { icone: Percent, texto: 'Vale quando a série está em percentual.' },
      { icone: Lightbulb, texto: `Exemplo: com a regra de 3 séries em 50% · 70% · 85–90%, a 1ª série sai com 50% da ${ws}, a 2ª com 70% e a 3ª entre 85% e 90%.` },
    ]} /> : null}
  </View>;
  if (!emPercentual && !comErro) {
    return <View style={estilos.bloco}>
      {cabecalho}
      <Texto variante="suave">{`Vale só com a carga padrão em “% da ${ws}”.${chaves.length ? ' As regras guardadas voltam a aparecer ao escolher essa carga.' : ''}`}</Texto>
    </View>;
  }

  return <View style={estilos.bloco} onLayout={aoMedir}>
    {cabecalho}
    <ErroDoCampo mensagem={p.regraPercentuais} />
    {/* Cabeçalho das colunas: o nome de cada campo já diz "1ª mín. (%)", então ele é só visual. */}
    {chaves.length && tabela ? <View style={estilos.colunas} aria-hidden>
      {Array.from({ length: colunas }, (_, i) => <Texto key={i} variante="rotulo" style={{ width: px(LARGURA_DA_CELULA) }}>{`${i + 1}ª (%)`}</Texto>)}
    </View> : null}
    {chaves.map((chave) => {
      const faixas = regra[chave];
      const erro = p[`regraPercentuais.${chave}`];
      // A validação acusa a linha inteira; a célula fora da regra fica marcada e a mensagem de hoje vem uma vez, logo abaixo.
      const invalidas = erro ? celulasInvalidasDaRegra(faixas) : [];
      const nome = rotuloDaQuantidade(chave);
      const resultado = <Texto variante="suave" numerico style={estilos.resultado}>{resultadoDaRegra(faixas, ws)}</Texto>;
      const lixeira = <IconeBotao Icone={Trash2} rotulo={`Remover a regra de ${nome}`} aoTocar={() => setRemover(chave)} />;
      const celulas = faixas.map((f, i) => <Celula key={i} nome={`${nome} · ${i + 1}ª`} faixa={f} invalida={!!invalidas[i]} erro={erro} rotuloVisivel={!tabela}
        largura={px(LARGURA_DA_CELULA)} larguraDoNumero={px(LARGURA_DO_NUMERO)} aoMudar={(parte) => mudarFaixa(chave, i, parte)} />);
      return <View key={chave} role="group" aria-label={nome} style={estilos.regra}>
        <View style={estilos.linha}>
          <Texto variante="rotulo">{nome}</Texto>
          {resultado}
          {lixeira}
        </View>
        <View style={tabela ? estilos.colunas : estilos.celulas}>{celulas}</View>
        <ErroDoCampo mensagem={erro} />
      </View>;
    })}
    {proxima ? <View style={estilos.adicionar}>
      <Botao rotulo={`Regra para ${rotuloDaQuantidade(proxima)}`} tipo="secundario" Icone={Plus}
        aoTocar={() => aoMudar({ ...regra, [String(proxima)]: Array.from({ length: proxima }, () => ({ min: null, max: null })) })} />
    </View> : null}
    <PainelConfirmacao visivel={remover !== null} perigo titulo={`Remover a regra de ${remover ? rotuloDaQuantidade(remover) : ''}?`}
      mensagem="As faixas desta regra saem do tipo. As séries já gravadas não mudam."
      rotuloConfirmar="Remover regra" rotuloCancelar="Manter regra" aoConfirmar={confirmarRemocao} aoCancelar={() => setRemover(null)} />
  </View>;
}

/** Uma célula "[70] – [85] %": o máximo vazio mostra o "—" apagado (percentual único). */
function Celula({ nome, faixa, invalida, erro, rotuloVisivel, largura, larguraDoNumero, aoMudar }: {
  nome: string; faixa: Faixa; invalida: boolean; erro: string | undefined; rotuloVisivel: boolean; largura: number; larguraDoNumero: number;
  aoMudar: (parte: Partial<Faixa>) => void;
}) {
  const marca = invalida ? erro : null;
  return <View style={[estilos.celula, rotuloVisivel ? null : { width: largura }]}>
    {rotuloVisivel ? <Texto variante="rotulo" aria-hidden>{nome.split(' · ')[1]}</Texto> : null}
    <View style={{ width: larguraDoNumero }}>
      <CampoNumerico rotulo={`${nome} mín. (%)`} rotuloOculto erroSemTexto altura={ALTURA_DO_CONTROLE} mono centralizado valor={faixa.min} erro={marca}
        aoMudar={(min) => aoMudar({ min })} />
    </View>
    <Texto cor="suave" aria-hidden>–</Texto>
    <View style={{ width: larguraDoNumero }}>
      <CampoNumerico rotulo={`${nome} máx. (%)`} rotuloOculto erroSemTexto altura={ALTURA_DO_CONTROLE} mono centralizado valor={faixa.max ?? null}
        erro={marca} aoMudar={(max) => aoMudar({ max })} />
      {faixa.max == null ? <View pointerEvents="none" style={estilos.vazio} aria-hidden><Texto cor="suave">—</Texto></View> : null}
    </View>
    {rotuloVisivel ? <Texto cor="suave" aria-hidden>%</Texto> : null}
  </View>;
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  comoFunciona: { gap: espaco(0.5), marginTop: -espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: VAO },
  regra: { gap: espaco(1) },
  celulas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(1) },
  colunas: { flexDirection: 'row', gap: VAO_DAS_COLUNAS },
  celula: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(0.25) },
  resultado: { flex: 1, minWidth: 0 },
  vazio: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  adicionar: { alignItems: 'flex-start' },
});
