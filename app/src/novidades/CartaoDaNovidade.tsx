import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { espaco, LARGURA_TEXTO_CORRIDO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { Texto } from '../ui/Texto';
import { CorpoDaNovidade, LEITURA_DA_NOVIDADE } from './CorpoDaNovidade';
import type { Novidade } from './leitura';
import { AbrirNoApp, ChipDaArea, PontoNaoVista, SeloDoTipo } from './PartesDaNovidade';
import { dataComSemana } from './regras';
import { useVistoAoAparecer } from './useVistoAoAparecer';
import { VideoDaNovidade } from './VideoDaNovidade';

/** O `Botao pequeno` fantasma tem 10 px de recuo e 1 px de contorno no desenho: puxado de volta, o rótulo "Ler mais" fica na mesma borda do resumo. */
const ALINHAR_O_BOTAO_PEQUENO = -(espaco(1.25) + 1);

/**
 * Uma novidade na grade da página. Cabeçalho: ponto "Não vista" (só com o estado do servidor conhecido e o id fora das
 * vistas: quem decide é a tela, por `naoVista`), selo do tipo, chip da área e a data ("14/12, seg"); depois título, resumo
 * em até duas linhas e "Ler mais" logo abaixo dele. Aberto, o mesmo cartão traz o resumo inteiro, o corpo em tipografia de
 * leitura, o vídeo na largura do cartão e "Abrir no app" no fim; o botão vira "Mostrar menos" no mesmo lugar (o foco não
 * pula). O texto fica na medida de leitura (~72 caracteres) mesmo no cartão largo. `esticar`: o último cartão de cada
 * coluna da grade vai até a base da linha (as colunas terminam juntas). Conta como vista ao aparecer na tela
 * (`useVistoAoAparecer`, só enquanto `naoVista`); abrir também marca (a tela, no `aoAlternar`).
 */
export function CartaoDaNovidade({ novidade: n, aberta, naoVista, esticar = false, aoAlternar, aoVer }: {
  novidade: Novidade; aberta: boolean; naoVista: boolean; esticar?: boolean; aoAlternar: () => void; aoVer: (id: string) => void;
}) {
  const visto = useVistoAoAparecer(n.id, naoVista, aoVer);
  const acao = aberta ? 'Mostrar menos' : 'Ler mais';
  return (
    <View ref={visto} testID={`novidade-${n.id}`} style={esticar ? estilos.esticar : undefined}>
      <Cartao style={esticar ? estilos.esticar : undefined}>
        <View style={estilos.selos}>
          {naoVista ? <PontoNaoVista id={n.id} /> : null}
          <SeloDoTipo tipo={n.tipo} />
          <ChipDaArea area={n.area} />
          <Texto variante="pequeno" numerico>{dataComSemana(n.data)}</Texto>
        </View>
        <View style={estilos.textos}>
          <Texto variante="bloco" nivel={3} style={estilos.titulo}>{n.titulo}</Texto>
          <Texto style={[estilos.resumo, aberta && LEITURA_DA_NOVIDADE]} numberOfLines={aberta ? undefined : 2}>{n.resumo}</Texto>
          <Botao rotulo={acao} rotuloAcessivel={`${acao}: ${n.titulo}`} tipo="fantasma" tamanho="pequeno" Icone={aberta ? ChevronUp : ChevronDown}
            aoTocar={aoAlternar} style={estilos.alternar} />
        </View>
        {aberta ? (
          <View testID={`detalhe-${n.id}`} style={estilos.detalhe}>
            <CorpoDaNovidade corpo={n.corpo} />
            {n.video ? <VideoDaNovidade url={n.video} capitulos={n.capitulos} titulo={n.titulo} /> : null}
            <AbrirNoApp novidade={n} />
          </View>
        ) : null}
      </Cartao>
    </View>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  textos: { gap: espaco(0.75) },
  // Título de cartão de leitura (20/26, como os títulos da Ajuda): maior que o corpo, menor que o mês (h2) e o h1.
  titulo: { fontSize: 20, lineHeight: 26 },
  // Fechado ou aberto, o resumo não passa da medida de leitura: no cartão largo (transição de colunas) a sobra fica à direita.
  resumo: { maxWidth: LARGURA_TEXTO_CORRIDO },
  // O alvo de 44 do botão pequeno tem 6 px transparentes em cima: puxado, o rótulo fica a ~8 px do resumo.
  alternar: { marginLeft: ALINHAR_O_BOTAO_PEQUENO, marginTop: -espaco(0.75) },
  detalhe: { gap: espaco(3) },
});
