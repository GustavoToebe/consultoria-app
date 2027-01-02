import type { Href } from 'expo-router';
import { ContactRound, EyeOff, Link2, Trash2, Unlink, UserPlus, UserSearch } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apagarConversa, criarInteressadoDaConversa, esconderConversa, listarAlunos, sobreAConversa, vincularCadastro } from '../../api/rotas';
import type { ConversaResumo, SobreAConversa as Sobre, VinculoDaConversa } from '../../api/tipos';
import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { seloDaSituacao } from '../../dominio/inscricoes';
import { nomeDaConversa, nomeNoCirculo } from '../../dominio/mensagens';
import { alunoDesde, linhasDoSobre } from '../../dominio/sobreAConversa';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { textoDoErro } from '../../ui/erros';
import { Carregando, MensagemErro } from '../../ui/Estados';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';

export const tituloDoSobre = (vinculo: VinculoDaConversa): string =>
  vinculo === 'ALUNO' ? 'Sobre o aluno' : vinculo === 'INTERESSADO' ? 'Sobre o interessado' : 'Quem é essa pessoa?';

interface Props {
  conversa: ConversaResumo;
  /** O vínculo mudou: relê a conversa. */
  aoMudar: () => void;
  aoEsconder: () => void;
  aoApagar: () => void;
  irPara: (href: Href) => void;
}

/**
 * "Sobre o aluno" (ou quem é o número sem cadastro). Cada bloco vem da API só com a permissão da tela de origem; aqui os
 * botões seguem `pode()`. Quem chama põe o título (`tituloDoSobre`), a rolagem e a largura.
 */
export function SobreAConversa({ conversa, aoMudar, aoEsconder, aoApagar, irPara }: Props) {
  const carga = useCarregar(`sobre-conversa:${conversa.id}:${conversa.alunoId}:${conversa.inscricaoId}`, () => sobreAConversa(conversa.id));
  if (!carga.dados || carga.dadosDeOutraChave) {
    return carga.erro
      ? <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} />
      : <Carregando texto="Carregando" />;
  }
  return <Conteudo conversa={conversa} sobre={carga.dados} aoMudar={aoMudar} aoEsconder={aoEsconder} aoApagar={aoApagar} irPara={irPara} />;
}

