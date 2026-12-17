import {
  Apple, ArrowDown, ArrowUp, Bean, Beef, Candy, Carrot, CookingPot, CupSoda, Droplet, Egg, Fish, Milk, Nut, Utensils, Wheat, type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { buscarNaTaco } from '../../api/rotas';
import type { Alimento, CatalogoAlimento, ItemDieta } from '../../api/tipos';
import { LEGENDA_DO_TRACO, textoMostrando } from '../../dominio/catalogo';
import { macroPredominante } from '../../dominio/substitutos';
import {
  bloqueioDoCandidato, bloqueioDoItem, calcularTroca, diferencaNaTela, manterAoAbrir, OPCOES_DE_MANTER, quantidadeDaTroca, textoDaTroca, textoDoResto,
  type Manter, type Troca,
} from '../../dominio/trocaPorEquivalencia';
import {
  alimentoDaTaco, BUSCA_MINIMA_DA_TACO, chaveDoItemDaTaco, CITACAO_DA_TACO, NOTA_DO_CARBOIDRATO_DA_TACO, SELO_DA_TACO, sodioNaTela, tacoDaBusca,
  temTracoNaLinhaComSodio,
} from '../../dominio/taco';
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
import { gravarNaSessao, lerDaSessao } from '../../ui/cacheDaSessao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Escolha } from '../../ui/Escolha';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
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
const SOBRE_A_TROCA = 'Cada alimento mostra a quantidade que mantém o escolhido em “Manter” (arredondada: de 5 em 5 g, abaixo de 50 g de 1 em 1, unidade e medida caseira em ½) e quanto P, C e G mudam; “diferença de” é o que sobra do nutriente mantido.';
/** O "Manter" lembrado na sessão (a folha remonta a cada abertura). */
const CHAVE_DO_MANTER = 'dieta:trocar:manter';

/** O alimento de hoje do item: o da biblioteca ou o da TACO que a dieta já usa (no cache da sessão); senão, nenhum. */
export function alimentoDoItem(item: ItemDieta, alimentos: readonly Alimento[]): Alimento | undefined {
  if (!item.alimentoId) return undefined;
  return alimentos.find((a) => a.id === item.alimentoId) ?? lerDaSessao<Alimento>(chaveDoItemDaTaco(item.alimentoId)) ?? undefined;
}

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
  aoEscolher: (a: Alimento, manter?: Manter) => void;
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
  const [manter, setManter] = useState<Manter>(() => atual ? manterAoAbrir(atual, lerDaSessao<Manter>(CHAVE_DO_MANTER) ?? undefined) : 'quantidade');
  const alimentoAtual = atual ? alimentoDoItem(atual, alimentos) : undefined;
  const troca = (a: Alimento) => atual && a.id !== atual.alimentoId ? calcularTroca(atual, a, manter, alimentoAtual) : null;
  const escolher = (a: Alimento) => {
    if (a.id === atual?.alimentoId) { aoFechar(); return; }
    if (troca(a)?.bloqueio) return;
    aoEscolher(a, atual ? manter : undefined);
  };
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
        const previa = troca(a);
        return [a.nome, origemDoAlimento(a), sugerida, previa && (previa.bloqueio ?? textoDaTroca(previa)), doAtual ? 'atual' : ''].filter(Boolean).join(', ');
      }}
      linha={(a, { ativa, atual: doAtual }) => {
        const sugerida = substitutoDe ? textoDaQuantidadeSugerida(substitutoDe, a) : null;
        const previa = troca(a);
        const categoria = categoriaDoAlimento(a.grupo);
        const Icone = categoria ? ICONE[categoria] : Utensils;
        return (
          <LinhaDaLista titulo={a.nome} marcado={ativa} valores={previa ? <ValoresDaTroca troca={previa} /> : <ValoresNaEscolha alimento={a} />}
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
      aoAcionar={escolher}
      depoisDaLista={({ busca, filtros }) => (
        <SecaoDaTaco busca={busca} filtros={filtros} aoEscolher={escolher} aoFechar={aoFechar}
          idAtual={atual?.alimentoId} itemAtual={atual} alimentoAtual={alimentoAtual} manter={manter} />
      )}
      vazio={({ comFiltros, busca }) => (
        alimentos.length === 0 ? vazio
          : comFiltros && busca ? `Nenhum alimento com “${busca}” nesses filtros.`
            : comFiltros ? 'Nenhum alimento com esses filtros.'
              : `Nenhum alimento com “${busca}” na biblioteca.`
      )}
      aviso={explicacao || atual ? <View style={estilos.painel}>
        {explicacao ? <Texto variante="suave">{explicacao}</Texto> : null}
        {atual ? <Escolha compacta chips rotulo="Manter" valor={manter}
          opcoes={OPCOES_DE_MANTER.map((o) => ({ ...o, desabilitada: !!bloqueioDoItem(atual, o.valor), motivo: bloqueioDoItem(atual, o.valor) ?? undefined }))}
          aoMudar={(m) => { setManter(m); gravarNaSessao(CHAVE_DO_MANTER, m); }} /> : null}
      </View> : undefined}
      antesDaLista={({ visiveis, total }) => (visiveis.length ? (
        <View style={estilos.cabecalho}>
          <View style={estilos.titulo}>
            <Texto variante="pequeno" cor={cores.textoSuave}>{total === 1 ? '1 alimento' : `${inteiroComMilhar(total)} alimentos`}</Texto>
            <DicaDeTexto rotulo="Como ler a lista" texto={substitutoDe ? `${LEGENDA} ${SOBRE_O_SUBSTITUTO}` : atual ? SOBRE_A_TROCA : LEGENDA} />
          </View>
          {substitutoDe ? <Escolha compacta rotulo="Ordenar por" opcoes={OPCOES_DE_ORDEM} valor={ordem} aoMudar={setOrdem} /> : null}
        </View>
      ) : null)}
      sobreposta={criar !== null ? (
        <FolhaCriarAlimento inicial={criar} mostrarEstado={pode('BIBLIOTECA_ALTERAR')}
          elegivel={(a) => (!substitutoDe || alimentos.some((e) => e.id === a.id)) && !troca(a)?.bloqueio}
          impedimentoDeUso={atual ? (valores) => bloqueioDoCandidato(valores, manter) : undefined}
          aoUsar={escolher} aoFechar={() => setCriar(null)} />
      ) : null}
      aoFechar={aoFechar} />
  );
}

/**
 * A seção "TACO" (17/12, `docs/planos/taco-biblioteca-base.md`), depois dos alimentos da consultoria no "Escolher alimento" e
 * no "Trocar alimento": a TACO é base de leitura direta, e a dieta usa o item sem copiá-lo para a biblioteca. Busca a partir
 * de 2 letras (com a pausa da digitação), só o que a consultoria ainda não tem (a cópia esconde o original, pelo nome),
 * até 30 com o "Mostrando X de Y", só com `BIBLIOTECA_LER`. Na troca, o mesmo filtro de macro predominante da lista. A
 * linha tem o selo "TACO", os valores com "Tr" e "—" e o sódio; a fonte e a nota do carboidrato ficam no rodapé. Escolher
 * guarda o item no cache da sessão (o editor o acha para recalcular) e entrega o `alimentoDaTaco`.
 */
export function SecaoDaTaco({ busca, filtros, aoEscolher, idAtual, aoFechar, itemAtual, alimentoAtual, manter = 'quantidade' }: {
  itemAtual?: ItemDieta;
  alimentoAtual?: Alimento;
  manter?: Manter;
  busca: string;
  filtros: FiltrosDeAlimentos;
  aoEscolher: (a: Alimento) => void;
  /** O alimento do item trocado: a linha dele diz "Atual" e escolhê-la só fecha. */
  idAtual?: string | null;
  aoFechar?: () => void;
}) {
  const { cores } = useTema();
  const { pode } = useSessao();
  const termo = useAtrasado(busca.trim(), 300);
  const chave = pode('BIBLIOTECA_LER') && termo.length >= BUSCA_MINIMA_DA_TACO ? `taco:busca:${termo}` : null;
  const carga = useCarregar(chave, () => buscarNaTaco(termo));
  if (chave === null || carga.dadosDeOutraChave) return null;
  if (carga.erro) return <Texto variante="suave">Não foi possível buscar na TACO agora.</Texto>;
  if (!carga.dados) return null;
  const { itens: todos, total } = tacoDaBusca(carga.dados);
  const itens = todos.filter((c) => filtros.macros.size === 0 || filtros.macros.has(macroPredominante(c) ?? ''));
  if (itens.length === 0) return null;
  const escolher = (c: CatalogoAlimento) => {
    if (c.id === idAtual) { aoFechar?.(); return; }
    const a = alimentoDaTaco(c);
    if (itemAtual && calcularTroca(itemAtual, a, manter, alimentoAtual).bloqueio) return;
    gravarNaSessao(chaveDoItemDaTaco(c.id), a);
    aoEscolher(a);
  };
  const mostrando = textoMostrando(itens.length, itens.length === todos.length ? total : itens.length);
  return (
    <View style={estilos.secaoDaTaco} role="group" aria-label="Alimentos da TACO">
      <Texto variante="secao" nivel={3}>TACO</Texto>
      <ListaDeLinhas divisorias>
        {itens.map((c) => {
          const categoria = categoriaDoAlimento(c.grupo);
          const Icone = categoria ? ICONE[categoria] : Utensils;
          const atual = c.id === idAtual;
          const previa = itemAtual && !atual ? calcularTroca(itemAtual, alimentoDaTaco(c), manter, alimentoAtual) : null;
          return (
            <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={[c.nome, SELO_DA_TACO, previa && (previa.bloqueio ?? textoDaTroca(previa)), atual ? 'atual' : ''].filter(Boolean).join(', ')} disabled={!!previa?.bloqueio} onPress={() => escolher(c)}>
              <LinhaDaLista titulo={c.nome} valores={previa ? <ValoresDaTroca troca={previa} /> : <ValoresDoAlimento alimento={c} tracos={c.tracos} sodio={sodioNaTela(c)} />}
                selos={[{ texto: SELO_DA_TACO, tipo: 'neutro' }, ...(atual ? [{ texto: 'Atual', tipo: 'neutro' as const }] : [])]}
                inicio={(
                  <View style={[estilos.icone, { borderColor: cores.divisor, backgroundColor: cores.superficie3 }]}>
                    <Icone size={24} color={cores.texto} strokeWidth={2} aria-hidden />
                  </View>
                )} />
            </Pressable>
          );
        })}
      </ListaDeLinhas>
      {mostrando ? <Texto variante="pequeno" accessibilityLiveRegion="polite">{mostrando}</Texto> : null}
      <Texto variante="pequeno">{[CITACAO_DA_TACO, NOTA_DO_CARBOIDRATO_DA_TACO, itens.some(temTracoNaLinhaComSodio) ? `${LEGENDA_DO_TRACO}.` : null].filter(Boolean).join(' · ')}</Texto>
    </View>
  );
}

function destaqueDaDiferenca(valor: number | null | undefined) {
  return (valor ?? 0) > 10 ? 'perigo' : (valor ?? 0) < -10 ? 'sucesso' : 'neutro';
}

function ValoresDaTroca({ troca }: { troca: Troca }) {
  const { cores } = useTema();
  if (troca.bloqueio) return <Texto variante="pequeno">{troca.bloqueio}</Texto>;
  const resto = textoDoResto(troca);
  const destaque = destaqueDaDiferenca(troca.resto?.valor);

  return (
    <View style={estilos.previaDaTroca}>
      <Texto variante="pequeno" numerico>{`${quantidadeDaTroca(troca)} · ${kcalNaTela(troca.valores.kcal)} kcal`}</Texto>
      <View style={estilos.valores}>
        {MACROS.map(({ chave, curto, cor }) => {
          const valor = troca.diferenca[chave];
          const tom = destaqueDaDiferenca(valor);
          return (
            <View key={chave} style={estilos.macroDaTroca}>
              <MarcaDoMacro cor={cor} />
              <Texto variante="pequeno" numerico cor={tom === 'neutro' ? cores.texto : cores[tom]}>
                {`${curto} ${diferencaNaTela(valor)}`}
              </Texto>
            </View>
          );
        })}
        {resto ? <Selo texto={resto} tipo={destaque}
          Icone={destaque === 'perigo' ? ArrowUp : destaque === 'sucesso' ? ArrowDown : undefined} /> : null}
      </View>
      {troca.avisos.map((aviso) => <Texto key={aviso} variante="pequeno">{aviso}</Texto>)}
    </View>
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
  previaDaTroca: { gap: espaco(0.5) },
  macroDaTroca: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  sugerida: { fontSize: 14 },
  secaoDaTaco: { gap: espaco(1.5), marginTop: espaco(2) },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
});
