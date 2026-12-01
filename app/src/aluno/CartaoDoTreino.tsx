import { forwardRef } from 'react';
import { View } from 'react-native';
import Svg, { Defs, Image as SvgImagem, LinearGradient, Rect, Stop, Text as SvgTexto } from 'react-native-svg';

import {
  arranjoDoCartao,
  coresDoModelo,
  FIM_DO_TOPO,
  inicioDoTexto,
  cortar,
  dimensoesDoCartao,
  linhasDaLista,
  paradasDoEscurecimento,
  ROTULO_DA_PROPORCAO,
  ROTULO_DO_MODELO,
  type ExercicioDaLista,
  type ModeloDoCartao,
  type NumerosDoTreino,
  type Proporcao,
} from '../dominio/cartaoDoTreino';
import { duracaoFalada } from '../dominio/treinoAoVivo';

/** `id` do elemento que envolve o cartão: na web a imagem sai do `<svg>` dentro dele. */
export const ID_DO_CARTAO = 'cartao-do-treino';

export interface DadosDoCartao {
  nomeDaConsultoria: string;
  corPrimaria: string | null;
  /** Data URI da logo (reduzida); nulo (sem logo, carregando ou falhou) = o nome da consultoria em destaque. */
  logo: string | null;
  /** Data URI da foto do treino (modelo "Com foto"). */
  foto: string | null;
  titulo: string;
  subtitulo: string;
  numeros: NumerosDoTreino;
  /** Segundos, para o leitor de tela falar a duração por extenso. */
  duracaoSegundos: number | null;
  exercicios: ExercicioDaLista[];
  /** "via Overtraining" no canto (D8). */
  via: boolean;
}

const FONTE = 'Arial, Helvetica, sans-serif';
const MARGEM = 80;
const W = 1080;

/** O que o leitor de tela ouve do cartão: modelo, proporção e tudo o que a imagem mostra. */
export function rotuloDoCartao(dados: DadosDoCartao, modelo: ModeloDoCartao, proporcao: Proporcao): string {
  const volume = dados.numeros.volume === '—' ? 'sem volume' : `volume ${dados.numeros.volume}`;
  const series = `${dados.numeros.series} ${dados.numeros.series === 1 ? 'série' : 'séries'}`;
  return `Cartão do treino, modelo ${ROTULO_DO_MODELO[modelo]}, ${ROTULO_DA_PROPORCAO[proporcao]}: ${dados.titulo}, ${dados.subtitulo}. `
    + `Duração ${duracaoFalada(dados.duracaoSegundos)}, ${volume}, ${series}. ${dados.nomeDaConsultoria}.`;
}

/**
 * O cartão do treino concluído (Engajamento 0.4; D10) em SVG 1080 de largura, 9:16 ou 4:5: logo da consultoria em
 * destaque em cima (sem logo, o nome), embaixo "Treino concluído", o número do treino, o nome do treino e Duração, Volume
 * e Séries, e "via Overtraining" pequeno no canto. O mesmo desenho é a prévia na tela (escalado) e a imagem que sai: no
 * celular por `toDataURL` do `Svg` (`ref`), na web pelo `<svg>` dentro de `ID_DO_CARTAO`. Sem peso corporal, medidas,
 * dieta nem o nome do aluno. Cores e fonte fixas: é uma imagem, não segue o tema.
 */