function Conteudo({ conversa, sobre, aoMudar, aoEsconder, aoApagar, irPara }: Props & { sobre: Sobre }) {
  const { pode, soAlunosProprios } = useSessao();
  const { avisar } = useAviso();
  const hoje = useHojeEmBrasilia();
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState<'desfazer' | 'esconder' | 'apagar' | null>(null);
  const responde = pode('WHATSAPP_CONVERSAS_RESPONDER');

  const fazer = (acao: Promise<unknown>, depois: () => void) => {
    setOcupado(true);
    acao.then(depois, (e: unknown) => { avisar(textoDoErro(e), 'perigo'); aoMudar(); }).finally(() => { setOcupado(false); setConfirmar(null); });
  };

  const { alunoId, inscricaoId, aluno, interessado, atualizacao, observacoes } = sobre;
  const nome = aluno?.nome ?? interessado?.nome ?? nomeDaConversa(conversa);
  const linhas = linhasDoSobre(sobre, hoje, soAlunosProprios);
  const ficha = alunoId && pode('ALUNO_LER') ? `/treinador/alunos/${alunoId}` : null;

  return (
    <View style={estilos.blocos}>
      <View style={estilos.pessoa}>
        <IniciaisDePerfil nome={aluno?.nome ?? interessado?.nome ?? nomeNoCirculo(conversa)} tamanho={48} />
        <View style={estilos.textos}>
          <Texto variante="bloco" nivel={3} numberOfLines={2}>{nome}</Texto>
          {aluno ? <Texto variante="pequeno">{alunoDesde(aluno.desde)}</Texto> : null}
        </View>
        {interessado ? <Selo texto={seloDaSituacao(interessado.situacao).texto} tipo={seloDaSituacao(interessado.situacao).tipo} /> : null}
      </View>

      {ficha ? (
        <View style={estilos.atalhos}>
          <Botao rotulo="Treino e dieta" tipo="secundario" tamanho="pequeno" cheio={false} aoTocar={() => irPara(`${ficha}?aba=planos` as Href)} />
          {atualizacao?.id && atualizacao.esperandoRevisao ? <Botao rotulo="Revisar" tipo="secundario" tamanho="pequeno" cheio={false} aoTocar={() => irPara(`/treinador/atualizacoes/${atualizacao.id}` as Href)} /> : null}
          {pode('AGENDA_ALTERAR') ? <Botao rotulo="Agendar" tipo="secundario" tamanho="pequeno" cheio={false} aoTocar={() => irPara('/treinador/agenda?novo=1' as Href)} /> : null}
        </View>
      ) : null}

      {linhas.map((l) => (
        <View key={l.id} style={estilos.linha}>
          <Texto variante="subtitulo">{l.titulo}</Texto>
          {l.detalhe ? <Texto variante="pequeno">{l.detalhe}</Texto> : null}
          {l.selo ? <View style={estilos.selo}><Selo texto={l.selo.texto} tipo={l.selo.tipo} /></View> : null}
        </View>
      ))}

      {observacoes?.texto ? (
        <View style={estilos.linha}>
          <Texto variante="subtitulo">Observações</Texto>
          <Texto>{observacoes.texto}</Texto>
        </View>
      ) : null}

      {ficha ? <Botao rotulo="Abrir ficha completa" Icone={ContactRound} tipo="secundario" aoTocar={() => irPara(ficha as Href)} /> : null}
      {!alunoId && inscricaoId && pode('INSCRICAO_LER') ? <Botao rotulo="Abrir inscrição" Icone={ContactRound} tipo="secundario" aoTocar={() => irPara(`/treinador/interessados/${inscricaoId}` as Href)} /> : null}
      {sobre.podeDesfazer && responde ? <Botao rotulo="Desfazer vínculo" Icone={Unlink} tipo="secundario" aoTocar={() => setConfirmar('desfazer')} /> : null}

      {sobre.vinculo === 'SEM_CADASTRO' && responde
        ? <SemCadastro conversa={conversa} candidatos={sobre.candidatos} ocupado={ocupado} fazer={fazer} aoMudar={aoMudar} aoEsconder={() => setConfirmar('esconder')} />
        : null}
      {sobre.podeApagar && responde ? <Botao rotulo="Apagar conversa" Icone={Trash2} tipo="perigo" aoTocar={() => setConfirmar('apagar')} /> : null}

      <PainelConfirmacao visivel={confirmar === 'apagar'} titulo="Apagar esta conversa?" mensagem="As mensagens e os arquivos saem do Overtraining e não dá para trazer de volta. No seu celular nada muda. Se a pessoa escrever de novo, começa uma conversa nova."
        rotuloConfirmar="Apagar" perigo carregando={ocupado} aoCancelar={() => setConfirmar(null)} aoConfirmar={() => fazer(apagarConversa(conversa.id), aoApagar)} />
      <PainelConfirmacao visivel={confirmar === 'desfazer'} titulo="Desfazer o vínculo?" mensagem="A conversa volta a ser de um número sem cadastro, que só quem conectou o WhatsApp vê."
        rotuloConfirmar="Desfazer vínculo" perigo carregando={ocupado} aoCancelar={() => setConfirmar(null)} aoConfirmar={() => fazer(vincularCadastro(conversa.id, {}), aoMudar)} />
      <PainelConfirmacao visivel={confirmar === 'esconder'} titulo="Esconder esta conversa?" mensagem="Ela sai das Mensagens e não avisa mais. As mensagens novas continuam sendo guardadas, sem aparecer. Dá para trazer de volta no filtro Escondidas."
        rotuloConfirmar="Esconder" carregando={ocupado} aoCancelar={() => setConfirmar(null)} aoConfirmar={() => fazer(esconderConversa(conversa.id), aoEsconder)} />
    </View>
  );
}

