import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { salvarEmSequencia, textoDoResultado, type ResultadoDaSecao, type SecaoDoSalvar } from '../../dominio/recebimento';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { MensagemErro } from '../../ui/Estados';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { RodapeDeAcoes } from '../../ui/LinhaDeAcoes';
import { useRegistroDoRodapeFixo } from '../../ui/rodapeFixoDaPagina';
import { Texto } from '../../ui/Texto';

/** As seções que o "Salvar" da tela envia, nesta ordem (as formas primeiro: o interruptor da InfinitePay mora nelas). */
export type IdDaSecao = 'formas' | 'infinitepay' | 'kiwify';
const ORDEM: readonly IdDaSecao[] = ['formas', 'infinitepay', 'kiwify'];

interface Secao {
  rotulo: string;
  validar: (focar: boolean) => boolean;
  salvar: () => Promise<ResultadoDaSecao>;
  descartar: () => void;
}

/** A parte estável (nasce uma vez): as seções registram e marcam por aqui sem reagir a cada mudança de `alteradas`. */
interface ValorDoSalvar {
  secoes: RefObject<Map<IdDaSecao, Secao>>;
  registrar: (id: IdDaSecao, secao: Secao | null) => void;
  marcar: (id: IdDaSecao, mudou: boolean) => void;
}

const Contexto = createContext<ValorDoSalvar | null>(null);
// Em contexto à parte: se morasse junto da API, cada marcação trocaria o valor dela e as seções se desregistrariam em laço.
const ContextoDasAlteradas = createContext<ReadonlySet<IdDaSecao>>(new Set());

/**
 * O "Salvar" único da aba Recebimento (pedido do Gustavo, 28/11). Cada seção (formas, InfinitePay, Kiwify) continua dona dos
 * seus campos, da validação, dos erros por campo e do 409 (`useSecaoDoSalvar`); aqui só fica quem mudou, para o rodapé
 * aparecer, e as funções de cada uma, guardadas num ref (registrar não pinta a tela; só o "mudou" é estado). A guarda de saída
 * é uma só, da tela inteira.
 */
export function ProvedorDoSalvar({ children }: { children: ReactNode }) {
  const secoes = useRef(new Map<IdDaSecao, Secao>());
  const [alteradas, setAlteradas] = useState<ReadonlySet<IdDaSecao>>(() => new Set());
  const [valor] = useState<ValorDoSalvar>(() => ({
    secoes,
    registrar: (id, secao) => {
      if (secao) secoes.current.set(id, secao);
      else secoes.current.delete(id);
    },
    marcar: (id, mudou) => setAlteradas((atual) => {
      if (atual.has(id) === mudou) return atual;
      const nova = new Set(atual);
      if (mudou) nova.add(id);
      else nova.delete(id);
      return nova;
    }),
  }));
  useGuardaDeSaida(alteradas.size > 0);
  return (
    <Contexto.Provider value={valor}>
      <ContextoDasAlteradas.Provider value={alteradas}>{children}</ContextoDasAlteradas.Provider>
    </Contexto.Provider>
  );
}

/**
 * A seção entra no "Salvar" da tela: as funções são relidas a cada pintura (o ref guarda sempre as de agora) e o `mudou` vai ao
 * estado só quando muda. Ao sair da tela, a seção sai do salvar.
 */
export function useSecaoDoSalvar(id: IdDaSecao, secao: Secao & { mudou: boolean }) {
  const ctx = useContext(Contexto);
  const { mudou, ...funcoes } = secao;
  useEffect(() => {
    ctx?.registrar(id, funcoes);
  });
  useEffect(() => {
    ctx?.marcar(id, mudou);
  }, [ctx, id, mudou]);
  useEffect(() => () => {
    ctx?.registrar(id, null);
    ctx?.marcar(id, false);
  }, [ctx, id]);
}

/** A seção tem alteração não salva? (as integrações recolhíveis do celular ficam abertas enquanto tiverem). */
export function useSecaoAlterada(id: IdDaSecao): boolean {
  return useContext(ContextoDasAlteradas).has(id);
}

