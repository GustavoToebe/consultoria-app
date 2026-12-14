import { Copy, KeyRound, Lock, Save, Webhook } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type TextInput, type ViewStyle } from 'react-native';

import { buscarKiwify, removerKiwify, salvarKiwify, type CampoDaKiwify, type KiwifyConfiguracao as Configuracao } from '../../api/financeiroKiwify';
import {
  CAMPO_MAXIMO, CAMPOS_DA_KIWIFY, clientIdParaTela, corpoDaKiwify, ehCampoSecreto, MENSAGEM_REMOVER_KIWIFY, mensagemDoErroDaKiwify,
  PASSOS_DA_KIWIFY, ROTULOS_DA_KIWIFY, TEXTO_DA_KIWIFY, validarCredenciaisKiwify, VALORES_VAZIOS, type ErrosDaKiwify, type ValoresDaKiwify,
} from '../../dominio/kiwify';
import { secoesLadoALado, type ResultadoDaSecao } from '../../dominio/recebimento';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { CampoDeChave } from '../../ui/CampoDeChave';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, focarPrimeiroComErro, separarErros, textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { NUMERICO } from '../../ui/tipografia';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { AvisoDaChaveGravada, useChaveConferida } from './AvisoDaChave';
import { avisoDeConflito, copiarTexto, ehConflito } from './comum';
import { useSecaoDoSalvar } from './SalvarDoRecebimento';

/** Onde a URL vai e o cuidado com ela, uma ideia por item (14/12, `ui/ListaComIcones`); o cuidado em âmbar. */
const DA_URL: readonly ItemComIcone[] = [
  { icone: Webhook, texto: 'Cole esta URL no webhook da Kiwify, em Apps › Webhooks.' },
  { icone: Lock, tom: 'aviso', texto: 'Ela é só desta consultoria: não a compartilhe.' },
];
/** Antes dos campos de "Novas credenciais". */
const AO_TROCAR: readonly ItemComIcone[] = [
  { icone: Save, texto: 'Em branco, fica o que está salvo.' },
  { icone: KeyRound, texto: 'Se trocar o token, troque também no webhook da Kiwify.' },
];

/** Largura mínima de cada campo de credencial para irem dois por linha. */
const MINIMO_DO_CAMPO_DE_CHAVE = 320;

/** Nome e id neutros de cada campo no `<input>` (nada de "password" ou "user"). */
const ID_DO_CAMPO: Readonly<Record<CampoDaKiwify, string>> = {
  tokenDoWebhook: 'kiwify-token-do-webhook', clientId: 'kiwify-client-id', clientSecret: 'kiwify-client-secret', accountId: 'kiwify-account-id',
};

/**
 * Assinaturas pela Kiwify, na aba Recebimento (D17; contrato em `api/financeiroKiwify.ts`). Só com a chave da plataforma ligada
 * (`kiwifyHabilitada`): desligada, nem busca e nada aparece; o 503 `KIWIFY_INDISPONIVEL` também some com o cartão. O treinador
 * cola o token do webhook, o client_id, o client_secret e o account_id; eles são **só de escrita**: a API nunca os devolve, os
 * campos nascem vazios e somem do estado ao salvar (a chave do formulário é a versão). Depois de salvar, a tela mostra a URL
 * do webhook (só a quem tem `FINANCEIRO_ALTERAR`; a API já a omite para quem só lê) para copiar e colar na Kiwify. A URL leva
 * o token da consultoria: fica só na tela, nunca em aviso, rótulo, log ou no aparelho. Mora nas integrações externas da aba
 * Recebimento (`style` vem de lá: lado a lado com a InfinitePay); carregando e com erro o cartão fica no lugar, com o título.
 * Salva pelo rodapé único da aba (`useSecaoDoSalvar`); remover continua aqui, na hora, com confirmação.
 */
