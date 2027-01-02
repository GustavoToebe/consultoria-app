import * as Clipboard from 'expo-clipboard';
import { CheckCircle2, Copy, CreditCard, Lock, QrCode, ShieldCheck, Zap } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AppState, Image, Platform, StyleSheet, View } from 'react-native';

import {
  consultarSituacaoCobrancaAluno,
  faturaOvertrainingPay,
  gerarPixOvertrainingPay,
  type PixOvertrainingPayResponse,
} from '../../api/alunoOvertrainingPay';
import type { CobrancaDoAluno } from '../../api/financeiroTipos';
import { dataUriQrCodeBase64, erroCpfPagador, mascaraCpf, somenteDigitos } from '../../dominio/checkoutTransparente';
import { referenciaDaCobranca, seloDaCobrancaDoAluno } from '../../dominio/financeiro';
import { centavosParaTela, dataHoraParaTela, dataParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { ICONE_DO_SELO } from '../../treinador/iconesDosSelos';
import { fecharPagamento } from '../../ui/abrirPagamento';
import { abrirPagamentoComAviso } from '../../ui/abrirPagamentoComAviso';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CodigoQr } from '../../ui/CodigoQr';
import { Alerta } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha, LARGURA_FOLHA } from '../../ui/Folha';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

const INTERVALO_POLLING_MS = 4000;

interface Props {
  cobranca: CobrancaDoAluno | null;
  cpfPagadorCadastrado: boolean;
  aoFechar: () => void;
  aoConfirmarPagamento: () => void;
}

/**
 * Pagamento do aluno pelo Overtraining Pay: Pix imediato com QR Code dentro do app e cartão pela página de pagamento do
 * Asaas, aberta por cima do app (`/overtraining-pay/fatura`), que volta pela rota `/pagamento-conferindo`. O app nunca vê nem
 * guarda dado de cartão. Com o Pix gerado ou a página do cartão aberta, a situação é conferida a cada 4 s e na volta ao app;
 * PAGA fecha o ciclo, atualiza a lista e fecha a janela do cartão (só a API confirma: o retorno do navegador não fecha nada).
 */
export function FolhaCheckoutTransparente({ cobranca, cpfPagadorCadastrado, aoFechar, aoConfirmarPagamento }: Props) {
  return (
    <Folha visivel={cobranca !== null} titulo="Pagamento no app" largura={LARGURA_FOLHA} aoFechar={aoFechar}>
      {cobranca ? (
        <ConteudoCheckoutTransparente
          key={cobranca.id}
          cobranca={cobranca}
          cpfPagadorCadastrado={cpfPagadorCadastrado}
          aoFechar={aoFechar}
          aoConfirmarPagamento={aoConfirmarPagamento}
        />
      ) : null}
    </Folha>
  );
}

interface ConteudoProps {
  cobranca: CobrancaDoAluno;
  cpfPagadorCadastrado: boolean;
  aoFechar: () => void;
  aoConfirmarPagamento: () => void;
}

