import { Check, Eye, ListPlus, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { colunasDaImportacao, confirmarImportacao, previaDaImportacao } from '../../api/rotas';
import type { PreviaDeImportacao } from '../../api/tipos';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { ehRecusaDaLeitura, RecusaDaLeitura } from '../../dominio/arquivoNoEditor';
import { agruparErros, motivoDoArquivo, textoDoGrupoDeErros } from '../../dominio/assistenteDaImportacao';
import { BYTES_POR_ARQUIVO } from '../../dominio/importacaoAssistida';
import { DESTINOS } from '../../dominio/mapeamentoDaImportacao';
import { configuracaoDosAlimentos, csvDoTextoColado, EXEMPLO_DE_ALIMENTOS, resumoDosAlimentos, separadaPorVirgula } from '../../dominio/trazerAlimentos';
import { LIMITE_DO_TEXTO_COLADO, type AbaDaOrigem } from '../../dominio/trazerPronto';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { textoDoErro } from '../../ui/erros';
import { Alerta } from '../../ui/Estados';
import { type ItemComIcone, ListaComIcones } from '../../ui/ListaComIcones';
import { Tabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { arquivoSolto, escolherPlanilha } from '../importacao/escolherArquivoDoEditor';
import { formulario, type ArquivoEscolhido } from '../importacao/formularioDaImportacao';
import { JanelaDoTrazer, type PassoDoTrazer } from '../importacao/trazerPronto/JanelaDoTrazer';
import { PassoOrigem, type EstadoDoArquivo } from '../importacao/trazerPronto/PassoOrigem';
import { ImportarDePlanilha } from './ImportarDePlanilha';

const DA_PLANILHA = {
  formatos: 'XLSX ou CSV',
  ajuda: 'Copie da sua planilha junto com a linha dos nomes: nome, quantidade, unidade, kcal, proteina, carboidrato e gordura.',
  regras: [
    { icone: Eye, texto: 'Mostramos o que foi achado antes de trazer.' },
    { icone: ListPlus, texto: 'Quem já está na biblioteca com o mesmo nome fica como está.' },
    { icone: Check, texto: 'A TACO já está no app: não precisa trazer.' },
  ] satisfies ItemComIcone[],
};
const COMO_ENTRA: ItemComIcone[] = [
  { icone: ListPlus, texto: 'Os novos entram na biblioteca da consultoria.' },
  { icone: Trash2, texto: 'Não há desfazer: para tirar um alimento, use Selecionar na lista.' },
];
const rotuloDoCampo = (id: string) => DESTINOS.find((d) => d.id === 'alimentos')?.campos.find((c) => c.id === id)?.rotulo ?? id;

interface Lido { envio: ArquivoEscolhido; configuracao: unknown; aConferir: string[]; previa: PreviaDeImportacao }

/** As colunas e a prévia do servidor; nada é gravado. Texto = a recusa por faltar coluna obrigatória. */
async function lerAlimentos(envio: ArquivoEscolhido): Promise<Lido | string> {
  const colunas = await colunasDaImportacao('alimentos', await formulario(envio), 0);
  const { configuracao, faltando, aConferir } = configuracaoDosAlimentos(colunas);
  if (faltando.length) {
    return `Não achamos a coluna: ${faltando.join(', ')}. A primeira linha precisa dizer o que é cada coluna; para apontar à mão, use Importar de planilha.`;
  }
  return { envio, configuracao, aConferir, previa: await previaDaImportacao('alimentos', await formulario(envio, configuracao)) };
}

/**
 * "Trazer pronto" dos alimentos da biblioteca: a janela dos editores (`JanelaDoTrazer` e o passo Origem) por cima do importador
 * de planilha, com o mesmo `BIBLIOTECA_ALTERAR`. A planilha e o texto colado ficam só na memória desta janela.
 */
export function FolhaTrazerAlimentos({ aoFechar, aoImportado }: { aoFechar: () => void; aoImportado: () => void }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const noCentro = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const [passo, setPasso] = useState<PassoDoTrazer>('origem');
  const [aba, setAba] = useState<AbaDaOrigem>('arquivo');
  const [texto, setTexto] = useState('');
  const [erroDoTexto, setErroDoTexto] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<EstadoDoArquivo>({ estado: 'parado' });
  const [lido, setLido] = useState<Lido | null>(null);
  const [lendoTexto, setLendoTexto] = useState(false);
  const [semColuna, setSemColuna] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [erroAoGravar, setErroAoGravar] = useState<string | null>(null);
  // Começar outra leitura, remover ou fechar descarta a resposta que chegar depois.
  const vez = useRef(0);
  useEffect(() => () => { vez.current += 1; }, []);
  const { fechar, aviso } = useFecharComAviso(true, texto.trim() !== '' || lido !== null, aoFechar);

  const ler = (envio: ArquivoEscolhido, aoFalhar: (erro: unknown) => void) => {
    vez.current += 1;
    const esta = vez.current;
    setLido(null);
    setSemColuna(false);
    setErroAoGravar(null);
    lerAlimentos(envio).then((r) => {
      if (esta !== vez.current) return;
      setLendoTexto(false);
      if (typeof r === 'string') { setSemColuna(true); aoFalhar(new RecusaDaLeitura(r)); return; }
      setArquivo((a) => (a.estado === 'lendo' ? { ...a, estado: 'lido' } : a));
      setLido(r);
      setPasso('conferir');
    }, (erro: unknown) => {
      if (esta !== vez.current) return;
      setLendoTexto(false);
      aoFalhar(erro);
    });
  };
  const lerArquivo = (escolhido: ArquivoEscolhido) => {
    // O arquivo recusado não pode deixar o anterior pronto para importar.
    remover();
    const motivo = motivoDoArquivo(escolhido.nome)
      ?? ((escolhido.tamanho ?? 0) > BYTES_POR_ARQUIVO ? `O arquivo passa de ${Math.round(BYTES_POR_ARQUIVO / 1024)} KB.` : null);
    if (motivo) { setArquivo({ estado: 'erro', nome: escolhido.nome, erro: new RecusaDaLeitura(motivo) }); return; }
    setArquivo({ estado: 'lendo', nome: escolhido.nome, tamanho: escolhido.tamanho });
    ler(escolhido, (erro) => setArquivo({ estado: 'erro', nome: escolhido.nome, erro }));
  };
  const conferirTexto = () => {
    // A caixa corta o que passa do limite: a última linha viria pela metade, com um número menor que ainda vale.
    if (texto.length >= LIMITE_DO_TEXTO_COLADO) { setErroDoTexto('O texto passou do limite e foi cortado. Envie a planilha na aba Arquivo.'); return; }
    if (separadaPorVirgula(texto)) { setErroDoTexto('Separe as colunas com ponto e vírgula (;) ou cole direto da planilha: com vírgula, o número com decimal entra errado.'); return; }
    setLendoTexto(true);
    setErroDoTexto(null);
    setArquivo({ estado: 'parado' });
    ler({ nome: 'alimentos-colados.csv', parte: new Blob([csvDoTextoColado(texto)], { type: 'text/csv' }) }, (erro) => setErroDoTexto(ehRecusaDaLeitura(erro) ? erro.message : textoDoErro(erro)));
  };
  const escolher = () => {
    const esta = vez.current;
    escolherPlanilha().then((e) => { if (e && esta === vez.current) lerArquivo(e); }, (erro: unknown) => setArquivo({ estado: 'erro', erro }));
  };
  function remover() {
    vez.current += 1;
    setLendoTexto(false);
    setSemColuna(false);
    setLido(null);
    setArquivo({ estado: 'parado' });
  }
  const soltar = (arquivos: File[]) => {
    if (arquivos.length > 1) { remover(); setArquivo({ estado: 'erro', erro: new RecusaDaLeitura('Solte um arquivo por vez.') }); }
    else lerArquivo(arquivoSolto(arquivos[0]));
  };
  const trazer = async () => {
    if (!lido) return;
    setGravando(true);
    setErroAoGravar(null);
    try {
      const r = await confirmarImportacao('alimentos', await formulario(lido.envio, lido.configuracao), lido.previa.hash);
      avisar(r.novos === 0 ? 'Nenhum alimento novo: todos já estavam na biblioteca.' : r.novos === 1 ? '1 alimento entrou na biblioteca.' : `${r.novos} alimentos entraram na biblioteca.`, 'sucesso');
      aoImportado();
    } catch (erro) {
      setErroAoGravar(textoDoErro(erro));
      setGravando(false);
    }
  };

  const previa = lido?.previa;
  const nadaNovo = !previa || previa.novos === 0;
  const motivo = passo === 'origem' ? (aba === 'texto' && !texto.trim() ? 'Cole o texto primeiro.' : null)
    : nadaNovo ? 'Não há alimento novo para trazer.' : null;
  const rodape = passo === 'origem' ? (
    <>
      <Botao key="cancelar" rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
      {aba === 'texto' ? <Botao key="conferir" rotulo="Conferir" aoTocar={conferirTexto} carregando={lendoTexto} desabilitado={!texto.trim()} />
        : lido ? <Botao key="conferir" rotulo="Conferir" aoTocar={() => setPasso('conferir')} /> : null}
    </>
  ) : passo === 'conferir' ? (
    <>
      <Botao key="voltar" rotulo="Voltar" tipo="secundario" aoTocar={() => setPasso('origem')} />
      <Botao key="continuar" rotulo="Continuar" aoTocar={() => setPasso('pronto')} desabilitado={nadaNovo} />
    </>
  ) : (
    <>
      <Botao key="revisar" rotulo="Voltar" tipo="secundario" desabilitado={gravando} motivo="Aguarde terminar." aoTocar={() => setPasso('conferir')} />
      <Botao key="trazer" rotulo="Trazer para a biblioteca" carregando={gravando} desabilitado={nadaNovo} aoTocar={() => { void trazer(); }} />
    </>
  );

  return (
    <JanelaDoTrazer titulo="Trazer pronto" passo={passo} aoAbrirPasso={(p) => { if (!gravando) setPasso(p); }} rodape={rodape} aoFechar={fechar}
      status={<Texto variante="pequeno" aria-live="polite" accessibilityLiveRegion="polite">{motivo ?? ' '}</Texto>}
      porCima={aviso}>
      {passo === 'origem' ? (
        <>
          <PassoOrigem comArquivo aba={aba} aoMudarAba={setAba} texto={texto} aoMudarTexto={(t) => { setTexto(t); setErroDoTexto(null); remover(); }}
            rotuloDoTexto="Alimentos" exemplo={EXEMPLO_DE_ALIMENTOS} erroDoTexto={erroDoTexto} avisoDaBiblioteca={null} arquivo={arquivo} espera={null}
            comImagem={false} comIa={false} preencher={noCentro} aoEscolher={escolher} aoRemover={remover} aoSoltar={soltar} daPlanilha={DA_PLANILHA} />
          {semColuna ? <ImportarDePlanilha destino="alimentos" /> : null}
        </>
      ) : passo === 'conferir' && previa ? (
        <>
          <Texto variante="bloco" nivel={3}>{resumoDosAlimentos(previa)}</Texto>
          {lido?.aConferir.length ? (
            <Alerta tom="atencao" titulo="Confira as colunas">
              {lido.aConferir.map((frase) => <Texto key={frase} variante="suave" cor={cores.texto}>{frase}</Texto>)}
            </Alerta>
          ) : null}
          {previa.comErro ? (
            <Alerta tom="atencao" titulo="Estas linhas ficam de fora">
              {agruparErros(previa.erros).map((g) => (
                <Texto key={`${g.campo}-${g.motivo}`} variante="suave" cor={cores.texto}>{textoDoGrupoDeErros(g, rotuloDoCampo(g.campo))}</Texto>
              ))}
              {previa.errosAlem > 0 ? <Texto variante="suave">{`E mais ${previa.errosAlem} além destes.`}</Texto> : null}
            </Alerta>
          ) : null}
          <Texto variante="pequeno">Primeiras linhas lidas</Texto>
          <Tabela rotulo="Primeiras linhas lidas" linhas={previa.amostra} chave={(l) => String(l.linha)} colunas={[
            { chave: 'nome', titulo: 'Nome', principal: true, flex: 2, render: (l) => <Texto>{l.campos.nome || '—'}</Texto> },
            { chave: 'porcao', titulo: 'Por', flex: 1, render: (l) => <Texto variante="suave" numerico>{`${l.campos.quantidade ?? ''} ${l.campos.unidade ?? ''}`}</Texto> },
            { chave: 'kcal', titulo: 'Kcal', flex: 1, render: (l) => <Texto variante="suave" numerico>{l.campos.kcal || '—'}</Texto> },
            { chave: 'macros', titulo: 'P / C / G', flex: 1.4, render: (l) => (
              <Texto variante="suave" numerico>{`${l.campos.proteina || '—'} / ${l.campos.carboidrato || '—'} / ${l.campos.gordura || '—'}`}</Texto>
            ) },
          ]} />
        </>
      ) : previa ? (
        <View style={estilos.corpo}>
          {erroAoGravar ? <Alerta tom="perigo" texto={erroAoGravar} /> : null}
          <Texto variante="titulo" nivel={3}>{resumoDosAlimentos(previa)}</Texto>
          <ListaComIcones itens={COMO_ENTRA} compacta />
        </View>
      ) : null}
    </JanelaDoTrazer>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
});
