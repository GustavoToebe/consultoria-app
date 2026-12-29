import { router, type Href } from 'expo-router';
import { Archive, ArchiveRestore, ContactRound, Ellipsis, MailOpen, MessageCircleOff } from 'lucide-react-native';
import { useContext, useRef, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import type { ConversaResumo, SituacaoDaConexaoDoWhatsApp } from '../../api/tipos';
import { linhaDaPessoa, nomeDaConversa, nomeNoCirculo, respostaLivreAte } from '../../dominio/mensagens';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { textoDoErro } from '../../ui/erros';
import { Carregando, MensagemErro, Vazio } from '../../ui/Estados';
import { FolgaDoBalao } from '../../ui/Flutuante';
import { Folha } from '../../ui/Folha';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { Mensagens, type RolagemDasMensagens } from './Mensagens';
import { Resposta } from './Resposta';
import { useConversa } from './useConversa';
import { useSemInternet } from './useSemInternet';

interface Props {
  inicial: ConversaResumo;
  /** Celular: tela cheia por cima da lista. No PC, a coluna ao lado dela. */
  emFolha: boolean;
  /** Com espaço, o atalho da ficha fica à vista; sem, vai para o menu ⋯. */
  comEspaco: boolean;
  situacao: SituacaoDaConexaoDoWhatsApp | undefined;
  aoMudar: (c: ConversaResumo) => void;
  aoFechar: () => void;
  aoArquivar: (c: ConversaResumo, arquivar: boolean) => void;
  aoMarcarNaoLida: (c: ConversaResumo) => void;
}

/** O cadastro de quem escreve, para quem pode abri-lo. */
function cadastroDa(c: ConversaResumo, pode: (codigo: string) => boolean): { rotulo: string; href: Href } | null {
  if (c.vinculo === 'ALUNO' && c.alunoId && pode('ALUNO_LER')) return { rotulo: 'Abrir ficha', href: `/treinador/alunos/${c.alunoId}` as Href };
  if (c.vinculo === 'INTERESSADO' && c.inscricaoId && pode('INSCRICAO_LER')) return { rotulo: 'Abrir inscrição', href: `/treinador/interessados/${c.inscricaoId}` as Href };
  return null;
}

/** Uma conversa: quem é, as mensagens e o campo de responder. Montar com `key` no id. */
export function ConversaAberta({ inicial, emFolha, comEspaco, situacao, aoMudar, aoFechar, aoArquivar, aoMarcarNaoLida }: Props) {
  const { cores } = useTema();
  const { pode } = useSessao();
  const offline = useSemInternet();
  const c = useConversa(inicial, aoMudar);
  const { conversa } = c;
  const [menu, setMenu] = useState(false);
  // O balão do assistente mora à direita da coluna, logo acima do rodapé; na folha do celular ele não aparece.
  const comBalao = useContext(FolgaDoBalao) > 0 && !emFolha;
  const rolagem = useRef<RolagemDasMensagens>(null);
  const responde = pode('WHATSAPP_CONVERSAS_RESPONDER');
  const cadastro = cadastroDa(conversa, pode);
  const nome = nomeDaConversa(conversa);
  const irAoCadastro = () => { if (cadastro) { if (emFolha) aoFechar(); router.push(cadastro.href); } };

  const acoes = (
    <View style={estilos.acoes}>
      {cadastro && !emFolha && comEspaco ? <Botao rotulo={cadastro.rotulo} tipo="secundario" tamanho="pequeno" cheio={false} Icone={ContactRound} aoTocar={irAoCadastro} /> : null}
      <IconeBotao Icone={Ellipsis} rotulo="Mais opções da conversa" dica="Mais opções" moldura={emFolha} aoTocar={() => setMenu(true)} />
      {menu ? (
        <FolhaDeAcoes titulo={nome} aoFechar={() => setMenu(false)} acoes={[
          cadastro && (emFolha || !comEspaco) && { rotulo: cadastro.rotulo, Icone: ContactRound, aoTocar: irAoCadastro },
          { rotulo: 'Marcar como não lida', detalhe: 'Fecha a conversa e deixa para ler depois.', Icone: MailOpen, aoTocar: () => aoMarcarNaoLida(conversa) },
          responde && (conversa.arquivada
            ? { rotulo: 'Desarquivar', detalhe: 'Volta para a lista de conversas.', Icone: ArchiveRestore, aoTocar: () => aoArquivar(conversa, false) }
            : { rotulo: 'Arquivar', detalhe: 'Sai da lista e continua na busca. Uma mensagem nova traz de volta.', Icone: Archive, aoTocar: () => aoArquivar(conversa, true) }),
        ]} />
      ) : null}
    </View>
  );

  let corpo;
  if (c.indisponivel) {
    corpo = <View style={estilos.estado}><Vazio Icone={MessageCircleOff} titulo="Conversa indisponível" texto="Ela pode ter mudado de responsável ou de vínculo." acao={{ rotulo: 'Voltar para as conversas', aoTocar: aoFechar }} /></View>;
  } else if (!c.pagina) {
    corpo = <View style={estilos.estado}>{c.erro ? <MensagemErro texto={textoDoErro(c.erro)} erro={c.erro} tentarDeNovo={c.tentarAbrir} /> : <Carregando texto="Carregando a conversa" />}</View>;
  } else {
    corpo = (
      <Mensagens ref={rolagem} comBalao={comBalao} linhas={c.linhas} haAntigas={c.haAntigas} antigas={c.antigas} aoCarregarAntigas={c.carregarAntigas} novas={c.novas} aoRolar={c.aoRolar}
        podeReenviar={responde && !offline && respostaLivreAte(conversa.respostaLivreAte, c.agora) !== null} aoTentarDeNovo={c.tentarDeNovo} />
    );
  }
  // Sem internet, a tela e o campo já dizem.
  const semAtualizar = !!c.pagina && !!c.erro && !c.indisponivel && !offline;
  const rodape = c.pagina && !c.indisponivel ? (
    <View style={estilos.rodape}>
      <View role="status">{semAtualizar ? <Texto variante="pequeno">Sem atualizar agora. Tentando de novo.</Texto> : null}</View>
      <Resposta conversa={conversa} agora={c.agora} situacao={situacao} rascunho={c.rascunho} recusa={c.recusa} aoEscrever={c.escrever} aoEnviar={() => { c.enviar(); rolagem.current?.irAoFim(); }} />
    </View>
  ) : null;

  if (emFolha) {
    return (
      <Folha visivel telaCheiaNoCelular corpoQuePreenche titulo={nome} subtitulo={linhaDaPessoa(conversa)} iconeDoTitulo={<IniciaisDePerfil nome={nomeNoCirculo(conversa)} tamanho={36} />} aoFechar={aoFechar} acaoNoTopo={acoes}
        rodape={rodape ?? undefined}>
        {/* A folha tem a própria rolagem: a conversa cobre a área dela inteira, sem o recuo, e só ela rola. */}
        <View style={estilos.naFolha}><View style={estilos.cobre}>{corpo}</View></View>
      </Folha>
    );
  }
  return (
    <View role="region" aria-label={`Conversa com ${nome}`} style={estilos.raiz}>
      <View style={[estilos.topo, { borderBottomColor: cores.divisor }]}>
        <IniciaisDePerfil nome={nomeNoCirculo(conversa)} tamanho={40} />
        <View style={estilos.pessoa}>
          <Texto variante="bloco" nivel={2} numberOfLines={1}>{nome}</Texto>
          <Texto variante="pequeno" numberOfLines={1}>{linhaDaPessoa(conversa)}</Texto>
        </View>
        {acoes}
      </View>
      {corpo}
      {rodape ? <View testID="responder" style={[estilos.responder, RODAPE_NA_WEB, { borderTopColor: cores.divisor, backgroundColor: cores.superficie }]}>{rodape}</View> : null}
    </View>
  );
}

/** `sticky` só para o balão do assistente e o aviso reconhecerem o rodapé e subirem (`ui/rodapeFixoDaPagina`): ele já fica no pé. */
const RODAPE_NA_WEB = { position: 'sticky', bottom: 0 } as unknown as ViewStyle;

const estilos = StyleSheet.create({
  raiz: { flex: 1, minHeight: 0 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), paddingLeft: espaco(2), paddingRight: espaco(1), paddingVertical: espaco(1), borderBottomWidth: 1, minHeight: 64 },
  pessoa: { flex: 1, minWidth: 0 },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), flexShrink: 0 },
  estado: { flex: 1, justifyContent: 'center', padding: espaco(2) },
  responder: { borderTopWidth: 1, padding: espaco(1.5) },
  rodape: { flexGrow: 1, flexShrink: 1, flexBasis: '100%', gap: espaco(0.5) },
  naFolha: { flexGrow: 1, minHeight: 160 },
  cobre: { position: 'absolute', top: -espaco(2), right: -espaco(2), bottom: -espaco(2), left: -espaco(2) },
});