function ConteudoCheckoutTransparente({ cobranca, cpfPagadorCadastrado, aoFechar, aoConfirmarPagamento }: ConteudoProps) {
  const { cores } = useTema();
  const { avisar } = useAviso();

  const [confirmado, setConfirmado] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);

  const [cpfPix, setCpfPix] = useState('');
  const [erroCpfPix, setErroCpfPix] = useState<string | null>(null);
  const [gerandoPix, setGerandoPix] = useState(false);
  const [pix, setPix] = useState<PixOvertrainingPayResponse | null>(null);
  const [codigoManual, setCodigoManual] = useState(false);

  const [abrindoFatura, setAbrindoFatura] = useState(false);
  const [faturaAberta, setFaturaAberta] = useState(false);
  const [janelaFicou, setJanelaFicou] = useState(false);
  // Só fecha a janela que esta folha abriu: a referência guardada pode ser a de outra cobrança.
  const abriuFaturaRef = useRef(false);

  const ocupadoRef = useRef(false);
  const consultandoRef = useRef(false);
  const aoConfirmarRef = useRef(aoConfirmarPagamento);
  useEffect(() => {
    aoConfirmarRef.current = aoConfirmarPagamento;
  });

  // Confere a situação a cada 4 s e quando o app volta ao primeiro plano (o navegador do cartão ou o app do banco ficam por cima).
  const aguardando = (pix !== null || faturaAberta) && !confirmado;
  useEffect(() => {
    if (!aguardando) return;
    let ativo = true;
    const verificar = () => {
      // Uma consulta por vez: na troca de versão da API o pedido repete por até 2 min e o intervalo de 4 s empilharia outras.
      if (consultandoRef.current) return;
      consultandoRef.current = true;
      consultarSituacaoCobrancaAluno(cobranca.id)
        .then((res) => {
          if (!ativo) return;
          if (res.situacao === 'PAGA') {
            if (abriuFaturaRef.current) {
              abriuFaturaRef.current = false;
              fecharPagamento().then((fechou) => setJanelaFicou(!fechou)).catch(() => setJanelaFicou(true));
            }
            setConfirmado(true);
            aoConfirmarRef.current();
          }
        })
        .catch(() => {
          // Falha pontual de rede: tenta de novo no próximo ciclo.
        })
        .finally(() => { consultandoRef.current = false; });
    };
    const id = setInterval(verificar, INTERVALO_POLLING_MS);
    let removerRetorno: () => void;
    if (Platform.OS === 'web') {
      const aoVoltar = () => {
        if (document.visibilityState === 'visible') verificar();
      };
      document.addEventListener('visibilitychange', aoVoltar);
      removerRetorno = () => document.removeEventListener('visibilitychange', aoVoltar);
    } else {
      const assinatura = AppState.addEventListener('change', (estado) => {
        if (estado === 'active') verificar();
      });
      removerRetorno = () => assinatura.remove();
    }
    return () => {
      ativo = false;
      clearInterval(id);
      removerRetorno();
    };
  }, [aguardando, cobranca.id]);

  const selo = seloDaCobrancaDoAluno(cobranca);
  const referencia = referenciaDaCobranca(cobranca);
  const valorFormatado = centavosParaTela(cobranca.valorCentavos);
  const vencimentoFormatado = dataParaTela(cobranca.vencimento);

  const gerarPix = () => {
    if (ocupadoRef.current) return;
    setErroGeral(null);
    if (!cpfPagadorCadastrado) {
      const erro = erroCpfPagador(cpfPix);
      setErroCpfPix(erro);
      if (erro) return;
    }
    ocupadoRef.current = true;
    setGerandoPix(true);
    setCodigoManual(false);
    gerarPixOvertrainingPay(cobranca.id, cpfPagadorCadastrado ? undefined : somenteDigitos(cpfPix))
      .then((res) => {
        setPix(res);
      })
      .catch((erro: unknown) => {
        setErroGeral(textoDoErro(erro));
      })
      .finally(() => {
        ocupadoRef.current = false;
        setGerandoPix(false);
      });
  };

  const copiarPix = () => {
    if (!pix?.codigoCopiaECola) return;
    Clipboard.setStringAsync(pix.codigoCopiaECola).then(
      (ok) => {
        if (ok === false) {
          setCodigoManual(true);
          avisar('Não foi possível copiar sozinho. Selecione o código abaixo e copie à mão.', 'neutro');
        } else {
          avisar('Código Pix copiado. Cole no app do seu banco em Pix copia e cola.', 'sucesso');
        }
      },
      () => {
        setCodigoManual(true);
        avisar('Não foi possível copiar sozinho. Selecione o código abaixo e copie à mão.', 'neutro');
      },
    );
  };

  // Na web a aba abre dentro do clique (antes de qualquer await): `abrirPagamentoComAviso` cuida disso.
  const pagarComCartao = () => {
    if (ocupadoRef.current) return;
    setErroGeral(null);
    // Sem CPF cadastrado, pede aqui também (o campo fica acima); com o Pix já gerado o CPF já foi dado.
    const precisaDoCpf = !cpfPagadorCadastrado && !pix;
    if (precisaDoCpf) {
      const erro = erroCpfPagador(cpfPix);
      setErroCpfPix(erro);
      if (erro) return;
    }
    ocupadoRef.current = true;
    setAbrindoFatura(true);
    const jaAberta = faturaAberta;
    // A conferência começa com o link na mão: no iOS a espera de abrir só termina quando a pessoa fecha o navegador.
    const buscar = () => faturaOvertrainingPay(cobranca.id, precisaDoCpf ? somenteDigitos(cpfPix) : undefined)
      .then((res) => {
        abriuFaturaRef.current = true;
        setFaturaAberta(true);
        return res;
      });
    abrirPagamentoComAviso(buscar, avisar, 'Pagar com cartão', true)
      .then((aberta) => {
        setFaturaAberta(jaAberta || aberta);
      })
      .catch((erro: unknown) => {
        setFaturaAberta(jaAberta);
        setErroGeral(textoDoErro(erro));
      })
      .finally(() => {
        ocupadoRef.current = false;
        setAbrindoFatura(false);
      });
  };

  const qrUri = dataUriQrCodeBase64(pix?.qrCodeBase64);

  return (
    <View style={estilos.conteudo}>
      <View style={[estilos.resumo, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
        <View style={estilos.linhaTopo}>
          <Texto variante="bloco" style={estilos.flexTexto}>{referencia}</Texto>
          <Selo texto={selo.rotulo} tipo={selo.tom} Icone={ICONE_DO_SELO[selo.tom]} />
        </View>
        <Texto variante="titulo" numerico>{valorFormatado}</Texto>
        <Texto variante="suave" numerico>
          {cobranca.vencida ? `Venceu em ${vencimentoFormatado}` : `Vence em ${vencimentoFormatado}`}
        </Texto>
      </View>

      {erroGeral ? <Alerta tom="perigo" texto={erroGeral} /> : null}

      {confirmado ? (
        <View style={[estilos.confirmado, { borderColor: cores.sucesso, backgroundColor: cores.sucessoSuave }]}>
          <CheckCircle2 size={28} color={cores.sucesso} strokeWidth={2.2} />
          <Texto variante="bloco" cor={cores.sucesso}>Pagamento confirmado!</Texto>
          <Texto>
            Recebemos a confirmação desta cobrança. O seu plano já foi atualizado.
          </Texto>
          {janelaFicou ? <Texto role="status">Pagamento confirmado, pode fechar a janela.</Texto> : null}
          <Botao rotulo="Fechar" tipo="primario" cheio aoTocar={aoFechar} />
        </View>
      ) : (
        <>
          <View style={estilos.bloco}>
            <Texto variante="secao">Pix na hora</Texto>
            {!pix ? (
              <>
                {!cpfPagadorCadastrado ? (
                  <Campo
                    rotulo="CPF do pagador"
                    valor={cpfPix}
                    aoMudar={(t) => {
                      setCpfPix(mascaraCpf(t));
                      setErroCpfPix(null);
                    }}
                    erro={erroCpfPix}
                    ajuda="Pedido uma única vez para emitir a cobrança Pix com segurança."
                    placeholder="000.000.000-00"
                    keyboardType="number-pad"
                    numerico
                  />
                ) : null}
                <ListaComIcones itens={[
                  { icone: Zap, texto: 'O QR Code Pix é gerado na hora.' },
                  { icone: CheckCircle2, texto: 'A confirmação acontece automaticamente em poucos segundos.' },
                ]} />
                <Botao
                  rotulo="Gerar QR Code Pix"
                  Icone={QrCode}
                  tipo="primario"
                  cheio
                  carregando={gerandoPix}
                  aoTocar={gerarPix}
                />
              </>
            ) : (
              <View style={estilos.pixBox}>
                <View style={[estilos.qrQuadro, { borderColor: cores.divisor }]}>
                  {qrUri ? (
                    <Image
                      source={{ uri: qrUri }}
                      style={estilos.qrImagem}
                      accessibilityLabel="QR Code Pix para pagamento"
                      resizeMode="contain"
                    />
                  ) : (
                    <CodigoQr conteudo={pix.codigoCopiaECola} tamanho={200} descricao="QR Code Pix para pagamento" />
                  )}
                </View>
                {pix.expiraEm ? (
                  <Texto variante="pequeno" numerico>
                    Válido até {dataHoraParaTela(pix.expiraEm)}
                  </Texto>
                ) : null}
                <Botao
                  rotulo="Copiar código Pix copia e cola"
                  Icone={Copy}
                  tipo="primario"
                  cheio
                  aoTocar={copiarPix}
                />
                <Texto style={estilos.centralizado}>
                  Aguardando pagamento... A tela atualiza sozinha assim que o banco confirmar.
                </Texto>
                {codigoManual ? (
                  <View style={[estilos.codigoCaixa, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
                    <Texto variante="rotulo">Código Pix copia e cola</Texto>
                    <Texto selectable>{pix.codigoCopiaECola}</Texto>
                  </View>
                ) : null}
              </View>
            )}
          </View>

          <View style={[estilos.bloco, estilos.cartao, { borderTopColor: cores.divisor }]}>
            <Texto variante="secao">Cartão de crédito</Texto>
            <ListaComIcones itens={[
              { icone: Lock, texto: 'Com cartão, você paga na página segura do Asaas, que abre por cima do app.' },
              { icone: ShieldCheck, texto: 'O app não recebe nem guarda os dados do cartão.' },
            ]} />
            <Botao
              rotulo="Pagar com cartão"
              Icone={CreditCard}
              tipo="secundario"
              cheio
              carregando={abrindoFatura}
              aoTocar={pagarComCartao}
            />
            {faturaAberta ? (
              <Texto style={estilos.centralizado}>
                Conferindo o pagamento. Se você fechou sem pagar, a cobrança continua em aberto.
              </Texto>
            ) : null}
          </View>
        </>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  conteudo: { gap: espaco(2) },
  resumo: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.5) },
  linhaTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  flexTexto: { flexShrink: 1 },
  bloco: { gap: espaco(1.5) },
  cartao: { borderTopWidth: 1, paddingTop: espaco(2) },
  pixBox: { alignItems: 'center', gap: espaco(1.5) },
  qrQuadro: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), backgroundColor: '#FFFFFF' },
  qrImagem: { width: 200, height: 200 },
  centralizado: { textAlign: 'center' },
  codigoCaixa: { width: '100%', borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.5) },
  confirmado: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1), alignItems: 'center' },
});
