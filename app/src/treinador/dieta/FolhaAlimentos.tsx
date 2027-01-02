import {
  Apple, Bean, Beef, Candy, Carrot, CookingPot, CupSoda, Droplet, Egg, Fish, Milk, Nut, Utensils, Wheat, type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { buscarNaTaco } from '../../api/rotas';
import type { Alimento, CatalogoAlimento, ItemDieta } from '../../api/tipos';
import { avisosDeAlergeno } from '../../dominio/alergenos';
import { LEGENDA_DO_TRACO, temTracoNaLinha, textoMostrando } from '../../dominio/catalogo';
import {
  type ImpedimentoDoCandidato, impedimentoDoCandidato, macroPredominante, rotuloDoAdicionarSubstitutos, semOAlimentoAtual, TEXTO_DO_IMPEDIMENTO, textoDaSelecaoDeSubstitutos, vagasDeSubstituto,
} from '../../dominio/substitutos';
import {
  bloqueioDoCandidato, calcularTroca, manterAoAbrir, textoDaTroca, type Manter,
} from '../../dominio/trocaPorEquivalencia';
import {
  alimentoDaTaco, BUSCA_MINIMA_DA_TACO, chaveDoItemDaTaco, CITACAO_DA_TACO, ehDaTaco, NOTA_DO_CARBOIDRATO_DA_TACO, SELO_DA_TACO, sodioNaTela, tacoDaBusca,
  temTracoNaLinhaComSodio,
} from '../../dominio/taco';
import {
  alimentoCoincideComABusca, categoriaDoAlimento, chaveDosFiltrosDoAlimento, chipsDosAlimentos, contagemDasOrigens, contagemDosGruposDeAlimento,
  contagemDosMacros, filtrosDoAlimentoAoAbrir, OPCOES_DE_ORDEM, origemDoAlimento, passaNosFiltrosDoAlimento, porNome, porParecido,
  rotuloDoMostrarAlimentos, SEM_FILTROS_DE_ALIMENTOS, semOFiltroDoAlimento,
  type CategoriaDoAlimento, type FiltrosDeAlimentos, type OrdemDosAlimentos,
} from '../../dominio/escolhaDoAlimento';
import { juntarSemRepetir, rotuloDoAdicionarVarios, textoDosMarcados } from '../../dominio/escolhaDeVarios';
import { OPCOES_CURTAS_DE_MIDIA } from '../../dominio/exerciciosDaBiblioteca';
import { inteiroComMilhar, numeroParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { gravarNaSessao, lerDaSessao } from '../../ui/cacheDaSessao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Escolha } from '../../ui/Escolha';
import { AlertaDeAlergeno, useAlergenosDaDieta } from '../../ui/AlertaDeAlergeno';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { kcalNaTela, MACROS, MarcaDoMacro, ValoresDaDieta } from '../../ui/ValoresDaDieta';
import { ValoresDoAlimento } from '../biblioteca/AbaAlimentos';
import { ChipsComContagem, FiltroDeGrupos, LADO_DA_MINIATURA } from '../biblioteca/ModalidadeDoExercicio';
import { useSessao } from '../../sessao/SessaoProvider';
import { FolhaCriarAlimento } from './FolhaCriarAlimento';
import { ComCaixa, RodapeDeVarios, useMarcados } from '../EscolhaDeVarios';
import { FolhaDeEscolhaDaBiblioteca } from '../FolhaDeEscolhaDaBiblioteca';
import { CartaoDoCandidato, TopoDaTroca } from './TrocaDeAlimento';

const ICONE: Record<CategoriaDoAlimento, LucideIcon> = {
  cereais: Wheat, verduras: Carrot, frutas: Apple, carnes: Beef, ovos: Egg, pescados: Fish, leite: Milk, leguminosas: Bean,
  gorduras: Droplet, doces: Candy, bebidas: CupSoda, nozes: Nut, pratos: CookingPot,
};

const ALIMENTOS = ['alimento', 'alimentos'] as const;
const LEGENDA = 'P = proteína, C = carboidrato, G = gordura e Fibra, em gramas, na quantidade de cada linha ("Por 100 g").';
const SOBRE_O_SUBSTITUTO = 'A quantidade sugerida mantém o que você escolhe em Manter (Calorias, por padrão) e mostra o que sobra; você pode mudar. O substituto não soma no total.';
const LEGENDA_DO_SUBSTITUTO = 'P, C e G mostram a diferença, em gramas, contra o item de hoje: acima de +10 g em vermelho (▲), abaixo de −10 g em verde (▼).';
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
 * - Adicionar alimento: `aoAdicionar` sem `substitutoDe` (31/12): marca vários, da biblioteca e da TACO, e adiciona de uma vez.
 * - Um por vez (`aoEscolher`): trocar, ligar um termo, a proposta do assistente.
 * - Trocar alimento (`atual`): a folha abre filtrada pelo macro predominante do item; `explicacao` diz o que fica do item.
 * - Na troca e no substituto o próprio alimento do item não aparece nem conta (`semOAlimentoAtual`, 19/12); outro com o mesmo
 *   nome fica, com o aviso âmbar "Parecido com o alimento atual" (`calcularTroca`); o já adicionado fica marcado e desabilitado.
 * - Adicionar substituto (`substitutoDe`): a mesma abertura filtrada, a quantidade sugerida à direita de cada linha (a mesma
 *   que `novoSubstituto` grava) e o "Ordenar por: Mais parecido com o atual". Nada disso muda a regra da dieta.
 */
export function FolhaAlimentos({
  alimentos,
  aoEscolher,
  aoAdicionar,
  aoFechar,
  titulo = 'Escolher alimento',
  explicacao,
  vazio = 'Nenhum alimento na biblioteca. Use “Item manual” ou importe alimentos na Biblioteca.',
  atual,
  substitutoDe,
  buscaInicial,
  criarNaMontagem = false,
  soDaBiblioteca = false,
}: {
  alimentos: Alimento[];
  /** Escolha única (trocar, ligar um termo). */
  aoEscolher?: (a: Alimento, manter?: Manter) => void;
  /** Marcar vários: os marcados, na ordem da escolha, e o "Manter" de agora (só o substituto o usa). */
  aoAdicionar?: (lista: Alimento[], manter: Manter) => void;
  aoFechar: () => void;
  titulo?: string;
  explicacao?: string;
  /** Texto quando não há alimento para escolher. */
  vazio?: string;
  /** O item que está sendo trocado. */
  atual?: ItemDieta;
  /** O item que ganha os substitutos: a folha marca vários (até as vagas do item) e adiciona de uma vez. */
  substitutoDe?: ItemDieta;
  /** A busca já preenchida ao abrir. */
  buscaInicial?: string;
  criarNaMontagem?: boolean;
  /** Quem abre precisa de um alimento da biblioteca (o plano novo do Over): sem a seção da TACO. */
  soDaBiblioteca?: boolean;
}) {
  const { cores } = useTema();
  const { pode } = useSessao();
  const alertas = useAlertasDaEscolha();
  const [criar, setCriar] = useState<string | null>(null);
  // O substituto abre em "Mais parecido com o atual" (18/12).
  const [ordem, setOrdem] = useState<OrdemDosAlimentos>(substitutoDe ? 'parecido' : 'nome');
  const marcados = useMarcados<Alimento>();
  const varios = !!aoAdicionar;
  const doItem = atual ?? substitutoDe;
  // A troca lembra o "Manter" da sessão; o substituto abre sempre em Calorias (Saraiva, 18/12), ou em Quantidade se o item não tem kcal.
  const [manter, setManter] = useState<Manter>(() => atual ? manterAoAbrir(atual, lerDaSessao<Manter>(CHAVE_DO_MANTER) ?? undefined) : substitutoDe ? manterAoAbrir(substitutoDe, undefined) : 'quantidade');
  const alimentoAtual = atual ? alimentoDoItem(atual, alimentos) : undefined;
  const troca = (a: Alimento) => atual && a.id !== atual.alimentoId ? calcularTroca(atual, a, manter, alimentoAtual) : null;
  // O substituto usa a mesma conta (`calcularTroca`, sem medida caseira); sem ela no `manter` escolhido, não entra.
  const contaDoSubstituto = (a: Alimento) => substitutoDe ? calcularTroca(substitutoDe, a, manter, undefined, true) : null;
  const vagas = substitutoDe ? vagasDeSubstituto(substitutoDe) : 0;
  const impedimento = (a: Alimento) => (substitutoDe ? impedimentoDoCandidato(substitutoDe, a, marcados.tem(a.id), marcados.quantos) : null);
  // O já adicionado aparece marcado (e desabilitado): o treinador vê que ele já está lá.
  const marcadoNaFolha = (a: Alimento) => marcados.tem(a.id) || impedimento(a) === 'adicionado';
  const candidatos = semOAlimentoAtual(doItem, alimentos);
  const adicionar = (extra: Alimento[] = []) => aoAdicionar?.(juntarSemRepetir(marcados.lista, extra), manter);
  const escolher = (a: Alimento) => {
    if (varios) { if (!impedimento(a)) marcados.alternar(a); return; }
    if (troca(a)?.bloqueio) return;
    aoEscolher?.(a, doItem ? manter : undefined);
  };
  // A troca e o substituto têm o topo fixo, a busca com os chips numa linha e o "Limpar filtros" só ali (17/12 e 18/12).
  const naTroca = !!doItem;
  const grupos = contagemDosGruposDeAlimento(candidatos);
  const origens = contagemDasOrigens(candidatos);
  const macros = contagemDosMacros(candidatos);

  const seletores = (f: FiltrosDeAlimentos, mudar: (f: FiltrosDeAlimentos) => void) => (
    <View style={estilos.painel}>
      {grupos.length ? <FiltroDeGrupos umaColuna rotulo="Grupo do alimento" itens={ALIMENTOS} opcoes={grupos} marcados={f.grupos} aoMudar={(m) => mudar({ ...f, grupos: m })} /> : null}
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
      itens={candidatos}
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
      rotuloDaLista="Alimentos da biblioteca"
      rotuloDaOpcao={(a) => {
        const previa = troca(a) ?? contaDoSubstituto(a);
        const motivo = impedimento(a);
        return [a.nome, origemDoAlimento(a), ...alertas(a), previa && (previa.bloqueio ?? textoDaTroca(previa)), ...(previa?.avisos ?? []), motivo ? TEXTO_DO_IMPEDIMENTO[motivo].toLowerCase() : ''].filter(Boolean).join(', ');
      }}
      linha={(a, { ativa, marcado }) => {
        const previa = troca(a) ?? contaDoSubstituto(a);
        const motivo = impedimento(a);
        const categoria = categoriaDoAlimento(a.grupo);
        const Icone = categoria ? ICONE[categoria] : Utensils;
        const icone = (
          <View style={[estilos.icone, { borderColor: cores.divisor, backgroundColor: cores.superficie3 }]}>
            <Icone size={24} color={cores.texto} strokeWidth={2} aria-hidden />
          </View>
        );
        if (previa) {
          return <CartaoDoCandidato aviso={<AlertaDaEscolha alimento={a} />} nome={a.nome} icone={substitutoDe ? <ComCaixa marcado={marcado} desabilitado={!!motivo}>{icone}</ComCaixa> : icone} troca={previa} ativa={ativa}
            selos={[origemDoAlimento(a), ...(a.marca ? [a.marca] : []), ...(a.criadoNaMontagem ? ['Criado na montagem'] : []), ...(motivo && motivo !== 'limite' ? [TEXTO_DO_IMPEDIMENTO[motivo]] : [])]} />;
        }
        return (
          <LinhaDaLista titulo={a.nome} marcado={ativa} valores={<><ValoresNaEscolha alimento={a} /><AlertaDaEscolha alimento={a} /></>}
            selos={[{ texto: origemDoAlimento(a), tipo: 'neutro' }, ...(a.marca ? [{ texto: a.marca, tipo: 'neutro' as const }] : []), ...(a.criadoNaMontagem ? [{ texto: 'Criado na montagem', tipo: 'neutro' as const }] : [])]}
            inicio={varios ? <ComCaixa marcado={marcado}>{icone}</ComCaixa> : icone} />
        );
      }}
      multiplo={varios}
      marcado={marcadoNaFolha}
      desabilitado={(a) => !!impedimento(a)}
      linhaExtra={(resultados, busca) => !criarNaMontagem || (substitutoDe && (!pode('BIBLIOTECA_ALTERAR') || marcados.quantos >= vagas)) ? null : ({
        chave: 'criar', rotulo: busca.trim() ? `Criar “${busca.trim()}”` : 'Criar alimento',
        acionar: () => setCriar(busca.trim()),
        desenho: (ativa) => <LinhaDaLista titulo={busca.trim() ? `Criar “${busca.trim()}”` : 'Criar alimento'} marcado={ativa}
          valores={<Texto variante={resultados ? 'pequeno' : 'subtitulo'}>+ Adicionar um alimento novo</Texto>} />,
      })}
      aoAcionar={escolher}
      depoisDaLista={soDaBiblioteca ? undefined : ({ busca, filtros }) => (
        <SecaoDaTaco busca={busca} filtros={filtros} aoEscolher={escolher}
          idAtual={doItem?.alimentoId} itemAtual={atual} alimentoAtual={alimentoAtual} manter={manter}
          selecao={varios ? { substitutoDe, marcado: marcadoNaFolha, impedimento } : undefined} />
      )}
      vazio={({ comFiltros, busca }) => (
        candidatos.length === 0 ? vazio
          : comFiltros && busca ? `Nenhum alimento com “${busca}” nesses filtros.`
            : comFiltros ? 'Nenhum alimento com esses filtros.'
              : `Nenhum alimento com “${busca}” na biblioteca.`
      )}
      aviso={explicacao ? <Texto variante="suave">{explicacao}</Texto> : undefined}
      faixaFixa={atual ? <TopoDaTroca item={atual} manter={manter} aoMudar={(m) => { setManter(m); gravarNaSessao(CHAVE_DO_MANTER, m); }} />
        : substitutoDe ? <TopoDaTroca substituto item={substitutoDe} manter={manter} aoMudar={setManter} /> : undefined}
      barraEmUmaLinha={naTroca}
      limparNoPainel={!naTroca}
      fimDaBarra={naTroca ? ({ total }) => <Texto variante="pequeno" numerico cor={cores.textoSuave}>{total === 1 ? '1 alimento' : `${inteiroComMilhar(total)} alimentos`}</Texto> : undefined}
      antesDaLista={({ visiveis, total }) => {
        if (substitutoDe) {
          return visiveis.length ? (
            <View style={estilos.cabecalho}>
              <DicaDeTexto rotulo="Como ler a lista" texto={`${LEGENDA_DO_SUBSTITUTO} ${SOBRE_O_SUBSTITUTO}`} />
              <Escolha compacta rotulo="Ordenar por" opcoes={OPCOES_DE_ORDEM} valor={ordem} aoMudar={setOrdem} />
            </View>
          ) : null;
        }
        return !naTroca && visiveis.length ? (
          <View style={estilos.cabecalho}>
            <View style={estilos.titulo}>
              <Texto variante="pequeno" cor={cores.textoSuave}>{total === 1 ? '1 alimento' : `${inteiroComMilhar(total)} alimentos`}</Texto>
              <DicaDeTexto rotulo="Como ler a lista" texto={visiveis.some(temTracoNaLinha) ? `${LEGENDA} ${LEGENDA_DO_TRACO}.` : LEGENDA} />
            </View>
          </View>
        ) : null;
      }}
      statusDoRodape={varios ? (
        <Texto variante="pequeno" numerico role="status" numberOfLines={2}>
          {substitutoDe ? textoDaSelecaoDeSubstitutos(marcados.quantos, vagas) : textoDosMarcados(marcados.lista.map((a) => a.nome))}
        </Texto>
      ) : undefined}
      rodape={varios ? (
        <RodapeDeVarios quantos={marcados.quantos} motivo="Marque ao menos um alimento." aoCancelar={aoFechar} aoAdicionar={() => adicionar()}
          rotulo={substitutoDe ? rotuloDoAdicionarSubstitutos(marcados.quantos) : rotuloDoAdicionarVarios(marcados.quantos, ALIMENTOS)} />
      ) : undefined}
      sobreposta={criar !== null ? (
        <FolhaCriarAlimento inicial={criar} semTaco={soDaBiblioteca} mostrarEstado={pode('BIBLIOTECA_ALTERAR')} gruposDaConsultoria={alimentos.map((a) => a.grupo)}
          elegivel={(a) => (!substitutoDe || ehDaTaco(a) || alimentos.some((e) => e.id === a.id)) && !troca(a)?.bloqueio && !contaDoSubstituto(a)?.bloqueio}
          impedimentoDeUso={doItem ? (valores) => bloqueioDoCandidato(valores, manter) : undefined}
          aoUsar={varios ? (a) => adicionar([a]) : escolher} aoFechar={() => setCriar(null)} />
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
 * guarda o item no cache da sessão (o editor o acha para recalcular) e entrega o `alimentoDaTaco`. O próprio alimento do item
 * (`idAtual`, na troca e no substituto) não aparece (19/12).
 */
export function SecaoDaTaco({ busca, filtros, aoEscolher, idAtual, itemAtual, alimentoAtual, manter = 'quantidade', selecao }: {
  itemAtual?: ItemDieta;
  /** Marcar vários ("Adicionar alimento" e "Adicionar substituto"): cada linha marca (com a caixa) em vez de escolher, com o mesmo impedimento da lista de cima. */
  selecao?: { substitutoDe?: ItemDieta; marcado: (a: Alimento) => boolean; impedimento: (a: Alimento) => ImpedimentoDoCandidato | null };
  alimentoAtual?: Alimento;
  manter?: Manter;
  busca: string;
  filtros: FiltrosDeAlimentos;
  aoEscolher: (a: Alimento) => void;
  /** O alimento do item trocado (ou que ganha os substitutos): fica fora da seção. */
  idAtual?: string | null;
}) {
  const { cores } = useTema();
  const { pode } = useSessao();
  const alertas = useAlertasDaEscolha();
  const termo = useAtrasado(busca.trim(), 300);
  const chave = pode('BIBLIOTECA_LER') && termo.length >= BUSCA_MINIMA_DA_TACO ? `taco:busca:${termo}` : null;
  const carga = useCarregar(chave, () => buscarNaTaco(termo));
  if (chave === null || carga.dadosDeOutraChave) return null;
  if (carga.erro) return <Texto variante="suave">Não foi possível buscar na TACO agora.</Texto>;
  if (!carga.dados) return null;
  const { itens: todos, total } = tacoDaBusca(carga.dados);
  const itens = todos.filter((c) => c.id !== idAtual && (filtros.macros.size === 0 || filtros.macros.has(macroPredominante(c) ?? '')));
  if (itens.length === 0) return null;
  const escolher = (c: CatalogoAlimento) => {
    const a = alimentoDaTaco(c);
    if (selecao?.impedimento(a)) return;
    if (!selecao && itemAtual && calcularTroca(itemAtual, a, manter, alimentoAtual).bloqueio) return;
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
          const a = alimentoDaTaco(c);
          const previa = selecao?.substitutoDe ? calcularTroca(selecao.substitutoDe, a, manter, undefined, true)
            : itemAtual ? calcularTroca(itemAtual, a, manter, alimentoAtual) : null;
          const motivo = selecao?.impedimento(a) ?? null;
          const marcado = !!selecao?.marcado(a);
          const icone = (
            <View style={[estilos.icone, { borderColor: cores.divisor, backgroundColor: cores.superficie3 }]}>
              <Icone size={24} color={cores.texto} strokeWidth={2} aria-hidden />
            </View>
          );
          return (
            <Pressable key={c.id} accessibilityRole={selecao ? 'checkbox' : 'button'} accessibilityState={selecao ? { checked: marcado, disabled: !!motivo } : undefined}
              aria-checked={selecao ? marcado : undefined}
              accessibilityLabel={[c.nome, SELO_DA_TACO, ...alertas(a), previa && (previa.bloqueio ?? textoDaTroca(previa)), ...(previa?.avisos ?? []), motivo ? TEXTO_DO_IMPEDIMENTO[motivo].toLowerCase() : ''].filter(Boolean).join(', ')}
              disabled={selecao ? !!motivo : !!previa?.bloqueio} onPress={() => escolher(c)}>
              {previa ? (
                <CartaoDoCandidato aviso={<AlertaDaEscolha alimento={a} />} nome={c.nome} icone={selecao ? <ComCaixa marcado={marcado} desabilitado={!!motivo}>{icone}</ComCaixa> : icone} troca={previa} ativa={false}
                  selos={[SELO_DA_TACO, ...(motivo && motivo !== 'limite' ? [TEXTO_DO_IMPEDIMENTO[motivo]] : [])]} />
              ) : (
                <LinhaDaLista titulo={c.nome} valores={<><ValoresDoAlimento alimento={c} tracos={c.tracos} sodio={sodioNaTela(c)} /><AlertaDaEscolha alimento={a} /></>}
                  selos={[{ texto: SELO_DA_TACO, tipo: 'neutro' }]} inicio={selecao ? <ComCaixa marcado={marcado}>{icone}</ComCaixa> : icone} />
              )}
            </Pressable>
          );
        })}
      </ListaDeLinhas>
      {mostrando ? <Texto variante="pequeno" accessibilityLiveRegion="polite">{mostrando}</Texto> : null}
      <Texto variante="pequeno">{[CITACAO_DA_TACO, NOTA_DO_CARBOIDRATO_DA_TACO, itens.some(temTracoNaLinhaComSodio) ? `${LEGENDA_DO_TRACO}.` : null].filter(Boolean).join(' · ')}</Texto>
    </View>
  );
}

/** Na escolha só o que alerta: "Não conferido" em cada linha da biblioteca só faria ruído. */
function AlertaDaEscolha({ alimento }: { alimento: Alimento }) {
  return <AlertaDeAlergeno itens={[{ alimentoId: alimento.id || null, nome: alimento.nome, grupo: alimento.grupo }]} soAlertas />;
}

/** O mesmo alerta em texto, para o rótulo da linha (que substitui o conteúdo no leitor de tela). */
function useAlertasDaEscolha() {
  const dados = useAlergenosDaDieta();
  return (a: Alimento) => avisosDeAlergeno([{ alimentoId: a.id || null, nome: a.nome, grupo: a.grupo }], dados).filter((x) => x.tom !== 'neutro').map((x) => x.texto);
}

/** "Por 100 g · 128 kcal" e P, C, G e Fibra com as marcas, numa linha; sem kcal, a porção (ou "—"), como na Biblioteca. */
function ValoresNaEscolha({ alimento: a }: { alimento: Alimento }) {
  // Com traço, a linha é a da Biblioteca: a `ValoresDaDieta` só aceita número.
  if (a.kcal == null || temTracoNaLinha(a)) return <ValoresDoAlimento alimento={a} tracos={a.tracos} />;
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
  secaoDaTaco: { gap: espaco(1.5), marginTop: espaco(2) },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
});
