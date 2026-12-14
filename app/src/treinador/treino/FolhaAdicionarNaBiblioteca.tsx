import { ArrowLeft } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { criarExercicio, listarExercicios } from '../../api/rotas';
import type { Exercicio, ExercicioPlano } from '../../api/tipos';
import { mesmoNomeNaBiblioteca, modalidadeDoNovo, nomeOcupadoNoOutroLado } from '../../dominio/adicionarNaBiblioteca';
import { contarNomes, LIMITE_DO_NOME } from '../../dominio/opcoesDoExercicio';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { Carregando, MensagemErro } from '../../ui/Estados';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { Texto } from '../../ui/Texto';
import { CHAVE_DOS_EXERCICIOS } from '../plano/cacheDosPlanos';

/**
 * Depois de vincular: `nome` é o do treino (as ocorrências do rascunho com ele ganham o vínculo, `vincularNaBiblioteca`),
 * `criado` diz se o exercício acabou de entrar na biblioteca. Quem chama aplica a regra com o "Desfazer" no aviso.
 */
export type AoVincularNaBiblioteca = (nome: string, exercicio: Exercicio, criado: boolean) => void;

/**
 * "Adicionar à biblioteca" do exercício "Sem grupo" (D6, 14/12). Quem abre é o editor (como a `FolhaBiblioteca`), pelo
 * botão do cartão, da linha do Simples e dos Resumos, que só aparece com `BIBLIOTECA_ALTERAR` e o editor liberado para
 * escrita; a peça de exibição não importa esta folha. `exercicios`: os fora da biblioteca e com nome
 * (`exerciciosForaDaBiblioteca`, ou o do cartão). Com vários nomes (vinda do Resumo), escolher qual primeiro; com o nome
 * já na biblioteca (mesma chave, mesmo lado cardio/musculação), "Vincular agora"; senão o grupo muscular em chips (ou digitado) e "Adicionar e vincular", que
 * cria por `POST /exercicios` e põe o novo no cache da biblioteca (o grupo aparece no editor sem buscar de novo). O cardio
 * entra sem grupo (a API não grava grupo no cardio). 409 de nome em uso recarrega a biblioteca: o "Vincular agora" aparece.
 * Nome ocupado do outro lado (cardio × musculação, `nomeOcupadoNoOutroLado`): não há vínculo nem criação possível, então a
 * folha explica e fica só o "Cancelar" (antes ou depois do 409).
 */
