import { CalendarDays, Clock, Copy, Ellipsis, ExternalLink, Link2, Link2Off, MapPin, Pencil, Plus, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { alterarLinkDeReserva, criarLinkDeReserva, revogarLinkDeReserva, type JanelaDeAtendimento, type LinkDeReserva } from '../../api/reserva';
import {
  detalhesDoLink, ehOpcaoPronta, exemploDeInicios, LINK_NOVO, linkDeReserva, linkDigitado, OPCOES_DO_LINK, rascunhoDoLink, type NumeroDoLink, type RascunhoDoLink,
} from '../../dominio/reservaOnline';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Escolha } from '../../ui/Escolha';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { copiarOuFalhar } from '../../ui/copiarOuFalhar';
import { FolhaDeAcoes } from '../FolhaDeAcoes';

/** O link que a tela copia: na web, o endereço de onde o app está aberto; no celular, o público do app. */
const linkParaMostrar = (codigo: string) =>
  Platform.OS === 'web' && typeof window !== 'undefined' ? linkDeReserva(codigo, window.location.origin) : linkDeReserva(codigo);

/** Um link por tipo de atendimento. Revogar é definitivo (os revogados saem da lista); as reservas feitas continuam na agenda. */
export function CartaoDosLinks({ links, janelas, podeAlterar, recarregar }: {
  links: LinkDeReserva[];
  /** Os horários já salvos: o exemplo da folha e o aviso de link sem horário saem deles. */
  janelas: readonly JanelaDeAtendimento[];
  podeAlterar: boolean;
  recarregar: () => void;
}) {
  const { avisar } = useAviso();
  /** `novo`, o id em edição ou nada. */
  const [editando, setEditando] = useState<string | null>(null);
  const [menu, setMenu] = useState<LinkDeReserva | null>(null);
  const [revogar, setRevogar] = useState<LinkDeReserva | null>(null);
  const [revogando, setRevogando] = useState(false);
  const ativos = links.filter((l) => !l.revogado);
  const semHorarios = janelas.length === 0;

  const copiar = (codigo: string) => {
    copiarOuFalhar(linkParaMostrar(codigo)).then(
      () => avisar('Link copiado.', 'sucesso'),
      () => avisar('Não foi possível copiar. Selecione e copie à mão.', 'perigo'),
    );
  };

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

  const salvo = () => {
    setEditando(null);
    recarregar();
  };

  return (
    <Cartao titulo="Links de reserva" descricao="Quem abre vê só os horários livres. Aparece também no seu perfil profissional publicado."
      acoes={podeAlterar && ativos.length > 0 ? <Botao rotulo="Novo link" tipo="secundario" Icone={Plus} aoTocar={() => setEditando('novo')} /> : undefined}>
      {semHorarios && ativos.length > 0 ? <Alerta tom="atencao" texto="Sem horários de atendimento salvos, o link não oferece nada." /> : null}
      {ativos.length === 0 ? (
        <Vazio Icone={Link2} titulo="Nenhum link ainda" texto={semHorarios ? 'Salve seus horários e crie o primeiro.' : 'Crie o primeiro, por exemplo “Avaliação inicial”, e envie a quem quiser marcar.'}
          nivel={3} acao={podeAlterar ? { rotulo: 'Novo link', aoTocar: () => setEditando('novo') } : undefined} />
      ) : null}
      {ativos.map((link) => <CartaoDoLink key={link.id} link={link} aoCopiar={() => copiar(link.codigo)} aoAbrirMenu={podeAlterar ? () => setMenu(link) : null} />)}
      {menu ? (
        <FolhaDeAcoes titulo={menu.nome} aoFechar={() => setMenu(null)} acoes={[
          { rotulo: 'Editar', detalhe: 'Duração, pausa, antecedência e local.', Icone: Pencil, aoTocar: () => setEditando(menu.id) },
          { rotulo: 'Revogar', detalhe: 'O link para de funcionar na hora.', Icone: Link2Off, perigo: true, aoTocar: () => setRevogar(menu) },
        ]} />
      ) : null}
      {editando !== null ? (
        <FolhaDoLink key={editando} link={ativos.find((l) => l.id === editando)} janelas={janelas} aoSalvar={salvo} aoFechar={() => setEditando(null)} />
      ) : null}
      <PainelConfirmacao visivel={revogar !== null} titulo="Revogar o link?"
        mensagem="Ele para de funcionar na hora. As reservas já feitas continuam na agenda, e quem reservou ainda pode cancelar."
        rotuloConfirmar="Revogar" rotuloCancelar="Voltar" perigo carregando={revogando}
        aoConfirmar={() => void confirmarRevogacao()} aoCancelar={() => setRevogar(null)} />
    </Cartao>
  );
}

