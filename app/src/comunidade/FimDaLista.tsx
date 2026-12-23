import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { temMais } from '../dominio/publicacoesDoMural';
import { Botao } from '../ui/Botao';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { observarChegada } from '../ui/observarChegada';
import type { PaginasDoMural } from './usePaginasDoMural';

/** A próxima página começa a vir quando faltam uns dois cartões para o fim. */
const ANTES_DO_FIM = 800;

/** O fim da lista do mural (equipe e aluno): a falha da página seguinte, o "Carregar mais" ou, no fim mesmo, nada. */
export function FimDaLista({ lista }: { lista: PaginasDoMural }) {
  const { posts, pagina, carregandoMais, erroAoCarregarMais: erro, carregarMais } = lista;
  if (erro) return <MensagemErro texto={`Não deu para carregar mais publicações. ${textoDoErro(erro)}`} erro={erro} tentarDeNovo={carregarMais} />;
  if (!posts || !temMais(pagina)) return null;
  return <CarregarMais quantas={posts.length} carregando={carregandoMais} aoCarregar={carregarMais} />;
}

/** O fim da lista: na web a próxima página vem sozinha ao chegar perto; o botão serve ao teclado e ao celular. */
function CarregarMais({ quantas, carregando, aoCarregar }: { quantas: number; carregando: boolean; aoCarregar: () => void }) {
  const pe = useRef<View>(null);
  const carregar = useRef(aoCarregar);
  useEffect(() => { carregar.current = aoCarregar; });
  // `quantas` recomeça a observação: página curta, que deixa o fim ainda à vista, chama a seguinte.
  useEffect(() => observarChegada(pe.current, ANTES_DO_FIM, () => carregar.current()), [quantas]);
  return (
    <View ref={pe} collapsable={false} style={estilos.pe}>
      <Botao rotulo="Carregar mais" tipo="secundario" carregando={carregando} aoTocar={aoCarregar} style={estilos.centro} />
    </View>
  );
}

const estilos = StyleSheet.create({
  pe: { alignItems: 'center' },
  centro: { alignSelf: 'center' },
});
