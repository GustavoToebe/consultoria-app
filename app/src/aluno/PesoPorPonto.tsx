import { Info } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import type { PontoDaDivisao } from '../api/tipos';
import { pesoDoSuporte, type SuporteDeAnilhas } from '../dominio/aparelho';
import { PESO_DO_INVENTARIO_MAXIMO_KG } from '../dominio/cargasPossiveis';
import type { RegiaoDoMovimento } from '../dominio/perfilDeResistencia';
import { anilhasDisponiveis, anilhasDoPeso } from '../dominio/pesoPorPonto';
import { numeroDaCarga } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { CampoDeCarga } from '../ui/CampoDeCarga';
import { MensagemDeErro } from '../ui/Campo';
import { Texto } from '../ui/Texto';
import { CurvaDaResistencia, TresPontos } from '../ui/TresPontos';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';

/**
 * O peso de cada ponto da máquina, na folha "Carga e ajustes" (perfil de resistência): uma linha por ponto, com o nome, o pedido do
 * treinador e o campo do peso de UM lado. Vale qualquer peso, mesmo o que não fecha com as anilhas cadastradas. O que veio da conta
 * (`apagados`) aparece apagado, como a carga de trabalho, até o aluno mexer nele.
 */
export function PontosDoLado({ titulo, de, divisao, suportes, apagados, aoMudar, aoValidade, aoMontarCampo, aoAbrirExplicacao }: {
  titulo: string;
  /** Só para o leitor de tela: "de cada lado", "do lado esquerdo". */
  de: string;
  divisao: readonly PontoDaDivisao[];
  suportes: readonly SuporteDeAnilhas[];
  apagados: readonly boolean[];
  aoMudar: (i: number, suporte: SuporteDeAnilhas) => void;
  aoValidade: (i: number, valido: boolean) => void;
  /** A caixa de cada ponto, para a folha levar o foco à que tem erro. */
  aoMontarCampo: (i: number, campo: TextInput | null) => void;
  /** "Onde pesa mais"; ausente = sem o botão. */
  aoAbrirExplicacao?: () => void;
}) {
  const { cores, preferencias } = useTema();
  const unidade = useUnidadeDeCarga();
  // O que está escrito em cada campo e o peso que virou: "0" e o valor fora do limite não têm anilha, mas ficam na caixa.
  const [digitados, setDigitados] = useState<Record<number, { valor: number | null; peso: number }>>({});
  return (
    <View role="group" aria-label={titulo} style={estilos.lado}>
      <View style={estilos.titulo}>
        <Texto variante="rotulo" nivel={3} cor={cores.texto} style={estilos.cresce}>{titulo}</Texto>
        {aoAbrirExplicacao ? <Botao rotulo="Onde pesa mais" tipo="fantasma" tamanho="pequeno" Icone={Info} aoTocar={aoAbrirExplicacao} /> : null}
      </View>
      {divisao.map((p, i) => {
        const suporte = suportes[i]!;
        const peso = pesoDoSuporte(suporte);
        const nome = p.nome.trim();
        const daCaixa = digitados[i]?.peso === peso ? digitados[i] : undefined;
        const foraDoLimite = !!daCaixa?.valor && peso === 0;
        return (
          <View key={i} role="group" aria-label={nome} style={[estilos.ponto, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
            <View style={estilos.linha}>
              <View style={estilos.pedido}>
                <Texto style={[estilos.nome, estilos.cabe]}>{nome}</Texto>
                {/* Ponto sem número conta zero na soma publicada: aparece como 0%. */}
                <View style={[estilos.etiqueta, { backgroundColor: cores.acao }]}>
                  <Texto numerico cor={cores.sobreAcao} style={estilos.textoDaEtiqueta}>Treinador pediu {p.percentual ?? 0}%</Texto>
                </View>
              </View>
              <View style={estilos.campo}>
                <CampoDeCarga ref={(el) => aoMontarCampo(i, el)} rotulo={nome} rotuloOculto rotuloAcessivel={`Peso ${nome.toLocaleLowerCase('pt-BR')}, ${de}`} sufixoColado destaque
                  valorKg={apagados[i] ? null : daCaixa ? daCaixa.valor : peso || null} placeholder={numeroDaCarga(peso, unidade)}
                  aoValidade={(ok) => aoValidade(i, ok)}
                  aoMudarKg={(kg) => {
                    const anilhas = anilhasDoPeso(kg, anilhasDisponiveis(preferencias.academia));
                    setDigitados({ ...digitados, [i]: { valor: kg, peso: pesoDoSuporte({ nome, anilhas }) } });
                    aoMudar(i, { ...suporte, anilhas });
                    aoValidade(i, !kg || anilhas.length > 0);
                  }} />
              </View>
            </View>
            {foraDoLimite ? <MensagemDeErro erro={`Use um peso de até ${PESO_DO_INVENTARIO_MAXIMO_KG.toLocaleString('pt-BR')} kg.`} /> : null}
          </View>
        );
      })}
    </View>
  );
}

const PARTES: readonly { regiao: RegiaoDoMovimento; titulo: string; ponto: string }[] = [
  { regiao: 'COMECO', titulo: 'Pesa no começo do movimento', ponto: 'em cima' },
  { regiao: 'MEIO', titulo: 'Pesa no meio do movimento', ponto: 'do meio' },
  { regiao: 'FINAL', titulo: 'Pesa no final do movimento', ponto: 'de baixo' },
];

/** As marcas repetem o desenho: ponto cheio, ponto vazio e o total. */
const FRASES = ['O braço deitado pesa mais.', 'O braço em pé quase não pesa.', 'O total é o mesmo: muda onde você sente.'];

/** "Onde pesa mais": a máquina gira e o braço deitado é o que pesa mais (a explicação aprovada em 29/12). */
export function OndePesaMais() {
  const { cores } = useTema();
  return (
    <View style={estilos.partes}>
      {PARTES.map(({ regiao, titulo, ponto }, i) => (
        <View key={regiao} style={[estilos.parte, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
          <TresPontos pesos={PARTES.map((_, j) => (j === i ? 1 : 0))} posicao={regiao} rotulo={`${titulo}: o braço ${ponto} está deitado`} />
          <View style={estilos.textos}>
            <CurvaDaResistencia regiao={regiao} />
            <Texto style={estilos.nome}>{titulo}</Texto>
          </View>
        </View>
      ))}
      <View style={estilos.frases}>
        {FRASES.map((frase, i) => (
          <View key={frase} style={estilos.linha}>
            <View aria-hidden style={[estilos.marca, i === 0 ? { backgroundColor: cores.acao, borderColor: cores.acao } : i === 1 ? { borderColor: cores.textoSuave } : { backgroundColor: cores.texto, borderColor: cores.texto, borderRadius: 2 }]} />
            <Texto style={estilos.cresce}>{frase}</Texto>
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  lado: { gap: espaco(1.5) },
  titulo: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  ponto: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // Em 360 é a caixa do peso que cede, para a etiqueta caber numa linha.
  pedido: { flexGrow: 1, flexShrink: 1, flexBasis: 156, minWidth: 0, alignItems: 'flex-start', gap: espaco(0.75) },
  etiqueta: { borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1), paddingVertical: espaco(0.25) },
  textoDaEtiqueta: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  cresce: { flex: 1, minWidth: 0 },
  nome: { fontFamily: fontes.semi },
  // Nome sem espaço quebra dentro da coluna, sem passar por baixo do campo.
  cabe: { maxWidth: '100%' },
  campo: { width: 156, flexShrink: 100, minWidth: 136 },
  partes: { gap: espaco(1.5) },
  parte: { flexDirection: 'row', alignItems: 'center', gap: espaco(2), borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
  textos: { flex: 1, minWidth: 0 },
  marca: { width: 10, height: 10, borderWidth: 2, borderRadius: 5 },
  frases: { gap: espaco(1), paddingTop: espaco(1) },
});
