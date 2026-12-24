import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { criarRegra, salvarRegra, type RegraDeAutomacao } from '../../api/automacoes';
import { listarAlunos } from '../../api/rotas';
import { listarTagsDeAlunos } from '../../api/tagsDeAlunos';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import {
  comEvento, corpoDaRegra, MAXIMO_DO_TEXTO, MODELOS, problemaDoTexto, rascunhoDaRegra, rascunhoVazio, salvarDesliga, type ChaveDoModelo, type Rascunho,
} from '../../dominio/automacoes';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_EDITOR, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { AvisoSairSemSalvar } from '../../ui/GuardaDeSaida';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CartoesDeModelo, PERGUNTA_DO_MODELO } from './CartoesDeModelo';
import { FormularioDaRegra, type IrAoErro } from './FormularioDaRegra';
import { PreviaDaMensagem, ResumoDaRegra } from './PreviaDaRegra';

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

const doModelo = (chave: ChaveDoModelo | null) => MODELOS.find((m) => m.chave === chave);
const TROCAR_DE_MODELO = {
  titulo: 'Trocar de modelo?', mensagem: 'O que você mudou nesta automação será apagado.', sair: 'Trocar e apagar', continuar: 'Continuar editando',
};

/**
 * Criar (primeiro o modelo, depois o formulário já preenchido) ou editar uma automação (direto no formulário). Salvar não liga: ligar
 * é a pergunta da lista, aberta em seguida por quem chama. Mudar quem recebe, os dias, o modo ou o texto de uma ligada a desliga, e a
 * folha avisa antes. No PC a prévia fica ao lado, fora da rolagem; no celular, abaixo do campo Mensagem.
 */
