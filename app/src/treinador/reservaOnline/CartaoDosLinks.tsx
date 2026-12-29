import { CalendarDays, Clock, Copy, Ellipsis, ExternalLink, Link2, Link2Off, MapPin, Pencil, Plus, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { revogarLinkDeReserva, type JanelaDeAtendimento, type LinkDeReserva } from '../../api/reserva';
import { plural } from '../../dominio/formatos';
import { linkDeReserva } from '../../dominio/reservaOnline';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { copiarOuFalhar } from '../../ui/copiarOuFalhar';
import { textoDoErro } from '../../ui/erros';
import { Alerta, Vazio } from '../../ui/Estados';
import { Grade } from '../../ui/Grade';
import { IconeBotao } from '../../ui/IconeBotao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { depoisDoMenu } from '../financeiro/MenuDaCobranca';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { FolhaDoLink } from './FolhaDoLink';

/** O link que a tela copia: na web, o endereço de onde o app está aberto; no celular, o público do app. */
const linkParaMostrar = (codigo: string) =>
  Platform.OS === 'web' && typeof window !== 'undefined' ? linkDeReserva(codigo, window.location.origin) : linkDeReserva(codigo);

/** Um link por tipo de atendimento. Revogar é definitivo (os revogados saem da lista); as reservas feitas continuam na agenda. */
export function CartaoDosLinks({ links, janelas, podeAlterar, criando, aoCriar, celular, recarregar }: {
  links: LinkDeReserva[];
  /** Os horários salvos: sem eles, o link não oferece nada. */
  janelas: readonly JanelaDeAtendimento[];
  podeAlterar: boolean;
  /** A folha "Novo link" aberta: no celular quem a abre é o rodapé da página. */
  criando: boolean;
  aoCriar: (aberta: boolean) => void;
  /** No celular os links vêm soltos (a aba já diz o nome) e o "Novo link" fica preso no pé da página. */
  celular: boolean;
  recarregar: () => void;
}) {
  const { avisar } = useAviso();
  const [editando, setEditando] = useState<LinkDeReserva | null>(null);
  const [revogar, setRevogar] = useState<LinkDeReserva | null>(null);
  const [revogando, setRevogando] = useState(false);
  const ativos = links.filter((l) => !l.revogado);
  const semHorarios = janelas.length === 0;
  const novo = { rotulo: 'Novo link', tipo: 'acao', Icone: Plus, aoTocar: () => aoCriar(true) } as const;

  const confirmarRevogacao = async () => {
    if (!revogar) return;
    setRevogando(true);
    try {
      await revogarLinkDeReserva(revogar.id);
      avisar('Link revogado.', 'neutro');
      recarregar();
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    } finally {
      setRevogando(false);
      setRevogar(null);
    }
  };

  const fecharFolha = () => { setEditando(null); aoCriar(false); };

  const corpo = (
    <>
      {semHorarios && ativos.length ? <Alerta tom="atencao" texto="Sem horários de atendimento salvos, o link não oferece nada." /> : null}
      {ativos.length ? (
        <>
          <Grade gap={espaco(1.5)}>
            {ativos.map((link) => <LinkNoCartao key={link.id} link={link} podeAlterar={podeAlterar} aoEditar={() => setEditando(link)} aoRevogar={() => setRevogar(link)} />)}
          </Grade>
          <Texto variante="suave">O link também aparece no seu perfil profissional, quando ele estiver publicado.</Texto>
        </>
      ) : (
        <Vazio Icone={Link2} titulo="Nenhum link ainda"
          texto={!podeAlterar ? 'Quando houver um link de reserva, ele aparece aqui.'
            : semHorarios ? 'Salve seus horários e crie o primeiro.' : 'Crie o primeiro, por exemplo “Avaliação inicial”, e envie a quem quiser marcar.'}
          acao={podeAlterar && !celular ? novo : undefined} />
      )}
      {criando || editando ? (
        // A versão mais nova do link em edição, se a lista foi buscada de novo depois de um conflito.
        <FolhaDoLink link={editando ? links.find((l) => l.id === editando.id) ?? editando : undefined} janelas={janelas} aoFechar={fecharFolha} aoConflito={recarregar}
          aoSalvar={() => { fecharFolha(); recarregar(); }} />
      ) : null}
      <PainelConfirmacao visivel={revogar !== null} titulo="Revogar o link?"
        mensagem="Ele para de funcionar na hora. As reservas já feitas continuam na agenda, e quem reservou ainda pode cancelar."
        rotuloConfirmar="Revogar" rotuloCancelar="Voltar" perigo carregando={revogando}
        aoConfirmar={() => void confirmarRevogacao()} aoCancelar={() => setRevogar(null)} />
    </>
  );
  return celular ? <View style={estilos.soltos}>{corpo}</View> : (
    <Cartao titulo="Links de reserva" style={estilos.cartao} aoLadoDoTitulo={podeAlterar && ativos.length ? <View style={estilos.noFim}><Botao {...novo} tamanho="pequeno" /></View> : null}>
      {corpo}
    </Cartao>
  );
}

function LinkNoCartao({ link, podeAlterar, aoEditar, aoRevogar }: { link: LinkDeReserva; podeAlterar: boolean; aoEditar: () => void; aoRevogar: () => void }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [menu, setMenu] = useState(false);
  const url = linkParaMostrar(link.codigo);
  const copiar = () => copiarOuFalhar(url).then(
    () => avisar('Link copiado.', 'sucesso'),
    () => avisar('Não foi possível copiar. Selecione e copie à mão.', 'perigo'),
  );
  // O endereço é o do próprio app: em `http` (rede local) o `abrirLinkExterno` recusa e o sistema abre direto.
  const verPagina = async () => {
    if (await abrirLinkExterno(url)) return;
    try { await Linking.openURL(url); } catch { avisar('Não foi possível abrir a página. Copie o link e abra no navegador.', 'perigo'); }
  };
  return (
    <View role="group" aria-label={link.nome} style={[estilos.link, { borderColor: cores.divisor, backgroundColor: cores.superficie }]}>
      <View style={estilos.topo}>
        <Texto nivel={3} style={estilos.nome}>{link.nome}</Texto>
        {podeAlterar ? <IconeBotao Icone={Ellipsis} compacto rotulo={`Ações do link ${link.nome}`} aoTocar={() => setMenu(true)} /> : null}
      </View>
      <View style={estilos.fatos}>
        <Fato Icone={Clock} texto={`${link.duracaoMinutos} min`} />
        {link.local ? <Fato Icone={MapPin} texto={link.local} /> : null}
        <Fato Icone={CalendarDays} texto={`Até ${plural(link.diasAFrente, 'dia', 'dias')} à frente`} />
      </View>
      <View style={[estilos.endereco, { backgroundColor: cores.superficie2 }]}>
        <Link2 size={16} color={cores.textoSuave} aria-hidden />
        <Texto selectable numberOfLines={1} testID="link-de-reserva" variante="suave" style={estilos.url}>{url.replace(/^https?:\/\//, '')}</Texto>
      </View>
      <View style={estilos.botoes}>
        <Botao rotulo="Copiar link" rotuloAcessivel={`Copiar link de ${link.nome}`} tipo="secundario" Icone={Copy} aoTocar={() => void copiar()} style={estilos.botao} />
        <Botao rotulo="Ver página" rotuloAcessivel={`Ver página de ${link.nome}`} tipo="secundario" Icone={ExternalLink} aoTocar={() => void verPagina()} style={estilos.botao} />
      </View>
      {menu ? (
        <FolhaDeAcoes titulo={link.nome} aoFechar={() => setMenu(false)} acoes={[
          { rotulo: 'Editar', Icone: Pencil, aoTocar: () => depoisDoMenu(aoEditar) },
          { rotulo: 'Revogar', detalhe: 'O link para de funcionar; as reservas feitas continuam.', Icone: Link2Off, perigo: true, aoTocar: () => depoisDoMenu(aoRevogar) },
        ]} />
      ) : null}
    </View>
  );
}

function Fato({ Icone, texto }: { Icone: LucideIcon; texto: string }) {
  const { cores } = useTema();
  return <View style={estilos.fato}><Icone size={16} color={cores.textoSuave} aria-hidden /><Texto numerico variante="suave" style={estilos.textoDoFato}>{texto}</Texto></View>;
}

const estilos = StyleSheet.create({
  // Ao lado do título, e não em `acoes`: na coluna estreita (1280 px) `acoes` desceria para outra linha.
  soltos: { gap: espaco(2) },
  noFim: { marginLeft: 'auto' },
  // Em três colunas a linha estica: os cartões acabam na mesma base (4.19, item 5).
  cartao: { flexGrow: 1 },
  link: { flexGrow: 1, gap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5) },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 32 },
  nome: { flex: 1, minWidth: 0, fontFamily: fontes.semi },
  fatos: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(0.5) },
  fato: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), maxWidth: '100%' },
  textoDoFato: { flexShrink: 1 },
  endereco: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingVertical: espaco(1), borderRadius: RAIO_CONTROLE },
  url: { flex: 1, minWidth: 0 },
  // `auto`: na linha de duas colunas os botões dos cartões ficam na mesma altura.
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), marginTop: 'auto' },
  botao: { flexGrow: 1 },
});
