import { Asterisk, TriangleAlert } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { ContextoDeFotos } from '../../aluno/atualizacao/fotos/ControleDeFotos';
import { ContextoDeImagens } from '../../aluno/atualizacao/ImagemDaPergunta';
import { RodapeDasPaginas, usePaginas } from '../../aluno/atualizacao/PaginasDoQuestionario';
import { alvoDaPergunta, QuestionarioAtualizacao } from '../../aluno/atualizacao/QuestionarioAtualizacao';
import { ErroApi } from '../../api/cliente';
import type { RespostaAtualizacao, RespostasAtualizacao } from '../../api/tipos';
import { errosDaPagina, posicaoSegura, primeiraPaginaComErro, secaoDaPergunta } from '../../dominio/paginasDoQuestionario';
import { errosRespostasAtualizacao, respostasParaEnviar } from '../../dominio/respostasAtualizacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { useAviso } from '../../ui/Aviso';
import { Cartao } from '../../ui/Cartao';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Alerta } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Texto } from '../../ui/Texto';
import { enviarAnamnesePublica, imagemDaAnamnesePublica, type AnamnesePublica } from './apiAnamnesePublica';
import { TEXTO_MUITAS_TENTATIVAS, TEXTO_SEM_INTERNET, TEXTO_VERSAO_DIFERENTE, tipoDoErroDaAnamnese } from './errosDaAnamnesePublica';
import { useFotosDaAnamnesePublica } from './useFotosDaAnamnesePublica';

const ALVO_DO_TOPO = 'topo-da-anamnese-publica';

interface AlertaDoEnvio { tom: 'perigo' | 'atencao'; texto: string }

/**
 * O formulário da anamnese pelo link, no mesmo motor e no mesmo desenho do aluno logado (`aluno/anamnese/FormularioAnamnese`):
 * uma seção por página ("Parte N de M"), "Avançar" confere só a página, "Enviar anamnese" na última, condições, imagens de
 * referência e fotos. Diferenças: sem rascunho no aparelho (LGPD: as respostas ficam só na memória da página, e fechar a página
 * pede confirmação), imagens e fotos pelas rotas públicas com o código, e o envio devolve 204 (a página troca para "Anamnese
 * enviada", sem mostrar nada do que foi respondido). Precisa estar dentro de uma `Tela` (rolagem até o erro).
 */
