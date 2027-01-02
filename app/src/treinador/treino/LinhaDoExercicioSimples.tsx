import { BookPlus, Ellipsis, MessageSquareText } from 'lucide-react-native';
import { useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AlertaDeCuidado } from '../../ui/AlertaDeCuidado';
import type { Configuracao, ExercicioPlano, Grupo } from '../../api/tipos';
import { resumoDaLinhaAvancada, rotuloDoGrupoSimples } from '../../dominio/listaSimples';
import { linhaSimples, motivosAvancados } from '../../dominio/modoSimples';
import { linhaDoPerfilDoExercicio } from '../../dominio/perfilDeResistencia';
import { textoDaCarga } from '../../dominio/unidadeDeCarga';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { LARGURA_DA_ALCA } from '../../ui/ArrasteDaLista';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { IconeBotao } from '../../ui/IconeBotao';
import { NumeroInvertido } from '../../ui/NumeroInvertido';
import { coresDaEdicao } from '../../ui/selecao';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { AvisoDoCampo, ErroDoCampo } from './CamposBasicos';
import { useCamposDaLinhaSimples, type CampoDaLinha } from './CamposDaLinhaSimples';
import { idDoExercicio } from './CartaoExercicio';
import { mostrarAbaixoDaBarra } from '../plano/TelaDoEditor';
import { ContextoDosBlocosNovos } from './blocosNovos';
import { FALTA_A_CARGA } from './cargaDaSerie';
import { estadoDoExercicio } from './estadoDoExercicio';
import { LIMITE_DA_OBSERVACAO, observacaoDoTexto } from './FolhaObservacaoDoExercicio';
import { ALTURA_DO_CONTROLE } from './LinhaDoFormulario';
import { SOBRE_O_RIR, textoDoRirDaLinha } from './SimplesRirOpcional';

export interface PropsDaLinhaSimples {
  exercicio: ExercicioPlano;
  /** Posição na lista (0 = primeiro): o número no quadrado é `posicao + 1`. */
  posicao: number;
  config: Configuracao;
  grupos: readonly Grupo[];
  selecionado: boolean;
  /** Pendência do editor (validação da publicação) neste exercício: contorno vermelho. */
  comProblema: boolean;
  /** 390 px: nome em cima, campos numa grade de 2 embaixo; alça e ⋯ no topo. */
  empilhado: boolean;
  /**
   * A partir de 1600 px (`larguraDoNomeNaLinha`): o nome com esta largura fixa e a observação como campo de texto na linha,
   * depois dos campos. Nula (ou ausente): a observação embaixo do nome, abrindo a folha.
   */
  larguraDoNome?: number | null;
  grupoMuscular?: string | null;
  equipamento?: string | null;
  /** A alça de arraste (nula na linha de grupo, que não se arrasta: fica o espaço para os números alinharem). */
  alca?: ReactNode;
  aoSelecionar: () => void;
  aoMudar: (e: ExercicioPlano) => void;
  aoAbrirMenu: () => void;
  /** Abre a folha "Observação para o aluno" (a mesma do ⋯), pelo texto da observação ou pelo "Adicionar observação". */
  aoAbrirObservacao: () => void;
  aoEditarNoAvancado: () => void;
  /**
   * "Adicionar à biblioteca" do exercício fora dela (D6): o ícone antes do ⋯, que o editor liga à
   * `FolhaAdicionarNaBiblioteca`; sem ele (sem `BIBLIOTECA_ALTERAR` ou só leitura), nada.
   */
  aoAdicionarNaBiblioteca?: () => void;
}

/**
 * Uma linha da lista única do Simples (`docs/planos/modo-simples-lista-unica.md`, item 1): alça, número num quadrado (cheio
 * na linha escolhida), nome com a linha "grupo muscular · equipamento" e a observação (03/12, item 2.2: o texto dela, numa
 * linha, ou "Adicionar observação", que abrem a folha da observação; na linha "Avançado" ela fica só como texto), os campos com o rótulo dentro
 * (`useCamposDaLinhaSimples`) e o ⋯. Tocar no nome escolhe a linha (a prévia do aluno segue); os campos e o ⋯ são irmãos
 * do botão, nunca dentro dele. Cardio: selo "Cardio" e só a Duração. Exercício que o Simples não edita (tipo de série,
 * técnica, grupo…): selo "Avançado" (ou "Avançado · Superset"), o resumo das séries e "Editar no Avançado".
 * Carga e RIR escolhidos pelo ⋯ aparecem em texto ("Carga 60 kg", "RIR 2" com o ⓘ).
 * A partir de 1600 px (`larguraDoNome`, 03/12): alça, número, nome de largura fixa, campos (ou o resumo do Avançado),
 * Carga e RIR, a observação como campo de texto (só na linha simples, cardio inclusive) e o ⋯.
 */
