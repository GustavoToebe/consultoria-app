import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import type { TipoDeRegistroDeCardio } from '../../api/tipos';
import { ritmoDoRegistro, TIPOS_DE_REGISTRO, unidadeDaDistancia, type CampoDoCardio } from '../../dominio/registroDeCardio';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CampoData } from '../../ui/Campos';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { EscalaDeNota } from '../../ui/EscalaDeNota';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Texto } from '../../ui/Texto';
import type { FormularioDoCardio } from './useFormularioDoCardio';

const OPCOES = TIPOS_DE_REGISTRO.map((t) => ({ valor: t.codigo as TipoDeRegistroDeCardio | null, rotulo: t.rotulo }));

const ROTULOS: Record<Exclude<CampoDoCardio, 'esforco'>, string> = {
  duracao: 'Tempo', distancia: 'Distância (opcional)', inclinacao: 'Inclinação (opcional)', nivel: 'Nível ou carga (opcional)', andares: 'Andares (opcional)',
  // Com a trava de privacidade (D15) estes dois nunca chegam em `camposDoTipo`.
  batimentoMedio: 'Batimento médio (opcional)', calorias: 'Calorias (opcional)',
};

/** Só o tipo: na tela ele fica acima da escolha entre cronômetro e digitado. */
export function TipoDoCardio({ form }: { form: FormularioDoCardio }) {
  return (
    <View style={estilos.campo}>
      <EscolhaSuspensa rotulo="Tipo de cardio" opcoes={OPCOES} valor={form.tipo} aoMudar={(t) => { if (t) form.mudarTipo(t); }} semBusca semEscolha="Escolher"
        erro={form.erros.tipo} ref={(no) => form.guardar('tipo', no)} />
    </View>
  );
}

/**
 * Os campos do resumo: tempo, distância e os do tipo (inclinação, nível, andares), o ritmo calculado e o esforço. O que o
 * treinador pediu fica embaixo do campo com "Usar", nunca preenchido: salvar sem tocar não grava o pedido (D6).
 */
export function CamposDoCardio({ form }: { form: FormularioDoCardio }) {
  const escala = useRef<View>(null);
  const esforco = form.textos.esforco ? Number(form.textos.esforco) : null;
  const numeros = form.campos.filter((c): c is Exclude<CampoDoCardio, 'esforco'> => c !== 'esforco');
  const unidade = form.tipo ? unidadeDaDistancia(form.tipo) : null;
  const velocidade = !!form.tipo && !!ritmoDoRegistro(form.tipo, 3600, 1000)?.endsWith('km/h');
  return (
    <View style={estilos.blocos}>
      <View style={estilos.numeros}>
        <CamposEmLinha minimo={200}>
          {form.alvo.dataEditavel ? (
            <CampoData ref={(no) => form.guardar('data', no)} rotulo="Data" valor={form.data} aoMudar={form.mudarData} erro={form.erros.data} />
          ) : null}
          {numeros.map((campo) => {
            const pedido = campo === 'duracao' || campo === 'distancia' ? form.pedido[campo] : undefined;
            return (
              <View key={campo} style={estilos.campo}>
                <Campo ref={(no) => form.guardar(campo, no)} rotulo={ROTULOS[campo]} valor={form.textos[campo] ?? ''}
                  aoMudar={(t) => form.mudar(campo, t)} erro={form.erros[campo]} onBlur={() => form.conferir(campo, form.textos[campo] ?? '')}
                  // O tempo aceita "40:00": o teclado numérico do celular não tem os dois pontos.
                  keyboardType={campo === 'duracao' ? 'numbers-and-punctuation' : campo === 'andares' || unidade === 'm' && campo === 'distancia' ? 'number-pad' : 'decimal-pad'}
                  sufixo={campo === 'distancia' ? unidade ?? undefined : campo === 'inclinacao' ? '%' : undefined}
                  ajuda={campo === 'duracao' ? 'Em minutos (40) ou 40:00.' : undefined} />
                {pedido ? (
                  <View style={estilos.pedido}>
                    <Texto variante="suave" numerico>Pedido: {pedido.texto}</Texto>
                    {form.textos[campo]?.trim() ? null : (
                      <Botao tipo="fantasma" rotulo="Usar" rotuloAcessivel={`Usar ${pedido.texto} em ${campo === 'duracao' ? 'Tempo' : 'Distância'}`} aoTocar={() => form.mudar(campo, pedido.campo)} />
                    )}
                  </View>
                ) : null}
              </View>
            );
          })}
        </CamposEmLinha>
        {form.ritmo ? <CampoLeitura rotulo={velocidade ? 'Velocidade média' : 'Ritmo médio'} valor={form.ritmo} numerico="tabular" /> : null}
      </View>
      <View style={[estilos.campo, estilos.esforco]}>
        <EscalaDeNota ref={escala} rotulo="Esforço (opcional)" valor={esforco} aoMudar={(n) => form.mudar('esforco', String(n))} minimo={0} maximo={10} rotuloMinimo="muito leve" rotuloMaximo="máximo" />
        {esforco !== null ? (
          <View style={estilos.limpar}>
            {/* O "Limpar" some com a nota: o foco volta à faixa. */}
            <Botao tipo="fantasma" rotulo="Limpar" rotuloAcessivel="Limpar esforço" aoTocar={() => { form.mudar('esforco', ''); escala.current?.focus?.(); }} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  // Lado a lado quando cabem os dois (tela larga); a faixa do esforço para em 480 e os campos ficam com o resto.
  blocos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(3) },
  numeros: { flexGrow: 1, flexShrink: 1, flexBasis: 440, minWidth: 0, gap: espaco(3) },
  esforco: { flexGrow: 1, flexShrink: 1, flexBasis: 440, minWidth: 0, maxWidth: 480 },
  campo: { gap: espaco(0.5) },
  // A altura não muda quando o "Usar" some.
  pedido: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE },
  limpar: { alignItems: 'flex-start' },
});
