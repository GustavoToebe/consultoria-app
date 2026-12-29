import { AlignLeft, Bell, Clock, Link2, MapPin, Repeat, Tag, UserRound, X } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { TipoDeCompromisso } from '../../api/agendaTipos';
import type { ResponsavelEquipe } from '../../api/equipeTipos';
import { listarAlunos } from '../../api/rotas';
import {
  ALUNOS_MAXIMO, type ErrosDaRepeticao, type ErrosDoCompromisso, type ErrosDosLembretes, type FormularioDaRepeticao, type FormularioDoCompromisso,
  LIMITES_COMPROMISSO, OPCOES_DO_TIPO_DE_COMPROMISSO, repeticaoDoFormulario, textoDaPrevisao,
} from '../../dominio/agendaPresencial';
import { type FormularioDaRepeticaoDoEvento } from '../../dominio/agendaEvento';
import { quemRecebe, resumoDasNotificacoes, resumoDoHorario, resumoDoLocal } from '../../dominio/agendaLinhas';
import { AVISO_NO_COMPROMISSO } from '../../dominio/googleAgenda';
import { TAMANHO_MAXIMO_LINK } from '../../dominio/links';
import type { LinhaDeLembrete } from '../../dominio/antecedenciaDoLembrete';
import { dataDaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { ListaDeNotificacoes } from './ListaDeNotificacoes';
import type { DaJanela, LinhaDoFormulario, PartesDoFormulario } from './LinhasDoFormulario';
import { CampoDeNotas, CamposDoHorario, DetalhesDaRepeticao, ErroDoCampo, erroDoHorario, SeletorDaRepeticao, textoDaRepeticaoDoFormulario } from './PecasDoFormulario';
import { TABULAR } from './NumeroDoDia';

// O `PainelDeAgendas` importa o erro daqui.
export { ErroDoCampo } from './PecasDoFormulario';

/** O campo do título do evento (`Campo grande`). */
const ALTURA_DO_CAMPO_GRANDE = ALVO_TOQUE + 8;
/** Alunos por página de `GET /alunos` (igual à API). */
const TAMANHO_PAGINA = 30;

interface Props {
  form: FormularioDoCompromisso;
  erros: ErrosDoCompromisso;
  errosDaRepeticao: ErrosDaRepeticao;
  mudar: <K extends keyof FormularioDoCompromisso>(campo: K, valor: FormularioDoCompromisso[K]) => void;
  mudarRepeticao: (r: FormularioDaRepeticao) => void;
  /** Erro de cada notificação, pelo `id` da linha. */
  errosDosLembretes: ErrosDosLembretes;
  mudarLembretes: (lembretes: LinhaDeLembrete[]) => void;
  /** Nome de cada aluno escolhido (a lista da busca muda; o nome fica guardado aqui). */
  nomes: Readonly<Record<string, string>>;
  aoAdicionarAluno: (id: string, nome: string) => void;
  aoRemoverAluno: (id: string) => void;
  responsaveis: readonly ResponsavelEquipe[];
  /** Nome do responsável gravado, quando ele não está entre os ativos (ou a equipe ainda não chegou). */
  nomeDoResponsavel: string | null;
  /** O responsável é quem está criando ("para você"). */
  responsavelEhVoce: boolean;
  comObservacao: boolean;
  hoje: string;
  /** O local e o link vão para o Google do responsável que conectou a conta (a chave do servidor está ligada). */
  noGoogle: boolean;
  /** Avisos que não bloqueiam (aluno ocupado, responsável com outro compromisso). */
  avisos: ReactNode;
}

/**
 * As partes do compromisso com aluno na janela "Criar" (29/12): os alunos em chips no topo, o tipo, o horário com a repetição e
 * as linhas (local e link, observação com "Só a equipe vê", notificações e responsável). Sem título nem dia inteiro (A2: o título é o
 * nome do aluno). A repetição só aparece ao marcar (a API recusa ao remarcar). Toda regra vem de `dominio/`.
 */
export function partesDoCompromisso(p: Props, j: DaJanela): PartesDoFormulario {
  const { form, erros, mudar } = p;
  const largo = j.arranjo === 'largo';
  const r = form.repeticao;
  const { previsao } = repeticaoDoFormulario(r, dataDaTela(form.data) || null);
  const previa = previsao ? (previsao.erro ? previsao.erro.mensagem : textoDaPrevisao(previsao, p.hoje)) : null;
  const mudarRepeticao = (x: FormularioDaRepeticaoDoEvento) => p.mudarRepeticao({ ...x, fim: x.fim === 'NUNCA' ? 'VEZES' : x.fim });
  const { personalizando } = j.digitacao;
  const horario = <CamposDoHorario tipo="compromisso" arranjo={j.arranjo} data={form.data} hora={form.hora} duracao={form.duracao} nomeDaData="Data do compromisso"
    erros={{ data: erros.data, hora: erros.hora, duracao: erros.duracao }} aoMudarData={(t) => mudar('data', t)}
    aoMudarHora={(h) => mudar('hora', h)} aoMudarDuracao={(d) => mudar('duracao', d)} dataTravada={j.travas.data} aoEnviar={j.aoEnviar}
    fimDigitado={j.digitacao.fim} aoMudarFimDigitado={(fim) => j.aoDigitar({ fim })}
    repeticao={j.comRepeticao ? <SeletorDaRepeticao repeticao={r} data={form.data} aoMudar={mudarRepeticao} personalizando={personalizando} aoPersonalizar={(v) => j.aoDigitar({ personalizando: v })} /> : null} />;
  const detalhes = j.comRepeticao && (r.tipo !== 'NENHUMA' || p.errosDaRepeticao.tipo) ? <DetalhesDaRepeticao tipoDoItem="compromisso" repeticao={r} data={form.data} hoje={p.hoje} erros={p.errosDaRepeticao} previa={previa}
    aoMudar={mudarRepeticao} personalizando={personalizando} /> : null;
  const repeticao = j.comRepeticao ? textoDaRepeticaoDoFormulario(r, form.data, p.hoje) : null;
  const tipo = <Escolha<TipoDeCompromisso> descricao="Tipo" chips compacta={j.arranjo === 'celular'} valor={form.tipo} opcoes={[...OPCOES_DO_TIPO_DE_COMPROMISSO]} aoMudar={(t) => mudar('tipo', t)} />;

  const ajudaDoGoogle = p.noGoogle ? AVISO_NO_COMPROMISSO : undefined;
  const campoLocal = <Campo rotulo="Local (opcional)" rotuloOculto valor={form.local} aoMudar={(t) => mudar('local', t)} erro={erros.local}
    maxLength={LIMITES_COMPROMISSO.local} placeholder="Local: sala 2, academia, online" ajuda={ajudaDoGoogle} onSubmitEditing={j.aoEnviar} />;
  const campoLink = <Campo rotulo="Link da chamada (opcional)" rotuloOculto valor={form.linkChamada} aoMudar={(t) => mudar('linkChamada', t)} erro={erros.linkChamada}
    maxLength={TAMANHO_MAXIMO_LINK} placeholder="Link da chamada: https://" ajuda={ajudaDoGoogle} autoCapitalize="none" autoCorrect={false} keyboardType="url" onSubmitEditing={j.aoEnviar} />;
  const local = resumoDoLocal(form.local, form.linkChamada);
  const linhasDoLocal: LinhaDoFormulario[] = largo ? [
    { chave: 'local', Icone: MapPin, nome: 'Local', valor: null, vazio: '', campos: campoLocal },
    { chave: 'link', Icone: Link2, nome: 'Link da chamada', valor: null, vazio: '', campos: campoLink },
  ] : [{ chave: 'local', Icone: MapPin, nome: 'Local', valor: local?.valor ?? null, detalhe: local?.detalhe, vazio: 'Adicionar local ou link da chamada',
    erro: erros.local ?? erros.linkChamada, campos: <>{campoLocal}{campoLink}</> }];
  const notas: LinhaDoFormulario[] = p.comObservacao ? [{ chave: 'notas', Icone: AlignLeft, nome: 'Observação', valor: form.observacao.trim() || null, vazio: 'Adicionar observação', erro: erros.observacao,
    campos: <CampoDeNotas rotulo="Observação (opcional)" rotuloOculto placeholder="Observação" valor={form.observacao} aoMudar={(t) => mudar('observacao', t)}
      erro={erros.observacao} maxLength={LIMITES_COMPROMISSO.observacao} nota="Só a equipe vê. Os alunos não veem a observação." /> }] : [];
  const notificacoes: LinhaDoFormulario = { chave: 'notificacoes', Icone: Bell, nome: 'Notificações', valor: resumoDasNotificacoes(form.lembretes), detalhe: quemRecebe(form.alunoIds.length, p.responsavelEhVoce),
    vazio: 'Adicionar notificação', erro: erros.lembretes ?? Object.values(p.errosDosLembretes)[0],
    campos: <ListaDeNotificacoes lembretes={form.lembretes} erros={p.errosDosLembretes} erroDaLista={erros.lembretes} aoMudar={p.mudarLembretes}
      ajuda="No app do celular, antes do início, para os alunos e o responsável." textoVazio="Sem notificação: ninguém recebe lembrete deste compromisso." /> };
  const nomeDoResponsavel = p.responsaveis.find((x) => x.id === form.responsavelId)?.nome ?? p.nomeDoResponsavel;
  const pessoa: LinhaDoFormulario = { chave: 'pessoa', Icone: UserRound, nome: 'Responsável', valor: form.responsavelId ? nomeDoResponsavel ?? 'Responsável' : null, detalhe: 'Responsável', vazio: 'Escolher o responsável', erro: erros.responsavelId,
    campos: <>
      <EscolhaEmFolha rotulo="Responsável" rotuloFora style={estilos.noConteudo} titulo="Escolher responsável" valor={form.responsavelId} opcoes={p.responsaveis.map((x) => ({ valor: x.id, rotulo: x.nome }))}
        rotuloDoValor={nomeDoResponsavel ?? 'Escolher'} aoMudar={(id) => mudar('responsavelId', id)} textoVazio="Nenhum membro ativo na equipe." />
      {erros.responsavelId ? <ErroDoCampo texto={erros.responsavelId} /> : null}
    </> };

  return {
    topo: <Participantes alunoIds={form.alunoIds} nomes={p.nomes} erro={erros.alunoIds} aoAdicionar={p.aoAdicionarAluno} aoRemover={p.aoRemoverAluno} />,
    tipo, horario, avisos: p.avisos,
    linhas: largo ? [
      ...(detalhes ? [{ chave: 'horario' as const, Icone: Repeat, nome: 'Repetição', valor: null, vazio: '', campos: detalhes }] : []),
      { chave: 'tipo', Icone: Tag, nome: 'Tipo', valor: null, vazio: '', campos: tipo },
      ...linhasDoLocal, notificacoes, pessoa, ...notas,
    ] : [
      { chave: 'horario', Icone: Clock, nome: 'Horário', valor: resumoDoHorario(form, p.hoje, j.arranjo === 'celular'), detalhe: repeticao, vazio: '',
        erro: erroDoHorario('compromisso', form, j.digitacao.fim, [erros.data, erros.hora, erros.duracao, ...Object.values(p.errosDaRepeticao)]), campos: <>{horario}{detalhes}</> },
      ...linhasDoLocal, ...notas, notificacoes, pessoa,
    ],
  };
}

/** Os alunos escolhidos em chips (com remover) e o "Adicionar aluno" com a busca da API, sem repetir e até o máximo. */
function Participantes({ alunoIds, nomes, erro, aoAdicionar, aoRemover }: {
  alunoIds: readonly string[]; nomes: Readonly<Record<string, string>>; erro?: string;
  aoAdicionar: (id: string, nome: string) => void; aoRemover: (id: string) => void;
}) {
  const { cores } = useTema();
  const [busca, setBusca] = useState('');
  const buscaAtrasada = useAtrasado(busca);
  const [pagina, setPagina] = useState(0);
  const alunos = useCarregar(`agenda-alunos:${buscaAtrasada}:${pagina}`, () => listarAlunos({ busca: buscaAtrasada, pagina, situacao: 'ATIVO' }));
  const itens = alunos.dados?.itens ?? [];
  const temMais = !!alunos.dados && pagina * TAMANHO_PAGINA + itens.length < alunos.dados.total;
  const cheio = alunoIds.length >= ALUNOS_MAXIMO;
  const opcoes = itens.filter((a) => !alunoIds.includes(a.id)).map((a) => ({ valor: a.id, rotulo: a.nome }));
  return (
    <View testID="primeiro-bloco" style={estilos.participantes} {...({ dataSet: { primeiroCampo: 'sim' } } as object)}>
      <View style={[estilos.faixa, { borderBottomColor: erro ? cores.perigo : cores.bordaCampo }]}>
        {alunoIds.length ? (
          <View style={estilos.chips} accessibilityRole="list" accessibilityLabel={`Alunos do compromisso, ${alunoIds.length} de ${ALUNOS_MAXIMO}`}>
            {alunoIds.map((id) => {
              const nome = nomes[id] ?? 'Aluno';
              return (
                <View key={id} accessibilityRole="text" style={[estilos.chip, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
                  <IniciaisDePerfil nome={nome} tamanho={28} />
                  <Texto numberOfLines={1} style={estilos.nomeDoChip}>{nome}</Texto>
                  <IconeBotao Icone={X} rotulo={`Remover ${nome}`} aoTocar={() => aoRemover(id)} />
                </View>
              );
            })}
          </View>
        ) : null}
        <View style={estilos.adicionar} {...({ dataSet: { adicionarAluno: 'sim' } } as object)}>
          <EscolhaEmFolha rotulo="Aluno" soTexto titulo="Adicionar aluno" valor="" rotuloDoValor="Adicionar aluno" opcoes={opcoes} desabilitado={cheio}
            aoMudar={(id) => { const a = itens.find((i) => i.id === id); if (a) aoAdicionar(a.id, a.nome); }}
            busca={{ valor: busca, rotulo: 'Buscar aluno', aoMudar: (v) => { setBusca(v); setPagina(0); } }}
            textoVazio={itens.length ? 'Todos os alunos desta busca já estão no compromisso.' : 'Nenhum aluno ativo encontrado.'} carregando={alunos.carregando}
            rodape={<>
              {pagina > 0 || temMais ? <LinhaDeAcoes>
                {pagina > 0 ? <Botao rotulo="Alunos anteriores" tipo="secundario" aoTocar={() => setPagina(pagina - 1)} /> : null}
                {temMais ? <Botao rotulo="Próximos alunos" tipo="secundario" aoTocar={() => setPagina(pagina + 1)} /> : null}
              </LinhaDeAcoes> : null}
              {alunos.erro ? <MensagemErro texto={textoDoErro(alunos.erro)} erro={alunos.erro} tentarDeNovo={alunos.recarregar} /> : null}
            </>} />
        </View>
        {alunoIds.length > 1 ? <Texto variante="pequeno" aria-hidden style={[estilos.contagem, TABULAR]}>{`${alunoIds.length} de ${ALUNOS_MAXIMO}`}</Texto> : null}
      </View>
      {cheio ? <Texto variante="pequeno">{`O compromisso já tem ${ALUNOS_MAXIMO} alunos, o máximo. Remova um para incluir outro.`}</Texto> : null}
      {erro ? <ErroDoCampo texto={erro} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  noConteudo: { alignSelf: 'flex-start' },
  participantes: { gap: espaco(0.5) },
  // A altura e a linha de baixo são as do título do evento (`Campo` grande e sublinhado): trocar o tipo não mexe no resto.
  faixa: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.5), columnGap: espaco(1), minHeight: ALTURA_DO_CAMPO_GRANDE, paddingBottom: espaco(0.5), borderBottomWidth: 2 },
  adicionar: { flexGrow: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.5), columnGap: espaco(1), flexShrink: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), maxWidth: '100%', minHeight: ALVO_TOQUE, paddingLeft: espaco(0.75), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  nomeDoChip: { flexShrink: 1, fontFamily: fontes.semi },
  contagem: { marginLeft: 'auto' },
});