export function KiwifyConfiguracao({ podeAlterar, style, abreColunas }: {
  podeAlterar: boolean;
  style?: StyleProp<ViewStyle>;
  /** Nas três colunas da aba as seções podem ficar lado a lado (pela largura medida do corpo); na coluna única, nunca (D6). */
  abreColunas: boolean;
}) {
  const { kiwifyHabilitada } = useSessao();
  const carga = useCarregar(kiwifyHabilitada ? 'kiwify' : null, () => buscarKiwify());
  const { dados, erro, recarregar, definir } = carga;
  if (!kiwifyHabilitada || codigoApi(erro) === 'KIWIFY_INDISPONIVEL') return null;
  let corpo;
  if (dados) corpo = <Formulario key={dados.versao ?? 'novo'} dados={dados} podeAlterar={podeAlterar} aoMudar={definir} aoRecarregar={recarregar} abreColunas={abreColunas} />;
  else if (erro) corpo = <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} />;
  else corpo = carga.carregando ? <Esqueleto /> : null;
  return (
    <Cartao titulo="Assinaturas pela Kiwify" nivel={3} descricao={TEXTO_DA_KIWIFY} style={style} preencher
      acoes={dados ? <Selo texto={dados.configurada ? 'Configurada' : 'Ainda não configurada'} tipo={dados.configurada ? 'sucesso' : 'neutro'} /> : undefined}>
      {corpo}
    </Cartao>
  );
}