/** `position: sticky` existe no react-native-web, mas não no tipo do React Native (o mesmo da Comunidade). */
const GRUDADO_EMBAIXO = (Platform.OS === 'web' ? { position: 'sticky', bottom: 0, zIndex: 2 } : {}) as unknown as ViewStyle;

/**
 * Rodapé fixo da aba (P1 da 4.6, como a barra do Início em edição): só aparece com alguma alteração, em qualquer forma.
 * "Alterações não salvas" (região viva) · Descartar · Salvar. Salvar confere todas as seções, envia as alteradas em sequência,
 * cada uma pelo seu endpoint, e diz o resultado por forma: o que salvou fica salvo. Na web gruda no pé da janela enquanto a aba
 * está à vista; no celular fica no fim do conteúdo (a rota não tem o rodapé de fora da rolagem).
 */
export function RodapeDoRecebimento() {
  const ctx = useContext(Contexto);
  const alteradas = useContext(ContextoDasAlteradas);
  const { cores, bordas } = useTema();
  const { avisar } = useAviso();
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const { ref, onLayout } = useRegistroDoRodapeFixo();
  const status = useRef<View>(null);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);
  const [descartadas, setDescartadas] = useState(false);
  useEffect(() => {
    if (!descartadas) return;
    const t = setTimeout(() => setDescartadas(false), 4000);
    return () => clearTimeout(t);
  }, [descartadas]);
  if (!ctx) return null;
  const mudou = alteradas.size > 0;
  if (!mudou && !resultado && !descartadas) return null;

  // A lista é tirada no clique: as seções que salvam nascem de novo (chave = versão) no meio do laço.
  const lista = (): (SecaoDoSalvar & { descartar: () => void })[] => ORDEM.filter((id) => alteradas.has(id)).flatMap((id) => {
    const s = ctx.secoes.current.get(id);
    return s ? [{ id, ...s }] : [];
  });

  const salvar = () => {
    if (enviando) return;
    const alvo = lista();
    setEnviando(true);
    setResultado(null);
    setDescartadas(false);
    void salvarEmSequencia(alvo).then((r) => {
      setEnviando(false);
      const texto = textoDoResultado(r);
      setResultado(texto);
      if (!texto) avisar('Alterações salvas.', 'sucesso');
    });
  };

  const descartar = () => {
    for (const s of lista()) s.descartar();
    setResultado(null);
    setDescartadas(true);
    // Os botões somem: o foco vai ao texto do rodapé, que diz o que aconteceu.
    requestAnimationFrame(() => status.current?.focus());
  };

  const textoDoStatus = mudou ? 'Alterações não salvas' : descartadas ? 'Alterações descartadas.' : 'Nada pendente.';
  return (
    <View ref={ref} onLayout={onLayout}
      style={[estilos.barra, GRUDADO_EMBAIXO, { backgroundColor: cores.superficie, borderColor: cores.divisor, borderWidth: bordas.bloco, paddingBottom: espaco(1.5) + bottom }]}>
      {resultado ? <MensagemErro texto={resultado} /> : null}
      <RodapeDeAcoes empilhar={width < LARGURA_MENU_LATERAL} status={(
        <View ref={status} tabIndex={-1} role="status" aria-live="polite" style={estilos.status}>
          <Texto variante="suave" cor={mudou ? cores.texto : undefined}>{textoDoStatus}</Texto>
        </View>
      )}>
        {mudou ? (
          <>
            <Botao rotulo="Descartar" rotuloAcessivel="Descartar alterações do recebimento" tipo="secundario" desabilitado={enviando}
              motivo="Aguarde o salvar terminar." aoTocar={descartar} />
            <Botao rotulo="Salvar" rotuloAcessivel="Salvar alterações do recebimento" carregando={enviando} aoTocar={salvar} />
          </>
        ) : null}
      </RodapeDeAcoes>
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { paddingTop: espaco(1.5), paddingHorizontal: espaco(2), gap: espaco(1), borderRadius: RAIO },
  status: { minHeight: 44, justifyContent: 'center' },
});
