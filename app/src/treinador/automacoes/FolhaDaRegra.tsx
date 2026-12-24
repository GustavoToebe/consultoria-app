import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { criarRegra, salvarRegra, type RegraDeAutomacao } from '../../api/automacoes';
import { listarAlunos } from '../../api/rotas';
import { listarTagsDeAlunos } from '../../api/tagsDeAlunos';
import {
  CANAL, corpoDaRegra, DIAS_DA_SEMANA, EVENTOS, HORAS, MAXIMO_DO_TEXTO, MODELOS, MODOS, NOME_DO_TESTE, previaDaMensagem, PUBLICOS,
  rascunhoDaRegra, rascunhoVazio, salvarDesliga, type CampoDaRegra, type Rascunho,
} from '../../dominio/automacoes';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { textoDoErro } from '../../ui/erros';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { MensagemErro } from '../../ui/Estados';
import { Folha, LARGURA_FOLHA } from '../../ui/Folha';
import { SelecaoMultiplaSuspensa } from '../../ui/SelecaoMultiplaSuspensa';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

async function alunosAtivos() {
  const todos: { valor: string; rotulo: string }[] = [];
  // shortcut: lê os ativos inteiros (até 50 páginas de 100); trocar por busca no servidor quando uma consultoria passar disso.
  for (let pagina = 0; pagina < 50; pagina++) {
    const r = await listarAlunos({ situacao: 'ATIVO', meus: false, pagina, tamanho: 100 });
    todos.push(...r.itens.map((a) => ({ valor: a.id, rotulo: a.nome })));
    if (r.itens.length === 0 || todos.length >= r.total) break;
  }
  return todos;
}

/**
 * Criar (de um modelo ou do zero) ou editar uma automação. Salvar não liga: ligar é um passo à parte, na lista. Mudar quem recebe,
 * os dias, o modo ou o texto de uma ligada a desliga, e a folha avisa antes.
 */
