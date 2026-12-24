import { UFS } from '@plataforma/web';
import { router } from 'expo-router';
import { Camera, Eye, ExternalLink } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import {
  baixarFotoDoPerfil, excluirPerfilProfissional, meuPerfilProfissional, previaDoPerfilProfissional, publicarPerfilProfissional, removerFotoDoPerfil,
  salvarPerfilProfissional, trocarFotoDoPerfil, type PerfilProfissional,
} from '../../../api/profissionais';
import { anexarFoto } from '../../../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { apagarTemporaria } from '../../../aluno/atualizacao/fotos/fotosLocais';
import { escolherFoto, FotoRecusada, type FotoPronta, type OrigemDaFoto } from '../../../aluno/atualizacao/fotos/prepararFoto';
import { mascaraDeMoeda } from '../../../dominio/formatos';
import { ORIGEM_PUBLICA_DO_APP } from '../../../dominio/loja';
import {
  caminhoDoProfissional, corpoDoPerfil, faltaParaPublicar, LIMITES_DO_PERFIL, ondeAtende, perfilMudou, rascunhoDoPerfil,
  situacaoDaConferencia, type RascunhoDoPerfil,
} from '../../../dominio/profissionais';
import { DICA_DA_FOTO_DA_VITRINE, LIMITES_FOTO_DA_VITRINE } from '../../../dominio/vitrine';
import { FotoPublicaDoProfissional, PerfilDoProfissional } from '../../../publico/profissionais/PerfilDoProfissional';
import { useSessao } from '../../../sessao/SessaoProvider';
import { espaco, LARGURA_FOLHA_LARGA } from '../../../tema/tokens';
import { AreaDeFoto } from '../../../ui/AreaDeFoto';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Campo } from '../../../ui/Campo';
import { CampoDeTelefone } from '../../../ui/CampoDeTelefone';
import { Interruptor } from '../../../ui/Campos';
import { CamposEmLinha } from '../../../ui/CamposEmLinha';
import { Cartao } from '../../../ui/Cartao';
import { errosPorCampo, textoDoErro } from '../../../ui/erros';
import { EscolhaEmFolha } from '../../../ui/EscolhaEmFolha';
import { Carregando, MensagemErro } from '../../../ui/Estados';
import { Folha } from '../../../ui/Folha';
import { useGuardaDeSaida } from '../../../ui/GuardaDeSaida';
import { ImagemProtegida } from '../../../ui/ImagemProtegida';
import { LinhaDeAcoes } from '../../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../../ui/PainelConfirmacao';
import { Selo } from '../../../ui/Selo';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';
import { ehConflito } from '../../financeiro/comum';
import { fotoDoArquivo } from '../fotoDoArquivo';

const WEB = Platform.OS === 'web';
const LADO_DA_FOTO = 160;
const OPCOES_UF = [{ valor: '', rotulo: 'Não informar' }, ...UFS.map((uf) => ({ valor: uf as string, rotulo: uf as string }))];

/** A cópia local da foto (só no celular há arquivo no cache para apagar). */
const descartar = (foto: FotoPronta) => {
  if (!WEB) void apagarTemporaria(foto.uri);
};

