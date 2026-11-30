import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { urlDaApi } from '../../../api/cliente';
import type { TipoDeLembrete } from '../../../api/financeiroTipos';
import { consultoria } from '../../../api/rotas';
import { tituloDaPrevia } from '../../../dominio/colunasDosLembretes';
import { PAPEL_DA_FOLHA } from '../../../dominio/editorDoPdf';
import { ORIGEM_PUBLICA_DO_APP } from '../../../dominio/loja';
import { NOME_DO_PRODUTO } from '../../../dominio/produto';
import { emailDoLembrete, envioLigado, EXEMPLO_DO_EMAIL, remetenteDoEmail, type DiasDosLembretes } from '../../../dominio/telaDosLembretes';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO, marcaParaTexto, RAIO } from '../../../tema/tokens';
import { Cartao } from '../../../ui/Cartao';
import { Escolha, type OpcaoEscolha } from '../../../ui/Escolha';
import { Selo } from '../../../ui/Selo';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';

const ENVIOS: OpcaoEscolha<TipoDeLembrete>[] = [
  { valor: 'ANTES', rotulo: 'Antes' },
  { valor: 'NO_DIA', rotulo: 'No dia' },
  { valor: 'DEPOIS', rotulo: 'Depois' },
];

/** O corpo do e-mail real é preto no papel branco (`TextoDoLembrete`, `#111111` sobre `#FFFFFF`). */
const TINTA_DO_PAPEL = '#111111';

/**
 * Prévia do e-mail de lembrete (28/11): o texto REAL de cada envio (`dominio/telaDosLembretes.emailDoLembrete`, espelho do
 * `TextoDoLembrete` do servidor) com dados fictícios, numa miniatura de caixa de entrada: remetente (nome de Configurações ›
 * Contato, senão o nome da consultoria, "via" o app), assunto e, no papel branco como o e-mail, o topo da marca (logo ou o
 * nome na cor da marca com 4,5:1, `marcaParaTexto`, sobre um fio da mesma cor) e os parágrafos, com "Abra o app para ver
 * como pagar" e o endereço da Conta. Sem botão nem link de pagamento (o servidor nunca põe). Nada é enviado. O nome do
 * remetente vem do `GET /consultoria`, que nem todo perfil lê: sem ele, vale o nome da consultoria da sessão.
 * `escolha` (padrão): Antes · No dia · Depois em escolha única (`ui/Escolha`) e um e-mail. `lado-a-lado` (área ≥ 1880,
 * `dominio/colunasDosLembretes`): os três e-mails lado a lado, cada um com o seu título e, desligado, o selo "Desligado",
 * na mesma altura (o papel cresce até a base do mais longo). `crescer`: o cartão estica até a base da coluna (tela larga);
 * o conteúdo fica no topo e o papel nunca cresce além do texto (30/11).
 * Sem teto de largura (30/11): o papel enche a coluna; só os parágrafos param em `LARGURA_TEXTO_CORRIDO`.
 */
export function PreviaDoEmail({ dias, modo = 'escolha', crescer = false }: { dias: DiasDosLembretes; modo?: 'escolha' | 'lado-a-lado'; crescer?: boolean }) {
  const { cores } = useTema();
  const { marca } = useSessao();
  const [tipo, setTipo] = useState<TipoDeLembrete>('ANTES');
  const nomeEscolhido = useCarregar('consultoria-remetente', () => consultoria().then((c) => c.emailRemetenteNome ?? null, () => null)).dados ?? null;
  const remetente = remetenteDoEmail(nomeEscolhido, marca?.nome ?? null, NOME_DO_PRODUTO);
  return (
    // O cartão estica até a base da coluna, mas o papel tem a altura do texto e a sobra fica no fim do cartão, fora dele (30/11:
    // o papel crescia vazio quando a coluna da configuração era a mais alta). Lado a lado, os três só igualam ao mais longo.
    <Cartao style={crescer ? estilos.crescer : null} titulo="Prévia do e-mail" descricao="Exemplo com dados fictícios. Nada é enviado daqui.">
      {modo === 'lado-a-lado' ? (
        <View style={estilos.lado}>
          {ENVIOS.map((e) => (
            <View key={e.valor} testID={`previa-do-email-${e.valor}`} style={estilos.envio}>
              {/* O selo fica na linha do título: os três e-mails começam na mesma altura, ligados ou não. */}
              <View style={estilos.tituloDoEnvio}>
                <Texto variante="secao" nivel={3}>{tituloDaPrevia(e.valor, dias)}</Texto>
                {!envioLigado(dias, e.valor) ? <Selo texto="Desligado" /> : null}
              </View>
              <EmailDeExemplo tipo={e.valor} remetente={remetente} esticar />
            </View>
          ))}
        </View>
      ) : (
        <>
          <Escolha descricao="Qual envio mostrar" opcoes={ENVIOS} valor={tipo} aoMudar={setTipo} />
          {!envioLigado(dias, tipo) ? <Texto variante="suave" cor={cores.texto}>Este envio está desligado: com a configuração da tela, ele não sai.</Texto> : null}
          <EmailDeExemplo tipo={tipo} remetente={remetente} testID="previa-do-email" />
        </>
      )}
    </Cartao>
  );
}