export function LinhaDoExercicioSimples(p: PropsDaLinhaSimples) {
  const { cores, bordas } = useTema();
  const unidade = useUnidadeDeCarga();
  const e = p.exercicio;
  const cardio = e.modalidade === 'CARDIO';
  const nome = e.nome.trim() || 'Exercício sem nome';
  const rotuloDoGrupo = rotuloDoGrupoSimples(e, p.grupos, p.config);
  const motivos = useMemo(() => motivosAvancados(e, p.config), [e, p.config]);
  const avancado = !!rotuloDoGrupo || motivos.length > 0;
  const linha = useMemo(() => (avancado ? null : linhaSimples(e, p.config)), [avancado, e, p.config]);
  const { novos } = useContext(ContextoDosBlocosNovos);
  const estado = useMemo(() => estadoDoExercicio(e, p.config, novos), [e, p.config, novos]);
  const { campos, erro, aviso } = useCamposDaLinhaSimples({ exercicio: e, config: p.config, empilhado: p.empilhado, aoMudar: p.aoMudar,
    aoInteragir: p.selecionado ? undefined : p.aoSelecionar });
  // Com o balão do ⓘ do RIR aberto a linha sobe de camada (na web cada `View` disputa a ordem com as irmãs).
  const [dicaAberta, setDicaAberta] = useState(false);
  const edicao = coresDaEdicao(cores);
  const comErro = p.comProblema || estado.tipo === 'perigo';
  const observacao = e.observacao?.trim() ?? '';
  const grupoEEquipamento = [p.grupoMuscular, p.equipamento].filter(Boolean).join(' · ');
  // A linha "Avançado" mantém a observação só como texto (ela se edita no Avançado); a simples ganha o controle próprio.
  const subtitulo = avancado ? [grupoEEquipamento, observacao ? `“${observacao}”` : null].filter(Boolean).join(' · ') : grupoEEquipamento;
  // 3.2: a fixa sem valor deixa a linha "Avançado" só por isso; o selo âmbar "Falta a carga" e o "Editar no Avançado" já
  // dizem o que fazer, então o selo "Avançado" sairia repetido.
  const seloAvancado = avancado && !(rotuloDoGrupo === null && estado.texto === FALTA_A_CARGA && motivos.every((m) => m === FALTA_A_CARGA));
  const carga = linha && !cardio && linha.cargaKg != null && e.unidade !== 'nenhuma' ? `Carga ${textoDaCarga(linha.cargaKg, unidade)}` : null;
  const rir = linha && !cardio && linha.rir != null ? `RIR ${textoDoRirDaLinha(linha.rir)}` : null;
  // Em linha própria: no fim do subtítulo ele sairia cortado (o Simples nunca esconde dado).
  const perfil = linhaDoPerfilDoExercicio(e);
  // O nome acessível começa pelo texto visível (WCAG 2.5.3) e leva os selos e o subtítulo, que o rótulo esconderia.
  const textosDosSelos = [estado.tipo !== 'sucesso' ? estado.texto : null, cardio ? 'Cardio' : null, seloAvancado ? rotuloDoGrupo ?? 'Avançado' : null].filter(Boolean);
  const rotuloDoBotao = [nome, ...textosDosSelos].join(', ') + [subtitulo, perfil].filter(Boolean).map((t) => `. ${t}`).join('');

  const selos = <>
    {estado.tipo !== 'sucesso' ? <Selo texto={estado.texto} tipo={estado.tipo} Icone={estado.Icone} /> : null}
    {cardio ? <Selo texto="Cardio" /> : null}
    {seloAvancado ? <Selo texto={rotuloDoGrupo ?? 'Avançado'} /> : null}
  </>;

  const direita = avancado ? (
    <View style={[estilos.avancado, p.empilhado ? estilos.avancadoEmpilhado : null]}>
      <Texto variante="suave" numerico style={estilos.resumo} numberOfLines={2}>{resumoDaLinhaAvancada(e, p.config)}</Texto>
      <Botao rotulo="Editar no Avançado" rotuloAcessivel={`Editar no Avançado: ${nome}`} tipo="secundario" tamanho="pequeno" aoTocar={p.aoEditarNoAvancado} />
    </View>
  ) : campos;
  // A partir de 1600 px: nome de largura fixa, Carga e RIR logo depois dos campos (um embaixo do outro, para sobrar mais
  // para a observação) e a observação como campo de texto com a sobra; a linha "Avançado" e a de grupo não têm o campo.
  const naLinha = p.larguraDoNome != null && !p.empilhado;
  const extras = carga || rir ? (
    <View style={[estilos.extras, naLinha ? estilos.extrasNaLinha : null]}>
      {carga ? <Texto variante="pequeno" numerico cor={cores.texto}>{carga}</Texto> : null}
      {rir ? (
        <View style={estilos.rir}>
          <Texto variante="pequeno" numerico cor={cores.texto}>{rir}</Texto>
          <View style={estilos.dica}><DicaDeTexto rotulo="Sobre o RIR" texto={SOBRE_O_RIR} aoMudar={setDicaAberta} /></View>
        </View>
      ) : null}
    </View>
  ) : null;

  return (
    <View nativeID={idDoExercicio(e.uid)} role="group" aria-label={`Exercício ${p.posicao + 1}: ${nome}`} testID="linha-do-simples"
      style={[estilos.linha, {
        borderWidth: bordas.bloco,
        borderColor: comErro ? cores.perigo : p.selecionado ? edicao.borda : cores.borda,
        backgroundColor: p.selecionado ? edicao.fundo : cores.superficie,
        boxShadow: p.selecionado ? edicao.halo : undefined,
      }, dicaAberta ? estilos.porCima : null]}>
      <View style={[estilos.topo, dicaAberta ? estilos.porCima : null]}>
        {p.alca ?? <View style={estilos.semAlca} />}
        <NumeroInvertido numero={p.posicao + 1} invertido={p.selecionado} emEdicao={p.selecionado} />
        <View style={[naLinha ? [estilos.nomeFixo, { width: p.larguraDoNome ?? undefined }] : estilos.nomeBloco, dicaAberta ? estilos.porCima : null]}>
          {/* Botão esticado: o do nome cobre a área do nome e da linha de baixo por trás (o clique no texto passa a ele, que tem
              o nome acessível inteiro); o controle da observação fica por cima, irmão do botão, nunca dentro dele. O nome
              cortado com reticências fica inteiro no `title` (web), no botão, que é o que o ponteiro alcança. */}
          <View style={estilos.areaDoNome}>
            <Pressable ref={tituloNaWeb(nome)} accessibilityRole="button" accessibilityLabel={rotuloDoBotao} accessibilityHint="Escolhe o exercício e mostra a prévia." accessibilityState={{ selected: p.selecionado }}
              aria-current={p.selecionado ? 'true' : undefined} onPress={p.aoSelecionar}
              style={(s) => [estilos.botaoDoNome, { backgroundColor: sobre(s) && !p.selecionado ? cores.sobre : 'transparent' }]} />
            <View pointerEvents="none" aria-hidden style={[estilos.linhaDoNome, naLinha ? estilos.semQuebra : null]}>
              <Texto style={estilos.nome} numberOfLines={p.empilhado ? 2 : 1}>{nome}</Texto>
              {selos}
            </View>
            {avancado || naLinha ? (subtitulo ? <View pointerEvents="none" aria-hidden><Texto variante="suave" numberOfLines={1}>{subtitulo}</Texto></View> : null) : (
              // Sem observação, o "Adicionar observação" nunca encolhe: sem espaço (390 px), desce inteiro para a linha de baixo.
              <View pointerEvents="box-none" style={[estilos.sublinha, observacao ? null : estilos.quebra]}>
                {subtitulo ? <View pointerEvents="none" aria-hidden style={estilos.encolhe}><Texto variante="suave" numberOfLines={1}>{subtitulo}</Texto></View> : null}
                <ObservacaoNaLinha nome={nome} observacao={observacao}
                  aoTocar={() => { if (!p.selecionado) p.aoSelecionar(); p.aoAbrirObservacao(); }} />
              </View>
            )}
            {perfil ? <View pointerEvents="none" aria-hidden><Texto variante="suave" numerico>{perfil}</Texto></View> : null}
          </View>
          {naLinha ? null : extras}
        </View>
        {p.empilhado ? null : direita}
        {naLinha ? extras : null}
        {naLinha ? (avancado ? <View style={estilos.sobra} /> : (
          <CampoDaObservacao nome={nome} observacao={e.observacao ?? null} aoFocar={() => { if (!p.selecionado) p.aoSelecionar(); }}
            aoGravar={(observacao) => p.aoMudar({ ...e, observacao })} />
        )) : null}
        {/* Irmão do botão do nome (nunca dentro dele), no topo em todos os arranjos: empilhado, normal, ≥ 1600 e "Avançado". */}
        {e.exercicioId === null && e.nome.trim() && p.aoAdicionarNaBiblioteca ? (
          <IconeBotao Icone={BookPlus} rotulo={`Adicionar à biblioteca: ${nome}`} aoTocar={() => { if (!p.selecionado) p.aoSelecionar(); p.aoAdicionarNaBiblioteca?.(); }} />
        ) : null}
        <IconeBotao Icone={Ellipsis} rotulo={`Mais ações de ${nome}`} aoTocar={() => { if (!p.selecionado) p.aoSelecionar(); p.aoAbrirMenu(); }} />
      </View>
      {p.empilhado ? <View style={estilos.baixo}>{direita}</View> : null}
      <AlertaDeCuidado exercicioId={e.exercicioId} />
      {avancado ? null : <View style={estilos.mensagens}><ErroDoCampo mensagem={erro} /><AvisoDoCampo mensagem={aviso} /></View>}
    </View>
  );
}

