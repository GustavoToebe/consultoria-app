//! A regra do foco, dos temporizadores, dos alarmes e do cronômetro, sem tela, disco nem som: quem chama diz que horas são
//! (`Agora`) e recebe o que aconteceu (`Evento`).
//!
//! Com o programa aberto a contagem segue o relógio contínuo (que não muda com a hora do sistema e inclui a suspensão). No
//! disco vai o horário de término em UTC: é dele que a contagem continua ao reabrir. Alarme é pela hora do computador.

use std::collections::BTreeMap;

use chrono::{DateTime, Datelike, Duration, NaiveDate, NaiveDateTime, NaiveTime};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use uuid::Uuid;

use crate::erro::ErroDesktop;

/// Passou disto do horário, não toca: vira "não tocou" (programa fechado, computador suspenso ou hora adiantada).
pub const TOLERANCIA_MS: i64 = 30_000;
/// Diferença entre os dois relógios, de um tique para o outro, que só a troca da hora do sistema explica.
const SALTO_DA_HORA_MS: i64 = 2_000;
/// Intervalo entre tiques que indica suspensão: a tela pede a contagem de novo.
const SALTO_DO_TIQUE_MS: i64 = 10_000;
const ADIAR_MS: i64 = 5 * 60_000;
const MINUTO_MS: i64 = 60_000;
const MAXIMO_DE_ITENS: usize = 50;
const MAXIMO_DE_VOLTAS: usize = 999;
const NOME_MAXIMO: usize = 60;

#[derive(Debug, Clone, Copy)]
pub struct Agora {
    /// Relógio que só anda para a frente e inclui a suspensão.
    pub continuo_ms: i64,
    pub utc_ms: i64,
    /// A hora do computador, a dos alarmes.
    pub local: NaiveDateTime,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Contagem {
    total_ms: i64,
    /// Só vale pausada.
    restante_ms: i64,
    /// Só vale rodando (`None` = pausada).
    termina_utc_ms: Option<i64>,
    #[serde(skip)]
    fim_continuo_ms: i64,
}

impl Contagem {
    fn nova(total_ms: i64, agora: Agora) -> Self {
        let mut nova = Self {
            total_ms,
            restante_ms: total_ms,
            termina_utc_ms: None,
            fim_continuo_ms: 0,
        };
        nova.retomar(agora);
        nova
    }

    fn retomar(&mut self, agora: Agora) {
        if self.termina_utc_ms.is_none() {
            self.termina_utc_ms = Some(agora.utc_ms + self.restante_ms);
            self.fim_continuo_ms = agora.continuo_ms + self.restante_ms;
        }
    }

    fn pausar(&mut self, agora: Agora) {
        self.restante_ms = self.restante(agora);
        self.termina_utc_ms = None;
    }

    fn rodando(&self) -> bool {
        self.termina_utc_ms.is_some()
    }

    fn restante(&self, agora: Agora) -> i64 {
        if self.rodando() {
            (self.fim_continuo_ms - agora.continuo_ms).clamp(0, self.total_ms)
        } else {
            self.restante_ms
        }
    }

    /// Há quanto tempo terminou; `None` se ainda falta ou está pausada.
    fn terminou_ha(&self, agora: Agora) -> Option<i64> {
        (self.rodando() && agora.continuo_ms >= self.fim_continuo_ms)
            .then(|| agora.continuo_ms - self.fim_continuo_ms)
    }

    /// Ao reabrir: o relógio contínuo é outro, e o que vale é o horário de término. Hora atrasada não aumenta a contagem.
    fn reabrir(&mut self, agora: Agora) {
        if let Some(termina) = self.termina_utc_ms {
            self.fim_continuo_ms = agora.continuo_ms + (termina - agora.utc_ms).min(self.total_ms);
        }
    }

    /// A hora do sistema mudou com o programa aberto: o que falta é o mesmo, o horário de término é outro.
    fn acertar_hora(&mut self, agora: Agora) {
        if let Some(termina) = &mut self.termina_utc_ms {
            *termina = agora.utc_ms + self.fim_continuo_ms - agora.continuo_ms;
        }
    }

