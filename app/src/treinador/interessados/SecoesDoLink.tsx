import { Copy, ListChecks, RefreshCw } from 'lucide-react-native';
import { type ReactNode, useId } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ResponsavelEquipe } from '../../api/equipeTipos';
import { LIMITES_INSCRICAO } from '../../dominio/inscricoes';
import { MOTIVO_PRECO_SEM_PERGUNTAR_PLANO } from '../../dominio/planosDaInscricao';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { Interruptor } from '../../ui/Campos';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { ContadorDeCaracteres } from '../dieta/ContadorDeCaracteres';
import { InterruptorComMotivo } from '../vitrine/InterruptorComMotivo';

/**
 * Seções das folhas "Configurar" do link de inscrição (o padrão e os secundários, como a Ficha rápida), na ordem do pedido
 * de 07/12: Recebimento, Texto de apresentação e privacidade, Planos e Link. Só desenham: o estado e as gravações ficam
 * em quem abre a folha (`CartaoLinkInscricao`).
 */

export const SEM_RESPONSAVEL = '';
/** Até quantas pessoas a lista do responsável abre sem busca (como a "Novo responsável" da manutenção coletiva). */
const OPCOES_SEM_BUSCA = 8;
const AJUDA_DO_TEXTO = 'Opcional. Aparece na página; com texto, a pessoa marca que leu antes de enviar.';
const MOTIVO_GERAR_NOVO = 'Salve ou desfaça as alterações antes.';

/** Título da seção (caixa alta, nível 3 sob o título da folha) e o fio que a separa da anterior. */
export function SecaoDaFolha({ titulo, primeira, children }: { titulo: string; primeira?: boolean; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.secao, primeira ? null : [estilos.seguinte, { borderTopColor: cores.divisor }]]}>
      <Texto variante="secao" nivel={3}>{titulo}</Texto>
      {children}
    </View>
  );
}

/**
 * "Receber inscrições pelo link" e "Responsável pelas novas". O responsável usa a `EscolhaSuspensa` (rótulo em cima, valor
 * na cor do texto, fundo de campo): a `EscolhaEmFolha` ("Rótulo: valor" com o rótulo suave) parecia desabilitada. Membro
 * gravado que saiu da equipe vira a opção "Membro inativo", para o valor continuar à vista.
 */
export function SecaoRecebimento({ aberta, aoMudarAberta, responsavelId, aoMudarResponsavel, responsaveis, responsavelGravado }: {
  aberta: boolean;
  aoMudarAberta: (v: boolean) => void;
  responsavelId: string;
  aoMudarResponsavel: (id: string) => void;
  responsaveis: readonly ResponsavelEquipe[];
  responsavelGravado: string | null | undefined;
}) {
  const opcoes = [{ valor: SEM_RESPONSAVEL, rotulo: 'Sem responsável' }, ...responsaveis.map((r) => ({ valor: r.id, rotulo: r.nome }))];
  if (responsavelGravado && !opcoes.some((o) => o.valor === responsavelGravado)) opcoes.push({ valor: responsavelGravado, rotulo: 'Membro inativo' });
  return (
    <SecaoDaFolha titulo="Recebimento" primeira>
      <Interruptor rotulo="Receber inscrições pelo link" valor={aberta} aoMudar={aoMudarAberta}
        ajuda="Desligado, o link mostra que a inscrição está encerrada." />
      <EscolhaSuspensa rotulo="Responsável pelas novas" titulo="Responsável padrão" valor={responsavelId} opcoes={opcoes}
        aoMudar={aoMudarResponsavel} semBusca={opcoes.length <= OPCOES_SEM_BUSCA} rotuloDaBusca="Buscar pessoa" textoVazio="Ninguém com esse nome." />
    </SecaoDaFolha>
  );
}

