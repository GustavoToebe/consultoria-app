import { ArrowLeftRight, CalendarCheck, History, Search } from 'lucide-react-native';
import { useState } from 'react';

import type { ExercicioParaTroca, ExercicioPlano } from '../api/tipos';
import { podeTrocarPorQualquerExercicio } from '../dominio/cargaEmPlacas';
import { alternativaDaBusca, motivoSemTroca, TEXTO_BUSCA_SEM_CONEXAO } from '../dominio/trocaLivre';
import { useAluno } from '../offline/AlunoProvider';
import { useSessao } from '../sessao/SessaoProvider';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { GradeDeOpcoes } from '../ui/GradeDeOpcoes';
import { IconeBotao } from '../ui/IconeBotao';
import { ListaComIcones } from '../ui/ListaComIcones';
import { OpcaoCartao } from '../ui/OpcaoCartao';
import { Texto } from '../ui/Texto';
import { FolhaDeBuscaDeExercicio } from './FolhaDeBuscaDeExercicio';
import { useNomesDaTrocaLivre } from './nomesDaTrocaLivre';


/**
 * "Trocar só hoje" (plano `docs/planos/trocar-exercicio.md`, passo 3b): ícone na linha do "Como fazer" que abre a folha
 * com o exercício do plano e as alternativas que o treinador deixou. Escolher fecha a folha; o plano não muda. Com a
 * troca livre da consultoria ligada (`docs/planos/placas-no-aluno.md`, D9 a D13), a folha também traz "Trocar por outro
 * exercício", que abre a busca na biblioteca (só online, D12); o escolhido vale como uma alternativa sem vídeo e o nome
 * fica guardado no aparelho. Sem alternativa e sem a troca livre, nada aparece (a não ser para voltar ao do plano). Com
 * série já marcada hoje a troca fica presa ao que foi feito: a folha diz como destravar.
 */
export function TrocarSoHoje({ principal, doDia, podeTrocar, aoEscolher, outroDia }: {
  principal: ExercicioPlano;
  /** O exercício que vale hoje (o principal, uma alternativa ou o da troca livre). */
  doDia: ExercicioPlano;
  podeTrocar: boolean;
  /** `null` = voltar ao do plano. */
  aoEscolher: (exercicioId: string | null) => void;
  /** Registro de outra data ("17/10"); ausente = hoje. A troca vale para o dia registrado, e o texto diz qual. */
  outroDia?: string;
}) {
  const { avisar } = useAviso();
  const { alunoTrocaLivre, recarregarPerfil } = useSessao();
  const { online, pacote } = useAluno();
  const bloqueados = pacote?.pacote.exerciciosBloqueados;
  const { guardar } = useNomesDaTrocaLivre();
  const [aberta, setAberta] = useState<'opcoes' | 'busca' | null>(null);
  // 403 `TROCA_LIVRE_DESLIGADA` (o treinador desligou depois): some já, sem esperar o perfil recarregado.
  const [desligadaAgora, setDesligadaAgora] = useState(false);
  const alternativas = principal.alternativas ?? [];
  const livre = !desligadaAgora && podeTrocarPorQualquerExercicio({ opcaoDaConsultoria: alunoTrocaLivre, exercicioId: principal.exercicioId });
  const daBusca = doDia.exercicioId !== principal.exercicioId && !alternativas.some((a) => a.exercicioId === doDia.exercicioId);
  const so = outroDia ? `só em ${outroDia}` : 'só hoje';
  if (!alternativas.length && !livre && !daBusca && aberta === null) return null;

  const escolher = (exercicioId: string | null, nome: string) => {
    setAberta(null);
    if ((exercicioId ?? principal.exercicioId) === doDia.exercicioId) return;
    aoEscolher(exercicioId);
    avisar(exercicioId ? `${outroDia ? `Em ${outroDia}` : 'Hoje'}: ${nome} no lugar de ${principal.nome}.` : `De volta a ${principal.nome}, do plano.`);
  };
  const escolherDaBusca = (e: ExercicioParaTroca) => {
    const alternativa = alternativaDaBusca(e);
    // O nome antes da escolha: a tela do exercício já se redesenha com ele.
    guardar(alternativa);
    escolher(alternativa.exercicioId, alternativa.nome);
  };
  const desligada = () => {
    setDesligadaAgora(true);
    void recarregarPerfil().catch(() => undefined);
  };

  return (
    <>
      <IconeBotao Icone={ArrowLeftRight} rotulo="Trocar exercício" dica="Trocar exercício" aoTocar={() => setAberta('opcoes')} />
      {aberta === 'opcoes' ? (
        <Folha visivel titulo={`Trocar ${so}`} aoFechar={() => setAberta(null)}>
          {podeTrocar ? (
            <>
              <ListaComIcones itens={[
                { icone: CalendarCheck, texto: `Vale só para ${outroDia ? `o dia ${outroDia}` : 'hoje'}: o plano não muda.` },
                { icone: History, texto: 'Séries, cargas e recordes passam a ser do exercício escolhido.' },
              ]} />
              <GradeDeOpcoes rotulo="Exercício do dia">
                <OpcaoCartao
                  titulo={principal.nome}
                  descricao="Do plano"
                  selecionada={doDia.exercicioId === principal.exercicioId}
                  aoEscolher={() => escolher(null, principal.nome)}
                />
                {alternativas.map((a) => (
                  <OpcaoCartao
                    key={a.exercicioId}
                    titulo={a.nome}
                    descricao="Alternativa"
                    motivo={motivoSemTroca(bloqueados, a.exercicioId)}
                    selecionada={doDia.exercicioId === a.exercicioId}
                    aoEscolher={() => escolher(a.exercicioId, a.nome)}
                  />
                ))}
                {daBusca ? <OpcaoCartao titulo={doDia.nome} descricao="Escolhido na busca" selecionada aoEscolher={() => setAberta(null)} /> : null}
              </GradeDeOpcoes>
              {livre ? (
                <Botao tipo="acao" Icone={Search} rotulo="Trocar por outro exercício" aoTocar={() => setAberta('busca')}
                  desabilitado={!online} motivo={TEXTO_BUSCA_SEM_CONEXAO} />
              ) : null}
            </>
          ) : (
            <Texto>
              Você já marcou uma série de {doDia.nome} {outroDia ? `em ${outroDia}` : 'hoje'}, então o exercício do dia ficou definido. Para trocar, desmarque as séries feitas.
            </Texto>
          )}
        </Folha>
      ) : null}
      {aberta === 'busca' && principal.exercicioId ? (
        <FolhaDeBuscaDeExercicio titulo={`Trocar ${so}`} paraExercicioId={principal.exercicioId}
          aoEscolher={escolherDaBusca} aoFechar={() => setAberta(null)} aoDesligada={desligada} />
      ) : null}
    </>
  );
}
