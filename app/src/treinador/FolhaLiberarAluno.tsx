import { Copy, Package, Plus, Ticket } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { gerarConvite } from '../api/rotas';
import type { AlunoDetalhe, ConviteGerado, Receita } from '../api/tipos';
import { linkDeAcessoNoWhatsApp, MOTIVO_SEM_TELEFONE_PARA_ENVIAR, traduzirErroDoAcesso } from '../dominio/acessoAoApp';
import { mensagemParaLiberar, type PartesDeLiberar } from '../dominio/liberarAluno';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { abrirLinkExterno } from '../ui/abrirLinkExterno';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { copiarOuFalhar } from '../ui/copiarOuFalhar';
import { MensagemErro } from '../ui/Estados';
import { Folha } from '../ui/Folha';
import { iconeWhatsApp } from '../ui/IconeWhatsApp';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { FolhaDeContratacao } from './financeiro/FolhaDeContratacao';
import { FolhaReceitas } from './FolhaReceitas';
import { AplicarAoAluno } from './planejamento/AplicarAoAluno';

/**
 * Depois de cadastrar o aluno: enviar o acesso, usar um pacote e contratar o plano, cada parte opcional e com a folha de sempre (o
 * pacote entra como rascunho e a contratação mantém a revisão dela). Uma folha por vez: esta espera a de dentro fechar e volta
 * dizendo o que foi feito. Não manda nada sozinha.
 */