export function FormularioAnamnesePublica({ codigo, anamnese, aoLinkInvalido, aoEnviada, reconsultar }: {
  codigo: string;
  anamnese: AnamnesePublica;
  aoLinkInvalido: () => void;
  aoEnviada: () => void;
  /** 409 de versão: busca o questionário de novo (as respostas desta página continuam). */
  reconsultar: () => Promise<void>;
}) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { rolarAte } = useRolagem();
  const { modelo, fotosHabilitadas } = anamnese;
  const [respostas, setRespostas] = useState<RespostasAtualizacao>({});
  const ultimo = useRef<RespostasAtualizacao>({});
  const paginas = usePaginas(modelo, respostas, 0);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [alerta, setAlerta] = useState<AlertaDoEnvio | null>(null);
  const [enviando, setEnviando] = useState(false);
  // Cada imagem de referência baixa uma vez por página (Avançar, Voltar e o "ampliar" pedem de novo; o limite por IP é o da
  // consulta). A que falhou sai do mapa, para o "Tentar de novo" buscar de verdade.
  const imagens = useRef(new Map<string, Promise<Blob>>());
  const carregarImagem = (id: string) => {
    const guardada = imagens.current.get(id);
    if (guardada) return guardada;
    const nova = imagemDaAnamnesePublica(codigo, id);
    imagens.current.set(id, nova);
    nova.catch(() => imagens.current.delete(id));
    return nova;
  };

  const aplicar = (novas: RespostasAtualizacao) => {
    ultimo.current = novas;
    setRespostas(novas);
  };
  const fotos = useFotosDaAnamnesePublica({ codigo, habilitado: fotosHabilitadas, editavel: !enviando, ler: () => ultimo.current, aplicar, aoLinkInvalido });

  // Nada fica no aparelho: fechar ou recarregar a página com respostas pede confirmação ao navegador.
  const temResposta = Object.keys(respostas).length > 0;
  useEffect(() => {
    if (Platform.OS !== 'web' || !temResposta) return;
    const perguntar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', perguntar);
    return () => window.removeEventListener('beforeunload', perguntar);
  }, [temResposta]);

  const mudar = (id: string, valor: RespostaAtualizacao) => {
    // Durante o envio a página continua igual na tela, mas não muda.
    if (enviando) return;
    aplicar({ ...ultimo.current, [id]: valor });
    setErros((atuais) => { if (!(id in atuais)) return atuais; const copia = { ...atuais }; delete copia[id]; return copia; });
  };
  const irParaPagina = (posicao: number) => {
    if (paginas.irPara(posicao) === null) return;
    rolarAte([ALVO_DO_TOPO]);
  };
  /** Mostra os erros; se o primeiro é de outra página, leva a pessoa até ela e rola até a pergunta (depois de ela aparecer). */
  const mostrarErros = (novos: Record<string, string>) => {
    setErros(novos);
    const primeiro = Object.keys(novos).find((id) => secaoDaPergunta(modelo, id) !== null);
    if (primeiro) {
      const posicao = posicaoSegura(paginas.paginas, secaoDaPergunta(modelo, primeiro) ?? 0);
      if (posicao !== paginas.posicao) paginas.irPara(posicao);
      setTimeout(() => rolarAte([alvoDaPergunta(primeiro)]), 80);
    }
    avisar(novos.respostas ?? 'Confira os campos indicados.');
  };
  const avancar = () => {
    if (paginas.secao === null) return;
    const daPagina = errosDaPagina(modelo, paginas.secao, errosRespostasAtualizacao(modelo, respostas, fotosHabilitadas));
    if (Object.keys(daPagina).length) { mostrarErros(daPagina); return; }
    setErros({});
    irParaPagina(paginas.posicao + 1);
  };
  const voltar = () => { setErros({}); irParaPagina(paginas.posicao - 1); };

  const enviar = async () => {
    if (enviando) return;
    if (fotos.controle.ocupado) { avisar('Aguarde a foto terminar de subir.'); return; }
    const encontrados = errosRespostasAtualizacao(modelo, respostas, fotosHabilitadas);
    if (Object.keys(encontrados).length) {
      const posicao = primeiraPaginaComErro(modelo, paginas.paginas, encontrados);
      mostrarErros(posicao === null ? encontrados : errosDaPagina(modelo, paginas.paginas[posicao], encontrados));
      return;
    }
    setEnviando(true);
    setAlerta(null);
    try {
      await enviarAnamnesePublica(codigo, anamnese.questionarioVersaoId, respostasParaEnviar(modelo, ultimo.current, fotosHabilitadas));
      // As respostas e as prévias das fotos saem da memória antes de a página trocar.
      fotos.limpar();
      imagens.current.clear();
      aplicar({});
      aoEnviada();
    } catch (erro) {
      const tipo = tipoDoErroDaAnamnese(erro);
      if (tipo === 'invalido') { aoLinkInvalido(); return; }
      if (tipo === 'versao') {
        await reconsultar().catch(() => undefined);
        setAlerta({ tom: 'atencao', texto: TEXTO_VERSAO_DIFERENTE });
        return;
      }
      if (erro instanceof ErroApi && erro.campos.length) {
        mostrarErros(Object.fromEntries(erro.campos.map((c) => [c.field, c.message])));
        return;
      }
      setAlerta({ tom: 'perigo', texto: tipo === 'sem-internet' ? TEXTO_SEM_INTERNET : tipo === 'limite' ? TEXTO_MUITAS_TENTATIVAS : textoDoErro(erro) });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <View style={estilos.formulario}>
      <AlvoDeRolagem chave={ALVO_DO_TOPO} style={estilos.formulario}>
        {paginas.posicao === 0 ? (
          <Cartao titulo="Instruções">
            {modelo.instrucoes.map((texto, i) => <Texto key={i}>{texto}</Texto>)}
            <ListaComIcones itens={[
              { icone: Asterisk, texto: 'Os campos com * são obrigatórios.' },
              { icone: TriangleAlert, tom: 'aviso', texto: 'As respostas ficam só nesta página até você enviar: não feche antes de terminar.' },
            ]} />
          </Cartao>
        ) : null}
        <ContextoDeImagens.Provider value={carregarImagem}>
          <ContextoDeFotos.Provider value={fotos.controle}>
            {paginas.secao !== null ? (
              <QuestionarioAtualizacao modelo={modelo} respostas={respostas} aoMudar={mudar} erros={erros}
                pagina={{ secao: paginas.secao, posicao: paginas.posicao, total: paginas.total }} />
            ) : null}
          </ContextoDeFotos.Provider>
        </ContextoDeImagens.Provider>
      </AlvoDeRolagem>
      {alerta ? (
        <View accessibilityLiveRegion="polite" aria-live="polite">
          <Alerta tom={alerta.tom} texto={alerta.texto} />
        </View>
      ) : null}
      <RodapeDasPaginas posicao={paginas.posicao} total={paginas.total} ocupado={enviando} rotuloFinal="Enviar anamnese"
        aoVoltar={voltar} aoAvancar={avancar} aoConcluir={() => void enviar()} />
      {erros.respostas ? <Texto variante="pequeno" cor={cores.perigo}>{erros.respostas}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  formulario: { gap: espaco(3) },
});