function CartaoDoLink({ link, aoCopiar, aoAbrirMenu }: { link: LinkDeReserva; aoCopiar: () => void; aoAbrirMenu: (() => void) | null }) {
  const { cores } = useTema();
  const { duracao, local, alcance, regras } = detalhesDoLink(link);
  const endereco = linkParaMostrar(link.codigo);
  const item = (Icone: LucideIcon, texto: string) => (
    <View style={estilos.detalhe}><Icone size={15} color={cores.textoSuave} /><Texto variante="suave" numerico style={estilos.textoDoDetalhe}>{texto}</Texto></View>
  );
  return (
    <View role="group" aria-label={link.nome} style={[estilos.link, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <View style={estilos.topo}>
        <Texto variante="bloco" nivel={3} style={estilos.nome}>{link.nome}</Texto>
        {aoAbrirMenu ? <IconeBotao Icone={Ellipsis} compacto rotulo={`Mais ações de ${link.nome}`} aoTocar={aoAbrirMenu} /> : null}
      </View>
      <View style={estilos.detalhes}>
        {item(Clock, duracao)}
        {local ? item(MapPin, local) : null}
        {item(CalendarDays, alcance)}
      </View>
      <Texto variante="suave">{regras}</Texto>
      <Texto selectable numberOfLines={1} testID="link-de-reserva">{endereco}</Texto>
      <LinhaDeAcoes>
        <Botao rotulo="Copiar link" rotuloAcessivel={`Copiar link de ${link.nome}`} tipo="secundario" Icone={Copy} aoTocar={aoCopiar} />
        <Botao rotulo="Ver página" rotuloAcessivel={`Ver página de ${link.nome}, abre em outra aba`} tipo="fantasma" Icone={ExternalLink} aoTocar={() => void abrirLinkExterno(endereco)} />
      </LinhaDeAcoes>
    </View>
  );
}

/** Opções prontas com "Outra" para digitar; a gravada fora das prontas já abre digitável. */
function NumeroDoLinkEmOpcoes({ campo, rotulo, unidade, outra, valor, erro, aoMudar }: {
  campo: NumeroDoLink; rotulo: string; unidade: string; outra: string; valor: string; erro: string | null; aoMudar: (v: string) => void;
}) {
  const [digitando, setDigitando] = useState(!ehOpcaoPronta(campo, valor));
  return (
    <View style={estilos.campo}>
      <Escolha rotulo={rotulo} chips valor={digitando ? OUTRA : valor.trim()} erro={digitando ? null : erro}
        opcoes={[...OPCOES_DO_LINK[campo].map(([v, r]) => ({ valor: v as string, rotulo: r as string })), { valor: OUTRA, rotulo: outra }]}
        aoMudar={(v) => { setDigitando(v === OUTRA); if (v !== OUTRA) aoMudar(v); }} />
      {digitando ? <Campo rotulo={`${rotulo} (${unidade})`} valor={valor} aoMudar={aoMudar} erro={erro} numerico keyboardType="number-pad" inputMode="numeric" maxLength={3} /> : null}
    </View>
  );
}
const OUTRA = 'outra';

function FolhaDoLink({ link, janelas, aoSalvar, aoFechar }: { link?: LinkDeReserva; janelas: readonly JanelaDeAtendimento[]; aoSalvar: () => void; aoFechar: () => void }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [r, setR] = useState<RascunhoDoLink>(() => (link ? rascunhoDoLink(link) : LINK_NOVO));
  const [erros, setErros] = useState<Partial<RascunhoDoLink>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const mudar = (nome: keyof RascunhoDoLink) => (v: string) => {
    setR((atual) => ({ ...atual, [nome]: v }));
    setErros((atual) => ({ ...atual, [nome]: undefined }));
  };
  const exemplo = exemploDeInicios(janelas, Number(r.duracao), Number(r.intervalo));

  const salvar = async () => {
    const { corpo, erros: locais } = linkDigitado(r);
    setErros(locais);
    setErro(null);
    if (!corpo) return;
    setSalvando(true);
    try {
      if (link) await alterarLinkDeReserva(link.id, { ...corpo, versao: link.versao });
      else await criarLinkDeReserva(corpo);
      avisar(link ? 'Link salvo.' : 'Link criado.', 'sucesso');
      aoSalvar();
    } catch (e) {
      setErro(textoDoErro(e));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Folha visivel titulo={link ? `Editar ${link.nome}` : 'Novo link'} aoFechar={aoFechar} statusDoRodape={erro ? <MensagemErro texto={erro} /> : undefined}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo={link ? 'Salvar link' : 'Criar link'} tipo="primario" carregando={salvando} aoTocar={() => void salvar()} />
        </>
      )}>
      <Campo rotulo="Tipo de atendimento" valor={r.nome} aoMudar={mudar('nome')} erro={erros.nome ?? null} maxLength={60} placeholder="Avaliação inicial" />
      <NumeroDoLinkEmOpcoes campo="duracao" rotulo="Duração" unidade="minutos" outra="Outra" valor={r.duracao} erro={erros.duracao ?? null} aoMudar={mudar('duracao')} />
      <NumeroDoLinkEmOpcoes campo="intervalo" rotulo="Pausa entre um e outro" unidade="minutos" outra="Outra" valor={r.intervalo} erro={erros.intervalo ?? null} aoMudar={mudar('intervalo')} />
      <NumeroDoLinkEmOpcoes campo="antecedencia" rotulo="Marcar com antecedência de" unidade="horas" outra="Outra" valor={r.antecedencia} erro={erros.antecedencia ?? null} aoMudar={mudar('antecedencia')} />
      <NumeroDoLinkEmOpcoes campo="dias" rotulo="Mostrar os próximos" unidade="dias" outra="Outro" valor={r.dias} erro={erros.dias ?? null} aoMudar={mudar('dias')} />
      <Campo rotulo="Local ou como vai ser (opcional)" valor={r.local} aoMudar={mudar('local')} maxLength={120} placeholder="Online, por vídeo" />
      {exemplo ? (
        <View style={estilos.exemplo}>
          <Clock size={18} color={cores.textoSuave} />
          <View style={estilos.nome}>
            <Texto variante="rotulo" cor={cores.texto}>{exemplo.titulo}</Texto>
            <Texto variante="suave" numerico>{exemplo.texto}</Texto>
          </View>
        </View>
      ) : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  link: { gap: espaco(1), padding: espaco(2), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  nome: { flex: 1, minWidth: 0 },
  detalhes: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(0.5) },
  detalhe: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), maxWidth: '100%' },
  textoDoDetalhe: { flexShrink: 1 },
  campo: { gap: espaco(1) },
  exemplo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
});
