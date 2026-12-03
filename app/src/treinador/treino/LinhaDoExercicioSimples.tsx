import { Ellipsis } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { Configuracao, ExercicioPlano, Grupo } from '../../api/tipos';
import { resumoDaLinhaAvancada, rotuloDoGrupoSimples } from '../../dominio/listaSimples';
import { linhaSimples, motivosAvancados } from '../../dominio/modoSimples';
import { textoDaCarga } from '../../dominio/unidadeDeCarga';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { LARGURA_DA_ALCA } from '../../ui/ArrasteDaLista';
import { Botao } from '../../ui/Botao';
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
import { estadoDoExercicio } from './estadoDoExercicio';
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
  grupoMuscular?: string | null;
  equipamento?: string | null;
  /** A alça de arraste (nula na linha de grupo, que não se arrasta: fica o espaço para os números alinharem). */
  alca?: ReactNode;
  aoSelecionar: () => void;
  aoMudar: (e: ExercicioPlano) => void;
  aoAbrirMenu: () => void;
  aoEditarNoAvancado: () => void;
}

/**
 * Uma linha da lista única do Simples (`docs/planos/modo-simples-lista-unica.md`, item 1): alça, número num quadrado (cheio
 * na linha escolhida), nome com a linha "grupo muscular · equipamento · “observação”", os campos com o rótulo dentro
 * (`useCamposDaLinhaSimples`) e o ⋯. Tocar no nome escolhe a linha (a prévia do aluno segue); os campos e o ⋯ são irmãos
 * do botão, nunca dentro dele. Cardio: selo "Cardio" e só a Duração. Exercício que o Simples não edita (tipo de série,
 * técnica, grupo…): selo "Avançado" (ou "Avançado · Superset"), o resumo das séries e "Editar no Avançado".
 * Carga e RIR escolhidos pelo ⋯ aparecem em texto ("Carga 60 kg", "RIR 2" com o ⓘ).
 */