function EmailDeExemplo({ tipo, remetente, testID, esticar = false }: { tipo: TipoDeLembrete; remetente: string; testID?: string; esticar?: boolean }) {
  const { cores, bordas } = useTema();
  const { marca } = useSessao();
  const nomeDaConsultoria = marca?.nome ?? null;
  const email = emailDoLembrete(tipo, { ...EXEMPLO_DO_EMAIL, nomeDaConsultoria, appUrl: ORIGEM_PUBLICA_DO_APP });
  const corDaMarca = marca?.corPrimaria ? marcaParaTexto(marca.corPrimaria, PAPEL_DA_FOLHA) : TINTA_DO_PAPEL;
  const nome = nomeDaConsultoria?.trim() || null;
  return (
    <View testID={testID} style={[estilos.email, esticar ? estilos.crescer : null, { borderColor: cores.borda, borderWidth: bordas.item, backgroundColor: cores.superficie2 }]}>
      <View style={[estilos.cabecalho, { borderBottomColor: cores.divisor, borderBottomWidth: bordas.item }]}>
        <LinhaDoCabecalho rotulo="De" valor={remetente} />
        <LinhaDoCabecalho rotulo="Assunto" valor={email.assunto} forte />
      </View>
      <View style={[estilos.corpo, esticar ? estilos.crescer : null, { backgroundColor: PAPEL_DA_FOLHA }]}>
        {marca?.logoUrl || nome ? (
          <View testID="topo-da-marca" style={[estilos.topo, { borderBottomColor: corDaMarca }]}>
            {marca?.logoUrl
              ? <Image source={{ uri: urlDaApi(marca.logoUrl) }} accessibilityLabel={nome ?? 'Logo da consultoria'} style={estilos.logo} contentFit="contain" contentPosition="left" />
              : <Texto style={[estilos.nome, { color: corDaMarca }]}>{nome}</Texto>}
          </View>
        ) : null}
        {email.paragrafos.map((p) => {
          if (email.link && p.endsWith(email.link)) {
            return (
              <Texto key={p} cor={TINTA_DO_PAPEL} style={estilos.paragrafo}>
                {p.slice(0, p.length - email.link.length)}
                <Texto style={[estilos.link, { color: corDaMarca }]}>{email.link}</Texto>
              </Texto>
            );
          }
          return <Texto key={p} cor={TINTA_DO_PAPEL} style={estilos.paragrafo}>{p}</Texto>;
        })}
      </View>
    </View>
  );
}

function LinhaDoCabecalho({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  const { cores } = useTema();
  return (
    <View style={estilos.linha}>
      <Texto variante="pequeno" style={estilos.rotulo}>{rotulo}</Texto>
      <Texto cor={cores.texto} style={[estilos.valor, forte ? { fontFamily: fontes.semi } : null]}>{valor}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  crescer: { flexGrow: 1 },
  // `stretch`: os três e-mails terminam na mesma base; o papel (`corpo`) cresce até ela.
  lado: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(3) },
  envio: { flex: 1, minWidth: 0, gap: espaco(1.5) },
  tituloDoEnvio: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1), minHeight: 28 },
  email: { borderRadius: RAIO, overflow: 'hidden' },
  cabecalho: { padding: espaco(2), gap: espaco(0.75) },
  linha: { flexDirection: 'row', gap: espaco(1), alignItems: 'baseline' },
  rotulo: { width: 64 },
  valor: { flex: 1, minWidth: 0 },
  corpo: { padding: espaco(2), gap: espaco(1.5) },
  paragrafo: { maxWidth: LARGURA_TEXTO_CORRIDO },
  // O topo do HTML do e-mail: fio de 3 px na cor da marca, logo de 40 px de altura (até 200 de largura) ou o nome em 20.
  topo: { borderBottomWidth: 3, paddingBottom: espaco(1.5), marginBottom: espaco(0.5) },
  logo: { height: 40, width: 200 },
  nome: { fontFamily: fontes.negrito, fontSize: 20, lineHeight: 26 },
  link: { textDecorationLine: 'underline' },
});
