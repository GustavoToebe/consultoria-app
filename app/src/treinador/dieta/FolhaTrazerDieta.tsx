import { CircleAlert, Droplet, ListPlus, ListX, NotebookPen, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { interpretarTextoComAssistente } from '../../api/rotas';
import type { Alimento, ConteudoDieta } from '../../api/tipos';
import { dietaDoArquivo, RecusaDaLeitura } from '../../dominio/arquivoNoEditor';
import {
  conferirDieta, dietaConferida, dietaDoArquivoLido, dietaDoTexto, itemLido, ligarItem, mudarQuantidade, usarSoAqui, type DietaLida,
} from '../../dominio/conferirDieta';
import {
  alimentoUnicoPeloNome, chaveDoAlimento, lerDietaDeTexto, modoDeTrazerDieta, procuradorDeAlimento, REFEICOES_POR_SECAO, refeicoesQueCabem, textoDoResumoDaDieta,
  variacoesQueCabem, type LeituraDaDieta,
} from '../../dominio/importarDietaDeTexto';
import { sugerir } from '../../dominio/sugestaoDoPronto';
import { chaveDoItemDaTaco } from '../../dominio/taco';
import { contarConferencia, ehSegura, type ItemDaConferencia } from '../../dominio/trazerPronto';
import { LIMITE_DE_VARIACOES } from '../../dominio/variacoesDaDieta';
import { lerArquivoParaOEditor } from '../../servicos/arquivoNoEditor';
import { lerDietaDePdf } from '../../servicos/importacaoAssistida';
import { gravarNaSessao } from '../../ui/cacheDaSessao';
import type { ItemComIcone } from '../../ui/ListaComIcones';
import type { ArquivoDoEditor } from '../importacao/escolherArquivoDoEditor';
import { formulario } from '../importacao/formularioDaImportacao';
import { FolhaTrazerPronto } from '../importacao/trazerPronto/FolhaTrazerPronto';
import { PassoConferir } from '../importacao/trazerPronto/PassoConferir';
import { useDicionarioDoColar } from '../importacao/useDicionarioDoColar';
import { CampoDaQuantidade } from './CampoDaQuantidade';
import { FolhaAlimentos } from './FolhaAlimentos';
import { useSugestaoDaTaco } from './useSugestaoDaTaco';

const EXEMPLO = 'Café da manhã (07:00)\n2 fatias de pão integral\n1 banana ou 1 maçã\n\nAlmoço 12:30\n150 g de arroz cozido\nFrango grelhado 120 g\nPode trocar por: Tilápia 150 g';
const NADA_NO_TEXTO = 'Nenhum alimento reconhecido. Ponha a refeição numa linha e os alimentos nas seguintes, um por linha: “Almoço” e “Arroz 150 g”.';

/** O PDF de formato conhecido a API lê sem IA e sem guardar o arquivo; só o que ela não reconhece passa pela leitura geral. */
async function lerDietaDoArquivo(arquivo: ArquivoDoEditor): Promise<{ dieta: ConteudoDieta; avisos: string[] }> {
  const dados = await formulario(arquivo);
  if (arquivo.ehPdf) {
    try {
      return await lerDietaDePdf(dados);
    } catch (e: unknown) {
      if ((e as { codigo?: unknown } | null)?.codigo !== 'FORMATO_NAO_RECONHECIDO') throw e;
    }
  }
  const leitura = dietaDoArquivo(await lerArquivoParaOEditor(dados));
  if (!leitura.ok) throw new RecusaDaLeitura(leitura.mensagem);
  return { dieta: leitura.conteudo, avisos: leitura.avisos };
}

/** "Trazer pronto" do editor de dieta: a janela é a `FolhaTrazerPronto`; aqui, a dieta lida e o que se corrige nela. */
export function FolhaTrazerDieta({ conteudo, refeicoesDaSecao, variacaoAberta, alimentos: daBiblioteca, bibliotecaCarregando, bibliotecaIndisponivel, comArquivo, aoTrazer, aoFechar }: {
  conteudo: ConteudoDieta;
  /** Quantas refeições a seção aberta já tem (acrescentar respeita o limite de 12). */
  refeicoesDaSecao: number;
  variacaoAberta: string | null;
  alimentos: Alimento[];
  bibliotecaCarregando: boolean;
  bibliotecaIndisponivel: boolean;
  comArquivo: boolean;
  aoTrazer: (lida: LeituraDaDieta) => void;
  aoFechar: () => void;
}) {
  const [lida, setLida] = useState<DietaLida | null>(null);
  const [escolhendo, setEscolhendo] = useState<ItemDaConferencia | null>(null);
  // Escolhidos aqui e que a lista da biblioteca não tem (TACO): as contas do item precisam deles.
  const [extras, setExtras] = useState<Alimento[]>([]);
  const [semSugestao, setSemSugestao] = useState<string[]>([]);
  const alimentos = [...daBiblioteca, ...extras];
  const dicionario = useDicionarioDoColar('ALIMENTO', chaveDoAlimento, daBiblioteca, alimentoUnicoPeloNome);
  const daTaco = useSugestaoDaTaco(semSugestao);
  const mudar = (fn: (l: DietaLida) => DietaLida) => setLida((l) => l && fn(l));

  const daLista = (termo: string) => {
    const s = sugerir(termo, daBiblioteca, 'ALIMENTO');
    return s && ehSegura(s.nota) ? s : null;
  };
  const aoLer = (l: DietaLida) => {
    const fora = conferirDieta(l, alimentos).flatMap((g) => g.itens).filter((i) => !i.vinculado).map((i) => i.termo);
    setSemSugestao([...new Set(fora)].filter((t) => !daLista(t)));
    setLida(l);
  };
  const ligar = (item: ItemDaConferencia, a: Alimento) => {
    if (!a.id) { mudar((l) => usarSoAqui(l, item.uid, a)); return; }
    if (!alimentos.some((x) => x.id === a.id)) {
      gravarNaSessao(chaveDoItemDaTaco(a.id), a);
      setExtras((lista) => [...lista, a]);
    }
    dicionario.corrigir(item.termo, a);
    mudar((l) => ligarItem(l, item.uid, a));
  };

  const grupos = lida ? conferirDieta(lida, alimentos) : [];
  const ignorados = lida?.ignorados ?? [];
  const contagem = contarConferencia(grupos, ignorados);
  const pronta = lida ? dietaConferida(lida) : null;
  const resumo = pronta ? textoDoResumoDaDieta(pronta.resumo) : '';
  const entrada = pronta ? comoEntra(conteudo, pronta, refeicoesDaSecao, variacaoAberta) : { itens: [], impedimento: null };
  const naoReconhecidas = lida?.ignoradas.length ?? 0;

  return (
    <FolhaTrazerPronto<DietaLida>
      titulo="Trazer dieta pronta"
      rotuloDoTexto="Texto da dieta"
      exemplo={EXEMPLO}
      comArquivo={comArquivo}
      espera={bibliotecaCarregando || dicionario.carregando ? 'Carregando a biblioteca de alimentos…' : null}
      avisoDaBiblioteca={bibliotecaIndisponivel ? 'Sem acesso à biblioteca de alimentos: eles entram só com o nome e sem kcal.' : null}
      lerTexto={(texto) => {
        const leitura = lerDietaDeTexto(texto, daBiblioteca, dicionario.dicionario);
        return leitura.resumo.alimentos > 0 ? dietaDoTexto(leitura) : null;
      }}
      nadaNoTexto={NADA_NO_TEXTO}
      lerArquivo={async (arquivo) => {
        const { dieta, avisos } = await lerDietaDoArquivo(arquivo);
        const doArquivo = dietaDoArquivoLido(dieta, avisos, daBiblioteca, procuradorDeAlimento(daBiblioteca, dicionario.dicionario));
        if (!doArquivo.resumo.alimentos) throw new RecusaDaLeitura('Não encontramos alimentos neste arquivo. Tente colar o texto da dieta.');
        return doArquivo;
      }}
      aoLer={aoLer}
      contagem={contagem}
      resumo={resumo}
      comoEntra={[
        ...entrada.itens,
        ...(contagem.pendentes ? [{ icone: CircleAlert, tom: 'aviso' as const, texto: contagem.pendentes === 1 ? '1 alimento ainda tem dúvida: dá para acertar no editor.' : `${contagem.pendentes} alimentos ainda têm dúvida: dá para acertar no editor.` }] : []),
        ...(naoReconhecidas ? [{ icone: ListX, texto: naoReconhecidas === 1 ? '1 linha não reconhecida fica de fora.' : `${naoReconhecidas} linhas não reconhecidas ficam de fora.` }] : []),
        { icone: Undo2, texto: 'Dá para desfazer. Nada é publicado: confira e salve o rascunho.' },
      ]}
      impedimento={entrada.impedimento}
      assistente={{
        // O leitor toma uma frase solta por nome de alimento: sem quantidade também é "não entendi".
        naoEntendidas: naoReconhecidas + grupos.flatMap((g) => g.itens).filter((i) => lida && !ignorados.includes(i.uid) && itemLido(lida, i.uid)?.quantidade === null).length,
        ler: async (texto) => {
          const { dieta, avisos, creditosUsados } = await interpretarTextoComAssistente('DIETA', texto);
          const lido = dietaDoArquivoLido(dieta as ConteudoDieta, avisos, daBiblioteca, procuradorDeAlimento(daBiblioteca, dicionario.dicionario));
          return { lido, creditos: creditosUsados };
        },
      }}
      conferencia={(
        <PassoConferir resumo={resumo} grupos={grupos} ignorados={ignorados} avisos={lida?.avisos ?? []} naoReconhecidas={lida?.ignoradas ?? []}
          sugestaoDe={(item) => {
            const daCasa = daLista(item.termo);
            const s = daCasa ?? daTaco(item.termo);
            return s && s !== 'procurando' ? { nome: s.item.nome, nota: s.nota, daTaco: !daCasa, usar: () => ligar(item, s.item) } : s;
          }}
          campos={(item) => {
            const i = lida && itemLido(lida, item.uid);
            if (!i) return null;
            const alimento = alimentos.find((a) => a.id === i.alimentoId);
            return (
              <View style={estilos.quantidade}>
                <CampoDaQuantidade quantidade={i.quantidade} unidade={i.unidade} erro={null}
                  aoMudarQuantidade={(q) => mudar((l) => mudarQuantidade(l, item.uid, q, i.unidade, alimento))}
                  aoMudarUnidade={(u) => mudar((l) => mudarQuantidade(l, item.uid, i.quantidade, u, alimento))} />
              </View>
            );
          }}
          aoEscolher={bibliotecaIndisponivel ? null : setEscolhendo}
          aoIgnorar={(uid) => mudar((l) => ({ ...l, ignorados: l.ignorados.includes(uid) ? l.ignorados.filter((u) => u !== uid) : [...l.ignorados, uid] }))}
          lembrar={dicionario.corrigiu && dicionario.podeEnsinar ? { valor: dicionario.lembrar, aoMudar: dicionario.setLembrar } : null} />
      )}
      aoTrazer={() => { if (pronta) aoTrazer(pronta); dicionario.ensinarCorrecoes(); }}
      aoFechar={aoFechar}>
      {escolhendo ? (
        <FolhaAlimentos criarNaMontagem explicacao={`Escolha o alimento para “${escolhendo.termo}”.`} alimentos={daBiblioteca} buscaInicial={escolhendo.termo}
          aoFechar={() => setEscolhendo(null)} aoEscolher={(a) => { ligar(escolhendo, a); setEscolhendo(null); }} />
      ) : null}
    </FolhaTrazerPronto>
  );
}

/** Onde a dieta entra e o que não cabe, dito antes de trazer (as mesmas contas do `trazerDietaLida`). */
function comoEntra(conteudo: ConteudoDieta, lida: LeituraDaDieta, refeicoesDaSecao: number, variacaoAberta: string | null): { itens: ItemComIcone[]; impedimento: string | null } {
  const vazia = modoDeTrazerDieta(conteudo) === 'SUBSTITUIR';
  const variacoes = lida.variacoes.length;
  const total = variacoes || lida.refeicoes.length;
  const cabem = vazia ? total : variacoes ? variacoesQueCabem(conteudo, lida) : refeicoesQueCabem(refeicoesDaSecao, lida);
  const limite = variacoes ? `${LIMITE_DE_VARIACOES} variações` : `${REFEICOES_POR_SECAO} refeições por dia`;
  const onde = vazia ? 'O editor está vazio: vira o conteúdo.'
    : variacoes ? `As variações entram depois ${conteudo.variacoes.length ? 'das que já existem' : 'da dieta de agora, que vira a “Variação 1”'}, sem dia marcado.`
      : `As refeições entram no fim ${variacaoAberta ? `da variação “${variacaoAberta}”` : 'das que já existem'}.`;
  return {
    impedimento: cabem === 0 && total > 0 ? `O plano já está no limite de ${limite}.` : null,
    itens: [
      { icone: ListPlus, texto: onde },
      ...(cabem > 0 && cabem < total ? [{ icone: ListX, tom: 'aviso' as const, texto: `Cabem só ${cabem} de ${total} (limite de ${limite}): o resto fica de fora.` }] : []),
      ...(lida.orientacoes.length ? [{ icone: NotebookPen, texto: `${lida.orientacoes.length === 1 ? '1 orientação entra' : `${lida.orientacoes.length} orientações entram`} nos Complementos.` }] : []),
      ...(lida.objetivo?.trim() || lida.aguaLitros ? [{ icone: Droplet, texto: 'O objetivo e a água só entram se o plano ainda não tiver.' }] : []),
    ],
  };
}

const estilos = StyleSheet.create({
  quantidade: { width: 128 },
});