/**
 * Web: leva a linha para baixo da barra grudada e põe o foco no campo com problema (o `campo`, senão o primeiro marcado
 * `campo-invalido`, senão o primeiro da linha, senão o "Editar no Avançado" da linha sem campos). Procura só dentro da
 * linha: o "Descanso:" de outro exercício não conta.
 * shortcut: no nativo não faz nada (o editor rola pelo `AlvoDeRolagem`); trocar por ref quando a lista nativa precisar.
 */
export function focarCampoDaLinha(uid: string, campo?: CampoDaLinha): void {
  if (Platform.OS !== 'web') return;
  const prefixo: Record<CampoDaLinha, string> = { series: 'Séries:', repeticoes: 'Repetições:', descanso: 'Descanso:', duracao: 'Duração:' };
  requestAnimationFrame(() => {
    const linha = document.getElementById(idDoExercicio(uid));
    if (!linha) return;
    const alvo = (campo ? linha.querySelector<HTMLElement>(`[aria-label^="${prefixo[campo]}"]`) : null)
      ?? linha.querySelector<HTMLElement>('[data-testid="campo-invalido"] [role="button"]')
      ?? linha.querySelector<HTMLElement>('[aria-label^="Séries:"], [aria-label^="Duração:"]')
      // Linha "Avançado" (grupo, tipo de série, %…): sem campos, o foco vai ao "Editar no Avançado".
      ?? linha.querySelector<HTMLElement>('[aria-label^="Editar no Avançado"]');
    mostrarAbaixoDaBarra(idDoExercicio(uid));
    // Sem rolar de novo: o foco desfaria a posição abaixo da barra.
    alvo?.focus({ preventScroll: true });
  });
}

