import * as Clipboard from 'expo-clipboard';
import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState, type Ref } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { codigoApi, erroDeConexao } from '../../ui/erros';
import { centavosDaTela, centavosParaTela, mascaraDeMoeda } from '../../dominio/formatos';

/**
 * Põe o texto na área de transferência e diz se deu certo. Na web o `setStringAsync` não rejeita quando o navegador recusa:
 * resolve `false` (a cópia antiga também falhou); no celular ele rejeita. Os dois viram `false`, e quem chama mostra o texto
 * para copiar à mão (nunca "copiado").
 */
export const copiarTexto = (texto: string): Promise<boolean> => Clipboard.setStringAsync(texto).then((ok) => ok !== false, () => false);

/** 409 `CONFLITO_EDICAO`: outra pessoa (ou outra aba) mexeu no registro; a tela avisa e recarrega, como nas outras telas. */
export const ehConflito = (erro: unknown): boolean => codigoApi(erro) === 'CONFLITO_EDICAO';

/** Rede caiu ou o proxy respondeu no lugar da API (5xx sem `codigo`): o pedido pode ter sido feito. O resto é recusa: nada mudou. */
export const semResposta = (e: unknown): boolean => !(e instanceof ErroApi) || erroDeConexao(e) || (e.status >= 500 && codigoApi(e) === null);

/**
 * Confirmar desabilita o botão que tinha o foco: na web, o foco vai para a resposta (o `ref` devolvido), depois
 * (`setTimeout`) que a trava de foco de uma confirmação por cima sai.
 */
export function useFocoNaResposta(respondeu: boolean) {
  const destino = useRef<View>(null);
  useEffect(() => {
    if (!respondeu || Platform.OS !== 'web') return;
    const espera = setTimeout(() => destino.current?.focus(), 0);
    return () => clearTimeout(espera);
  }, [respondeu]);
  return destino;
}

/**
 * Envio que a API repete sem gravar outra vez (`pedidoId`): o toque duplo manda um só e, sem resposta, o corpo fica guardado em
 * `semRetorno` para reenviar o MESMO. O `aoRecusar` do `enviar` trata a recusa e devolve o texto que fica na folha (nulo = já mostrou).
 */
export function useEnvioRepetivel<C, R>(mandar: (corpo: C) => Promise<R>) {
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  const [semRetorno, setSemRetorno] = useState<C | null>(null);
  const [feita, setFeita] = useState<R | null>(null);
  // O segundo toque chega antes de a tela redesenhar: sem a trava sairiam dois pedidos.
  const ocupado = useRef(false);
  const destinoDoFoco = useFocoNaResposta(!enviando && (!!feita || !!semRetorno || !!recusa));
  const enviar = (corpo: C, aoRecusar: (erro: unknown) => string | null) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setEnviando(true);
    setRecusa(null);
    mandar(corpo).then(setFeita, (e: unknown) => {
      if (semResposta(e)) return setSemRetorno(corpo);
      setSemRetorno(null);
      setRecusa(aoRecusar(e));
    }).finally(() => { ocupado.current = false; setEnviando(false); });
  };
  return { enviar, enviando, recusa, limparRecusa: () => setRecusa(null), semRetorno, feita, destinoDoFoco };
}

/** `A cobrança foi alterada` → o aviso padrão do conflito. */
export const avisoDeConflito = (sujeito: string): string => `${sujeito} em outro lugar. Recarregamos para você conferir.`;

/**
 * A ação principal da aba (Nova cobrança avulsa, Novo lançamento) na linha da busca: vai no `depois` da `BarraDeFiltros`,
 * então fica na mesma base de "Buscar" e "Filtros" e a ordem de leitura e de Tab é busca, Filtros, ação (25/11). No PC
 * encosta à direita; no celular (abaixo do menu lateral) desce para a linha de baixo, na largura toda. Um lugar só na
 * árvore: cruzar os 768 px muda só o estilo, sem remontar a barra.
 */
export function AcaoDaBusca({ rotulo, Icone, aoTocar }: { rotulo: string; Icone?: LucideIcon; aoTocar: () => void }) {
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  return (
    <View style={celular ? estilos.acaoNoCelular : estilos.acaoNoPc}>
      <Botao rotulo={rotulo} Icone={Icone} aoTocar={aoTocar} cheio={celular} />
    </View>
  );
}

const estilos = StyleSheet.create({
  acaoNoPc: { marginLeft: 'auto' },
  acaoNoCelular: { flexBasis: '100%' },
});

/**
 * Valor em reais digitado como texto ("150", "150,50", "1.234,50"). O texto fica com a tela; quem usa converte com
 * `centavosDaTela` (nulo = vazio ou inválido). Plano, contratação e lançamento; valor de cobrança só nas duas exceções
 * da regra "o valor é do servidor": a saída `OUTRO` e a cobrança avulsa (D5, valor de cada parcela).
 * `mascara`: formata enquanto digita (`mascaraDeMoeda`, "R$ 1.000,00"), e o rótulo não repete o "R$". Sem ela, o
 * texto fica como a pessoa digitou.
 */
export function CampoMoeda({ ref, rotulo, texto, aoMudar, erro, ajuda, mascara, corDoTexto, rotuloOculto, rotuloAcessivel }: {
  /** Para levar o foco ao campo quando ele tem erro. */
  ref?: Ref<TextInput>;
  /** Cor do número digitado (lançamento: verde claro de entrada, vermelho de saída). */
  corDoTexto?: string;
  rotulo: string;
  texto: string;
  aoMudar: (texto: string) => void;
  erro?: string | null;
  ajuda?: string;
  mascara?: boolean;
  /** Na célula de uma tabela: o título da coluna já diz o que é; o leitor de tela ouve o `rotuloAcessivel`. */
  rotuloOculto?: boolean;
  rotuloAcessivel?: string;
}) {
  const invalido = texto.trim() !== '' && centavosDaTela(texto) === null;
  if (mascara) {
    // O texto de quem chama pode vir de `centavosParaCampo` ("123,45"): a tela mostra já no formato da máscara.
    const centavos = centavosDaTela(texto);
    const exibido = centavos === null ? '' : centavosParaTela(centavos);
    // shortcut: a máscara reescreve o texto inteiro e o cursor vai para o fim (editar no meio não é preservado); trocar por seleção controlada se pedirem.
    return (
      <Campo ref={ref} numerico rotulo={rotulo} valor={exibido} aoMudar={(novo) => aoMudar(mascaraDeMoeda(exibido, novo))}
        placeholder="R$ 0,00" keyboardType="number-pad" inputMode="numeric" ajuda={ajuda} erro={erro ?? null} corDoTexto={corDoTexto}
        rotuloOculto={rotuloOculto} rotuloAcessivel={rotuloAcessivel} />
    );
  }
  return (
    <Campo ref={ref} numerico rotulo={rotulo} valor={texto} aoMudar={aoMudar} placeholder="0,00" keyboardType="decimal-pad" inputMode="decimal"
      ajuda={ajuda} erro={erro ?? (invalido ? 'Valor inválido. Use reais, por exemplo 150,00.' : null)} corDoTexto={corDoTexto} />
  );
}

