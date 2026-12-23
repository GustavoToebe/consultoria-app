import { X } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { TipoDeCompromisso } from '../../api/agendaTipos';
import type { ResponsavelEquipe } from '../../api/equipeTipos';
import { listarAlunos } from '../../api/rotas';
import {
  ALUNOS_MAXIMO, type ErrosDaRepeticao, type ErrosDoCompromisso, type ErrosDosLembretes, type FormularioDaRepeticao, type FormularioDoCompromisso,
  LIMITES_COMPROMISSO, OPCOES_DO_TIPO_DE_COMPROMISSO, repeticaoDoFormulario, textoDaPrevisao,
} from '../../dominio/agendaPresencial';
import { TAMANHO_MAXIMO_LINK } from '../../dominio/links';
import type { TravasDoEscopo } from '../../dominio/agendaRepeticao';
import type { LinhaDeLembrete } from '../../dominio/antecedenciaDoLembrete';
import { dataDaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Grade } from '../../ui/Grade';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { ListaDeNotificacoes } from './ListaDeNotificacoes';
import { CampoDeNotas, CamposDoHorario, ErroDoCampo, RepeticaoDoFormulario, TituloDaParte } from './PecasDoFormulario';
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
  /** Nome do responsável gravado, quando ele não está mais entre os ativos. */
  nomeDoResponsavel: string | null;
  comObservacao: boolean;
  /** A repetição só aparece ao marcar um compromisso novo (a API recusa repetição ao remarcar). */
  comRepeticao: boolean;
  hoje: string;
  /** Avisos que não bloqueiam (aluno ocupado, responsável com outro compromisso), logo depois do horário. */
  avisos?: ReactNode;
  /** O que o escopo da série trava (a data fora de "Só este"). */
  travas: TravasDoEscopo;
  /** Enter num campo de uma linha salva. */
  aoEnviar: () => void;
}

/**
 * Campos do compromisso com aluno no editor unificado (30/11), com a mesma estrutura do evento (21/12, trocar o tipo não mexe
 * na janela): o primeiro bloco são os alunos (em chips, "1 de 20"), no lugar e no tamanho do título do evento; "Quando" (data,
 * início e fim digitáveis com atalhos, repetição ao marcar e os avisos) à esquerda; "Detalhes" (tipo, responsável, local, observação
 * com "Só a equipe vê" e as notificações) à direita, uma coluna só abaixo de 760 px. Sem título nem dia inteiro (A2: o título
 * é o nome do aluno). Os botões ficam no rodapé da folha. Toda regra vem de `dominio/agendaPresencial`, `agendaHorario` e
 * `agendaRepeticao`.
 */
export function CamposDoCompromisso(p: Props) {
  const { form, erros, mudar } = p;
  const r = form.repeticao;
  const opcoesResponsavel = p.responsaveis.map((x) => ({ valor: x.id, rotulo: x.nome }));
  const { previsao } = repeticaoDoFormulario(r, dataDaTela(form.data) || null);
  const previa = previsao ? (previsao.erro ? previsao.erro.mensagem : textoDaPrevisao(previsao, p.hoje)) : null;
  return (
    <View style={estilos.parte}>
    <Participantes alunoIds={form.alunoIds} nomes={p.nomes} erro={erros.alunoIds} aoAdicionar={p.aoAdicionarAluno} aoRemover={p.aoRemoverAluno} />
    <Grade gap={espaco(3)} alinhar="inicio">
      <View style={estilos.parte}>
        <TituloDaParte texto="Quando" />
        <CamposDoHorario tipo="compromisso" data={form.data} hora={form.hora} duracao={form.duracao} nomeDaData="Data do compromisso"
          erros={{ data: erros.data, hora: erros.hora, duracao: erros.duracao }} aoMudarData={(t) => mudar('data', t)}
          aoMudarHora={(h) => mudar('hora', h)} aoMudarDuracao={(d) => mudar('duracao', d)} dataTravada={p.travas.data} aoEnviar={p.aoEnviar} />
        {p.comRepeticao ? <RepeticaoDoFormulario tipoDoItem="compromisso" repeticao={r} data={form.data} hoje={p.hoje} erros={p.errosDaRepeticao}
          previa={previa} aoMudar={(x) => p.mudarRepeticao({ ...x, fim: x.fim === 'NUNCA' ? 'VEZES' : x.fim })} /> : null}
        {p.avisos}
      </View>
      <View style={estilos.parte}>
        <TituloDaParte texto="Detalhes" />
        <TipoDoCompromisso valor={form.tipo} aoMudar={(t) => mudar('tipo', t)} />
        <View style={estilos.grupo}>
          <EscolhaEmFolha rotulo="Responsável" titulo="Escolher responsável" valor={form.responsavelId} opcoes={opcoesResponsavel}
            rotuloDoValor={p.nomeDoResponsavel ?? 'Escolher'} aoMudar={(id) => mudar('responsavelId', id)} textoVazio="Nenhum membro ativo na equipe." />
          {erros.responsavelId ? <ErroDoCampo texto={erros.responsavelId} /> : null}
        </View>
        <Campo rotulo="Local (opcional)" valor={form.local} aoMudar={(t) => mudar('local', t)} erro={erros.local}
          maxLength={LIMITES_COMPROMISSO.local} placeholder="Ex.: Sala 2, academia, online" onSubmitEditing={p.aoEnviar} />
        <Campo rotulo="Link da chamada (opcional)" valor={form.linkChamada} aoMudar={(t) => mudar('linkChamada', t)} erro={erros.linkChamada}
          maxLength={TAMANHO_MAXIMO_LINK} placeholder="https://" autoCapitalize="none" autoCorrect={false} keyboardType="url" onSubmitEditing={p.aoEnviar} />
        {p.comObservacao ? <CampoDeNotas rotulo="Observação (opcional)" valor={form.observacao} aoMudar={(t) => mudar('observacao', t)}
          erro={erros.observacao} maxLength={LIMITES_COMPROMISSO.observacao} nota="Só a equipe vê. Os alunos não veem a observação." /> : null}
        <ListaDeNotificacoes lembretes={form.lembretes} erros={p.errosDosLembretes} erroDaLista={erros.lembretes} aoMudar={p.mudarLembretes}
          ajuda="No app do celular, antes do início, para os alunos e o responsável."
          textoVazio="Sem notificação: ninguém recebe lembrete deste compromisso." />
      </View>
    </Grade>
    </View>
  );
}

