import { Link, type Href } from 'expo-router';
import { Fragment } from 'react';
import { Platform, StyleSheet, Text as Trecho, View, type TextStyle } from 'react-native';

import type { CitacaoDoAgente } from '../../api/tipos';
import type { AlunoDoContexto } from '../../dominio/agente';
import { deixarParaONavegador, type CliqueDoNavegador } from '../../dominio/cliqueDeLink';
import { blocosDaResposta, partirPelasCitacoes, partirPeloAluno, separarUltimaPalavra } from '../../dominio/respostaDoAgente';
import type { LinhaFormatada } from '../../dominio/textoFormatado';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';
import { NumeroDaCitacao } from './Citacoes';
import { useIrPara } from './useIrPara';

/** Web: o número da citação nunca começa uma linha longe da palavra dele. */
const SEM_QUEBRA = Platform.OS === 'web' ? ({ whiteSpace: 'nowrap' } as TextStyle) : null;

interface Marcas { aluno: AlunoDoContexto | null; citacoes: readonly CitacaoDoAgente[]; aoAbrirCitacao: (c: CitacaoDoAgente) => void }

/** A resposta com listas, negrito, títulos e quebras. O aluno citado pelo nome leva à ficha dele, e o número, ao trecho da fonte. */
export function TextoDaResposta({ texto, aluno, ...citacoes }: Marcas & { texto: string }) {
  const { pode } = useSessao();
  const marcas: Marcas = { ...citacoes, aluno: pode('ALUNO_LER') ? aluno : null };
  return (
    <View style={estilos.blocos}>
      {blocosDaResposta(texto).map((b, i) => {
        if (b.tipo === 'titulo') return <Texto key={i} style={estilos.titulo}><Linha linha={b.linha} {...marcas} /></Texto>;
        if (b.tipo === 'paragrafo') return <Texto key={i}>{b.linhas.map((l, n) => <Linha key={n} linha={l} {...marcas} quebra={n > 0} />)}</Texto>;
        return (
          <View key={i} role="list" style={estilos.lista}>
            {b.itens.map((item, n) => (
              <View key={n} role="listitem" style={[estilos.item, { paddingLeft: item.nivel * espaco(2) }]}>
                <Texto style={estilos.marca}>{item.marca}</Texto>
                <Texto style={estilos.textoDoItem}><Linha linha={item.linha} {...marcas} /></Texto>
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

function Linha({ linha, aluno, citacoes, aoAbrirCitacao, quebra }: Marcas & { linha: LinhaFormatada; quebra?: boolean }) {
  return (
    <>
      {quebra ? '\n' : null}
      {linha.map((t, i) => (
        <Trecho key={i} style={[t.negrito && estilos.negrito, t.sublinhado && estilos.sublinhado]}>
          {partirPelasCitacoes(t.texto, citacoes).map((c, k) => {
            const partes = partirPeloAluno(c.texto, aluno);
            const ultima = partes.at(-1)!;
            const [inicio, palavra] = c.citacoes.length && !ultima.aluno ? separarUltimaPalavra(ultima.texto) : [ultima.texto, ''];
            if (palavra) partes.splice(-1, 1, { texto: inicio, aluno: false });
            return (
              <Fragment key={k}>
                {partes.map((p, n) => (p.aluno && aluno ? <ChipDoAluno key={n} aluno={aluno} nome={p.texto} /> : p.texto))}
                {c.citacoes.length ? <Trecho style={SEM_QUEBRA}>{palavra}{c.citacoes.map((x, n) => <NumeroDaCitacao key={n} citacao={x} aoAbrir={aoAbrirCitacao} />)}</Trecho> : null}
              </Fragment>
            );
          })}
        </Trecho>
      ))}
    </>
  );
}

function ChipDoAluno({ aluno, nome }: { aluno: AlunoDoContexto; nome: string }) {
  const { cores } = useTema();
  const irPara = useIrPara();
  const href = `/treinador/alunos/${aluno.id}` as Href;
  const aoTocar = (e: CliqueDoNavegador & { preventDefault?: () => void }) => {
    if (deixarParaONavegador(e)) return;
    e.preventDefault?.();
    irPara(href);
  };
  return (
    <Link href={href} accessibilityLabel={`Abrir a ficha de ${aluno.nome}`} onPress={aoTocar}
      style={[estilos.chip, { backgroundColor: cores.superficie, borderColor: cores.bordaCampo, color: cores.texto }]}>
      {nome}
    </Link>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(1) },
  titulo: { fontFamily: fontes.semi },
  lista: { gap: espaco(0.5) },
  item: { flexDirection: 'row', gap: espaco(1) },
  marca: { minWidth: 12, fontVariant: ['tabular-nums'] },
  textoDoItem: { flex: 1, minWidth: 0 },
  negrito: { fontFamily: fontes.negrito },
  sublinhado: { textDecorationLine: 'underline' },
  chip: { fontFamily: fontes.semi, borderWidth: 1, borderRadius: 999, paddingHorizontal: espaco(1) },
});