/**
 * A observação na linha de baixo do nome: o texto (uma linha, com reticências) ou "Adicionar observação", discreto (13 px,
 * texto suave, que escurece ao passar). Alvo de 24 px no mouse (WCAG 2.5.8) sem a linha crescer; no toque o `hitSlop` leva a 44.
 * O nome acessível começa pelo texto visível (WCAG 2.5.3) e diz de qual exercício é.
 */
function ObservacaoNaLinha({ nome, observacao, aoTocar }: { nome: string; observacao: string; aoTocar: () => void }) {
  const { cores } = useTema();
  const texto = observacao ? `“${observacao}”` : 'Adicionar observação';
  const rotulo = observacao ? `${observacao}. Editar a observação de ${nome}` : `Adicionar observação para ${nome}`;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} onPress={aoTocar} hitSlop={{ top: 10, bottom: 10 }}
      style={(s) => [estilos.observacao, observacao ? estilos.encolhe : estilos.semEncolher, { backgroundColor: sobre(s) ? cores.sobre : 'transparent' }]}>
      {(s) => {
        const cor = sobre(s) ? cores.texto : cores.textoSuave;
        return <>
          <MessageSquareText size={14} color={cor} strokeWidth={2} aria-hidden />
          <Texto variante="pequeno" cor={cor} numberOfLines={1} style={estilos.encolhe}>{texto}</Texto>
        </>;
      }}
    </Pressable>
  );
}

/**
 * A observação como campo de texto na linha (a partir de 1600 px): digita direto, sem a folha. Grava ao sair do campo (Enter
 * também sai: o padrão do campo de uma linha), um passo do Desfazer por edição e nenhum quando nada mudou; Escape volta ao
 * gravado. A regra é a da folha (`observacaoDoTexto`, o mesmo limite). Sem edição em curso mostra o gravado, então o
 * Desfazer, a folha do ⋯ e outra aba aparecem na hora.
 */
