import { BookOpen, Eye, Scale } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, type PressableProps, StyleSheet, View } from 'react-native';

import type { Alimento, ItemDieta } from '../../api/tipos';
import { numeroParaTela, SEM_DADO } from '../../dominio/formatos';
import { comMedidaCaseira, medidasDoAlimento, nomeDaMedidaNoItem, pesoDaMedidaDoItem, semMedidaCaseira, textoDaQuantidade, unidadeDaMedida } from '../../dominio/medidaCaseira';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_FOLHA_LARGA, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CampoNumerico } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { Folha } from '../../ui/Folha';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { CampoDoNomeDaMedida } from '../biblioteca/CampoDoNomeDaMedida';

const OUTRA = '__outra__';
/** A lista de alimentos da Biblioteca (não há endereço para um alimento só; `AbaAlimentos` não lê id). */
const ALIMENTOS_DA_BIBLIOTECA = '/treinador/biblioteca?aba=alimentos';

const EXPLICACAO = [
  { icone: Eye, texto: 'O aluno vê a medida e o peso, ex.: 4 colheres de sopa (100 g)' },
  { icone: Scale, texto: 'Valores e lista de compras usam o peso' },
  { icone: BookOpen, texto: 'Para reaproveitar em outras dietas, cadastre a medida no alimento, na Biblioteca' },
];

/**
 * Medida caseira do alimento (D4, lote 3A; arrumação de 14/12): escolher uma das medidas da Biblioteca ou digitar outra só
 * nesta linha (nome e peso de uma medida), e quantas. A quantidade do item vira o peso real (quantas × peso, em g ou ml), que
 * é o que conta nos valores e na lista de compras; o resultado ("O aluno vê: …") acompanha ao vivo. Rascunho local: só
 * "Usar medida" grava; "Tirar medida" (à esquerda do rodapé) tira a que está no item.
 */