/** O formulário do próprio perfil. O que está gravado vem de `perfil`; o que se digita fica aqui até "Salvar". */
export function EditorDoPerfil({ perfil, definir, aoMudar }: {
  perfil: PerfilProfissional;
  definir: (p: PerfilProfissional) => void;
  /** Gravou algo que a lista da equipe mostra. */
  aoMudar: () => void;
}) {
  const { avisar } = useAviso();
  const { pode } = useSessao();
  const [excluindo, setExcluindo] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [r, setR] = useState(() => rascunhoDoPerfil(perfil));
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [erroDaFoto, setErroDaFoto] = useState<string | null>(null);
  const [previa, setPrevia] = useState(false);
  const mudou = perfilMudou(r, perfil);
  const salvo = perfil.id !== null;
  const ocupado = salvando || publicando || enviandoFoto;

  const mudar = <K extends keyof RascunhoDoPerfil>(campo: K, valor: RascunhoDoPerfil[K]) => {
    setR((atual) => ({ ...atual, [campo]: valor }));
    setErros((e) => {
      const { [campo === 'preco' ? 'precoMensalCentavos' : campo]: _, ...resto } = e;
      return resto;
    });
  };

  /** Erro de gravação: o conflito recarrega o que vale; o resto vai no campo ou no alto. */
  const falhar = async (e: unknown) => {
    if (ehConflito(e)) {
      avisar('O perfil mudou em outro lugar. Recarregamos para você conferir.', 'neutro');
      try {
        const atual = await meuPerfilProfissional();
        definir(atual);
        setR(rascunhoDoPerfil(atual));
      } catch (falha) {
        setErro(textoDoErro(falha));
      }
      return;
    }
    const porCampo = errosPorCampo(e);
    setErros(porCampo);
    setErro(textoDoErro(e));
  };

  const salvar = async (): Promise<boolean> => {
    setSalvando(true);
    setErro(null);
    setErros({});
    try {
      const gravado = await salvarPerfilProfissional(corpoDoPerfil(r, perfil.versao));
      definir(gravado);
      setR(rascunhoDoPerfil(gravado));
      avisar('Perfil salvo.', 'sucesso');
      aoMudar();
      return true;
    } catch (e) {
      await falhar(e);
      return false;
    } finally {
      setSalvando(false);
    }
  };
  useGuardaDeSaida(mudou, salvar);

  const publicar = async (publicado: boolean) => {
    setPublicando(true);
    setErro(null);
    try {
      definir(await publicarPerfilProfissional(publicado));
      avisar(publicado ? 'Perfil publicado.' : 'Perfil retirado do ar.', 'sucesso');
      aoMudar();
    } catch (e) {
      await falhar(e);
    } finally {
      setPublicando(false);
    }
  };

  const excluir = async () => {
    setApagando(true);
    setErro(null);
    try {
      await excluirPerfilProfissional();
      const vazio = await meuPerfilProfissional();
      definir(vazio);
      setR(rascunhoDoPerfil(vazio));
      avisar('Perfil excluído.', 'sucesso');
      aoMudar();
    } catch (e) {
      setErro(textoDoErro(e));
    } finally {
      setApagando(false);
      setExcluindo(false);
    }
  };

  const enviarFoto = async (pronta: FotoPronta) => {
    setEnviandoFoto(true);
    setErroDaFoto(null);
    try {
      const dados = new FormData();
      await anexarFoto(dados, pronta);
      definir(await trocarFotoDoPerfil(dados));
      avisar('Foto do perfil salva.', 'sucesso');
      aoMudar();
    } catch (e) {
      setErroDaFoto(textoDoErro(e));
    } finally {
      descartar(pronta);
      setEnviandoFoto(false);
    }
  };
  const recusar = (e: unknown) => setErroDaFoto(e instanceof FotoRecusada ? e.message : textoDoErro(e));
  const escolher = async (origem: OrigemDaFoto) => {
    try {
      const pronta = await escolherFoto(origem, LIMITES_FOTO_DA_VITRINE);
      if (pronta) await enviarFoto(pronta);
    } catch (e) { recusar(e); }
  };
  const soltar = async (arquivo: File) => {
    try { await enviarFoto(await fotoDoArquivo(arquivo)); } catch (e) { recusar(e); }
  };
  const removerFoto = () => {
    setEnviandoFoto(true);
    removerFotoDoPerfil().then(() => {
      definir({ ...perfil, temFoto: false, fotoAtualizadaEm: null });
      avisar('Foto do perfil removida.', 'sucesso');
      setEnviandoFoto(false);
      aoMudar();
    }, (e: unknown) => {
      setEnviandoFoto(false);
      setErroDaFoto(textoDoErro(e));
    });
  };

  const falta = faltaParaPublicar(perfil);
  const caminho = perfil.codigo ? caminhoDoProfissional(perfil.codigo) : null;
  const texto = (campo: keyof typeof LIMITES_DO_PERFIL, rotulo: string, extra?: { linhas?: number; ajuda?: string }) => (
    <Campo rotulo={rotulo} valor={r[campo]} aoMudar={(t) => mudar(campo, t)} maxLength={LIMITES_DO_PERFIL[campo]} erro={erros[campo] ?? null} {...extra} />
  );

  return (
    <View style={estilos.blocos}>
      <Cartao titulo="Situação">
        <View style={estilos.linha}>
          <Selo texto={perfil.publicado ? 'Publicado' : 'Fora do ar'} tipo={perfil.publicado ? 'sucesso' : 'neutro'} />
          <Texto variante="suave" style={estilos.cresce}>
            {perfil.publicado ? 'Qualquer pessoa encontra você na busca de profissionais.' : 'Ninguém vê o seu perfil.'}
          </Texto>
        </View>
        {perfil.publicado && caminho ? <Texto selectable variante="pequeno">{`${ORIGEM_PUBLICA_DO_APP}${caminho}`}</Texto> : null}
        <LinhaDeAcoes>
          {perfil.publicado ? (
            <Botao rotulo="Retirar do ar" tipo="perigoTexto" carregando={publicando} desabilitado={salvando} aoTocar={() => void publicar(false)} />
          ) : (
            <Botao rotulo="Publicar perfil" carregando={publicando} desabilitado={!!falta || mudou || salvando}
              motivo={falta ?? 'Salve as alterações antes de publicar.'} aoTocar={() => void publicar(true)} />
          )}
          <Botao rotulo="Ver prévia" tipo="secundario" Icone={Eye} desabilitado={!salvo || mudou} motivo="Salve para ver a prévia."
            aoTocar={() => setPrevia(true)} />
          {perfil.publicado && caminho ? (
            <Botao rotulo="Abrir página pública" tipo="secundario" Icone={ExternalLink} aoTocar={() => router.push(caminho as never)} />
          ) : null}
        </LinhaDeAcoes>
      </Cartao>

      {erro ? <MensagemErro texto={erro} /> : null}

      <Cartao titulo="Foto">
        {salvo ? (
          <AreaDeFoto rotulo="Foto do perfil" dica={DICA_DA_FOTO_DA_VITRINE} lado={LADO_DA_FOTO} carregando={enviandoFoto}
            desabilitado={salvando || publicando} erro={erroDaFoto}
            previa={perfil.temFoto ? (
              <ImagemProtegida chave={`foto-do-perfil:${perfil.fotoAtualizadaEm}`} carregar={baixarFotoDoPerfil} descricao="Foto do perfil"
                tamanho={LADO_DA_FOTO} />
            ) : null}
            aoEscolher={() => void escolher('galeria')} aoSoltarArquivo={WEB ? (a) => void soltar(a) : undefined} aoRemover={removerFoto}
            extras={!WEB ? <Botao rotulo="Tirar foto" tipo="secundario" Icone={Camera} aoTocar={() => void escolher('camera')} desabilitado={ocupado} /> : null} />
        ) : <Texto variante="suave">Salve o perfil uma vez para enviar a foto.</Texto>}
      </Cartao>

      <Cartao titulo="Sobre você">
        {texto('nomePublico', 'Nome que aparece')}
        {texto('apresentacao', 'Apresentação', { linhas: 4 })}
        {texto('formacao', 'Formação', { linhas: 2 })}
        {texto('especialidades', 'Especialidades', { ajuda: 'Separe por vírgula. A busca procura por este texto.' })}
        {texto('avaliacaoInicial', 'Avaliação inicial', { ajuda: 'Como é o primeiro contato, se houver.' })}
      </Cartao>

      <Cartao titulo="Atendimento e preço">
        <Interruptor rotulo="Atendo online" valor={r.atendeOnline} aoMudar={(v) => mudar('atendeOnline', v)} />
        {erros.atendeOnline ? <MensagemErro texto={erros.atendeOnline} /> : null}
        <Interruptor rotulo="Atendo presencialmente" valor={r.atendePresencial} aoMudar={(v) => mudar('atendePresencial', v)} />
        <CamposEmLinha minimo={180}>
          {texto('cidade', 'Cidade')}
          <EscolhaEmFolha<string> rotulo="Estado" titulo="Escolha o estado" valor={r.uf ?? ''} opcoes={OPCOES_UF}
            aoMudar={(uf) => mudar('uf', uf || null)} rotuloEmCima />
          <Campo rotulo="Preço por mês, a partir de" valor={r.preco} numerico keyboardType="decimal-pad" inputMode="decimal"
            aoMudar={(t) => mudar('preco', mascaraDeMoeda(r.preco, t))} erro={erros.precoMensalCentavos ?? null} />
        </CamposEmLinha>
        {erros.uf ? <MensagemErro texto={erros.uf} /> : null}
        {pode('FINANCEIRO_LER') || perfil.mostrarPlanos ? (
          <Interruptor rotulo="Mostrar os planos da consultoria" valor={r.mostrarPlanos} aoMudar={(v) => mudar('mostrarPlanos', v)}
            ajuda="Os planos ativos da inscrição. O preço só aparece se o formulário de inscrição padrão mostrar preço." />
        ) : null}
      </Cartao>

      <Cartao titulo="Contato e registro">
        <CampoDeTelefone rotulo="WhatsApp para contato" valor={r.whatsapp} aoMudar={(t) => mudar('whatsapp', t)} erro={erros.whatsapp ?? null}
          ajuda="Só aparece para quem autorizar o envio dos próprios dados." />
        {texto('registroProfissional', 'Registro profissional', { ajuda: 'Ex.: número do conselho, quando a profissão pedir.' })}
        <Texto variante="pequeno">{situacaoDaConferencia(perfil)}</Texto>
        {perfil.verificacao && (r.nomePublico !== perfil.nomePublico || r.registroProfissional !== (perfil.registroProfissional ?? '')) ? (
          <Texto variante="pequeno">Trocar o nome ou o registro apaga a conferência.</Texto>
        ) : null}
      </Cartao>

      <LinhaDeAcoes alinhar="fim">
        {salvo ? <Botao rotulo="Excluir perfil" tipo="perigoTexto" desabilitado={ocupado} aoTocar={() => setExcluindo(true)} /> : null}
        <Botao rotulo="Salvar perfil" carregando={salvando} desabilitado={(salvo && !mudou) || publicando} motivo="Nada mudou."
          aoTocar={() => void salvar()} />
      </LinhaDeAcoes>

      <PainelConfirmacao visivel={excluindo} titulo="Excluir o perfil?" perigo carregando={apagando}
        mensagem="Os dados e a foto são apagados e a página pública deixa de abrir." rotuloConfirmar="Excluir perfil"
        aoConfirmar={() => void excluir()} aoCancelar={() => setExcluindo(false)} />

      {previa ? <Previa aoFechar={() => setPrevia(false)} /> : null}
    </View>
  );
}

