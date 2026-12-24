import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { dataParaTela, SEM_DADO } from '../../dominio/formatos';
import type { Celula, Coluna, Linha, Parte, SecaoDoRelatorio } from '../../dominio/relatorioDoAluno';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { CartaoDeIndicador } from '../../ui/CartaoDeIndicador';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { LARGURA_TABELA } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';

/** O relatório na tela: o mesmo documento do PDF, um cartão por seção, com texto de verdade (leitor de tela, copiar, ampliar). */
export function LeituraDoRelatorio({ secoes }: { secoes: readonly SecaoDoRelatorio[] }) {
  return (
    <>
      {secoes.map((s) => (
        <Cartao key={s.id} titulo={s.titulo}>
          <View style={estilos.partes}>
            {s.vazia !== null ? <Texto variante="suave" style={estilos.texto}>{s.vazia}</Texto> : s.partes.map((p, i) => <ParteNaTela key={i} parte={p} />)}
          </View>
        </Cartao>
      ))}
    </>
  );
}

function ParteNaTela({ parte: p }: { parte: Parte }) {
  switch (p.tipo) {
    case 'indicadores':
      return (
        <GradeDeIndicadores minimo={132} vao={espaco(1)}>
          {p.itens.map((i) => (
            <CartaoDeIndicador key={i.rotulo} rotulo={i.rotulo} valor={i.valor} lugar="cartao" tamanho="medio"
              {...(i.valor === SEM_DADO ? { estado: 'indisponivel' as const, motivo: i.detalhe ?? undefined } : { detalhe: i.detalhe })} />
          ))}
        </GradeDeIndicadores>
      );
    case 'texto': return <Texto variante="suave" style={estilos.texto}>{p.texto}</Texto>;
    case 'lista':
      return (
        <View style={estilos.lista}>
          {p.titulo ? <Texto variante="subtitulo" nivel={3}>{p.titulo}</Texto> : null}
          <View role="list" style={estilos.itens}>
            {p.itens.map((item, i) => (
              <View key={i} role="listitem" style={estilos.item}>
                <Texto variante="suave" aria-hidden>•</Texto>
                <Texto style={[estilos.texto, estilos.encolher]}>{item}</Texto>
              </View>
            ))}
          </View>
        </View>
      );
    case 'tabela': return <TabelaDoRelatorio parte={p} />;
    case 'fotos':
      return <>{p.pares.map((par) => <Fotos key={par.posicao} par={par} />)}</>;
  }
}

