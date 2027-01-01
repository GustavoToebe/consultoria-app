import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Configuracao, ExercicioPlano } from '../../api/tipos';
import { lerDescanso, lerQuantidade, opcoesDeQuantidade, opcoesDoDescanso, textoCurtoDoDescanso } from '../../dominio/camposDaSerie';
import { lerDuracao } from '../../dominio/cardio';
import { LIMITE_SERIES, novoExercicio } from '../../dominio/editorTreino';
import { aplicarLinhaSimples, lerReps, linhaSimples, OPCOES_DE_REPS, textoDeReps, type LinhaSimples } from '../../dominio/modoSimples';
import { escalar } from '../../dominio/preferencias';
import { validarExercicio } from '../../dominio/validacaoDoTreino';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { ALTURA_DO_CONTROLE } from './LinhaDoFormulario';
import { problemasPorSerie } from './opcoesDoEditor';

/** Repetição digitada que `lerReps` não aceita: a lista mostra isto e nada é gravado. */
export const MENSAGEM_DE_REPS_INVALIDAS = 'Use um número (12), uma faixa (8 a 12) ou AMRAP.';

/** A opção do que foi digitado nas Repetições ("8-10" vira "8 a 10"); ilegível, nula. */
export function opcaoDeReps(texto: string): { valor: string; rotulo: string } | null {
  const lidas = lerReps(texto);
  if ('erro' in lidas) return null;
  const valor = textoDeReps(lidas);
  return { valor, rotulo: valor };
}

/** Os campos da linha do Simples; o nome acessível de cada um começa por este rótulo ("Descanso: 90 s. Escolher."). */
export type CampoDaLinha = 'series' | 'repeticoes' | 'descanso' | 'duracao';

/** Larguras na linha do PC (o rótulo vai dentro do campo): Séries ~96, Repetições ~150, Descanso ~140, Duração ~180. */
const LARGURA: Record<CampoDaLinha, number> = { series: 96, repeticoes: 150, descanso: 140, duracao: 180 };
/** Na grade de 2 do celular, o mínimo para "Repetições" caber inteira na caixa (em 360 px a palavra quebrava no meio). */
const REPETICOES_NA_GRADE = 130;
/** Durações oferecidas no cardio (min); o resto se digita, de 1 a 600 (a faixa da validação). */
const DURACOES = [5, 10, 15, 20, 30, 45, 60];

/** Qual campo da linha um problema da série 1 aponta (chave relativa à série: `repsMin`, `descansoSegundos`, `cardio.duracaoMin`). */
export function campoDoProblema(chave: string): CampoDaLinha | null {
  if (/^(reps|amrap)/.test(chave)) return 'repeticoes';
  if (/descanso/i.test(chave)) return 'descanso';
  if (/duracao|^cardio/i.test(chave)) return 'duracao';
  return null;
}

/** Soma de larguras da linha do PC, para a lista decidir quando empilhar. */
export function larguraDosCampos(cardio: boolean, fatorTexto = 1): number {
  const campos: CampoDaLinha[] = cardio ? ['duracao'] : ['series', 'repeticoes', 'descanso'];
  return campos.reduce((t, c) => t + escalar(LARGURA[c], fatorTexto), 0) + (campos.length - 1) * espaco(1);
}

const opcaoDaDuracao = (t: string) => {
  const n = lerDuracao(t);
  return n ? { valor: n, rotulo: `${n} min` } : null;
};

/**
 * Séries, Repetições e Descanso (cardio: só a Duração) da linha do Simples, cada um uma `EscolhaSuspensa` com o rótulo
 * dentro, "Digite ou escolha" e o ✓ no valor atual. Toda mudança passa por
 * `aplicarLinhaSimples` e sai por `aoMudar`), sem Tipo e Carga (a carga e o RIR são do ⋯) e sem `rotuloAcessivel`: o nome
 * de cada campo começa por "Séries:", "Repetições:", "Descanso:" ou "Duração:" (o "ir à pendência" do editor procura
 * por eles; o nome do exercício está no grupo da linha). O campo com problema fica num invólucro `campo-invalido`.
 * Devolve os campos e a mensagem (erro ou aviso) para a linha mostrar embaixo.
 */