export function FolhaAdicionarNaBiblioteca({ exercicios, aoVincular, aoFechar }: {
  exercicios: readonly ExercicioPlano[];
  aoVincular: AoVincularNaBiblioteca;
  aoFechar: () => void;
}) {
  const [escolhidoUid, setEscolhidoUid] = useState<string | null>(exercicios.length === 1 ? exercicios[0].uid : null);
  const alvo = exercicios.find((e) => e.uid === escolhidoUid) ?? null;
  const biblioteca = useCarregarDaSessao(CHAVE_DOS_EXERCICIOS, () => listarExercicios());
  const lista = biblioteca.dados;
  const [chip, setChip] = useState<string | null>(null);
  const [outro, setOutro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);

  const escolher = (uid: string | null) => { setEscolhidoUid(uid); setChip(null); setOutro(''); setErro(null); };
  const concluir = (exercicio: Exercicio, criado: boolean) => { aoFechar(); if (alvo) aoVincular(alvo.nome.trim(), exercicio, criado); };

  const cardio = alvo?.modalidade === 'CARDIO';
  const existente = alvo && lista ? mesmoNomeNaBiblioteca(alvo, lista) : null;
  const ocupado = alvo && lista && !existente ? nomeOcupadoNoOutroLado(alvo, lista) : null;
  const grupo = outro.replace(/\s+/g, ' ').trim() || chip;
  const grupos = contarNomes((lista ?? []).filter((x) => x.modalidade !== 'CARDIO').map((x) => x.grupoMuscular));

  const criar = async () => {
    if (!alvo || enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      const novo = await criarExercicio({
        nome: alvo.nome.trim(), grupoMuscular: cardio ? null : grupo, equipamento: null, modalidade: modalidadeDoNovo(alvo), videoUrl: null, observacoes: null,
      });
      biblioteca.definir([...(lista ?? []), novo]);
      concluir(novo, true);
    } catch (e) {
      setEnviando(false);
      setErro(e);
      // Da rede, não do cache (que vale 60 s): o exercício de mesmo nome criado em outro lugar passa a dar "Vincular agora".
      if (codigoApi(e) === 'NOME_EM_USO') void listarExercicios().then((l) => biblioteca.definir(l), () => undefined);
    }
  };

  const nomeDoAlvo = alvo?.nome.trim() ?? '';
  const voltar = exercicios.length > 1 && alvo ? (
    <View style={estilos.voltar}>
      <Botao rotulo="Escolher outro exercício" tipo="fantasma" tamanho="pequeno" Icone={ArrowLeft} aoTocar={() => escolher(null)} />
    </View>
  ) : null;

  let corpo;
  let principal = null;
  if (!alvo) {
    corpo = <>
      <Texto variante="suave">Estes exercícios do treino não estão na biblioteca. Escolha um para vincular ou adicionar.</Texto>
      <View>
        {exercicios.map((e) => (
          <ItemDeLista key={e.uid} titulo={e.nome.trim()} detalhe={e.modalidade === 'CARDIO' ? 'Cardio' : undefined} aoTocar={() => escolher(e.uid)} />
        ))}
      </View>
    </>;
  } else if (!lista) {
    // Sem a biblioteca não dá para saber se o nome já existe: espera ou mostra o erro com "Tentar de novo".
    corpo = biblioteca.erro
      ? <MensagemErro texto={textoDoErro(biblioteca.erro)} erro={biblioteca.erro} tentarDeNovo={biblioteca.recarregar} />
      : <Carregando texto="Procurando na biblioteca…" />;
  } else if (existente) {
    corpo = <>
      <Texto>{`Já existe na biblioteca: ${existente.nome}${existente.grupoMuscular ? ` (${existente.grupoMuscular})` : ''}.`}</Texto>
      <Texto variante="suave">{`Os exercícios “${nomeDoAlvo}” deste treino passam a usar o da biblioteca. O nome que o aluno vê não muda.`}</Texto>
    </>;
    principal = <Botao rotulo="Vincular agora" aoTocar={() => concluir(existente, false)} />;
  } else if (ocupado) {
    corpo = <>
      <Texto>{cardio ? `Já existe na biblioteca “${ocupado.nome}”, que não é de cardio.` : `Já existe na biblioteca “${ocupado.nome}”, de cardio.`}</Texto>
      <Texto variante="suave">Cardio só se vincula a cardio, e a biblioteca não aceita dois exercícios com o mesmo nome. Para vincular, troque o nome do exercício no treino ou na biblioteca.</Texto>
    </>;
  } else {
    const campos = errosPorCampo(erro);
    corpo = <>
      <Texto variante="suave">{cardio
        ? `“${nomeDoAlvo}” ainda não está na biblioteca. Ele entra como cardio, já vinculado a este treino.`
        : `“${nomeDoAlvo}” ainda não está na biblioteca. Escolha o grupo muscular e ele entra já vinculado a este treino.`}</Texto>
      {cardio ? null : <>
        {grupos.length ? (
          <Escolha<string | null> chips limpavel rotulo="Grupo muscular" valor={outro.trim() ? null : chip}
            opcoes={grupos.map((g) => ({ valor: g.nome, rotulo: g.nome }))}
            aoMudar={(v) => { setChip(v); setOutro(''); }} erro={campos.grupoMuscular} />
        ) : null}
        <Campo rotulo={grupos.length ? 'Outro grupo (opcional)' : 'Grupo muscular'} valor={outro} maxLength={LIMITE_DO_NOME}
          aoMudar={(t) => { setOutro(t); if (t.trim()) setChip(null); }} erro={grupos.length ? undefined : campos.grupoMuscular} />
      </>}
      {erro && !campos.grupoMuscular ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
    </>;
    principal = <Botao rotulo="Adicionar e vincular" aoTocar={() => void criar()} carregando={enviando}
      desabilitado={!cardio && !grupo} motivo="Escolha o grupo muscular." />;
  }

  return (
    <Folha visivel titulo="Adicionar à biblioteca" subtitulo={nomeDoAlvo || undefined} aoFechar={aoFechar}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
        {principal}
      </>}>
      <View style={estilos.corpo}>
        {voltar}
        {corpo}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  voltar: { alignItems: 'flex-start', marginBottom: -espaco(1) },
});