export function LinhaDoExercicioSimples(p: PropsDaLinhaSimples) {
  const { cores, bordas } = useTema();
  const unidade = useUnidadeDeCarga();
  const e = p.exercicio;
  const cardio = e.modalidade === 'CARDIO';
  const nome = e.nome.trim() || 'Exercício sem nome';
  const rotuloDoGrupo = rotuloDoGrupoSimples(e, p.grupos, p.config);
  const avancado = useMemo(() => !!rotuloDoGrupo || motivosAvancados(e, p.config).length > 0, [rotuloDoGrupo, e, p.config]);
  const linha = useMemo(() => (avancado ? null : linhaSimples(e, p.config)), [avancado, e, p.config]);
  const estado = useMemo(() => estadoDoExercicio(e, p.config), [e, p.config]);
  const { campos, erro, aviso } = useCamposDaLinhaSimples({ exercicio: e, config: p.config, empilhado: p.empilhado, aoMudar: p.aoMudar,
    aoInteragir: p.selecionado ? undefined : p.aoSelecionar });
  // Com o balão do ⓘ do RIR aberto a linha sobe de camada (na web cada `View` disputa a ordem com as irmãs).
  const [dicaAberta, setDicaAberta] = useState(false);
  const edicao = coresDaEdicao(cores);
  const comErro = p.comProblema || estado.tipo === 'perigo';
  const subtitulo = [p.grupoMuscular, p.equipamento, e.observacao?.trim() ? `“${e.observacao.trim()}”` : null].filter(Boolean).join(' · ');
  const carga = linha && !cardio && linha.cargaKg != null && e.unidade !== 'nenhuma' ? `Carga ${textoDaCarga(linha.cargaKg, unidade)}` : null;
  const rir = linha && !cardio && linha.rir != null ? `RIR ${textoDoRirDaLinha(linha.rir)}` : null;
  // O nome acessível começa pelo texto visível (WCAG 2.5.3) e leva os selos e o subtítulo, que o rótulo esconderia.
  const textosDosSelos = [estado.tipo !== 'sucesso' ? estado.texto : null, cardio ? 'Cardio' : null, avancado ? rotuloDoGrupo ?? 'Avançado' : null].filter(Boolean);
  const rotuloDoBotao = [nome, ...textosDosSelos].join(', ') + (subtitulo ? `. ${subtitulo}` : '');

  const selos = <>
    {estado.tipo !== 'sucesso' ? <Selo texto={estado.texto} tipo={estado.tipo} Icone={estado.Icone} /> : null}
    {cardio ? <Selo texto="Cardio" /> : null}
    {avancado ? <Selo texto={rotuloDoGrupo ?? 'Avançado'} /> : null}
  </>;

  const direita = avancado ? (
    <View style={[estilos.avancado, p.empilhado ? estilos.avancadoEmpilhado : null]}>
      <Texto variante="suave" numerico style={estilos.resumo} numberOfLines={2}>{resumoDaLinhaAvancada(e, p.config)}</Texto>
      <Botao rotulo="Editar no Avançado" rotuloAcessivel={`Editar no Avançado: ${nome}`} tipo="secundario" tamanho="pequeno" aoTocar={p.aoEditarNoAvancado} />
    </View>
  ) : campos;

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
        <View style={[estilos.nomeBloco, dicaAberta ? estilos.porCima : null]}>
          <Pressable accessibilityRole="button" accessibilityLabel={rotuloDoBotao} accessibilityHint="Escolhe o exercício e mostra a prévia." accessibilityState={{ selected: p.selecionado }}
            aria-current={p.selecionado ? 'true' : undefined} onPress={p.aoSelecionar}
            style={(s) => [estilos.botaoDoNome, { backgroundColor: sobre(s) && !p.selecionado ? cores.sobre : 'transparent' }]}>
            <View style={estilos.linhaDoNome}>
              <Texto style={estilos.nome} numberOfLines={p.empilhado ? 2 : 1}>{nome}</Texto>
              {selos}
            </View>
            {subtitulo ? <Texto variante="suave" numberOfLines={1}>{subtitulo}</Texto> : null}
          </Pressable>
          {carga || rir ? (
            <View style={estilos.extras}>
              {carga ? <Texto variante="pequeno" numerico cor={cores.texto}>{carga}</Texto> : null}
              {rir ? (
                <View style={estilos.rir}>
                  <Texto variante="pequeno" numerico cor={cores.texto}>{rir}</Texto>
                  <View style={estilos.dica}><DicaDeTexto rotulo="Sobre o RIR" texto={SOBRE_O_RIR} aoMudar={setDicaAberta} /></View>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
        {p.empilhado ? null : direita}
        <IconeBotao Icone={Ellipsis} rotulo={`Mais ações de ${nome}`} aoTocar={() => { if (!p.selecionado) p.aoSelecionar(); p.aoAbrirMenu(); }} />
      </View>
      {p.empilhado ? <View style={estilos.baixo}>{direita}</View> : null}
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

const RECUO_DO_NOME = LARGURA_DA_ALCA + espaco(1) + 28 + espaco(1);

const estilos = StyleSheet.create({
  linha: { borderRadius: RAIO, paddingVertical: espaco(1), paddingHorizontal: espaco(1), gap: espaco(0.5) },
  porCima: { zIndex: 10 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  semAlca: { width: LARGURA_DA_ALCA, flexShrink: 0 },
  nomeBloco: { flex: 1, minWidth: 0, gap: 2 },
  botaoDoNome: { borderRadius: 8, paddingVertical: espaco(0.5), paddingHorizontal: espaco(0.5), marginHorizontal: -espaco(0.5), minHeight: 44, justifyContent: 'center', gap: 2 },
  linhaDoNome: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: 4 },
  nome: { fontFamily: fontes.semi, fontSize: 16, lineHeight: 22, flexShrink: 1 },
  extras: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5) },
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