    fn visao(&self, agora: Agora) -> Value {
        json!({ "totalMs": self.total_ms, "restanteMs": self.restante(agora), "rodando": self.rodando() })
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
enum Fase {
    Foco,
    FimDoFoco,
    Pausa,
    FimDaPausa,
}

/// A tarefa escolhida; o título sai daqui quando a sessão é fechada (o histórico guarda só minutos).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TarefaDoFoco {
    id: String,
    titulo: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Foco {
    fase: Fase,
    contagem: Contagem,
    minutos: u32,
    pausa_minutos: Option<u32>,
    tarefa: Option<TarefaDoFoco>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Temporizador {
    id: String,
    nome: String,
    segundos: u32,
    contagem: Option<Contagem>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Dia {
    Monday,
    Tuesday,
    Wednesday,
    Thursday,
    Friday,
    Saturday,
    Sunday,
}

const SEMANA: [Dia; 7] = [
    Dia::Monday,
    Dia::Tuesday,
    Dia::Wednesday,
    Dia::Thursday,
    Dia::Friday,
    Dia::Saturday,
    Dia::Sunday,
];

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Alarme {
    id: String,
    nome: String,
    hora: NaiveTime,
    /// Vazio = só uma vez, em `data`.
    dias: Vec<Dia>,
    data: Option<NaiveDate>,
    ligado: bool,
    adiado: Option<Contagem>,
    /// O último toque: a hora do sistema voltar uns segundos não toca de novo.
    ultimo: Option<NaiveDateTime>,
}

impl Alarme {
    /// A última vez que devia tocar depois de `desde` e até `ate`.
    fn ocorrencia(&self, desde: NaiveDateTime, ate: NaiveDateTime) -> Option<NaiveDateTime> {
        let no_intervalo =
            |dia: NaiveDate| Some(dia.and_time(self.hora)).filter(|q| *q > desde && *q <= ate);
        if self.dias.is_empty() {
            return self.data.and_then(no_intervalo);
        }
        (0..=7)
            .map(|atras| ate.date() - Duration::days(atras))
            .filter(|dia| {
                self.dias
                    .contains(&SEMANA[dia.weekday().num_days_from_monday() as usize])
            })
            .find_map(no_intervalo)
    }

    /// "Só uma vez" vale para a próxima vez que a hora chegar.
    fn marcar_data(&mut self, local: NaiveDateTime) {
        self.data = self.dias.is_empty().then(|| {
            let hoje = local.date();
            if self.hora > local.time() {
                hoje
            } else {
                hoje + Duration::days(1)
            }
        });
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct Cronometro {
    acumulado_ms: i64,
    inicio_utc_ms: Option<i64>,
    #[serde(skip)]
    inicio_continuo_ms: i64,
    /// O tempo corrido de cada volta, da primeira à última.
    voltas: Vec<i64>,
}

impl Cronometro {
    fn decorrido(&self, agora: Agora) -> i64 {
        let corrido = self
            .inicio_utc_ms
            .map_or(0, |_| (agora.continuo_ms - self.inicio_continuo_ms).max(0));
        self.acumulado_ms + corrido
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Tipo {
    Alarme,
    Temporizador,
}

/// Tocou e ninguém parou ainda. Não vai ao disco: reabrir o programa não toca de novo.
#[derive(Debug, Clone, Serialize)]
struct Tocando {
    id: String,
    tipo: Tipo,
    #[serde(skip)]
    origem: String,
    nome: String,
    hora: String,
    #[serde(skip)]
    desde_continuo_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Perdido {
    id: String,
    tipo: Tipo,
    origem: String,
    nome: String,
    hora: String,
    data: NaiveDate,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AvisoGuardado {
    titulo: String,
    corpo: String,
    hora: String,
}

/// Tudo o que vai ao banco cifrado da conta.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Dados {
    /// Até quando os alarmes já foram conferidos.
    visto: NaiveDateTime,
    foco: Option<Foco>,
    meta_minutos: u32,
    /// Segundos de foco por dia (Brasília).
    dias: BTreeMap<NaiveDate, u32>,
    temporizadores: Vec<Temporizador>,
    alarmes: Vec<Alarme>,
    cronometro: Cronometro,
    perdidos: Vec<Perdido>,
    avisos: Vec<AvisoGuardado>,
}

/// O que aconteceu e pede aviso fora da tela. O texto é de quem avisa.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Evento {
    Tocou {
        tipo: Tipo,
        nome: String,
        hora: String,
    },
    NaoTocou {
        tipo: Tipo,
        nome: String,
        hora: String,
    },
    FocoTerminou {
        minutos: u32,
        avisos: usize,
    },
    PausaTerminou,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(
    tag = "tipo",
    rename_all = "SCREAMING_SNAKE_CASE",
    rename_all_fields = "camelCase"
)]
pub enum Acao {
    FocoIniciar {
        minutos: u32,
        pausa_minutos: Option<u32>,
        tarefa: Option<TarefaDoFoco>,
    },
    FocoPausar,
    FocoRetomar,
    /// Encerra antes da hora ou fecha a tela do fim.
    FocoEncerrar,
    PausaIniciar,
    MetaDefinir {
        minutos: u32,
    },
    TemporizadorSalvar {
        id: Option<String>,
        nome: String,
        segundos: u32,
    },
    TemporizadorExcluir {
        id: String,
    },
    TemporizadorIniciar {
        id: String,
    },
    TemporizadorPausar {
        id: String,
    },
    TemporizadorZerar {
        id: String,
    },
    AlarmeSalvar {
        id: Option<String>,
        nome: String,
        hora: String,
        dias: Vec<Dia>,
    },
    AlarmeExcluir {
        id: String,
    },
    AlarmeLigar {
        id: String,
        ligado: bool,
    },
    Adiar {
        id: String,
    },
    Parar {
        id: String,
    },
    PerdidosFechar,
    AvisosFechar,
    CronometroIniciar,
    CronometroPausar,
    CronometroVolta,
    CronometroZerar,
}

impl Acao {
    /// O que o painel flutuante pode pedir.
    pub fn eh_do_foco(&self) -> bool {
        matches!(
            self,
            Self::FocoIniciar { .. }
                | Self::FocoPausar
                | Self::FocoRetomar
                | Self::FocoEncerrar
                | Self::PausaIniciar
        )
    }
}

fn invalido(mensagem: &str) -> ErroDesktop {
    ErroDesktop::ConfiguracaoInvalida(mensagem.to_string())
}

fn faixa(valor: u32, minimo: u32, maximo: u32, mensagem: &str) -> Result<u32, ErroDesktop> {
    (minimo..=maximo)
        .contains(&valor)
        .then_some(valor)
        .ok_or_else(|| invalido(mensagem))
}

fn nome_limpo(nome: &str) -> Result<String, ErroDesktop> {
    let limpo = nome.trim();
    if limpo.chars().count() > NOME_MAXIMO {
        return Err(invalido("O nome passou do tamanho permitido."));
    }
    Ok(limpo.to_string())
}

fn hora_de(quando: impl chrono::Timelike) -> String {
    format!("{:02}:{:02}", quando.hour(), quando.minute())
}

fn novo_id() -> String {
    Uuid::new_v4().to_string()
}

/// O dia em Brasília, o mesmo "hoje" das Tarefas.
fn dia_de_brasilia(utc_ms: i64) -> NaiveDate {
    DateTime::from_timestamp_millis(utc_ms - 3 * 60 * MINUTO_MS)
        .unwrap_or_default()
        .date_naive()
}

pub struct Motor {
    dados: Dados,
    tocando: Vec<Tocando>,
    ultimo: Agora,
}

impl Motor {
    /// Conta sem nada guardado: os quatro temporizadores prontos, que a pessoa edita e exclui como os dela.
    pub fn novo(agora: Agora) -> Self {
        let temporizadores = [1, 3, 5, 10]
            .map(|minutos| Temporizador {
                id: novo_id(),
                nome: String::new(),
                segundos: minutos * 60,
                contagem: None,
            })
            .to_vec();
        Self {
            dados: Dados {
                visto: agora.local,
                foco: None,
                meta_minutos: 60,
                dias: BTreeMap::new(),
                temporizadores,
                alarmes: Vec::new(),
                cronometro: Cronometro::default(),
                perdidos: Vec::new(),
                avisos: Vec::new(),
            },
            tocando: Vec::new(),
            ultimo: agora,
        }
    }

    /// Ilegível é erro: quem chama não pode gravar um vazio por cima.
    pub fn ler(texto: &str, agora: Agora) -> Result<Self, ErroDesktop> {
        let dados: Dados = serde_json::from_str(texto).map_err(|_| {
            ErroDesktop::Interno("Não foi possível ler os alarmes deste computador.".to_string())
        })?;
        let mut motor = Self {
            dados,
            tocando: Vec::new(),
            ultimo: agora,
        };
        motor.contagens(|c| c.reabrir(agora));
        let cronometro = &mut motor.dados.cronometro;
        if let Some(inicio) = cronometro.inicio_utc_ms {
            cronometro.inicio_continuo_ms = agora.continuo_ms - (agora.utc_ms - inicio).max(0);
        }
        Ok(motor)
    }

    pub fn gravar(&self) -> Result<String, ErroDesktop> {
        serde_json::to_string(&self.dados)
            .map_err(|_| ErroDesktop::Interno("Não foi possível preparar os alarmes.".to_string()))
    }

    fn contagens(&mut self, mut f: impl FnMut(&mut Contagem)) {
        let Dados {
            foco,
            temporizadores,
            alarmes,
            ..
        } = &mut self.dados;
        foco.iter_mut().for_each(|x| f(&mut x.contagem));
        temporizadores
            .iter_mut()
            .filter_map(|t| t.contagem.as_mut())
            .for_each(&mut f);
        alarmes
            .iter_mut()
            .filter_map(|a| a.adiado.as_mut())
            .for_each(&mut f);
    }

    /// Anda até agora. `true` = algo mudou: gravar e mostrar.
    pub fn avancar(&mut self, agora: Agora) -> (bool, Vec<Evento>) {
        let andou = agora.continuo_ms - self.ultimo.continuo_ms;
        let salto = agora.utc_ms - self.ultimo.utc_ms - andou;
        self.ultimo = agora;
        let mut mudou = andou > SALTO_DO_TIQUE_MS;
        if salto.abs() > SALTO_DA_HORA_MS {
            self.acertar_hora(agora);
            mudou = true;
        }
        let mut eventos = Vec::new();
        mudou |= self.terminar_foco(agora, &mut eventos);
        self.terminar_temporizadores(agora, &mut eventos);
        self.conferir_alarmes(agora, &mut eventos);
        (mudou || !eventos.is_empty(), eventos)
    }

    fn acertar_hora(&mut self, agora: Agora) {
        self.contagens(|c| c.acertar_hora(agora));
        let cronometro = &mut self.dados.cronometro;
        if let Some(inicio) = &mut cronometro.inicio_utc_ms {
            *inicio = agora.utc_ms - (agora.continuo_ms - cronometro.inicio_continuo_ms);
        }
        // Tocou com a hora adiantada e ela foi corrigida: o alarme da hora certa ainda tem de tocar.
        for alarme in &mut self.dados.alarmes {
            if alarme
                .ultimo
                .is_some_and(|u| u - agora.local > Duration::minutes(5))
            {
                alarme.ultimo = None;
            }
        }
    }

    fn somar_foco(&mut self, ms: i64, utc_ms: i64) {
        let segundos = u32::try_from(ms / 1000).unwrap_or(0);
        if segundos > 0 {
            *self.dados.dias.entry(dia_de_brasilia(utc_ms)).or_default() += segundos;
        }
    }

    /// Terminou com o programa fechado ou o computador suspenso: o tempo vale e o fim fica na tela, sem aviso atrasado.
    fn terminar_foco(&mut self, agora: Agora, eventos: &mut Vec<Evento>) -> bool {
        let Some(foco) = &mut self.dados.foco else {
            return false;
        };
        let Some(atraso) = foco.contagem.terminou_ha(agora) else {
            return false;
        };
        let (total, termina) = (foco.contagem.total_ms, agora.utc_ms - atraso);
        foco.contagem.pausar(agora);
        let evento = if foco.fase == Fase::Foco {
            foco.fase = Fase::FimDoFoco;
            let minutos = foco.minutos;
            self.somar_foco(total, termina);
            Evento::FocoTerminou {
                minutos,
                avisos: self.dados.avisos.len(),
            }
        } else {
            foco.fase = Fase::FimDaPausa;
            Evento::PausaTerminou
        };
        if atraso <= TOLERANCIA_MS {
            eventos.push(evento);
        }
        true
    }

    fn terminar_temporizadores(&mut self, agora: Agora, eventos: &mut Vec<Evento>) {
        let mut fins = Vec::new();
        for t in &mut self.dados.temporizadores {
            if let Some(atraso) = t.contagem.as_ref().and_then(|c| c.terminou_ha(agora)) {
                t.contagem = None;
                let nome = if t.nome.is_empty() {
                    duracao_em_texto(t.segundos)
                } else {
                    t.nome.clone()
                };
                fins.push((t.id.clone(), nome, atraso));
            }
        }
        for (origem, nome, atraso) in fins {
            let quando = agora.local - Duration::milliseconds(atraso);
            self.disparar(
                Tipo::Temporizador,
                origem,
                nome,
                quando,
                atraso,
                agora,
                eventos,
            );
        }
    }

    fn conferir_alarmes(&mut self, agora: Agora, eventos: &mut Vec<Evento>) {
        let desde = self.dados.visto.min(agora.local);
        self.dados.visto = agora.local;
        let mut fins = Vec::new();
        for alarme in &mut self.dados.alarmes {
            if let Some(atraso) = alarme.adiado.as_ref().and_then(|c| c.terminou_ha(agora)) {
                alarme.adiado = None;
                let quando = agora.local - Duration::milliseconds(atraso);
                fins.push((alarme.id.clone(), alarme.nome.clone(), quando, atraso));
            }
            if !alarme.ligado {
                continue;
            }
            let Some(quando) = alarme
                .ocorrencia(desde, agora.local)
                .filter(|q| alarme.ultimo != Some(*q))
            else {
                continue;
            };
            alarme.ultimo = Some(quando);
            // "Só uma vez" desliga depois da hora, tenha tocado ou não.
            alarme.ligado = !alarme.dias.is_empty();
            let atraso = (agora.local - quando).num_milliseconds();
            fins.push((alarme.id.clone(), alarme.nome.clone(), quando, atraso));
        }
        for (origem, nome, quando, atraso) in fins {
            self.disparar(Tipo::Alarme, origem, nome, quando, atraso, agora, eventos);
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn disparar(
        &mut self,
        tipo: Tipo,
        origem: String,
        nome: String,
        quando: NaiveDateTime,
        atraso: i64,
        agora: Agora,
        eventos: &mut Vec<Evento>,
    ) {
        let hora = hora_de(quando);
        if atraso > TOLERANCIA_MS {
            eventos.push(Evento::NaoTocou {
                tipo,
                nome: nome.clone(),
                hora: hora.clone(),
            });
            // Um aviso por alarme: o de todo dia, depois de uma semana fora, não vira sete.
            self.dados.perdidos.retain(|p| p.origem != origem);
            self.dados.perdidos.push(Perdido {
                id: novo_id(),
                tipo,
                origem,
                nome,
                hora,
                data: quando.date(),
            });
            return;
        }
        eventos.push(Evento::Tocou {
            tipo,
            nome: nome.clone(),
            hora: hora.clone(),
        });
        self.tocando.retain(|t| t.origem != origem);
        self.tocando.push(Tocando {
            id: novo_id(),
            tipo,
            origem,
            nome,
            hora,
            desde_continuo_ms: agora.continuo_ms,
        });
    }

    /// O som para sozinho depois de `limite_ms`; o aviso na tela fica.
    pub fn deve_soar(&self, agora: Agora, limite_ms: i64) -> bool {
        self.tocando
            .iter()
            .any(|t| agora.continuo_ms - t.desde_continuo_ms < limite_ms)
    }

    /// Só o foco rodando segura aviso: na pausa e parado eles chegam na hora.
    pub fn guardar_aviso(&mut self, titulo: &str, corpo: &str, agora: Agora) -> bool {
        let focando = self.dados.foco.as_ref().is_some_and(|f| {
            f.fase == Fase::Foco && f.contagem.terminou_ha(agora).is_none() && f.contagem.rodando()
        });
        if !focando || self.dados.avisos.len() >= MAXIMO_DE_ITENS {
            return false;
        }
        self.dados.avisos.push(AvisoGuardado {
            titulo: titulo.to_string(),
            corpo: corpo.to_string(),
            hora: hora_de(agora.local),
        });
        true
    }

    /// Quanto esperar até o próximo tique: a virada do segundo ou o que terminar antes dela.
    pub fn espera_ms(&mut self, agora: Agora) -> i64 {
        let mut espera = 1000 - agora.utc_ms.rem_euclid(1000);
        self.contagens(|c| {
            if c.rodando() {
                espera = espera.min(c.restante(agora));
            }
        });
        espera.max(10)
    }

    pub fn agir(&mut self, acao: Acao, agora: Agora) -> Result<(), ErroDesktop> {
        match acao {
            Acao::FocoIniciar {
                minutos,
                pausa_minutos,
                tarefa,
            } => {
                let minutos = faixa(minutos, 1, 600, "O foco vai de 1 a 600 minutos.")?;
                if let Some(pausa) = pausa_minutos {
                    faixa(pausa, 1, 120, "A pausa vai de 1 a 120 minutos.")?;
                }
                if tarefa
                    .as_ref()
                    .is_some_and(|t| t.id.len() > 100 || t.titulo.chars().count() > 200)
                {
                    return Err(invalido("Tarefa inválida."));
                }
                // Outra janela já começou: a sessão em curso não se perde.
                if self.foco_em_curso() {
                    return Err(invalido("Já há uma sessão de foco em andamento."));
                }
                self.dados.avisos.clear();
                self.dados.foco = Some(Foco {
                    fase: Fase::Foco,
                    contagem: Contagem::nova(i64::from(minutos) * MINUTO_MS, agora),
                    minutos,
                    pausa_minutos,
                    tarefa,
                });
            }
            Acao::FocoPausar => {
                if let Some(foco) = &mut self.dados.foco {
                    foco.contagem.pausar(agora);
                }
            }
            Acao::FocoRetomar => {
                if let Some(foco) = &mut self.dados.foco
                    && matches!(foco.fase, Fase::Foco | Fase::Pausa)
                {
                    foco.contagem.retomar(agora);
                }
            }
            Acao::FocoEncerrar => {
                if let Some(foco) = self.dados.foco.take()
                    && foco.fase == Fase::Foco
                {
                    self.somar_foco(
                        foco.contagem.total_ms - foco.contagem.restante(agora),
                        agora.utc_ms,
                    );
                }
            }
            Acao::PausaIniciar => {
                if let Some(foco) = &mut self.dados.foco
                    && foco.fase == Fase::FimDoFoco
                    && let Some(pausa) = foco.pausa_minutos
                {
                    foco.fase = Fase::Pausa;
                    foco.contagem = Contagem::nova(i64::from(pausa) * MINUTO_MS, agora);
                }
            }
            Acao::MetaDefinir { minutos } => {
                self.dados.meta_minutos =
                    faixa(minutos, 1, 1440, "A meta vai de 1 a 1440 minutos.")?;
            }
            Acao::TemporizadorSalvar { id, nome, segundos } => {
                let nome = nome_limpo(&nome)?;
                let segundos = faixa(segundos, 1, 86_400, "O temporizador vai até 24 horas.")?;
                let existente =
                    id.and_then(|id| self.dados.temporizadores.iter_mut().find(|t| t.id == id));
                if let Some(t) = existente {
                    // Trocar só o nome não mexe no que está contando.
                    if t.segundos != segundos {
                        t.contagem = None;
                    }
                    (t.nome, t.segundos) = (nome, segundos);
                } else {
                    cabe_mais_um(self.dados.temporizadores.len())?;
                    self.dados.temporizadores.push(Temporizador {
                        id: novo_id(),
                        nome,
                        segundos,
                        contagem: None,
                    });
                }
            }
            Acao::TemporizadorExcluir { id } => {
                self.dados.temporizadores.retain(|t| t.id != id);
                self.tocando.retain(|t| t.origem != id);
            }
            Acao::TemporizadorIniciar { id } => {
                if let Some(t) = self.dados.temporizadores.iter_mut().find(|t| t.id == id) {
                    match &mut t.contagem {
                        Some(contagem) => contagem.retomar(agora),
                        None => {
                            t.contagem = Some(Contagem::nova(i64::from(t.segundos) * 1000, agora))
                        }
                    }
                    self.tocando.retain(|x| x.origem != id);
                }
            }
            Acao::TemporizadorPausar { id } => {
                if let Some(contagem) = self
                    .dados
                    .temporizadores
                    .iter_mut()
                    .find(|t| t.id == id)
                    .and_then(|t| t.contagem.as_mut())
                {
                    contagem.pausar(agora);
                }
            }
            Acao::TemporizadorZerar { id } => {
                if let Some(t) = self.dados.temporizadores.iter_mut().find(|t| t.id == id) {
                    t.contagem = None;
                }
            }
            Acao::AlarmeSalvar {
                id,
                nome,
                hora,
                dias,
            } => {
                let nome = nome_limpo(&nome)?;
                let hora = NaiveTime::parse_from_str(&hora, "%H:%M")
                    .map_err(|_| invalido("Hora do alarme inválida."))?;
                let dias: Vec<Dia> = SEMANA.into_iter().filter(|d| dias.contains(d)).collect();
                let posicao =
                    match id.and_then(|id| self.dados.alarmes.iter().position(|a| a.id == id)) {
                        Some(posicao) => posicao,
                        None => {
                            cabe_mais_um(self.dados.alarmes.len())?;
                            self.dados.alarmes.push(Alarme {
                                id: novo_id(),
                                nome: String::new(),
                                hora,
                                dias: Vec::new(),
                                data: None,
                                ligado: true,
                                adiado: None,
                                ultimo: None,
                            });
                            self.dados.alarmes.len() - 1
                        }
                    };
                let alarme = &mut self.dados.alarmes[posicao];
                // Salvar liga: quem muda a hora quer que toque.
                (alarme.nome, alarme.hora, alarme.dias, alarme.ligado) = (nome, hora, dias, true);
                (alarme.adiado, alarme.ultimo) = (None, None);
                alarme.marcar_data(agora.local);
            }
            Acao::AlarmeExcluir { id } => {
                self.dados.alarmes.retain(|a| a.id != id);
                self.tocando.retain(|t| t.origem != id);
            }
            Acao::AlarmeLigar { id, ligado } => {
                if let Some(alarme) = self.dados.alarmes.iter_mut().find(|a| a.id == id) {
                    (alarme.ligado, alarme.adiado) = (ligado, None);
                    if ligado {
                        alarme.marcar_data(agora.local);
                    }
                }
            }
            Acao::Adiar { id } => {
                if let Some(t) = self.tirar_tocando(&id)
                    && let Some(alarme) = self.dados.alarmes.iter_mut().find(|a| a.id == t.origem)
                {
                    alarme.adiado = Some(Contagem::nova(ADIAR_MS, agora));
                }
            }
            Acao::Parar { id } => {
                self.tirar_tocando(&id);
            }
            Acao::PerdidosFechar => self.dados.perdidos.clear(),
            Acao::AvisosFechar => self.dados.avisos.clear(),
            Acao::CronometroIniciar => {
                let c = &mut self.dados.cronometro;
                if c.inicio_utc_ms.is_none() {
                    (c.inicio_utc_ms, c.inicio_continuo_ms) =
                        (Some(agora.utc_ms), agora.continuo_ms);
                }
            }
            Acao::CronometroPausar => {
                let c = &mut self.dados.cronometro;
                (c.acumulado_ms, c.inicio_utc_ms) = (c.decorrido(agora), None);
            }
            Acao::CronometroVolta => {
                let c = &mut self.dados.cronometro;
                if c.inicio_utc_ms.is_some() && c.voltas.len() < MAXIMO_DE_VOLTAS {
                    c.voltas.push(c.decorrido(agora));
                }
            }
            Acao::CronometroZerar => self.dados.cronometro = Cronometro::default(),
        }
        Ok(())
    }

    fn foco_em_curso(&self) -> bool {
        self.dados
            .foco
            .as_ref()
            .is_some_and(|f| matches!(f.fase, Fase::Foco | Fase::Pausa))
    }

    fn tirar_tocando(&mut self, id: &str) -> Option<Tocando> {
        let posicao = self.tocando.iter().position(|t| t.id == id)?;
        Some(self.tocando.remove(posicao))
    }

    /// O que a tela mostra. As contagens vão como "quanto falta agora".
    pub fn visao(&self, agora: Agora) -> Value {
        let d = &self.dados;
        json!({
            "hoje": dia_de_brasilia(agora.utc_ms),
            "metaMinutos": d.meta_minutos,
            "dias": d.dias,
            "foco": d.foco.as_ref().map(|f| json!({
                "fase": f.fase, "contagem": f.contagem.visao(agora), "minutos": f.minutos, "pausaMinutos": f.pausa_minutos, "tarefa": f.tarefa,
            })),
            "temporizadores": d.temporizadores.iter().map(|t| json!({
                "id": t.id, "nome": t.nome, "segundos": t.segundos, "contagem": t.contagem.as_ref().map(|c| c.visao(agora)),
            })).collect::<Vec<_>>(),
            "alarmes": d.alarmes.iter().map(|a| json!({
                "id": a.id, "nome": a.nome, "hora": hora_de(a.hora), "dias": a.dias, "data": a.data, "ligado": a.ligado,
                "adiadoAte": a.adiado.as_ref().map(|c| hora_de(agora.local + Duration::milliseconds(c.restante(agora)))),
            })).collect::<Vec<_>>(),
            "cronometro": { "decorridoMs": d.cronometro.decorrido(agora), "rodando": d.cronometro.inicio_utc_ms.is_some(), "voltas": d.cronometro.voltas },
            "tocando": self.tocando,
            "perdidos": d.perdidos.iter().map(|p| json!({ "id": p.id, "tipo": p.tipo, "nome": p.nome, "hora": p.hora, "data": p.data })).collect::<Vec<_>>(),
            "avisos": d.avisos,
        })
    }
}

fn cabe_mais_um(quantos: usize) -> Result<(), ErroDesktop> {
    (quantos < MAXIMO_DE_ITENS)
        .then_some(())
        .ok_or_else(|| invalido("Chegou ao limite de 50. Exclua um para criar outro."))
}

/// "5 min", "1 min 30 s", "1 h 10 min": o nome do temporizador que não tem um.
fn duracao_em_texto(segundos: u32) -> String {
    [
        (segundos / 3600, "h"),
        (segundos / 60 % 60, "min"),
        (segundos % 60, "s"),
    ]
    .into_iter()
    .filter(|(n, _)| *n > 0)
    .map(|(n, unidade)| format!("{n} {unidade}"))
    .collect::<Vec<_>>()
    .join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Dois relógios que o teste move por conta própria.
    struct Mundo {
        motor: Motor,
        agora: Agora,
    }

    const SEGUNDO: i64 = 1000;
    const HORA: i64 = 60 * MINUTO_MS;
    const DIA_MS: i64 = 24 * HORA;

    fn as_horas(texto: &str) -> Agora {
        let local = NaiveDateTime::parse_from_str(texto, "%Y-%m-%d %H:%M:%S").unwrap();
        Agora {
            continuo_ms: 5_000_000,
            utc_ms: local.and_utc().timestamp_millis() + 3 * HORA,
            local,
        }
    }

    impl Mundo {
        /// 02/01/2027 é sábado.
        fn novo(texto: &str) -> Self {
            let agora = as_horas(texto);
            Self {
                motor: Motor::novo(agora),
                agora,
            }
        }

        fn passar(&mut self, ms: i64) {
            self.agora.continuo_ms += ms;
            self.mudar_hora(ms);
        }

        /// Só o relógio de parede: a hora do sistema.
        fn mudar_hora(&mut self, ms: i64) {
            self.agora.utc_ms += ms;
            self.agora.local += Duration::milliseconds(ms);
        }

        /// O programa aberto: um tique por segundo.
        fn correr(&mut self, ms: i64) -> Vec<Evento> {
            let mut eventos = Vec::new();
            for _ in 0..ms / SEGUNDO {
                self.passar(SEGUNDO);
                eventos.extend(self.motor.avancar(self.agora).1);
            }
            eventos
        }

        /// Um tique só depois de `ms`: suspensão.
        fn dormir(&mut self, ms: i64) -> Vec<Evento> {
            self.passar(ms);
            self.motor.avancar(self.agora).1
        }

        /// Fecha, passa o tempo e abre de novo, com o relógio contínuo zerado (o computador reiniciou).
        fn reabrir(&mut self, ms: i64) -> Vec<Evento> {
            let guardado = self.motor.gravar().unwrap();
            self.passar(ms);
            self.agora.continuo_ms = 1000;
            self.motor = Motor::ler(&guardado, self.agora).unwrap();
            self.motor.avancar(self.agora).1
        }

        fn agir(&mut self, acao: Value) {
            self.motor.avancar(self.agora);
            self.motor
                .agir(serde_json::from_value(acao).unwrap(), self.agora)
                .unwrap();
        }

        fn visao(&self) -> Value {
            self.motor.visao(self.agora)
        }

        fn temporizador(&self, i: usize) -> String {
            self.motor.dados.temporizadores[i].id.clone()
        }

        fn alarme(&mut self, hora: &str, dias: &[&str]) {
            self.agir(json!({ "tipo": "ALARME_SALVAR", "id": null, "nome": "", "hora": hora, "dias": dias }));
        }

        fn focar(&mut self, minutos: u32, pausa: Option<u32>) {
            self.agir(json!({ "tipo": "FOCO_INICIAR", "minutos": minutos, "pausaMinutos": pausa, "tarefa": { "id": "t1", "titulo": "Tarefa fictícia" } }));
        }
    }

    fn tocou(tipo: Tipo, nome: &str, hora: &str) -> Evento {
        Evento::Tocou {
            tipo,
            nome: nome.into(),
            hora: hora.into(),
        }
    }

    fn nao_tocou(tipo: Tipo, hora: &str) -> Evento {
        Evento::NaoTocou {
            tipo,
            nome: String::new(),
            hora: hora.into(),
        }
    }

    #[test]
    fn dois_temporizadores_contam_juntos_e_cada_um_toca_uma_vez() {
        let mut m = Mundo::novo("2027-01-02 10:00:00");
        let (um, tres) = (m.temporizador(0), m.temporizador(1));
        m.agir(json!({ "tipo": "TEMPORIZADOR_INICIAR", "id": um }));
        m.agir(json!({ "tipo": "TEMPORIZADOR_INICIAR", "id": tres }));
        assert_eq!(
            m.correr(4 * MINUTO_MS),
            vec![
                tocou(Tipo::Temporizador, "1 min", "10:01"),
                tocou(Tipo::Temporizador, "3 min", "10:03"),
            ]
        );
        assert_eq!(m.visao()["tocando"].as_array().unwrap().len(), 2);
        let id = m.visao()["tocando"][0]["id"].clone();
        m.agir(json!({ "tipo": "PARAR", "id": id }));
        assert_eq!(m.visao()["tocando"].as_array().unwrap().len(), 1);
    }

    #[test]
    fn o_mesmo_temporizador_de_um_minuto_toca_de_novo_logo_em_seguida() {
        let mut m = Mundo::novo("2027-01-02 10:00:00");
        let id = m.temporizador(0);
        let mut toques = Vec::new();
        for _ in 0..2 {
            m.agir(json!({ "tipo": "TEMPORIZADOR_INICIAR", "id": id }));
            assert_eq!(m.correr(MINUTO_MS).len(), 1);
            toques.push(m.visao()["tocando"][0]["id"].clone());
        }
        assert_ne!(toques[0], toques[1]);
    }

    #[test]
    fn pausar_segura_o_que_falta_e_retomar_continua_dele() {
        let mut m = Mundo::novo("2027-01-02 10:00:00");
        let id = m.temporizador(0);
        m.agir(json!({ "tipo": "TEMPORIZADOR_INICIAR", "id": id }));
        m.correr(20 * SEGUNDO);
        m.agir(json!({ "tipo": "TEMPORIZADOR_PAUSAR", "id": id }));
        assert!(m.correr(5 * MINUTO_MS).is_empty());
        assert_eq!(
            m.visao()["temporizadores"][0]["contagem"]["restanteMs"],
            40_000
        );
        assert!(m.reabrir(HORA).is_empty());
        m.agir(json!({ "tipo": "TEMPORIZADOR_INICIAR", "id": id }));
        assert!(m.correr(39 * SEGUNDO).is_empty());
        assert_eq!(m.correr(SEGUNDO).len(), 1);
    }

    #[test]
    fn mudar_a_hora_do_sistema_nao_muda_o_que_falta() {
        for salto in [2 * HORA, -2 * HORA] {
            let mut m = Mundo::novo("2027-01-02 10:00:00");
            let id = m.temporizador(1);
            m.agir(json!({ "tipo": "TEMPORIZADOR_INICIAR", "id": id }));
            m.agir(json!({ "tipo": "CRONOMETRO_INICIAR" }));
            m.correr(MINUTO_MS);
            m.mudar_hora(salto);
            m.correr(SEGUNDO);
            assert_eq!(
                m.visao()["temporizadores"][1]["contagem"]["restanteMs"],
                119_000
            );
            assert_eq!(m.visao()["cronometro"]["decorridoMs"], 61_000);
            // O horário gravado também é o certo: fechar e abrir agora continua do mesmo ponto.
            assert!(m.reabrir(SEGUNDO).is_empty());
            assert_eq!(
                m.visao()["temporizadores"][1]["contagem"]["restanteMs"],
                118_000
            );
            assert_eq!(m.visao()["cronometro"]["decorridoMs"], 62_000);
        }
    }

    #[test]
    fn temporizador_que_termina_suspenso_ou_fechado_nao_toca_atrasado() {
        for fechado in [false, true] {
            let mut m = Mundo::novo("2027-01-02 10:00:00");
            let id = m.temporizador(2);
            m.agir(json!({ "tipo": "TEMPORIZADOR_INICIAR", "id": id }));
            let eventos = if fechado {
                m.reabrir(HORA)
            } else {
                m.dormir(HORA)
            };
            assert_eq!(
                eventos,
                vec![Evento::NaoTocou {
                    tipo: Tipo::Temporizador,
                    nome: "5 min".into(),
                    hora: "10:05".into()
                }]
            );
            assert!(m.visao()["tocando"].as_array().unwrap().is_empty());
            assert!(!m.motor.deve_soar(m.agora, MINUTO_MS));
        }
    }

    #[test]
    fn acordar_antes_da_hora_continua_contando() {
        let mut m = Mundo::novo("2027-01-02 10:00:00");
        let id = m.temporizador(3);
        m.agir(json!({ "tipo": "TEMPORIZADOR_INICIAR", "id": id }));
        let (mudou, _) = {
            m.passar(4 * MINUTO_MS);
            m.motor.avancar(m.agora)
        };
        assert!(mudou, "a tela precisa saber que o tempo pulou");
        assert_eq!(
            m.visao()["temporizadores"][3]["contagem"]["restanteMs"],
            6 * MINUTO_MS
        );
        assert!(m.reabrir(4 * MINUTO_MS).is_empty());
        assert_eq!(
            m.correr(2 * MINUTO_MS),
            vec![tocou(Tipo::Temporizador, "10 min", "10:10")]
        );
    }

    #[test]
    fn hora_atrasada_com_o_programa_fechado_nao_passa_do_total() {
        let mut m = Mundo::novo("2027-01-02 10:00:00");
        let id = m.temporizador(0);
        m.agir(json!({ "tipo": "TEMPORIZADOR_INICIAR", "id": id }));
        m.reabrir(-5 * HORA);
        assert_eq!(
            m.visao()["temporizadores"][0]["contagem"]["restanteMs"],
            MINUTO_MS
        );
    }

    #[test]
    fn alarme_de_uma_vez_toca_na_proxima_vez_da_hora_e_desliga() {
        let mut m = Mundo::novo("2027-01-02 06:59:00");
        m.alarme("07:00", &[]);
        assert_eq!(m.visao()["alarmes"][0]["data"], "2027-01-02");
        assert_eq!(
            m.correr(2 * MINUTO_MS),
            vec![tocou(Tipo::Alarme, "", "07:00")]
        );
        assert_eq!(m.visao()["alarmes"][0]["ligado"], false);
        // Ligar de novo depois da hora vale para amanhã.
        let id = m.visao()["alarmes"][0]["id"].clone();
        m.agir(json!({ "tipo": "ALARME_LIGAR", "id": id, "ligado": true }));
        assert_eq!(m.visao()["alarmes"][0]["data"], "2027-01-03");
    }

    #[test]
    fn alarme_por_dia_da_semana_so_toca_nos_dias() {
        let mut m = Mundo::novo("2027-01-02 23:59:00");
        m.alarme("00:00", &["SUNDAY", "TUESDAY"]);
        assert_eq!(
            m.correr(2 * MINUTO_MS),
            vec![tocou(Tipo::Alarme, "", "00:00")]
        );
        assert!(
            m.correr(23 * HORA + 59 * MINUTO_MS).is_empty(),
            "segunda não"
        );
        assert_eq!(m.correr(24 * HORA).len(), 1);
    }

    #[test]
    fn alarme_perdido_com_o_programa_fechado_ou_suspenso_so_avisa() {
        for fechado in [false, true] {
            let mut m = Mundo::novo("2027-01-02 06:00:00");
            m.alarme("07:00", &["SATURDAY", "SUNDAY"]);
            let eventos = if fechado {
                m.reabrir(2 * HORA)
            } else {
                m.dormir(2 * HORA)
            };
            assert_eq!(eventos, vec![nao_tocou(Tipo::Alarme, "07:00")]);
            assert_eq!(m.visao()["perdidos"][0]["data"], "2027-01-02");
            // Fechar e abrir de novo não repete o aviso, e o de amanhã continua ligado.
            assert!(m.reabrir(MINUTO_MS).is_empty());
            assert_eq!(m.visao()["perdidos"].as_array().unwrap().len(), 1);
            assert_eq!(m.correr(23 * HORA), vec![tocou(Tipo::Alarme, "", "07:00")]);
        }
    }

    #[test]
    fn semanas_fora_dao_um_aviso_por_alarme() {
        let mut m = Mundo::novo("2027-01-02 06:00:00");
        m.alarme("07:00", &["SATURDAY", "SUNDAY", "MONDAY"]);
        m.alarme("08:00", &[]);
        assert_eq!(m.reabrir(20 * DIA_MS).len(), 2);
        assert_eq!(m.visao()["perdidos"].as_array().unwrap().len(), 2);
        assert_eq!(m.visao()["alarmes"][1]["ligado"], false);
    }

    #[test]
    fn aberto_na_hora_certa_ainda_toca() {
        let mut m = Mundo::novo("2027-01-02 06:00:00");
        m.alarme("07:00", &[]);
        assert_eq!(
            m.reabrir(HORA + 20 * SEGUNDO),
            vec![tocou(Tipo::Alarme, "", "07:00")]
        );
    }

    #[test]
    fn hora_do_sistema_que_volta_uns_segundos_nao_toca_duas_vezes() {
        let mut m = Mundo::novo("2027-01-02 06:59:59");
        m.alarme("07:00", &["SATURDAY"]);
        assert_eq!(m.correr(SEGUNDO).len(), 1);
        m.mudar_hora(-3 * SEGUNDO);
        assert!(m.correr(10 * SEGUNDO).is_empty());
    }

    #[test]
    fn hora_adiantada_por_engano_e_corrigida_nao_perde_o_alarme_de_verdade() {
        let mut m = Mundo::novo("2027-01-02 06:59:00");
        m.alarme("07:00", &["SATURDAY", "SUNDAY"]);
        m.mudar_hora(DIA_MS);
        m.correr(2 * MINUTO_MS);
        m.mudar_hora(-DIA_MS - 2 * MINUTO_MS);
        assert_eq!(m.correr(2 * MINUTO_MS).len(), 1);
    }

    #[test]
    fn adiar_toca_cinco_minutos_depois_mesmo_reabrindo() {
        let mut m = Mundo::novo("2027-01-02 06:59:59");
        m.alarme("07:00", &[]);
        m.correr(SEGUNDO);
        let id = m.visao()["tocando"][0]["id"].clone();
        m.agir(json!({ "tipo": "ADIAR", "id": id }));
        assert_eq!(m.visao()["alarmes"][0]["adiadoAte"], "07:05");
        assert!(!m.motor.deve_soar(m.agora, MINUTO_MS));
        assert!(m.reabrir(2 * MINUTO_MS).is_empty());
        assert_eq!(
            m.correr(3 * MINUTO_MS),
            vec![tocou(Tipo::Alarme, "", "07:05")]
        );
    }

    #[test]
    fn o_som_para_sozinho_e_o_aviso_fica() {
        let mut m = Mundo::novo("2027-01-02 06:59:59");
        m.alarme("07:00", &[]);
        m.correr(SEGUNDO);
        assert!(m.motor.deve_soar(m.agora, 5 * MINUTO_MS));
        m.correr(5 * MINUTO_MS);
        assert!(!m.motor.deve_soar(m.agora, 5 * MINUTO_MS));
        assert_eq!(m.visao()["tocando"].as_array().unwrap().len(), 1);
    }

    #[test]
    fn foco_termina_soma_os_minutos_e_oferece_a_pausa() {
        let mut m = Mundo::novo("2027-01-02 10:00:00");
        m.focar(25, Some(5));
        assert_eq!(
            m.correr(25 * MINUTO_MS),
            vec![Evento::FocoTerminou {
                minutos: 25,
                avisos: 0
            }]
        );
        assert_eq!(m.visao()["foco"]["fase"], "FIM_DO_FOCO");
        assert_eq!(m.visao()["dias"]["2027-01-02"], 25 * 60);
        m.agir(json!({ "tipo": "PAUSA_INICIAR" }));
        assert_eq!(m.correr(5 * MINUTO_MS), vec![Evento::PausaTerminou]);
        m.agir(json!({ "tipo": "FOCO_ENCERRAR" }));
        assert!(m.visao()["foco"].is_null());
        assert_eq!(
            m.visao()["dias"]["2027-01-02"],
            25 * 60,
            "a pausa não conta"
        );
        assert!(
            !m.motor.gravar().unwrap().contains("Tarefa fictícia"),
            "o histórico não guarda a tarefa"
        );
    }

    #[test]
    fn encerrar_antes_soma_so_o_que_foi_feito() {
        let mut m = Mundo::novo("2027-01-02 10:00:00");
        m.focar(50, None);
        m.correr(10 * MINUTO_MS);
        m.agir(json!({ "tipo": "FOCO_PAUSAR" }));
        m.correr(30 * MINUTO_MS);
        m.agir(json!({ "tipo": "FOCO_RETOMAR" }));
        m.correr(2 * MINUTO_MS);
        m.agir(json!({ "tipo": "FOCO_ENCERRAR" }));
        assert_eq!(m.visao()["dias"]["2027-01-02"], 12 * 60);
    }

    #[test]
    fn foco_continua_ao_reabrir_e_o_que_acabou_fechado_conta_no_dia_em_que_acabou() {
        let mut m = Mundo::novo("2027-01-02 23:30:00");
        m.focar(25, None);
        assert!(m.reabrir(10 * MINUTO_MS).is_empty());
        assert_eq!(m.visao()["foco"]["contagem"]["restanteMs"], 15 * MINUTO_MS);
        assert!(m.reabrir(8 * HORA).is_empty());
        assert_eq!(m.visao()["foco"]["fase"], "FIM_DO_FOCO");
        assert_eq!(m.visao()["dias"]["2027-01-02"], 25 * 60);
        assert_eq!(m.visao()["hoje"], "2027-01-03");
    }

    #[test]
    fn aviso_so_espera_com_o_foco_rodando_e_sobrevive_ao_fechar() {
        let mut m = Mundo::novo("2027-01-02 10:00:00");
        assert!(!m.motor.guardar_aviso("Tarefa", "Fictícia", m.agora));
        m.focar(25, None);
        assert!(m.motor.guardar_aviso("Tarefa", "Fictícia", m.agora));
        m.agir(json!({ "tipo": "FOCO_PAUSAR" }));
        assert!(!m.motor.guardar_aviso("Tarefa", "Outra", m.agora));
        m.agir(json!({ "tipo": "FOCO_RETOMAR" }));
        m.reabrir(MINUTO_MS);
        assert_eq!(
            m.correr(25 * MINUTO_MS).last(),
            Some(&Evento::FocoTerminou {
                minutos: 25,
                avisos: 1
            })
        );
        assert_eq!(m.visao()["avisos"][0]["hora"], "10:00");
    }

    #[test]
    fn alarme_toca_durante_o_foco() {
        let mut m = Mundo::novo("2027-01-02 06:55:00");
        m.alarme("07:00", &[]);
        m.focar(25, None);
        assert_eq!(
            m.correr(6 * MINUTO_MS),
            vec![tocou(Tipo::Alarme, "", "07:00")]
        );
    }

    #[test]
    fn segunda_janela_nao_troca_a_sessao_em_andamento() {
        let mut m = Mundo::novo("2027-01-02 10:00:00");
        m.focar(25, None);
        let outra =
            serde_json::from_value(json!({ "tipo": "FOCO_INICIAR", "minutos": 50 })).unwrap();
        assert!(m.motor.agir(outra, m.agora).is_err());
        assert_eq!(m.visao()["foco"]["minutos"], 25);
    }

    #[test]
    fn cronometro_marca_voltas_e_continua_ao_reabrir() {
        let mut m = Mundo::novo("2027-01-02 10:00:00");
        m.agir(json!({ "tipo": "CRONOMETRO_INICIAR" }));
        m.correr(10 * SEGUNDO);
        m.agir(json!({ "tipo": "CRONOMETRO_VOLTA" }));
        m.reabrir(5 * SEGUNDO);
        m.agir(json!({ "tipo": "CRONOMETRO_PAUSAR" }));
        m.correr(MINUTO_MS);
        assert_eq!(
            m.visao()["cronometro"],
            json!({ "decorridoMs": 15_000, "rodando": false, "voltas": [10_000] })
        );
        m.agir(json!({ "tipo": "CRONOMETRO_ZERAR" }));
        assert_eq!(m.visao()["cronometro"]["decorridoMs"], 0);
    }

    #[test]
    fn entrada_fora_da_faixa_e_recusada_sem_mudar_nada() {
        let mut m = Mundo::novo("2027-01-02 10:00:00");
        for acao in [
            json!({ "tipo": "FOCO_INICIAR", "minutos": 0 }),
            json!({ "tipo": "TEMPORIZADOR_SALVAR", "id": null, "nome": "", "segundos": 86_401 }),
            json!({ "tipo": "TEMPORIZADOR_SALVAR", "id": null, "nome": "x".repeat(61), "segundos": 60 }),
            json!({ "tipo": "ALARME_SALVAR", "id": null, "nome": "", "hora": "24:00", "dias": [] }),
        ] {
            assert!(
                m.motor
                    .agir(serde_json::from_value(acao).unwrap(), m.agora)
                    .is_err()
            );
        }
        assert_eq!(m.visao()["temporizadores"].as_array().unwrap().len(), 4);
        assert!(m.visao()["alarmes"].as_array().unwrap().is_empty());
        assert!(m.visao()["foco"].is_null());
    }

    #[test]
    fn guardado_ilegivel_e_erro_e_nao_um_relogio_vazio() {
        assert!(Motor::ler("{", as_horas("2027-01-02 10:00:00")).is_err());
    }
}
