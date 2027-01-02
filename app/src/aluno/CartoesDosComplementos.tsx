import { Clock, Pill } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { ItemErgogenico, Suplemento } from '../api/tipos';
import { agruparPorHorario, espacarUnidades, partesDaDose } from '../dominio/complementosDoAluno';
import { SUPLEMENTO_ESCRITO, suplementoNoPlano } from '../dominio/alergenos';
import { cabeNaCaixinha, doseNaTela, leituraDoComplemento } from '../dominio/doseDoSuplemento';
import { duasColunasCom } from '../dominio/grade';
import { linkParaAbrir } from '../dominio/links';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { CupomDoProduto, VerProduto } from '../ui/AcoesDoProduto';
import { AlertaDeAlergeno } from '../ui/AlertaDeAlergeno';
import { Cartao } from '../ui/Cartao';
import { Grade } from '../ui/Grade';
import { Texto } from '../ui/Texto';
import { PilulaDaQuantidade } from './PilulaDaQuantidade';
import { RecadoDoTreinador } from './RecadoDoTreinador';

/** Largura mínima de cada cartão para os dois ficarem lado a lado (medida na área, não pela faixa da tela). */
const MINIMO_DO_CARTAO = 360;

/**
 * "Medicação e ergogênicos" e "Suplementação" da dieta do aluno (25/11): cada item numa linha, o nome à esquerda e a dose
 * na pílula da quantidade dos alimentos (neutra), agrupados pelo horário que o treinador escreveu, na ordem do dia
 * (`agruparPorHorario`), com "Sem horário definido" no fim. Lado a lado quando a área mede dois cartões de 360 px,
 * empilhados abaixo disso; lista vazia não mostra o cartão. Nada é calculado: dose e horário são texto do treinador. A
 * dose (01/12, `doseNaTela`) vira a principal curta na pílula e o parêntese do fim numa linha menor embaixo dela; sem
 * espaço ao lado do nome, a dose desce para baixo dele. A prévia do treinador e o "Ver como o aluno" usam esta peça.
 */
export function CartoesDosComplementos({ ergogenicos, suplementacao, esticar = false }: {
  ergogenicos: ItemErgogenico[]; suplementacao: Suplemento[];
  /** Dieta no PC (28/11): sem a grade própria, cada cartão cresce até a altura da linha da grade de quem chama. */
  esticar?: boolean;
}) {
  const cartoes: ReactNode[] = [];
  const estilo = esticar ? estilos.esticado : undefined;
  if (ergogenicos.length) {
    cartoes.push(
      <CartaoDoComplemento key="ergogenicos" titulo="Medicação e ergogênicos" itens={ergogenicos} style={estilo} aviso={<AlertaDeAlergeno itens={SUPLEMENTO_ESCRITO} />} detalhe={(e) => (
        <>
          {e.principioAtivo ? <Texto numerico>{e.principioAtivo}</Texto> : null}
          {e.prescricao ? <Texto numerico>Prescrição: {e.prescricao}</Texto> : null}
          {e.observacao?.trim() ? <RecadoDoTreinador texto={espacarUnidades(e.observacao.trim())} /> : null}
        </>
      )} />,
    );
  }
  if (suplementacao.length) {
    cartoes.push(
      <CartaoDoComplemento key="suplementacao" titulo="Suplementação" itens={suplementacao} style={estilo}
        aviso={suplementacao.some((s) => !s.alimentoId) ? <AlertaDeAlergeno itens={SUPLEMENTO_ESCRITO} /> : null}
        detalhe={(s) => (
          <>
            {s.alimentoId ? <AlertaDeAlergeno itens={[suplementoNoPlano(s)]} /> : null}
            {s.observacao?.trim() ? <RecadoDoTreinador texto={espacarUnidades(s.observacao.trim())} /> : null}
          </>
        )}
        acoes={(s) => (
          <>
            {linkParaAbrir(s.link) ? <VerProduto link={s.link} /> : null}
            {s.cupom?.trim() ? <CupomDoProduto uid={s.uid} nome={s.nome} cupom={s.cupom.trim()} /> : null}
          </>
        )} />,
    );
  }
  if (!cartoes.length) return null;
  if (esticar) return <>{cartoes}</>;
  const duas = duasColunasCom(MINIMO_DO_CARTAO, espaco(3));
  return (
    <Grade gap={espaco(3)} alinhar="inicio" colunas={(l) => Math.min(cartoes.length, duas(l))}>
      {cartoes}
    </Grade>
  );
}

