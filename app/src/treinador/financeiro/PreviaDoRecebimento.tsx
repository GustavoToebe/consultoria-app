import { Copy, CreditCard, ExternalLink, Link2, QrCode, ShieldCheck, Smartphone, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LinhaDaCobranca } from '../../aluno/financeiro/CartaoMeuPlano';
import { hojeEmBrasilia, type PlataformaDoApp } from '../../dominio/financeiro';
import type { EstadoDasFormas } from '../../dominio/formasDeRecebimento';
import {
  AVISO_DO_LINK_PROPRIO, AVISO_SEM_DINHEIRO, avisoDoCelular, cobrancaDeExemplo, LARGURA_DO_CELULAR, OPCOES_VER_COMO, previaNaPlataforma,
} from '../../dominio/recebimento';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { ProvedorDaPrevia } from '../../ui/emPrevia';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { PREENCHER_A_COLUNA } from './ColunasDoRecebimento';

/** O ícone de cada botão, o mesmo da Conta do aluno (só desenho: os botões da prévia não fazem nada). */
function iconeDoBotao(rotulo: string): LucideIcon {
  if (rotulo === 'Copiar código Pix') return Copy;
  if (rotulo.startsWith('Pagar no aplicativo') || rotulo === 'Pagar agora' || rotulo === 'Pagar no app') return QrCode;
  return rotulo === 'Pagar pelo link do treinador' ? ExternalLink : CreditCard;
}

/**
 * "O que o aluno vê" (pedido do Gustavo, 28/11): uma cobrança em aberto como no "Meu plano" da Conta do aluno, desenhada com a
 * `LinhaDaCobranca` do próprio aluno sobre dados fictícios, num celular de ~380 px, com os botões que ele vê com o que está
 * ligado e configurado na tela (salvo ou não). "Ver como" troca a plataforma: na web sempre há o "Pagar"; no iPhone e no Android
 * vale a chave da loja do `GET /eu` (desligada, só valor e vencimento). A regra é a do aluno (`previaNaPlataforma`); os botões são
 * só desenho, fora do toque e do teclado, e o leitor de tela lê o resumo da imagem. Embaixo, o que falta e os avisos de sempre.
 */