export function FolhaDaRegra({ regra, consultoria, aoFechar, aoSalvar }: {
  regra: RegraDeAutomacao | null; consultoria: string | null | undefined; aoFechar: () => void;
  aoSalvar: (salva: RegraDeAutomacao) => void;
}) {
  const { cores } = useTema();
  const [inicial] = useState<Rascunho>(() => (regra ? rascunhoDaRegra(regra) : rascunhoVazio()));
  const [r, setR] = useState(inicial);
  const [modelo, setModelo] = useState<string>('zero');
  const [erros, setErros] = useState<Partial<Record<CampoDaRegra, string>>>({});
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const { fechar, aviso: perguntaDeSaida } = useFecharComAviso(true, JSON.stringify(r) !== JSON.stringify(inicial), aoFechar);
  const tags = useCarregar(r.publico === 'TAG' ? 'automacoes-tags' : null, () => listarTagsDeAlunos());
  const alunos = useCarregar(r.publico === 'ALUNOS' ? 'automacoes-alunos' : null, () => alunosAtivos());
  const desliga = !!regra?.ativa && salvarDesliga(inicial, r);

  const mudar = (parte: Partial<Rascunho>) => { setR((atual) => ({ ...atual, ...parte })); setErros({}); setFalha(null); };
  const escolherModelo = (chave: string) => {
    setModelo(chave);
    mudar({ ...(MODELOS.find((m) => m.chave === chave)?.rascunho ?? rascunhoVazio()) });
  };

  const salvar = () => {
    if (salvando) return;
    const feito = corpoDaRegra(r, regra?.versao ?? null);
    if ('erros' in feito) { setErros(feito.erros); return; }
    setSalvando(true);
    (regra ? salvarRegra(regra.id, feito.corpo) : criarRegra(feito.corpo)).then(
      aoSalvar,
      (e: unknown) => { setSalvando(false); setFalha(textoDoErro(e)); },
    );
  };

  return (
    <Folha visivel titulo={regra ? 'Editar automação' : 'Nova automação'} aoFechar={fechar} largura={LARGURA_FOLHA}
      statusDoRodape={falha ? <MensagemDeErro erro={falha} /> : desliga ? (
        <Texto variante="pequeno">Salvar desliga esta automação e cancela os avisos em revisão. Depois, ligue de novo na lista.</Texto>
      ) : undefined}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
          <Botao rotulo="Salvar" carregando={salvando} aoTocar={salvar} />
        </>
      )}>
      <View style={estilos.form}>
        {regra ? null : (
          <ChipsDeUmaOpcao<string> rotulo="Começar de" valor={modelo} aoMudar={escolherModelo}
            opcoes={[{ valor: 'zero', rotulo: 'Do zero' }, ...MODELOS.map((m) => ({ valor: m.chave, rotulo: m.rotulo }))]} />
        )}
        <Campo rotulo="Nome (só a equipe vê)" valor={r.nome} aoMudar={(nome) => mudar({ nome })} maxLength={80} erro={erros.nome} />

        <Texto variante="bloco" role="heading" aria-level={3}>Quem recebe</Texto>
        <EscolhaSuspensa rotulo="Para quem" semBusca valor={r.publico} opcoes={PUBLICOS} aoMudar={(publico) => mudar({ publico })} />
        {r.publico === 'TAG' ? (
          <>
            {tags.erro ? <MensagemErro texto={textoDoErro(tags.erro)} erro={tags.erro} tentarDeNovo={tags.recarregar} /> : null}
            <EscolhaSuspensa<string | null> rotulo="Turma (tag)" valor={r.tagId} aoMudar={(tagId) => mudar({ tagId })}
              opcoes={(tags.dados ?? []).map((t) => ({ valor: t.id, rotulo: t.nome }))} textoVazio="Nenhuma tag cadastrada." />
            {erros.tagId ? <MensagemDeErro erro={erros.tagId} /> : null}
          </>
        ) : null}
        {r.publico === 'ALUNOS' ? (
          <>
            {alunos.erro ? <MensagemErro texto={textoDoErro(alunos.erro)} erro={alunos.erro} tentarDeNovo={alunos.recarregar} /> : null}
            <SelecaoMultiplaSuspensa rotulo="Alunos" rotuloDeTodos={alunos.dados ? 'Nenhum escolhido' : 'Carregando…'} rotuloDaBusca="Buscar aluno"
              opcoes={alunos.dados ?? []} marcados={new Set(r.alunos)} aoMudar={(m) => mudar({ alunos: [...m] })} />
            {erros.alunos ? <MensagemDeErro erro={erros.alunos} /> : null}
          </>
        ) : null}

        <Texto variante="bloco" role="heading" aria-level={3}>O quê</Texto>
        <EscolhaEmCartoes rotulo="Como sai" valor={r.modo} opcoes={MODOS} aoMudar={(modo) => mudar({ modo })} />
        <Campo rotulo="Mensagem" valor={r.texto} aoMudar={(texto) => mudar({ texto })} linhas={4} maxLength={MAXIMO_DO_TEXTO} erro={erros.texto}
          ajuda={r.evento === 'SEM_TREINO' ? 'Use {primeiro_nome}, {consultoria} e {dias}.' : 'Use {primeiro_nome} e {consultoria}.'} />
        <View style={[estilos.previa, { borderColor: cores.borda, backgroundColor: cores.superficie2 }]}>
          <Texto variante="pequeno">{`Teste com aluno fictício (${NOME_DO_TESTE}), nada é enviado`}</Texto>
          <Texto>{previaDaMensagem(r.texto, consultoria, r.dias) || 'Escreva a mensagem para ver a prévia.'}</Texto>
        </View>
        <Texto variante="pequeno">{`Canal: ${CANAL}`}</Texto>

        <Texto variante="bloco" role="heading" aria-level={3}>Quando</Texto>
        <EscolhaSuspensa rotulo="Quando acontecer" semBusca valor={r.evento} opcoes={EVENTOS} aoMudar={(evento) => mudar({ evento })}
          desabilitado={!!regra} motivo={regra ? 'O evento não muda depois de criada.' : undefined} />
        {r.evento === 'SEM_TREINO' ? (
          <Campo rotulo="Dias sem registrar treino" valor={r.dias} aoMudar={(dias) => mudar({ dias })} numerico keyboardType="number-pad" maxLength={3} erro={erros.dias} />
        ) : null}
        {r.evento === 'PERGUNTA_SEMANAL' ? (
          <EscolhaSuspensa rotulo="Dia da semana" semBusca valor={r.diaDaSemana} opcoes={DIAS_DA_SEMANA} aoMudar={(diaDaSemana) => mudar({ diaDaSemana })} />
        ) : null}
        <EscolhaSuspensa rotulo="Enviar a partir de (horário de Brasília, até 21h)" semBusca valor={r.hora} opcoes={HORAS} aoMudar={(hora) => mudar({ hora })} />
        <Texto variante="pequeno">Salvar não liga. Ao ligar, você vê os próximos destinatários antes de confirmar.</Texto>
      </View>
      {perguntaDeSaida}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  form: { gap: espaco(2) },
  previa: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.5) },
});
