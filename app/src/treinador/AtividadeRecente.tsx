import { ClipboardCheck, Dumbbell, FileCheck, History, Scale, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { atividadeRecenteDoAluno } from '../api/rotas';
import type { ItemDeAtividade, TipoDeAtividade } from '../api/tipos';
import { instanteRelativo } from '../dominio/datasRelativas';
import { destinoDoEvento, textoDoEvento } from '../dominio/fichaDoAluno';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro, Vazio } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { ItemDeLista } from '../ui/ItemDeLista';
import { Texto } from '../ui/Texto';
import { useCarregarDaFicha } from './cacheDaFicha';

const ICONE: Record<TipoDeAtividade, LucideIcon> = {
  ATUALIZACAO_ENVIADA: ClipboardCheck,
  TREINO_CONCLUIDO: Dumbbell,
  PLANO_PUBLICADO: FileCheck,
  PESO_REGISTRADO: Scale,
};

/**
 * Os últimos 5 acontecimentos do aluno (Resumo da ficha), do mais novo ao mais antigo. Texto e destino vêm da regra pura
 * (`dominio/fichaDoAluno`); o item com destino abre o detalhe (a atualização em outra tela, a pasta pela `aoAbrirPasta`,
 * na aba Planos), o sem destino é só leitura. Vazio é só uma linha de apoio, sem cartão (guia de 11/11, pág. 31): nada é
 * inventado quando não há evento, e a falta de evento recente não diz que o aluno não tem histórico. Como 3ª coluna do
 * Resumo (`emColuna`, tela larga) o vazio fica no cartão, com o ícone e o texto no meio (11/12, regra "sem faixa vazia": a
 * linha solta deixava a coluna oca ao lado dos dois cartões).
 */
export function AtividadeRecente({ alunoId, aoAbrirPasta, style, emColuna }: {
  alunoId: string; aoAbrirPasta: (pastaId: string) => void; style?: StyleProp<ViewStyle>; emColuna?: boolean;
}) {
  const { dados, erro, carregando, recarregar } = useCarregarDaFicha(`atividade-recente:${alunoId}`, () => atividadeRecenteDoAluno(alunoId));
  const itens = dados?.itens ?? [];
  if (dados && itens.length === 0 && !erro && emColuna) {
    return (
      <Cartao titulo="Atividade recente" style={style} preencher>
        <View style={estilos.noMeio}><Vazio Icone={History} texto="Nenhum evento disponível." /></View>
      </Cartao>
    );
  }
  if (dados && itens.length === 0 && !erro) {
    return (
      <View style={style}>
        <Texto variante="suave">Atividade recente: nenhum evento disponível.</Texto>
      </View>
    );
  }
  return (
    <Cartao titulo="Atividade recente" style={style}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && carregando ? <Esqueleto cartoes={1} texto="Carregando a atividade recente" /> : null}
      {itens.length > 0 ? (
        <View style={estilos.lista}>
          {itens.map((item, i) => <Evento key={`${item.tipo}:${item.quando}:${i}`} item={item} aoAbrirPasta={aoAbrirPasta} />)}
        </View>
      ) : null}
    </Cartao>
  );
}

function Evento({ item, aoAbrirPasta }: { item: ItemDeAtividade; aoAbrirPasta: (pastaId: string) => void }) {
  const { cores } = useTema();
  const titulo = textoDoEvento(item);
  const quando = instanteRelativo(item.quando);
  const destino = destinoDoEvento(item);
  const Icone = ICONE[item.tipo] ?? History;
  if (destino?.tipo === 'rota') return <ItemDeLista titulo={titulo} detalhe={quando} numerico Icone={Icone} href={destino.href} />;
  if (destino?.tipo === 'pasta') {
    return <ItemDeLista titulo={titulo} detalhe={quando} numerico Icone={Icone} rotulo={`${titulo}, ${quando}, abrir a pasta`} aoTocar={() => aoAbrirPasta(destino.pastaId)} />;
  }
  // Sem tela de detalhe (treino concluído, peso): a mesma linha, sem toque nem seta.
  return (
    <View style={[estilos.item, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]} accessible accessibilityLabel={`${titulo}, ${quando}`}>
      <Icone size={20} color={cores.textoSuave} strokeWidth={2} />
      <View style={estilos.textos}>
        <Texto style={estilos.titulo}>{titulo}</Texto>
        <Texto variante="suave" numerico>{quando}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(1) },
  noMeio: { flexGrow: 1, justifyContent: 'center' },
  // Mesma caixa do `ItemDeLista`, para a lista não mudar de forma entre o item que abre e o que não abre.
  item: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE + espaco(1),
    borderWidth: 1, borderRadius: RAIO, paddingVertical: espaco(1.25), paddingHorizontal: espaco(1.5),
  },
  textos: { flex: 1, gap: 2 },
  titulo: { fontFamily: fontes.semi },
});