function CampoDaObservacao({ nome, observacao, aoGravar, aoFocar }: {
  nome: string;
  observacao: string | null;
  aoGravar: (observacao: string | null) => void;
  aoFocar: () => void;
}) {
  // `null` = sem edição. O ref é o que o blur lê: o Escape logo antes ainda não teria chegado ao estado.
  const [rascunho, setRascunho] = useState<string | null>(null);
  const emEdicao = useRef<string | null>(null);
  const editar = (texto: string | null) => { emEdicao.current = texto; setRascunho(texto); };
  const gravar = () => {
    const texto = emEdicao.current;
    editar(null);
    if (texto === null) return;
    const nova = observacaoDoTexto(texto);
    if (nova !== observacao) aoGravar(nova);
  };
  return (
    <View style={estilos.campoDaObservacao}>
      <Campo rotulo="Observação para o aluno" rotuloOculto rotuloAcessivel={`Observação para o aluno: ${nome}`} placeholder="Observação para o aluno"
        valor={rascunho ?? observacao ?? ''} aoMudar={editar} maxLength={LIMITE_DA_OBSERVACAO} altura={ALTURA_DO_CONTROLE}
        onFocus={aoFocar} onBlur={gravar} onKeyPress={(ev) => { if (ev.nativeEvent.key === 'Escape') editar(null); }} />
    </View>
  );
}

/**
 * Ref que põe o `title` no elemento (o react-native-web não repassa a prop): na web, passar o ponteiro mostra o nome
 * inteiro. No nativo o nó não tem `setAttribute` e nada acontece.
 */
export function tituloNaWeb(texto: string) {
  return (no: unknown) => {
    if (no && typeof no === 'object' && 'setAttribute' in no && typeof no.setAttribute === 'function') no.setAttribute('title', texto);
  };
}

const RECUO_DO_NOME =LARGURA_DA_ALCA + espaco(1) + 28 + espaco(1);

const estilos = StyleSheet.create({
  linha: { borderRadius: RAIO, paddingVertical: espaco(1), paddingHorizontal: espaco(1), gap: espaco(0.5) },
  porCima: { zIndex: 10 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  semAlca: { width: LARGURA_DA_ALCA, flexShrink: 0 },
  nomeBloco: { flex: 1, minWidth: 0, gap: 2 },
  // A partir de 1600 px: a largura vem da lista, a mesma em todas as linhas (os campos alinham).
  nomeFixo: { flexShrink: 0, minWidth: 0, gap: 2 },
  semQuebra: { flexWrap: 'nowrap' },
  campoDaObservacao: { flex: 1, minWidth: 0 },
  sobra: { flex: 1 },
  areaDoNome: { paddingVertical: espaco(0.5), paddingHorizontal: espaco(0.5), marginHorizontal: -espaco(0.5), minHeight: 44, justifyContent: 'center', gap: 2 },
  botaoDoNome: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 8 },
  sublinha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minWidth: 0 },
  quebra: { flexWrap: 'wrap', rowGap: 2 },
  encolhe: { flexShrink: 1, minWidth: 0 },
  semEncolher: { flexShrink: 0 },
  // 18 + 2 × 3 = 24 de alvo; a margem negativa devolve os 4 px para a linha de baixo ter a altura do texto suave (20).
  observacao: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), borderRadius: 6, paddingVertical: 3, marginVertical: -2, paddingHorizontal: espaco(0.5), marginHorizontal: -espaco(0.5) },
  linhaDoNome: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: 4 },
  nome: { fontFamily: fontes.semi, fontSize: 16, lineHeight: 22, flexShrink: 1 },
  extras: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5) },
  extrasNaLinha: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'flex-start', flexShrink: 0 },
  rir: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.25) },
  // O alvo de 44 do ⓘ ocupa só o desenho de 32: não deixa a linha mais alta.
  dica: { marginVertical: -espaco(1), marginHorizontal: -6 },
  avancado: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), flexShrink: 1, maxWidth: 520 },
  avancadoEmpilhado: { flexDirection: 'column', alignItems: 'flex-start', gap: espaco(1), maxWidth: '100%' },
  resumo: { flexShrink: 1 },
  // Empilhado, os campos e o erro começam embaixo do nome: alça, vão, número (28) e vão.
  baixo: { paddingLeft: RECUO_DO_NOME },
  mensagens: { paddingLeft: RECUO_DO_NOME },
});
