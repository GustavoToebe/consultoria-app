import { Check, Clock, Repeat, UserRound } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { PessoaDaTarefa, Tarefa } from '../../api/tipos';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { horaValida, opcoesDoInicio } from '../../dominio/agendaPresencial';
import { dataParaTela } from '../../dominio/formatos';
import { escalar } from '../../dominio/preferencias';
import {
  analisarTarefa, diasDaTarefa, type ErrosDaTarefa, formularioDaTarefa, mudarHora, mudarRepeticao, OBSERVACAO_MAXIMA, OPCOES_DA_REPETICAO_DA_TAREFA,
  resumoDaRepeticaoDaTarefa, resumoDoQuando, tirarData, TITULO_MAXIMO,
} from '../../dominio/tarefas';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { AtalhoDeData } from '../../ui/AtalhoDeData';
import { Botao } from '../../ui/Botao';
import { buscarNaRede } from '../../ui/cacheDaSessao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoData } from '../../ui/Campos';
import { ContadorDeCaracteres } from '../../ui/ContadorDeCaracteres';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, separarErros, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { CampoDeHora } from '../agenda/CampoDeHora';
import { type ChaveDaLinha, type LinhaDoFormulario, LinhasDoFormulario } from '../agenda/LinhasDoFormulario';
import { DiasDaSemana } from '../agenda/PecasDoFormulario';
import { CampoDaPessoa, useTiposDePessoa } from './CampoDaPessoa';
import { usePedidoDaTarefa } from './usePedidoDaTarefa';
import { buscarTarefas, CHAVE_DAS_TAREFAS, useTarefas } from './useTarefas';

type Erros = ErrosDaTarefa & { inscricaoId?: string };
const CAMPOS = ['titulo', 'observacao', 'data', 'hora', 'repeticao', 'diasDaSemana', 'inscricaoId'];

/** Leva o foco ao primeiro campo com erro; os dias e a lista da repetição não têm `aria-invalid`, então vai à primeira opção. */
function focarErro({ repeticao, diasDaSemana }: Erros) {
  if (Platform.OS !== 'web') return;
  const alvos = ['[aria-invalid="true"]', repeticao ? '[data-campos="repeticao"] [role="radio"]' : null, diasDaSemana ? '[data-campos="repeticao"] [role="checkbox"]' : null];
  setTimeout(() => document.querySelector<HTMLElement>(alvos.filter(Boolean).map((a) => `[data-folha-da-tarefa] ${a}`).join(','))?.focus(), 0);
}

/**
 * Criar e editar uma tarefa: título, pessoa, quando, repetição e observação, com as linhas da janela "Criar" da Agenda. Não há
 * excluir: a tarefa sai da lista concluída. O conflito (salva em outra janela) deixa o que foi escrito e oferece a versão atual.
 */