export function FolhaDaRegra({ regra, modeloInicial = null, consultoria, aoFechar, aoSalvar }: {
  regra: RegraDeAutomacao | null;
  /** Já escolhido nos cartões da lista vazia: abre direto no formulário. */
  modeloInicial?: ChaveDoModelo | null;
  consultoria: string | null | undefined; aoFechar: () => void;
  aoSalvar: (salva: RegraDeAutomacao) => void;
}) {
  const { cores, bordas } = useTema();
  const { width } = useWindowDimensions();
  const [modelo, setModelo] = useState(modeloInicial);
  /** Como o formulário abriu: o que se compara para saber se há o que perder. */
  const [inicial, setInicial] = useState<Rascunho>(() => (regra ? rascunhoDaRegra(regra) : doModelo(modeloInicial)?.rascunho ?? rascunhoVazio()));
  const [r, setR] = useState(inicial);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const [trocando, setTrocando] = useState(false);
  const alterado = JSON.stringify(r) !== JSON.stringify(inicial);
  const { fechar, aviso: perguntaDeSaida } = useFecharComAviso(true, alterado, aoFechar);
  const tags = useCarregar(r.publico === 'TAG' ? 'automacoes-tags' : null, () => listarTagsDeAlunos());
  const alunos = useCarregar(r.publico === 'ALUNOS' ? 'automacoes-alunos' : null, () => alunosAtivos());
  const irAoErro = useRef<IrAoErro>(null);

  const escolhendo = !regra && !modelo;
  const duasColunas = width >= LARGURA_MENU_LATERAL;
  const desliga = !!regra?.ativa && salvarDesliga(inicial, r);
  const feito = corpoDaRegra(r, regra?.versao ?? null);
  // Depois da primeira tentativa os erros acompanham o que se corrige; antes, só o texto que um botão fez passar do limite.
  const erros = tentou && 'erros' in feito ? feito.erros : r.texto.trim().length > MAXIMO_DO_TEXTO ? { texto: problemaDoTexto(r.texto, r.evento) ?? undefined } : {};
  const opcoesDeTag = tags.dados?.map((t) => ({ valor: t.id, rotulo: t.nome }));
  const turma = opcoesDeTag?.find((t) => t.valor === r.tagId)?.rotulo;

  const mudar = (parte: Partial<Rascunho>) => { setR((atual) => ({ ...atual, ...parte })); setFalha(null); };
  const abrir = (chave: ChaveDoModelo | null) => {
    const rascunho = doModelo(chave)?.rascunho ?? rascunhoVazio();
    setModelo(chave); setInicial(rascunho); setR(rascunho); setTentou(false); setFalha(null); setTrocando(false);
  };

  const salvar = () => {
    if (salvando) return;
    setTentou(true);
    if ('erros' in feito) { irAoErro.current?.(feito.erros); return; }
    setSalvando(true);
    (regra ? salvarRegra(regra.id, feito.corpo) : criarRegra(feito.corpo)).then(
      aoSalvar,
      (e: unknown) => { setSalvando(false); setFalha(textoDoErro(e)); },
    );
  };

  // Trocar de etapa tira da tela o botão que tinha o foco: ele vai ao título da etapa nova (o de abrir é da `Folha`).
  const titulo = useRef<View>(null);
  const etapaAberta = useRef(modelo);
  useEffect(() => {
    if (etapaAberta.current === modelo) return undefined;
    etapaAberta.current = modelo;
    const espera = setTimeout(() => titulo.current?.focus(), 0);
    return () => clearTimeout(espera);
  }, [modelo]);

  const previa = <PreviaDaMensagem r={r} consultoria={consultoria} aoLado={duasColunas} />;
  const resumo = <ResumoDaRegra r={r} turma={turma} />;

  return (
    <Folha visivel titulo={regra ? 'Editar automação' : 'Nova automação'} aoFechar={fechar} largura={LARGURA_EDITOR} telaCheiaNoCelular
      aoLado={escolhendo || !duasColunas ? undefined : (
        <View style={[estilos.aoLado, { borderLeftColor: cores.divisor, borderLeftWidth: bordas.bloco }]}>{previa}{resumo}</View>
      )}
      statusDoRodape={escolhendo ? undefined : falha ? <MensagemDeErro erro={falha} /> : desliga ? (
        <Texto variante="pequeno">Salvar desliga esta automação e cancela os avisos em revisão. Depois, ligue de novo na lista.</Texto>
      ) : regra ? undefined : <Texto variante="pequeno">Nasce desligada. Você liga em seguida.</Texto>}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
          {escolhendo ? null : <Botao rotulo="Salvar" carregando={salvando} aoTocar={salvar} />}
        </>
      )}>
      {escolhendo ? (
        <>
          <View ref={titulo} tabIndex={-1}><Texto variante="bloco" nivel={3}>{PERGUNTA_DO_MODELO}</Texto></View>
          <CartoesDeModelo aoEscolher={abrir} />
        </>
      ) : (
        <View style={estilos.form}>
          {modelo ? (
            <View style={estilos.modelo}>
              <View ref={titulo} tabIndex={-1} style={estilos.nomeDoModelo}><Texto>{`Modelo: ${doModelo(modelo)?.rotulo}`}</Texto></View>
              <Botao rotulo="Trocar modelo" tipo="secundario" tamanho="pequeno" aoTocar={() => (alterado ? setTrocando(true) : abrir(null))} />
            </View>
          ) : null}
          <FormularioDaRegra r={r} mudar={mudar} erros={erros} eventoFixo={!!regra} irAoErro={irAoErro}
            mudarEvento={(evento) => { setR((atual) => comEvento(atual, evento, modelo === 'zero')); setFalha(null); }}
            tags={{ ...tags, dados: opcoesDeTag }} alunos={alunos} previa={duasColunas ? null : previa} />
          {duasColunas ? null : resumo}
        </View>
      )}
      <AvisoSairSemSalvar visivel={trocando} textos={TROCAR_DE_MODELO} aoContinuar={() => setTrocando(false)} aoSair={() => abrir(null)} />
      {perguntaDeSaida}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  form: { gap: espaco(2) },
  modelo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
  nomeDoModelo: { flexShrink: 1 },
  // Mesma folga do corpo da `Folha`: as duas colunas começam e terminam juntas.
  aoLado: { width: '40%', minHeight: 0, padding: espaco(2), gap: espaco(2) },
});
