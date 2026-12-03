import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Configuracao, ExercicioPlano } from '../../api/tipos';
import { aplicarLinhaSimples, linhaSimples } from '../../dominio/modoSimples';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Folha, LARGURA_FOLHA } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { CampoDaCargaFixa } from './CargaERirDaSerie';

/**
 * "Carga (opcional)" do ⋯ do exercício no modo Simples (D11): uma carga absoluta para todas as séries, na unidade da
 * pessoa (a conversão kg/lb é a do `CampoDaCargaFixa`), sem % nem RIR. Vazio não mexe: a carga fica como está.
 * shortcut: no Simples não há como tirar uma carga fixa já gravada (só pelo Avançado); se pedirem, um "Tirar a carga" aqui.
 */
export function SimplesCargaOpcional({ exercicio: e, config, aoMudar, aoFechar }: {
  exercicio: ExercicioPlano;
  config: Configuracao;
  aoMudar: (e: ExercicioPlano) => void;
  aoFechar: () => void;
}) {
  const linha = linhaSimples(e, config);
  const [kg, setKg] = useState<number | null>(linha?.cargaKg ?? null);
  const [erro, setErro] = useState<string | null>(null);
  const aplicar = () => {
    if (!linha || kg == null) { aoFechar(); return; }
    const r = aplicarLinhaSimples(e, { ...linha, cargaKg: kg }, config);
    if ('erro' in r) { setErro(r.erro); return; }
    aoMudar(r.exercicio);
    aoFechar();
  };
  const n = e.series.length;
  return (
    <Folha visivel titulo="Carga (opcional)" largura={LARGURA_FOLHA} aoFechar={aoFechar}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
        <Botao rotulo="Aplicar carga" aoTocar={aplicar} />
      </>}>
      <View style={estilos.corpo}>
        <CampoDaCargaFixa rotulo="Carga" valor={kg} erro={erro} aoMudar={(v) => { setKg(v); setErro(null); }} />
        <Texto variante="pequeno">{`Vale para ${n === 1 ? 'a série' : `as ${n} séries`}. Vazio: a carga fica como está.`}</Texto>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1) },
});