/** Texto de apresentação: a caixa cresce com o texto (até 14 linhas, depois rola) e o contador fica sob ela, à direita. */
export function SecaoTexto({ texto, aoMudar }: { texto: string; aoMudar: (t: string) => void }) {
  const id = `ajuda-texto-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <SecaoDaFolha titulo="Texto de apresentação e privacidade">
      {/* O título da seção é o rótulo visível; o nome acessível começa por ele (WCAG 2.5.3). */}
      <CampoQueCresce rotulo="Texto de apresentação e privacidade (opcional)" rotuloOculto valor={texto} aoMudar={aoMudar}
        linhas={4} maximoDeLinhas={14} maxLength={LIMITES_INSCRICAO.texto} ajudaForaDoCampo={{ id, texto: AJUDA_DO_TEXTO }} />
      <View style={estilos.pe}>
        <Texto variante="pequeno" nativeID={id} style={estilos.ajuda}>{AJUDA_DO_TEXTO}</Texto>
        <ContadorDeCaracteres usados={texto.length} maximo={LIMITES_INSCRICAO.texto} />
      </View>
    </SecaoDaFolha>
  );
}

/**
 * "Perguntar o plano" e, recuado abaixo dele, "Mostrar o preço dos planos" (D1 de 04/12, `mostraOPreco`: o preço só vale
 * com a pergunta ligada). Com a pergunta desligada o preço fica desabilitado, desligado à vista e com o motivo; o valor
 * gravado dele não muda.
 */
export function SecaoPlanos({ perguntar, aoMudarPerguntar, mostrarPreco, aoMudarPreco }: {
  perguntar: boolean;
  aoMudarPerguntar: (v: boolean) => void;
  mostrarPreco: boolean;
  aoMudarPreco: (v: boolean) => void;
}) {
  return (
    <SecaoDaFolha titulo="Planos">
      <Interruptor rotulo="Perguntar o plano" valor={perguntar} aoMudar={aoMudarPerguntar}
        ajuda="A pessoa escolhe entre os planos do Financeiro marcados para a inscrição." />
      <View style={estilos.recuo} testID="recuo-do-preco">
        <InterruptorComMotivo rotulo="Mostrar o preço dos planos" valor={perguntar && mostrarPreco} aoMudar={aoMudarPreco}
          desabilitado={!perguntar} motivo={MOTIVO_PRECO_SEM_PERGUNTAR_PLANO} ajuda={perguntar ? 'Desligado, só o nome e o período de cada plano.' : undefined} />
      </View>
    </SecaoDaFolha>
  );
}

/**
 * O endereço com "Copiar link", o atalho "Editar perguntas e campos" e, separado por um fio, "Gerar novo link" como ação
 * de perigo (o painel de confirmação é de quem chama).
 */
export function SecaoLink({ link, semLink, aoCopiar, editarPerguntas, gerarNovo }: {
  link: string | null | undefined;
  /** Texto quando o link ainda não existe. */
  semLink: string;
  aoCopiar: () => void;
  editarPerguntas?: { rotuloAcessivel?: string; aoTocar: () => void } | null;
  /** `null` = o link ainda não tem código (nada a trocar). */
  gerarNovo: { desabilitado: boolean; aoTocar: () => void } | null;
}) {
  const { cores } = useTema();
  return (
    <SecaoDaFolha titulo="Link">
      {link ? (
        <View style={estilos.linhaDoLink}>
          <Texto selectable numberOfLines={1} style={estilos.endereco}>{link}</Texto>
          <Botao rotulo="Copiar link" tipo="secundario" Icone={Copy} aoTocar={aoCopiar} />
        </View>
      ) : <Texto variante="suave">{semLink}</Texto>}
      {editarPerguntas ? (
        <View style={estilos.inicio}>
          <Botao rotulo="Editar perguntas e campos" rotuloAcessivel={editarPerguntas.rotuloAcessivel} tipo="secundario" tamanho="pequeno"
            Icone={ListChecks} aoTocar={editarPerguntas.aoTocar} />
        </View>
      ) : null}
      {gerarNovo ? (
        <View style={[estilos.perigo, { borderTopColor: cores.divisor }]}>
          <Texto variante="pequeno" style={estilos.textoDoPerigo}>Gera outro endereço: o link atual para de funcionar.</Texto>
          <Botao rotulo="Gerar novo link" tipo="perigo" Icone={RefreshCw} desabilitado={gerarNovo.desabilitado}
            motivo={MOTIVO_GERAR_NOVO} aoTocar={gerarNovo.aoTocar} />
        </View>
      ) : null}
    </SecaoDaFolha>
  );
}

/** Situação à esquerda das ações do rodapé: o erro ao salvar ou, sem mudança, "Nada mudou" discreto. */
export function statusDaConfiguracao(erro: unknown, mudou: boolean): ReactNode {
  if (erro) return <MensagemErro texto={textoDoErro(erro)} erro={erro} />;
  return mudou ? null : <Texto variante="pequeno" accessibilityLiveRegion="polite">Nada mudou desde o último salvar.</Texto>;
}

const estilos = StyleSheet.create({
  secao: { gap: espaco(1.5) },
  // Fio entre seções; com o `gap` da folha (12) o vão entre grupos passa do dobro do vão dentro deles.
  seguinte: { borderTopWidth: 1, paddingTop: espaco(2) },
  pe: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), marginTop: -espaco(1) },
  ajuda: { flex: 1 },
  recuo: { paddingLeft: espaco(3) },
  linhaDoLink: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1.5) },
  endereco: { flex: 1, minWidth: 200 },
  inicio: { alignItems: 'flex-start' },
  perigo: { borderTopWidth: 1, paddingTop: espaco(1.5), flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  textoDoPerigo: { flex: 1, minWidth: 200 },
});