function CartaoDoComplemento<T extends { uid: string; nome: string; dose: string; horario: string }>({ titulo, itens, detalhe, acoes, style, aviso }: {
  aviso?: ReactNode;
  titulo: string; itens: T[]; detalhe: (item: T) => ReactNode; acoes?: (item: T) => ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const { cores } = useTema();
  return (
    <Cartao titulo={titulo} marcador={<Pill size={20} color={cores.textoSuave} aria-hidden />} style={style}>
      {aviso}
      <View style={estilos.grupos}>
        {agruparPorHorario(itens).map((g) => (
          <View key={g.horario ?? ''} style={estilos.grupo}>
            <View style={estilos.tituloDoGrupo}>
              <Clock size={16} color={cores.texto} aria-hidden />
              <Texto numerico nivel={3} style={estilos.rotuloDoGrupo}>{g.rotulo}</Texto>
            </View>
            {g.itens.map((item, i) => {
              const dose = doseNaTela(item.dose);
              const partes = partesDaDose(dose.principal);
              return (
                <View key={item.uid} style={[estilos.item, i > 0 ? [estilos.comDivisor, { borderColor: cores.divisor }] : null]}>
                  {/* O leitor ouve "Nome, dose D, detalhe" numa frase; o que se vê (nome, pílula e detalhe) fica escondido dele. */}
                  <Texto style={estilos.soParaLeitor}>{leituraDoComplemento(item.nome, dose)}</Texto>
                  <View style={estilos.linha} aria-hidden>
                    <Texto numerico style={[estilos.forte, estilos.nome]}>{item.nome || '—'}</Texto>
                    <View style={estilos.dose}>
                      {cabeNaCaixinha(dose.principal) ? (
                        <PilulaDaQuantidade numero={partes.numero} resto={partes.resto} cor={cores.texto} borda={cores.bordaCampo}
                          rotuloAcessivel={`Dose: ${dose.principal || 'não informada'}`} style={estilos.pilula} />
                      ) : <Texto numerico style={[estilos.forte, estilos.doseLonga]}>{dose.principal}</Texto>}
                      {dose.detalhe ? <Texto numerico style={estilos.detalheDaDose}>{dose.detalhe}</Texto> : null}
                    </View>
                  </View>
                  {detalhe(item)}
                  {acoes?.(item)}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  // Entre os horários o dobro do vão de dentro deles (24 × 8).
  grupos: { gap: espaco(3) },
  grupo: { gap: espaco(1) },
  tituloDoGrupo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  // O horário é texto livre do treinador: quebra em vez de vazar do cartão.
  rotuloDoGrupo: { flexShrink: 1, fontFamily: fontes.semi },
  item: { gap: espaco(0.75) },
  comDivisor: { borderTopWidth: 1, paddingTop: espaco(1) },
  // Nome e dose sem briga: lado a lado quando cabem; senão a dose desce para baixo do nome. A base `auto` do nome é a
  // largura do texto: é ela que decide a quebra (com `flex: 1` o nome só encolheria e a dose ficaria espremida). O bloco
  // da dose nunca encolhe abaixo do conteúdo e cresce até a borda: a pílula fica sempre na borda direita, como a dos
  // alimentos (quando desce, embaixo do nome, à direita), com o detalhe alinhado a ela.
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: espaco(1.5), rowGap: espaco(0.75) },
  // O respiro de cima põe o nome na altura do número da pílula (borda + 6 px).
  nome: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', paddingTop: espaco(0.75) },
  dose: { flexGrow: 1, flexShrink: 0, maxWidth: '100%', alignItems: 'flex-end', gap: 2 },
  pilula: { maxWidth: '100%' },
  detalheDaDose: { textAlign: 'right' },
  // Frase longa do treinador (acima de `LIMITE_DA_CAIXINHA`): sem borda, na largura do bloco, lida como texto, da esquerda.
  doseLonga: { alignSelf: 'stretch' },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  forte: { fontFamily: fontes.semi },
  esticado: { flexGrow: 1 },
});
