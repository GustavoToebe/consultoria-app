import { Image } from 'expo-image';
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useRef, useState, type Ref } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { urlDaApi } from '../api/cliente';
import type { ContaDaEscolha, EscolhaDeConta } from '../api/tipos';
import { inicialDoNome, NOME_DO_PAPEL, rotuloDaConta } from '../dominio/escolhaDeConta';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from './Botao';
import { Cartao } from './Cartao';
import { MensagemErro } from './Estados';
import { textoDoErro } from './erros';
import { LinksDosTermos } from './LinksDosTermos';
import { sobre } from './sobre';
import { TelaPublica } from './TelaPublica';
import { Texto } from './Texto';

type Focavel = { focus?: () => void };

/**
 * "Entrar como" (D4 de `docs/planos/varias-contas-por-email-09-12.md`): a senha ou o código bateu em mais de uma conta do e-mail
 * e a pessoa escolhe com qual entrar. Um cartão por conta (logo ou inicial, consultoria e papel); tocar chama `aoTocar`, que
 * abre a sessão ou leva ao passo seguinte. Quem chama decide o caminho; o que ele rejeitar vira o erro com "Tentar de novo" na
 * mesma conta. O cartão tocado carrega e os outros esperam, sem um segundo pedido.
 */
export function EntrarComo({ escolha, aoTocar, aoVoltar }: {
  escolha: EscolhaDeConta;
  aoTocar: (conta: ContaDaEscolha) => Promise<void>;
  aoVoltar: () => void;
}) {
  const [tocada, setTocada] = useState<string | null>(null);
  const [falha, setFalha] = useState<{ conta: ContaDaEscolha; erro: unknown } | null>(null);
  const trava = useRef(false);
  const primeiro = useRef<Focavel | null>(null);
  // O formulário saiu da tela: o foco vem para a primeira conta (no celular, o teclado desce).
  useEffect(() => {
    primeiro.current?.focus?.();
  }, []);

  const tocar = async (conta: ContaDaEscolha) => {
    if (trava.current) return;
    trava.current = true;
    setTocada(conta.usuarioId);
    setFalha(null);
    try {
      await aoTocar(conta);
    } catch (erro) {
      setFalha({ conta, erro });
    } finally {
      trava.current = false;
      setTocada(null);
    }
  };

  return (
    <TelaPublica comFundo titulo="Entrar como" subtitulo="Este e-mail tem mais de uma conta. Escolha com qual entrar.">
      <Cartao>
        <View style={estilos.lista}>
          {escolha.contas.map((conta, i) => (
            <CartaoDaConta key={conta.usuarioId} ref={i === 0 ? primeiro : undefined} conta={conta}
              carregando={tocada === conta.usuarioId} esperando={tocada !== null && tocada !== conta.usuarioId} aoTocar={() => void tocar(conta)} />
          ))}
        </View>
        {/* Região viva sempre montada: o foco fica no cartão tocado e o leitor de tela anuncia o erro quando ele entra. */}
        <View accessibilityLiveRegion="polite" aria-live="polite">
          {falha ? (
            <MensagemErro texto={textoDoErro(falha.erro)} erro={falha.erro} tentarDeNovo={() => void tocar(falha.conta)} />
          ) : null}
        </View>
      </Cartao>
      <View style={estilos.links}>
        <Botao tipo="fantasma" rotulo="Voltar" aoTocar={aoVoltar} desabilitado={tocada !== null} motivo="Aguarde a conta abrir." />
      </View>
      <LinksDosTermos />
    </TelaPublica>
  );
}

/** Cartão inteiro como o toque (o desenho do `ItemDeLista`, com a logo à esquerda, que o `ItemDeLista` não tem). */
function CartaoDaConta({ conta, carregando, esperando, aoTocar, ref }: {
  conta: ContaDaEscolha; carregando: boolean; esperando: boolean; aoTocar: () => void; ref?: Ref<Focavel | null>;
}) {
  const { cores } = useTema();
  const inativo = carregando || esperando;
  return (
    <Pressable ref={ref as Ref<View>} accessibilityRole="button" accessibilityLabel={rotuloDaConta(conta)}
      accessibilityState={{ disabled: inativo, busy: carregando }} disabled={inativo} onPress={aoTocar}
      style={(estado) => [estilos.conta, {
        backgroundColor: sobre(estado) && !inativo ? cores.sobre : cores.superficie2,
        borderColor: cores.divisor,
        opacity: esperando ? 0.5 : 1,
      }]}>
      <LogoDaConsultoria nome={conta.consultoriaNome} logoUrl={conta.consultoriaLogoUrl} />
      <View style={estilos.textos}>
        <Texto numberOfLines={2} style={estilos.nome}>{conta.consultoriaNome}</Texto>
        <Texto variante="suave">{NOME_DO_PAPEL[conta.papel]}</Texto>
      </View>
      {carregando ? <ActivityIndicator size="small" color={cores.textoSuave} /> : <ChevronRight size={20} color={cores.textoSuave} />}
    </Pressable>
  );
}

/**
 * A logo da consultoria ou a inicial do nome, como o menu faz sem logo; aqui em neutro, porque a cor do tema na entrada é a do
 * produto, não a de cada consultoria. Decorativa: o nome está no cartão. Imagem que não abre cai na inicial.
 */
export function LogoDaConsultoria({ nome, logoUrl, lado = 40 }: { nome: string; logoUrl: string | null; lado?: number }) {
  const { cores } = useTema();
  const [falhou, setFalhou] = useState(false);
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[estilos.logo, { width: lado, height: lado, backgroundColor: cores.superficie3, borderColor: cores.divisor }]}>
      {logoUrl && !falhou ? (
        <Image source={{ uri: urlDaApi(logoUrl) }} style={estilos.imagem} contentFit="contain" onError={() => setFalhou(true)} />
      ) : (
        <Texto style={[estilos.inicial, { color: cores.texto }, lado > 40 ? { fontSize: 32, lineHeight: 40 } : null]}>{inicialDoNome(nome)}</Texto>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(1) },
  links: { alignItems: 'center' },
  // Os números do `ItemDeLista`: alvo de 44 + 8, raio do cartão, recuo de 12.
  conta: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE + espaco(1), borderWidth: 1, borderRadius: RAIO,
    paddingVertical: espaco(1.25), paddingHorizontal: espaco(1.5),
  },
  logo: { borderRadius: RAIO, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  imagem: { width: '100%', height: '100%' },
  inicial: { fontFamily: fontes.negrito, fontSize: 18 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  nome: { fontFamily: fontes.semi },
});