export function FolhaMedidaCaseira({ item, alimento, biblioteca = [], aoSalvar, aoFechar }: {
  item: ItemDieta;
  alimento: Alimento | undefined;
  /** Alimentos da biblioteca: os nomes de medida já gravados viram sugestões do "Nome da medida". */
  biblioteca?: readonly Alimento[];
  aoSalvar: (i: ItemDieta) => void;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const daBiblioteca = medidasDoAlimento(alimento);
  const atual = item.medidaCaseira ?? null;
  const naLista = daBiblioteca.find((m) => nomeDaMedidaNoItem(m) === atual);
  const [escolhida, setEscolhida] = useState<string>(naLista?.nome ?? (atual ? OUTRA : daBiblioteca.find((m) => m.padrao)?.nome ?? daBiblioteca[0]?.nome ?? OUTRA));
  const [nome, setNome] = useState(naLista ? '' : atual ?? '');
  const [peso, setPeso] = useState<number | null>(naLista ? null : pesoDaMedidaDoItem(item));
  const [quantas, setQuantas] = useState<number | null>(item.medidaCaseiraQtd ?? 1);
  const outra = escolhida === OUTRA;
  const medida = outra ? (nome.trim() && peso && peso > 0 ? { nome, quantidade: peso } : null) : daBiblioteca.find((m) => m.nome === escolhida) ?? null;
  const erroDeQuantas = quantas !== null && quantas <= 0 ? 'Use um número maior que zero.' : null;
  const resultado = medida && quantas && quantas > 0 ? comMedidaCaseira(item, medida, quantas, alimento) : null;
  const motivo = !medida ? (outra ? 'Informe o nome e o peso de uma medida.' : 'Escolha a medida.') : !resultado ? 'Informe quantas medidas.' : undefined;
  const unidade = unidadeDaMedida(item, alimento);
  const usar = () => {
    if (!resultado) return;
    aoSalvar(resultado);
    aoFechar();
  };
  const campoDeQuantas = <CampoNumerico rotulo="Quantas medidas" valor={quantas} aoMudar={setQuantas} erro={erroDeQuantas} />;
  return (
    <Folha visivel titulo="Medida caseira" aoFechar={aoFechar} largura={LARGURA_FOLHA_LARGA}
      statusDoRodape={atual ? <Botao rotulo="Tirar medida" tipo="fantasma" aoTocar={() => { aoSalvar(semMedidaCaseira(item)); aoFechar(); }} /> : undefined}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
        <Botao rotulo="Usar medida" aoTocar={usar} desabilitado={!resultado} motivo={motivo} />
      </>}>
      <View style={estilos.corpo}>
        <ListaComIcones itens={EXPLICACAO} />
        <View style={estilos.medidas}>
          <Escolha chips rotulo="Medida" valor={escolhida} aoMudar={setEscolhida}
            opcoes={[...daBiblioteca.map((m) => ({ valor: m.nome, rotulo: `${m.descricao ?? m.nome} (${numeroParaTela(m.quantidade)} ${unidade})${m.padrao ? ' · padrão' : ''}` })), { valor: OUTRA, rotulo: 'Outra medida' }]} />
          {daBiblioteca.length === 0 && alimento ? (
            <View style={estilos.dica}>
              <Texto variante="pequeno" cor="suave">Este alimento não tem medidas na Biblioteca.</Texto>
              {Platform.OS === 'web' ? <LinkDaBiblioteca nome={alimento.nome} /> : null}
            </View>
          ) : null}
        </View>
        {/* Grade: nome (metade), peso de 1 medida (1/4) e quantas (1/4); com a medida da Biblioteca, só quantas. */}
        <View style={estilos.grade}>
          {outra ? (
            <>
              <View style={estilos.metade}>
                <CampoDoNomeDaMedida rotulo="Nome da medida" valor={nome} aoMudar={setNome} alimentos={biblioteca} />
              </View>
              <View style={estilos.quarto}>
                <CampoNumerico rotulo={`Peso de 1 medida (${unidade})`} valor={peso} aoMudar={setPeso} />
              </View>
            </>
          ) : null}
          <View style={estilos.quarto}>{campoDeQuantas}</View>
        </View>
        <View testID="resultado-da-medida" accessibilityLiveRegion="polite" aria-live="polite"
          style={[estilos.resultado, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
          <Eye size={18} color={cores.textoSuave} strokeWidth={2} aria-hidden />
          <Texto style={estilos.textoDoResultado}>
            {'O aluno vê: '}
            <Texto numerico style={estilos.valorDoResultado}>{resultado ? textoDaQuantidade(resultado) : SEM_DADO}</Texto>
          </Texto>
        </View>
      </View>
    </Folha>
  );
}

type PropsDeAncora = PressableProps & { href: string; hrefAttrs: { target: string; rel: string } };

/** "Cadastrar": abre a Biblioteca › Alimentos em outra aba (só na web), sem sair da dieta que está sendo editada. */
function LinkDaBiblioteca({ nome }: { nome: string }) {
  const { cores } = useTema();
  const props: PropsDeAncora = {
    href: ALIMENTOS_DA_BIBLIOTECA,
    hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' },
    accessibilityRole: 'link',
    accessibilityLabel: `Cadastrar medidas de ${nome} na Biblioteca (abre em outra aba)`,
    style: estilos.link,
  };
  return (
    <Pressable {...props}>
      <Texto variante="pequeno" style={[estilos.textoDoLink, { color: cores.texto }]}>Cadastrar</Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  medidas: { gap: espaco(1) },
  dica: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1) },
  link: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  textoDoLink: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
  // Pela base: o nome (lista com o rótulo dentro) e os números (rótulo em cima) terminam na mesma linha.
  grade: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: espaco(1.5) },
  metade: { flexGrow: 2, flexShrink: 1, flexBasis: 0, minWidth: 220 },
  quarto: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 150, maxWidth: 220 },
  resultado: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), padding: espaco(2), borderWidth: 1, borderRadius: RAIO },
  textoDoResultado: { flex: 1, minWidth: 0 },
  valorDoResultado: { fontFamily: fontes.semi },
});
