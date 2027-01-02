// Gerado por `node scripts/novidades/gerar.mjs` a partir de app/novidades/*.md. Não edite à mão: edite o .md e gere de novo.
import type { Novidade } from '../leitura';

export const NOVIDADES: readonly Novidade[] = [
  {
    "id": "nov-2027-01-alergenos-na-dieta",
    "data": "2027-01-02",
    "titulo": "A dieta avisa o alérgeno do aluno no próprio alimento",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Com alergia ou intolerância na ficha, a dieta mostra Contém no alimento e, no que não foi conferido, pede para ver o rótulo. A classificação foi feita por IA, sem nutricionista.",
    "corpo": "- Vale no editor e na dieta do aluno, também sem internet.\n- Alimento que você criou, renomeou ou escreveu à mão fica como **não conferido**.\n- Para publicar mantendo um alimento com alerta, você confirma, e fica registrado.",
    "prs": [
      689
    ]
  },
  {
    "id": "nov-2027-01-cartao-sem-sair-do-app",
    "data": "2027-01-02",
    "titulo": "A página do cartão abre por cima do app",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "aluno",
    "area": "Financeiro",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Em Pagar no app, Pagar com cartão abre a página do Asaas por cima do app. O app confere o pagamento sozinho.",
    "corpo": "- Você informa o cartão só na página do Asaas. O app não recebe nem guarda os dados dele.\n- Fechou sem pagar? A cobrança continua em aberto.",
    "prs": []
  },
  {
    "id": "nov-2027-01-ciclo-da-aluna",
    "data": "2027-01-02",
    "titulo": "Ciclo menstrual: um resumo do que você registrou",
    "tipo": "novidade",
    "destaque": false,
    "publico": "aluno",
    "area": "Alunos",
    "para": [],
    "status": "rascunho",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Na tela do ciclo, o Resumo mostra quanto duram os seus ciclos e o que você mais marcou em cada fase. Você continua escolhendo o que o seu treinador vê.",
    "corpo": "- O acompanhamento é opcional, e só você liga, registra e apaga.\n- O resumo aparece a partir de três ciclos completos e é só a contagem do que você registrou.\n- O seu treinador só vê o resumo se você escolher Tudo.",
    "prs": [
      688
    ]
  },
  {
    "id": "nov-2027-01-ciclo-refeito",
    "data": "2027-01-02",
    "titulo": "Ciclo menstrual: a aluna escolhe o que você vê, agora com resumo",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "ALUNO_SENSIVEL_LER"
    ],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Em Alunos, na ficha, a linha Ciclo menstrual mostra o que a aluna liberou. Se ela escolheu Tudo, Ver ciclo traz também o resumo dos ciclos dela.",
    "corpo": "- Só a aluna liga, registra e apaga, e ela escolhe o que você vê: nada, só o momento e a fase, ou tudo. Ela pode mudar quando quiser.\n- Com Tudo e três ciclos completos, o resumo mostra a duração do ciclo e da menstruação, os últimos seis ciclos e o que ela mais marcou em cada fase.\n- Quem já usava o ciclo só aparece para você depois de escolher de novo o que mostrar.\n- Sem a permissão de ver dados sensíveis, nada disso aparece.\n- Fase e previsão são estimativas pelos registros dela. O ciclo só informa: não muda treino, dieta nem carga.",
    "prs": [
      688
    ]
  },
  {
    "id": "nov-2027-01-cuidados-anamnese-e-mobilidade",
    "data": "2027-01-02",
    "titulo": "Cuidados de saúde na anamnese e aviso na mobilidade",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "ALUNO_SENSIVEL_LER"
    ],
    "status": "publicado",
    "link": "/treinador/planejamento/orientacoes",
    "video": null,
    "capitulos": [],
    "resumo": "A anamnese pergunta os cuidados de saúde, a mobilidade avisa por região e o aluno não troca sozinho para um exercício marcado para não usar.",
    "corpo": "- A anamnese ganhou a pergunta **Cuidados de saúde**. O que o aluno adiciona chega para você confirmar.\n- O editor de mobilidade oferece os movimentos da biblioteca e avisa a região a conferir.\n- Publicar com um item marcado para não usar pede confirmação, e fica registrado quem manteve.\n- Na troca do dia, o aluno vê **Fale com seu treinador** no exercício marcado para não usar.\n- Nas **Orientações de cuidado**, dá para ligar exercícios a evitar e a preferir.\n\nO app mostra o que foi informado e por quem. Quem decide é você.",
    "prs": []
  },
  {
    "id": "nov-2027-01-cuidados-do-aluno",
    "data": "2027-01-02",
    "titulo": "O aluno informa dor e alergia, e o treino avisa por região",
    "tipo": "novidade",
    "destaque": true,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "ALUNO_SENSIVEL_LER"
    ],
    "status": "publicado",
    "link": "/treinador/planejamento/orientacoes",
    "video": null,
    "capitulos": [],
    "resumo": "O que o aluno informa chega no Início para você confirmar, o editor do treino avisa por região e a consultoria escreve as próprias orientações.",
    "corpo": "- O aluno informa pelo app, em Conta › Saúde, e registra **Senti dor** no exercício.\n- No Início, **Cuidados para revisar** mostra o que falta confirmar.\n- No editor do treino, o exercício avisa a região a conferir. As regiões vêm de uma classificação técnica do catálogo.\n- Em Planejamento, **Orientações de cuidado** guarda o texto da sua consultoria.\n\nO app mostra o que foi informado e por quem. Quem decide é você.",
    "prs": []
  },
  {
    "id": "nov-2027-01-desconto-e-pagamento-parcial",
    "data": "2027-01-02",
    "titulo": "Desconto nas próximas mensalidades e pagamento parcial",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Na ficha do aluno, Dar desconto vale para as próximas 1 a 12 mensalidades. Na cobrança em aberto, Pagamento parcial registra o que entrou e deixa só o resto em aberto. Os dois mostram o antes e o depois, e nada é cobrado nem enviado na hora.",
    "corpo": "- **Dar desconto** mostra cada mensalidade antes e depois, inclusive as que ainda vão ser geradas. O que falta aplicar aparece no Plano contratado e pode ser cancelado.\n- **Pagamento parcial** fica no menu ⋯ da cobrança. Para desfazer, use Desfazer baixa na linha \"Pagamento parcial\".",
    "prs": [
      683
    ]
  },
  {
    "id": "nov-2027-01-entrada-publica-unica",
    "data": "2027-01-02",
    "titulo": "Profissionais, consultorias e loja numa página só",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [
      "VITRINE_LER"
    ],
    "status": "publicado",
    "link": "/treinador/vitrine",
    "video": null,
    "capitulos": [],
    "resumo": "Quem procura você abre overtraining.app/profissionais e encontra três abas: Profissionais, Consultorias e Loja. Os itens que você marcou na vitrine de consultorias ficam na aba Loja. Os links que você já divulgou continuam funcionando.",
    "corpo": "- Aba sem ninguém não aparece.\n- Quem entra pela aba Loja e abre a sua página tem o botão **Voltar**. No link que você divulga ele não aparece.",
    "prs": [
      694
    ]
  },
  {
    "id": "nov-2027-01-feedback-do-aluno-em-post",
    "data": "2027-01-02",
    "titulo": "Use em um post o que o aluno escreveu, com a autorização dele",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Marca",
    "para": [
      "POST_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/atualizacoes",
    "video": null,
    "capitulos": [],
    "resumo": "Na atualização de quem autorizou, Usar em um post leva as respostas escritas para a página Feedbacks. O aluno autoriza no app dele, em Conta, Privacidade, Uso do que você escreve.",
    "corpo": "- Começa desligado para todos: só o aluno liga, com 18 anos ou mais e a data de nascimento no cadastro, e ele retira quando quiser.\n- Antes de criar o post, você confere que o trecho não fala de saúde, medicação ou exame nem identifica o aluno.\n- Se o aluno retirar, o post avisa e só baixa depois de você apagar as páginas com texto de aluno.",
    "prs": [
      685
    ]
  },
  {
    "id": "nov-2027-01-foco-e-relogio",
    "data": "2027-01-02",
    "titulo": "Foco, temporizadores e alarmes no aplicativo de computador",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "O aplicativo de computador ganhou a tela Foco, com sessões de foco, temporizadores, alarmes e cronômetro.",
    "corpo": "Fica no menu, em Acompanhamento. Fechar a janela ou o programa não perde nada do que você criou.\n\n- Faça uma sessão de foco de 15, 25, 50 minutos ou outra, ligada a uma tarefa se quiser, e acompanhe a meta do dia.\n- Durante o foco, os avisos do Overtraining ficam guardados e aparecem juntos no fim.\n- Crie alarmes para uma vez ou para os dias da semana. Eles tocam com o aplicativo aberto, mesmo minimizado.",
    "prs": [
      687
    ]
  },
  {
    "id": "nov-2027-01-posts-over-ajusta",
    "data": "2027-01-02",
    "titulo": "Posts: peça ao Over para ajustar o seu texto",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Marca",
    "para": [
      "POST_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/posts",
    "video": null,
    "capitulos": [],
    "resumo": "Em Já tenho o texto, Ajustar com o Over encurta e corrige o que você colou para caber nas páginas. Você compara o antes e o depois e só então decide.",
    "corpo": "- **Onde fica:** em Posts, toque em Novo post, escolha Já tenho o texto e cole o texto.\n- **Você decide:** o seu texto só muda se você tocar em Usar o ajustado.\n- **Créditos:** a tela mostra o previsto antes. Se falhar, nada é cobrado.\n- **Quem vê:** quem cria posts e usa o assistente. Post com texto de aluno não vai para a IA.",
    "prs": [
      690
    ]
  },
  {
    "id": "nov-2027-01-reajuste-e-repasse",
    "data": "2027-01-02",
    "titulo": "Reajuste em lote e repasse por membro",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/financeiro?aba=planos",
    "video": null,
    "capitulos": [],
    "resumo": "Em Planos, Reajustar alunos leva o preço atual a quem já contratou, com o antes e o depois de cada um. Em Movimentações, Repasse mostra a porcentagem de cada membro sobre o que foi recebido no mês.",
    "corpo": "- **Reajustar alunos** fica no menu do plano. Pagas e vencidas não mudam, e nada é cobrado nem enviado.\n- **Repasse** é só um relatório: a porcentagem de cada membro sobre o recebido dos alunos dele. Nada é pago nem lançado. Só o Administrador muda a porcentagem.",
    "prs": [
      686
    ]
  },
  {
    "id": "nov-2027-01-adiantar-e-renovar",
    "data": "2027-01-01",
    "titulo": "Adiante mensalidades e renove a parcela única",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Na ficha do aluno, Adiantar mensalidade gera de 1 a 6 mensalidades antes da hora, e Renovar abre o próximo ciclo da parcela única. Os dois mostram o antes e o depois, e nada é cobrado nem enviado na hora.",
    "corpo": "- **Adiantar mensalidade** mostra as novas, o que já estava em aberto e o total antes de confirmar.\n- **Renovar** também aparece em \"Encerraram sem renovar\", na Visão geral do Financeiro, e na ficha de quem já pagou a parcela única.",
    "prs": [
      680
    ]
  },
  {
    "id": "nov-2027-01-antes-e-depois-alinhado",
    "data": "2027-01-01",
    "titulo": "Antes e depois: alinhar os corpos ficou à mão",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "ATUALIZACAO_LER"
    ],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Em Criar imagem, o botão Alinhar corpos fica junto da prévia, a logo sai numa faixa só dela e os Stories não têm mais faixa preta.",
    "corpo": "- **Alinhar corpos** agora fica embaixo da prévia, sem abrir nenhuma aba. Na primeira vez, uma dica mostra como mexer nas fotos.\n- Sem moldura, a **logo** fica numa faixa embaixo, e não mais em cima da emenda das fotos.\n- Nos **Stories** sem moldura ou com a moldura Escura, o que sobra em volta das fotos leva a própria foto desfocada, nunca uma faixa preta.\n- A imagem que você baixa é igual à prévia, com ou sem moldura.",
    "prs": [
      662
    ]
  },
  {
    "id": "nov-2027-01-arrastar-entre-grupos",
    "data": "2027-01-01",
    "titulo": "Arraste o exercício para outra sessão e o alimento para outra refeição",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "A mesma alça que muda a ordem agora leva o exercício até a aba de outra sessão e o alimento até outra refeição, com Desfazer.",
    "corpo": "- **Treino:** segure a alça do exercício e solte na aba da sessão. Ele entra no fim dela, e o dia de cada sessão continua o mesmo.\n- **Dieta:** solte o alimento sobre outra refeição, ou use **Mover para outra refeição…** no ⋯. Ele entra no fim da primeira opção, com os mesmos valores.\n- **Sem mouse:** pegue a alça com Espaço e siga com as setas até passar da última posição.\n- **Soltou errado:** toque em **Desfazer**. O plano publicado só muda quando você publicar.",
    "prs": [
      666
    ]
  },
  {
    "id": "nov-2027-01-arrastar-perguntas-e-paginas",
    "data": "2027-01-01",
    "titulo": "Arraste perguntas, seções e páginas do post",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [
      "QUESTIONARIO_ALTERAR",
      "POST_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/planejamento",
    "video": null,
    "capitulos": [],
    "resumo": "No questionário e nos posts, a ordem muda arrastando pela alça. As setas continuam.",
    "corpo": "- **Questionário:** seções, perguntas e opções.\n- **Posts:** as páginas do carrossel, pela miniatura.\n- Depois de soltar, **Desfazer** volta a ordem de antes.",
    "prs": [
      674
    ]
  },
  {
    "id": "nov-2027-01-avisos-do-fim-do-teste",
    "data": "2027-01-01",
    "titulo": "O fim do teste grátis agora chega por e-mail e notificação",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [
      "CONTA_LER"
    ],
    "status": "publicado",
    "link": "/treinador/minha-conta",
    "video": null,
    "capitulos": [],
    "resumo": "O administrador é avisado quando faltam 2 dias, no último dia e quando o teste acaba, com o botão para escolher o plano.",
    "corpo": "- Cada aviso chega uma vez, só para o administrador da consultoria.\n- Quem já escolheu um plano não recebe.",
    "prs": [
      678
    ]
  },
  {
    "id": "nov-2027-01-avisos-no-sino",
    "data": "2027-01-01",
    "titulo": "Mais avisos no sino, e você escolhe quais",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador/ajustes",
    "video": null,
    "capitulos": [],
    "resumo": "O sino avisa atraso na atualização, contrato assinado e cobrança paga online. Em Aparência e preferências você liga e desliga os seus.",
    "corpo": "- Também dá para desligar a resposta de aluno às mensagens e o interessado novo.\n- Cada pessoa só vê o que o perfil dela permite.\n- Os avisos novos aparecem só no sino, sem notificação no celular.",
    "prs": [
      677
    ]
  },
  {
    "id": "nov-2027-01-cor-do-tipo-de-serie",
    "data": "2027-01-01",
    "titulo": "Escolha a cor de cada tipo de série",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [
      "MODELO_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/planejamento",
    "video": null,
    "capitulos": [],
    "resumo": "Na metodologia, abra um tipo de série e escolha a cor dele. A mesma cor aparece no treino e no app do aluno; \"Voltar à cor padrão\" desfaz.",
    "corpo": "",
    "prs": [
      665
    ]
  },
  {
    "id": "nov-2027-01-ficha-com-menos-toques",
    "data": "2027-01-01",
    "titulo": "Ficha do aluno com menos toques",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "ALUNO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Setas para o próximo aluno da lista, convite direto no WhatsApp e as alterações da anamnese aplicadas de uma vez.",
    "corpo": "- **Aluno anterior e próximo:** na ficha aberta pela lista de Alunos, as setas andam na mesma ordem, com a mesma busca e os mesmos filtros, e mantêm a aba.\n- **Convidar pelo WhatsApp:** no Acesso ao app, gera o convite e abre a conversa com a mensagem pronta. Quem envia é você.\n- **Aplicar todas ao cadastro:** na anamnese com duas ou mais alterações para revisar, uma confirmação mostra o antes e o depois de cada uma.",
    "prs": [
      674
    ]
  },
  {
    "id": "nov-2027-01-forca-e-jeito-do-over",
    "data": "2027-01-01",
    "titulo": "Força do Over mais clara, e o caminho quando ele não faz",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [
      "AGENTE_USAR"
    ],
    "status": "publicado",
    "link": "/treinador/configuracoes/assistente-de-ia?ver=aparencia",
    "video": null,
    "capitulos": [],
    "resumo": "A força do Over fica no topo da conversa, e cada resposta mostra os créditos que gastou. Mudar o treino e Mudar a dieta voltaram ao começo da conversa. Quando ele não faz algo, mostra o botão da tela certa.",
    "corpo": "- **Força e jeito do Over**, em Configurações › Assistente de IA: a força de um lado, com o gasto de cada uma e os créditos que restam, e o jeito de responder do outro.\n- **Na conversa**, o botão no topo troca a força só daquela conversa. **No post**, a força e o gasto previsto aparecem antes de gerar.\n- **Mudar o treino** e **Mudar a dieta**: o Over mostra a proposta, e você toca em **Aplicar no rascunho** ou **Recusar**. Nada muda antes disso.\n- **Dois alunos com o mesmo nome:** ele mostra a lista, com o que separa um do outro, e você escolhe.",
    "prs": [
      664
    ]
  },
  {
    "id": "nov-2027-01-inicio-notas-e-agenda",
    "data": "2027-01-01",
    "titulo": "Início: período nas notas e agenda mais limpa",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "Em Notas para ver, o filtro escolhe o período e tocar numa nota abre o treino já no exercício dela. A Agenda do Início mostra os Próximos 30 dias e avisa quando neles só há aniversários.",
    "corpo": "",
    "prs": [
      665
    ]
  },
  {
    "id": "nov-2027-01-liberar-aluno-e-avisos-de-uma-vez",
    "data": "2027-01-01",
    "titulo": "Libere o aluno e envie os avisos de uma vez",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "ALUNO_ALTERAR",
      "REGISTRO_REAGIR"
    ],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Ao cadastrar um aluno, envie o acesso, use um pacote e contrate o plano na mesma folha. Nas Automações, envie todos os avisos depois de conferir a lista.",
    "corpo": "- **Novo aluno:** depois de salvar, uma folha reúne enviar acesso, usar pacote (entra como rascunho) e contratar plano. Tudo é opcional.\n- **Automações, Para revisar:** Enviar todos no app mostra cada mensagem antes, para você desmarcar quem não deve receber.",
    "prs": [
      675
    ]
  },
  {
    "id": "nov-2027-01-link-com-nome",
    "data": "2027-01-01",
    "titulo": "Sua página de profissional com o seu nome no link",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Marca",
    "para": [
      "VITRINE_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/vitrine/perfil-profissional",
    "video": null,
    "capitulos": [],
    "resumo": "Em Vitrine, Perfil profissional, escolha um link como overtraining.app/t/seu-nome. Ele mostra nome e imagem ao ser colado no WhatsApp e no Instagram e tem QR code para baixar.",
    "corpo": "- O endereço é único e o link antigo, o do código, continua funcionando.\n- Se você trocar o nome, os anteriores continuam seus e levam à página nova.",
    "prs": [
      679
    ]
  },
  {
    "id": "nov-2027-01-marcar-todas",
    "data": "2027-01-01",
    "titulo": "No treino: marque as séries de uma vez e leve o peso para as próximas",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "aluno",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": "/aluno",
    "video": null,
    "capitulos": [],
    "resumo": "\"Usar nas próximas\" preenche as séries iguais com o que você digitou. \"Marcar todas\" marca as que faltam sem inventar peso nem repetição, e dá para desfazer.",
    "corpo": "",
    "prs": [
      668
    ]
  },
  {
    "id": "nov-2027-01-menos-toques-cobranca-e-contrato",
    "data": "2027-01-01",
    "titulo": "Menos toques na cobrança e no contrato",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "FINANCEIRO_ALTERAR",
      "CONTRATO_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Crie uma cobrança pela ficha com o aluno já escolhido e gere contratos direto na tela Contratos.",
    "corpo": "- **Ficha, no Plano contratado:** Nova cobrança abre com o aluno já escolhido.\n- **Contratos:** Gerar contrato começa pela escolha do aluno e abre a geração na ficha dele.",
    "prs": [
      675
    ]
  },
  {
    "id": "nov-2027-01-pagamento-abre-no-meu-plano",
    "data": "2027-01-01",
    "titulo": "O aviso de pagamento abre direto em Meu plano",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "aluno",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Tocar em Pagamento em aberto ou em Pausa do acesso, no Início, abre a Conta já em Meu plano, com a cobrança à vista.",
    "corpo": "",
    "prs": [
      675
    ]
  },
  {
    "id": "nov-2027-01-profissao-de-quem-respondeu",
    "data": "2027-01-01",
    "titulo": "Preencher a profissão de quem já respondeu",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Interessados",
    "para": [
      "ALUNO_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/interessados",
    "video": null,
    "capitulos": [],
    "resumo": "Em Interessados, o menu ⋯ tem \"Preencher profissão de quem já respondeu\": o app usa a anamnese e a inscrição e não troca o que já está preenchido.",
    "corpo": "",
    "prs": [
      665
    ]
  },
  {
    "id": "nov-2027-01-rascunho-do-campeonato",
    "data": "2027-01-01",
    "titulo": "A marca do campeonato não se perde sem internet",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "aluno",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/aluno/comunidade",
    "video": null,
    "capitulos": [],
    "resumo": "O que você preencheu para enviar, com o vídeo, fica guardado no aparelho mesmo se o app fechar, até enviar, descartar ou sair da conta, por no máximo 30 dias.",
    "corpo": "- **Onde fica:** em Comunidade, na aba Campeonatos, toque em Enviar marca.\n- **Sem internet:** preencha à vontade; o envio acontece quando a conexão voltar, no seu toque.\n- **Mudou de ideia:** toque em **Descartar**.",
    "prs": [
      666
    ]
  },
  {
    "id": "nov-2027-01-resultado-comparar-com",
    "data": "2027-01-01",
    "titulo": "Resultado do mês: escolha com qual mês comparar",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/financeiro?aba=lancamentos&parte=resultado",
    "video": null,
    "capitulos": [],
    "resumo": "Em Movimentações, Resultado, o Comparar com deixa escolher um dos 12 meses anteriores, como o mesmo mês do ano passado. O resultado do mês saiu da Visão geral, que repetia esta tela.",
    "corpo": "",
    "prs": [
      667
    ]
  },
  {
    "id": "nov-2027-01-segunda-conta-e-saldo",
    "data": "2027-01-01",
    "titulo": "Contas: nome da segunda conta do mesmo banco",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/financeiro",
    "video": null,
    "capitulos": [],
    "resumo": "A segunda conta no mesmo banco já vem com o número no nome, como \"Caixa 2\". E o Saldo inicial diz de que dia é o valor pedido.",
    "corpo": "",
    "prs": [
      665
    ]
  },
  {
    "id": "nov-2027-01-sem-registro-por-motivo",
    "data": "2027-01-01",
    "titulo": "Sem registro agora mostra o motivo de cada aluno",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "REGISTRO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/sem-registro",
    "video": null,
    "capitulos": [],
    "resumo": "Nunca entrou no app, entrou e não registrou, ou parou: filtre por motivo e chame no WhatsApp com um texto próprio para cada caso.",
    "corpo": "",
    "prs": [
      668
    ]
  },
  {
    "id": "nov-2027-01-tarefas-no-computador",
    "data": "2027-01-01",
    "titulo": "Tarefas no aplicativo de computador",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "O aplicativo de computador tem a sua lista de tarefas, com dia, hora, repetição e o aluno ligado a cada uma.",
    "corpo": "Fica no menu, em Acompanhamento, e só você vê a sua lista.\n\n- Escreva e aperte Enter para criar; toque na bolinha para concluir.\n- Com hora, o computador avisa quando ela chega, com o aplicativo aberto.\n- Na ficha do aluno, **Criar tarefa** já abre com ele escolhido.",
    "prs": [
      681
    ]
  },
  {
    "id": "nov-2027-01-tela-do-fim-do-teste",
    "data": "2027-01-01",
    "titulo": "Fim do teste: a equipe e o aluno agora sabem o que houve e com quem falar",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "A equipe lê que o teste acabou e que nada foi apagado. O aluno lê só que o acesso está pausado, com um botão para falar com você.",
    "corpo": "- O aluno não vê nada sobre teste, plano ou pagamento.\n- O botão **Falar com o treinador** aparece quando a consultoria tem WhatsApp cadastrado.\n- Quem cuida da assinatura continua vendo os planos.",
    "prs": [
      682
    ]
  },
  {
    "id": "nov-2027-01-trazer-alimentos",
    "data": "2027-01-01",
    "titulo": "Traga a sua planilha de alimentos pelo Trazer pronto",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Biblioteca",
    "para": [
      "BIBLIOTECA_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/biblioteca",
    "video": null,
    "capitulos": [],
    "resumo": "Em Biblioteca › Alimentos, o botão Trazer pronto lê a sua planilha ou o texto copiado dela, mostra o que achou e só então grava.",
    "corpo": "- Quem já está na biblioteca com o mesmo nome fica como está.\n- A TACO já está no app: não precisa trazer.",
    "prs": [
      677
    ]
  },
  {
    "id": "nov-2027-01-trocar-plano-sem-encerrar",
    "data": "2027-01-01",
    "titulo": "Troque o plano do aluno sem encerrar a contratação",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Na ficha do aluno, Trocar plano mostra o antes e o depois da contratação e de cada cobrança em aberto, e só grava quando você confirma. Na Visão geral do Financeiro, o recebido por plano agora fecha com o total, com a linha Avulsas e acordos.",
    "corpo": "- Escolha se o valor novo vale **no próximo ciclo** ou **agora**. Treino e dieta mudam na hora, nas duas opções.\n- Cobranças pagas e vencidas não mudam.\n- Se a primeira cobrança do plano novo ficar longe, a data aparece em destaque antes de confirmar.",
    "prs": [
      676
    ]
  },
  {
    "id": "nov-2027-01-varios-suplementos-de-uma-vez",
    "data": "2027-01-01",
    "titulo": "Adicione vários suplementos de uma vez na dieta",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Dieta",
    "para": [
      "DIETA_ALTERAR"
    ],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Em 'Suplemento da biblioteca', marque todos os que quer e adicione de uma vez, como nos alimentos.",
    "corpo": "- As marcas continuam quando você muda a busca, e o rodapé mostra os nomes marcados.\n- **Ergogênico da biblioteca** funciona do mesmo jeito.\n- A dose, o horário e a observação continuam por sua conta.",
    "prs": [
      674
    ]
  },
  {
    "id": "nov-2027-01-visto-e-proximo",
    "data": "2027-01-01",
    "titulo": "Dê o visto e passe para o próximo treino num toque",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [
      "REGISTRO_REAGIR"
    ],
    "status": "publicado",
    "link": "/treinador/treinos-concluidos",
    "video": null,
    "capitulos": [],
    "resumo": "No Início, em Treinos concluídos, o treino aberto agora tem Marcar como visto e Visto e próximo.",
    "corpo": "- **Visto e próximo** marca o treino aberto e já mostra o seguinte da lista. No último, marca e fecha.\n- **Marcar como visto** continua podendo ser desfeito: toque de novo.\n- É o mesmo visto da ficha do aluno.",
    "prs": [
      674
    ]
  },
  {
    "id": "nov-2026-12-achar-e-abrir-o-aluno",
    "data": "2026-12-31",
    "titulo": "Menos toques para achar e abrir o aluno",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "ALUNO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "A busca agora acha alunos pelo nome, a ficha abre o treino, a dieta e a mobilidade num toque, e a lista de Alunos mostra Para revisar e Atrasados à vista.",
    "corpo": "- **Busca:** digite o nome do aluno em Buscar (Ctrl+K no computador). No celular, a lupa fica no alto do Início. Com o campo vazio aparecem os últimos alunos que você abriu.\n- **Ficha, no Resumo:** Treino, Dieta e Mobilidade abrem direto o plano da pasta em uso.\n- **Ficha, no alto:** botão do WhatsApp e Marcar compromisso, com o aluno já escolhido.\n- **Lista de Alunos:** Para revisar e Atrasados em cima da lista. São o mesmo filtro Atualização do painel Filtros. O botão do WhatsApp fica na linha de cada aluno com telefone válido.",
    "prs": [
      646
    ]
  },
  {
    "id": "nov-2026-12-app-de-computador",
    "data": "2026-12-31",
    "titulo": "Overtraining para Windows e Mac",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "O Overtraining tem aplicativo de computador, com abas e atalhos de teclado. Baixe em Aparência e preferências ou em overtraining.app/baixar.",
    "corpo": "É a mesma conta do navegador, e depois de instalado o aplicativo se atualiza sozinho.\n\n- Baixe em [overtraining.app/baixar](https://www.overtraining.app/baixar).\n- Na primeira vez, o Windows ou o Mac avisa antes de abrir: a página de download diz como seguir.",
    "prs": []
  },
  {
    "id": "nov-2026-12-chave-pix-na-conta",
    "data": "2026-12-31",
    "titulo": "A chave Pix aparece no cadastro da conta",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_LER"
    ],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Em Dados para receber, a conta mostra a sua chave Pix, com parte escondida, e o atalho para alterar em Recebimento.",
    "corpo": "Em **Dados para receber**, a conta mostra a sua chave Pix, com parte escondida, para você conferir sem sair dali. Para trocar, use **Alterar em Recebimento**.",
    "prs": [
      642
    ]
  },
  {
    "id": "nov-2026-12-comecar-treino-no-inicio",
    "data": "2026-12-31",
    "titulo": "Começar o treino e marcar a refeição direto no Início",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "aluno",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "No Início, 'Começar treino' abre o primeiro exercício num toque, e o cartão da Dieta traz a próxima refeição com o ✓ para marcar ali mesmo.",
    "corpo": "- **Começar treino:** no cartão Hoje, vai direto ao primeiro exercício. Para conferir antes, **Ver a lista** fica ao lado.\n- **Próxima refeição:** aparece no cartão da Dieta quando a marcação está ligada e a refeição tem horário. Tocar de novo desmarca.",
    "prs": [
      670
    ]
  },
  {
    "id": "nov-2026-12-compartilhar-com-estilo",
    "data": "2026-12-31",
    "titulo": "O aluno compartilha o treino e as conquistas em sete estilos",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Depois do treino, o aluno escolhe o visual da imagem, põe a própria foto na moldura e mostra os emblemas do dia ou o elo. O nome da sua consultoria continua na imagem.",
    "corpo": "- **Estilos:** Padrão (o de sempre), Neon retrô, Fofo sombrio, Ácido, Cibersigilismo, Neo-tribal e Death metal.\n- **Conquistas:** em Conquistas, o aluno toca num emblema que já ganhou e compartilha só ele.\n- **O que nunca sai:** peso, medidas, dieta e os emblemas do Diário.",
    "prs": [
      638
    ]
  },
  {
    "id": "nov-2026-12-contas-com-banco",
    "data": "2026-12-31",
    "titulo": "Contas com o banco e os dados para receber",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/financeiro",
    "video": null,
    "capitulos": [],
    "resumo": "Em Financeiro, Movimentações, parte Contas, escolha o banco de cada conta e, se quiser, guarde titular, agência e número para copiar quando alguém for pagar.",
    "corpo": "- **Banco:** busque pelo nome ou pelo código, na lista do Banco Central. O nome da conta se preenche sozinho.\n- **Dados para receber:** titular, agência, número e tipo de conta, tudo opcional. A lista mostra só o final do número.\n- **Copiar dados da conta:** no menu da conta, para quem pode alterar o Financeiro. Cada consulta fica na auditoria.\n- O app nunca pede a senha do banco.",
    "prs": [
      634
    ]
  },
  {
    "id": "nov-2026-12-cuidados-de-saude",
    "data": "2026-12-31",
    "titulo": "Alergias, lesões, dores e liberação médica num lugar só na ficha",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "ALUNO_SENSIVEL_LER"
    ],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "O cartão Cuidados de saúde substitui o histórico de lesões na ficha do aluno. As lesões já registradas continuam lá. O app ainda não confere o plano com estes cuidados.",
    "corpo": "- Em **Cadastrar**, escolha o tipo: alergia, intolerância, lesão, dor, condição de saúde, cirurgia, medicamento, gestação ou outra restrição.\n- A **liberação médica** fica no pé do cartão, com data, validade e anexo.\n- A anotação interna é só da equipe.",
    "prs": []
  },
  {
    "id": "nov-2026-12-enviar-e-abrir-a-proxima",
    "data": "2026-12-31",
    "titulo": "Enviar o feedback e já abrir a próxima atualização",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Atualizações",
    "para": [
      "ATUALIZACAO_RESPONDER"
    ],
    "status": "publicado",
    "link": "/treinador/atualizacoes",
    "video": null,
    "capitulos": [],
    "resumo": "Ao revisar pela lista de Atualizações, 'Enviar e abrir a próxima' envia o feedback e abre a seguinte num toque só. 'Enviar feedback' continua ao lado.",
    "corpo": "Quando a fila acaba, o feedback é enviado e o app avisa \"Nada mais para revisar\".",
    "prs": [
      670
    ]
  },
  {
    "id": "nov-2026-12-estilo-do-elo",
    "data": "2026-12-31",
    "titulo": "O aluno escolhe o estilo do próprio elo",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Em Conquistas, o aluno troca o desenho do elo por Anilhas, Halter, Kettlebell ou Cinturão. Você decide quais ficam ligados em Configurações › Gamificação.",
    "corpo": "- **Só o desenho muda:** elo, divisão, XP e ranking continuam os mesmos.\n- **Onde aparece:** em Conquistas, na subida de elo, no ranking (cada aluno com o seu) e na imagem de compartilhar.\n- **As chaves:** todos os estilos começam ligados, e o Lapidado, o de sempre, não desliga. Se você desligar um estilo em uso, o aluno volta a ver o Lapidado, e a escolha dele volta quando você ligar de novo.",
    "prs": [
      640
    ]
  },
  {
    "id": "nov-2026-12-feito-no-plano-anterior",
    "data": "2026-12-31",
    "titulo": "Treino feito no plano anterior não se perde mais",
    "tipo": "correcao",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "O que o aluno fez no plano antigo que ainda estava no aparelho é aceito e chega até você.",
    "corpo": "Se o aluno treinou sem internet e você já tinha mudado o plano, o que ele marcou chega mesmo assim (por até 60 dias). Quando a pasta antiga foi finalizada, o que ele fez nos dias seguintes aparece na ficha como **Feito no plano anterior**. Com o plano novo no aparelho, ele termina o treino que já tinha começado e não começa outro no antigo.",
    "prs": [
      654
    ]
  },
  {
    "id": "nov-2026-12-mais-atalhos-no-perfil",
    "data": "2026-12-31",
    "titulo": "Mais atalhos no Perfil, com as suas favoritas primeiro",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador/perfil",
    "video": null,
    "capitulos": [],
    "resumo": "No celular, Perfil › Atalhos agora leva também a Contratos, Números, Comunidade, Posts, Vitrine, Automações, Satisfação e Sem registro, conforme o seu perfil.",
    "corpo": "As telas que você marca com a estrela em **Buscar telas** aparecem primeiro.",
    "prs": [
      670
    ]
  },
  {
    "id": "nov-2026-12-maquina-nao-divide-o-peso",
    "data": "2026-12-31",
    "titulo": "Sua máquina não divide o peso? Agora é só avisar",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "aluno",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Em Lançar peso, toque em \"Minha máquina não divide o peso\" e registre só o total.",
    "corpo": "- O app lembra a escolha nessa máquina, e seu treinador fica sabendo.\n- Para voltar atrás, toque em **Dividir o peso**.",
    "prs": [
      646
    ]
  },
  {
    "id": "nov-2026-12-montar-por-ponto-no-cluster",
    "data": "2026-12-31",
    "titulo": "Cluster e Rest-pause agora permitem montar o peso por ponto",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "aluno",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "No Cluster e no Rest-pause, o aluno monta o peso de cada ponto uma vez, no começo da série, e cada bloco ou etapa já vem com o total.",
    "corpo": "- **Uma vez só:** se o peso mudar numa etapa, as outras ficam como estão.\n- **Bloco com peso próprio** (uma porcentagem da WS, por exemplo) continua com a sugestão dele.",
    "prs": [
      637
    ]
  },
  {
    "id": "nov-2026-12-numero-de-pontos-da-maquina",
    "data": "2026-12-31",
    "titulo": "O perfil de resistência agora aceita de 2 a 6 pontos de anilha",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "No perfil de resistência, você adiciona, remove, renomeia e muda a ordem dos pontos da máquina, de 2 a 6.",
    "corpo": "- **Remover um ponto** não divide o peso dele entre os outros: o app mostra quanto falta para 100%.\n- **Três pontos** continuam com o desenho, a curva e os atalhos; com outro número, eles somem.\n- **Aluno em placas:** ele vê que você pediu o peso por ponto e pode tocar em \"Lançar em kg\".\n- **Exercício fora da biblioteca:** o editor avisa que o aluno só vê o pedido em texto e oferece \"Adicionar à biblioteca\".",
    "prs": [
      646
    ]
  },
  {
    "id": "nov-2026-12-pedido-e-feito-por-ponto",
    "data": "2026-12-31",
    "titulo": "O peso pedido em cada ponto agora aparece ao lado do que o aluno fez",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Em Ver treino e nos Treinos concluídos, compare o pedido e o feito em cada ponto da máquina.",
    "corpo": "- **Máquina sem esse ajuste:** aparece quando o aluno marca que a máquina dele não divide o peso.\n- **Histórico:** a linha \"Pedido\" vem acima do que ele fez, com o plano que valia no dia.",
    "prs": [
      646
    ]
  },
  {
    "id": "nov-2026-12-posts-ja-tenho-o-texto",
    "data": "2026-12-31",
    "titulo": "Posts: cole o seu texto e o app divide em páginas",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Marca",
    "para": [
      "POST_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/posts",
    "video": null,
    "capitulos": [],
    "resumo": "Em Posts, Novo post › Já tenho o texto monta o carrossel com o que você colou, sem mudar nenhuma palavra e sem gastar créditos. Também há o estilo novo Manchete.",
    "corpo": "- **Onde fica:** em Posts, toque em Novo post e escolha Já tenho o texto.\n- **Como divide:** uma linha em branco começa outra página. O que vier depois de \"Legenda:\" vai para a legenda.\n- **Confira antes:** mude a ordem das páginas, escolha o estilo e abra no editor.\n- **Manchete:** título grande, a sua marca no alto e uma seta para passar. Está em Aparência, junto dos outros estilos.",
    "prs": [
      658
    ]
  },
  {
    "id": "nov-2026-12-registrar-pagamento-na-linha",
    "data": "2026-12-31",
    "titulo": "Registrar pagamento direto na linha da cobrança",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/financeiro",
    "video": null,
    "capitulos": [],
    "resumo": "Em Cobranças, o botão de registrar o pagamento agora fica na linha, e o Financeiro abre na última aba que você usou.",
    "corpo": "- A revisão e a confirmação continuam: nada é registrado com um toque só.\n- A última aba fica guardada neste aparelho.",
    "prs": [
      670
    ]
  },
  {
    "id": "nov-2026-12-resultado-do-mes",
    "data": "2026-12-31",
    "titulo": "Resultado do mês por categoria no Financeiro",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/financeiro",
    "video": null,
    "capitulos": [],
    "resumo": "Em Movimentações, a parte Resultado mostra quanto entrou, quanto saiu, o que sobrou e o que ficou na consultoria, por categoria e ao lado do mês anterior. Em Exportar, leve o Resultado, o Extrato e as Cobranças num arquivo só, em PDF ou CSV.",
    "corpo": "",
    "prs": [
      660
    ]
  },
  {
    "id": "nov-2026-12-retorno-com-responsavel",
    "data": "2026-12-31",
    "titulo": "Retorno novo fica com quem marcou",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Interessados",
    "para": [
      "INSCRICAO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/interessados",
    "video": null,
    "capitulos": [],
    "resumo": "Ao marcar um retorno de interessado sem escolher o responsável, ele fica com quem marcou.",
    "corpo": "- **Responsável:** continua dando para escolher outra pessoa da equipe.\n- **Reagendar:** ao tirar o responsável, o retorno passa para quem salvou.",
    "prs": [
      653
    ]
  },
  {
    "id": "nov-2026-12-varios-alimentos-de-uma-vez",
    "data": "2026-12-31",
    "titulo": "Adicione vários alimentos de uma vez na dieta",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Dieta",
    "para": [
      "DIETA_ALTERAR"
    ],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Em 'Novo alimento', marque todos os alimentos que quer e adicione de uma vez, como já era nos exercícios.",
    "corpo": "- As marcas continuam quando você muda a busca ou os filtros, e o rodapé mostra os nomes marcados.\n- O primeiro já abre para ajustar a quantidade.\n- **Trocar alimento** continua um por vez.",
    "prs": [
      670
    ]
  },
  {
    "id": "nov-2026-12-video-do-exercicio",
    "data": "2026-12-31",
    "titulo": "Mostre o exercício com o seu próprio vídeo",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Biblioteca",
    "para": [
      "BIBLIOTECA_ALTERAR"
    ],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Envie um vídeo curto seu para um exercício da biblioteca. O aluno que tem o exercício no plano assiste dentro do treino, sem precisar de link do YouTube.",
    "corpo": "- **Onde fica:** em Biblioteca › Exercícios, abra o exercício e toque em Enviar vídeo, no quadro Vídeo próprio.\n- **Até 20 segundos, sem som:** se o vídeo for mais longo, você escolhe o trecho ali mesmo.\n- **Seus dados protegidos:** o som e o local da gravação saem do arquivo antes do envio.\n- **Espaço:** a consultoria tem 1 GB para esses vídeos, e o quadro mostra quanto já foi usado.",
    "prs": [
      636
    ]
  },
  {
    "id": "nov-2026-12-apagar-midia-do-treino",
    "data": "2026-12-30",
    "titulo": "O aluno pode apagar a foto ou o vídeo do treino que ele enviou",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "No app do aluno, o resumo do treino concluído ganhou Apagar em cada foto e no vídeo enviados. Depois disso o arquivo deixa de aparecer no seu Ver treino.",
    "corpo": "- **Só o aluno apaga:** o que ele apagar sai do treino e não dá para recuperar.\n- **Com o treino aberto:** se ele apagar enquanto você olha, no lugar aparece um aviso de que não está mais disponível.",
    "prs": [
      631
    ]
  },
  {
    "id": "nov-2026-12-dia-da-dieta",
    "data": "2026-12-30",
    "titulo": "Dieta do aluno: um dia só para as refeições e a água",
    "tipo": "correcao",
    "destaque": false,
    "publico": "treinador",
    "area": "Dieta",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Na aba Dieta, o aluno escolhe o dia no topo e marca as refeições e a água naquele dia. Antes, a refeição marcada ia sempre para hoje.",
    "corpo": "",
    "prs": []
  },
  {
    "id": "nov-2026-12-mover-plano-de-pasta",
    "data": "2026-12-30",
    "titulo": "Mover treino, dieta ou mobilidade para outra pasta",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Planos",
    "para": [
      "PASTA_ALTERAR"
    ],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "No menu ⋯ do plano, \"Mover para outra pasta\" leva o mesmo plano para outra pasta aberta do aluno, com o período dela, sem refazer nada.",
    "corpo": "",
    "prs": [
      632
    ]
  },
  {
    "id": "nov-2026-12-recado-do-treinador",
    "data": "2026-12-30",
    "titulo": "O aluno enxerga melhor as suas observações e as trocas da dieta",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "No app do aluno, o que você escreve aparece no quadro Do seu treinador, em letra maior, sem ficar escondido. Na dieta, as trocas de alimento abrem numa lista com a quantidade de cada opção.",
    "corpo": "- **Suas observações** (alimento, refeição, dieta, suplemento, exercício, série, treino e mobilidade) ganham um quadro próprio.\n- **Observação do exercício:** fica na tela, antes das séries; antes só aparecia ao tocar em Guia.\n- **Substituições:** o botão \"Pode trocar por 3 opções\" mostra uma opção por linha, com o nome e a quantidade em destaque.",
    "prs": [
      631
    ]
  },
  {
    "id": "nov-2026-12-agenda-google-ida-e-volta",
    "data": "2026-12-29",
    "titulo": "Google Agenda: agora nos dois sentidos",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Agenda",
    "para": [
      "AGENDA_LER"
    ],
    "status": "rascunho",
    "link": "/treinador/google-agenda",
    "video": null,
    "capitulos": [],
    "resumo": "O que você criar ou mudar na agenda Overtraining do Google volta para o app. Compromisso com aluno mudado lá espera a sua decisão antes de mudar aqui.",
    "corpo": "- **Criou no Google, apareceu aqui:** escolha a agenda Overtraining ao criar.\n- **Compromisso mudado no Google** não avisa o aluno sozinho: você vê o antes e o depois e escolhe Aplicar no app ou Manter.\n- **Mostrar o título dos meus eventos** vem ligado; desligue para o Google receber só \"Compromisso\".\n- **O ícone do Google** marca o que está nas duas agendas.\n- Nome de aluno, observação e dados de saúde não são enviados.",
    "prs": []
  },
  {
    "id": "nov-2026-12-agenda-janela-criar",
    "data": "2026-12-29",
    "titulo": "Agenda: criar compromisso e evento ficou mais rápido",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Agenda",
    "para": [
      "AGENDA_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/agenda",
    "video": null,
    "capitulos": [],
    "resumo": "O Criar abre uma janela pequena, com o próximo horário livre já sugerido e marcado na grade. O resto fica em linhas que abrem ao tocar, e Mais opções mostra o seu dia ao lado: arraste o compromisso para mudar o horário.",
    "corpo": "- **Tudo na mesma janela:** alunos ou título em cima; horário, local, observação, notificações e responsável em linhas. Toque para abrir, toque no ícone para fechar: nada se perde.\n- **A lista do fim diz a duração**, como \"10:00 · 1 h\". Digitar a hora continua valendo.\n- **Mais opções** (no computador) leva o que você já preencheu para a janela grande, com o dia do responsável à direita.\n- **Editar** usa a mesma janela.\n- **No celular** é uma tela só, com o Salvar sempre à vista.",
    "prs": []
  },
  {
    "id": "nov-2026-12-app-do-aluno-na-ficha",
    "data": "2026-12-29",
    "titulo": "Veja na ficha se o app do aluno está atualizado",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "A ficha do aluno mostra se ele está no app atualizado ou num Android antigo, com uma mensagem pronta de WhatsApp para a troca. Em Aparência e preferências, você e seus alunos veem o dia da versão e podem procurar atualização.",
    "corpo": "",
    "prs": []
  },
  {
    "id": "nov-2026-12-avisos-de-interessados",
    "data": "2026-12-29",
    "titulo": "Aviso na hora quando chega um interessado",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Interessados",
    "para": [
      "INSCRICAO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/interessados",
    "video": null,
    "capitulos": [],
    "resumo": "O sino e o celular avisam quando alguém se inscreve, quando pagam antes do aceite e, às 8h, quantos retornos você tem no dia.",
    "corpo": "- **Interessado novo:** o aviso vai para o responsável; sem responsável, para quem atende interessados.\n- **Pagou antes do aceite:** \"Pagamento recebido, falta aprovar\".\n- **Retornos do dia:** às 8h (Brasília), um resumo com a quantidade.\n- **Sem dados da pessoa:** o aviso não mostra nome, telefone nem respostas.\n- **Para desligar:** em Aparência e preferências, no cartão **Avisos no celular**.",
    "prs": []
  },
  {
    "id": "nov-2026-12-extrato-e-contas-a-pagar",
    "data": "2026-12-29",
    "titulo": "Extrato completo e contas a pagar no Financeiro",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/financeiro",
    "video": null,
    "capitulos": [],
    "resumo": "Em Movimentações, o Extrato junta pagamentos dos alunos, lançamentos, transferências e taxas, com o quanto entrou e saiu. Em A pagar, veja o que está atrasado e marque como paga; o Início avisa.",
    "corpo": "",
    "prs": []
  },
  {
    "id": "nov-2026-12-interessados-aceitos",
    "data": "2026-12-29",
    "titulo": "Interessados aceitos à vista, com a ficha a um toque",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Interessados",
    "para": [
      "INSCRICAO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/interessados?situacao=ACEITA",
    "video": null,
    "capitulos": [],
    "resumo": "Na Lista de Interessados, uma faixa separa Em atendimento, Aceitos, Encerrados e Todos, com a contagem de cada um. Em Aceitos você vê a data do aceite e abre a ficha do aluno. Na ficha, em Dados, ficam as respostas da inscrição.",
    "corpo": "- **Aceitos sem abrir o filtro:** a faixa fica acima da busca, na Lista. No Kanban, **Ver aceitos** leva direto a ela.\n- **Data do aceite:** em Aceitos, ela aparece no lugar do próximo retorno, com **Abrir ficha** na linha.\n- **Depois de aprovar:** o app diz onde a inscrição ficou e oferece abrir a ficha do aluno.\n- **Respostas da inscrição:** na ficha do aluno, em Dados, no cartão Objetivo e observações. Aparece só para quem veio de uma inscrição e para quem pode ver dados sensíveis.",
    "prs": []
  },
  {
    "id": "nov-2026-12-interessados-para-fazer-agora",
    "data": "2026-12-29",
    "titulo": "Interessados: o que fazer agora, numa fila só",
    "tipo": "novidade",
    "destaque": true,
    "publico": "treinador",
    "area": "Interessados",
    "para": [
      "INSCRICAO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/interessados",
    "video": null,
    "capitulos": [],
    "resumo": "No alto de Interessados, uma fila diz quem atender primeiro e o que fazer. Depois do WhatsApp, o app pergunta como foi.",
    "corpo": "- **Para fazer agora:** quem pagou e falta aprovar, retornos atrasados, novas sem contato, retornos de hoje e paradas. Cada pessoa aparece uma vez, com um botão.\n- **Como foi?** Ao abrir o WhatsApp, marque **Respondeu**, **Não respondeu** ou **Depois**. A lista mostra quantas tentativas ficaram sem resposta. Também dá para registrar ligação e conversa presencial.\n- **Perguntas em destaque:** escolha até 3 perguntas do formulário em **Configurar**. A resposta aparece na lista e no Kanban, vira filtro e mostra a conversão nos indicadores.\n- **Aceitos:** cada pessoa mostra o próximo passo que falta, como \"Falta a anamnese\", e há o filtro **Com passo pendente**.\n- **Chamar de novo em:** ao registrar uma desistência, marque uma data. No dia, a pessoa volta para a fila com **Reabrir e chamar**.",
    "prs": []
  },
  {
    "id": "nov-2026-12-movimentacoes-e-contas",
    "data": "2026-12-29",
    "titulo": "Contas, saídas a pagar e comprovante no Financeiro",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_LER"
    ],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "A aba Lançamentos agora é Movimentações. Cadastre suas contas e veja o saldo registrado de cada uma, transfira entre elas e diga onde cai cada recebimento. Nas saídas, marque o que está a pagar, repita todo mês ou em parcelas e guarde o comprovante.",
    "corpo": "",
    "prs": []
  },
  {
    "id": "nov-2026-12-peso-de-cada-ponto",
    "data": "2026-12-29",
    "titulo": "Lance o peso de cada ponto da máquina",
    "tipo": "novidade",
    "destaque": false,
    "publico": "aluno",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": "/aluno",
    "video": null,
    "capitulos": [],
    "resumo": "Na máquina com três pontos de anilha, veja o que o treinador pediu em cada ponto, digite o peso de um lado e o app soma os dois. No back-off, o peso de cada ponto já vem sugerido.",
    "corpo": "",
    "prs": [
      588
    ]
  },
  {
    "id": "nov-2026-12-profissao-do-aluno",
    "data": "2026-12-29",
    "titulo": "Profissão na ficha e nos filtros",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "ALUNO_LER",
      "INSCRICAO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "A ficha do aluno ganhou a profissão, e dá para filtrar Alunos e Interessados por ela. O que a pessoa responde na inscrição ou na anamnese vai para a ficha.",
    "corpo": "- **Na ficha:** em Dados, no cartão Identificação, e no cadastro novo. Ao digitar, aparecem as que a sua consultoria já usa.\n- **Filtro Profissão:** em Alunos e em Interessados, com quantas pessoas têm cada uma, busca e **Não informada**. Dá para marcar várias.\n- **Em Interessados:** a profissão aparece abaixo do nome, na Lista e no Kanban.\n- **Sem digitar de novo:** ao aprovar o interessado, a resposta da inscrição vai para a ficha. Na anamnese, preenche se estiver vazia; se for diferente, fica para você revisar.\n- **O aluno corrige a dele:** em Conta › Meus dados.",
    "prs": []
  },
  {
    "id": "nov-2026-12-receitas-de-cardio",
    "data": "2026-12-29",
    "titulo": "Monte o cardio a partir de uma receita pronta",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "No exercício de cardio, Usar receita de cardio traz 9 prontas (leve, HIIT, SIT, RST e mais) e as que você salvar, com o tempo total e o desenho de cada bloco. O editor também mostra o desenho do treino, e o bloco novo não aparece mais com erro antes de você preencher.",
    "corpo": "",
    "prs": []
  },
  {
    "id": "nov-2026-12-reserva-online-telas",
    "data": "2026-12-29",
    "titulo": "Reserva online mais fácil de configurar",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Agenda",
    "para": [
      "AGENDA_LER"
    ],
    "status": "publicado",
    "link": "/treinador/reserva-online",
    "video": null,
    "capitulos": [],
    "resumo": "Ligue os dias em que atende, escolha os horários e copie para os outros dias. Férias e feriados vão num calendário, cada link fica num cartão com Copiar e Ver página, e a Agenda ganhou o atalho Reserva online.",
    "corpo": "",
    "prs": []
  },
  {
    "id": "nov-2026-12-sair-da-pasta",
    "data": "2026-12-29",
    "titulo": "Sair dos planos da pasta ficou mais direto",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Planos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Ao sair com um só plano alterado na pasta, a janela mostra o que mudou e os botões Sair sem salvar, Continuar editando e Salvar e sair. Com mais de um, cada plano tem Descartar e Salvar.",
    "corpo": "",
    "prs": []
  },
  {
    "id": "nov-2026-12-assistente-explicado",
    "data": "2026-12-28",
    "titulo": "Assistente de IA: a tela agora explica como o Over aprende com você",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Configurações",
    "para": [
      "AGENTE_USAR"
    ],
    "status": "publicado",
    "link": "/treinador/configuracoes/assistente-de-ia",
    "video": null,
    "capitulos": [],
    "resumo": "Em Configurações › Assistente de IA, cada aba diz para que serve, o que enviar e o que acontece com o arquivo, com exemplos. Depois do primeiro material, a explicação fica em Como funciona.",
    "corpo": "",
    "prs": [
      578
    ]
  },
  {
    "id": "nov-2026-12-cardio-do-aluno",
    "data": "2026-12-28",
    "titulo": "O cardio do seu aluno agora é em tela cheia",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "O aluno abre Cardio no Início ou no Treino, vê o que você pediu para hoje e conta o tempo em tela cheia, com meta e com cada fase do intervalado. Ao salvar, o bloco do treino fica feito e ele vê a semana e o recorde.",
    "corpo": "",
    "prs": [
      579
    ]
  },
  {
    "id": "nov-2026-12-carga-e-ajustes",
    "data": "2026-12-28",
    "titulo": "Montar o peso da série ficou mais simples",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "aluno",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": "/aluno",
    "video": null,
    "capitulos": [],
    "resumo": "\"Montagem\" agora é \"Carga e ajustes\": o total no topo, as anilhas a um toque e os ajustes do banco sem precisar dar nome à máquina. Na próxima vez, \"Usar\" repete tudo.",
    "corpo": "",
    "prs": [
      589
    ]
  },
  {
    "id": "nov-2026-12-digitou-salvou",
    "data": "2026-12-28",
    "titulo": "O que você preenche no treino agora é salvo sozinho",
    "tipo": "correcao",
    "destaque": false,
    "publico": "aluno",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": "/aluno",
    "video": null,
    "capitulos": [],
    "resumo": "Preencheu o peso e as repetições? A série é salva sozinha e enviada quando houver internet. Se ficou um treino de outro dia sem salvar, o app avisa ao abrir.",
    "corpo": "",
    "prs": [
      582
    ]
  },
  {
    "id": "nov-2026-12-iniciar-pasta-nova",
    "data": "2026-12-28",
    "titulo": "Copie a pasta e já entregue ao aluno no mesmo passo",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Planos",
    "para": [
      "PASTA_ALTERAR"
    ],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Ao copiar ou renovar uma pasta, marque Iniciar a pasta nova: ela é publicada na hora ou agendada para a data de início, sem precisar publicar depois.",
    "corpo": "",
    "prs": [
      583
    ]
  },
  {
    "id": "nov-2026-12-pagina-do-treinador",
    "data": "2026-12-28",
    "titulo": "Sua página de profissional ficou mais completa e fácil de divulgar",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Marca",
    "para": [
      "VITRINE_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/vitrine/perfil-profissional",
    "video": null,
    "capitulos": [],
    "resumo": "A página tem capa, foto grande, o que o aluno recebe, planos, horários e os itens da sua página pública. No editor, a prévia acompanha o que você digita, uma lista mostra o que falta e um botão copia o link para divulgar.",
    "corpo": "A busca de profissionais também mudou: um campo só para cidade, objetivo ou nome, com os botões Todos, Online e Presencial.\n\nQuem abre a página toca em **Quero conversar**, autoriza o envio do contato e só então recebe o seu WhatsApp.\n\nSe o seu perfil já está publicado, ele continua no ar com o que você tinha preenchido. Vale abrir o editor e completar o que falta.",
    "prs": []
  },
  {
    "id": "nov-2026-12-perfil-de-resistencia",
    "data": "2026-12-28",
    "titulo": "Diga quanto do peso vai em cada ponto da máquina",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Na máquina com três pontos de anilha, peça a porcentagem em cima, no meio e embaixo, com um desenho e três atalhos. Os pontos podem ser renomeados. Dá para deixar um recado. O aluno lança o peso de cada ponto e o app soma.",
    "corpo": "",
    "prs": [
      588
    ]
  },
  {
    "id": "nov-2026-12-peso-desde-o-comeco",
    "data": "2026-12-28",
    "titulo": "O peso do aluno agora mostra o total desde o começo",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "ALUNO_SENSIVEL_LER"
    ],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "A partir de três registros, o cartão Peso mostra \"Desde o começo\": a diferença entre o último e o primeiro peso do aluno, também na revisão da atualização.",
    "corpo": "",
    "prs": [
      583
    ]
  },
  {
    "id": "nov-2026-12-proxima-atualizacao",
    "data": "2026-12-28",
    "titulo": "A próxima atualização aparece para o aluno mesmo depois da anterior",
    "tipo": "correcao",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Ao mudar o período de uma pasta já respondida, a nova data passa a ser criada, e o Início do aluno mostra a próxima. A ficha avisa quando a pasta em uso está sem próxima atualização.",
    "corpo": "Em **Editar pasta**, se o aluno já enviou a atualização e você mudar as datas, o app sugere **Copiar para outro período** para começar um ciclo novo. Salvar continua funcionando.",
    "prs": [
      585
    ]
  },
  {
    "id": "nov-2026-12-web-atualiza-sozinha",
    "data": "2026-12-28",
    "titulo": "No navegador, o app passa a se atualizar sozinho",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Quando sai uma versão nova, o app no navegador (ou instalado pela tela inicial) troca sozinho num momento em que nada se perde: sem treino em andamento, edição por salvar ou envio em curso. Você e seus alunos continuam logados.",
    "corpo": "",
    "prs": [
      583
    ]
  },
  {
    "id": "nov-2026-12-campeonatos",
    "data": "2026-12-24",
    "titulo": "Os Desafios viraram Campeonatos, com marca validada por vídeo",
    "tipo": "novidade",
    "destaque": true,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Além da constância, você pode criar campeonato de maior carga ou mais repetições: o aluno envia o vídeo e a equipe valida antes de entrar no placar.",
    "corpo": "- Em **Novo campeonato**, escolha Constância ou Marca.\n- Os vídeos à espera aparecem em **Para validar**, na aba Campeonatos e no Início.\n- Só tentativa validada entra no placar.\n- Para competir por marca o aluno precisa ter 18 anos ou mais e a data de nascimento no cadastro.",
    "prs": []
  },
  {
    "id": "nov-2026-12-temporadas",
    "data": "2026-12-24",
    "titulo": "A gamificação passa a valer por temporadas a partir de 04/01/2027",
    "tipo": "novidade",
    "destaque": true,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "De 04/01/2027 em diante, XP e patente valem por temporada de 13 semanas e todos recomeçam em Ferro III. O que veio antes fica guardado como Pré-temporada 2026.",
    "corpo": "Cada semana vale até **100 XP**:\n\n- treinos, até 70, na proporção da meta da semana;\n- semana cumprida, 20;\n- recorde de carga, 5, até dois por semana.\n\nO ranking passa a somar o XP da temporada. O detalhe está na Ajuda, em **Temporadas da gamificação**.",
    "prs": [
      534
    ]
  },
  {
    "id": "nov-2026-12-alunos-de-cada-patente",
    "data": "2026-12-23",
    "titulo": "Veja quem está perto de subir em cada patente",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Configurações",
    "para": [
      "COMUNIDADE_MODERAR"
    ],
    "status": "publicado",
    "link": "/treinador/configuracoes/gamificacao",
    "video": null,
    "capitulos": [],
    "resumo": "Em Configurações › Gamificação, toque numa patente: os alunos aparecem em linhas, com quanto falta para cada um subir, busca, ordem e filtro por divisão.",
    "corpo": "- **Divisões como filtro:** toque em Ferro III, por exemplo, para ver só os alunos dela. Toque de novo para voltar a todos.\n- **Mais perto de subir:** a lista já vem nessa ordem. Você também pode ordenar por nome.\n- **Quase lá:** marca quem está a 20 XP ou menos da próxima divisão.\n- Toque na linha para abrir a ficha do aluno.",
    "prs": []
  },
  {
    "id": "nov-2026-12-anotar-aquecimento-e-feeder",
    "data": "2026-12-23",
    "titulo": "Aquecimento e feeder: o aluno anota se quiser, e você escolhe o padrão",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": "/treinador/planejamento?aba=treino&tipo=metodologia",
    "video": null,
    "capitulos": [],
    "resumo": "Em Metodologias, uma opção só diz se os alunos anotam carga e repetições no aquecimento e no feeder. Vale na hora, sem publicar de novo, e cada aluno pode mudar no próprio app.",
    "corpo": "- **Um lugar só:** no topo de Metodologias, ligue ou desligue **Alunos anotam aquecimento e feeder**. A opção que ficava dentro de cada tipo de série saiu.\n- **O aluno decide:** no exercício e nas preferências dele há **Anotar aquecimento e feeder**. Enquanto ele não mexer, vale o seu padrão.\n- **Sempre opcional:** em branco, o treino conclui do mesmo jeito. O que ele anotar aparece no histórico dele e no \"Ver treino\", e não entra em recordes.\n- **Primeira vez no exercício:** o app pergunta qual carga o aluno vai usar na série de trabalho e já calcula as sugestões do aquecimento.",
    "prs": []
  },
  {
    "id": "nov-2026-12-subida-de-patente",
    "data": "2026-12-23",
    "titulo": "Subir de patente ganhou uma comemoração em tela cheia",
    "tipo": "novidade",
    "destaque": false,
    "publico": "aluno",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": "/aluno/conquistas",
    "video": null,
    "capitulos": [],
    "resumo": "Quando você sobe de patente, o app mostra o símbolo novo, quanto falta para a próxima e um cartão para compartilhar. Dá para rever em Conquistas.",
    "corpo": "",
    "prs": []
  },
  {
    "id": "nov-2026-12-ajustes-no-treino-do-aluno",
    "data": "2026-12-16",
    "titulo": "Treino do aluno: última carga, carga de hoje e contagem de exercícios acertadas",
    "tipo": "correcao",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "A última carga volta a aparecer em exercício criado livre, o cartão mostra a carga de hoje e o contador de exercícios concluídos bate com os cartões verdes.",
    "corpo": "Três acertos no treino que o aluno executa no app.\n\n- **Última carga em exercício livre:** o exercício criado direto no treino, sem vínculo com a biblioteca, agora guarda a carga e mostra a última carga no treino seguinte, em vez de ficar vazio.\n- **Carga de hoje no cartão:** ao registrar a carga da série de trabalho e marcar o ✓, o cartão do exercício já mostra **Carga hoje**, na frente da carga do treino anterior.\n- **Contagem no topo da sessão:** o \"X de Y exercícios\" passa a contar o exercício assim que as séries de trabalho estão concluídas, sem depender das séries de aquecimento ou preparação.\n\nTambém ficou mais firme o **ⓘ** das técnicas como Rest-pause e Cluster: se você deixar a explicação em branco em Marca > Metodologia, o aluno e o seu editor mostram a explicação padrão em vez de esconder o ⓘ.",
    "prs": [
      389
    ]
  },
  {
    "id": "nov-2026-12-aquecimento-e-feeder-so-guia",
    "data": "2026-12-16",
    "titulo": "Aquecimento e feeder viram guia no treino do aluno, e o treino esquecido é recuperado",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": "/treinador/marca",
    "video": null,
    "capitulos": [],
    "resumo": "O aluno só registra a série de trabalho: aquecimento e feeder aparecem como guia com a carga sugerida. Treino esquecido aberto gera lembrete e pode ser salvo no dia seguinte.",
    "corpo": "O aluno perde menos tempo digitando e o treino fecha certo.\n\n- **Aquecimento e feeder só como guia:** nos treinos já publicados, essas séries aparecem como uma linha compacta, com a carga e as repetições sugeridas, sem campo para digitar. A carga sugerida acompanha a carga de trabalho do dia, e a sessão já abre na primeira série de trabalho.\n- **Treino fecha como concluído:** quando o aluno termina as séries de trabalho, o treino conta como feito por inteiro, em vez de cair em \"Fiz em parte\" por causa do aquecimento.\n- **Quer o registro de volta?** Em Marca > Metodologia, nos tipos de série de aquecimento ou preparação, ligue **Pedir registro de carga e repetições nestas séries**. Depois de salvar e publicar o treino, o aluno volta a preencher peso, repetições e ✓.\n- **Treino esquecido aberto:** no Android, se o aluno marcou séries e deixou o treino aberto por 90 minutos, chega um lembrete genérico para salvar, sem mostrar cargas. Ao abrir o app, aparece também o aviso \"Ainda treinando?\".\n- **Treino de ontem:** quem não concluiu o treino de ontem vê \"Treino de ontem não concluído\" e salva com um toque na data certa.",
    "prs": [
      389
    ]
  },
  {
    "id": "nov-2026-12-regra-de-progressao-e-carga-evoluida",
    "data": "2026-12-16",
    "titulo": "Escolha a regra de progressão de carga e veja o aviso de carga evoluída",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Marca",
    "para": [],
    "status": "publicado",
    "link": "/treinador/marca",
    "video": null,
    "capitulos": [],
    "resumo": "Em Marca > Metodologia, escolha quando o app sugere subir a carga. O aluno também recebe um aviso quando evolui a carga por conta própria.",
    "corpo": "Agora é você quem decide quando a carga deve subir.\n\nEm **Marca > Metodologia**, abaixo de Arredondamento da carga, escolha a **Progressão automática na série de trabalho**. Cada opção traz um exemplo que muda conforme a seleção:\n\n- **Atingir o topo da faixa** (padrão): sugere subir quando o aluno chega ao máximo da faixa, por exemplo 8 repetições numa faixa de 6 a 8.\n- **Ultrapassar a faixa:** sugere subir só quando passa do máximo, por exemplo 9 repetições numa faixa de 6 a 8.\n- **Superar o volume anterior:** sugere subir quando carga × repetições passa o treino anterior no máximo da faixa. Com 40 kg numa faixa de 6 a 8, o alvo é 320 kg, e 42 kg × 8 (336 kg) já dispara o aumento.\n\nQuando o aluno sobe a carga por conta própria, o app deixa de ficar mudo e mostra o aviso **Carga evoluída**, com quanto subiu sobre o último treino, por exemplo \"+2 kg\".",
    "prs": [
      389
    ]
  },
  {
    "id": "nov-2026-12-cadastro-em-tres-passos",
    "data": "2026-12-15",
    "titulo": "Cadastro de novos treinadores em 3 passos",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Quem cria a conta para testar o Overtraining agora informa os dados de cobrança em 3 passos curtos: conta, dados e endereço.",
    "corpo": "O cadastro de quem vai testar o Overtraining ficou mais completo.\n\n- Passo 1: consultoria, nome e e-mail.\n- Passo 2: CPF ou CNPJ, nome ou razão social e telefone.\n- Passo 3: endereço (o CEP preenche rua, bairro e cidade) e aceite dos termos.\n- Quem já usou o teste grátis recebe um aviso claro e um botão para falar com a equipe.",
    "prs": [
      385
    ]
  },
  {
    "id": "nov-2026-12-cobrir-foto-do-aluno",
    "data": "2026-12-15",
    "titulo": "O aluno pode cobrir partes da foto antes de enviar",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Atualizações",
    "para": [],
    "status": "publicado",
    "link": "/treinador/atualizacoes",
    "video": null,
    "capitulos": [],
    "resumo": "No \"Ajustar foto\" da atualização, o aluno coloca tarjas sobre o que não quer mostrar; a foto só sai coberta.",
    "corpo": "Ao enviar as fotos da atualização, o aluno pode cobrir o que não quer mostrar antes de enviar.\n\n- No \"Ajustar foto\", em \"Cobrir área\", ele desenha as tarjas com o dedo, move, muda o tamanho e tira pelo \"×\".\n- A tarja é pintada na própria imagem, no aparelho dele: a foto sem a tarja não chega ao servidor.\n- Você vê as fotos como o aluno as enviou, já com as tarjas.",
    "prs": []
  },
  {
    "id": "nov-2026-12-lista-de-compras-no-ver-como-aluno",
    "data": "2026-12-15",
    "titulo": "Dieta: a lista de compras do aluno agora abre no \"Ver como o aluno\"",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Dieta",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Na prévia da dieta, o botão Lista de compras abre a mesma tela que o aluno vê, sem guardar nada.",
    "corpo": "A lista de compras da dieta do aluno passou a ser vista pelo \"Ver como o aluno\".\n\n- Na prévia da dieta, toque em **Lista de compras**: abre a tela da lista do aluno, com o que está no editor, mesmo sem salvar.\n- Dá para trocar o período e a opção de cada refeição e marcar itens; nada fica guardado e tudo volta ao padrão quando a prévia fecha.\n- \"Baixar PDF da lista\" fica desabilitado na prévia. A seta leva de volta à dieta, sem fechar a prévia.\n- O botão \"Lista de compras\" saiu da linha \"Refeições\" do editor da dieta do aluno. No modelo de dieta do Planejamento ele continua.",
    "prs": []
  },
  {
    "id": "nov-2026-12-novidades-na-largura-toda",
    "data": "2026-12-15",
    "titulo": "Novidades na largura toda, em grade, com um resumo ao lado",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador/novidades",
    "video": null,
    "capitulos": [],
    "resumo": "Em telas largas a página de novidades usa o espaço todo: filtros à esquerda, cartões em colunas e o resumo do mês à direita.",
    "corpo": "Em telas largas, a página de novidades não deixa mais faixas vazias dos lados. Os filtros ficam à esquerda, os cartões em até quatro colunas no centro, e à direita ficam o \"Neste mês\", o \"Por área\" e o \"Marcar todas como vistas\". A data de cada novidade agora aparece junto dos selos, no topo do cartão.\n\nO filtro de área mostra só as áreas que têm novidades, da que mais tem para a que menos tem; as outras ficam em \"Mostrar todas as áreas\".",
    "prs": [
      317
    ]
  },
  {
    "id": "nov-2026-12-satisfacao-diz-que-leva-o-nome",
    "data": "2026-12-15",
    "titulo": "A pesquisa de satisfação avisa o aluno que leva o nome dele",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/satisfacao",
    "video": null,
    "capitulos": [],
    "resumo": "No topo do formulário, o aluno lê que a resposta chega à consultoria com o nome dele.",
    "corpo": "O formulário da pesquisa de satisfação agora diz, logo no começo: \"Sua resposta chega à consultoria com o seu nome.\"\n\n- A pesquisa continua identificada, como sempre foi; só ficou claro para o aluno.\n- A prévia da pesquisa, em Satisfação, mostra a mesma frase.",
    "prs": []
  },
  {
    "id": "nov-2026-12-satisfacao-em-tres-passos",
    "data": "2026-12-15",
    "titulo": "Satisfação: o passo a passo ficou em três passos lado a lado",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/satisfacao",
    "video": null,
    "capitulos": [],
    "resumo": "Enquanto a pesquisa não está configurada, a tela mostra os três passos juntos e salva dentro do passo 2.",
    "corpo": "A tela de Satisfação, antes de a pesquisa estar configurada, foi reorganizada.\n\n- Em tela larga, os três passos aparecem lado a lado, com a mesma altura e uma linha de progresso; em tela menor, um embaixo do outro.\n- \"Salvar pesquisa\" e o aviso \"Alterações não salvas\" / \"Salvo\" ficam dentro do passo 2.\n- \"Pedir avaliação\" fica no passo 3 e só libera com a pesquisa ligada e salva.\n- \"Como funciona\" ganhou ícone em todos os itens, e a prévia \"Como o aluno vê\" ficou do tamanho do conteúdo.",
    "prs": []
  },
  {
    "id": "nov-2026-12-sem-registro",
    "data": "2026-12-15",
    "titulo": "Alunos sem registro ganham bloco próprio no Início e uma tela no menu",
    "tipo": "novidade",
    "destaque": true,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "REGISTRO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/sem-registro",
    "video": null,
    "capitulos": [],
    "resumo": "Veja quem parou de registrar treino, há quantos dias, e lembre pelo WhatsApp. No Início, o bloco Sem registro; no menu, a tela com filtros e quem voltou.",
    "corpo": "Quem parou de registrar treino agora tem um lugar só para isso.\n\n- No Início, o bloco **Sem registro** mostra a lista de quem está há mais dias sem registrar, separada em faixas por cor.\n- O ícone do WhatsApp abre a conversa com o texto do Aviso para quem sumiu, já com o primeiro nome do aluno.\n- Quem nunca registrou conta os dias desde o primeiro treino publicado. Aluno sem treino publicado não entra.\n- No menu, em Acompanhamento, a tela **Sem registro** traz o número ao lado: filtre por faixa, tag, responsável e aviso, ordene, lembre vários alunos pelo WhatsApp, um por vez, ou exporte a lista.\n- A aba **Voltaram a registrar** mostra quem voltou nos últimos 7 dias.",
    "prs": [
      298
    ]
  },
  {
    "id": "nov-2026-12-telefone-com-pais",
    "data": "2026-12-15",
    "titulo": "Telefone com país, para alunos de fora do Brasil",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "Em todo campo de telefone você escolhe o país pela bandeira, e o WhatsApp abre com o código certo.",
    "corpo": "Aluno que mora fora do Brasil agora tem o telefone certo no cadastro.\n\n- Ao lado do número aparece a bandeira do país. Toque nela, busque pelo nome ou pelo código e escolha.\n- O Brasil continua o padrão, com a máscara de sempre.\n- O número salvo de outro país abre já com a bandeira dele, e o botão de WhatsApp usa o código do país.\n- Vale na ficha do aluno, na inscrição, em Meus dados e nas configurações de contato.",
    "prs": [
      364
    ]
  },
  {
    "id": "nov-2026-12-teste-gratis-sem-logo-e-importacao",
    "data": "2026-12-15",
    "titulo": "Durante o teste grátis, logo e importação assistida ficam para depois da assinatura",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Durante o teste grátis, logo e importação assistida ficam para depois da assinatura. As telas mostram o aviso e, para quem cuida da conta, o atalho Ver planos.",
    "corpo": "No teste grátis de 7 dias, enviar a logo da marca, a importação assistida e a leitura de dieta por PDF ficam disponíveis depois de assinar um plano.\n\n- Remover uma logo que já estava lá continua valendo.",
    "prs": [
      386
    ]
  },
  {
    "id": "nov-2026-12-troca-de-versao-sem-erro",
    "data": "2026-12-15",
    "titulo": "Atualizações do Overtraining sem tela de erro",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "Quando a gente publica uma versão nova, o app espera alguns segundos e tenta de novo sozinho, com um aviso discreto.",
    "corpo": "Quando o Overtraining é atualizado, a conexão pode cair por alguns segundos.\n\n- O app mostra a faixa \"Estamos atualizando\" e repete sozinho o que estava fazendo.\n- Registros do aluno e telas que você tinha aberto continuam de onde estavam.\n- Se passar de dois minutos, aí sim aparece o erro de sempre.",
    "prs": []
  },
  {
    "id": "nov-2026-12-alimento-aberto-em-colunas",
    "data": "2026-12-14",
    "titulo": "Alimento aberto na dieta mais organizado",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Dieta",
    "para": [],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "No editor de dieta, o alimento aberto ganhou duas colunas: a quantidade com a medida caseira de um lado e os substitutos do outro.",
    "corpo": "Ao abrir um alimento no editor de dieta, tudo fica num bloco só, sem espaços vazios no meio da tela.\n\n- O botão \"Trocar\" fica ao lado do nome do alimento.\n- A medida caseira aparece na mesma linha da quantidade, como \"1 concha (100 g)\".\n- Cada substituto ocupa uma linha curta, com a quantidade logo depois do nome.\n- A janela \"Medida caseira\" mostra as medidas cadastradas na Biblioteca e o que o aluno vai ver enquanto você digita.",
    "prs": [
      284
    ]
  },
  {
    "id": "nov-2026-12-aspas-sem-barras-nas-novidades",
    "data": "2026-12-14",
    "titulo": "Textos das novidades com aspas aparecem sem barras",
    "tipo": "correcao",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador/novidades",
    "video": null,
    "capitulos": [],
    "resumo": "Algumas novidades mostravam barras antes das aspas (\"assim\"); agora o texto aparece como foi escrito.",
    "corpo": "Corrigido na leitura dos textos das novidades: aspas dentro do resumo ou do título não mostram mais a barra.",
    "prs": [
      282
    ]
  },
  {
    "id": "nov-2026-12-atualizacoes-recorrentes-na-pasta",
    "data": "2026-12-14",
    "titulo": "Feedbacks semanais: várias atualizações na pasta, cada uma com sua frequência",
    "tipo": "novidade",
    "destaque": true,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "A atualização do período vira uma lista de itens, cada um com sua frequência: a cada N semanas, todo mês, data avulsa ou no fim do período.",
    "corpo": "Em vez de uma caixa única, a pasta tem uma lista de atualizações.\n\n- Cada item tem o questionário e a frequência própria.\n- Em Marca › Acompanhamento você define a lista padrão que novas pastas já recebem.\n- As atualizações antigas continuam na ocorrência principal.",
    "prs": []
  },
  {
    "id": "nov-2026-12-cobrancas-modal-e-selecao",
    "data": "2026-12-14",
    "titulo": "Cobranças mais fáceis: abra uma cobrança em tela cheia e aja nas selecionadas",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/financeiro",
    "video": null,
    "capitulos": [],
    "resumo": "A cobrança abre num modal com a linha do tempo e as ações agrupadas, e a lista ganha barra de seleção e o menu ⋯ em cada linha.",
    "corpo": "Em Financeiro › Cobranças:\n\n- **Modal da cobrança:** toque numa cobrança para ver a linha do tempo (emissão, vencimento, lembretes e pagamento) e as ações juntas: registrar pagamento, cobrar pelo WhatsApp, gerar link, mudar vencimento e as demais em \"Mais ações\". Use as setas para passar para a cobrança vizinha.\n- **Barra de seleção:** marque várias cobranças e veja a contagem, a soma e as ações do lote à vista.\n- **Menu ⋯ na linha:** as ações mais usadas ficam no fim de cada linha, sem abrir a cobrança.\n- No celular, a barra e as linhas foram refeitas para caber sem sobra.",
    "prs": []
  },
  {
    "id": "nov-2026-12-dieta-exibicao-e-nome-do-alimento",
    "data": "2026-12-14",
    "titulo": "Dieta: escolha o que o aluno vê e renomeie o alimento",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Defina se o aluno vê a dieta completa, sem calorias ou só as quantidades, e dê ao alimento um nome de exibição sem perder o vínculo com a biblioteca.",
    "corpo": "Duas opções novas na dieta.\n\n- **O que o aluno vê:** completo, sem calorias ou só as quantidades.\n- **Nome de exibição:** renomeie o item para o seu jeito de falar; os valores continuam vindo da biblioteca.",
    "prs": []
  },
  {
    "id": "nov-2026-12-dieta-medidas-caseiras-e-substitutos",
    "data": "2026-12-14",
    "titulo": "Dieta com medidas caseiras e substitutos que acompanham a quantidade",
    "tipo": "novidade",
    "destaque": true,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "O item da dieta aceita medida caseira (\"4 colheres de sopa (100 g)\"), a biblioteca guarda as medidas de cada alimento e os substitutos se ajustam à quantidade escolhida.",
    "corpo": "A dieta ficou mais natural de montar e de ler.\n\n- **Medida caseira:** escolha \"colher de sopa\", \"unidade\", \"fatia\" e o aluno vê também o peso em gramas.\n- **Biblioteca:** cada alimento guarda suas medidas caseiras, para reaproveitar em qualquer dieta.\n- **Substitutos:** ao mudar a quantidade do item, os substitutos acompanham e mostram a quantidade equivalente; sem dados de nutrição, mostram \"—\".\n- Dietas antigas continuam como estavam.",
    "prs": []
  },
  {
    "id": "nov-2026-12-escolher-alimento-com-filtros",
    "data": "2026-12-14",
    "titulo": "Escolher alimento com filtros, origem e a quantidade sugerida na lista",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Dieta",
    "para": [],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "Adicionar, trocar e escolher substituto na dieta usam a mesma janela do Escolher exercício: busca, filtros com contagem e a origem de cada alimento.",
    "corpo": "No editor de dieta, **Adicionar alimento**, **Trocar alimento** e **Adicionar substituto** abrem a mesma janela do Escolher exercício.\n\n- Cada alimento mostra o ícone do grupo, a kcal e os macros numa linha e de onde veio (TACO, consultoria...), para separar os quase iguais.\n- Os filtros ficam ao lado da lista, com a contagem: grupo, origem, macro predominante, medida caseira e fibra.\n- Ao trocar ou escolher substituto, a lista já abre filtrada pelo macro que mais pesa no alimento atual; dá para tirar o filtro.\n- No substituto, a quantidade sugerida aparece em cada linha, e dá para ordenar pelo mais parecido com o atual.",
    "prs": []
  },
  {
    "id": "nov-2026-12-instalar-o-app-e-aviso-de-versao",
    "data": "2026-12-14",
    "titulo": "Instale o app pelo navegador e saiba quando há versão nova",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "Um cartão e um item no menu lateral ensinam a instalar o app no celular ou no computador, e uma barra avisa quando existe uma versão nova.",
    "corpo": "Quem usa o app pelo navegador pode instalá-lo como um aplicativo, sem passar pela loja.\n\n- O cartão \"Instalar o app\" e o item no menu lateral mostram o passo a passo do seu aparelho.\n- Quando sai uma versão nova, uma barra avisa e deixa você atualizar quando for conveniente, sem perder o que estava preenchido.\n- Para o aluno, a barra não aparece durante o treino.",
    "prs": []
  },
  {
    "id": "nov-2026-12-menu-da-conta",
    "data": "2026-12-14",
    "titulo": "Configurações, Ajuda e Novidades agora ficam no menu da conta",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "No computador, Configurações, Ajuda e Novidades saíram do pé do menu lateral e entraram no menu da conta, com o número de novidades não vistas à vista.",
    "corpo": "No menu lateral do computador, toque no cartão com o seu nome para abrir o menu da conta.\n\n- Configurações, Ajuda e Novidades ficam no topo, seguidos de Meus dados, Segurança, Assinatura e faturas, Marca, Aparência e preferências e Sair.\n- O número de novidades não vistas aparece no cartão e no item.\n- No celular nada mudou.",
    "prs": []
  },
  {
    "id": "nov-2026-12-novidades-pagina-de-leitura",
    "data": "2026-12-14",
    "titulo": "Novidades redesenhadas: filtros na lateral e uma novidade por vez ao entrar",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador/novidades",
    "video": null,
    "capitulos": [],
    "resumo": "A página de novidades ganhou filtros com contagem, linha do tempo por mês e dia e o botão Ler mais. A janela de entrada mostra uma novidade por vez.",
    "corpo": "Na página de novidades, os filtros de tipo e área ficam numa coluna ao lado, com a contagem de cada um e a opção \"Só não vistas\". As novidades aparecem por mês e por dia, com selo colorido por tipo, e o texto completo abre em \"Ler mais\". Em telas largas, o card \"Neste mês\" resume quantas novidades, melhorias e correções saíram.\n\nNa janela ao entrar, você vê uma novidade por vez e navega pelas setas, pelas bolinhas ou pelo teclado. \"Lembrar amanhã\" e \"Entendi\" funcionam como antes.",
    "prs": [
      283
    ]
  },
  {
    "id": "nov-2026-12-satisfacao-passo-a-passo",
    "data": "2026-12-14",
    "titulo": "Pesquisa de satisfação em três passos",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/satisfacao",
    "video": null,
    "capitulos": [],
    "resumo": "Na primeira vez, um passo a passo leva da escolha das áreas ao pedido da avaliação, com a prévia de quantos alunos vão receber.",
    "corpo": "Pedir a primeira avaliação ficou mais simples.\n\n- Um passo a passo escolhe as áreas, liga a pesquisa e pede a avaliação.\n- Antes de enviar, você vê quantos alunos vão receber o convite.\n- Quem tem o perfil \"Só os próprios alunos\" vê apenas as respostas dos seus alunos e não pede nem muda a pesquisa da consultoria; o botão fica desabilitado e explica o motivo.",
    "prs": []
  },
  {
    "id": "nov-2026-12-telas-mais-rapidas",
    "data": "2026-12-14",
    "titulo": "O painel abre e atualiza mais rápido",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "Menu, listas e biblioteca carregam mais depressa, e as listas já mostram o que você viu da última vez enquanto atualizam.",
    "corpo": "Fizemos um ajuste geral de velocidade.\n\n- Os contadores do menu lateral chegam numa única consulta.\n- As listas mostram na hora o que já estava carregado e se atualizam em seguida.\n- A biblioteca de exercícios e de alimentos deixa de ser baixada de novo quando não mudou.",
    "prs": []
  },
  {
    "id": "nov-2026-12-textos-explicativos-em-lista",
    "data": "2026-12-14",
    "titulo": "Textos de ajuda viram listas curtas com ícone",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "Os blocos de explicação espalhados pelo painel agora aparecem como listas curtas com ícone, mais fáceis de ler de relance.",
    "corpo": "Em várias telas, os textos explicativos eram parágrafos corridos. Agora cada ideia ganha uma linha com ícone, e o que importa fica no começo.\n\n- O conteúdo é o mesmo; mudou só a forma de ler.\n- Nas telas largas, a lista se divide em colunas para não deixar espaço vazio.",
    "prs": []
  },
  {
    "id": "nov-2026-12-treino-por-semanas",
    "data": "2026-12-14",
    "titulo": "Treino separado por semanas (de 2 a 8)",
    "tipo": "novidade",
    "destaque": true,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Monte o mesmo treino com cargas e séries diferentes em cada semana, de 2 a 8 semanas, e o aluno vê a semana certa.",
    "corpo": "Agora o treino pode variar de semana para semana.\n\n- No editor, adicione semanas (de 2 a 8) e ajuste séries, repetições e observações de cada uma.\n- A validação conta o plano inteiro: um erro em outra semana também aparece e leva você até ele.\n- Modelos com semanas mostram \"N semanas\" e a prévia da Semana 1.\n- Treinos de uma semana só continuam funcionando como antes.",
    "prs": []
  },
  {
    "id": "nov-2026-12-treino-sem-grupo-e-observacao",
    "data": "2026-12-14",
    "titulo": "Exercício sem grupo vai para a biblioteca; Observação conta o comentário geral",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "No editor de treino, \"Adicionar à biblioteca\" vincula o exercício a um que já existe ou cria um novo; em Treinos concluídos, \"Observação\" passa a contar também o comentário geral.",
    "corpo": "Dois ajustes no treino.\n\n- Exercício digitado à mão aparece como \"Sem grupo\". Agora você escolhe vincular a um da biblioteca ou criar um novo.\n- O selo e o filtro \"Observação\" em Treinos concluídos contam a nota do exercício e o comentário geral do aluno.",
    "prs": []
  },
  {
    "id": "nov-2026-12-ver-como-igual-ao-celular",
    "data": "2026-12-14",
    "titulo": "\"Ver como o aluno\" mostra a mesma tela do celular do aluno",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "No editor de treino e de dieta, \"Ver como o aluno\" agora monta as mesmas telas que o aluno vê no celular, na mesma ordem e com os mesmos textos. Nada é registrado na prévia.",
    "corpo": "A prévia passou a usar as telas do próprio aluno.\n\n- Treino: a lista das divisões, o dia (com \"Começar treino\", equipamentos e outras datas) e cada exercício, com \"Próximo\" e \"Lista do dia\".\n- Dieta: a água de hoje, as orientações, a lista de compras e as refeições.\n- O que registra alguma coisa (marcar série, copo de água, descanso, concluir o treino) aparece desabilitado e diz por quê. Dá para andar entre as telas à vontade.",
    "prs": []
  },
  {
    "id": "nov-2026-12-ajuda-e-termos",
    "data": "2026-12-11",
    "titulo": "Tutorial ao lado da tela e termos mais fáceis de ler",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador/ajuda",
    "video": null,
    "capitulos": [],
    "resumo": "O tutorial agora abre num painel ao lado, sem tapar a tela, e lembra em que passo você parou. Termos e privacidade ganharam índice e coluna de leitura.",
    "corpo": "- **Tutorial:** painel à direita no computador (embaixo no celular), com os passos, \"Ver detalhes\" e destaque do lugar na tela. Fechar guarda o passo; reabrir pela Ajuda oferece continuar.\n- **Ajuda:** as perguntas ocupam a largura da tela e o índice acompanha a rolagem.\n- **Termos e privacidade:** um documento por vez, texto em coluna de leitura, índice ao lado e Baixar PDF. O texto jurídico não mudou.",
    "prs": [
      264,
      268,
      270,
      271
    ]
  },
  {
    "id": "nov-2026-12-aparencia-fontes-e-layouts",
    "data": "2026-12-11",
    "titulo": "Mais fontes para a marca e editor de layout reorganizado",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Configurações",
    "para": [],
    "status": "publicado",
    "link": "/treinador/layouts",
    "video": null,
    "capitulos": [],
    "resumo": "A marca ganhou quatro fontes novas para o nome (Elegante, Arredondada, Futurista e Quadrinhos), e o editor de layouts mostra mensagem, prévia e tags lado a lado.",
    "corpo": "- **Marca:** quatro fontes novas para o nome da consultoria.\n- **Aparência e Marca:** grades de opções sem buracos, alinhadas em qualquer tamanho de tela.\n- **Layouts:** mensagem, prévia e tags lado a lado; as tags ficam destacadas no texto e a prévia do WhatsApp mostra negrito, itálico e tachado.",
    "prs": [
      228,
      244,
      259
    ]
  },
  {
    "id": "nov-2026-12-colar-plano-de-pdf-ou-docs",
    "data": "2026-12-11",
    "titulo": "Cole o treino, a dieta ou a mobilidade de um PDF ou do Google Docs",
    "tipo": "novidade",
    "destaque": true,
    "publico": "treinador",
    "area": "Planos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Nos editores de treino, dieta e mobilidade, o botão Colar (Docs / PDF) transforma o texto copiado de outro documento num plano pronto para revisar.",
    "corpo": "Tem planos antigos em PDF ou no Google Docs? Copie o texto e cole no editor.\n\n- **Treino:** lê exercícios, séries e repetições, inclusive no formato \"aquecimento, preparação e válidas\".\n- **Dieta:** lê refeições com horário, alimentos com a quantidade, substituições (\"Ou:\"), orientações e água. O alimento com o mesmo nome da sua biblioteca já entra com as calorias e os macros; os outros entram sem valor, para você completar.\n- **Mobilidade:** lê seções, itens, prescrição e link de vídeo.\n\nAntes de trazer, você vê a prévia do que foi lido. Tudo entra como rascunho, com **Desfazer**, e nada é publicado sozinho. O texto colado não sai do seu aparelho.\n\nTambém dá para trazer a dieta direto de um PDF e a importação assistida passou a ler, sem IA, PDFs de formatos que ela já conhece.",
    "prs": [
      221,
      235,
      239
    ]
  },
  {
    "id": "nov-2026-12-contratos-pdf-e-colar",
    "data": "2026-12-11",
    "titulo": "Modelo de contrato a partir de PDF ou de texto colado",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Contratos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/contratos",
    "video": null,
    "capitulos": [],
    "resumo": "Além do Word, o modelo de contrato pode ser importado de um PDF ou criado colando o texto. As tags conhecidas são reconhecidas sozinhas.",
    "corpo": "Arquivos de até 1 MB. O texto vira o modelo, e você confere antes de usar.",
    "prs": [
      262
    ]
  },
  {
    "id": "nov-2026-12-dieta-total-e-lista-de-compras",
    "data": "2026-12-11",
    "titulo": "Total do dia em cartões, resumo da semana e lista de compras em duas colunas",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Dieta",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "O Total do dia da dieta mostra calorias, proteína, carboidrato, gordura e fibra em cinco cartões, e a lista de compras do editor ficou em duas colunas.",
    "corpo": "- **Total do dia** em cinco cartões: Calorias, Proteína, Carboidrato, Gordura e Fibra, com \"parcial\" quando falta valor em algum item.\n- **Resumo da semana** da dieta com refeições, itens e a média de kcal por dia.\n- Selos com o número de refeições, itens e opções.\n- **Lista de compras** com as opções das refeições à esquerda e a lista à direita. Ao trocar uma opção, o que mudou na lista fica destacado por um instante.",
    "prs": [
      269,
      277,
      279
    ]
  },
  {
    "id": "nov-2026-12-editores-de-plano",
    "data": "2026-12-11",
    "titulo": "Editores de treino, dieta e mobilidade mais organizados",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Planos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Troque entre treino, dieta e mobilidade da mesma pasta pelo topo do editor, sem recarregar a tela, e veja o resumo da semana do treino.",
    "corpo": "- **Treino · Dieta · Mobilidade** no topo do editor: troca de plano da mesma pasta sem piscar a tela. Se houver algo não salvo, o app pergunta antes.\n- **Resumo da semana** no treino: sessões, exercícios, séries de trabalho por grupo muscular, séries por tipo e minutos de cardio.\n- Contagens em selos no resumo e no cabeçalho de cada sessão.\n- Os editores abrem com as linhas recolhidas; tocar numa pendência abre o campo que falta.\n- Painéis laterais que recolhem e a área de trabalho que vai até o fim da janela.\n- A mobilidade ganhou a mesma validação do treino, com \"ir ao campo\" em cada problema.\n- Uma janela só para **Sair sem salvar?** em todos os editores, com **Salvar e sair** como opção principal.",
    "prs": [
      218,
      245,
      251,
      256,
      267,
      272,
      273,
      276,
      280
    ]
  },
  {
    "id": "nov-2026-12-equipe-e-perfis",
    "data": "2026-12-11",
    "titulo": "Convite de equipe por link com código no e-mail e perfis em página própria",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Equipe",
    "para": [],
    "status": "publicado",
    "link": "/treinador/equipe",
    "video": null,
    "capitulos": [],
    "resumo": "O convite de equipe voltou a ter link para compartilhar, e quem aceita confirma o e-mail com um código de 6 dígitos. Editar perfil de acesso abre numa página própria.",
    "corpo": "- **Convite de equipe:** copie ou compartilhe o link; ao aceitar, a pessoa recebe um código de 6 dígitos no e-mail convidado.\n- **Editar perfil:** página própria, com a matriz de permissões alinhada, índice das seções e selo em todo dado sensível.\n- **Suporte:** quando você pedir ajuda, nosso suporte pode entrar na sua conta por um acesso temporário. Tudo o que ele fizer fica registrado na Auditoria como \"Suporte da Central\".",
    "prs": [
      214,
      217,
      238
    ]
  },
  {
    "id": "nov-2026-12-estabilidade-e-preparacao",
    "data": "2026-12-11",
    "titulo": "Correções de estabilidade",
    "tipo": "correcao",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Ajustes internos para o app do celular receber as atualizações sem reinstalar e a base para atualizações em mais de um momento da pasta.",
    "corpo": "- O app do celular volta a receber as correções automáticas sem precisar instalar de novo.\n- Preparamos a base para a pasta ter atualizações em mais de um momento (por exemplo, uma curta toda semana e a completa no fim). O jeito de configurar chega numa próxima novidade.",
    "prs": [
      230,
      236,
      242,
      255
    ]
  },
  {
    "id": "nov-2026-12-ficha-do-aluno",
    "data": "2026-12-11",
    "titulo": "Foto de perfil com ajuste e envio do acesso mais fácil",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Na ficha do aluno, a foto abre grande e pode ser trocada com recorte e zoom. O cartão Acesso ao app tem Copiar mensagem e Enviar no WhatsApp lado a lado.",
    "corpo": "- **Foto de perfil:** tocar na foto abre a imagem grande, com **Trocar foto** (com recorte redondo e zoom) e **Remover foto**.\n- **Acesso ao app:** \"Copiar mensagem\" e \"Enviar acesso no WhatsApp\" lado a lado; sem telefone, um link leva direto ao campo para cadastrar.\n- **Gerar imagem** das fotos de evolução reorganizado: prévia grande e controles de formato, enquadramento e marca.\n- O aluno pode **ajustar cada foto** (recortar e girar) antes de enviar a atualização.\n- As abas da ficha aproveitam melhor a tela, sem espaços vazios.",
    "prs": [
      227,
      261,
      263,
      266
    ]
  },
  {
    "id": "nov-2026-12-financeiro-lembretes-e-recebimento",
    "data": "2026-12-11",
    "titulo": "Lembretes de cobrança e Recebimento mais claros",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/financeiro",
    "video": null,
    "capitulos": [],
    "resumo": "Os lembretes de cobrança ficaram em três colunas (Antes, No dia, Depois) com a prévia do e-mail, e a InfinitePay é configurada em passos numerados.",
    "corpo": "- **Lembretes:** Antes, No dia e Depois lado a lado, cada um com a prévia do e-mail, alinhados linha a linha.\n- **Recebimento:** a InfinitePay mostra se já está configurada e guia em três passos. As formas de recebimento ligadas aparecem num rodapé com um selo por forma.\n- Nenhuma regra de cobrança mudou.",
    "prs": [
      241,
      253,
      265
    ]
  },
  {
    "id": "nov-2026-12-importacao-assistida-em-etapas",
    "data": "2026-12-11",
    "titulo": "Importação assistida em etapas numeradas",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Importação",
    "para": [],
    "status": "publicado",
    "link": "/treinador/importacao/assistida",
    "video": null,
    "capitulos": [],
    "resumo": "A importação assistida mostra as etapas numeradas, recolhe as que já foram feitas e diz em cada aluno se está pronto ou o que falta.",
    "corpo": "- Etapas numeradas no topo, com a concluída resumida.\n- Cada aluno mostra **Pronto** ou **Falta: …**.\n- A barra de gravar diz o motivo quando ainda não dá para gravar.",
    "prs": [
      223
    ]
  },
  {
    "id": "nov-2026-12-metodologia-e-biblioteca",
    "data": "2026-12-11",
    "titulo": "Tipo de série e mídia do exercício mais fáceis de editar",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Biblioteca",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "O editor do tipo de série da metodologia foi dividido em blocos, e o vídeo e a imagem do exercício ficam lado a lado na Biblioteca.",
    "corpo": "- **Metodologia › Tipos de série:** blocos de identificação, explicação (com a prévia do que o aluno vê), prescrição padrão em frase e a tabela de percentuais alinhada por série.\n- **Biblioteca › Editar exercício:** vídeo e imagem em duas colunas da mesma altura. A miniatura do YouTube abre o vídeo em outra aba.",
    "prs": [
      257,
      258
    ]
  },
  {
    "id": "nov-2026-12-novidades-do-painel",
    "data": "2026-12-11",
    "titulo": "Nova página Novidades",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador/novidades",
    "video": null,
    "capitulos": [],
    "resumo": "Tudo o que muda no Overtraining aparece aqui, com o número de novidades no menu. Marque como vista ou deixe para amanhã.",
    "corpo": "A página **Novidades** fica no fim do menu, ao lado da Ajuda. As mais importantes aparecem numa janela ao entrar no painel.",
    "prs": [
      225
    ]
  },
  {
    "id": "nov-2026-12-pasta-publicar-e-agendar",
    "data": "2026-12-11",
    "titulo": "Publicar ou agendar a pasta num botão só",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Planos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Na pasta do aluno, o botão Publicar tem uma seta com Publicar agora e Agendar, e a barra de publicação cabe numa linha.",
    "corpo": "- **Publicar alterações (N) ▾**: escolha publicar agora ou agendar para uma data.\n- Com data escolhida, aparece \"Libera em 15/12 ✕\"; o ✕ volta a publicar agora.\n- Tocar em **N alterações** mostra a lista do que mudou. Sem nada pendente, aparece **Tudo publicado**.\n- **Avisar o aluno** continua na mesma barra.",
    "prs": [
      240,
      260
    ]
  },
  {
    "id": "nov-2026-12-planos-somente-leitura",
    "data": "2026-12-11",
    "titulo": "Abra treinos, dietas e modelos só para ver, sem risco de alterar",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Planos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Tocar no nome de um plano ou modelo agora abre a visualização. Para mudar, use o botão Editar, que só aparece para quem tem permissão.",
    "corpo": "Treinos, dietas, mobilidades, pacotes, modelos e a metodologia ganharam uma tela de visualização.\n\n- O nome do plano, na pasta e no Planejamento, abre a leitura.\n- **Editar** leva ao editor de sempre e só aparece para quem pode alterar.\n- Quem da equipe só tem permissão de ver consegue consultar tudo, sem nenhum campo editável.\n- Na visualização continuam o **Ver como o aluno** e o PDF.",
    "prs": [
      237,
      247,
      248,
      249,
      254
    ]
  },
  {
    "id": "nov-2026-12-revisao-da-atualizacao",
    "data": "2026-12-11",
    "titulo": "Revisar a atualização ficou mais rápido, com a prescrição ao lado",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Atualizações",
    "para": [],
    "status": "publicado",
    "link": "/treinador/atualizacoes",
    "video": null,
    "capitulos": [],
    "resumo": "Na revisão da atualização, as respostas, a evolução e a prescrição da época estão em abas, e em telas grandes a prescrição pode ficar ao lado das respostas.",
    "corpo": "- Abas **Respostas | Evolução | Prescrição no envio**, que ficam fixas no topo ao rolar.\n- **Ver ao lado:** em telas grandes, respostas e prescrição lado a lado.\n- A prescrição mostra os dias com atalhos curtos (\"Qui\"), séries em selos na cor do tipo (FS, WS) e suplementos agrupados pelo momento do dia. Tudo pode ser recolhido de uma vez.\n- A coluna da direita fica só com o seu feedback: **Enviar** e **Marcar como revisada** lado a lado.\n- **Abrir pasta** e **Próxima ›** ficam na linha do título.",
    "prs": [
      224,
      231,
      243,
      250,
      252,
      275
    ]
  },
  {
    "id": "nov-2026-12-treinos-concluidos",
    "data": "2026-12-11",
    "titulo": "Veja todos os treinos concluídos da semana numa tela só",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": "/treinador/treinos-concluidos",
    "video": null,
    "capitulos": [],
    "resumo": "O quadro Concluídos do Início abre a lista de todos os treinos concluídos nos últimos 7 dias, com filtros e o registro completo de cada um.",
    "corpo": "- Filtros por aluno, tag, só com recorde e só com observação.\n- Selos de recorde, observação e séries completas ou incompletas.\n- O registro abre numa janela com início, duração, séries, resultado, esforço, recordes e a nota do aluno em cada exercício, com **Abrir ficha do aluno**.",
    "prs": [
      226,
      274
    ]
  },
  {
    "id": "nov-2026-12-acesso-do-aluno-por-codigo",
    "data": "2026-12-10",
    "titulo": "Aluno entra com o código do e-mail, sem convite nem senha",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Ao salvar um aluno ativo com e-mail, o acesso ao app já nasce liberado: ele entra com um código de 6 dígitos que chega no e-mail.",
    "corpo": "Liberar o app para o aluno ficou bem mais rápido.\n\n- Cadastre o aluno com o e-mail (em **Novo aluno**, na edição da ficha ou ao aprovar um interessado). O acesso nasce liberado na hora, para quem tem a permissão de convidar alunos e com um e-mail que ainda não é de outra conta.\n- Na ficha, no bloco **Acesso ao app**, toque em **Enviar acesso no WhatsApp** para mandar a mensagem pronta.\n- O aluno abre o app, digita o e-mail e recebe um código de 6 dígitos, que vale por 10 minutos. Se não chegar, peça para olhar o spam.\n\nSe o código não chegar, o mesmo bloco oferece a senha provisória e o **Gerar convite**, que agora aparece também para quem já tem o acesso liberado mas ainda não criou senha. Editar a ficha não invalida mais um convite já enviado.",
    "prs": [
      154,
      159,
      175,
      208,
      211
    ]
  },
  {
    "id": "nov-2026-12-aparencia-cor-e-instalar",
    "data": "2026-12-10",
    "titulo": "Escolha a sua cor de destaque e instale o app pelo navegador",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador/ajustes",
    "video": null,
    "capitulos": [],
    "resumo": "Em Aparência e preferências dá para escolher uma cor de destaque própria e instalar o Overtraining como aplicativo direto do navegador.",
    "corpo": "Duas novidades em **Aparência e preferências**:\n\n- **Cor personalizada**: além das cores prontas, escolha a sua cor de destaque. O app ajusta o tom quando precisa, para os botões continuarem fáceis de ler, e avisa quando fez isso.\n- **Instalar aplicativo**: no navegador do computador ou do celular Android, o cartão de instalação coloca o Overtraining como um app, com ícone próprio. No iPhone e no iPad, o cartão mostra o passo a passo.\n\nA cor vale para este aparelho; **Restaurar padrão** volta tudo ao padrão.",
    "prs": [
      198,
      199,
      200
    ]
  },
  {
    "id": "nov-2026-12-atualizacao-marcar-revisada",
    "data": "2026-12-10",
    "titulo": "Marque a atualização como revisada sem feedback",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/atualizacoes",
    "video": null,
    "capitulos": [],
    "resumo": "A revisão da atualização ganhou o botão Marcar como revisada, e o cartão da atualização na pasta mostra o estado de forma mais clara.",
    "corpo": "Antes, a atualização só saía de \"para revisar\" quando você mandava um feedback.\n\n- Na tela de revisão da atualização, toque em **Marcar como revisada**. O aluno não recebe aviso.\n- Na pasta do aluno, o cartão **Atualização do período** mostra um selo com o estado (Aguardando envio, Para revisar, Revisada ou Atrasada), a data e o questionário em linhas separadas.\n- O botão do cartão muda conforme o estado (Revisar, Ver atualização ou Ver questionário), e **Trocar questionário** fica ao lado do questionário.",
    "prs": [
      183,
      188,
      207
    ]
  },
  {
    "id": "nov-2026-12-contratos-editor-e-pdf",
    "data": "2026-12-10",
    "titulo": "Contratos com texto formatado e importação do Word",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Contratos",
    "para": [
      "CONTRATO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/contratos",
    "video": null,
    "capitulos": [],
    "resumo": "Os modelos de contrato ganharam um editor com formatação e importação de arquivo do Word, e o PDF do contrato abre na própria tela.",
    "corpo": "Montar e conferir contratos ficou mais parecido com um editor de texto.\n\n- No modelo de contrato, formate o texto com negrito, títulos e listas.\n- Já tem o contrato pronto no Word? Use **Importar Word (.docx)** para trazer o texto para o modelo.\n- O PDF do contrato abre dentro do app, com zoom, e o botão **Baixar PDF** fica sempre à mão.",
    "prs": [
      198,
      204
    ]
  },
  {
    "id": "nov-2026-12-convite-de-equipe-pelo-email",
    "data": "2026-12-10",
    "titulo": "Convite da equipe mais claro e mais seguro",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Equipe",
    "para": [
      "USUARIO_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/equipe",
    "video": null,
    "capitulos": [],
    "resumo": "O convite para a equipe é enviado na hora, a tela confirma o envio e o link só funciona para quem recebeu o e-mail.",
    "corpo": "Convidar alguém para a equipe ficou mais seguro e mais claro.\n\n- Ao tocar em **Enviar convite**, o e-mail com o link sai na hora e a tela seguinte avisa quando ele foi enviado.\n- O link vale só para o e-mail convidado: é entrando por ele que a pessoa confirma que o e-mail é dela.\n- Se o e-mail não chegar, peça para olhar o spam ou convide de novo; o convite novo substitui o anterior.\n\nTambém corrigimos o erro que aparecia ao aceitar um convite estando conectado com outra conta.",
    "prs": [
      206,
      142
    ]
  },
  {
    "id": "nov-2026-12-copiar-periodo-leva-rascunho",
    "data": "2026-12-10",
    "titulo": "Renovar e copiar a pasta levam o que está no editor",
    "tipo": "correcao",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Ao renovar ou copiar a pasta para outro período, vai junto o que você alterou e ainda não publicou; e o editor avisa quando outro plano da pasta ficou sem publicar.",
    "corpo": "Corrigimos dois tropeços na hora de montar o próximo período do aluno.\n\n- **Renovar para o próximo ciclo** e **Copiar para outro período** (no menu da pasta) agora copiam treinos, dietas e mobilidade como estão no editor, inclusive o que ainda não foi publicado. Antes, ia só a última versão publicada.\n- Ao publicar um plano pelo editor, se outro plano da mesma pasta tiver alteração sem publicar, o app avisa e oferece publicar tudo da pasta de uma vez.\n\nCopiar para outro aluno continua levando a versão publicada.",
    "prs": [
      209
    ]
  },
  {
    "id": "nov-2026-12-layouts-de-comunicacao",
    "data": "2026-12-10",
    "titulo": "Modelos de mensagem prontos para cada ocasião",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [
      "LAYOUT_LER"
    ],
    "status": "publicado",
    "link": "/treinador/layouts",
    "video": null,
    "capitulos": [],
    "resumo": "Agora a consultoria tem uma biblioteca única de modelos de mensagem, com campos que se preenchem sozinhos com o nome do aluno e da consultoria.",
    "corpo": "Escreva uma vez os textos que você manda sempre (aniversário, boas-vindas, anamnese, satisfação, resposta a interessados e outros) e use em todos os envios.\n\n- Abra **Layouts** no menu, toque em **+ Novo layout** e escolha o tipo da mensagem e por onde ela sai (WhatsApp, e-mail, impressão ou WhatsApp Oficial).\n- Clique nos campos da coluna ao lado, como o primeiro nome do aluno ou o nome da consultoria, para colocá-los no texto, e acompanhe a prévia.\n- Marque um layout como **Padrão**: ele passa a ser usado nos botões de envio, como Dar parabéns no Início e as boas-vindas ao aprovar um aluno.\n\nCada tipo de mensagem só oferece os campos que aquela tela sabe preencher, para nada sair em branco.",
    "prs": [
      198,
      204
    ]
  },
  {
    "id": "nov-2026-12-marca-fontes-e-cor",
    "data": "2026-12-10",
    "titulo": "Novas fontes e cor livre na Marca",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Marca",
    "para": [
      "MARCA_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/marca",
    "video": null,
    "capitulos": [],
    "resumo": "A Marca ganhou oito fontes novas para o nome da consultoria e a opção de escolher uma cor personalizada.",
    "corpo": "Deixe a cara do app ainda mais parecida com a sua consultoria.\n\n- Em **Marca**, escolha entre oito fontes novas para o nome da consultoria.\n- Na cor da marca, use **Personalizada** para escolher qualquer cor, além das prontas.\n\nA prévia ao lado mostra o resultado antes de salvar.",
    "prs": [
      199
    ]
  },
  {
    "id": "nov-2026-12-painel-usa-a-tela-inteira",
    "data": "2026-12-10",
    "titulo": "O painel aproveita a tela inteira do computador",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "Em monitores largos, as telas do painel ocupam toda a área ao lado do menu, sem faixas vazias embaixo das colunas.",
    "corpo": "Quem usa monitor grande ou ultralargo vai ver mais informação de uma vez.\n\n- As telas do painel (ficha do aluno, agenda, financeiro, configurações, editores, comunidade e outras) ocupam a área toda ao lado do menu.\n- As colunas terminam alinhadas, sem sobrar espaço vazio embaixo das mais curtas.\n- No Início, os blocos seguem o tamanho escolhido (pequeno, médio ou grande) e ficam na mesma altura em cada linha, sem piscar ao carregar.",
    "prs": [
      186,
      187,
      189,
      201,
      205
    ]
  },
  {
    "id": "nov-2026-12-varias-contas-mesmo-email",
    "data": "2026-12-10",
    "titulo": "Um mesmo e-mail em mais de uma consultoria",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Geral",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "O mesmo e-mail pode ter uma conta em cada consultoria, e a entrada pergunta qual delas você quer abrir.",
    "corpo": "Quem trabalha em mais de uma consultoria, ou também é aluno de outra, não precisa mais de um e-mail diferente para cada uma.\n\n- Ao entrar, se o e-mail tiver mais de uma conta, aparece a tela **Entrar como**, com um cartão por conta (consultoria e papel).\n- Toque na conta que quer abrir e siga normalmente.\n\nDentro da mesma consultoria, o e-mail continua sendo de uma pessoa só.",
    "prs": [
      202
    ]
  },
  {
    "id": "nov-2026-12-aviso-de-pagamento-atrasado",
    "data": "2026-12-09",
    "titulo": "Aviso no celular quando o pagamento de um aluno atrasa",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Financeiro",
    "para": [
      "FINANCEIRO_LER"
    ],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "A nova regra Pagamento atrasado avisa no seu celular quando uma cobrança passa do número de dias que você escolher.",
    "corpo": "Fique sabendo do atraso sem precisar abrir o Financeiro todo dia.\n\n- Em **Regras de atenção**, ligue **Pagamento atrasado** e escolha os dias (vem com 3).\n- Uma vez por dia, quem vê o financeiro do aluno recebe o aviso quando a cobrança passa desse prazo, e outro se ela continuar aberta depois do último lembrete por e-mail.\n- O aviso nunca mostra o valor, e dá para ajustar a regra por aluno.\n\nTambém corrigimos o cartão do plano na ficha do aluno: as últimas cobranças não mostram mais as canceladas e estornadas.",
    "prs": [
      172,
      193
    ]
  },
  {
    "id": "nov-2026-12-colar-lista-de-alunos",
    "data": "2026-12-09",
    "titulo": "Cole uma lista e preencha os e-mails dos alunos de uma vez",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Cole nome e e-mail de muitos alunos já cadastrados e libere o acesso de todos numa ação, pelo computador.",
    "corpo": "Tem os e-mails numa conversa do WhatsApp, numa planilha ou num formulário? Não precisa abrir ficha por ficha.\n\n1. Na lista de **Alunos**, no computador, toque em **Colar lista**.\n2. Cole um aluno por linha, com nome e e-mail (o telefone é opcional). Até 500 linhas.\n3. Toque em **Conferir a lista** para ver a situação de cada linha.\n4. Toque em **Atualizar e liberar acesso**.\n\nSó entram as linhas prontas. Quem ficou de fora pode ser copiado com **Copiar quem ficou de fora**, e ninguém novo é cadastrado por aqui.",
    "prs": [
      195
    ]
  },
  {
    "id": "nov-2026-12-editor-de-treino-topo",
    "data": "2026-12-09",
    "titulo": "Editor de treino mais limpo e fácil de publicar",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "O topo do editor de treino do aluno virou um bloco só, e um botão ao lado do Publicar diz se está pronto ou quantos problemas faltam resolver.",
    "corpo": "No editor de treino do aluno, no computador:\n\n- O topo reúne num bloco só o caminho de volta à pasta, o título e as ações: Ver como o aluno, PDF, Salvar rascunho e Publicar treino.\n- Ao lado do Publicar, o botão mostra **Pronto para publicar** ou **N problemas para publicar**. Tocar nele leva direto à primeira pendência.\n- Uma faixa logo abaixo mostra o salvamento, o **Desfazer** da última ação, o período e o que o aluno vê.\n\nNo modelo de treino, o cabeçalho agora rola com a página e só a barra fina fica fixa, sobrando mais espaço para os exercícios.",
    "prs": [
      144,
      184,
      196
    ]
  },
  {
    "id": "nov-2026-12-importacao-assistida-mais-esperta",
    "data": "2026-12-09",
    "titulo": "Importação assistida que reconhece seus alimentos",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Dieta",
    "para": [],
    "status": "publicado",
    "link": "/treinador/importacao",
    "video": null,
    "capitulos": [],
    "resumo": "Os alimentos da dieta importada já entram ligados à biblioteca, com calorias e macros, e as sugestões que você aceita passam a valer nas próximas importações.",
    "corpo": "Menos correção depois de importar treinos e dietas de documentos.\n\n- O alimento do documento que existe na sua biblioteca (ou no catálogo) entra na dieta como alimento da biblioteca, com kcal e macros, em vez de texto solto.\n- Quando você aceita uma sugestão, o app guarda a escolha e passa a reconhecer aquele nome sozinho nas próximas importações.\n- Se o nome é igual ao de um item do catálogo, a sugestão já vem certa, sem lista para escolher.\n- No **Colar treino**, títulos como \"A1 - Upper\" agora são reconhecidos como o início de uma divisão.",
    "prs": [
      141,
      145,
      195
    ]
  },
  {
    "id": "nov-2026-12-top-set-acima-da-anterior",
    "data": "2026-12-09",
    "titulo": "Top set acima da série anterior, em % ou kg",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "No Top set, o aluno recebe a sugestão de carga com base na série que acabou de fazer, numa faixa que você define em % ou em kg.",
    "corpo": "Voltou o modo **Acima da anterior** para o Top set.\n\n- No editor da série (ou no padrão do tipo de série), escolha **%** ou **kg** e informe o mínimo e o máximo.\n- Sem faixa, o app usa uma automática pela modalidade do exercício.\n- O aluno recebe a carga da série anterior mais o mínimo, arredondada para cima pelo passo do equipamento. Em placas, também sobe para a próxima placa.\n\nO modo aparece só no Top set, que é onde ele faz sentido.",
    "prs": [
      178,
      180,
      197
    ]
  },
  {
    "id": "nov-2026-12-volume-so-series-de-trabalho",
    "data": "2026-12-09",
    "titulo": "Volume e séries contam só as séries de trabalho",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Aquecimento e feeder não entram mais no volume, nas cargas, no histórico nem no PDF, para o número refletir o treino de verdade.",
    "corpo": "O volume que você acompanha agora soma só as séries de trabalho.\n\n- Aquecimento e feeder ficam fora do volume e da contagem de séries no histórico, nas cargas, no PDF e no resumo do treino.\n- O aluno marca o aquecimento como feito sem precisar digitar carga.\n- No progresso por exercício, a carga em placas só aparece para exercícios de máquina.\n- No cardio intervalado, os campos de **Tempos e voltas** não cortam mais o texto.",
    "prs": [
      166,
      185,
      190,
      192
    ]
  },
  {
    "id": "nov-2026-12-biblioteca-selecionar-em-lote",
    "data": "2026-12-08",
    "titulo": "Tire vários itens da biblioteca de uma vez",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Biblioteca",
    "para": [
      "BIBLIOTECA_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/biblioteca",
    "video": null,
    "capitulos": [],
    "resumo": "Exercícios, Alimentos e Outros ganharam o modo Selecionar, para tirar vários itens da biblioteca numa ação.",
    "corpo": "Limpar a biblioteca ficou rápido.\n\n1. Em **Biblioteca**, abra Exercícios, Alimentos ou Outros e toque em **Selecionar**.\n2. Marque os itens que não usa mais.\n3. Toque em **Tirar da biblioteca** e confirme.\n\nA ação vale para todos os marcados ou para nenhum, assim nada fica pela metade.",
    "prs": [
      182
    ]
  },
  {
    "id": "nov-2026-12-metodologia-reorganizada",
    "data": "2026-12-08",
    "titulo": "Metodologia mais organizada no Planejamento",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Planejamento",
    "para": [],
    "status": "publicado",
    "link": "/treinador/planejamento",
    "video": null,
    "capitulos": [],
    "resumo": "O modelo de metodologia ganhou uma arrumação nova, com as três listas em cartões iguais e as ações num menu.",
    "corpo": "Em **Planejamento > Treino > Metodologias**:\n\n- As configurações gerais (carga, troca de exercício e PDF) ficam no topo.\n- Tipos de série, técnicas e combinações aparecem em cartões iguais, cada um com a contagem e uma explicação curta.\n- O **Adicionar** de cada lista cria um item novo ou copia do catálogo (**Da lista**).\n- Subir, descer e excluir ficam no menu da linha, e a exclusão tem desfazer.",
    "prs": [
      188
    ]
  },
  {
    "id": "nov-2026-12-aniversarios-dar-parabens",
    "data": "2026-12-07",
    "titulo": "Dê parabéns pelo WhatsApp direto do Início",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "O cartão Aniversários do Início ganhou o botão Dar parabéns, que abre o WhatsApp com a mensagem pronta.",
    "corpo": "No Início, o cartão **Aniversários** ficou mais fácil de ler: cada linha mostra o aluno, quando é o aniversário (com o de hoje em destaque) e o botão **Dar parabéns**.\n\n- Toque em **Dar parabéns** para abrir a conversa no WhatsApp com a mensagem já escrita.\n- Toque no nome para abrir a ficha do aluno.\n- **Ver todos** mostra a lista inteira do período.\n\nQuer mudar o texto? Crie um layout do tipo Aniversário e marque como padrão em **Layouts**.",
    "prs": [
      161,
      162,
      170
    ]
  },
  {
    "id": "nov-2026-12-filtros-de-alunos",
    "data": "2026-12-07",
    "titulo": "Filtros da lista de alunos mais completos e organizados",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "Os filtros de Alunos abrem num painel lateral com seções, e a lista ganhou o Ordenar por.",
    "corpo": "Na lista de **Alunos**, o botão **Filtros** mostra quantos filtros estão ligados e abre um painel ao lado (no celular, de baixo).\n\nAs seções abrem e fecham pelo título:\n- **Aluno**: situação, responsável, tags e acesso ao app;\n- **Acompanhamento**: estado e prazo da atualização e último registro de treino;\n- **Plano e pasta**: com ou sem plano e pasta perto do fim;\n- **Financeiro**: cobrança em atraso, para quem vê o financeiro.\n\nOs filtros escolhidos aparecem como etiquetas antes de aplicar, e o **Ordenar por** fica na própria lista.",
    "prs": [
      163
    ]
  },
  {
    "id": "nov-2026-12-importacao-ja-libera-acesso",
    "data": "2026-12-07",
    "titulo": "Alunos importados por planilha já entram com o app liberado",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/importacao",
    "video": null,
    "capitulos": [],
    "resumo": "Na importação de alunos e na planilha completa, o aluno novo, ativo e com e-mail já ganha o acesso ao app.",
    "corpo": "Trouxe seus alunos de outra plataforma? Eles já podem entrar no app logo depois da importação.\n\n- Na **Importação**, tanto a planilha de alunos quanto a planilha completa liberam o acesso de quem é novo, está ativo e tem e-mail, como no cadastro.\n- O aluno entra com o e-mail e o código de 6 dígitos que chega nele.\n- Aluno que já existia (mesmo e-mail ou mesmo nome) é aproveitado e não ganha acesso pela importação.\n\nDesfez a planilha completa? A conta de acesso que nunca foi usada sai junto. A liberação vale para quem tem a permissão de convidar alunos.",
    "prs": [
      167,
      173
    ]
  },
  {
    "id": "nov-2026-12-notas-para-ver",
    "data": "2026-12-07",
    "titulo": "Notas dos alunos nos exercícios, reunidas no Início",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [
      "ALUNO_SENSIVEL_LER"
    ],
    "status": "publicado",
    "link": "/treinador",
    "video": null,
    "capitulos": [],
    "resumo": "Um bloco novo no Início reúne as notas que os alunos deixaram nos exercícios e que você ainda não leu.",
    "corpo": "Não perca mais o recado que o aluno deixou no meio do treino.\n\n- O bloco **Notas para ver** mostra as notas dos últimos 14 dias que você ainda não abriu: o aluno, o exercício, o dia e o começo do texto.\n- Toque numa nota para abrir o treino daquele dia, com a nota embaixo do exercício. O aluno passa a ver \"Visto\" e a nota sai do bloco.\n- **Ver todas** abre a lista inteira.\n\nO tamanho do bloco (pequeno, médio ou grande) define quantas notas aparecem, e o filtro Todos ou Meus também vale aqui.",
    "prs": [
      168
    ]
  },
  {
    "id": "nov-2026-12-pesquisa-de-satisfacao",
    "data": "2026-12-07",
    "titulo": "Pesquisa de satisfação dos alunos",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "SATISFACAO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/satisfacao",
    "video": null,
    "capitulos": [],
    "resumo": "Peça uma avaliação curta aos alunos e acompanhe a nota da consultoria, a média por área e quem precisa de atenção.",
    "corpo": "O aluno responde em menos de um minuto, no próprio app: uma nota de 0 a 10, uma nota por área e, se quiser, um relato.\n\n- Abra **Satisfação** no menu, ligue a pesquisa e escolha as áreas (treinos, dieta, atendimento, prazo das atualizações e uso do app).\n- Toque em **Pedir avaliação**: cada aluno ativo ganha um cartão no Início e um aviso no celular (para quem permitiu notificações). Quem foi convidado nos últimos 30 dias não recebe outro.\n- Escolha o período e veja a nota geral, a taxa de resposta, a média de cada área e as respostas, com filtros para quem teve problema.\n\nCom a pesquisa ligada, a regra **Avaliação baixa** coloca na sua lista de Atenção quem deu nota de 0 a 6. Começa desligada.",
    "prs": [
      176
    ]
  },
  {
    "id": "nov-2026-12-aviso-para-quem-sumiu",
    "data": "2026-12-06",
    "titulo": "Aviso automático para o aluno que parou de treinar",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "MARCA_ALTERAR"
    ],
    "status": "publicado",
    "link": "/treinador/configuracoes",
    "video": null,
    "capitulos": [],
    "resumo": "O app pode chamar de volta, com uma notificação no celular, o aluno que ficou alguns dias sem registrar treino.",
    "corpo": "Recupere quem sumiu sem precisar lembrar de mandar mensagem.\n\n- Em **Configurações > Aviso para quem sumiu**, ligue o aviso e escolha depois de quantos dias sem treino avisar: 3, 7 ou 14.\n- Ajuste o texto (ou use o padrão), confira na prévia e toque em **Salvar aviso**.\n\nTodo dia às 10h o app procura quem passou desse prazo e manda a notificação, uma vez por sumiço. Quem nunca treinou, está inativo, sem acesso, com a pasta vencida ou sem notificações ligadas fica de fora. No Início, na lista **Sem registro**, aparece \"Aviso enviado em\" com a data. Começa desligado.",
    "prs": [
      159,
      160,
      161
    ]
  },
  {
    "id": "nov-2026-12-anamnese-por-link",
    "data": "2026-12-05",
    "titulo": "Anamnese por link, sem o aluno precisar entrar no app",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [
      "ANAMNESE_ALTERAR"
    ],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "Mande a anamnese por um link que o aluno responde no navegador, com fotos, e comece de um modelo pronto.",
    "corpo": "Agora o aluno pode responder a anamnese antes mesmo de ter o app.\n\n- Na ficha do aluno, no cartão **Anamnese**, toque em **Enviar anamnese** e escolha uma publicada.\n- Use **Copiar link** ou **Enviar no WhatsApp** para mandar o link. O aluno responde e anexa as fotos pela própria página, com a marca da consultoria.\n- O link vale uma vez. Gerar outro invalida o anterior.\n\nPara montar a sua, em Planejamento, aba Anamnese, toque em **Nova anamnese** e comece da **Anamnese completa** ou da **Anamnese essencial**.",
    "prs": [
      154,
      159
    ]
  },
  {
    "id": "nov-2026-12-aprovar-aluno-numa-acao",
    "data": "2026-12-05",
    "titulo": "Aprove um interessado e ele vira aluno numa ação só",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Interessados",
    "para": [
      "INSCRICAO_LER"
    ],
    "status": "publicado",
    "link": "/treinador/interessados",
    "video": null,
    "capitulos": [],
    "resumo": "O Aprovar aluno agora cadastra, libera o acesso ao app, registra o pagamento e envia a anamnese de uma vez.",
    "corpo": "Fechou com um interessado? Toque em **Aprovar aluno** no rodapé da inscrição (ou solte o cartão em Aceitas, no Kanban).\n\nAbre uma folha já preenchida que, numa ação só:\n- cadastra o aluno com os dados da inscrição e o mesmo responsável;\n- libera o acesso ao app pelo e-mail;\n- registra o pagamento: **Pagamento confirmado**, **Cobrar depois** ou **Sem cobrança**;\n- e, se você quiser, cria a anamnese com um link para o aluno responder.\n\nO texto \"Ao aprovar\" resume tudo antes de você confirmar. Plano e pagamento pedem a permissão do Financeiro.",
    "prs": [
      154
    ]
  },
  {
    "id": "nov-2026-12-manutencao-coletiva",
    "data": "2026-12-05",
    "titulo": "Ações em lote dos alunos numa folha só",
    "tipo": "melhoria",
    "destaque": false,
    "publico": "treinador",
    "area": "Alunos",
    "para": [],
    "status": "publicado",
    "link": "/treinador/alunos",
    "video": null,
    "capitulos": [],
    "resumo": "As ações em lote da lista de Alunos foram reunidas na Manutenção coletiva, que agora também libera o acesso ao app pelo e-mail de vários alunos.",
    "corpo": "Na lista de **Alunos**:\n\n1. Toque em **Selecionar** e marque os alunos (ou use **Marcar visíveis** ou **Marcar todos do filtro**).\n2. Toque em **Manutenção coletiva** e escolha em **O que alterar**.\n3. Preencha o que a ação pede e confirme.\n\nFicam ali o acesso ao app (agora com **Liberar acesso pelo e-mail**), as tags, o responsável, o questionário de atualização e a situação do cadastro. As opções dependem do seu perfil.\n\nDica: para liberar o app a todos que ainda não têm, filtre por **Acesso ao app > Sem acesso** antes de selecionar.",
    "prs": [
      159
    ]
  },
  {
    "id": "nov-2026-12-dieta-kcal-item-manual",
    "data": "2026-12-03",
    "titulo": "Kcal do item manual da dieta calculada pelos macros",
    "tipo": "correcao",
    "destaque": false,
    "publico": "treinador",
    "area": "Dieta",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "No item manual da dieta, a kcal vazia passa a ser calculada pelos macros, e apagar o campo para digitar outro valor não o preenche de novo no meio da digitação.",
    "corpo": "No editor de dieta, no item digitado à mão (fora da biblioteca):\n\n- Com proteína, carboidrato e gordura preenchidos e a kcal vazia, o app calcula a kcal pelos macros, com a mesma conta da Biblioteca, e o item pode ser publicado.\n- A kcal que você digitar nunca é trocada pelo app.\n- Apagar a kcal para escrever outro valor não faz mais o campo voltar sozinho no meio da digitação.",
    "prs": [
      143
    ]
  },
  {
    "id": "nov-2026-12-modo-simples-do-editor",
    "data": "2026-12-03",
    "titulo": "Modo Simples: uma linha por exercício no treino",
    "tipo": "novidade",
    "destaque": false,
    "publico": "treinador",
    "area": "Treino",
    "para": [],
    "status": "publicado",
    "link": null,
    "video": null,
    "capitulos": [],
    "resumo": "O editor de treino ganhou o modo Simples: cada exercício numa linha com séries, repetições e descanso, para montar treinos rápido.",
    "corpo": "Para a maioria dos alunos, não precisa da tabela completa de séries.\n\n- No modo **Simples**, cada exercício é uma linha com **Séries**, **Repetições** e **Descanso**. Carga, RIR, observação, troca e alternativas ficam no menu da linha.\n- O modo **Avançado** continua igual, com aquecimento, técnicas, RPE e cada série configurada à parte.\n- Exercício que usa recursos do Avançado aparece no Simples com **Editar no Avançado**: nada se perde ao trocar de modo.\n\nDá para trocar entre **Simples** e **Avançado** no próprio editor. Para fixar o seu modo, ligue **Usar este modo nos próximos treinos** ao criar um treino, ou escolha em **Aparência e preferências**: vale em qualquer aparelho. O padrão da consultoria fica em **Configurações > Editor de treino**.",
    "prs": [
      135
    ]
  }
];
