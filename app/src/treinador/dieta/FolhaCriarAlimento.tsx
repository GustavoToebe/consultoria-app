import { useState } from 'react';

import { criarAlimentoNaMontagem, similaresDeAlimento } from '../../api/rotas';
import type { Alimento, AlimentoRequest, ItemDieta } from '../../api/tipos';
import { numeroDaTela, numeroParaTela } from '../../dominio/formatos';
import { kcalDosMacros } from '../../dominio/kcalDosMacros';
import type { ValoresDaTroca } from '../../dominio/trocaPorEquivalencia';
import { aoConfirmarNaSessao, gravarNaSessao, lerDaSessao } from '../../ui/cacheDaSessao';
import { CHAVE_DOS_ALIMENTOS } from '../plano/cacheDosPlanos';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { Alerta } from '../../ui/Estados';
import { FolhaCriarNaMontagem } from '../FolhaCriarNaMontagem';

const MEDIDAS = [{ valor: 'g', rotulo: 'Por 100 g' }, { valor: 'un', rotulo: 'Por unidade' }] as const;
const ESTADOS = [{ valor: '', rotulo: 'Não informado' }, { valor: 'CRU', rotulo: 'Cru' }, { valor: 'COZIDO', rotulo: 'Cozido' }] as const;
const NUTRIENTES = [['kcal', 'Calorias (kcal)'], ['proteina', 'Proteína (g)'], ['carboidrato', 'Carboidrato (g)'],
  ['gordura', 'Gordura (g)'], ['fibra', 'Fibra (g)']] as const;

export function FolhaCriarAlimento({ inicial, aoUsar, aoFechar, elegivel = () => true, impedimentoDeUso, itemManual, mostrarEstado = true }: {
  inicial: string; aoUsar: (a: Alimento) => void; aoFechar: () => void; elegivel?: (a: Alimento) => boolean; itemManual?: ItemDieta; mostrarEstado?: boolean;
  impedimentoDeUso?: (valores: ValoresDaTroca) => string | null;
}) {
  const [baseUnidade, setBase] = useState<'g' | 'un'>('g');
  const [estado, setEstado] = useState<'' | 'CRU' | 'COZIDO'>('');
  const [campos, setCampos] = useState<Record<string, string>>(() => Object.fromEntries(
    [...NUTRIENTES.map(([chave]) => {
      const valor = itemManual?.[chave];
      return [chave, valor == null ? '' : numeroParaTela(valor, 2)];
    }), ['grupo', itemManual?.grupo ?? '']]));
  const mudar = (campo: string, valor: string) => setCampos((c) => ({ ...c, [campo]: valor }));
  const valor = (campo: string) => campos[campo] ?? '';
  const numero = (campo: string) => numeroDaTela(valor(campo));
  const kcal = numero('kcal');
  const proteina = numero('proteina');
  const carboidrato = numero('carboidrato');
  const gordura = numero('gordura');
  const gramas = numero('gramas');
  const kcalEstimada = kcalDosMacros(proteina ?? null, carboidrato ?? null, gordura ?? null);
  const desvio = kcal != null && kcalEstimada != null && Math.abs(kcal - kcalEstimada) >= 5;
  const valido = kcal != null && proteina != null && carboidrato != null && gordura != null && !!valor('grupo').trim()
    && NUTRIENTES.every(([c]) => numero(c) === null || (Number.isFinite(numero(c)) && numero(c)! >= 0 && numero(c)! <= 99999))
    && (itemManual || baseUnidade === 'g' || (gramas != null && Number.isFinite(gramas) && gramas > 0));
  const impedimento = valido ? impedimentoDeUso?.({ kcal, proteina, carboidrato, gordura }) : null;
  return <FolhaCriarNaMontagem inicial={inicial} tipo="alimento" contexto="dieta" grupo={valor('grupo')}
    similares={async (nome, grupo) => (await similaresDeAlimento(nome, grupo)).filter(elegivel)} aoUsar={aoUsar}
    valido={!!valido && !impedimento} permitirLocal={!itemManual} aoFechar={aoFechar}
    salvar={async (nome, biblioteca) => {
      const dados: AlimentoRequest = { nome, baseUnidade: itemManual?.unidade ?? baseUnidade, baseQuantidade: itemManual ? itemManual.quantidade : baseUnidade === 'g' ? 100 : 1,
        kcal: kcal ?? null, proteina: proteina ?? null, carboidrato: carboidrato ?? null, gordura: gordura ?? null,
        fibra: numero('fibra') ?? null, gramasPorUnidade: baseUnidade === 'un' ? gramas ?? null : null,
        grupo: valor('grupo').trim() || null, fonte: null, fatorCorrecao: null, fatorCoccao: null };
      if (!biblioteca) { aoUsar({ ...dados, id: '', origem: 'MANUAL' }); return; }
      const concluir = aoConfirmarNaSessao((novo: Alimento) => {
        const lista = lerDaSessao<Alimento[]>(CHAVE_DOS_ALIMENTOS);
        if (lista) gravarNaSessao(CHAVE_DOS_ALIMENTOS, [...lista, novo]);
        aoUsar(novo);
      });
      concluir(await criarAlimentoNaMontagem(dados, estado || null));
    }}
    campos={<>
      {itemManual ? null : <Escolha rotulo="Valores por" valor={baseUnidade} opcoes={[...MEDIDAS]} aoMudar={setBase} />}
      {baseUnidade === 'un' ? <Campo rotulo="Gramas por unidade" valor={valor('gramas')} keyboardType="decimal-pad" aoMudar={(v) => mudar('gramas', v)} /> : null}
      {NUTRIENTES.map(([campo, rotulo]) => <Campo key={campo} rotulo={rotulo} valor={valor(campo)} keyboardType="decimal-pad" aoMudar={(v) => mudar(campo, v)} />)}
      {desvio ? <Alerta tom="atencao" texto="As calorias não batem com os macros. Confira." /> : null}
      {impedimento ? <Alerta tom="atencao" texto={impedimento} /> : null}
      <Campo rotulo="Grupo na lista de compras" valor={valor('grupo')} maxLength={60} aoMudar={(v) => mudar('grupo', v)} />
      {mostrarEstado ? <Escolha rotulo="Estado do alimento" valor={estado} opcoes={[...ESTADOS]} aoMudar={setEstado} /> : null}
    </>}
  />;
}
