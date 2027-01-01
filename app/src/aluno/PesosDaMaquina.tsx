import { Copy, Rows3 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { numeroParaTela } from '../dominio/formatos';
import {
  comNumerosDaPilha, comPlacaCorrigida, erroDaPilha, rascunhoDaPilha, textoDaPilha, type PesosDaMaquina as Pesos, type RascunhoDaPilha,
} from '../dominio/pilhaDaMaquina';
import type { UnidadeDeCarga } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { MensagemDeErro } from '../ui/Campo';
import { CampoNumerico } from '../ui/Campos';
import { Escolha } from '../ui/Escolha';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { LinhaQueAbre } from './LinhaQueAbre';

const UNIDADES = [{ valor: 'kg' as const, rotulo: 'kg' }, { valor: 'lb' as const, rotulo: 'lb' }];

export interface OutraMaquina {
  id: string;
  nome: string;
  pesos: Pesos;
}

/**
 * "Pesos da máquina": o que está escrito nas placas, em três números, e a lista para corrigir uma a uma. Vale o que o aluno
 * confirma. Quem usa guarda o rascunho (voltar não perde nada) e tem o botão de salvar.
 */
export function PesosDaMaquina({ rascunho, aoMudar, outras }: { rascunho: RascunhoDaPilha; aoMudar: (r: RascunhoDaPilha) => void; outras: readonly OutraMaquina[] }) {
  const { cores, fatorTexto } = useTema();
  // Letra maior: menos colunas, para o número e a unidade não quebrarem.
  const largura = fatorTexto > 1.2 ? '32%' : fatorTexto > 1 ? '23.5%' : '18.4%';
  const doAluno = useUnidadeDeCarga();
  const [aberta, setAberta] = useState<number | null>(null);
  const [copiando, setCopiando] = useState(false);
  const { unidade, primeira, passo, ultima, placas } = rascunho;
  const numeros = (parcial: Partial<Omit<RascunhoDaPilha, 'placas'>>) => {
    setAberta(null);
    aoMudar(comNumerosDaPilha(rascunho, parcial));
  };
  const placa = aberta == null ? undefined : placas[aberta];
  const numero = (rotulo: string, falado: string, valor: number | null, chave: 'primeira' | 'passo' | 'ultima') => (
    <View style={[estilos.numero, { minWidth: 84 * fatorTexto }]}>
      <CampoNumerico rotulo={rotulo} rotuloAcessivel={`${falado}, em ${unidade}`} sufixo={unidade} sufixoNaCaixa valor={valor} aoMudar={(v) => numeros({ [chave]: v })} />
    </View>
  );
  const erro = placas.length ? erroDaPilha(placas) : null;
  return (
    <View style={estilos.corpo}>
      <View style={estilos.unidade}>
        <Texto variante="rotulo" cor={cores.texto} style={estilos.cresce}>O que está escrito nas placas</Texto>
        <Escolha<UnidadeDeCarga> compacta descricao="Unidade escrita nas placas" opcoes={UNIDADES} valor={unidade} aoMudar={(u) => numeros({ unidade: u })} />
      </View>
      <View style={estilos.numeros}>
        {numero('Primeira', 'Primeira placa', primeira, 'primeira')}
        {numero('De quanto', 'De quanto em quanto', passo, 'passo')}
        {numero('Última', 'Última placa', ultima, 'ultima')}
      </View>
      {placas.length ? (
        <>
          <View style={estilos.unidade}>
            <Texto variante="bloco" nivel={3} style={estilos.cresce}>{placas.length === 1 ? '1 placa' : `${placas.length} placas`}</Texto>
            <Texto variante="pequeno">Toque para corrigir</Texto>
          </View>
          <View style={estilos.grade}>
            {placas.map((p, i) => {
              const kg = p.kg ? numeroParaTela(p.kg, 2) : '—';
              const lb = unidade === 'lb' ? (p.escrito ? numeroParaTela(p.escrito, 2) : '—') : null;
              return (
                <Pressable key={i} testID={`corrigir-placa-${i + 1}`} accessibilityRole="button" aria-expanded={aberta === i}
                  accessibilityLabel={`Corrigir a placa ${i + 1}: ${kg} kg${lb ? `, ${lb} lb` : ''}`} onPress={() => setAberta(aberta === i ? null : i)}
                  style={(estado) => [estilos.celula, { width: largura, borderColor: aberta === i ? cores.texto : cores.divisor, backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2 }]}>
                  <Texto numerico cor={cores.texto} style={estilos.kg}>{kg}</Texto>
                  {lb ? <Texto numerico variante="pequeno">{lb} lb</Texto> : null}
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
      {placa ? (
        <View key={aberta} style={estilos.numeros}>
          {unidade === 'lb' ? (
            <View style={estilos.numero}>
              <CampoNumerico autoFocus rotulo={`Placa ${aberta! + 1}: escrito`} sufixo="lb" sufixoNaCaixa valor={placa.escrito || null} aoMudar={(v) => aoMudar(comPlacaCorrigida(rascunho, aberta!, 'escrito', v))} />
            </View>
          ) : null}
          <View style={estilos.numero}>
            <CampoNumerico autoFocus={unidade === 'kg'} rotulo={`Placa ${aberta! + 1}: em kg`} sufixo="kg" sufixoNaCaixa valor={placa.kg || null} aoMudar={(v) => aoMudar(comPlacaCorrigida(rascunho, aberta!, 'kg', v))} />
          </View>
        </View>
      ) : null}
      {erro ? <MensagemDeErro erro={erro} /> : null}
      {outras.length ? (
        <>
          <View style={estilos.naLinha}>
            <Botao rotulo="Copiar de outra máquina" tipo="fantasma" tamanho="pequeno" Icone={Copy} aoTocar={() => setCopiando(!copiando)} />
          </View>
          {copiando ? outras.map((m) => (
            <LinhaQueAbre key={m.id} Icone={Rows3} titulo={m.nome} resumo={textoDaPilha(m.pesos, doAluno)} rotulo={`Copiar os pesos de ${m.nome}`} semSeta
              aoTocar={() => { setCopiando(false); setAberta(null); aoMudar(rascunhoDaPilha(m.pesos, doAluno)); }} />
          )) : null}
        </>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5) },
  unidade: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  cresce: { flex: 1, minWidth: 0 },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), alignItems: 'flex-end' },
  numero: { flex: 1, minWidth: 84 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', columnGap: '2%', rowGap: espaco(1) },
  celula: { minHeight: 48, borderWidth: 1, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center', paddingVertical: espaco(0.5) },
  kg: { fontFamily: fontes.semi },
  naLinha: { flexDirection: 'row' },
});