export function useCamposDaLinhaSimples({ exercicio: e, config, empilhado, aoMudar, aoInteragir }: {
  exercicio: ExercicioPlano;
  config: Configuracao;
  /** 390 px: grade de 2 colunas na largura toda; senão, larguras fixas lado a lado. */
  empilhado: boolean;
  aoMudar: (e: ExercicioPlano) => void;
  /** Mexer num campo também escolhe a linha (a prévia segue). */
  aoInteragir?: () => void;
}): { campos: ReactNode; erro: string | null; aviso: string | null } {
  const { fatorTexto } = useTema();
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  const linha = useMemo(() => linhaSimples(e, config), [e, config]);
  const cardio = e.modalidade === 'CARDIO';
  // A série 1 fala por todas (são iguais): a mesma validação da publicação.
  const daSerie = useMemo(() => {
    const r = validarExercicio({ ...novoExercicio(), nome: 'Exercício', modalidade: e.modalidade, series: e.series }, config);
    return problemasPorSerie(r.erros, r.avisos, e.series.length)[0] ?? { erros: {}, avisos: {} };
  }, [e.series, e.modalidade, config]);
  if (!linha) return { campos: null, erro: null, aviso: null };

  const aplicar = (parcial: Partial<LinhaSimples>) => {
    aoInteragir?.();
    const r = aplicarLinhaSimples(e, { ...linha, ...parcial, quantidade: parcial.quantidade ?? Math.max(1, linha.quantidade) }, config);
    if ('erro' in r) { setErroLocal(r.erro); return; }
    setErroLocal(null);
    aoMudar(r.exercicio);
  };
  const invalidos = new Set<CampoDaLinha>();
  for (const chave of Object.keys(daSerie.erros)) { const c = campoDoProblema(chave); if (c) invalidos.add(c); }
  if (!e.series.length) invalidos.add(cardio ? 'duracao' : 'series');
  const erro = erroLocal ?? Object.values(daSerie.erros)[0] ?? null;
  const aviso = erro ? null : Object.values(daSerie.avisos)[0] ?? null;

  const caixa = (campo: CampoDaLinha, filho: ReactNode) => (
    <View key={campo} testID={invalidos.has(campo) ? 'campo-invalido' : undefined} aria-invalid={invalidos.has(campo) || undefined}
      style={empilhado ? [estilos.naGrade, campo === 'repeticoes' ? { minWidth: escalar(REPETICOES_NA_GRADE, fatorTexto) } : null] : { width: escalar(LARGURA[campo], fatorTexto) }}>
      {filho}
    </View>
  );

  const campos = cardio ? caixa('duracao',
    <EscolhaSuspensa<number | null> rotulo="Duração" titulo="Duração do cardio" valor={linha.duracaoMin}
      opcoes={[...new Set([...DURACOES, ...(linha.duracaoMin != null ? [linha.duracaoMin] : [])])].sort((a, b) => a - b).map((n) => ({ valor: n, rotulo: `${n} min` }))}
      rotuloDaBusca="Digite ou escolha" textoVazio="Digite os minutos, de 1 a 600." style={estilos.controle}
      digitado={{ maxLength: 7, opcao: opcaoDaDuracao }}
      aoMudar={(duracaoMin) => { if (duracaoMin !== linha.duracaoMin) aplicar({ duracaoMin }); }} />,
  ) : [
    caixa('series',
      <EscolhaSuspensa<number> rotulo="Séries" titulo="Quantas séries" valor={linha.quantidade}
        opcoes={opcoesDeQuantidade(linha.quantidade, LIMITE_SERIES)} rotuloDaBusca="Digite ou escolha" textoVazio={`Digite um número de 1 a ${LIMITE_SERIES}.`}
        style={estilos.controle}
        digitado={{ maxLength: 3, opcao: (t) => { const n = lerQuantidade(t, LIMITE_SERIES); return n ? { valor: n, rotulo: String(n) } : null; } }}
        aoMudar={(quantidade) => { if (quantidade !== linha.quantidade) aplicar({ quantidade }); }} />),
    caixa('repeticoes',
      <EscolhaSuspensa<string> rotulo="Repetições" titulo="Repetições" valor={linha.repsTexto}
        opcoes={[...OPCOES_DE_REPS, ...(linha.repsTexto && !(OPCOES_DE_REPS as readonly string[]).includes(linha.repsTexto) ? [linha.repsTexto] : [])].map((r) => ({ valor: r, rotulo: r }))}
        rotuloDaBusca="Digite ou escolha" textoVazio={MENSAGEM_DE_REPS_INVALIDAS} style={estilos.controle}
        digitado={{ maxLength: 9, opcao: opcaoDeReps }}
        aoMudar={(repsTexto) => { if (repsTexto !== linha.repsTexto) aplicar({ repsTexto }); }} />),
    caixa('descanso',
      // "Nenhum" grava nulo (R1128-C18), como no avançado.
      <EscolhaSuspensa<number | null> rotulo="Descanso" titulo="Descanso depois da série" valor={linha.descansoSegundos}
        opcoes={opcoesDoDescanso(linha.descansoSegundos)} rotuloDaBusca="Digite ou escolha" textoVazio="Use segundos (75), 1:30 ou 2 min, até 60 min."
        style={estilos.controle}
        digitado={{ maxLength: 12, opcao: (t) => { const seg = lerDescanso(t); return seg != null ? { valor: seg, rotulo: textoCurtoDoDescanso(seg) } : null; } }}
        aoMudar={(descansoSegundos) => { if (descansoSegundos !== linha.descansoSegundos) aplicar({ descansoSegundos }); }} />),
  ];

  return {
    campos: <View style={empilhado ? estilos.grade : estilos.colunas}>{campos}</View>,
    erro,
    aviso,
  };
}

const estilos = StyleSheet.create({
  colunas: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexShrink: 0 },
  // 390 px: dois por linha, o terceiro estica (o Descanso fica com a linha toda).
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), width: '100%' },
  naGrade: { flexGrow: 1, flexBasis: '40%', minWidth: 0 },
  controle: { minHeight: ALTURA_DO_CONTROLE },
});
