import { useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { Configuracao, ExercicioPlano } from '../../api/tipos';
import { lerDescanso, lerQuantidade, opcoesDeQuantidade, opcoesDoDescanso, textoCurtoDoDescanso } from '../../dominio/camposDaSerie';
import { corDoTipoDeSerie } from '../../dominio/corDaSerie';
import { LIMITE_SERIES, novoExercicio } from '../../dominio/editorTreino';
import { codigoTrabalho, nomeDoTipo, papelDe } from '../../dominio/metodologia';
import { aplicarLinhaSimples, lerReps, linhaSimples, OPCOES_DE_REPS, textoDeReps, type LinhaSimples } from '../../dominio/modoSimples';
import { escalar } from '../../dominio/preferencias';
import { textoDaCarga } from '../../dominio/unidadeDeCarga';
import { validarExercicio } from '../../dominio/validacaoDoTreino';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { CamadaDaSerie, fundoDaSerie } from '../../ui/CamadaDaSerie';
import { CampoNumerico } from '../../ui/Campos';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { corDaSerie, LARGURA_DA_FAIXA_DA_SERIE, pinturaDaSerie } from '../../ui/pinturaDaSerie';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { AvisoDoCampo, ErroDoCampo } from './CamposBasicos';
import { LARGURA_DA_COLUNA_SERIE, LARGURA_MAXIMA_DAS_COLUNAS as MAXIMA } from './colunasDasSeries';
import { ALTURA_DO_CONTROLE } from './LinhaDoFormulario';
import { problemasPorSerie } from './opcoesDoEditor';
import { SOBRE_O_RIR, textoDoRirDaLinha } from './SimplesRirOpcional';
import { LARGURA_DAS_COLUNAS } from './TabelaDeBlocos';

/** Repetição digitada que `lerReps` não aceita: a lista mostra isto e nada é gravado. */
export const MENSAGEM_DE_REPS_INVALIDAS = 'Use um número (12), uma faixa (8 a 12) ou AMRAP.';

/** Larguras dos controles (as do `LinhaDoVolume`, 27/11): Séries ~96, Repetições e Descanso ~128. */
const LARGURA_DAS_SERIES = 96;
const LARGURA_DO_CONTROLE = 128;
/** Canto da linha: o mesmo `RAIO_DA_LINHA` das séries do avançado (`TabelaDeBlocos`). */
const RAIO_DA_LINHA = 12;
/**
 * Com o RIR, a linha só fica em colunas se Tipo, Carga e RIR couberem inteiros ao lado dos três controles: a conta usa o
 * texto de cada um (≈ 8 px por letra no corpo de 15 px), mais o selo (24) e o ⓘ (32 desenhado + 4 de vão).
 */
const LARGURA_POR_LETRA = 8;
const FOLGA_DO_SELO = 24;
const LARGURA_DO_I = 36;
const VAO_COM_RIR = espaco(1.5);

/** A opção do que foi digitado nas Repetições ("8-10" vira "8 a 10"); ilegível, nula. */
export function opcaoDeReps(texto: string): { valor: string; rotulo: string } | null {
  const lidas = lerReps(texto);
  if ('erro' in lidas) return null;
  const valor = textoDeReps(lidas);
  return { valor, rotulo: valor };
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * O exercício no modo Simples (`docs/planos/modo-simples-do-editor.md`): uma linha "N séries · tipo · carga · RIR ·
 * repetições · descanso" no lugar da tabela de séries, no mesmo cartão pintado das linhas de série do avançado. Toda mudança
 * passa por `aplicarLinhaSimples` (vira N séries de trabalho normais) e sai por `aoMudar`, o mesmo caminho do cartão
 * (Desfazer e "Alterações não salvas" valem). O RIR igual em todas as séries (D19 revista) aparece em texto, como a carga,
 * com o ⓘ; sem RIR, nada dele. A largura que decide é a desta coluna, não a da janela: abaixo de `LARGURA_DAS_COLUNAS` (ou,
 * com o RIR, de onde tudo cabe sem corte) a linha empilha (selo, carga e RIR em cima, os controles numa grade de 2).
 * Cardio: só a Duração (D4).
 */
export function SimplesLinhaDeSeries({ exercicio: e, config, semCarga, aoMudar }: {
  exercicio: ExercicioPlano;
  config: Configuracao;
  /** Exercício sem carga (unidade "nenhuma"): sem a coluna Carga. */
  semCarga: boolean;
  aoMudar: (e: ExercicioPlano) => void;
}) {
  const { cores, variante, bordas, identificacao, preferencias, fatorTexto } = useTema();
  const unidade = useUnidadeDeCarga();
  const [largura, setLargura] = useState<number | null>(ultimaLargura);
  const medir = (ev: LayoutChangeEvent) => { ultimaLargura = ev.nativeEvent.layout.width; setLargura(ultimaLargura); };
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  // Com o balão do ⓘ do RIR aberto a linha sobe de camada: o que vem depois no cartão pintaria por cima (web).
  const [dicaAberta, setDicaAberta] = useState(false);
  const linha = useMemo(() => linhaSimples(e, config), [e, config]);
  const cardio = e.modalidade === 'CARDIO';
  // O erro e o aviso da série 1 (a mesma validação da publicação): as séries são iguais, a 1ª fala por todas.
  const daSerie = useMemo(() => {
    const r = validarExercicio({ ...novoExercicio(), nome: 'Exercício', modalidade: e.modalidade, series: e.series }, config);
    return problemasPorSerie(r.erros, r.avisos, e.series.length)[0] ?? { erros: {}, avisos: {} };
  }, [e.series, e.modalidade, config]);
  if (!linha) return null;

  const aplicar = (parcial: Partial<LinhaSimples>) => {
    // Sem séries (exercício recém-criado), repetições, descanso ou duração criam a primeira: com 0 nada seria gravado.
    const r = aplicarLinhaSimples(e, { ...linha, ...parcial, quantidade: parcial.quantidade ?? Math.max(1, linha.quantidade) }, config);
    if ('erro' in r) { setErroLocal(r.erro); return; }
    setErroLocal(null);
    aoMudar(r.exercicio);
  };
  const nome = e.nome.trim() || 'o exercício';
  const erro = erroLocal ?? Object.values(daSerie.erros)[0] ?? null;
  const aviso = erro ? null : Object.values(daSerie.avisos)[0] ?? null;
  const rir = !cardio && linha.rir != null ? textoDoRirDaLinha(linha.rir) : null;

  if (cardio) {
    const duracao = linha.duracaoMin;
    // Cardio não tem cor de tipo: a mesma linha, neutra.
    const neutra = pinturaDaSerie(null, 'CHEIA', cores, variante, bordas.item);
    return (
      <View onLayout={medir} style={estilos.raiz}>
        <View role="group" aria-label={`Prescrição de ${nome}: ${duracao != null ? `duração ${duracao} min` : 'sem duração'}`} testID="linha-simples"
          style={[estilos.linha, fundoDaSerie(neutra, cores.superficie)]}>
          <View style={[estilos.caixa, { width: escalar(LARGURA_DO_CONTROLE, fatorTexto) + 2 * espaco(1.5), maxWidth: '100%' }]}>
            <CampoNumerico rotulo="Duração" rotuloAcessivel={`Duração de ${nome}`} inteiro sufixo="min" valor={duracao} erro={erro}
              aoMudar={(duracaoMin) => aplicar({ duracaoMin })} />
          </View>
          <CamadaDaSerie pintura={neutra} ativa={false} raio={RAIO_DA_LINHA} />
        </View>
        <AvisoDoCampo mensagem={aviso} />
      </View>
    );
  }

  const codigo = e.series[0]?.tipo ?? codigoTrabalho(config);
  const nomeTipo = nomeDoTipo(config, codigo) || 'Trabalho';
  const cor = corDaSerie(preferencias?.corDasSeries ?? 'TIPO', corDoTipoDeSerie(codigo, papelDe(config, codigo)), identificacao, cores);
  const pintura = pinturaDaSerie(cor.cor, 'CHEIA', cores, variante, bordas.item);
  const recuo = cor.cor ? LARGURA_DA_FAIXA_DA_SERIE : 0;
  const larguraDasSeries = { width: Math.max(LARGURA_DA_COLUNA_SERIE, escalar(LARGURA_DAS_SERIES, fatorTexto)) };
  const larguraDoControle = { width: escalar(LARGURA_DO_CONTROLE, fatorTexto) };
  const carga = linha.cargaKg != null ? textoDaCarga(linha.cargaKg, unidade) : '—';
  const doTexto = (t: string, folga = 0) => escalar(LARGURA_POR_LETRA * t.length + folga, fatorTexto);
  const larguraDoRir = { width: rir ? doTexto(rir, LARGURA_DO_I) : 0 };
  // Em colunas a partir de `LARGURA_DAS_COLUNAS`; com o RIR, só a partir de onde tudo cabe sem corte (senão empilha).
  const colunas = semCarga ? 5 : 6;
  const minimoComRir = 2 * espaco(1.5) + recuo + larguraDasSeries.width + 2 * larguraDoControle.width + larguraDoRir.width
    + doTexto(nomeTipo, FOLGA_DO_SELO) + (semCarga ? 0 : doTexto(carga)) + (colunas - 1) * VAO_COM_RIR;
  // Com o RIR, um vão menor entre as colunas (cabeçalho e linha iguais): "20 kg" e "0 (Falha)" cabem lado a lado em 1280.
  const vao = rir ? { gap: VAO_COM_RIR } : null;
  const empilhado = largura !== null && largura < (rir ? Math.max(LARGURA_DAS_COLUNAS, minimoComRir) : LARGURA_DAS_COLUNAS);
  const opcoesDeReps = [...OPCOES_DE_REPS, ...(linha.repsTexto && !(OPCOES_DE_REPS as readonly string[]).includes(linha.repsTexto) ? [linha.repsTexto] : [])]
    .map((r) => ({ valor: r, rotulo: r }));
  const rotuloDoGrupo = `Séries de ${nome}: ${linha.quantidade ? plural(linha.quantidade, 'série', 'séries') : 'nenhuma série'} de ${nomeTipo}, `
    + `${linha.repsTexto ? `${linha.repsTexto} repetições` : 'sem repetições'}, `
    + `${linha.descansoSegundos != null ? `descanso ${textoCurtoDoDescanso(linha.descansoSegundos)}` : 'sem descanso'}`
    + `${!semCarga && linha.cargaKg != null ? `, carga ${carga}` : ''}`
    + `${rir ? `, RIR ${rir}` : ''}`;

  const series = (
    <EscolhaSuspensa<number> rotulo="Séries" rotuloAcessivel={`Séries de ${nome}`} titulo="Quantas séries" valor={linha.quantidade}
      opcoes={opcoesDeQuantidade(linha.quantidade, LIMITE_SERIES)} rotuloDaBusca="Digite ou escolha" textoVazio={`Digite um número de 1 a ${LIMITE_SERIES}.`}
      style={estilos.controle}
      digitado={{ maxLength: 3, opcao: (t) => { const n = lerQuantidade(t, LIMITE_SERIES); return n ? { valor: n, rotulo: String(n) } : null; } }}
      aoMudar={(quantidade) => { if (quantidade !== linha.quantidade) aplicar({ quantidade }); }} />
  );
  const reps = (
    <EscolhaSuspensa<string> rotulo="Repetições" rotuloAcessivel={`Repetições de ${nome}`} titulo="Repetições" valor={linha.repsTexto} opcoes={opcoesDeReps}
      rotuloDaBusca="Digite ou escolha" textoVazio={MENSAGEM_DE_REPS_INVALIDAS} style={estilos.controle}
      digitado={{ maxLength: 9, opcao: opcaoDeReps }}
      aoMudar={(repsTexto) => { if (repsTexto !== linha.repsTexto) aplicar({ repsTexto }); }} />
  );
  const descanso = (
    // "Nenhum" grava nulo (R1128-C18), como no avançado.
    <EscolhaSuspensa<number | null> rotulo="Descanso" rotuloAcessivel={`Descanso de ${nome}`} titulo="Descanso depois da série" valor={linha.descansoSegundos}
      opcoes={opcoesDoDescanso(linha.descansoSegundos)} rotuloDaBusca="Digite ou escolha" textoVazio="Use segundos (75), 1:30 ou 2 min, até 60 min."
      style={estilos.controle}
      digitado={{ maxLength: 12, opcao: (t) => { const seg = lerDescanso(t); return seg != null ? { valor: seg, rotulo: textoCurtoDoDescanso(seg) } : null; } }}
      aoMudar={(descansoSegundos) => { if (descansoSegundos !== linha.descansoSegundos) aplicar({ descansoSegundos }); }} />
  );
  const selo = <Selo texto={nomeTipo} categoria={cor.categoria ?? undefined} />;
  const naGrade = { flexBasis: escalar(LARGURA_DO_CONTROLE, fatorTexto) };

  // O RIR em texto (como a carga) e o ⓘ: o alvo de 44 não aumenta a linha (a margem negativa de `estilos.dica`).
  const dicaDoRir = <DicaDeTexto rotulo="Sobre o RIR" texto={SOBRE_O_RIR} aoMudar={setDicaAberta} />;
  // Balão aberto: cada caixa entre o ⓘ e a raiz sobe de camada, senão a grade, a camada pintada da linha e o que vem
  // depois no cartão pintariam por cima (na web toda `View` posicionada disputa a ordem com as irmãs).
  const porCima = dicaAberta ? estilos.porCima : null;

  return (
    <View onLayout={medir} style={[estilos.raiz, porCima]}>
      {/* Cabeçalho só visual (como o da tabela): o grupo e cada controle já dizem o nome. */}
      {empilhado ? null : (
        <View style={[estilos.colunas, vao, estilos.cabecalho, { marginLeft: recuo }]} aria-hidden importantForAccessibility="no-hide-descendants">
          <Texto variante="rotulo" style={larguraDasSeries}>Séries</Texto>
          <Texto variante="rotulo" style={estilos.tipo}>Tipo</Texto>
          {semCarga ? null : <Texto variante="rotulo" style={estilos.carga}>Carga</Texto>}
          {rir ? <Texto variante="rotulo" style={larguraDoRir}>RIR</Texto> : null}
          <Texto variante="rotulo" style={larguraDoControle}>Reps</Texto>
          <Texto variante="rotulo" style={larguraDoControle}>Descanso</Texto>
        </View>
      )}
      <View role="group" aria-label={rotuloDoGrupo} testID="linha-simples"
        style={[estilos.linha, { paddingLeft: recuo }, fundoDaSerie(pintura, cores.superficie)]}>
        {empilhado ? (
          <View style={[estilos.caixa, estilos.empilhado, porCima]}>
            <View style={[estilos.topo, porCima]}>
              {selo}
              {semCarga ? null : <Texto variante="pequeno" numerico>{`Carga: ${carga}`}</Texto>}
              {rir ? (
                <View style={estilos.rir}>
                  <Texto variante="pequeno" numerico>{`RIR: ${rir}`}</Texto>
                  <View style={estilos.dica}>{dicaDoRir}</View>
                </View>
              ) : null}
            </View>
            <View style={estilos.grade}>
              <View style={[estilos.celulaDaGrade, naGrade]}>{series}</View>
              <View style={[estilos.celulaDaGrade, naGrade]}>{reps}</View>
              <View style={[estilos.celulaDaGrade, naGrade]}>{descanso}</View>
            </View>
          </View>
        ) : (
          <View style={[estilos.caixa, estilos.colunas, vao, porCima]}>
            <View style={larguraDasSeries}>{series}</View>
            <View style={estilos.tipo}>{selo}</View>
            {semCarga ? null : <Texto numerico style={[estilos.carga, estilos.valor]}>{carga}</Texto>}
            {rir ? (
              <View style={[estilos.rir, larguraDoRir, porCima]}>
                <Texto numerico style={estilos.valor}>{rir}</Texto>
                <View style={estilos.dica}>{dicaDoRir}</View>
              </View>
            ) : null}
            <View style={larguraDoControle}>{reps}</View>
            <View style={larguraDoControle}>{descanso}</View>
          </View>
        )}
        <CamadaDaSerie pintura={pintura} ativa={false} raio={RAIO_DA_LINHA} />
      </View>
      <ErroDoCampo mensagem={erro} />
      <AvisoDoCampo mensagem={aviso} />
    </View>
  );
}

/**
 * Última largura medida (o cartão remonta ao trocar de exercício e todos têm a mesma largura), como no `EditorSeries`.
 * shortcut: na 1ª montagem ainda não há medida e a linha sai em colunas por um quadro também no estreito; se o salto
 * incomodar, medir mais acima.
 */
let ultimaLargura: number | null = null;

const estilos = StyleSheet.create({
  raiz: { gap: espaco(0.5) },
  porCima: { zIndex: 10 },
  linha: { width: '100%', borderRadius: RAIO_DA_LINHA },
  caixa: { paddingHorizontal: espaco(1.5), paddingVertical: espaco(1.25) },
  colunas: { flexDirection: 'row', alignItems: 'center', gap: espaco(2), width: '100%' },
  // Mesmo recuo da linha, para os rótulos caírem sobre os controles.
  cabecalho: { paddingHorizontal: espaco(1.5) },
  // Tipo e Carga cedem quando falta espaço (entre 540 e ~700 px de coluna); os controles não encolhem.
  tipo: { flexGrow: 3, flexShrink: 1, flexBasis: 150, minWidth: 0, maxWidth: MAXIMA.tipo },
  carga: { flexGrow: 3, flexShrink: 1, flexBasis: 120, minWidth: 0, maxWidth: MAXIMA.carga },
  valor: { fontSize: 15, lineHeight: 21 },
  controle: { minHeight: ALTURA_DO_CONTROLE },
  empilhado: { gap: espaco(1) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  celulaDaGrade: { flexGrow: 1, minWidth: 0 },
  rir: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), flexShrink: 0 },
  // O alvo de 44 do ⓘ ocupa só o desenho de 32 (o alvo continua inteiro): não deixa a fileira do topo empilhado mais
  // alta que o selo nem a coluna do RIR mais larga.
  dica: { marginVertical: -espaco(1), marginHorizontal: -6 },
});
