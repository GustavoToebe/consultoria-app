import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { urlDaApi } from '../../../api/cliente';
import type { TipoDeLembrete } from '../../../api/financeiroTipos';
import { consultoria } from '../../../api/rotas';
import { PAPEL_DA_FOLHA } from '../../../dominio/editorDoPdf';
import { ORIGEM_PUBLICA_DO_APP } from '../../../dominio/loja';
import { NOME_DO_PRODUTO } from '../../../dominio/produto';
import { emailDoLembrete, EXEMPLO_DO_EMAIL, remetenteDoEmail } from '../../../dominio/telaDosLembretes';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO, marcaParaTexto, RAIO } from '../../../tema/tokens';
import { coresDoDesabilitado } from '../../../ui/desabilitado';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';

/** O corpo do e-mail real é preto no papel branco (`TextoDoLembrete`, `#111111` sobre `#FFFFFF`). */
const TINTA_DO_PAPEL = '#111111';

/**
 * Quem aparece como remetente na prévia: o nome de Configurações › Contato (`GET /consultoria`, que nem todo perfil lê),
 * senão o nome da consultoria da sessão, "via" o app. Lido uma vez pela aba e passado às três prévias.
 */
export function useRemetenteDoEmail(): string {
  const { marca } = useSessao();
  const nomeEscolhido = useCarregar('consultoria-remetente', () => consultoria().then((c) => c.emailRemetenteNome ?? null, () => null)).dados ?? null;
  return remetenteDoEmail(nomeEscolhido, marca?.nome ?? null, NOME_DO_PRODUTO);
}

/**
 * Prévia do e-mail de lembrete (28/11; uma por momento desde 11/12): o texto REAL do envio
 * (`dominio/telaDosLembretes.emailDoLembrete`, espelho do `TextoDoLembrete` do servidor) com dados fictícios, numa miniatura
 * de caixa de entrada: remetente, assunto e, no papel branco como o e-mail, o topo da marca (logo ou o nome na cor da marca
 * com 4,5:1, `marcaParaTexto`, sobre um fio da mesma cor) e os parágrafos, com "Abra o app para ver como pagar" e o endereço
 * da Conta. Sem botão nem link de pagamento (o servidor nunca põe). Nada é enviado. `esticar`: o papel cresce até a base da
 * coluna (as três colunas terminam juntas); só os parágrafos param em `LARGURA_TEXTO_CORRIDO`. `apagado`: o e-mail que não sai,
 * no cinza do desabilitado (`ui/desabilitado`: fundo `superficie3`, texto `textoSuave` ≥ 4,5:1), sem o papel branco e sem a
 * cor da marca; nunca opacidade.
 */
export function EmailDeExemplo({ tipo, remetente, testID, esticar = false, apagado = false }: {
  tipo: TipoDeLembrete; remetente: string; testID?: string; esticar?: boolean; apagado?: boolean;
}) {
  const { cores, bordas } = useTema();
  const cinza = apagado ? coresDoDesabilitado(cores) : null;
  const { marca } = useSessao();
  const nomeDaConsultoria = marca?.nome ?? null;
  const email = emailDoLembrete(tipo, { ...EXEMPLO_DO_EMAIL, nomeDaConsultoria, appUrl: ORIGEM_PUBLICA_DO_APP });
  const corDaMarca = cinza ? cinza.texto : marca?.corPrimaria ? marcaParaTexto(marca.corPrimaria, PAPEL_DA_FOLHA) : TINTA_DO_PAPEL;
  const tinta = cinza ? cinza.texto : TINTA_DO_PAPEL;
  const nome = nomeDaConsultoria?.trim() || null;
  return (
    <View testID={testID} aria-disabled={apagado || undefined}
      style={[estilos.email, esticar ? estilos.crescer : null, { borderColor: cores.borda, borderWidth: bordas.item, backgroundColor: cinza ? cinza.fundo : cores.superficie2 }]}>
      <View style={[estilos.cabecalho, { borderBottomColor: cores.divisor, borderBottomWidth: bordas.item }]}>
        <LinhaDoCabecalho rotulo="De" valor={remetente} cor={cinza?.texto} />
        <LinhaDoCabecalho rotulo="Assunto" valor={email.assunto} forte cor={cinza?.texto} />
      </View>
      <View style={[estilos.corpo, esticar ? estilos.crescer : null, { backgroundColor: cinza ? cinza.fundo : PAPEL_DA_FOLHA }]}>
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
              <Texto key={p} cor={tinta} style={estilos.paragrafo}>
                {p.slice(0, p.length - email.link.length)}
                <Texto style={[estilos.link, { color: corDaMarca }]}>{email.link}</Texto>
              </Texto>
            );
          }
          return <Texto key={p} cor={tinta} style={estilos.paragrafo}>{p}</Texto>;
        })}
      </View>
    </View>
  );
}

function LinhaDoCabecalho({ rotulo, valor, forte, cor }: { rotulo: string; valor: string; forte?: boolean; cor?: string }) {
  const { cores } = useTema();
  return (
    <View style={estilos.linha}>
      <Texto variante="pequeno" style={estilos.rotulo}>{rotulo}</Texto>
      <Texto cor={cor ?? cores.texto} style={[estilos.valor, forte ? { fontFamily: fontes.semi } : null]}>{valor}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  crescer: { flexGrow: 1 },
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
