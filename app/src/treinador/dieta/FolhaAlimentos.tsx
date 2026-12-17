import {
  Apple, Bean, Beef, Candy, Carrot, CookingPot, CupSoda, Droplet, Egg, Fish, Milk, Nut, Utensils, Wheat, type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Alimento, ItemDieta } from '../../api/tipos';
import {
  alimentoCoincideComABusca, categoriaDoAlimento, chaveDosFiltrosDoAlimento, chipsDosAlimentos, contagemDasOrigens, contagemDosGruposDeAlimento,
  contagemDosMacros, filtrosDoAlimentoAoAbrir, OPCOES_DE_ORDEM, origemDoAlimento, passaNosFiltrosDoAlimento, porNome, porParecido,
  rotuloDoMostrarAlimentos, SEM_FILTROS_DE_ALIMENTOS, semOFiltroDoAlimento, textoDaQuantidadeSugerida,
  type CategoriaDoAlimento, type FiltrosDeAlimentos, type OrdemDosAlimentos,
} from '../../dominio/escolhaDoAlimento';
import { OPCOES_CURTAS_DE_MIDIA } from '../../dominio/exerciciosDaBiblioteca';
import { inteiroComMilhar, numeroParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Escolha } from '../../ui/Escolha';
import { LinhaDaLista } from '../../ui/LinhaDaLista';
import { Texto } from '../../ui/Texto';
import { kcalNaTela, MACROS, MarcaDoMacro, ValoresDaDieta } from '../../ui/ValoresDaDieta';
import { ValoresDoAlimento } from '../biblioteca/AbaAlimentos';
import { ChipsComContagem, FiltroDeGrupos, LADO_DA_MINIATURA } from '../biblioteca/ModalidadeDoExercicio';
import { useSessao } from '../../sessao/SessaoProvider';
import { FolhaCriarAlimento } from './FolhaCriarAlimento';
import { FolhaDeEscolhaDaBiblioteca } from '../FolhaDeEscolhaDaBiblioteca';

const ICONE: Record<CategoriaDoAlimento, LucideIcon> = {
  cereais: Wheat, verduras: Carrot, frutas: Apple, carnes: Beef, ovos: Egg, pescados: Fish, leite: Milk, leguminosas: Bean,
  gorduras: Droplet, doces: Candy, bebidas: CupSoda, nozes: Nut, pratos: CookingPot,
};

const ALIMENTOS = ['alimento', 'alimentos'] as const;
const LEGENDA = 'P = proteína, C = carboidrato, G = gordura e Fibra, em gramas, na quantidade de cada linha ("Por 100 g").';
const SOBRE_O_SUBSTITUTO = 'A quantidade sugerida dá o mesmo do macro que mais pesa no alimento (ou da kcal); você pode mudar. O substituto não soma no total.';

/**
 * Escolher um alimento da biblioteca (14/12, `docs/planos/escolher-alimento-modal-14-12.md`): a casca do "Escolher exercício"
 * (`FolhaDeEscolhaDaBiblioteca`) com a linha do alimento (ícone do grupo, nome, "Por 100 g · 128 kcal" e P, C, G e Fibra numa
 * linha, a origem num selo discreto) e o painel com Grupo (com busca), Origem e Macro predominante (com contagens), Medida
 * caseira e Fibra (Todos, Com, Sem). A legenda dos macros fica no ⓘ do cabeçalho da lista.
 * - Adicionar alimento: sem `atual` nem `substitutoDe`.
 * - Trocar alimento (`atual`): o item trocado aparece com "Atual" (escolhê-lo só fecha) e a folha abre filtrada pelo macro
 *   predominante dele; `explicacao` diz o que fica do item.
 * - Adicionar substituto (`substitutoDe`): a mesma abertura filtrada, a quantidade sugerida à direita de cada linha (a mesma
 *   que `novoSubstituto` grava) e o "Ordenar por: Mais parecido com o atual". Nada disso muda a regra da dieta.
 */
