import { Ban, EyeOff, Lock } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { EmblemaDasRegras, FamiliaDoEmblema, ModoDaGamificacao, Raridade } from '../../api/gamificacaoTipos';
import { emblemasPorFamilia, RARIDADES, textoDeQuemGanhou, type FamiliaDasRegras } from '../../dominio/explicacaoDaGamificacao';
import { NOME_DA_RARIDADE, textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { Emblema } from '../../ui/Emblema';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Vazio } from '../../ui/Estados';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Texto } from '../../ui/Texto';

const quantos = (n: number) => (n === 1 ? '1 emblema' : `${n} emblemas`);
const face = (e: EmblemaDasRegras) => ({ familia: e.familia, grau: e.nivel, raridade: e.raridade });

/** "Emblemas": a galeria por família. Fechada, a família mostra os desenhos; o filtro abre as que têm resultado (4.8). */
export function CartaoDosEmblemas({ emblemas, modo }: { emblemas: readonly EmblemaDasRegras[]; modo: ModoDaGamificacao }) {
  const [familia, setFamilia] = useState<FamiliaDoEmblema | null>(null);
  const [raridade, setRaridade] = useState<Raridade | null>(null);
  const familias = emblemasPorFamilia(emblemas, { familia: null, raridade: null });
  const grupos = emblemasPorFamilia(emblemas, { familia, raridade });
  const filtrando = !!(familia || raridade);
  const total = grupos.reduce((soma, g) => soma + g.itens.length, 0);
  return (
    <Cartao titulo="Emblemas">
      <View style={estilos.filtros}>
        <EscolhaSuspensa<FamiliaDoEmblema | null> rotulo="Família" semBusca valor={familia} aoMudar={setFamilia} style={estilos.filtro}
          opcoes={[{ valor: null, rotulo: 'Todas' }, ...familias.map((g) => ({ valor: g.familia, rotulo: g.nome }))]} />
        <EscolhaSuspensa<Raridade | null> rotulo="Raridade" semBusca valor={raridade} aoMudar={setRaridade} style={estilos.filtro}
          opcoes={[{ valor: null, rotulo: 'Todas' }, ...RARIDADES.map((r) => ({ valor: r, rotulo: NOME_DA_RARIDADE[r] }))]} />
      </View>
      <Texto variante="pequeno" numerico accessibilityLiveRegion="polite">
        {filtrando ? `${total} de ${quantos(emblemas.length)}` : quantos(emblemas.length)}
      </Texto>
      {grupos.length ? (
        // A chave leva o filtro: aplicar abre as famílias com resultado e limpar volta às fechadas.
        <View style={estilos.familias}>
          {grupos.map((g) => <Familia key={`${g.familia}-${familia}-${raridade}`} grupo={g} modo={modo} aberta={filtrando} />)}
        </View>
      ) : (
        <Vazio texto="Nenhum emblema com esses filtros."
          acao={{ rotulo: 'Limpar filtros', aoTocar: () => { setFamilia(null); setRaridade(null); } }} />
      )}
    </Cartao>
  );
}

function Familia({ grupo, modo, aberta }: { grupo: FamiliaDasRegras; modo: ModoDaGamificacao; aberta: boolean }) {
  const { cores } = useTema();
  const secreto = grupo.itens.some((e) => e.secreto);
  const privado = grupo.itens.some((e) => e.privado);
  // Na temporada nenhum emblema vale XP: dizer só destes daria a entender que os outros valem.
  const semXp = modo !== 'TEMPORADA' && grupo.itens.every((e) => e.xp === 0);
  return (
    <View testID={`familia-${grupo.familia}`} style={[estilos.familia, { borderTopColor: cores.divisor }]}>
      <SecaoRecolhivel titulo={grupo.nome} abertaInicial={aberta} rotuloAcessivel={`${grupo.nome}, ${quantos(grupo.itens.length)}`}
        aoLadoDoTitulo={<Texto variante="pequeno" numerico>{grupo.itens.length}</Texto>}
        resumo={<View style={estilos.previa}>{grupo.itens.map((e) => <Emblema key={e.codigo} face={face(e)} tamanho={28} />)}</View>}>
        {secreto ? <ListaComIcones itens={[{ icone: EyeOff, texto: 'O aluno só descobre quando ganha.' }]} /> : null}
        {semXp || privado ? (
          <ListaComIcones compacta itens={[
            ...(semXp ? [{ icone: Ban, texto: 'Não vale XP.' }] : []),
            ...(privado ? [{ icone: Lock, texto: 'Os outros alunos não veem. A equipe com acesso a dados sensíveis vê na ficha.' }] : []),
          ]} />
        ) : null}
        <View role="list" style={estilos.emblemas}>
          {grupo.itens.map((e) => <LinhaDaRegra key={e.codigo} emblema={e} />)}
        </View>
      </SecaoRecolhivel>
    </View>
  );
}

function LinhaDaRegra({ emblema: e }: { emblema: EmblemaDasRegras }) {
  const { cores } = useTema();
  return (
    <View testID={`regra-${e.codigo}`} role="listitem" style={[estilos.emblema, { backgroundColor: cores.superficie2 }]}>
      <Emblema face={face(e)} tamanho={56} />
      <View style={estilos.textos}>
        <Texto style={estilos.nome}>{e.nome}</Texto>
        <Texto variante="pequeno">{e.comoGanha}</Texto>
        <Texto variante="pequeno" numerico>{e.xp > 0 ? `${e.raridadeNome} · ${textoDoXp(e.xp)}` : e.raridadeNome}</Texto>
        {e.ganharam == null ? null : <Texto variante="pequeno" numerico cor={e.ganharam ? cores.texto : undefined}>{textoDeQuemGanhou(e.ganharam)}</Texto>}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  filtros: { flexDirection: 'row', gap: espaco(1) },
  filtro: { flex: 1, minWidth: 0 },
  familias: { gap: espaco(1) },
  familia: { borderTopWidth: 1, paddingTop: espaco(1) },
  previa: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.5) },
  emblemas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), paddingTop: espaco(1) },
  emblema: {
    flexGrow: 1, flexShrink: 1, flexBasis: 250, flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), padding: espaco(1.5),
    borderRadius: RAIO_CONTROLE,
  },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  nome: { fontFamily: fontes.semi },
});