function Formulario({ dados, podeAlterar, aoMudar, aoRecarregar, abreColunas }: {
  dados: Configuracao;
  podeAlterar: boolean;
  aoMudar: (novo: Configuracao) => void;
  aoRecarregar: () => void;
  abreColunas: boolean;
}) {
  const { avisar } = useAviso();
  const { conferido, conferir } = useChaveConferida('kiwify');
  // Os segredos digitados só existem aqui, enquanto o campo está na tela; nunca vêm de `dados`.
  const [valores, setValores] = useState<ValoresDaKiwify>(VALORES_VAZIOS);
  const [trocando, setTrocando] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [doServidor, setDoServidor] = useState<ErrosDaKiwify>({});
  /** A falha que não é de um campo: o texto já traduzido e o erro original (a `MensagemErro` usa para dizer "sem conexão"). */
  const [falha, setFalha] = useState<{ texto: string; erro: unknown } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const [urlAMao, setUrlAMao] = useState(false);
  // Medido no corpo do cartão, sem o teto (nunca na janela): o cartão muda de largura com as colunas da aba.
  const { largura: larguraDoCorpo, aoMedir } = useFaixaDeLargura();
  const emColunas = secoesLadoALado(larguraDoCorpo, abreColunas);
  const refs = {
    tokenDoWebhook: useRef<TextInput>(null), clientId: useRef<TextInput>(null), clientSecret: useRef<TextInput>(null), accountId: useRef<TextInput>(null),
  };

  const criando = !dados.configurada;
  const comCampos = podeAlterar && (criando || trocando);
  const validacao = validarCredenciaisKiwify(valores, criando);
  const erroDoCampo = (c: CampoDaKiwify) => doServidor[c] ?? (tentou ? validacao.campos[c] : undefined) ?? null;
  // Só o que foi digitado conta: sem nada, o rodapé da aba não aparece (nada de "Salvar" desabilitado).
  const mudou = comCampos && CAMPOS_DA_KIWIFY.some((c) => valores[c].trim() !== '');

  const mudar = (c: CampoDaKiwify) => (t: string) => {
    setValores((v) => ({ ...v, [c]: t }));
    setDoServidor((e) => ({ ...e, [c]: undefined }));
  };
  const limpar = () => {
    setValores(VALORES_VAZIOS);
    setTentou(false);
    setDoServidor({});
  };

  const validar = (focar: boolean) => {
    setTentou(true);
    setFalha(null);
    const campos = validacao.campos;
    const ok = Object.keys(campos).length === 0;
    if (!ok && focar) focarPrimeiroComErro(campos, CAMPOS_DA_KIWIFY.map((c) => [c, refs[c]] as const));
    return ok;
  };

  const salvar = (): Promise<ResultadoDaSecao> => {
    // Token ou client secret novo (só o digitado ou colado nesta tela): o aviso de conferir não vale mais.
    const segredoNovo = CAMPOS_DA_KIWIFY.some((c) => ehCampoSecreto(c) && valores[c].trim() !== '');
    return salvarKiwify(corpoDaKiwify(valores, dados.versao)).then(
      (nova) => {
        if (segredoNovo) conferir();
        // A versão muda: o formulário nasce de novo, sem nada do que foi digitado.
        aoMudar(nova);
        return 'salvo' as const;
      },
      (e: unknown) => {
        if (ehConflito(e)) {
          limpar();
          avisar(avisoDeConflito('A configuração da Kiwify foi alterada'), 'neutro');
          aoRecarregar();
          return 'recarregado' as const;
        }
        // 422 `KIWIFY_INVALIDA`: cada mensagem no seu campo (nenhuma repete o valor); o resto, no texto geral.
        const { campos, geral } = separarErros(e, CAMPOS_DA_KIWIFY, mensagemDoErroDaKiwify(codigoApi(e)) ?? textoDoErro(e));
        setTentou(false);
        setDoServidor(campos);
        setFalha(geral ? { texto: geral, erro: e } : null);
        focarPrimeiroComErro(campos, CAMPOS_DA_KIWIFY.map((c) => [c, refs[c]] as const));
        return 'erro' as const;
      },
    );
  };

  useSecaoDoSalvar('kiwify', { rotulo: 'Kiwify', mudou, validar, salvar, descartar: () => { limpar(); setFalha(null); } });

  const remover = () => {
    setEnviando(true);
    setFalha(null);
    removerKiwify(dados.versao).then(
      () => {
        setEnviando(false);
        setRemovendo(false);
        avisar('Kiwify removida. Apague também o webhook no painel da Kiwify.', 'sucesso');
        aoMudar({ configurada: false, webhookUrl: null, clientIdFinal: null, versao: null });
      },
      (e: unknown) => {
        setEnviando(false);
        if (ehConflito(e)) {
          setRemovendo(false);
          avisar(avisoDeConflito('A configuração da Kiwify foi alterada'), 'neutro');
          aoRecarregar();
          return;
        }
        setFalha({ texto: mensagemDoErroDaKiwify(codigoApi(e)) ?? textoDoErro(e), erro: e });
      },
    );
  };

  const copiarUrl = () => {
    if (!dados.webhookUrl) return;
    setUrlAMao(false);
    void copiarTexto(dados.webhookUrl).then((ok) => {
      if (ok) avisar('URL do webhook copiada.', 'sucesso');
      else {
        setUrlAMao(true);
        avisar('Não foi possível copiar sozinho. Selecione a URL e copie à mão.', 'neutro');
      }
    });
  };

  return (
    <>
      {/* Entre as seções o dobro do espaço de dentro delas (URL, credencial, campos): o grupo aparece sem borda. Em uma coluna, na
          largura de formulário (30/11); nas três colunas da aba, com o cartão largo, ocupa o cartão em duas seções (08/12). */}
      <View onLayout={aoMedir} style={estilos.medida}>
        <View style={[estilos.corpo, emColunas ? null : estilos.teto]}>
          <AvisoDaChaveGravada integracao="kiwify" podeAlterar={podeAlterar} chaveGravada={dados.configurada} conferido={conferido} aoConferir={conferir} />
          {/* O que já está gravado (URL, credencial) à esquerda e os campos à direita quando o cartão comporta duas seções; senão
              um embaixo do outro. A mesma árvore nos dois arranjos: só o estilo muda, os campos não remontam. */}
          <View style={[estilos.corpo, emColunas ? estilos.secoesLado : null]}>
            {dados.configurada || !podeAlterar ? (
              <View style={[estilos.corpo, emColunas ? estilos.parte : null]}>
                {dados.configurada && dados.webhookUrl ? (
                  <View style={estilos.secao}>
                    <Texto variante="secao">URL do webhook</Texto>
                    <ListaComIcones itens={DA_URL} />
                    {/* A URL fica selecionável na tela (cópia à mão se o navegador recusar); o botão de copiar não a repete no nome. */}
                    <Texto selectable style={NUMERICO}>{dados.webhookUrl}</Texto>
                    {urlAMao ? <Texto variante="pequeno">Selecione a URL acima e copie à mão.</Texto> : null}
                    <LinhaDeAcoes><Botao rotulo="Copiar URL do webhook" tipo="secundario" Icone={Copy} aoTocar={copiarUrl} /></LinhaDeAcoes>
                  </View>
                ) : null}
                {dados.configurada ? (
                  <View style={estilos.secao}>
                    <Texto variante="secao">Credencial</Texto>
                    <CamposEmLinha>
                      <CampoLeitura rotulo="Client ID" valor={clientIdParaTela(dados.clientIdFinal)} />
                      <CampoLeitura rotulo="Token, Client secret e Account ID" valor="Guardados" />
                    </CamposEmLinha>
                    {podeAlterar && !trocando ? (
                      <LinhaDeAcoes><Botao rotulo="Trocar credenciais" tipo="secundario" aoTocar={() => { limpar(); setTrocando(true); }} /></LinhaDeAcoes>
                    ) : null}
                  </View>
                ) : null}
                {!podeAlterar ? (
                  <>
                    {!dados.configurada ? <Texto variante="suave">A Kiwify ainda não foi configurada.</Texto> : null}
                    <Texto variante="suave">Para mudar a Kiwify, peça a quem administra o financeiro.</Texto>
                  </>
                ) : null}
              </View>
            ) : null}
            {comCampos ? (
              <View style={[estilos.secao, emColunas ? estilos.parte : null]}>
                <Texto variante="secao">{criando ? 'Como configurar' : 'Novas credenciais'}</Texto>
                {criando ? (
                  <View role="list" style={estilos.passos}>
                    {PASSOS_DA_KIWIFY.map((p, i) => (
                      <View key={p} role="listitem" style={estilos.passo}>
                        <Texto variante="rotulo" numerico aria-hidden>{`${i + 1}.`}</Texto>
                        <Texto variante="suave" style={estilos.textoDoPasso}>{p}</Texto>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={estilos.antesDosCampos}><ListaComIcones itens={AO_TROCAR} /></View>
                )}
                {/* Nunca campo de senha (o navegador punha ali a senha do login; defeito de 28/11): só o digitado ou colado entra. */}
                {/* Dois por linha só quando cabem dois de 320 (a seção sozinha num cartão largo); na coluna estreita, um por linha. */}
                <CamposEmLinha minimo={MINIMO_DO_CAMPO_DE_CHAVE}>
                  {CAMPOS_DA_KIWIFY.map((c) => (
                    <CampoDeChave key={c} ref={refs[c]} id={ID_DO_CAMPO[c]} mascarar={ehCampoSecreto(c)} rotulo={ROTULOS_DA_KIWIFY[c].rotulo}
                      valor={valores[c]} aoMudar={mudar(c)} erro={erroDoCampo(c)} ajuda={ROTULOS_DA_KIWIFY[c].ajuda} maxLength={CAMPO_MAXIMO} />
                  ))}
                </CamposEmLinha>
                {trocando ? (
                  <LinhaDeAcoes><Botao rotulo="Cancelar a troca" tipo="fantasma" aoTocar={() => { limpar(); setFalha(null); setTrocando(false); }} /></LinhaDeAcoes>
                ) : null}
              </View>
            ) : null}
          </View>
          {falha && !removendo ? <MensagemErro texto={falha.texto} erro={falha.erro} /> : null}
          {/* Remover é raro e destrutivo: fica no fim do cartão, longe do Salvar do rodapé da aba, com confirmação. */}
          {podeAlterar && dados.configurada ? (
            <LinhaDeAcoes><Botao rotulo="Remover Kiwify" tipo="perigoTexto" aoTocar={() => { setFalha(null); setRemovendo(true); }} /></LinhaDeAcoes>
          ) : null}
        </View>
      </View>
      <PainelConfirmacao visivel={removendo} titulo="Remover a Kiwify?" mensagem={MENSAGEM_REMOVER_KIWIFY}
        rotuloConfirmar="Remover Kiwify" rotuloCancelar="Voltar" perigo carregando={enviando}
        aoConfirmar={remover} aoCancelar={() => setRemovendo(false)}>
        {mudou ? <Texto variante="suave">As credenciais digitadas e ainda não salvas também serão descartadas.</Texto> : null}
        {falha && removendo ? <MensagemErro texto={falha.texto} erro={falha.erro} /> : null}
      </PainelConfirmacao>
    </>
  );
}

const estilos = StyleSheet.create({
  medida: { width: '100%' },
  corpo: { gap: espaco(3), width: '100%' },
  // Em uma coluna, alinhado à esquerda na largura de formulário (30/11: em 3440 os campos esticavam até a borda do cartão).
  teto: { maxWidth: LARGURA_FORMULARIO },
  secoesLado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(4) },
  parte: { flex: 1, minWidth: 0, width: 'auto' },
  secao: { gap: espaco(1.5) },
  // A lista de passos e os campos são dois grupos: o dobro do espaço entre eles.
  passos: { gap: espaco(1), marginBottom: espaco(1.5) },
  antesDosCampos: { marginBottom: espaco(1.5) },
  passo: { flexDirection: 'row', gap: espaco(1), alignItems: 'flex-start' },
  textoDoPasso: { flex: 1 },
});