function Fotos({ par }: { par: Extract<Parte, { tipo: 'fotos' }>['pares'][number] }) {
  const { cores } = useTema();
  return (
    <View style={estilos.lista}>
      <Texto variante="subtitulo" nivel={3}>{par.posicao}</Texto>
      <View style={estilos.fotos}>
        {par.fotos.map((f) => (
          <View key={f.data} style={estilos.foto}>
            {f.uri
              ? <Image source={{ uri: f.uri }} resizeMode="contain" accessibilityLabel={`${par.posicao}, ${dataParaTela(f.data)}`} style={[estilos.imagem, { backgroundColor: cores.superficie2 }]} />
              : <View style={[estilos.imagem, estilos.semFoto, { backgroundColor: cores.superficie2 }]}><Texto variante="suave" style={estilos.centro}>Foto não carregada</Texto></View>}
            <Texto variante="pequeno">{dataParaTela(f.data)}</Texto>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Linhas de cada vez: "Desde o início" pode passar de mil. O PDF leva todas. */
const LINHAS_POR_VEZ = 80;

/** Corta no começo de um grupo, para nenhum exercício ficar pela metade. */
function corteDasLinhas(linhas: readonly Linha[], limite: number): number {
  if (linhas.length <= limite) return linhas.length;
  const grupo = linhas.findIndex((l, i) => i >= limite && 'grupo' in l);
  return grupo > 0 ? grupo : linhas.some((l) => 'grupo' in l) ? linhas.length : limite;
}

/** Texto logo depois de um número alinhado à direita: sem folga os dois se encostam. */
const depoisDeNumero = (colunas: readonly Coluna[], i: number) => !colunas[i].numero && !!colunas[i - 1]?.numero;

const textoDaCelula = (c: Celula) => (typeof c === 'string' ? c : c.fracao === null ? SEM_DADO : `${Math.round(Math.min(1, c.fracao) * 100)}%`);

function Barra({ fracao }: { fracao: number }) {
  const { cores } = useTema();
  return (
    <View aria-hidden style={[estilos.trilho, { backgroundColor: cores.superficie3 }]}>
      <View style={{ width: `${Math.round(Math.min(1, fracao) * 100)}%`, height: '100%', backgroundColor: cores.textoSuave }} />
    </View>
  );
}

/**
 * Tabela do relatório: em colunas a partir de `LARGURA_TABELA`; mais estreita, cada linha vira duas, com o primeiro dado em
 * destaque e os outros na mesma frase ("Previstos 3 · Feitos 2"). Não é a `ui/Tabela`: aqui há linha de grupo (o exercício) e, no
 * celular, um cartão por semana daria uma tela de rolagem a cada quatro semanas.
 */
function TabelaDoRelatorio({ parte: { rotulo, colunas, linhas } }: { parte: Extract<Parte, { tipo: 'tabela' }> }) {
  const { cores, bordas } = useTema();
  const [largura, setLargura] = useState<number | null>(null);
  const [limite, setLimite] = useState(LINHAS_POR_VEZ);
  const corte = corteDasLinhas(linhas, limite);
  const estreita = largura !== null && largura < LARGURA_TABELA;
  const divisoria = (i: number) => (i < corte - 1 ? { borderBottomWidth: 1, borderColor: cores.divisor } : null);
  return (
    <View style={estilos.lista}>
      <View role={estreita ? undefined : 'table'} accessibilityRole={estreita ? 'list' : undefined} key={estreita ? 'linhas' : 'tabela'} accessibilityLabel={rotulo}
        onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
        style={[estilos.tabela, { borderWidth: bordas.bloco, borderColor: cores.divisor }]}>
        {largura === null ? null : (
          <>
            {estreita ? null : (
              <View role="row" style={[estilos.linha, { backgroundColor: cores.superficie3, borderBottomWidth: 1, borderColor: cores.bordaCampo }]}>
                {colunas.map((c, j) => (
                  <View key={c.titulo} role="columnheader" style={[{ flex: c.peso ?? 1, minWidth: 0 }, depoisDeNumero(colunas, j) && estilos.folga]}>
                    <Texto variante="rotulo" style={c.numero ? estilos.aDireita : null}>{c.titulo}</Texto>
                  </View>
                ))}
              </View>
            )}
            {linhas.slice(0, corte).map((l, i) => ('grupo' in l ? (
              <View key={i} role={estreita ? 'listitem' : 'row'} style={[estilos.grupo, { backgroundColor: cores.superficie2 }, divisoria(i)]}>
                <View role={estreita ? undefined : 'cell'}>
                  <Texto style={estilos.semi}>{l.grupo}</Texto>
                  {l.detalhe ? <Texto variante="pequeno">{l.detalhe}</Texto> : null}
                </View>
              </View>
            ) : estreita ? (
              <LinhaEstreita key={i} celulas={l.celulas} colunas={colunas} estilo={divisoria(i)} />
            ) : (
              <View key={i} role="row" style={[estilos.linha, divisoria(i)]}>
                {l.celulas.map((c, j) => (
                  <View key={j} role="cell" style={[{ flex: colunas[j].peso ?? 1, minWidth: 0 }, depoisDeNumero(colunas, j) && estilos.folga, typeof c !== 'string' && estilos.comBarra]}>
                    {typeof c !== 'string' && c.fracao !== null ? <Barra fracao={c.fracao} /> : null}
                    <Texto variante={j > 0 && !colunas[j].numero ? 'suave' : 'corpo'} style={[estilos.tabular, colunas[j].numero ? estilos.aDireita : null]}>{textoDaCelula(c)}</Texto>
                  </View>
                ))}
              </View>
            )))}
          </>
        )}
      </View>
      {corte < linhas.length ? (
        <Botao rotulo="Mostrar mais linhas" tipo="secundario" aoTocar={() => setLimite(corte + LINHAS_POR_VEZ)} />
      ) : null}
    </View>
  );
}

function LinhaEstreita({ celulas, colunas, estilo }: { celulas: readonly Celula[]; colunas: readonly Coluna[]; estilo: object | null }) {
  const [primeira, ...resto] = celulas.map((c, i) => ({ c, titulo: colunas[i].titulo, numero: colunas[i].numero }));
  const barra = resto.map((x) => x.c).find((c) => typeof c !== 'string');
  const dados = resto.filter((x) => typeof x.c === 'string' && x.c !== '' && (x.numero || x.c !== SEM_DADO));
  return (
    <View role="listitem" style={[estilos.estreita, estilo]}>
      <View style={estilos.primeiraLinha}>
        <Texto style={[estilos.semi, estilos.encolher, estilos.tabular]}>{textoDaCelula(primeira.c)}</Texto>
        {barra ? (
          <View style={estilos.barraEstreita}>
            {typeof barra !== 'string' && barra.fracao !== null ? <Barra fracao={barra.fracao} /> : null}
            <Texto style={estilos.tabular}>{textoDaCelula(barra)}</Texto>
          </View>
        ) : null}
      </View>
      <Texto variante="suave" style={estilos.tabular}>{dados.map((x) => (x.numero ? `${x.titulo} ${textoDaCelula(x.c)}` : textoDaCelula(x.c))).join(' · ')}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  partes: { gap: espaco(2) },
  texto: { maxWidth: LARGURA_TEXTO_CORRIDO },
  lista: { gap: espaco(1), alignItems: 'stretch' },
  itens: { gap: espaco(0.5) },
  item: { flexDirection: 'row', gap: espaco(1) },
  encolher: { flexShrink: 1 },
  semi: { fontFamily: fontes.semi },
  tabular: { fontVariant: ['tabular-nums'] },
  aDireita: { textAlign: 'right' },
  centro: { textAlign: 'center' },
  tabela: { borderRadius: RAIO, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  grupo: { paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  folga: { paddingLeft: espaco(1.5) },
  comBarra: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  trilho: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  estreita: { paddingHorizontal: espaco(1.5), paddingVertical: espaco(1), gap: espaco(0.25) },
  primeiraLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(2) },
  barraEstreita: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexBasis: 120, flexShrink: 0, justifyContent: 'flex-end' },
  fotos: { flexDirection: 'row', gap: espaco(1) },
  foto: { flex: 1, minWidth: 0, maxWidth: 320, gap: espaco(0.5) },
  imagem: { width: '100%', aspectRatio: 3 / 4, borderRadius: RAIO_CONTROLE },
  semFoto: { alignItems: 'center', justifyContent: 'center', padding: espaco(1) },
});
