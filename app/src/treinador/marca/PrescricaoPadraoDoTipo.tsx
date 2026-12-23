import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Carga, Configuracao } from '../../api/tipos';
import type { TipoEmEdicao } from '../../dominio/edicaoMetodologia';
import { cargaDoModo } from '../../dominio/editorTreino';
import { mascaraDeNumero } from '../../dominio/formatos';
import { tipoTrabalho } from '../../dominio/metodologia';
import { escalar } from '../../dominio/preferencias';
import { resumoDaPrescricaoPadrao } from '../../dominio/prescricaoPadraoDoTipo';
import type { Problemas } from '../../dominio/validacaoDeSerie';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';
import { ErroDoCampo, EscolhaDoRir } from '../treino/CamposDaPrescricao';
import { escolhaDeCargaDoPapel } from '../treino/cargaDaSerie';
import { CampoDaSerie } from '../treino/LinhaDoFormulario';
import { rotulosDaFaixa, subProblemas } from '../treino/opcoesDoEditor';

type UnidadeDaFaixa = '%' | 'kg';
const OPCOES_DA_UNIDADE: { valor: UnidadeDaFaixa; rotulo: string }[] = [{ valor: '%', rotulo: '%' }, { valor: 'kg', rotulo: 'kg' }];
const LARGURA_DO_RIR = 96;
const LARGURA_DO_KG = 88;

const faixaGravadaEmKg = (c: Carga | null | undefined) => c?.modo === 'ACIMA_DA_ANTERIOR' && (c.kgMin ?? c.kgMax) != null;
const faixaGravadaEmPercentual = (c: Carga | null | undefined) => c?.percentualMin != null || c?.percentualMax != null;

/**
 * A prescrição padrão do tipo numa frase (11/12): "Reps [10] a [15] · Carga [% da WS | Carga fixa (kg) | Sem sugestão] ·
 * [RIR]", com a faixa da carga escolhida na mesma linha ("[85] a [ ] % da WS", "[ ] kg"; no Top set, "Acima da anterior" em %
 * ou em kg). A linha quebra por grupo, nunca no meio de um. Os campos curtos só marcam a caixa: as frases de erro vêm embaixo,
 * uma vez cada. Embaixo de tudo, o resumo ao vivo do que as séries novas recebem. As opções de carga são as do papel
 * (`escolhaDeCargaDoPapel`, as mesmas de antes); nada do que se grava muda.
 */