export function PreviaDoRecebimento({ estado, comInfinitePay, infinitePayConfigurada, comOvertrainingPay, overtrainingPayAtivo }: {
  estado: EstadoDasFormas | null;
  comInfinitePay: boolean;
  infinitePayConfigurada: boolean;
  comOvertrainingPay: boolean;
  overtrainingPayAtivo: boolean;
}) {
  const { cores, bordas } = useTema();
  const { pagarNoIos, pagarNoAndroid } = useSessao();
  const [verComo, setVerComo] = useState<PlataformaDoApp>('web');
  if (!estado) return <Cartao titulo="O que o aluno vê" style={PREENCHER_A_COLUNA} preencher><Esqueleto /></Cartao>;
  const chaves = { pagarNoIos, pagarNoAndroid };
  const previa = previaNaPlataforma(
    estado,
    { naInstalacao: comInfinitePay, configurada: infinitePayConfigurada },
    { naInstalacao: comOvertrainingPay, ativa: overtrainingPayAtivo },
    verComo,
    chaves,
  );
  const cobranca = cobrancaDeExemplo(hojeEmBrasilia());
  const nomeDaPlataforma = OPCOES_VER_COMO.find((o) => o.valor === verComo)?.rotulo ?? 'Web';
  const celular = avisoDoCelular(chaves);
  // Os avisos de sempre, embaixo do aparelho: um por item, com ícone (14/12, `ui/ListaComIcones`).
  const avisos: ItemComIcone[] = [
    ...(previa.notaDoLinkProprio ? [{ icone: Link2, texto: AVISO_DO_LINK_PROPRIO }] : []),
    ...(celular ? [{ icone: Smartphone, texto: celular }] : []),
    { icone: ShieldCheck, texto: AVISO_SEM_DINHEIRO },
  ];
  const resumo = `Prévia ${verComo === 'web' ? 'na web' : `no ${nomeDaPlataforma}`}: mensalidade em aberto. ${previa.modo === 'informar'
    ? 'Só o valor e o vencimento, sem botão de pagamento.'
    : previa.botoes.length > 0 ? `Botões: ${previa.botoes.join(', ')}.` : previa.combinar ?? ''}`;
  return (
    // Sozinha na coluna: o cartão estica até o fim da linha nas três colunas, o aparelho tem a altura do que mostra (30/11: o
    // aparelho esticado ficava com 300 a 390 px vazios dentro da moldura) e as notas do rodapé encostam na base (11/12).
    <Cartao titulo="O que o aluno vê" style={PREENCHER_A_COLUNA} preencher
      descricao="Uma cobrança em aberto na Conta do aluno, com o que está ligado e configurado aqui. Dados fictícios.">
      <View style={estilos.corpo}>
        <Escolha rotulo="Ver como" compacta valor={verComo} aoMudar={setVerComo} opcoes={OPCOES_VER_COMO.map((o) => ({ ...o }))} />
        {/* A moldura é desenho (peças do aluno em modo prévia): o leitor de tela lê o resumo, e nada dentro dela recebe toque ou foco. */}
        <ProvedorDaPrevia value>
        <View role="img" aria-label={resumo} accessible accessibilityLabel={resumo} pointerEvents="none"
          style={[estilos.aparelho, verComo === 'web' ? estilos.janela : estilos.celular, { borderColor: cores.bordaCampo, backgroundColor: cores.fundo }]}>
          <View aria-hidden style={[estilos.topoDoAparelho, { borderBottomColor: cores.divisor, borderBottomWidth: bordas.item }]}>
            {verComo === 'web'
              ? <View style={estilos.pontos}>{[0, 1, 2].map((i) => <View key={i} style={[estilos.ponto, { backgroundColor: cores.divisor }]} />)}</View>
              : <View style={[estilos.entalhe, { backgroundColor: cores.divisor }]} />}
          </View>
          <View aria-hidden testID="tela-da-previa" style={estilos.tela}>
            <Texto variante="bloco">Meu plano</Texto>
            <Texto variante="secao">Em aberto</Texto>
            <LinhaDaCobranca cobranca={cobranca} modo={previa.modo} empilhar={previa.botoes.length > 1 || previa.botoes.includes('Copiar código Pix')}>
              {previa.botoes.length > 0 ? (
                <View style={[estilos.botoes, previa.botoes.length > 1 ? estilos.botoesEmColuna : null]}>
                  {previa.botoes.map((b) => {
                    const Icone = iconeDoBotao(b);
                    return (
                      <View key={b} style={[estilos.botaoDeMentira, { backgroundColor: cores.superficie, borderColor: cores.bordaCampo }]}>
                        <Icone size={18} color={cores.texto} strokeWidth={2} />
                        <Texto style={[estilos.textoDoBotao, { color: cores.texto }]}>{b}</Texto>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </LinhaDaCobranca>
            {previa.resumoOvertrainingPay ? <Texto variante="pequeno">{previa.resumoOvertrainingPay}</Texto> : null}
            {previa.combinar ? <Texto variante="suave">{previa.combinar}</Texto> : null}
          </View>
        </View>
        </ProvedorDaPrevia>
        {previa.faltam.length > 0 ? (
          <View style={estilos.notas}>
            {previa.faltam.map((f) => <Texto key={f} variante="pequeno" cor={cores.texto}>{f}</Texto>)}
          </View>
        ) : null}
        <View style={estilos.naBase}><ListaComIcones itens={avisos} /></View>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  // Cresce com o cartão esticado: a sobra fica entre o aparelho (com o que falta) e as notas, que encostam na base.
  corpo: { gap: espaco(2), flexGrow: 1 },
  naBase: { marginTop: 'auto' },
  aparelho: { width: '100%', maxWidth: LARGURA_DO_CELULAR, alignSelf: 'center', borderWidth: 2, overflow: 'hidden' },
  celular: { borderRadius: 36 },
  janela: { borderRadius: RAIO_CONTROLE + 4 },
  topoDoAparelho: { height: 32, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espaco(1.5) },
  entalhe: { width: 72, height: 8, borderRadius: 4 },
  pontos: { flexDirection: 'row', gap: 6, alignSelf: 'flex-start' },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  tela: { padding: espaco(2), gap: espaco(1.5) },
  botoes: { flexDirection: 'row', justifyContent: 'flex-end', gap: espaco(1) },
  botoesEmColuna: { flexDirection: 'column', alignItems: 'stretch' },
  // Desenho do botão secundário da Conta do aluno, sem ser botão: contorno, ícone, rótulo e a altura do controle.
  botaoDeMentira: {
    flexDirection: 'row', gap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, minHeight: ALVO_TOQUE,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: espaco(2),
  },
  textoDoBotao: { fontFamily: fontes.semi },
  notas: { gap: espaco(0.75) },
});
