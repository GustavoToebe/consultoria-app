import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import type { ResponsavelEquipe } from '../../api/equipeTipos';
import type { Origem } from '../../api/inscricoesTipos';
import { criarInscricaoManual } from '../../api/rotas';
import {
  CADASTRO_MANUAL_VAZIO,
  type CadastroManual,
  corpoDoCadastroManual,
  errosDoCadastroManual,
  LIMITES_INSCRICAO,
  OPCOES_ORIGEM,
} from '../../dominio/inscricoes';
import { novoUid } from '../../dominio/uid';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoDeTelefone } from '../../ui/CampoDeTelefone';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { MensagemErro } from '../../ui/Estados';
import { focarPrimeiroComErro, separarErros } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';

const ETAPAS = [{ valor: 'NOVA' as const, rotulo: 'Nova' }, { valor: 'EM_CONTATO' as const, rotulo: 'Em contato' }];
const CAMPOS_COM_ERRO = ['nome', 'whatsapp', 'email', 'instagram'] as const;

/**
 * "Novo interessado": quem chegou fora do link (direct, WhatsApp, indicação presencial). Só nome e WhatsApp são
 * obrigatórios. Montada só enquanto aberta: cada abertura começa em branco; fechar com algo digitado pergunta antes.
 */
export function FolhaNovoInteressado({ responsaveis, euId, aoFechar, aoCriar }: {
  responsaveis: readonly ResponsavelEquipe[];
  /** O responsável começa em quem cadastra. */
  euId: string;
  aoFechar: () => void;
  aoCriar: (id: string) => void;
}) {
  const { avisar } = useAviso();
  const [d, setD] = useState<CadastroManual>(() => ({ ...CADASTRO_MANUAL_VAZIO, responsavelId: euId }));
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [saindo, setSaindo] = useState(false);
  // Um por folha aberta: se a resposta se perder, tentar de novo devolve o que já foi cadastrado.
  const [pedidoId] = useState(novoUid);
  const nome = useRef<TextInput>(null);
  const whatsapp = useRef<TextInput>(null);
  const email = useRef<TextInput>(null);
  const instagram = useRef<TextInput>(null);
  const mudar = <C extends keyof CadastroManual>(campo: C) => (valor: CadastroManual[C]) => {
    setD((atual) => ({ ...atual, [campo]: valor }));
    setErros((atual) => ({ ...atual, [campo]: '' }));
  };

  const sujo = (Object.keys(CADASTRO_MANUAL_VAZIO) as (keyof CadastroManual)[])
    .some((c) => d[c] !== (c === 'responsavelId' ? euId : CADASTRO_MANUAL_VAZIO[c]));
  const opcoesDeResponsavel = responsaveis.map((r) => ({ valor: r.id, rotulo: r.nome }));
  // Equipe ainda chegando (ou sem quem cadastra nela): o botão não fica em "—".
  if (!responsaveis.some((r) => r.id === euId)) opcoesDeResponsavel.unshift({ valor: euId, rotulo: 'Você' });
  const fechar = () => {
    if (salvando) return;
    if (sujo) setSaindo(true);
    else aoFechar();
  };

  const mostrarErros = (campos: Record<string, string>) => {
    setErros(campos);
    focarPrimeiroComErro(campos, CAMPOS_COM_ERRO.map((c) => [c, { nome, whatsapp, email, instagram }[c]] as const));
  };

  const salvar = () => {
    if (salvando) return;
    const invalidos = errosDoCadastroManual(d);
    setErro(null);
    if (Object.keys(invalidos).length) {
      mostrarErros(invalidos);
      return;
    }
    setSalvando(true);
    criarInscricaoManual(corpoDoCadastroManual(d, responsaveis, pedidoId)).then(
      (criada) => {
        avisar('Interessado cadastrado.', 'sucesso');
        aoCriar(criada.id);
      },
      (e: unknown) => {
        setSalvando(false);
        const { campos, geral } = separarErros(e, CAMPOS_COM_ERRO);
        setErro(geral);
        mostrarErros(campos);
      },
    );
  };

  return (
    <Folha visivel titulo="Novo interessado" aoFechar={fechar} telaCheiaNoCelular
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} desabilitado={salvando} />
          <Botao rotulo="Cadastrar" aoTocar={salvar} carregando={salvando} />
        </>
      )}>
      <View style={estilos.corpo}>
        {erro ? <MensagemErro texto={erro} /> : null}
        <Campo ref={nome} rotulo="Nome" valor={d.nome} aoMudar={mudar('nome')} erro={erros.nome} maxLength={LIMITES_INSCRICAO.nome} />
        <CampoDeTelefone ref={whatsapp} rotulo="WhatsApp" rotuloDoPais="País do WhatsApp" valor={d.whatsapp} aoMudar={mudar('whatsapp')} erro={erros.whatsapp} />
        <Campo ref={email} rotulo="E-mail (opcional)" valor={d.email} aoMudar={mudar('email')} erro={erros.email}
          maxLength={LIMITES_INSCRICAO.email} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
        <Campo ref={instagram} rotulo="Instagram (opcional)" valor={d.instagram} aoMudar={mudar('instagram')} erro={erros.instagram}
          maxLength={LIMITES_INSCRICAO.instagram} autoCapitalize="none" autoCorrect={false} placeholder="@usuario" />
        <Escolha rotulo="Etapa inicial" opcoes={ETAPAS} valor={d.situacaoInicial} aoMudar={mudar('situacaoInicial')} />
        <View style={estilos.ladoALado}>
          <EscolhaSuspensa<string> rotulo="Responsável" titulo="Responsável pela inscrição" style={estilos.metade}
            opcoes={opcoesDeResponsavel} valor={d.responsavelId} aoMudar={mudar('responsavelId')} />
          <EscolhaSuspensa<Origem | ''> rotulo="Origem" titulo="Origem da inscrição" semBusca style={estilos.metade}
            opcoes={[{ valor: '', rotulo: 'Não informada' }, ...OPCOES_ORIGEM]} valor={d.origem} aoMudar={mudar('origem')} />
        </View>
        <Campo rotulo="Objetivo (opcional)" valor={d.objetivo} aoMudar={mudar('objetivo')} maxLength={LIMITES_INSCRICAO.objetivo} linhas={2} />
        <Campo rotulo="Nota inicial (opcional)" valor={d.notaInicial} aoMudar={mudar('notaInicial')} maxLength={LIMITES_INSCRICAO.notaInicial} linhas={2} />
      </View>
      <PainelConfirmacao visivel={saindo} variante="saida" titulo="Sair sem salvar?" mensagem="O que você digitou neste cadastro será perdido."
        rotuloConfirmar="Sair sem salvar" rotuloCancelar="Continuar editando" aoConfirmar={aoFechar} aoCancelar={() => setSaindo(false)} />
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  ladoALado: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  metade: { flexGrow: 1, flexBasis: 200, minWidth: 0 },
});
