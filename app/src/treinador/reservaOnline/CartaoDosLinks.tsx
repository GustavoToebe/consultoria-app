import { Copy, Pencil, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { alterarLinkDeReserva, criarLinkDeReserva, revogarLinkDeReserva, type LinkDeReserva } from '../../api/reserva';
import {
  LINK_NOVO, linkDeReserva, linkDigitado, rascunhoDoLink, resumoDoLink, type RascunhoDoLink,
} from '../../dominio/reservaOnline';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { copiarOuFalhar } from '../../ui/copiarOuFalhar';

/** O link que a tela copia: na web, o endereço de onde o app está aberto; no celular, o público do app. */
const linkParaMostrar = (codigo: string) =>
  Platform.OS === 'web' && typeof window !== 'undefined' ? linkDeReserva(codigo, window.location.origin) : linkDeReserva(codigo);

/** Um link por tipo de atendimento. Revogar é definitivo (os revogados saem da lista); as reservas feitas continuam na agenda. */
export function CartaoDosLinks({ links, podeAlterar, semHorarios, recarregar }: {
  links: LinkDeReserva[];
  podeAlterar: boolean;
  semHorarios: boolean;
  recarregar: () => void;
}) {
  const { avisar } = useAviso();
  /** `novo`, o id em edição ou nada. */
  const [editando, setEditando] = useState<string | null>(null);
  const [revogar, setRevogar] = useState<LinkDeReserva | null>(null);
  const [revogando, setRevogando] = useState(false);
  const ativos = links.filter((l) => !l.revogado);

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
    <Cartao titulo="Links de reserva" descricao="Um link para cada tipo de atendimento. Quem abre vê só os horários livres. O link também aparece no seu perfil profissional, quando ele estiver publicado.">
      {semHorarios && ativos.length > 0 ? <Texto variante="suave">Sem horários de atendimento salvos, o link não oferece nada.</Texto> : null}
      {ativos.length === 0 && editando !== 'novo' ? (
        <Vazio titulo="Nenhum link ainda" texto="Crie o primeiro, por exemplo “Avaliação inicial”, e envie a quem quiser marcar." />
      ) : null}
      {ativos.map((link) => editando === link.id ? (
        <Formulario key={link.id} link={link} aoSalvar={salvo} aoCancelar={() => setEditando(null)} />
      ) : (
        <View key={link.id} style={estilos.item}>
          <Texto variante="rotulo">{link.nome}</Texto>
          <Texto variante="suave">{resumoDoLink(link)}</Texto>
          <Texto selectable numberOfLines={1} testID="link-de-reserva">{linkParaMostrar(link.codigo)}</Texto>
          <LinhaDeAcoes>
            <Botao rotulo="Copiar link" rotuloAcessivel={`Copiar link de ${link.nome}`} tipo="secundario" Icone={Copy}
              aoTocar={() => copiar(link.codigo)} />
            {podeAlterar ? (
              <>
                <Botao rotulo="Editar" rotuloAcessivel={`Editar ${link.nome}`} tipo="fantasma" Icone={Pencil}
                  aoTocar={() => setEditando(link.id)} />
                <Botao rotulo="Revogar" rotuloAcessivel={`Revogar ${link.nome}`} tipo="perigoTexto" aoTocar={() => setRevogar(link)} />
              </>
            ) : null}
          </LinhaDeAcoes>
        </View>
      ))}
      {editando === 'novo' ? <Formulario aoSalvar={salvo} aoCancelar={() => setEditando(null)} /> : null}
      {podeAlterar && editando === null ? (
        <LinhaDeAcoes>
          <Botao rotulo="Novo link" tipo="secundario" Icone={Plus} aoTocar={() => setEditando('novo')} />
        </LinhaDeAcoes>
      ) : null}
      <PainelConfirmacao visivel={revogar !== null} titulo="Revogar o link?"
        mensagem="Ele para de funcionar na hora. As reservas já feitas continuam na agenda, e quem reservou ainda pode cancelar."
        rotuloConfirmar="Revogar" rotuloCancelar="Voltar" perigo carregando={revogando}
        aoConfirmar={() => void confirmarRevogacao()} aoCancelar={() => setRevogar(null)} />
    </Cartao>
  );
}

function Formulario({ link, aoSalvar, aoCancelar }: { link?: LinkDeReserva; aoSalvar: () => void; aoCancelar: () => void }) {
  const { avisar } = useAviso();
  const [r, setR] = useState<RascunhoDoLink>(() => (link ? rascunhoDoLink(link) : LINK_NOVO));
  const [erros, setErros] = useState<Partial<RascunhoDoLink>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const campo = (nome: keyof RascunhoDoLink, rotulo: string, numerico?: boolean) => (
    <Campo rotulo={rotulo} valor={r[nome]} erro={erros[nome] ?? null} numerico={numerico}
      keyboardType={numerico ? 'number-pad' : 'default'} inputMode={numerico ? 'numeric' : 'text'}
      maxLength={numerico ? 3 : nome === 'nome' ? 60 : 120}
      aoMudar={(v) => {
        setR((atual) => ({ ...atual, [nome]: v }));
        setErros((atual) => ({ ...atual, [nome]: undefined }));
      }} />
  );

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
    <View style={estilos.item} role="group" aria-label={link ? `Editar ${link.nome}` : 'Novo link'}>
      {campo('nome', 'Tipo de atendimento')}
      {campo('duracao', 'Duração (minutos)', true)}
      {campo('intervalo', 'Intervalo entre atendimentos (minutos)', true)}
      {campo('antecedencia', 'Antecedência mínima (horas)', true)}
      {campo('dias', 'Quantos dias à frente', true)}
      {campo('local', 'Local ou como vai ser (opcional)')}
      {erro ? <MensagemErro texto={erro} /> : null}
      <LinhaDeAcoes>
        <Botao rotulo={link ? 'Salvar link' : 'Criar link'} tipo="primario" carregando={salvando} aoTocar={() => void salvar()} />
        <Botao rotulo="Cancelar" tipo="fantasma" aoTocar={aoCancelar} />
      </LinhaDeAcoes>
    </View>
  );
}

const estilos = StyleSheet.create({
  item: { gap: espaco(1), paddingVertical: espaco(0.5) },
});