function SemCadastro({ conversa, candidatos, ocupado, fazer, aoMudar, aoEsconder }: {
  conversa: ConversaResumo;
  candidatos: Sobre['candidatos'];
  ocupado: boolean;
  fazer: (acao: Promise<unknown>, depois: () => void) => void;
  aoMudar: () => void;
  aoEsconder: () => void;
}) {
  const { pode } = useSessao();
  const [escolha, setEscolha] = useState<'aluno' | 'interessado' | null>(null);
  const [busca, setBusca] = useState('');
  const [nome, setNome] = useState(conversa.nome?.trim() ?? '');
  const termo = useAtrasado(busca.trim());
  const alunos = useCarregar(escolha === 'aluno' && termo.length >= 2 ? `ligar-aluno:${termo}` : null,
    () => listarAlunos({ busca: termo, situacao: 'TODOS', tamanho: 6 }));
  // Ligar mostra todo o histórico à equipe que vê o aluno: pede confirmação (toque errado não se "desvê").
  const [aLigar, setALigar] = useState<{ id: string; nome: string } | null>(null);

  return (
    <View style={estilos.blocos}>
      {candidatos.map((c) => (
        <View key={c.alunoId} style={estilos.linha}>
          <Texto variante="subtitulo">Mesmo telefone de {c.nome}</Texto>
          <Botao rotulo="Ligar a este aluno" Icone={Link2} tipo="secundario" tamanho="pequeno" cheio={false} desabilitado={ocupado} aoTocar={() => setALigar({ id: c.alunoId, nome: c.nome })} />
        </View>
      ))}

      <Botao rotulo="É um aluno meu" Icone={UserSearch} tipo="secundario" aoTocar={() => setEscolha(escolha === 'aluno' ? null : 'aluno')} />
      {escolha === 'aluno' ? (
        <View style={estilos.escolha}>
          <Campo rotulo="Nome do aluno" valor={busca} aoMudar={setBusca} autoFocus />
          {alunos.erro ? <MensagemErro texto={textoDoErro(alunos.erro)} erro={alunos.erro} tentarDeNovo={alunos.recarregar} /> : null}
          {alunos.dados && !alunos.dadosDeOutraChave
            ? alunos.dados.itens.length
              ? alunos.dados.itens.map((a) => <ItemDeLista key={a.id} titulo={a.nome} rotulo={`Ligar a ${a.nome}`} desabilitado={ocupado} aoTocar={() => setALigar({ id: a.id, nome: a.nome })} />)
              : <Texto variante="pequeno">Nenhum aluno com esse nome.</Texto>
            : null}
        </View>
      ) : null}

      {pode('INSCRICAO_ALTERAR') && pode('INSCRICAO_LER') ? (
        <>
          <Botao rotulo="Criar interessado" Icone={UserPlus} tipo="secundario" aoTocar={() => setEscolha(escolha === 'interessado' ? null : 'interessado')} />
          {escolha === 'interessado' ? (
            <View style={estilos.escolha}>
              <Campo rotulo="Nome do interessado" valor={nome} aoMudar={setNome} maxLength={120} />
              <Botao rotulo="Salvar interessado" tipo="acao" carregando={ocupado} desabilitado={!nome.trim()} motivo="Escreva o nome."
                aoTocar={() => fazer(criarInteressadoDaConversa(conversa.id, nome.trim()), aoMudar)} />
            </View>
          ) : null}
        </>
      ) : null}

      <Botao rotulo="Contato pessoal, esconder daqui" Icone={EyeOff} tipo="secundario" aoTocar={aoEsconder} />
      <PainelConfirmacao visivel={!!aLigar} titulo={`Ligar a ${aLigar?.nome ?? ''}?`} mensagem="A equipe que vê este aluno passa a ver toda a conversa."
        rotuloConfirmar="Ligar" carregando={ocupado} aoCancelar={() => setALigar(null)}
        aoConfirmar={() => { if (aLigar) fazer(vincularCadastro(conversa.id, { alunoId: aLigar.id }), () => { setALigar(null); aoMudar(); }); }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(1.5) },
  pessoa: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  textos: { flex: 1, minWidth: 0 },
  atalhos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  linha: { gap: espaco(0.5) },
  selo: { flexDirection: 'row' },
  escolha: { gap: espaco(1) },
});
