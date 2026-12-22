import { FileText, ImageIcon, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ArquivoDoExame, Exame, FonteDeExames } from '../api/exames';
import { hojeEmBrasilia } from '../dominio/agendaPresencial';
import {
  analisarRascunho, DICA_DA_PRIVACIDADE_DOS_EXAMES, linhaVazia, LIMITES_DO_EXAME, rascunhoAlterado, rascunhoDoExame, rascunhoVazio, SELO_DE_PRIVACIDADE,
  type LinhaDoRascunho, type RascunhoDoExame,
} from '../dominio/exames';
import { dataParaTela } from '../dominio/formatos';
import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Campo } from '../ui/Campo';
import { CaixaSelecao } from '../ui/CaixaSelecao';
import { CampoData } from '../ui/Campos';
import { DicaDoBotao } from '../ui/DicaDoBotao';
import { Divisor } from '../ui/Divisor';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { IconeBotao } from '../ui/IconeBotao';
import { SeloDePrivacidade } from '../ui/RotuloDoCampo';
import { Texto } from '../ui/Texto';
import { FotoRecusada } from '../aluno/atualizacao/fotos/prepararFoto';
import { escolherFotoDoExame, escolherPdfDoExame, type ArquivoEscolhido } from './escolherArquivoDoExame';

/**
 * Cadastrar, corrigir e conferir um exame de sangue. Também é a tela de CONFERÊNCIA da leitura por IA: a proposta chega em
 * `inicial` (nada foi gravado) e a pessoa confere cada linha com o laudo antes de salvar; a equipe que salva confere o exame (o
 * aluno não altera mais), e o aluno que salva continua "Enviado pelo aluno" até a equipe conferir. O formulário guarda o texto
 * como o laudo traz (vírgula, "<", "Ausente"): quem lê o número é a API. Nada daqui vai a log: é dado de saúde.
 */