/** A página como o público veria, com o que está salvo (mesmo antes de publicar). */
function Previa({ aoFechar }: { aoFechar: () => void }) {
  const dados = useCarregar('previa-do-perfil', () => previaDoPerfilProfissional());
  const p = dados.dados;
  return (
    <Folha visivel titulo="Prévia do perfil" subtitulo="Como fica na página pública." aoFechar={aoFechar} largura={LARGURA_FOLHA_LARGA}>
      {dados.erro ? <MensagemErro texto={textoDoErro(dados.erro)} erro={dados.erro} tentarDeNovo={dados.recarregar} /> : null}
      {!p && !dados.erro ? <Carregando texto="Carregando a prévia…" /> : null}
      {p ? (
        <View style={estilos.blocos}>
          <View>
            <Texto variante="titulo" nivel={3}>{p.nome}</Texto>
            {ondeAtende(p) ? <Texto variante="suave">{ondeAtende(p)}</Texto> : null}
          </View>
          <PerfilDoProfissional perfil={p} foto={p.temFoto ? (
            <ImagemProtegida chave={`previa-do-perfil:${p.fotoAtualizadaEm}`} carregar={baixarFotoDoPerfil} descricao={`Foto de ${p.nome}`} tamanho={120} />
          ) : <FotoPublicaDoProfissional codigo={p.codigo} nome={p.nome} temFoto={false} versao={null} lado={120} />} />
        </View>
      ) : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(2) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  cresce: { flexShrink: 1 },
});