export function FolhaDaTarefa({ tarefa = null, inicial, aoFechar, aoSalvar }: {
  tarefa?: Tarefa | null; inicial?: { titulo?: string; pessoa?: PessoaDaTarefa }; aoFechar: () => void; aoSalvar: (tarefa: Tarefa) => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { fatorTexto } = useTema();
  const { criar, alterar } = useTarefas();
  const { pedido } = usePedidoDaTarefa();
  const tipos = useTiposDePessoa();
  // A versão que a folha abriu: a lista pode ser relida com a folha aberta, e salvar por cima apagaria a mudança do outro lado.
  const [base, setBase] = useState(() => ({ tarefa, form: formularioDaTarefa(tarefa, inicial) }));
  const [form, setForm] = useState(base.form);
  const [abertas, setAbertas] = useState<readonly ChaveDaLinha[]>([]);
  const [tentou, setTentou] = useState(false);
  const [saiuDaHora, setSaiuDaHora] = useState(false);
  const [doServidor, setDoServidor] = useState<Erros>({});
  const [erro, setErro] = useState<unknown>(null);
  const [ocupado, setOcupado] = useState<'salvar' | 'atualizar' | null>(null);
  const { fechar, aviso } = useFecharComAviso(true, JSON.stringify(form) !== JSON.stringify(base.form), aoFechar);

  const { dados, erros: daTela } = analisarTarefa(form, hoje);
  const erros: Erros = { ...(tentou ? daTela : saiuDaHora && daTela?.hora ? { hora: daTela.hora } : null), ...doServidor };
  const mudar = (novo: typeof form) => { setForm(novo); setDoServidor({}); };
  const alternar = (chave: ChaveDaLinha) => setAbertas((a) => (a.includes(chave) ? a.filter((c) => c !== chave) : [...a, chave]));

  const mostrarErros = (e: Erros) => {
    setAbertas((a) => [...new Set<ChaveDaLinha>([
      ...a, ...(e.data || e.hora ? ['horario' as const] : []), ...(e.repeticao || e.diasDaSemana ? ['repeticao' as const] : []), ...(e.inscricaoId ? ['pessoa' as const] : []),
    ])]);
    focarErro(e);
  };

  const salvar = async () => {
    if (ocupado) return;
    setTentou(true);
    setErro(null);
    if (!dados) { mostrarErros(daTela); return; }
    setOcupado('salvar');
    try {
      aoSalvar(await (base.tarefa ? alterar(base.tarefa.id, { ...dados, versao: base.tarefa.versao }) : criar(pedido(dados))));
    } catch (e) {
      const { campos, geral } = separarErros(e, CAMPOS);
      setOcupado(null);
      setDoServidor(campos);
      setErro(geral ? e : null);
      if (Object.keys(campos).length) mostrarErros(campos);
    }
  };

  const conflito = codigoApi(erro) === 'CONFLITO_EDICAO';
  const carregarAtual = async () => {
    if (ocupado) return;
    setOcupado('atualizar');
    try {
      const atual = (await buscarNaRede(CHAVE_DAS_TAREFAS, buscarTarefas)).find((t) => t.id === base.tarefa?.id);
      if (!atual) { aoFechar(); return; }
      const novo = formularioDaTarefa(atual);
      setBase({ tarefa: atual, form: novo });
      mudar(novo);
      setErro(null);
    } catch (e) {
      setErro(e);
    }
    setOcupado(null);
  };

  const semAcesso = !!form.pessoa && !form.pessoa.id;
  const tipoDaPessoa = form.pessoa?.tipo === 'INTERESSADO' ? 'Interessado' : 'Aluno';
  const linhas: LinhaDoFormulario[] = [
    ...(form.pessoa || tipos.length ? [{
      chave: 'pessoa' as const, Icone: UserRound, nome: form.pessoa ? tipoDaPessoa : 'Pessoa', valor: form.pessoa ? form.pessoa.nome ?? `${tipoDaPessoa} sem acesso` : null,
      detalhe: form.pessoa?.nome ? tipoDaPessoa : null,
      vazio: tipos.length > 1 ? 'Ligar a um aluno ou interessado' : `Ligar a um ${tipos[0]?.rotulo.toLowerCase()}`, erro: erros.inscricaoId,
      campos: (
        <>
          {semAcesso ? <Texto variante="suave">{`Você não tem mais acesso a esta pessoa. Ela continua ligada à tarefa${tipos.length ? ', a não ser que você escolha outra' : ''}.`}</Texto> : null}
          {tipos.length ? <CampoDaPessoa pessoa={form.pessoa} aoMudar={(pessoa) => mudar({ ...form, pessoa })} /> : null}
          {erros.inscricaoId ? <MensagemDeErro erro={erros.inscricaoId} /> : null}
          {/* Tirar a escolhida devolve o vínculo que não se vê: sem ninguém no corpo, a API o mantém. */}
          {form.pessoa?.id ? <Botao rotulo={`Tirar ${tipoDaPessoa.toLowerCase()}`} tipo="secundario" aoTocar={() => mudar({ ...form, pessoa: base.form.pessoa?.id ? null : base.form.pessoa })} style={estilos.noConteudo} /> : null}
        </>
      ),
    }] : []),
    {
      chave: 'horario', Icone: Clock, nome: 'Quando', valor: resumoDoQuando(form, hoje), vazio: 'Escolher o dia e a hora', erro: erros.data ?? erros.hora,
      campos: (
        <>
          <View style={estilos.quando}>
            <View style={{ width: escalar(232, fatorTexto), maxWidth: '100%' }}>
              <CampoData rotulo="Dia" regra="PLANEJAMENTO" valor={form.data} aoMudar={(data) => mudar({ ...form, data })} erro={erros.data}
                acaoExtra={<AtalhoDeData rotulo="Hoje" rotuloAcessivel="Dia: hoje" aoTocar={() => mudar({ ...form, data: dataParaTela(hoje) })} />} />
            </View>
            <View style={estilos.hora}>
              <Texto variante="rotulo" aria-hidden>Hora (opcional)</Texto>
              <CampoDeHora rotulo="Hora" titulo="Hora (Brasília)" texto={form.hora} aoDigitar={(h) => { setSaiuDaHora(false); mudar(mudarHora(form, h, hoje)); }}
                aoSair={() => setSaiuDaHora(true)} opcoes={opcoesDoInicio(horaValida(form.hora) ? form.hora : undefined).map((o) => ({ valor: o.valor, hora: o.valor }))}
                atual={form.hora} aoEscolher={(h) => mudar(mudarHora(form, h, hoje))} erro={erros.hora} aoEnviar={salvar} />
            </View>
          </View>
          {erros.hora ? <MensagemDeErro erro={`Hora: ${erros.hora}`} /> : null}
          <Texto variante="pequeno">Com hora, o computador avisa quando ela chega, com o aplicativo aberto.</Texto>
          {form.data ? <Botao rotulo="Tirar a data" tipo="secundario" aoTocar={() => mudar(tirarData(form))} style={estilos.noConteudo} /> : null}
        </>
      ),
    },
    {
      chave: 'repeticao', Icone: Repeat, nome: 'Repetir', valor: resumoDaRepeticaoDaTarefa(form), vazio: 'Não repete', erro: erros.repeticao ?? erros.diasDaSemana,
      campos: (
        <>
          <Escolha rotulo="Repetir" chips opcoes={OPCOES_DA_REPETICAO_DA_TAREFA} valor={form.repeticao} erro={erros.repeticao} aoMudar={(r) => mudar(mudarRepeticao(form, r, hoje))} />
          {form.repeticao === 'SEMANAL' ? <DiasDaSemana dias={diasDaTarefa(form)} aoMudar={(dias) => mudar({ ...form, dias })} /> : null}
          {erros.diasDaSemana ? <MensagemDeErro erro={erros.diasDaSemana} /> : null}
          {form.repeticao !== 'NUNCA' ? <Texto variante="pequeno">Ao concluir, a próxima entra na lista.</Texto> : null}
        </>
      ),
    },
  ];

  return (
    <Folha visivel titulo={base.tarefa ? 'Tarefa' : 'Nova tarefa'} aoFechar={fechar} telaCheiaNoCelular
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
        <Botao rotulo="Salvar" Icone={Check} aoTocar={salvar} carregando={ocupado === 'salvar'} />
      </>}>
      <View style={estilos.corpo} {...({ dataSet: { folhaDaTarefa: '' } } as object)}>
        <Campo rotulo="Título" valor={form.titulo} aoMudar={(titulo) => mudar({ ...form, titulo })} erro={erros.titulo} maxLength={TITULO_MAXIMO} autoFocus={!tarefa} autoComplete="off" onSubmitEditing={salvar} />
        <LinhasDoFormulario linhas={linhas} abertas={abertas} aoAlternar={alternar} />
        <View style={estilos.nota}>
          <Campo rotulo="Observação (opcional)" valor={form.observacao} aoMudar={(observacao) => mudar({ ...form, observacao })} erro={erros.observacao} maxLength={OBSERVACAO_MAXIMA} linhas={3} />
          <ContadorDeCaracteres usados={form.observacao.length} maximo={OBSERVACAO_MAXIMA} />
        </View>
        {erro ? <MensagemErro texto={conflito ? 'Esta tarefa foi alterada em outra janela. Carregar a versão atual troca o que você escreveu aqui.' : textoDoErro(erro)}
          acao={conflito ? { rotulo: 'Carregar a versão atual', aoTocar: () => void carregarAtual() } : undefined} /> : null}
      </View>
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  quando: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(1.5) },
  hora: { gap: espaco(0.5) },
  noConteudo: { alignSelf: 'flex-start' },
  nota: { gap: espaco(0.25) },
});
