import { Flame, Gauge } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Configuracao, ExercicioPlano } from '../../api/tipos';
import { aplicarLinhaSimples, linhaSimples } from '../../dominio/modoSimples';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Folha, LARGURA_FOLHA } from '../../ui/Folha';
import { type ItemComIcone, ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { ErroDoCampo } from './CamposBasicos';
import { EscolhaDoRir } from './CargaERirDaSerie';

/** A ajuda desta folha, uma ideia por item; o ⓘ do RIR na linha do Simples junta as duas numa frase (`SOBRE_O_RIR`). */
const ITENS_DO_RIR: ItemComIcone[] = [
  { icone: Gauge, texto: 'RIR é quantas repetições você ainda conseguiria fazer ao terminar a série.' },
  { icone: Flame, texto: '0 (Falha) é ir até não conseguir mais.' },
];
export const SOBRE_O_RIR = ITENS_DO_RIR.map((i) => i.texto).join(' ');

/** O RIR da linha do Simples: "0 (Falha)" e, dos outros, o número. */
export const textoDoRirDaLinha = (rir: number): string => (rir === 0 ? '0 (Falha)' : String(rir));

/**
 * "RIR (opcional)" do ⋯ do exercício no modo Simples (D19 revista, 02/12): o mesmo RIR em todas as séries, na lista do
 * Avançado (`EscolhaDoRir`: "—" e de 0 a 10). Diferente da carga, "—" aplicado tira o RIR de todas; "Tirar o RIR" faz o
 * mesmo num toque. Tudo passa por `aplicarLinhaSimples`.
 */
export function SimplesRirOpcional({ exercicio: e, config, aoMudar, aoFechar }: {
  exercicio: ExercicioPlano;
  config: Configuracao;
  aoMudar: (e: ExercicioPlano) => void;
  aoFechar: () => void;
}) {
  const linha = linhaSimples(e, config);
  const [rir, setRir] = useState<number | null>(linha?.rir ?? null);
  const [erro, setErro] = useState<string | null>(null);
  const gravar = (valor: number | null) => {
    if (!linha || valor === linha.rir) { aoFechar(); return; }
    // Sem séries (recém-criado), o RIR cria a primeira, como a linha: com 0 nada seria gravado.
    const r = aplicarLinhaSimples(e, { ...linha, rir: valor, quantidade: Math.max(1, linha.quantidade) }, config);
    if ('erro' in r) { setErro(r.erro); return; }
    aoMudar(r.exercicio);
    aoFechar();
  };
  const n = Math.max(1, e.series.length);
  const todas = n === 1 ? 'a série' : `as ${n} séries`;
  return (
    <Folha visivel titulo="RIR (opcional)" largura={LARGURA_FOLHA} aoFechar={aoFechar}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
        <Botao rotulo="Aplicar RIR" aoTocar={() => gravar(rir)} />
      </>}>
      <View style={estilos.corpo}>
        <ListaComIcones itens={ITENS_DO_RIR} />
        <EscolhaDoRir rotulo="RIR" rotuloAcessivel={`RIR de ${e.nome.trim() || 'o exercício'}`} valor={rir} aoMudar={(v) => { setRir(v); setErro(null); }} style={estilos.escolha} />
        <ErroDoCampo mensagem={erro} />
        <Texto variante="pequeno">{`Vale para ${todas}. “—” tira o RIR ${n === 1 ? 'dela' : 'de todas'}.`}</Texto>
        {linha?.rir != null ? (
          <View style={estilos.tirar}>
            <Botao rotulo="Tirar o RIR de todas as séries" tipo="secundario" aoTocar={() => gravar(null)} />
          </View>
        ) : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5) },
  escolha: { maxWidth: 240 },
  tirar: { alignItems: 'flex-start' },
});
