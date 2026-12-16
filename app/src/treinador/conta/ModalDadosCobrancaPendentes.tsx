import { ErroApi, somenteDigitos } from '@plataforma/web';
import { LogOut } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { buscarCep } from '../../api/rotas';
import {
  avisoDoCep, LIMITES_DO_CADASTRO, mascaraDoDocumentoDoTipo, rotuloDoDocumento, rotuloDoNomeCobranca, type TipoPessoa,
} from '../../dominio/cadastroDeTreinador';
import { mascaraCep } from '../../dominio/cadastroDoAluno';
import {
  CAMPOS_DADOS_COBRANCA, corpoDosDadosCobranca, dadosCobrancaComCep, dadosCobrancaIniciais, errosDosDadosCobranca,
  type CampoDadosCobranca, type FormularioDadosCobranca,
} from '../../dominio/dadosCobrancaPendentes';
import { EnderecoDoCadastro } from '../../publico/cadastro/PartesDoCadastro';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL, LINHA_DA_FAIXA, RAIO, VEU } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoDeTelefone } from '../../ui/CampoDeTelefone';
import { Escolha } from '../../ui/Escolha';
import { focarPrimeiroComErro, separarErros, textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { LARGURA_FOLHA } from '../../ui/Folha';
import { RolagemComTopo } from '../../ui/RolagemComTopo';
import { useTecladoDaWeb } from '../../ui/tecladoDaWeb';
import { Texto } from '../../ui/Texto';

const OPCOES_DO_TIPO: { valor: TipoPessoa; rotulo: string }[] = [
  { valor: 'PF', rotulo: 'Pessoa física' },
  { valor: 'PJ', rotulo: 'Pessoa jurídica' },
];

/**
 * Remove `role="dialog"` / `aria-modal` do wrapper externo do `Modal` do react-native-web para que o leitor de tela
 * anuncie apenas o painel interno como diálogo modal nomeado (mesmo cuidado da `Folha`).
 */
function semPapelNoModal(modal: Modal | null) {
  if (Platform.OS !== 'web' || typeof MutationObserver === 'undefined' || !modal) return;
  const no = modal as unknown as HTMLElement;
  const limpar = () => {
    if (no.hasAttribute('role')) no.removeAttribute('role');
    if (no.hasAttribute('aria-modal')) no.removeAttribute('aria-modal');
  };
  limpar();
  const observador = new MutationObserver(limpar);
  observador.observe(no, { attributes: true, attributeFilter: ['role', 'aria-modal'] });
  return () => observador.disconnect();
}

/**
 * Modal bloqueante para consultorias em teste que entraram antes do cadastro completo (V159).
 * Sem botão de fechar, sem clique fora e sem escapar no Esc/Voltar; apenas "Salvar e continuar" e a opção discreta
 * "Sair da conta" no rodapé para permitir trocar de conta se precisar.
 */
export function ModalDadosCobrancaPendentes() {
  const { usuario, concluirDadosCobranca, sair } = useSessao();
  const { cores, bordas } = useTema();
  const { avisar } = useAviso();
  const { width } = useWindowDimensions();
  const margem = useSafeAreaInsets();
  const tecladoDaWeb = useTecladoDaWeb();
  const centralizado = width >= LARGURA_MENU_LATERAL;

  const [dados, setDados] = useState<FormularioDadosCobranca>(() => dadosCobrancaIniciais(usuario?.nome));
  const [campos, setCampos] = useState<Partial<Record<CampoDadosCobranca, string>>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [avisoCep, setAvisoCep] = useState<string | null>(null);

  const nomeCobrancaAuto = useRef(Boolean(usuario?.nome?.trim()));
  const cepTratado = useRef('');
  const buscaDoCep = useRef(0);

  const refTipo = useRef<{ focus: () => void } | null>(null);
  const refDocumento = useRef<TextInput>(null);
  const refNomeCobranca = useRef<TextInput>(null);
  const refWhatsapp = useRef<TextInput>(null);
  const refCep = useRef<TextInput>(null);
  const refLogradouro = useRef<TextInput>(null);
  const refNumero = useRef<TextInput>(null);
  const refComplemento = useRef<TextInput>(null);
  const refBairro = useRef<TextInput>(null);
  const refCidade = useRef<TextInput>(null);

  useEffect(() => () => { buscaDoCep.current += 1; }, []);

  const limparErro = (...lista: CampoDadosCobranca[]) => setCampos((c) => {
    if (!lista.some((campo) => campo in c)) return c;
    const resto = { ...c };
    for (const campo of lista) delete resto[campo];
    return resto;
  });

  const mudar = (campo: CampoDadosCobranca) => (valor: string) => {
    if (campo === 'nomeCobranca') nomeCobrancaAuto.current = false;
    setDados((d) => ({ ...d, [campo]: valor }));
    limparErro(campo);
  };

  const mudarTipo = (tipo: TipoPessoa | '') => {
    setDados((d) => {
      let nomeCobranca = d.nomeCobranca;
      const nomePadrao = usuario?.nome?.trim() ?? '';
      if (tipo === 'PF' && !d.nomeCobranca.trim() && nomePadrao) {
        nomeCobranca = nomePadrao;
        nomeCobrancaAuto.current = true;
      } else if (tipo === 'PJ' && nomeCobrancaAuto.current) {
        nomeCobranca = '';
        nomeCobrancaAuto.current = false;
      }
      return { ...d, tipoPessoa: tipo, documento: mascaraDoDocumentoDoTipo(tipo, d.documento), nomeCobranca };
    });
    limparErro('tipoPessoa', 'documento', 'nomeCobranca');
  };

  const mudarCep = (texto: string) => {
    const cep = mascaraCep(texto);
    setDados((d) => ({ ...d, cep }));
    limparErro('cep');
    const digitos = somenteDigitos(cep);
    const id = ++buscaDoCep.current;
    setAvisoCep(null);
    if (digitos.length !== 8 || digitos === cepTratado.current) {
      setBuscandoCep(false);
      return;
    }
    cepTratado.current = digitos;
    setBuscandoCep(true);
    buscarCep(digitos)
      .then((achado) => {
        if (buscaDoCep.current !== id) return;
        setDados((d) => dadosCobrancaComCep(d, achado));
        limparErro('logradouro', 'bairro', 'cidade', 'uf');
      })
      .catch((e: unknown) => {
        if (buscaDoCep.current !== id) return;
        cepTratado.current = '';
        setAvisoCep(avisoDoCep(e instanceof ErroApi ? e.status : 0));
      })
      .finally(() => { if (buscaDoCep.current === id) setBuscandoCep(false); });
  };

  const focarErro = (locais: Partial<Record<CampoDadosCobranca, string>>) => {
    focarPrimeiroComErro(locais, [
      ['tipoPessoa', refTipo], ['documento', refDocumento], ['nomeCobranca', refNomeCobranca], ['whatsapp', refWhatsapp],
      ['cep', refCep], ['logradouro', refLogradouro], ['numero', refNumero], ['complemento', refComplemento],
      ['bairro', refBairro], ['cidade', refCidade],
    ]);
  };

  const salvar = async () => {
    const locais = errosDosDadosCobranca(dados);
    if (Object.keys(locais).length) {
      setCampos(locais);
      setErro(null);
      focarErro(locais);
      return;
    }
    if (enviando) return;
    setCampos({});
    setErro(null);
    setEnviando(true);
    try {
      await concluirDadosCobranca(corpoDosDadosCobranca(dados));
      avisar('Dados salvos com sucesso.', 'sucesso');
    } catch (e) {
      const separados = separarErros(e, CAMPOS_DADOS_COBRANCA, textoDoErro(e));
      setCampos(separados.campos);
      setErro(separados.geral);
      focarErro(separados.campos);
    } finally {
      setEnviando(false);
    }
  };

  const sairDaConta = () => {
    if (saindo) return;
    setSaindo(true);
    void sair().finally(() => setSaindo(false));
  };

  return (
    <Modal ref={semPapelNoModal} transparent visible animationType="none" onRequestClose={() => undefined}>
      <KeyboardAvoidingView style={[estilos.fundoArea, tecladoDaWeb ? { paddingBottom: tecladoDaWeb } : null]}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <View style={[estilos.fundo, centralizado ? estilos.fundoCentral : estilos.fundoTelaCheia]}>
          <View
            accessibilityViewIsModal
            role="dialog"
            aria-modal
            aria-label="Complete seu cadastro"
            style={[
              estilos.painel,
              centralizado
                ? [estilos.painelCentral, { borderWidth: bordas.bloco }]
                : [estilos.painelTelaCheia, { paddingTop: margem.top, paddingBottom: margem.bottom }],
              { backgroundColor: cores.superficie, borderColor: cores.divisor },
            ]}>
            <View style={[estilos.topo, { backgroundColor: cores.superficie3, borderBottomColor: cores.bordaCampo }]}>
              <Texto variante="bloco" nivel={1}>Complete seu cadastro</Texto>
              <Texto variante="suave">
                Para continuar usando o Overtraining, por gentileza preencha os dados faltantes abaixo.
              </Texto>
            </View>

            <View style={estilos.area}>
              <RolagemComTopo contentContainerStyle={estilos.conteudo} preencher={!centralizado}>
                <Escolha<TipoPessoa | ''> ref={refTipo} rotulo="Tipo" valor={dados.tipoPessoa} aoMudar={mudarTipo}
                  opcoes={OPCOES_DO_TIPO} erro={campos.tipoPessoa} segmentosIguais />
                <Campo ref={refDocumento} rotulo={rotuloDoDocumento(dados.tipoPessoa)} valor={dados.documento}
                  aoMudar={(t) => mudar('documento')(mascaraDoDocumentoDoTipo(dados.tipoPessoa, t))} erro={campos.documento}
                  keyboardType={dados.tipoPessoa === 'PF' ? 'number-pad' : 'default'}
                  inputMode={dados.tipoPessoa === 'PF' ? 'numeric' : 'text'}
                  autoCapitalize="characters" autoCorrect={false} autoComplete="off"
                  maxLength={LIMITES_DO_CADASTRO.documento} numerico />
                <Campo ref={refNomeCobranca} rotulo={rotuloDoNomeCobranca(dados.tipoPessoa)} valor={dados.nomeCobranca}
                  aoMudar={mudar('nomeCobranca')} erro={campos.nomeCobranca}
                  maxLength={LIMITES_DO_CADASTRO.nomeCobranca}
                  autoComplete={dados.tipoPessoa === 'PJ' ? 'organization' : 'name'} />
                <CampoDeTelefone ref={refWhatsapp} rotulo="WhatsApp" rotuloDoPais="País do WhatsApp"
                  valor={dados.whatsapp} aoMudar={mudar('whatsapp')} erro={campos.whatsapp}
                  autoComplete="tel-national" textContentType="telephoneNumber" />

                <View style={[estilos.divisor, { borderTopColor: cores.divisor }]} />

                <EnderecoDoCadastro
                  dados={dados}
                  mudar={mudar}
                  mudarCep={mudarCep}
                  erros={campos}
                  refs={{
                    cep: refCep,
                    logradouro: refLogradouro,
                    numero: refNumero,
                    complemento: refComplemento,
                    bairro: refBairro,
                    cidade: refCidade,
                  }}
                  buscando={buscandoCep}
                  avisoDoCep={avisoCep}
                />

                {erro ? <MensagemErro texto={erro} /> : null}
              </RolagemComTopo>
            </View>

            <View style={[estilos.rodape, { borderColor: cores.divisor }]}>
              <Botao rotulo="Salvar e continuar" aoTocar={() => void salvar()} carregando={enviando} cheio />
              <View style={estilos.sair}>
                <Botao rotulo="Sair da conta" Icone={LogOut} tipo="fantasma" tamanho="pequeno"
                  carregando={saindo} desabilitado={enviando} aoTocar={sairDaConta} />
              </View>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fundoArea: { flex: 1 },
  fundo: { flex: 1, backgroundColor: VEU },
  fundoCentral: { alignItems: 'center', justifyContent: 'center', padding: espaco(2) },
  fundoTelaCheia: { justifyContent: 'flex-end' },
  painel: { overflow: 'hidden' },
  painelCentral: { width: LARGURA_FOLHA, maxWidth: '100%', maxHeight: '90%', borderRadius: RAIO },
  painelTelaCheia: { flex: 1, width: '100%', height: '100%' },
  topo: {
    paddingHorizontal: espaco(2),
    paddingVertical: espaco(1.5),
    borderBottomWidth: LINHA_DA_FAIXA,
    gap: espaco(0.5),
  },
  area: { flex: 1, minHeight: 0 },
  conteudo: { padding: espaco(2), gap: espaco(1.5) },
  divisor: { borderTopWidth: 1, marginVertical: espaco(0.5) },
  rodape: { padding: espaco(2), borderTopWidth: 1, gap: espaco(1) },
  sair: { alignItems: 'center' },
});
