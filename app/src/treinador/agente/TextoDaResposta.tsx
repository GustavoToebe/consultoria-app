import { Link, type Href } from 'expo-router';
import { StyleSheet, Text as Trecho, View } from 'react-native';

import type { AlunoDoContexto } from '../../dominio/agente';
import { deixarParaONavegador, type CliqueDoNavegador } from '../../dominio/cliqueDeLink';
import { blocosDaResposta, partirPeloAluno } from '../../dominio/respostaDoAgente';
import type { LinhaFormatada } from '../../dominio/textoFormatado';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';
import { useIrPara } from './useIrPara';

/** A resposta com listas, negrito, títulos e quebras. O aluno da conversa, citado pelo nome, leva à ficha dele. */
export function TextoDaResposta({ texto, aluno }: { texto: string; aluno: AlunoDoContexto | null }) {
  const { pode } = useSessao();
  const citado = pode('ALUNO_LER') ? aluno : null;
  return (
    <View style={estilos.blocos}>
      {blocosDaResposta(texto).map((b, i) => {
        if (b.tipo === 'titulo') return <Texto key={i} style={estilos.titulo}><Linha linha={b.linha} aluno={citado} /></Texto>;
        if (b.tipo === 'paragrafo') return <Texto key={i}>{b.linhas.map((l, n) => <Linha key={n} linha={l} aluno={citado} quebra={n > 0} />)}</Texto>;
        return (
          <View key={i} role="list" style={estilos.lista}>
            {b.itens.map((item, n) => (
              <View key={n} role="listitem" style={[estilos.item, { paddingLeft: item.nivel * espaco(2) }]}>
                <Texto style={estilos.marca}>{item.marca}</Texto>
                <Texto style={estilos.textoDoItem}><Linha linha={item.linha} aluno={citado} /></Texto>
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

function Linha({ linha, aluno, quebra }: { linha: LinhaFormatada; aluno: AlunoDoContexto | null; quebra?: boolean }) {
  return (
    <>
      {quebra ? '\n' : null}
      {linha.map((t, i) => (
        <Trecho key={i} style={[t.negrito && estilos.negrito, t.sublinhado && estilos.sublinhado]}>
          {partirPeloAluno(t.texto, aluno).map((p, n) => (p.aluno && aluno ? <ChipDoAluno key={n} aluno={aluno} nome={p.texto} /> : p.texto))}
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
