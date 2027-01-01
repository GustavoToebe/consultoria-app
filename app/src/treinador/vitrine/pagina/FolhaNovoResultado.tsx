import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { alunosComFotosAutorizadas, criarResultado } from '../../../api/paginaDaConsultoria';
import { fotosDoAluno } from '../../../api/rotas';
import type { FotoDaLinha } from '../../../api/tipos';
import { posicoesDe, rotuloDaData } from '../../../dominio/comparacaoDeFotos';
import { ajustesDoPedido, type Enquadramento, type Tamanho } from '../../../dominio/enquadramento';
import { METADE_DO_RESULTADO, parDeFotos } from '../../../dominio/paginaDaConsultoria';
import { verFotoDoAluno } from '../../../fotos/verFoto';
import type { EstadoDaFoto } from '../../../fotos/QuadroAjustavel';
import { espaco, LARGURA_FOLHA_LARGA } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { CaixaSelecao } from '../../../ui/CaixaSelecao';
import { CamposEmLinha } from '../../../ui/CamposEmLinha';
import { textoDoErro } from '../../../ui/erros';
import { Escolha } from '../../../ui/Escolha';
import { EscolhaEmFolha } from '../../../ui/EscolhaEmFolha';
import { EscolhaSuspensa } from '../../../ui/EscolhaSuspensa';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../../ui/Estados';
import { Folha } from '../../../ui/Folha';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';
import { EnquadrarPar } from './EnquadrarPar';

/** `semRosto` vale só para o que está à vista: foto ou enquadramento novo o apaga. */
interface Rascunho { pose: string | null; antes?: string; depois?: string; ajustes: Record<string, Enquadramento>; semRosto: boolean }
const VAZIO: Rascunho = { pose: null, ajustes: {}, semRosto: false };

