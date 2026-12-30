import { ChevronDown, ChevronUp, Info } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type TextInput } from 'react-native';

import type { PontoDaDivisao } from '../api/tipos';
import { comAnilha, pesoDoSuporte, type SuporteDeAnilhas } from '../dominio/aparelho';
import { PESO_DO_INVENTARIO_MAXIMO_KG } from '../dominio/cargasPossiveis';
import { regiaoDaPosicao, type RegiaoDoMovimento } from '../dominio/perfilDeResistencia';
import { anilhasDisponiveis, anilhasDoPeso } from '../dominio/pesoPorPonto';
import { numeroDaCarga } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { CampoDeCarga } from '../ui/CampoDeCarga';
import { MensagemDeErro } from '../ui/Campo';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { CurvaDaResistencia, TresPontos } from '../ui/TresPontos';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { EscolhaDeAnilhas } from './EscolhaDeAnilhas';

/**
 * O peso de cada ponto da máquina, na folha "Carga e ajustes" (perfil de resistência): um cartão por ponto, com a porcentagem do
 * treinador apagada, o campo do peso de UM lado e, no aberto, a grade de anilhas. Digitar monta as anilhas; tocar nelas soma no
 * que está. O peso que veio da conta (`apagados`) aparece apagado, como a carga de trabalho, até o aluno mexer nele.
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
  // Abre onde vai mais peso: é o ponto em que o aluno mais mexe.
  const [aberto, setAberto] = useState(() => divisao.reduce((maior, p, i) => ((p.percentual ?? 0) > (divisao[maior]!.percentual ?? 0) ? i : maior), 0));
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
        const regiao = regiaoDaPosicao(i, divisao.length);
        // Ponto sem número conta zero na soma publicada: aparece como 0%.
        const doTreinador = p.percentual ?? 0;
        const daCaixa = digitados[i]?.peso === peso ? digitados[i] : undefined;
        const foraDoLimite = !!daCaixa?.valor && peso === 0;
        const estaAberto = aberto === i;
        const Seta = estaAberto ? ChevronUp : ChevronDown;
        const mudar = (anilhas: SuporteDeAnilhas['anilhas']) => aoMudar(i, { ...suporte, anilhas });
        // A grade manda no peso: o que estava escrito na caixa, inclusive com erro, deixa de valer.
        const daGrade = (anilhas: SuporteDeAnilhas['anilhas']) => {
          const { [i]: _, ...resto } = digitados;
          setDigitados(resto);
          aoValidade(i, true);
          mudar(anilhas);
        };
        const doPonto = `${nome.toLocaleLowerCase('pt-BR')}, ${de}`;
        return (
          <View key={i} role="group" aria-label={nome} style={[estilos.ponto, { backgroundColor: estaAberto ? cores.superficie : cores.superficie2, borderColor: estaAberto ? cores.texto : cores.divisor }]}>
            <View style={estilos.linha}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Anilhas ${doPonto}. Treinador: ${doTreinador}%`} aria-expanded={estaAberto}
                accessibilityState={{ expanded: estaAberto }} onPress={() => setAberto(estaAberto ? -1 : i)}
                style={(estado) => [estilos.abrir, sobre(estado) && { backgroundColor: cores.sobre }]}>
                {regiao ? <CurvaDaResistencia regiao={regiao} /> : null}
                <View style={estilos.cresce}>
                  <Texto style={estilos.nome}>{nome}</Texto>
                  <Texto numerico variante="pequeno">Treinador: {doTreinador}%</Texto>
                </View>
                <Seta size={18} color={cores.textoSuave} />
              </Pressable>
              <View style={estilos.campo}>
                <CampoDeCarga ref={(el) => aoMontarCampo(i, el)} rotulo={nome} rotuloOculto rotuloAcessivel={`Peso ${doPonto}`} sufixoColado
                  valorKg={apagados[i] ? null : daCaixa ? daCaixa.valor : peso || null} placeholder={numeroDaCarga(peso, unidade)}
                  aoValidade={(ok) => aoValidade(i, ok)}
                  aoMudarKg={(kg) => {
                    const anilhas = anilhasDoPeso(kg, anilhasDisponiveis(preferencias.academia));
                    setDigitados({ ...digitados, [i]: { valor: kg, peso: pesoDoSuporte({ nome, anilhas }) } });
                    mudar(anilhas);
                    aoValidade(i, !kg || anilhas.length > 0);
                  }} />
              </View>
            </View>
            {foraDoLimite ? <MensagemDeErro erro={`Use um peso de até ${PESO_DO_INVENTARIO_MAXIMO_KG.toLocaleString('pt-BR')} kg.`} /> : null}
            {estaAberto ? (
              <EscolhaDeAnilhas rotulo="Anilhas" rotuloOculto de={doPonto} anilhas={suporte.anilhas} aoTocar={(kg, delta) => daGrade(comAnilha(suporte, kg, delta).anilhas)} aoLimpar={() => daGrade([])} />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const PARTES: readonly { regiao: RegiaoDoMovimento; titulo: string; ponto: string }[] = [
  { regiao: 'COMECO', titulo: 'Começo do movimento', ponto: 'em cima' },
  { regiao: 'MEIO', titulo: 'Meio do movimento', ponto: 'do meio' },
  { regiao: 'FINAL', titulo: 'Final do movimento', ponto: 'de baixo' },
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
            <Texto variante="suave">Pesa mais o ponto</Texto>
            <Texto style={estilos.nome}>{ponto}</Texto>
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
  ponto: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  abrir: { flex: 1, minWidth: 0, minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderRadius: RAIO_CONTROLE },
  cresce: { flex: 1, minWidth: 0 },
  nome: { fontFamily: fontes.semi },
  campo: { width: 124 },
  partes: { gap: espaco(1.5) },
  parte: { flexDirection: 'row', alignItems: 'center', gap: espaco(2), borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
  textos: { flex: 1, minWidth: 0 },
  marca: { width: 10, height: 10, borderWidth: 2, borderRadius: 5 },
  frases: { gap: espaco(1), paddingTop: espaco(1) },
});