export function FolhaLiberarAluno({ aluno, partes, aoFechar, aoMudarAcesso, aoMudarPastas, aoMudarFinanceiro, aoGerarContrato }: {
  aluno: AlunoDetalhe; partes: PartesDeLiberar; aoFechar: () => void;
  /** Convite gerado: a ficha precisa saber, senão o cartão geraria outro sem perguntar. */
  aoMudarAcesso: (conviteExpiraEm: string) => void; aoMudarPastas: () => void; aoMudarFinanceiro: () => void;
  aoGerarContrato: (contratacaoId: string) => void;
}) {
  const { marca } = useSessao();
  const { avisar } = useAviso();
  const [aberta, setAberta] = useState<'pacotes' | 'plano' | Receita | null>(null);
  const [feito, setFeito] = useState<{ pacote?: true; plano?: true }>({});
  const [convite, setConvite] = useState<ConviteGerado | null>(null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Quem responde depois de fechada não fecha a que foi aberta no lugar.
  const fechar = (qual: typeof aberta) => setAberta((a) => (a === qual ? null : a));

  if (aberta === 'pacotes') {
    return <FolhaReceitas tipo="PASTA_PLANO" titulo="Pacote (treino, dieta e mobilidade)" aoFechar={() => setAberta(null)} aoUsar={(r) => setAberta(r)} />;
  }
  if (aberta === 'plano') {
    return <FolhaDeContratacao alunoId={aluno.id} contratacao={null} aoFechar={() => fechar('plano')}
      aoMudar={() => { setFeito((f) => ({ ...f, plano: true })); aoMudarFinanceiro(); }} aoGerarContrato={aoGerarContrato} />;
  }
  if (aberta) {
    return <AplicarAoAluno modelo={aberta} alunoInicial={aluno.id} aoFechar={() => fechar(aberta)}
      aoAplicar={() => { fechar(aberta); setFeito((f) => ({ ...f, pacote: true })); aoMudarPastas(); }} />;
  }

  const mensagem = mensagemParaLiberar(aluno, convite, marca?.nome);
  const link = mensagem ? linkDeAcessoNoWhatsApp(aluno.telefone, mensagem) : null;
  const gerar = () => {
    setGerando(true);
    setErro(null);
    gerarConvite(aluno.id).then(
      (c) => { setGerando(false); setConvite(c); aoMudarAcesso(c.expiraEm); },
      (e: unknown) => { setGerando(false); setErro(traduzirErroDoAcesso(e).mensagem); },
    );
  };
  const copiar = () => {
    if (mensagem) copiarOuFalhar(mensagem).then(() => avisar('Mensagem copiada.', 'sucesso'), () => avisar('Não foi possível copiar.', 'perigo'));
  };
  const abrirWhatsApp = () => void abrirLinkExterno(link).then((abriu) => { if (!abriu) avisar('Não foi possível abrir o WhatsApp.', 'perigo'); });

  return (
    <Folha visivel titulo="Aluno cadastrado" subtitulo={aluno.nome} aoFechar={aoFechar} rodape={<Botao rotulo="Concluir" aoTocar={aoFechar} />}>
      <Texto variante="suave">Faça agora o que quiser. Tudo é opcional e continua na ficha do aluno.</Texto>
      {partes.acesso ? (
        <Parte titulo="Acesso ao app" texto={mensagem
          ? convite ? 'Convite pronto. Envie o link: ele só aparece agora.' : `Liberado. O aluno entra com ${aluno.emailDeAcesso} e o código que chega no e-mail.`
          : aluno.conviteExpiraEm ? 'Já existe um convite válido. Para gerar outro, use Acesso ao app, na aba Ficha do aluno.'
            : aluno.email ? 'O acesso pelo e-mail não foi liberado: ele pode já ser de outra conta. Gere um convite.'
              : 'Sem e-mail no cadastro. Gere um convite para o aluno criar o acesso.'}
          nota={mensagem && !link ? MOTIVO_SEM_TELEFONE_PARA_ENVIAR : undefined}>
          {mensagem ? (
            <>
              <Botao rotulo="Copiar mensagem" tipo="secundario" Icone={Copy} aoTocar={copiar} />
              <Botao rotulo="Enviar acesso no WhatsApp" tipo="acao" Icone={iconeWhatsApp(!!link)} desabilitado={!link} aoTocar={abrirWhatsApp} />
            </>
          ) : aluno.conviteExpiraEm ? null : <Botao rotulo="Gerar convite" tipo="acao" Icone={Ticket} carregando={gerando} aoTocar={gerar} />}
          {erro ? <MensagemErro texto={erro} /> : null}
        </Parte>
      ) : null}
      {partes.pacote ? (
        <Parte titulo="Treino e dieta" texto={feito.pacote ? 'Revise e publique na aba Planos. O aluno só vê depois de publicado.' : 'Comece por um pacote pronto. Ele entra como rascunho.'}
          selo={feito.pacote ? 'Rascunho criado' : undefined}>
          {feito.pacote ? null : <Botao rotulo="Usar pacote" tipo="acao" Icone={Package} aoTocar={() => setAberta('pacotes')} />}
        </Parte>
      ) : null}
      {partes.plano ? (
        <Parte titulo="Plano comercial" texto={feito.plano ? 'As cobranças ficam em Plano contratado, na aba Ficha do aluno.' : 'Escolha o plano, o valor e como cobrar.'}
          selo={feito.plano ? 'Plano contratado' : undefined}>
          {feito.plano ? null : <Botao rotulo="Contratar plano" tipo="acao" Icone={Plus} aoTocar={() => setAberta('plano')} />}
        </Parte>
      ) : null}
    </Folha>
  );
}

function Parte({ titulo, texto, nota, selo, children }: { titulo: string; texto: string; nota?: string; selo?: string; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.parte, { borderTopColor: cores.divisor }]}>
      <View style={estilos.titulo}>
        <Texto variante="bloco" nivel={3}>{titulo}</Texto>
        {selo ? <Selo texto={selo} tipo="sucesso" /> : null}
      </View>
      <Texto variante="suave">{texto}</Texto>
      {children ? <View style={estilos.acoes}>{children}</View> : null}
      {nota ? <Texto variante="pequeno">{nota}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  parte: { borderTopWidth: 1, paddingTop: espaco(2), gap: espaco(1) },
  titulo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