/** Escolher o aluno que autorizou, as duas fotos e o enquadramento. O pedido sai do rascunho e do tamanho das fotos já abertas. */
export function FolhaNovoResultado({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: () => void }) {
  const { avisar } = useAviso();
  const autorizados = useCarregar('autorizados-na-pagina', alunosComFotosAutorizadas);
  const [alunoId, setAlunoId] = useState<string | null>(null);
  const [r, setR] = useState(VAZIO);
  const [estados, setEstados] = useState<Record<string, EstadoDaFoto>>({});
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const lista = autorizados.dados;
  const aluno = lista?.find((a) => a.alunoId === alunoId) ?? (lista?.length === 1 ? lista[0] : undefined);
  const fotos = useCarregar(aluno ? `fotos-para-a-pagina:${aluno.alunoId}` : null, () => fotosDoAluno(aluno?.alunoId ?? ''));

  const poses = posicoesDe(fotos.dados ?? []).filter((p) => parDeFotos(p.fotos));
  const pose = poses.find((p) => p.chave === r.pose) ?? poses[0];
  const par = pose ? parDeFotos(pose.fotos, r.antes, r.depois) : null;
  const duas = par ? [par.antes.fotoId, par.depois.fotoId] : [];
  const tamanhos: Record<string, Tamanho> = {};
  for (const id of duas) { const e = estados[id]; if (e && e !== 'erro') tamanhos[id] = e; }
  const falta = !aluno ? 'Escolha um aluno.' : !par ? 'Faltam fotos para comparar.' : Object.keys(tamanhos).length < 2 ? 'Espere as duas fotos abrirem.'
    : !aluno.comRosto && !r.semRosto ? 'Confira que o rosto não aparece.' : null;

  const mudar = (parte: Partial<Rascunho>) => { setR((atual) => ({ ...atual, semRosto: false, ...parte })); setErro(null); };
  const ajustar = (novos: Record<string, Enquadramento>) => {
    setR((atual) => ({ ...atual, semRosto: false, ajustes: { ...atual.ajustes, ...novos } }));
    setErro(null);
  };
  const criar = () => {
    if (!aluno || falta) return;
    setEnviando(true);
    setErro(null);
    criarResultado(aluno.alunoId, {
      fotoIds: duas, semRosto: r.semRosto,
      ajustes: ajustesDoPedido(r.ajustes, duas.map((fotoId) => ({ fotoId, quadros: [METADE_DO_RESULTADO] })), tamanhos, true),
    }).then(() => { avisar('Imagem adicionada.', 'sucesso'); aoCriar(); }, setErro).finally(() => setEnviando(false));
  };
  const opcoes = (doLado: readonly FotoDaLinha[]) => doLado.map((f) => ({ valor: f.fotoId, rotulo: nomeDaFoto(pose?.fotos ?? doLado, f) }));

  return (
    <Folha visivel titulo="Adicionar antes e depois" aoFechar={aoFechar} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular
      statusDoRodape={erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : undefined}
      rodape={lista?.length ? (
        <Botao rotulo="Adicionar à página" carregando={enviando} desabilitado={!!falta} motivo={falta ?? undefined} aoTocar={criar} />
      ) : undefined}>
      <View style={estilos.corpo}>
        {autorizados.erro && !lista ? <MensagemErro texto={textoDoErro(autorizados.erro)} erro={autorizados.erro} tentarDeNovo={autorizados.recarregar} /> : null}
        {!lista && autorizados.carregando ? <Esqueleto texto="Carregando os alunos" /> : null}
        {lista?.length === 0 ? (
          <Vazio titulo="Nenhum aluno autorizou" texto="O aluno com 18 anos ou mais autoriza no app dele, em Conta, Página da consultoria." />
        ) : null}
        {lista?.length ? (
          <EscolhaEmFolha<string> rotulo="Aluno" titulo="Escolha o aluno" valor={aluno?.alunoId ?? ''} rotuloEmCima
            opcoes={[...(aluno ? [] : [{ valor: '', rotulo: 'Escolha o aluno' }]), ...lista.map((a) => ({ valor: a.alunoId, rotulo: a.nome }))]}
            aoMudar={(id) => { setAlunoId(id || null); setR(VAZIO); setErro(null); }} />
        ) : null}
        {fotos.erro && !fotos.dados ? <MensagemErro texto={textoDoErro(fotos.erro)} erro={fotos.erro} tentarDeNovo={fotos.recarregar} /> : null}
        {aluno && !fotos.dados && fotos.carregando ? <Esqueleto texto="Carregando as fotos" /> : null}
        {aluno && fotos.dados && !par ? (
          <Vazio titulo="Faltam fotos para comparar" texto="É preciso ter duas fotos da mesma pose, em datas diferentes, nas atualizações do aluno." />
        ) : null}
        {aluno && pose && par ? (
          <>
            {poses.length > 1 ? (
              <Escolha rotulo="Pose" chips valor={pose.chave} opcoes={poses.map((p) => ({ valor: p.chave, rotulo: p.rotulo }))}
                aoMudar={(chave) => mudar({ pose: chave, antes: undefined, depois: undefined })} />
            ) : null}
            <CamposEmLinha minimo={180}>
              <EscolhaSuspensa rotulo="Antes" valor={par.antes.fotoId} opcoes={opcoes(par.paraAntes)} semBusca={par.paraAntes.length <= 8} rotuloDaBusca="Buscar data"
                textoVazio="Nenhuma foto nesta data." aoMudar={(antes) => mudar({ antes, depois: par.depois.fotoId })} />
              <EscolhaSuspensa rotulo="Depois" valor={par.depois.fotoId} opcoes={opcoes(par.paraDepois)} semBusca={par.paraDepois.length <= 8} rotuloDaBusca="Buscar data"
                textoVazio="Nenhuma foto nesta data." aoMudar={(depois) => mudar({ antes: par.antes.fotoId, depois })} />
            </CamposEmLinha>
            <EnquadrarPar key={duas.join(':')} fotos={[par.antes, par.depois]} ajustes={r.ajustes} estados={estados}
              baixar={(f) => verFotoDoAluno(aluno.alunoId, f)} aoAjustar={ajustar}
              aoCarregar={(id, estado) => setEstados((atual) => (atual[id] === estado ? atual : { ...atual, [id]: estado }))} />
            <CaixaSelecao rotulo="Conferi: o rosto não aparece em nenhuma das duas fotos" marcado={r.semRosto} aoMudar={(semRosto) => mudar({ semRosto })}
              ajuda={aluno.comRosto ? 'O aluno autorizou o rosto, então é opcional. Marcada, a imagem continua se ele retirar só o rosto.'
                : 'Este aluno não autorizou o rosto. Aproxime ou mova as fotos até ele sair do quadro.'} />
            <Texto variante="pequeno">A página mostra só a imagem e o intervalo entre as fotos: sem nome, data, peso ou medidas.</Texto>
          </>
        ) : null}
      </View>
    </Folha>
  );
}

function nomeDaFoto(fotos: readonly FotoDaLinha[], foto: FotoDaLinha): string {
  const doDia = fotos.filter((f) => f.data === foto.data);
  const data = rotuloDaData(fotos, foto.data);
  return doDia.length > 1 ? `${data}, foto ${doDia.indexOf(foto) + 1}` : data;
}

const estilos = StyleSheet.create({ corpo: { gap: espaco(2) } });