/** Consulta, Retorno, Avaliação ou Outro. */
export function TipoDoCompromisso({ valor, aoMudar }: { valor: TipoDeCompromisso; aoMudar: (t: TipoDeCompromisso) => void }) {
  return <Escolha<TipoDeCompromisso> rotulo="Tipo" valor={valor} opcoes={[...OPCOES_DO_TIPO_DE_COMPROMISSO]} aoMudar={aoMudar} />;
}

/** Os alunos escolhidos em chips (com remover) e o "Adicionar" com a busca da API, sem repetir e até o máximo. */
export function Participantes({ alunoIds, nomes, erro, aoAdicionar, aoRemover }: {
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
    <View testID="primeiro-bloco" style={estilos.participantes}>
      {/* Só os números em fonte numérica; o resto fica na fonte do texto. */}
      <Texto variante="rotulo" cor={cores.texto} style={TABULAR}>{`Alunos · ${alunoIds.length} de ${ALUNOS_MAXIMO}`}</Texto>
      {/* Os chips e o "Adicionar" na mesma faixa, com a altura do campo do título do evento. */}
      <View style={estilos.faixa}>
      {alunoIds.length ? (
        <View style={estilos.chips} accessibilityRole="list" accessibilityLabel="Alunos do compromisso">
          {alunoIds.map((id) => {
            const nome = nomes[id] ?? 'Aluno';
            return (
              <View key={id} accessibilityRole="text" style={[estilos.chip, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
                <Texto numberOfLines={1} style={estilos.nomeDoChip}>{nome}</Texto>
                <IconeBotao Icone={X} rotulo={`Remover ${nome}`} aoTocar={() => aoRemover(id)} />
              </View>
            );
          })}
        </View>
      ) : null}
      <EscolhaEmFolha rotulo="Aluno" titulo="Adicionar aluno" valor="" rotuloDoValor="Adicionar" opcoes={opcoes} desabilitado={cheio} style={alunoIds.length ? estilos.adicionar : estilos.adicionarSozinho}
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
      {cheio ? <Texto variante="pequeno">{`O compromisso já tem ${ALUNOS_MAXIMO} alunos, o máximo. Remova um para incluir outro.`}</Texto> : null}
      {erro ? <ErroDoCampo texto={erro} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  parte: { gap: espaco(2) },
  grupo: { gap: espaco(1) },
  // O vão entre o rótulo e o campo é o do `Campo`; a altura da faixa, a do campo grande do título.
  participantes: { gap: espaco(0.5) },
  faixa: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), minHeight: ALTURA_DO_CAMPO_GRANDE },
  adicionar: { minHeight: ALTURA_DO_CAMPO_GRANDE },
  adicionarSozinho: { minHeight: ALTURA_DO_CAMPO_GRANDE, flexGrow: 1, maxWidth: '100%' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), flexShrink: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%', minHeight: ALVO_TOQUE, paddingLeft: espaco(1.5), borderWidth: 1, borderRadius: RAIO },
  nomeDoChip: { flexShrink: 1 },
});