export function FolhaAlimentos({
  alimentos,
  aoEscolher,
  aoFechar,
  titulo = 'Escolher alimento',
  explicacao,
  vazio = 'Nenhum alimento na biblioteca. Use “Item manual” ou importe alimentos na Biblioteca.',
  atual,
  substitutoDe,
  buscaInicial,
  criarNaMontagem = false,
}: {
  alimentos: Alimento[];
  aoEscolher: (a: Alimento) => void;
  aoFechar: () => void;
  titulo?: string;
  explicacao?: string;
  /** Texto quando não há alimento para escolher. */
  vazio?: string;
  /** O item que está sendo trocado. */
  atual?: ItemDieta;
  /** O item que ganha o substituto. */
  substitutoDe?: ItemDieta;
  /** A busca já preenchida ao abrir. */
  buscaInicial?: string;
  criarNaMontagem?: boolean;
}) {
  const { cores } = useTema();
  const { pode } = useSessao();
  const [criar, setCriar] = useState<string | null>(null);
  const [ordem, setOrdem] = useState<OrdemDosAlimentos>('nome');
  const doItem = atual ?? substitutoDe;
  const grupos = contagemDosGruposDeAlimento(alimentos);
  const origens = contagemDasOrigens(alimentos);
  const macros = contagemDosMacros(alimentos);

  const seletores = (f: FiltrosDeAlimentos, mudar: (f: FiltrosDeAlimentos) => void) => (
    <View style={estilos.painel}>
      {grupos.length ? <FiltroDeGrupos rotulo="Grupo do alimento" itens={ALIMENTOS} opcoes={grupos} marcados={f.grupos} aoMudar={(m) => mudar({ ...f, grupos: m })} /> : null}
      <ChipsComContagem rotulo="Origem" itens={ALIMENTOS} opcoes={origens} marcados={f.origens} aoMudar={(m) => mudar({ ...f, origens: m })} />
      <ChipsComContagem rotulo="Macro predominante" itens={ALIMENTOS} marcados={f.macros} aoMudar={(m) => mudar({ ...f, macros: m })}
        opcoes={macros.map((o) => ({ ...o, marca: <MarcaDoMacro cor={MACROS.find((m) => m.chave === o.valor)!.cor} /> }))} />
      <View style={estilos.segmentos}>
        <Escolha compacta rotulo="Medida caseira" opcoes={OPCOES_CURTAS_DE_MIDIA} valor={f.medida} aoMudar={(v) => mudar({ ...f, medida: v })} />
        <Escolha compacta rotulo="Fibra informada" opcoes={OPCOES_CURTAS_DE_MIDIA} valor={f.fibra} aoMudar={(v) => mudar({ ...f, fibra: v })} />
      </View>
    </View>
  );

  return (
    <FolhaDeEscolhaDaBiblioteca<Alimento, FiltrosDeAlimentos>
      visivel
      titulo={titulo}
      assunto="alimentos"
      itens={alimentos}
      idDe={(a) => a.id}
      filtrosAoAbrir={filtrosDoAlimentoAoAbrir(doItem)}
      limpo={SEM_FILTROS_DE_ALIMENTOS}
      chaveDosFiltros={chaveDosFiltrosDoAlimento}
      chips={chipsDosAlimentos}
      semOFiltro={semOFiltroDoAlimento}
      passa={(a, f, busca) => passaNosFiltrosDoAlimento(a, f) && alimentoCoincideComABusca(a, busca)}
      seletores={seletores}
      rotuloDoMostrar={rotuloDoMostrarAlimentos}
      busca={{ rotulo: 'Buscar alimento', placeholder: 'Nome ou grupo', inicial: buscaInicial }}
      ordenar={substitutoDe && ordem === 'parecido' ? (lista) => porParecido(substitutoDe, lista) : porNome}
      idAtual={atual?.alimentoId}
      rotuloDaLista="Alimentos da biblioteca"
      rotuloDaOpcao={(a, doAtual) => {
        const sugerida = substitutoDe ? textoDaQuantidadeSugerida(substitutoDe, a) : null;
        return [a.nome, origemDoAlimento(a), sugerida, doAtual ? 'atual' : ''].filter(Boolean).join(', ');
      }}
      linha={(a, { ativa, atual: doAtual }) => {
        const sugerida = substitutoDe ? textoDaQuantidadeSugerida(substitutoDe, a) : null;
        const categoria = categoriaDoAlimento(a.grupo);
        const Icone = categoria ? ICONE[categoria] : Utensils;
        return (
          <LinhaDaLista titulo={a.nome} marcado={ativa} valores={<ValoresNaEscolha alimento={a} />}
            selos={[{ texto: origemDoAlimento(a), tipo: 'neutro' }, ...(a.criadoNaMontagem ? [{ texto: 'Criado na montagem', tipo: 'neutro' as const }] : []), ...(doAtual ? [{ texto: 'Atual', tipo: 'neutro' as const }] : [])]}
            inicio={(
              <View style={[estilos.icone, { borderColor: cores.divisor, backgroundColor: cores.superficie3 }]}>
                <Icone size={24} color={cores.texto} strokeWidth={2} aria-hidden />
              </View>
            )}
            acoesAoLado acoes={sugerida ? <Texto numerico style={estilos.sugerida}>{sugerida}</Texto> : undefined} />
        );
      }}
      linhaExtra={(resultados, busca) => !criarNaMontagem || (substitutoDe && !pode('BIBLIOTECA_ALTERAR')) ? null : ({
        chave: 'criar', rotulo: busca.trim() ? `Criar “${busca.trim()}”` : 'Criar alimento',
        acionar: () => setCriar(busca.trim()),
        desenho: (ativa) => <LinhaDaLista titulo={busca.trim() ? `Criar “${busca.trim()}”` : 'Criar alimento'} marcado={ativa}
          valores={<Texto variante={resultados ? 'pequeno' : 'subtitulo'}>+ Adicionar um alimento novo</Texto>} />,
      })}
      aoAcionar={aoEscolher}
      vazio={({ comFiltros, busca }) => (
        alimentos.length === 0 ? vazio
          : comFiltros && busca ? `Nenhum alimento com “${busca}” nesses filtros.`
            : comFiltros ? 'Nenhum alimento com esses filtros.'
              : `Nenhum alimento com “${busca}” na biblioteca.`
      )}
      aviso={explicacao ? <Texto variante="suave">{explicacao}</Texto> : undefined}
      antesDaLista={({ visiveis, total }) => (visiveis.length ? (
        <View style={estilos.cabecalho}>
          <View style={estilos.titulo}>
            <Texto variante="pequeno" cor={cores.textoSuave}>{total === 1 ? '1 alimento' : `${inteiroComMilhar(total)} alimentos`}</Texto>
            <DicaDeTexto rotulo="Como ler a lista" texto={substitutoDe ? `${LEGENDA} ${SOBRE_O_SUBSTITUTO}` : LEGENDA} />
          </View>
          {substitutoDe ? <Escolha compacta rotulo="Ordenar por" opcoes={OPCOES_DE_ORDEM} valor={ordem} aoMudar={setOrdem} /> : null}
        </View>
      ) : null)}
      sobreposta={criar !== null ? <FolhaCriarAlimento inicial={criar} mostrarEstado={pode('BIBLIOTECA_ALTERAR')} elegivel={substitutoDe ? (a) => alimentos.some((e) => e.id === a.id) : undefined} aoUsar={aoEscolher} aoFechar={() => setCriar(null)} /> : null}
      aoFechar={aoFechar} />
  );
}

/** "Por 100 g · 128 kcal" e P, C, G e Fibra com as marcas, numa linha; sem kcal, a porção (ou "—"), como na Biblioteca. */
function ValoresNaEscolha({ alimento: a }: { alimento: Alimento }) {
  if (a.kcal == null) return <ValoresDoAlimento alimento={a} />;
  return (
    <View style={estilos.valores}>
      <Texto variante="pequeno" numerico>{`Por ${numeroParaTela(a.baseQuantidade)} ${a.baseUnidade} · ${kcalNaTela(a.kcal)} kcal`}</Texto>
      <ValoresDaDieta totais={{ kcal: a.kcal, proteina: a.proteina, carboidrato: a.carboidrato, gordura: a.gordura, fibra: a.fibra ?? null }} inicio semKcal />
    </View>
  );
}

const estilos = StyleSheet.create({
  painel: { gap: espaco(3) },
  segmentos: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(2) },
  icone: { width: LADO_DA_MINIATURA, height: LADO_DA_MINIATURA, borderWidth: 1, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center' },
  valores: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(0.5) },
  sugerida: { fontSize: 14 },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
});