export function FolhaDoExame({ fonte, exame, inicial, deLeitura, arquivoHabilitado, aoFechar, aoSalvar }: {
  fonte: FonteDeExames;
  /** `null` = exame novo. */
  exame: Exame | null;
  /** O que a folha abre mostrando (a proposta da IA); sem ele, o gravado do exame ou um formulário vazio. */
  inicial?: RascunhoDoExame;
  /** Veio da leitura por IA: mostra o aviso de conferência. */
  deLeitura?: boolean;
  arquivoHabilitado: boolean;
  aoFechar: () => void;
  aoSalvar: (exame: Exame, mensagem: string) => void;
}) {
  const hoje = hojeEmBrasilia();
  const [aberto] = useState(() => (exame ? rascunhoDoExame(exame) : rascunhoVazio(dataParaTela(hoje))));
  const [form, setForm] = useState<RascunhoDoExame>(inicial ?? aberto);
  const [arquivo, setArquivo] = useState<ArquivoEscolhido | null>(null);
  const [erroDoArquivo, setErroDoArquivo] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  // Exame criado, mas com o arquivo que falhou: tentar de novo só reenvia o arquivo (nunca cria um segundo exame).
  const [criado, setCriado] = useState<Exame | null>(null);
  const analise = analisarRascunho(form, hoje);
  const alterado = rascunhoAlterado(aberto, form) || arquivo !== null || deLeitura === true;
  const { fechar, aviso } = useFecharComAviso(true, alterado && !salvando, () => { void arquivo?.descartar(); aoFechar(); });
  const mudar = (parte: Partial<RascunhoDoExame>) => setForm((f) => ({ ...f, ...parte }));
  const mudarLinha = (chave: string, parte: Partial<LinhaDoRascunho>) =>
    setForm((f) => ({ ...f, linhas: f.linhas.map((l) => (l.chave === chave ? { ...l, ...parte } : l)) }));

  const escolher = (qual: 'pdf' | 'foto') => {
    setErroDoArquivo(null);
    (qual === 'pdf' ? escolherPdfDoExame() : escolherFotoDoExame('galeria')).then(
      (a) => { if (a) { void arquivo?.descartar(); setArquivo(a); } },
      (e: unknown) => setErroDoArquivo(e instanceof FotoRecusada ? e.message : textoDoErro(e)),
    );
  };
  const tirarArquivo = () => { void arquivo?.descartar(); setArquivo(null); };

  const enviarArquivo = (alvo: Exame, a: ArquivoDoExame) => fonte.anexar(alvo.id, a);
  const salvar = async () => {
    if (!analise.corpo) return;
    setSalvando(true);
    setErro(null);
    try {
      let salvo = criado ?? (exame ? await fonte.alterar(exame.id, analise.corpo) : await fonte.criar(analise.corpo));
      if (!criado && !exame) setCriado(salvo);
      if (arquivo) {
        try {
          salvo = await enviarArquivo(salvo, arquivo.arquivo);
        } catch (e) {
          setSalvando(false);
          setErro(e);
          return;
        }
        void arquivo.descartar();
      }
      aoSalvar(salvo, exame ? 'Exame salvo.' : 'Exame cadastrado.');
    } catch (e) {
      setSalvando(false);
      setErro(e);
    }
  };

  const temArquivo = arquivo !== null || exame?.temArquivo === true;
  return (
    <Folha visivel titulo={exame ? 'Editar exame' : 'Novo exame'} aoFechar={fechar} telaCheiaNoCelular
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
          <DicaDoBotao rotulo="Salvar" acima motivo={salvando ? undefined : analise.motivo ?? undefined}>
            {(motivoNoBotao) => <Botao rotulo="Salvar" aoTocar={() => void salvar()} carregando={salvando} desabilitado={!analise.corpo} motivo={motivoNoBotao} />}
          </DicaDoBotao>
        </>
      )}>
      <View style={estilos.privacidade}><SeloDePrivacidade texto={SELO_DE_PRIVACIDADE} dica={DICA_DA_PRIVACIDADE_DOS_EXAMES} /></View>
      {deLeitura ? (
        <Texto variante="pequeno" accessibilityRole="alert">
          Leitura por IA: confira cada linha com o laudo, corrija o que estiver errado e adicione o que faltar antes de salvar. Nada foi salvo ainda.
        </Texto>
      ) : null}
      <View style={estilos.duas}>
        <View style={estilos.metade}>
          <CampoData rotulo="Data da coleta" nome="Data da coleta" regra="REGISTRO" valor={form.data} aoMudar={(data) => mudar({ data })} erro={analise.erroDaData} />
        </View>
        <View style={estilos.metade}>
          <Campo rotulo="Laboratório (opcional)" valor={form.laboratorio} aoMudar={(laboratorio) => mudar({ laboratorio })} maxLength={LIMITES_DO_EXAME.laboratorio} />
        </View>
      </View>

      <View style={estilos.bloco}>
        <Texto variante="rotulo">Arquivo do laudo (opcional)</Texto>
        {arquivoHabilitado ? (
          <>
            <Texto variante="pequeno">
              {arquivo ? `${arquivo.arquivo.tipo === 'application/pdf' ? 'PDF' : 'Foto'} escolhido: será enviado ao salvar.`
                : exame?.temArquivo ? `${exame.arquivoTipo === 'PDF' ? 'PDF' : 'Foto'} já anexado. Escolha outro para trocar.` : 'PDF ou foto do laudo, até 10 MB.'}
            </Texto>
            <View style={estilos.botoes}>
              <Botao rotulo={temArquivo ? 'Trocar por PDF' : 'Anexar PDF'} tipo="secundario" Icone={FileText} aoTocar={() => escolher('pdf')} desabilitado={salvando} />
              <Botao rotulo={temArquivo ? 'Trocar por foto' : 'Anexar foto'} tipo="secundario" Icone={ImageIcon} aoTocar={() => escolher('foto')} desabilitado={salvando} />
              {arquivo ? <Botao rotulo="Remover escolha" tipo="fantasma" aoTocar={tirarArquivo} desabilitado={salvando} /> : null}
            </View>
            {erroDoArquivo ? <MensagemErro texto={erroDoArquivo} /> : null}
          </>
        ) : (
          <Texto variante="pequeno">O envio de arquivos não está disponível agora. Você ainda pode digitar os valores do laudo.</Texto>
        )}
      </View>

      <Divisor />
      <View style={estilos.bloco}>
        <Texto variante="rotulo">Valores do laudo</Texto>
        <Texto variante="pequeno">Digite como está impresso no laudo. O app não interpreta os valores.</Texto>
        {form.linhas.map((l, i) => (
          <View key={l.chave} style={estilos.linha}>
            <View style={estilos.cabecaDaLinha}>
              <Texto variante="subtitulo">{`Marcador ${i + 1}`}</Texto>
              <IconeBotao Icone={Trash2} rotulo={`Remover o marcador ${i + 1}`} aoTocar={() => setForm((f) => ({ ...f, linhas: f.linhas.filter((x) => x.chave !== l.chave) }))} />
            </View>
            <Campo rotulo="Nome do marcador" rotuloAcessivel={`Nome do marcador ${i + 1}`} valor={l.nome} aoMudar={(nome) => mudarLinha(l.chave, { nome })}
              maxLength={LIMITES_DO_EXAME.nome} placeholder="Ex.: Glicose" erro={analise.erroDasLinhas[l.chave]?.nome} />
            <View style={estilos.duas}>
              <View style={estilos.metade}>
                <Campo rotulo="Valor" rotuloAcessivel={`Valor do marcador ${i + 1}`} valor={l.valor} aoMudar={(valor) => mudarLinha(l.chave, { valor })}
                  maxLength={LIMITES_DO_EXAME.valor} erro={analise.erroDasLinhas[l.chave]?.valor} />
              </View>
              <View style={estilos.metade}>
                <Campo rotulo="Unidade (opcional)" rotuloAcessivel={`Unidade do marcador ${i + 1}`} valor={l.unidade} aoMudar={(unidade) => mudarLinha(l.chave, { unidade })}
                  maxLength={LIMITES_DO_EXAME.unidade} placeholder="mg/dL" />
              </View>
            </View>
            <Campo rotulo="Faixa do laudo (opcional)" rotuloAcessivel={`Faixa do laudo do marcador ${i + 1}`} valor={l.faixa} aoMudar={(faixa) => mudarLinha(l.chave, { faixa })}
              maxLength={LIMITES_DO_EXAME.faixa} placeholder="Como o laudo traz, ex.: 70 a 99" />
            <CaixaSelecao rotulo="O laudo marca este valor como fora da faixa" marcado={l.foraDaFaixa} aoMudar={(foraDaFaixa) => mudarLinha(l.chave, { foraDaFaixa })} />
          </View>
        ))}
        <View style={estilos.botoes}>
          <Botao rotulo="Adicionar marcador" tipo="acao" Icone={Plus} aoTocar={() => setForm((f) => ({ ...f, linhas: [...f.linhas, linhaVazia()] }))}
            desabilitado={form.linhas.length >= LIMITES_DO_EXAME.marcadores} motivo={`Use até ${LIMITES_DO_EXAME.marcadores} marcadores por exame.`} />
        </View>
      </View>
      {criado ? <Texto variante="pequeno">O exame foi salvo, mas o arquivo não foi enviado. Toque em Salvar para tentar de novo.</Texto> : null}
      {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  privacidade: { flexDirection: 'row' },
  duas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  metade: { flexGrow: 1, flexBasis: 220, minWidth: 0 },
  bloco: { gap: espaco(1.5) },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  linha: { gap: espaco(1.5) },
  cabecaDaLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
