import { StyleSheet, View } from 'react-native';

import type { MetaDoPeso, RegistroPeso } from '../../api/tipos';
import { tomDaVariacaoDoPeso } from '../../dominio/corDaVariacaoDoPeso';
import { escalar } from '../../dominio/preferencias';
import { resumoDoPeso, ROTULO_DESDE_COMECO, SEM_REGISTRO_ANTERIOR, type DesdeAnterior } from '../../dominio/resumoDoPeso';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { fundoPintado, superficiePintada } from '../../ui/superficiePintada';
import { Texto } from '../../ui/Texto';
import { direcaoFalada, SETA_DO_PESO } from '../VariacaoDoPeso';

/**
 * Resumo acima da lista e do gráfico (peso-visual D3): o último registro com a data em que foi medido (nunca "peso atual"
 * nem a data de hoje), a diferença desde o registro anterior e, a partir de 3 registros, desde o primeiro (D8), cada uma
 * com a referência ("51,0 kg em 19/08/2026"). O peso é medida, neutra (cartão de indicador pintado, 23/11: cor só onde
 * significa algo); a diferença leva seta, sinal e, com meta, a caixa pintada na cor dela (D2; `ui/superficiePintada`,
 * sem migrar para o `CartaoDeIndicador`: a caixa é um elemento só para o leitor de tela e diz "Sem registro anterior"
 * por extenso). A frase da meta fica logo abaixo. No cartão largo, as caixas em terços; no estreito, o último em cima e
 * os totais embaixo. Tudo vem de `dominio/resumoDoPeso`: aqui nada é calculado.
 */
export function ResumoDoPeso({ registros, meta, linhaDaMeta }: {
  registros: readonly RegistroPeso[];
  meta: MetaDoPeso | undefined;
  /** "Cores pela meta: reduzir o peso" (equipe) ou "Verde: no caminho da sua meta" (aluno); `null` sem meta. */
  linhaDaMeta: string | null;
}) {
  const { cores, bordas, variante, fatorTexto } = useTema();
  const resumo = resumoDoPeso(registros);
  if (resumo.vazio) return null;
  const { desdeAnterior, desdeComeco } = resumo;
  const caixa = [estilos.caixa, { backgroundColor: cores.superficie2, borderColor: cores.divisor, borderWidth: bordas.bloco }];
  // Base de cada total quando são dois: lado a lado em 390 px só se o número couber numa linha; com texto ampliado, em tela
  // mais estreita ou com número comprido ("−12,4 kg"), um embaixo do outro.
  const comprido = [desdeAnterior, desdeComeco].some((d) => d && d.texto.split(' · ')[0].length > 7);
  const baseDoTotal = escalar(comprido ? BASE_DO_NUMERO_COMPRIDO : BASE_DO_TOTAL, fatorTexto);
  const caixaDeTres = desdeComeco ? estilos.caixaDeTres : null;
  const base = desdeComeco ? baseDoTotal : BASE_DA_CAIXA;
  const diferenca = (rotulo: string, desde: DesdeAnterior | null) => {
    const tom = desde ? tomDaVariacaoDoPeso(desde.diferenca, meta) : 'neutro';
    const corDoTom = tom === 'positivo' ? cores.sucesso : tom === 'problema' ? cores.perigo : null;
    const pintura = corDoTom ? superficiePintada(corDoTom, cores.superficie2, variante, cores) : null;
    const seta = desde ? SETA_DO_PESO[desde.seta] : '';
    return (
      <View style={[caixa, caixaDeTres, { flexBasis: base }, pintura && { borderColor: pintura.borda }, pintura && fundoPintado(pintura)]} accessible
        accessibilityLabel={desde
          ? `${rotulo}: ${direcaoFalada(desde.seta, desde.texto).toLowerCase()}, comparado a ${desde.referencia}`
          : `${rotulo}: ${SEM_REGISTRO_ANTERIOR.toLowerCase()}`}>
        <Texto variante="secao">{rotulo}</Texto>
        {desde ? (
          <>
            <Texto variante="titulo" numerico cor={pintura?.texto}>{seta ? `${seta} ${desde.texto}` : desde.texto}</Texto>
            <Texto variante="pequeno" numerico>{desde.referencia}</Texto>
          </>
        ) : (
          <Texto variante="subtitulo" cor={cores.textoSuave}>{SEM_REGISTRO_ANTERIOR}</Texto>
        )}
      </View>
    );
  };
  return (
    <View style={estilos.resumo}>
      <View style={estilos.caixas}>
        <View style={[caixa, caixaDeTres, { flexBasis: base }]} accessible accessibilityLabel={`${resumo.rotuloUltimo}: ${resumo.ultimo.texto} em ${resumo.ultimo.dataTexto}`}>
          <Texto variante="secao">{resumo.rotuloUltimo}</Texto>
          <Texto variante="titulo" numerico>{resumo.ultimo.texto}</Texto>
          <Texto variante="pequeno" numerico>{resumo.ultimo.dataTexto}</Texto>
        </View>
        {/* Os totais num grupo: quando não cabem os três, descem juntos. Com o dobro de base e de `flexGrow`, terços iguais. */}
        <View style={[estilos.caixas, estilos.totais, desdeComeco && { flexGrow: 2, flexBasis: 2 * baseDoTotal + VAO }]}>
          {diferenca(resumo.rotuloDiferenca, desdeAnterior)}
          {desdeComeco ? diferenca(ROTULO_DESDE_COMECO, desdeComeco) : null}
        </View>
      </View>
      {linhaDaMeta ? <Texto variante="pequeno">{linhaDaMeta}</Texto> : null}
    </View>
  );
}

const BASE_DA_CAIXA = 180;
// "▼ −2,4 kg" no título mede ~126 px: 154 menos o respiro (24) e a borda (2) deixa 128.
const BASE_DO_TOTAL = 154;
const BASE_DO_NUMERO_COMPRIDO = 170;
const VAO = espaco(1.5);

const estilos = StyleSheet.create({
  resumo: { gap: espaco(1) },
  caixas: { flexDirection: 'row', flexWrap: 'wrap', gap: VAO },
  // No React Native o `flexShrink` nasce 0: sem ele o grupo passaria do cartão no celular.
  totais: { flexGrow: 1, flexShrink: 1, flexBasis: BASE_DA_CAIXA, minWidth: 0 },
  // Com uma diferença só: base de 180 px, duas caixas lado a lado a partir de ~390 px de cartão; com texto ampliado, uma embaixo da outra.
  caixa: { flexGrow: 1, minWidth: 0, borderRadius: RAIO_CONTROLE, paddingVertical: espaco(1.5), paddingHorizontal: espaco(2), gap: 2 },
  caixaDeTres: { paddingHorizontal: espaco(1.5) },
});
