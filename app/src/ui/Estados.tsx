import { CircleAlert, CircleCheck, Inbox, Info, Lock, PowerOff, TriangleAlert, type LucideIcon } from 'lucide-react-native';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { ErroApi } from '../api/cliente';
import { ehFinanceiroDesligado, TEXTO_RECURSO_DESATIVADO } from '../dominio/financeiroDesligado';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO, tingido } from '../tema/tokens';
import { Botao } from './Botao';
import { type ItemComIcone, LARGURA_DO_ITEM, ListaComIcones } from './ListaComIcones';
import { Texto } from './Texto';

export function Carregando({ texto }: { texto?: string }) {
  const { cores } = useTema();
  return (
    <View style={estilos.centro} accessibilityLabel={texto ?? 'Carregando'}>
      <ActivityIndicator color={cores.textoSuave} />
      {texto ? <Texto variante="suave">{texto}</Texto> : null}
    </View>
  );
}

/**
 * Estado vazio, a peça única (22/12, `docs/design-e-front.md` 4.20): um bloco centralizado de até 640 px, na altura do
 * conteúdo, com ícone, título, frase, lista com ícones (sempre em 1 coluna) e botão, um embaixo do outro no mesmo eixo.
 */
export function Vazio({ titulo, texto, Icone = Inbox, itens, rotuloDosItens, acao, nivel }: {
  titulo?: string;
  texto?: string;
  Icone?: LucideIcon;
  /** Até umas quatro ideias curtas; o ícone âmbar (`tom: 'aviso'`) é o que falta antes de agir. */
  itens?: readonly ItemComIcone[];
  rotuloDosItens?: string;
  /** Neutro por padrão; `tipo: 'acao'` no que cria algo. `motivo` só aparece com `desabilitado`. */
  acao?: Pick<ComponentProps<typeof Botao>, 'rotulo' | 'aoTocar' | 'tipo' | 'Icone' | 'desabilitado' | 'motivo'>;
  /** Nível do título quando o estado é a tela inteira (`1` = o h1 da tela). */
  nivel?: 1 | 2 | 3;
}) {
  const { cores } = useTema();
  return (
    <View testID="estado-vazio" style={[estilos.centro, estilos.bloco]}>
      <Icone size={32} color={cores.textoSuave} aria-hidden />
      {titulo ? <Texto variante="subtitulo" nivel={nivel} style={estilos.textoCentro}>{titulo}</Texto> : null}
      {texto ? <Texto variante="suave" style={estilos.textoCentro}>{texto}</Texto> : null}
      {itens?.length ? <View style={estilos.itensDoVazio}><ListaComIcones titulo={rotuloDosItens} itens={itens} compacta /></View> : null}
      {acao ? <Botao tipo="secundario" {...acao} style={estilos.acaoNoCentro} /> : null}
    </View>
  );
}

/** Tela que o perfil não pode abrir: título (o h1 da tela), explicação e uma saída, em vez de uma linha solta. */
export function SemPermissao({ acao }: { acao?: { rotulo: string; aoTocar: () => void } }) {
  return (
    <Vazio
      Icone={Lock}
      nivel={1}
      titulo="Sem acesso a esta tela"
      texto="Seu perfil não tem permissão para abrir esta tela. Peça a um administrador da consultoria."
      acao={acao}
    />
  );
}

/**
 * Tela de um módulo desligado nesta instalação (`dominio/permissoes.moduloDesligadoDaTela`): não é falta de permissão,
 * então o texto não manda pedir a ninguém. Título é o h1 da tela.
 */
export function ModuloDesligado({ titulo, texto, acao }: { titulo: string; texto: string; acao?: { rotulo: string; aoTocar: () => void } }) {
  return <Vazio Icone={PowerOff} nivel={1} titulo={titulo} texto={texto} acao={acao} />;
}

/**
 * Faixa no topo de um formulário bloqueado (atualização que ainda não liberou, plano publicado): diz o porquê antes
 * dos campos apagados, com uma ação quando houver.
 */