export const CartaoDoTreino = forwardRef<Svg, { dados: DadosDoCartao; modelo: ModeloDoCartao; proporcao: Proporcao; largura: number }>(
  function CartaoDoTreino({ dados, modelo, proporcao, largura }, ref) {
    const { altura: H } = dimensoesDoCartao(proporcao);
    const c = coresDoModelo(modelo, dados.corPrimaria);
    const a = arranjoDoCartao(H);
    const comFoto = modelo === 'foto' && !!dados.foto;
    const comLogo = !!dados.logo;
    const lado = proporcao === '9:16' ? 168 : 144;
    const colunas = [
      { valor: dados.numeros.duracao, rotulo: 'Duração' },
      { valor: dados.numeros.volume, rotulo: 'Volume' },
      { valor: String(dados.numeros.series), rotulo: 'Séries' },
    ];
    const coluna = (W - 2 * MARGEM) / 3;
    const lista = modelo === 'lista' ? linhasDaLista(dados.exercicios, H) : null;
    // Sem foto e sem lista o meio ficaria vazio: o bloco de baixo sobe para o centro do espaço livre.
    const sobe = comFoto || lista ? 0 : Math.max(0, (inicioDoTexto(H) - FIM_DO_TOPO) / 2 - 40);
    // "2.930 kg" em 72 invadiria a coluna do lado: o número diminui com o tamanho do texto.
    const fonteDoValor = (v: string) => (v.length <= 6 ? 72 : v.length <= 8 ? 60 : 50);
    return (
      <View nativeID={ID_DO_CARTAO} accessible accessibilityRole="image" accessibilityLabel={rotuloDoCartao(dados, modelo, proporcao)}>
        <Svg ref={ref} width={largura} height={(largura * H) / W} viewBox={`0 0 ${W} ${H}`}>
          <Rect x={0} y={0} width={W} height={H} fill={c.fundo} />
          {comFoto ? (
            <>
              <Defs>
                <LinearGradient id="escurecimento" x1="0" y1="0" x2="0" y2="1">
                  {paradasDoEscurecimento(H).map((p) => (
                    <Stop key={p.posicao} offset={p.posicao} stopColor="#000000" stopOpacity={p.opacidade} />
                  ))}
                </LinearGradient>
              </Defs>
              <SvgImagem x={0} y={0} width={W} height={H} href={dados.foto!} preserveAspectRatio="xMidYMid slice" />
              <Rect x={0} y={0} width={W} height={H} fill="url(#escurecimento)" />
            </>
          ) : null}
          {comLogo ? (
            <>
              <Rect x={MARGEM} y={MARGEM} width={lado} height={lado} rx={28} fill="#FFFFFF" stroke={modelo === 'claro' ? '#DADCE0' : 'none'} strokeWidth={3} />
              <SvgImagem x={MARGEM + 14} y={MARGEM + 14} width={lado - 28} height={lado - 28} href={dados.logo!} preserveAspectRatio="xMidYMid meet" />
              <SvgTexto x={MARGEM + lado + 36} y={MARGEM + lado / 2 + 18} fill={c.texto} fontSize={52} fontWeight="bold" fontFamily={FONTE}>
                {cortar(dados.nomeDaConsultoria, 22)}
              </SvgTexto>
            </>
          ) : (
            <SvgTexto x={MARGEM} y={MARGEM + 80} fill={c.texto} fontSize={84} fontWeight="bold" fontFamily={FONTE}>
              {cortar(dados.nomeDaConsultoria, 20)}
            </SvgTexto>
          )}
          <Rect x={MARGEM} y={MARGEM + lado + 40} width={120} height={10} rx={5} fill={c.acento} />
          {lista ? (
            <>
              {lista.linhas.map((linha, i) => (
                <SvgTexto key={`l${i}`} x={MARGEM} y={a.lista.topo + 48 + i * a.lista.passo} fill={c.texto} fontSize={46} fontFamily={FONTE}>{linha}</SvgTexto>
              ))}
              {lista.resto ? (
                <SvgTexto x={MARGEM} y={a.lista.topo + 48 + lista.linhas.length * a.lista.passo} fill={c.suave} fontSize={42} fontFamily={FONTE}>{lista.resto}</SvgTexto>
              ) : null}
            </>
          ) : null}
          <SvgTexto x={MARGEM} y={a.rotulo - sobe} fill={c.suave} fontSize={44} fontFamily={FONTE}>Treino concluído</SvgTexto>
          <SvgTexto x={MARGEM} y={a.titulo - sobe} fill={c.texto} fontSize={124} fontWeight="bold" fontFamily={FONTE}>{cortar(dados.titulo, 20)}</SvgTexto>
          <SvgTexto x={MARGEM} y={a.subtitulo - sobe} fill={c.suave} fontSize={46} fontFamily={FONTE}>{dados.subtitulo}</SvgTexto>
          {colunas.map((col, i) => (
            <SvgTexto key={`v${i}`} x={MARGEM + i * coluna} y={a.valores - sobe} fill={c.texto} fontSize={fonteDoValor(col.valor)} fontWeight="bold" fontFamily={FONTE}>
              {col.valor}
            </SvgTexto>
          ))}
          {colunas.map((col, i) => (
            <SvgTexto key={`r${i}`} x={MARGEM + i * coluna} y={a.rotulosDosValores - sobe} fill={c.suave} fontSize={38} fontFamily={FONTE}>{col.rotulo}</SvgTexto>
          ))}
          {dados.via ? (
            <SvgTexto x={W - MARGEM} y={a.via} fill={c.suave} fontSize={30} textAnchor="end" fontFamily={FONTE}>via Overtraining</SvgTexto>
          ) : null}
        </Svg>
      </View>
    );
  },
);