export function PrescricaoPadraoDoTipo({ tipo: t, config, problemas: p, aoMudar }: {
  tipo: TipoEmEdicao; config: Configuracao; problemas: Problemas; aoMudar: (parte: Partial<TipoEmEdicao>) => void;
}) {
  const { cores, fatorTexto } = useTema();
  const carga = t.cargaPadrao;
  const aquecimento = t.papel === 'AQUECIMENTO';
  const e = subProblemas(p, 'cargaPadrao');
  const ws = tipoTrabalho(config) ?? 'WS';
  const { opcoes, marcado } = escolhaDeCargaDoPapel(config, t.papel, carga?.modo ?? 'NENHUMA', 'kg', 'padrao', t.codigo);
  // A unidade da faixa do "acima da anterior": o gravado vence a escolha guardada; trocar limpa a faixa (como na série).
  const [escolheuKg, setEscolheuKg] = useState(faixaGravadaEmKg(carga));
  const acima = carga?.modo === 'ACIMA_DA_ANTERIOR';
  const emKg = acima && (faixaGravadaEmKg(carga) || (escolheuKg && !faixaGravadaEmPercentual(carga)));
  const comFaixa = !!carga && !!rotulosDaFaixa(carga.modo, config, emKg ? 'kg' : null);
  const largura = (px: number) => ({ width: escalar(px, fatorTexto) });

  const mudarReps = (min: number | null, max: number | null) => aoMudar({ repeticoes: { min, max } });
  const mudarFaixa = (a: number | null, b: number | null) => {
    if (!carga) return;
    aoMudar({ cargaPadrao: emKg
      ? { modo: 'ACIMA_DA_ANTERIOR', percentualMin: null, percentualMax: null, kgMin: a, kgMax: b }
      : { ...carga, percentualMin: a, percentualMax: b, kgMin: undefined, kgMax: undefined } });
  };
  const trocarUnidade = (u: UnidadeDaFaixa) => {
    if ((u === 'kg') === emKg) return;
    setEscolheuKg(u === 'kg');
    aoMudar({ cargaPadrao: cargaDoModo('ACIMA_DA_ANTERIOR') });
  };
  const min = emKg ? carga?.kgMin : carga?.percentualMin;
  const max = emKg ? carga?.kgMax : carga?.percentualMax;
  const sufixo = emKg ? 'kg' : '%';
  const mascara = emKg ? (texto: string) => mascaraDeNumero(texto, 2) : undefined;
  const depoisDaFaixa = acima ? `${sufixo} acima da anterior` : `% da ${ws}`;
  const frases = [...new Set([p.repeticoes, e.modo, e.valorKg, e.percentualMin, e.percentualMax, e.kgMin, e.kgMax,
    p['esforcoPadrao.rir'] ?? p['esforcoPadrao.rpe'] ?? p.esforcoPadrao].filter((m): m is string => !!m))];
  const resumo = resumoDaPrescricaoPadrao(t, ws);

  return <View style={estilos.bloco}>
    <View style={estilos.frase}>
      <View style={estilos.grupo} role="group" aria-label="Repetições">
        <Texto cor="suave">Reps</Texto>
        <CampoDaSerie rotulo="Reps mín." inteiro valor={t.repeticoes?.min ?? null} erro={p.repeticoes} aoMudar={(v) => mudarReps(v, t.repeticoes?.max ?? null)} />
        <Texto cor="suave" aria-hidden>a</Texto>
        <CampoDaSerie rotulo="Reps máx." inteiro valor={t.repeticoes?.max ?? null} erro={p.repeticoes} aoMudar={(v) => mudarReps(t.repeticoes?.min ?? null, v)} />
      </View>
      <View style={estilos.grupo}>
        <Texto cor="suave" aria-hidden>Carga</Texto>
        <View style={estilos.encolhe}>
          <Escolha descricao="Carga padrão" compacta opcoes={opcoes} valor={marcado} erro={e.modo} aoMudar={(modo) => aoMudar({ cargaPadrao: cargaDoModo(modo) })} />
        </View>
      </View>
      {carga?.modo === 'CARGA_FIXA' ? <View style={estilos.grupo}>
        <CampoDaSerie rotulo="Peso da carga fixa padrão (kg)" unidade="kg" larguraDoCampo={LARGURA_DO_KG} valor={carga.valorKg ?? null} erro={e.valorKg}
          mascara={(texto) => mascaraDeNumero(texto, 2)} aoMudar={(valorKg) => aoMudar({ cargaPadrao: { ...carga, valorKg } })} />
      </View> : null}
      {comFaixa ? <View style={estilos.grupo}>
        {acima ? <Escolha<UnidadeDaFaixa> descricao="Faixa em" compacta opcoes={OPCOES_DA_UNIDADE} valor={emKg ? 'kg' : '%'} aoMudar={trocarUnidade} /> : null}
        <CampoDaSerie rotulo={`Mínimo (${sufixo})`} unidade="a" valor={min ?? null} mascara={mascara} erro={emKg ? e.kgMin : e.percentualMin} aoMudar={(v) => mudarFaixa(v, max ?? null)} />
        <CampoDaSerie rotulo={`Máximo (${sufixo})`} unidade={depoisDaFaixa} valor={max ?? null} mascara={mascara} erro={emKg ? e.kgMax : e.percentualMax} aoMudar={(v) => mudarFaixa(min ?? null, v)} />
      </View> : null}
      {/* O mesmo RIR da série: "—" (não prescrito), 0 (falha) a 10. Escolher troca um RPE antigo que houvesse. */}
      {aquecimento ? null : <EscolhaDoRir rotulo="RIR" rotuloAcessivel="RIR padrão" valor={t.esforcoPadrao?.rir ?? null} style={largura(LARGURA_DO_RIR)}
        aoMudar={(rir) => aoMudar({ esforcoPadrao: rir == null ? null : { rir, rpe: null } })} />}
    </View>
    {frases.length ? <View style={estilos.frases}>{frases.map((m) => <ErroDoCampo key={m} mensagem={m} />)}</View> : null}
    {aquecimento ? <Texto variante="pequeno">Aquecimento não leva RIR, técnica nem descanso.</Texto> : t.esforcoPadrao?.rpe != null ? <Texto variante="pequeno">Este tipo tem RPE {t.esforcoPadrao.rpe.toLocaleString('pt-BR')} como padrão. Escolher um RIR troca o RPE.</Texto> : null}
    <View style={[estilos.resumo, { backgroundColor: cores.superficie3 }]}>
      <Texto variante="rotulo" cor={cores.texto}>Séries novas:</Texto>
      <Texto numerico cor={cores.texto} style={estilos.encolhe}>{resumo || '—'}</Texto>
    </View>
  </View>;
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  // Quebra por grupo (Reps · Carga · faixa · RIR), nunca no meio de um.
  frase: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(3), rowGap: espaco(1.5) },
  grupo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), maxWidth: '100%' },
  encolhe: { flexShrink: 1, minWidth: 0 },
  frases: { gap: 2 },
  resumo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(1), rowGap: 2, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
});