export function Bloqueado({ titulo, texto, Icone = Lock, acao, children }: {
  titulo: string;
  texto?: string;
  Icone?: LucideIcon;
  acao?: ReactNode;
  children?: ReactNode;
}) {
  const { cores } = useTema();
  return (
    <View accessibilityRole="summary" style={[estilos.faixa, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
      <Icone size={20} color={cores.textoSuave} aria-hidden />
      <View style={estilos.faixaTextos}>
        <Texto variante="subtitulo">{titulo}</Texto>
        {texto ? <Texto variante="suave">{texto}</Texto> : null}
        {children}
        {acao ? <View style={estilos.faixaAcao}>{acao}</View> : null}
      </View>
    </View>
  );
}

/** Linha pequena com ícone para um total ou lista com valores faltando ("Há itens sem valor informado"). O "—" fica. */
export function Incompleto({ texto = 'Há itens sem valor informado.' }: { texto?: string }) {
  const { cores, fatorTexto } = useTema();
  // O ícone fica no início da primeira linha, não no meio do bloco: com o texto em várias linhas, centralizar o descia.
  // Altura da linha do `pequeno` (18, escalada pelo tamanho de texto) menos os 14 do ícone, dividido ao meio.
  const descida = Math.max(0, Math.round((18 * fatorTexto - 14) / 2));
  return (
    <View style={estilos.incompleto}>
      <View style={{ paddingTop: descida }}><Info size={14} color={cores.textoSuave} aria-hidden /></View>
      <Texto variante="pequeno" style={estilos.textoIncompleto}>{texto}</Texto>
    </View>
  );
}

/** Frase padrão do HTTP em inglês (erro que não passou pelo tratador da API, como um id fora do formato). */
const PADRAO_EM_INGLES = /^(bad request|not found|forbidden|unauthorized|internal server error|method not allowed|service unavailable)\.?$/i;

/** Texto em português quando a API devolveu só a frase padrão do HTTP; senão o texto recebido. */
export function textoSemIngles(texto: string, erro?: unknown): string {
  if (!PADRAO_EM_INGLES.test(texto.trim())) return texto;
  const status = erro instanceof ErroApi ? erro.status : 0;
  if (status === 403) return 'Seu perfil não permite esta ação.';
  if (status >= 500) return 'O servidor não respondeu como devia. Tente de novo em instantes.';
  return 'Não encontramos o que você procura. Confira o endereço ou volte à lista.';
}

/** Tentar de novo só ajuda quando o problema pode passar: sem conexão, servidor fora, tempo esgotado ou limite. */
export function valeTentarDeNovo(erro: unknown): boolean {
  if (!(erro instanceof ErroApi)) return true;
  return erro.status === 0 || erro.status === 408 || erro.status === 429 || erro.status >= 500;
}

export type TomDoAlerta = 'perigo' | 'atencao' | 'sucesso';

/** Ícone de cada tom: a cor nunca fala sozinha (o texto diz o que houve e o ícone, o tipo). */
const ICONE_DO_ALERTA: Record<TomDoAlerta, LucideIcon> = { perigo: CircleAlert, atencao: TriangleAlert, sucesso: CircleCheck };

/**
 * Caixa de aviso: fundo claro e borda na cor do tom, texto na mesma cor (pedido do Gustavo em 30/10: "pode usar nos avisos
 * de atenção"). `perigo` é erro (região de alerta para o leitor de tela), `atencao` é o que pede cuidado mas não impede
 * (aluno ocupado, avisos da validação, prévia) e `sucesso` confirma. A cor diz o tipo, com o ícone do tom ao lado; o texto
 * sempre diz o que houve. O fundo é opaco (`tingido`, o mesmo do `Selo` com ícone): o contraste do texto não depende de
 * onde a caixa está (fundo da tela, cartão ou faixa), conferido em `ui/contrasteDasPecas.test.ts`.
 */
export function Alerta({ tom, titulo, texto, children }: { tom: TomDoAlerta; titulo?: string; texto?: string; children?: ReactNode }) {
  const { cores } = useTema();
  const cor = cores[tom];
  const Icone = ICONE_DO_ALERTA[tom];
  return (
    <View
      accessibilityRole={tom === 'perigo' ? 'alert' : 'summary'}
      style={[estilos.erro, { borderColor: cor, backgroundColor: tingido(cor, cores.superficie) }]}>
      <View style={estilos.iconeDoAlerta}><Icone size={18} color={cor} strokeWidth={2.25} aria-hidden /></View>
      <View style={estilos.textosDoAlerta}>
        {titulo ? <Texto variante="subtitulo" cor={cor}>{titulo}</Texto> : null}
        {texto ? <Texto cor={cor}>{texto}</Texto> : null}
        {children}
      </View>
    </View>
  );
}

/**
 * Erro na própria tela, com o texto da API e, se der, um "tentar de novo" (só quando repetir pode resolver: nunca para
 * 400, 403, 404 ou 409). Frase padrão do HTTP em inglês ("Bad Request") vira português.
 */
/**
 * Erro com o texto da API. `tentarDeNovo` só aparece quando o problema pode passar; `acao` é a saída da tela (o "Voltar à
 * lista" de um endereço que não existe), para a pessoa não ficar sem caminho.
 */
export function MensagemErro({ texto, tentarDeNovo, erro, acao }: {
  texto: string; tentarDeNovo?: () => void; erro?: unknown; acao?: { rotulo: string; aoTocar: () => void };
}) {
  // Financeiro ou recebimento online desligado na plataforma: não é falha (nem alerta, nem "Tentar de novo"), é "Recurso desativado".
  if (ehFinanceiroDesligado(erro)) return <Bloqueado Icone={PowerOff} titulo={TEXTO_RECURSO_DESATIVADO} texto="Este recurso não está ativo no momento." />;
  const tentar = !!tentarDeNovo && valeTentarDeNovo(erro);
  return (
    <Alerta tom="perigo" texto={textoSemIngles(texto, erro)}>
      {tentar || acao ? (
        <View style={estilos.acoesDoErro}>
          {tentar ? <Botao rotulo="Tentar de novo" tipo="secundario" aoTocar={tentarDeNovo} /> : null}
          {acao ? <Botao rotulo={acao.rotulo} tipo="secundario" aoTocar={acao.aoTocar} /> : null}
        </View>
      ) : null}
    </Alerta>
  );
}

/** Largura máxima do bloco do estado vazio (com o respiro de dentro). */
const LARGURA_DO_VAZIO = 640;

const estilos = StyleSheet.create({
  centro: { alignItems: 'center', justifyContent: 'center', gap: espaco(1.5), padding: espaco(4) },
  // Respiro em pé menor que o dos lados: o cartão em volta já tem o dele, e o bloco alto deixava os lados vazios em tela baixa.
  bloco: { width: '100%', maxWidth: LARGURA_DO_VAZIO, alignSelf: 'center', paddingHorizontal: espaco(3), paddingVertical: espaco(2) },
  textoCentro: { textAlign: 'center' },
  // Na web a lista tem a largura do texto e fica no eixo do bloco; no celular nativo o `flex` do item pede largura definida.
  itensDoVazio: { alignSelf: 'center', maxWidth: LARGURA_DO_ITEM, marginTop: espaco(0.5), ...(Platform.OS === 'web' ? null : { width: '100%' }) },
  // O Botao se alinha à esquerda por padrão; no estado centrado ele acompanha o título e o texto.
  acaoNoCentro: { alignSelf: 'center', marginTop: espaco(1) },
  erro: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1.25) },
  // O ícone acompanha a primeira linha do texto (21 px do corpo, 22 do subtítulo).
  iconeDoAlerta: { paddingTop: 2, flexShrink: 0 },
  textosDoAlerta: { flex: 1, minWidth: 0, gap: espaco(1) },
  faixa: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
  faixaTextos: { flex: 1, gap: espaco(0.5) },
  faixaAcao: { marginTop: espaco(1) },
  acoesDoErro: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  incompleto: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.5) },
  textoIncompleto: { flexShrink: 1 },
});
