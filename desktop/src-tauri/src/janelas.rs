use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use chrono::Utc;
use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};
use uuid::Uuid;

use crate::erro::ErroDesktop;
use crate::painel::LABEL_PAINEL;
use crate::sistema::{EstadoSistema, emitir_visibilidade_janela_principal};
use crate::verificacao::PREFIXO_LABEL_VERIFICACAO;

/// Evento emitido para sincronizar dados entre janelas abertas do Overtraining Desktop.
pub const EVENTO_DADOS_ATUALIZADOS: &str = "overtraining:dados-atualizados";

/// Evento emitido quando uma aba é transferida (reencaixada) para outra janela.
pub const EVENTO_ABA_RECEBIDA: &str = "overtraining:aba-recebida";

/// Identificador fixo da janela principal.
pub const LABEL_JANELA_PRINCIPAL: &str = "main";

const LARGURA_PADRAO_AUXILIAR: u32 = 1120;
const ALTURA_PADRAO_AUXILIAR: u32 = 760;
const LARGURA_MINIMA_JANELA: u32 = 640;
const ALTURA_MINIMA_JANELA: u32 = 480;
const ZOOM_MINIMO: f64 = 0.7;
const ZOOM_MAXIMO: f64 = 1.75;
const TTL_HANDOFF_ABA: Duration = Duration::from_secs(30);
pub const TAMANHO_MAXIMO_ABA_JSON_BYTES: usize = 65_536;

/// Geometria salva de uma janela em coordenadas físicas de tela.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeometriaJanela {
    pub x: i32,
    pub y: i32,
    pub largura: u32,
    pub altura: u32,
}

/// Área útil de um monitor conectado em coordenadas físicas.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AreaMonitor {
    pub x: i32,
    pub y: i32,
    pub largura: u32,
    pub altura: u32,
}

/// Resultado da tentativa de aquisição de lock exclusivo de edição.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoLockEdicao {
    pub adquirido: bool,
    pub janela_dona: String,
}

/// Payload propagado entre janelas quando dados relevantes são atualizados.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PayloadAtualizacaoDados {
    pub escopo: String,
    pub id: Option<String>,
    pub atualizado_em: String,
    pub origem_janela: Option<String>,
}

/// Estado da barra superior customizada (chrome) de uma janela frameless.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EstadoChromeJanela {
    pub label: String,
    pub eh_principal: bool,
    pub maximizada: bool,
    pub tela_cheia: bool,
}

/// Resultado do destaque de uma aba para uma nova janela auxiliar.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoDestacarAba {
    pub label: String,
    pub token: String,
}

/// Payload emitido para a janela de destino quando uma aba é transferida/reencaixada.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PayloadAbaRecebida {
    pub aba_json: String,
    pub indice_destino: Option<usize>,
}

/// Geometria de uma janela candidata a receber uma aba arrastada.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlvoEncaixeJanela {
    pub label: String,
    pub x: i32,
    pub y: i32,
    pub largura: u32,
    pub altura: u32,
    pub eh_principal: bool,
}

struct HandoffAba {
    aba_json: String,
    criado_em: Instant,
}

/// Estado compartilhado de gerenciamento de múltiplas janelas, locks de edição, geometria e handoffs de abas.
#[derive(Default)]
pub struct EstadoJanelas {
    locks: Mutex<HashMap<String, String>>,
    geometrias: Mutex<HashMap<String, GeometriaJanela>>,
    handoffs: Mutex<HashMap<String, HandoffAba>>,
}

impl EstadoJanelas {
    pub fn novo() -> Self {
        Self::default()
    }

    /// Adquire o lock exclusivo de edição para `recurso_id` em nome de `janela_label`.
    /// Garante no máximo uma janela escritora por recurso.
    pub fn adquirir_lock(
        &self,
        recurso_id: &str,
        janela_label: &str,
    ) -> Result<ResultadoLockEdicao, ErroDesktop> {
        let recurso = recurso_id.trim();
        let janela = janela_label.trim();
        if recurso.is_empty() || janela.is_empty() {
            return Err(ErroDesktop::ConfiguracaoInvalida(
                "Identificador de recurso e janela são obrigatórios para o lock de edição."
                    .to_string(),
            ));
        }

        let mut guarda = self.locks.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao sincronizar locks de edição entre janelas.".to_string())
        })?;

        if let Some(dona) = guarda.get(recurso)
            && dona != janela
        {
            return Ok(ResultadoLockEdicao {
                adquirido: false,
                janela_dona: dona.clone(),
            });
        }

        guarda.insert(recurso.to_string(), janela.to_string());
        Ok(ResultadoLockEdicao {
            adquirido: true,
            janela_dona: janela.to_string(),
        })
    }

    /// Libera o lock de edição de `recurso_id` somente se pertencer à janela informada.
    pub fn liberar_lock(&self, recurso_id: &str, janela_label: &str) -> Result<bool, ErroDesktop> {
        let recurso = recurso_id.trim();
        let janela = janela_label.trim();
        if recurso.is_empty() {
            return Ok(false);
        }

        let mut guarda = self.locks.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao sincronizar locks de edição entre janelas.".to_string())
        })?;

        if let Some(dona) = guarda.get(recurso)
            && dona == janela
        {
            guarda.remove(recurso);
            return Ok(true);
        }
        Ok(false)
    }

    /// Libera todos os locks que pertenciam a uma janela destruída ou fechada.
    pub fn liberar_todos_locks_da_janela(&self, janela_label: &str) -> usize {
        let Ok(mut guarda) = self.locks.lock() else {
            return 0;
        };
        let antes = guarda.len();
        guarda.retain(|_, dona| dona != janela_label);
        antes.saturating_sub(guarda.len())
    }

    /// Salva a geometria mais recente de uma janela em memória.
    pub fn salvar_geometria(&self, chave: &str, geom: GeometriaJanela) {
        if let Ok(mut guarda) = self.geometrias.lock() {
            guarda.insert(chave.to_string(), geom);
        }
    }

    /// Recupera a geometria previamente salva para uma chave de janela.
    pub fn obter_geometria(&self, chave: &str) -> Option<GeometriaJanela> {
        self.geometrias
            .lock()
            .ok()
            .and_then(|guarda| guarda.get(chave).copied())
    }

    /// Registra um handoff efêmero de aba em memória sob token UUID v4 opaco, limpando expirados.
    pub fn registrar_handoff_em(
        &self,
        aba_json: String,
        agora: Instant,
    ) -> Result<String, ErroDesktop> {
        let mut guarda = self.handoffs.lock().map_err(|_| {
            ErroDesktop::Interno("Falha ao sincronizar handoffs de abas entre janelas.".to_string())
        })?;

        guarda.retain(|_, item| agora.saturating_duration_since(item.criado_em) < TTL_HANDOFF_ABA);

        let token = Uuid::new_v4().to_string();
        guarda.insert(
            token.clone(),
            HandoffAba {
                aba_json,
                criado_em: agora,
            },
        );
        Ok(token)
    }

    /// Registra um handoff efêmero de aba usando o instante atual.
    pub fn registrar_handoff(&self, aba_json: String) -> Result<String, ErroDesktop> {
        self.registrar_handoff_em(aba_json, Instant::now())
    }

    /// Consome um handoff efêmero de aba uma única vez, respeitando o TTL de 30s.
    pub fn consumir_handoff_em(&self, token: &str, agora: Instant) -> Option<String> {
        let limpo = token.trim();
        if limpo.is_empty() {
            return None;
        }

        let mut guarda = self.handoffs.lock().ok()?;
        guarda.retain(|_, item| agora.saturating_duration_since(item.criado_em) < TTL_HANDOFF_ABA);

        guarda.remove(limpo).map(|item| item.aba_json)
    }

    /// Consome um handoff efêmero de aba usando o instante atual.
    pub fn consumir_handoff(&self, token: &str) -> Option<String> {
        self.consumir_handoff_em(token, Instant::now())
    }

    /// Limpa locks de edição e handoffs pendentes ao encerrar a sessão.
    pub fn limpar_sessao(&self) {
        if let Ok(mut guarda) = self.locks.lock() {
            guarda.clear();
        }
        if let Ok(mut guarda) = self.handoffs.lock() {
            guarda.clear();
        }
    }
}

/// Valida os parâmetros de transferência de uma aba para outra janela.
pub fn validar_transferencia_aba(
    origem_label: &str,
    destino_label: &str,
    aba_json: &str,
) -> Result<String, ErroDesktop> {
    let destino_limpo = destino_label.trim();
    if destino_limpo.is_empty() {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Informe a janela de destino para transferir a aba.".to_string(),
        ));
    }
    if destino_limpo == origem_label {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Não é possível transferir uma aba para a própria janela de origem.".to_string(),
        ));
    }
    if destino_limpo == LABEL_PAINEL {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "O painel não recebe abas.".to_string(),
        ));
    }
    if aba_json.len() > TAMANHO_MAXIMO_ABA_JSON_BYTES {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Os dados da aba excedem o tamanho máximo permitido para transferência.".to_string(),
        ));
    }
    Ok(destino_limpo.to_string())
}

/// Garante que o fator de zoom permaneça estritamente em `0.7..=1.75` (fallback `1.0` para NaN/infinito).
pub fn normalizar_fator_zoom(fator: f64) -> f64 {
    if !fator.is_finite() {
        return 1.0;
    }
    fator.clamp(ZOOM_MINIMO, ZOOM_MAXIMO)
}

/// Valida estritamente uma rota interna do aplicativo.
/// Deve começar com `/`, não conter protocolo externo, `//`, barra invertida ou travessia `..`.
pub fn validar_rota_interna(rota: &str) -> Result<String, ErroDesktop> {
    let limpa = rota.trim();
    if limpa.is_empty() {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "A rota interna da janela não pode estar vazia.".to_string(),
        ));
    }

    if !limpa.starts_with('/') || limpa.starts_with("//") {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "A rota da janela deve ser um caminho interno iniciado por '/'.".to_string(),
        ));
    }

    if limpa.contains('\\') || limpa.contains("://") {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "A rota da janela não pode conter protocolo externo ou barra invertida.".to_string(),
        ));
    }

    if limpa.chars().any(|c| c.is_control()) {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "A rota da janela contém caracteres inválidos.".to_string(),
        ));
    }

    let caminho_sem_query = limpa.split(['?', '#']).next().unwrap_or(limpa);

    for segmento in caminho_sem_query.split('/') {
        if segmento == ".." {
            return Err(ErroDesktop::ConfiguracaoInvalida(
                "A rota da janela não pode conter travessia de diretório ('..').".to_string(),
            ));
        }
    }

    let minusculo = limpa.to_ascii_lowercase();
    if minusculo.contains("javascript:")
        || minusculo.contains("data:")
        || minusculo.contains("file:")
    {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Esquema não permitido na rota da janela.".to_string(),
        ));
    }

    Ok(limpa.to_string())
}

/// Valida o identificador (`label`) de uma janela auxiliar.
pub fn validar_label_janela(label: &str) -> Result<String, ErroDesktop> {
    let limpo = label.trim();
    if limpo.is_empty() || limpo.len() > 64 {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Identificador de janela inválido.".to_string(),
        ));
    }
    if limpo == LABEL_JANELA_PRINCIPAL {
        return Err(ErroDesktop::NaoAutorizado(
            "Não é permitido recriar a janela principal como auxiliar.".to_string(),
        ));
    }
    if limpo == LABEL_PAINEL {
        return Err(ErroDesktop::NaoAutorizado(
            "Identificador reservado ao painel.".to_string(),
        ));
    }
    // A janela com este prefixo fica fora da coordenação de salvamento antes de atualizar.
    if limpo.starts_with(PREFIXO_LABEL_VERIFICACAO) {
        return Err(ErroDesktop::NaoAutorizado(
            "Identificador reservado à verificação humana.".to_string(),
        ));
    }
    if !limpo
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Identificador de janela contém caracteres não permitidos.".to_string(),
        ));
    }
    Ok(limpo.to_string())
}

/// Sanitiza o título da janela para garantir que nunca exponha nomes de alunos ou dados clínicos.
/// Aceita apenas seções conhecidas do aplicativo; qualquer outro texto cai no fallback seguro.
pub fn sanitizar_titulo_janela(titulo: Option<&str>, tipo: Option<&str>) -> String {
    let eh_leitura = matches!(tipo.map(str::trim), Some("leitura"));
    let padrao = match tipo.map(str::trim) {
        Some("leitura") => "Overtraining — Somente leitura",
        Some("auxiliar") => "Overtraining — Janela auxiliar",
        _ => "Overtraining",
    };

    let Some(bruto) = titulo.map(str::trim).filter(|t| !t.is_empty()) else {
        return padrao.to_string();
    };

    let sem_sufixo = bruto
        .strip_suffix("(Somente leitura)")
        .unwrap_or(bruto)
        .trim();

    let sem_prefixo = sem_sufixo
        .strip_prefix("Overtraining")
        .map(|resto| {
            resto
                .trim_start_matches(|c: char| c.is_whitespace() || c == '-' || c == '—' || c == ':')
        })
        .unwrap_or(sem_sufixo);

    let normalizado = remover_acentos_basicos(sem_prefixo).to_ascii_lowercase();

    let conhecido = match normalizado.as_str() {
        "inicio" => Some("Overtraining — Início"),
        "alunos" => Some("Overtraining — Alunos"),
        "ficha" => Some("Overtraining — Ficha"),
        "treino" => Some("Overtraining — Treino"),
        "dieta" => Some("Overtraining — Dieta"),
        "mobilidade" => Some("Overtraining — Mobilidade"),
        "agenda" => Some("Overtraining — Agenda"),
        "biblioteca" => Some("Overtraining — Biblioteca"),
        "planejamento" => Some("Overtraining — Planejamento"),
        "financeiro" => Some("Overtraining — Financeiro"),
        "configuracoes" => Some("Overtraining — Configurações"),
        "janela auxiliar" => Some("Overtraining — Janela auxiliar"),
        "somente leitura" => Some("Overtraining — Somente leitura"),
        _ => None,
    };

    match conhecido {
        Some(base) if eh_leitura && !base.contains("Somente leitura") => {
            format!("{base} (Somente leitura)")
        }
        Some(base) => base.to_string(),
        None => padrao.to_string(),
    }
}

fn remover_acentos_basicos(texto: &str) -> String {
    texto
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'â' | 'ã' | 'Á' | 'À' | 'Â' | 'Ã' => 'a',
            'é' | 'è' | 'ê' | 'É' | 'È' | 'Ê' => 'e',
            'í' | 'ì' | 'î' | 'Í' | 'Ì' | 'Î' => 'i',
            'ó' | 'ò' | 'ô' | 'õ' | 'Ó' | 'Ò' | 'Ô' | 'Õ' => 'o',
            'ú' | 'ù' | 'û' | 'Ú' | 'Ù' | 'Û' => 'u',
            'ç' | 'Ç' => 'c',
            outro => outro,
        })
        .collect()
}

/// Garante que uma geometria salva permaneça dentro da área visível de um monitor ativo.
/// Se o monitor anterior foi desconectado, reposiciona a janela dentro do monitor principal ativo.
pub fn ajustar_geometria_aos_monitores(
    geom: GeometriaJanela,
    monitores: &[AreaMonitor],
) -> GeometriaJanela {
    ajustar_geometria_com_minimos(
        geom,
        monitores,
        (LARGURA_MINIMA_JANELA, ALTURA_MINIMA_JANELA),
    )
}

/// A mesma conta com o tamanho mínimo de quem chama: a barra do painel é bem menor que uma janela.
pub fn ajustar_geometria_com_minimos(
    geom: GeometriaJanela,
    monitores: &[AreaMonitor],
    (largura_minima, altura_minima): (u32, u32),
) -> GeometriaJanela {
    let largura_base = geom.largura.max(largura_minima);
    let altura_base = geom.altura.max(altura_minima);

    let Some(principal) = monitores.first().copied() else {
        return GeometriaJanela {
            x: geom.x.max(0),
            y: geom.y.max(0),
            largura: largura_base,
            altura: altura_base,
        };
    };

    // Procura um monitor ativo que contenha uma parcela utilizável da janela (incluindo barra de título).
    let monitor_destino = monitores
        .iter()
        .copied()
        .find(|monitor| janela_visivel_no_monitor(geom, *monitor))
        .unwrap_or(principal);

    let largura = largura_base
        .min(monitor_destino.largura.max(largura_minima))
        .min(monitor_destino.largura);
    let altura = altura_base
        .min(monitor_destino.altura.max(altura_minima))
        .min(monitor_destino.altura);

    let largura_efetiva = largura.max(1);
    let altura_efetiva = altura.max(1);

    let max_x = monitor_destino
        .x
        .saturating_add(monitor_destino.largura.saturating_sub(largura_efetiva) as i32);
    let max_y = monitor_destino
        .y
        .saturating_add(monitor_destino.altura.saturating_sub(altura_efetiva) as i32);

    let x = if janela_visivel_no_monitor(geom, monitor_destino) {
        geom.x
            .clamp(monitor_destino.x, max_x.max(monitor_destino.x))
    } else {
        // Centraliza no monitor ativo de fallback.
        monitor_destino
            .x
            .saturating_add((monitor_destino.largura.saturating_sub(largura_efetiva) / 2) as i32)
    };

    let y = if janela_visivel_no_monitor(geom, monitor_destino) {
        geom.y
            .clamp(monitor_destino.y, max_y.max(monitor_destino.y))
    } else {
        monitor_destino
            .y
            .saturating_add((monitor_destino.altura.saturating_sub(altura_efetiva) / 2) as i32)
    };

    GeometriaJanela {
        x,
        y,
        largura: largura_efetiva,
        altura: altura_efetiva,
    }
}

fn janela_visivel_no_monitor(geom: GeometriaJanela, monitor: AreaMonitor) -> bool {
    let mon_x1 = monitor.x as i64;
    let mon_y1 = monitor.y as i64;
    let mon_x2 = mon_x1 + monitor.largura as i64;
    let mon_y2 = mon_y1 + monitor.altura as i64;

    let jan_x1 = geom.x as i64;
    let jan_y1 = geom.y as i64;
    let jan_x2 = jan_x1 + geom.largura as i64;
    let jan_y2 = jan_y1 + geom.altura as i64;

    let sobreposicao_x = (jan_x2.min(mon_x2) - jan_x1.max(mon_x1)).max(0);
    let sobreposicao_y = (jan_y2.min(mon_y2) - jan_y1.max(mon_y1)).max(0);

    // Exige pelo menos 120x60 px visíveis e barra de título dentro do eixo vertical do monitor.
    sobreposicao_x >= 120
        && sobreposicao_y >= i64::from(geom.altura.min(60))
        && jan_y1 >= mon_y1
        && jan_y1 < mon_y2 - 32
}

pub(crate) fn coletar_monitores_ativos(app: &AppHandle) -> Vec<AreaMonitor> {
    let Ok(monitores) = app.available_monitors() else {
        return Vec::new();
    };
    monitores
        .into_iter()
        .map(|monitor| {
            let pos = monitor.position();
            let tam = monitor.size();
            AreaMonitor {
                x: pos.x,
                y: pos.y,
                largura: tam.width,
                altura: tam.height,
            }
        })
        .collect()
}

// ---- Comandos Tauri ----

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn abrir_janela_auxiliar(
    app: AppHandle,
    estado: State<'_, EstadoJanelas>,
    label: String,
    rota: String,
    titulo: Option<String>,
    tipo: Option<String>,
    recurso_id_opaco: Option<String>,
    largura: Option<u32>,
    altura: Option<u32>,
) -> Result<(), ErroDesktop> {
    let label_validado = validar_label_janela(&label)?;
    let rota_validada = validar_rota_interna(&rota)?;
    let titulo_seguro = sanitizar_titulo_janela(titulo.as_deref(), tipo.as_deref());

    // Se a janela já existir, apenas restaura e foca.
    if let Some(existente) = app.get_webview_window(&label_validado) {
        let _ = existente.unminimize();
        let _ = existente.show();
        let _ = existente.set_focus();
        return Ok(());
    }

    let chave_geom = recurso_id_opaco
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(&label_validado)
        .to_string();

    let largura_desejada = largura.unwrap_or(LARGURA_PADRAO_AUXILIAR);
    let altura_desejada = altura.unwrap_or(ALTURA_PADRAO_AUXILIAR);

    let monitores = coletar_monitores_ativos(&app);
    let geometria_salva = estado.obter_geometria(&chave_geom);
    let geometria_ajustada =
        geometria_salva.map(|g| ajustar_geometria_aos_monitores(g, &monitores));

    // Em SPA (Expo output: "single"), o asset server do Tauri não faz fallback automático de
    // subrotas para index.html. Abrimos index.html (200 OK garantido) e definimos a rota inicial
    // via history.replaceState antes do bundle do Expo Router inicializar.
    let rota_json = serde_json::to_string(&rota_validada).unwrap_or_else(|_| "\"/\"".to_string());
    let script_rota_inicial = format!(
        "try {{ if (window.location.pathname === '/' || window.location.pathname === '/index.html') {{ window.history.replaceState(null, '', {rota_json}); }} }} catch (_) {{}}"
    );
    let url_interna = WebviewUrl::App("index.html".into());
    let mut construtor = WebviewWindowBuilder::new(&app, &label_validado, url_interna)
        .title(&titulo_seguro)
        .min_inner_size(LARGURA_MINIMA_JANELA as f64, ALTURA_MINIMA_JANELA as f64)
        .background_color(tauri::window::Color(10, 10, 10, 255))
        .initialization_script(&script_rota_inicial)
        .resizable(true)
        .decorations(false)
        .visible(true);

    if let Some(geom) = geometria_ajustada {
        construtor = construtor.inner_size(geom.largura as f64, geom.altura as f64);
    } else {
        construtor = construtor
            .inner_size(largura_desejada as f64, altura_desejada as f64)
            .center();
    }

    let nova_janela = construtor.build().map_err(|_| {
        ErroDesktop::Interno("Não foi possível abrir a janela auxiliar.".to_string())
    })?;

    if let Some(geom) = geometria_ajustada {
        let _ = nova_janela.set_position(PhysicalPosition::new(geom.x, geom.y));
        let _ = nova_janela.set_size(PhysicalSize::new(geom.largura, geom.altura));
    }

    let app_clone = app.clone();
    let label_clone = label_validado.clone();
    let chave_geom_clone = chave_geom.clone();
    let janela_clone = nova_janela.clone();

    nova_janela.on_window_event(move |evento| match evento {
        WindowEvent::Moved(_) | WindowEvent::Resized(_) => {
            if let (Ok(pos), Ok(tam)) = (janela_clone.outer_position(), janela_clone.outer_size()) {
                let estado_janelas = app_clone.state::<EstadoJanelas>();
                estado_janelas.salvar_geometria(
                    &chave_geom_clone,
                    GeometriaJanela {
                        x: pos.x,
                        y: pos.y,
                        largura: tam.width,
                        altura: tam.height,
                    },
                );
            }
        }
        WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed => {
            let estado_janelas = app_clone.state::<EstadoJanelas>();
            estado_janelas.liberar_todos_locks_da_janela(&label_clone);
        }
        _ => {}
    });

    Ok(())
}

#[tauri::command]
pub fn focar_janela(app: AppHandle, label: String) -> Result<(), ErroDesktop> {
    let limpo = label.trim();
    if limpo.is_empty() {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Informe o identificador da janela para focar.".to_string(),
        ));
    }

    if let Some(janela) = app.get_webview_window(limpo) {
        let _ = janela.unminimize();
        let _ = janela.show();
        janela.set_focus().map_err(|_| {
            ErroDesktop::Interno("Não foi possível focar a janela solicitada.".to_string())
        })?;
    }
    Ok(())
}

#[tauri::command]
pub fn fechar_janela_atual(
    window: WebviewWindow,
    estado: State<'_, EstadoJanelas>,
) -> Result<(), ErroDesktop> {
    let label = window.label().to_string();
    if label == LABEL_JANELA_PRINCIPAL {
        return Err(ErroDesktop::NaoAutorizado(
            "A janela principal não pode ser fechada por este comando.".to_string(),
        ));
    }

    estado.liberar_todos_locks_da_janela(&label);
    window
        .close()
        .map_err(|_| ErroDesktop::Interno("Não foi possível fechar a janela auxiliar.".to_string()))
}

#[tauri::command]
pub fn adquirir_lock_edicao(
    window: WebviewWindow,
    estado: State<'_, EstadoJanelas>,
    recurso_id: String,
    janela_label: Option<String>,
) -> Result<ResultadoLockEdicao, ErroDesktop> {
    let _ = janela_label;
    estado.adquirir_lock(&recurso_id, window.label())
}

#[tauri::command]
pub fn liberar_lock_edicao(
    window: WebviewWindow,
    estado: State<'_, EstadoJanelas>,
    recurso_id: String,
    janela_label: Option<String>,
) -> Result<(), ErroDesktop> {
    let _ = janela_label;
    let _ = estado.liberar_lock(&recurso_id, window.label())?;
    Ok(())
}

#[tauri::command]
pub fn propagar_atualizacao_dados(
    app: AppHandle,
    window: WebviewWindow,
    escopo: String,
    id: Option<String>,
    atualizado_em: Option<String>,
    origem_label: Option<String>,
) -> Result<(), ErroDesktop> {
    let _ = origem_label;
    let escopo_limpo = escopo.trim();
    if escopo_limpo.is_empty() {
        return Err(ErroDesktop::ConfiguracaoInvalida(
            "Escopo de atualização de dados é obrigatório.".to_string(),
        ));
    }

    let origem = window.label().to_string();

    let payload = PayloadAtualizacaoDados {
        escopo: escopo_limpo.to_string(),
        id,
        atualizado_em: atualizado_em.unwrap_or_else(|| Utc::now().to_rfc3339()),
        origem_janela: Some(origem.clone()),
    };

    for (label_destino, _) in app.webview_windows() {
        if label_destino != origem {
            let _ = app.emit_to(&label_destino, EVENTO_DADOS_ATUALIZADOS, &payload);
        }
    }

    Ok(())
}

#[tauri::command]
pub fn janela_iniciar_arraste(janela: WebviewWindow) -> Result<(), ErroDesktop> {
    janela.start_dragging().map_err(|_| {
        ErroDesktop::Interno("Não foi possível iniciar o arraste da janela.".to_string())
    })
}

#[tauri::command]
pub fn janela_alternar_maximizar(janela: WebviewWindow) -> Result<bool, ErroDesktop> {
    let maximizada = janela.is_maximized().unwrap_or(false);
    if maximizada {
        janela.unmaximize().map_err(|_| {
            ErroDesktop::Interno("Não foi possível restaurar a janela.".to_string())
        })?;
        Ok(false)
    } else {
        janela.maximize().map_err(|_| {
            ErroDesktop::Interno("Não foi possível maximizar a janela.".to_string())
        })?;
        Ok(true)
    }
}

#[tauri::command]
pub fn janela_minimizar(janela: WebviewWindow) -> Result<(), ErroDesktop> {
    janela
        .minimize()
        .map_err(|_| ErroDesktop::Interno("Não foi possível minimizar a janela.".to_string()))
}

#[tauri::command]
pub fn janela_fechar(app: AppHandle, janela: WebviewWindow) -> Result<(), ErroDesktop> {
    let label = janela.label().to_string();
    if label == LABEL_JANELA_PRINCIPAL
        && app
            .try_state::<EstadoSistema>()
            .is_some_and(|estado| estado.deve_ocultar_ao_fechar())
    {
        janela
            .hide()
            .map_err(|_| ErroDesktop::Interno("Não foi possível ocultar a janela.".to_string()))?;
        emitir_visibilidade_janela_principal(&app, false);
        return Ok(());
    }

    if label != LABEL_JANELA_PRINCIPAL
        && let Some(estado_janelas) = app.try_state::<EstadoJanelas>()
    {
        estado_janelas.liberar_todos_locks_da_janela(&label);
    }

    janela
        .close()
        .map_err(|_| ErroDesktop::Interno("Não foi possível fechar a janela.".to_string()))
}

#[tauri::command]
pub fn janela_definir_zoom(janela: WebviewWindow, fator: f64) -> Result<f64, ErroDesktop> {
    let fator_seguro = normalizar_fator_zoom(fator);
    janela.set_zoom(fator_seguro).map_err(|_| {
        ErroDesktop::Interno("Não foi possível ajustar o zoom da janela.".to_string())
    })?;
    Ok(fator_seguro)
}

#[tauri::command]
pub fn janela_alternar_tela_cheia(janela: WebviewWindow) -> Result<bool, ErroDesktop> {
    let em_tela_cheia = janela.is_fullscreen().unwrap_or(false);
    let novo_estado = !em_tela_cheia;
    janela.set_fullscreen(novo_estado).map_err(|_| {
        ErroDesktop::Interno("Não foi possível alternar o modo de tela cheia.".to_string())
    })?;
    Ok(novo_estado)
}

#[tauri::command]
pub fn janela_estado_chrome(janela: WebviewWindow) -> Result<EstadoChromeJanela, ErroDesktop> {
    let label = janela.label().to_string();
    let maximizada = janela.is_maximized().unwrap_or(false);
    let tela_cheia = janela.is_fullscreen().unwrap_or(false);
    Ok(EstadoChromeJanela {
        eh_principal: label == LABEL_JANELA_PRINCIPAL,
        label,
        maximizada,
        tela_cheia,
    })
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn aba_destacar_para_janela(
    app: AppHandle,
    estado: State<'_, EstadoJanelas>,
    aba_json: String,
    rota: String,
    titulo: Option<String>,
    x: Option<i32>,
    y: Option<i32>,
    largura: Option<u32>,
    altura: Option<u32>,
) -> Result<ResultadoDestacarAba, ErroDesktop> {
    let rota_validada = validar_rota_interna(&rota)?;
    let titulo_seguro = sanitizar_titulo_janela(titulo.as_deref(), Some("auxiliar"));

    let token = estado.registrar_handoff(aba_json)?;
    let sufixo = &Uuid::new_v4().simple().to_string()[..8];
    let label = format!("ovt-aux-{sufixo}");

    let largura_desejada = largura.unwrap_or(LARGURA_PADRAO_AUXILIAR);
    let altura_desejada = altura.unwrap_or(ALTURA_PADRAO_AUXILIAR);
    let monitores = coletar_monitores_ativos(&app);

    let geometria_ajustada = match (x, y) {
        (Some(pos_x), Some(pos_y)) => Some(ajustar_geometria_aos_monitores(
            GeometriaJanela {
                x: pos_x,
                y: pos_y,
                largura: largura_desejada,
                altura: altura_desejada,
            },
            &monitores,
        )),
        _ => None,
    };

    let token_json = serde_json::to_string(&token).unwrap_or_else(|_| "\"\"".to_string());
    let rota_json = serde_json::to_string(&rota_validada).unwrap_or_else(|_| "\"/\"".to_string());
    let script_inicial = format!(
        "try {{ window.__OVT_HANDOFF_TOKEN__ = {token_json}; if (window.location.pathname === '/' || window.location.pathname === '/index.html') {{ window.history.replaceState(null, '', {rota_json}); }} }} catch (_) {{}}"
    );

    let url_interna = WebviewUrl::App("index.html".into());
    let mut construtor = WebviewWindowBuilder::new(&app, &label, url_interna)
        .title(&titulo_seguro)
        .min_inner_size(LARGURA_MINIMA_JANELA as f64, ALTURA_MINIMA_JANELA as f64)
        .background_color(tauri::window::Color(10, 10, 10, 255))
        .initialization_script(&script_inicial)
        .resizable(true)
        .decorations(false)
        .visible(true);

    if let Some(geom) = geometria_ajustada {
        construtor = construtor.inner_size(geom.largura as f64, geom.altura as f64);
    } else {
        construtor = construtor
            .inner_size(largura_desejada as f64, altura_desejada as f64)
            .center();
    }

    let nova_janela = construtor.build().map_err(|_| {
        let _ = estado.consumir_handoff(&token);
        ErroDesktop::Interno("Não foi possível destacar a aba em uma nova janela.".to_string())
    })?;

    if let Some(geom) = geometria_ajustada {
        let _ = nova_janela.set_position(PhysicalPosition::new(geom.x, geom.y));
        let _ = nova_janela.set_size(PhysicalSize::new(geom.largura, geom.altura));
    }

    let app_clone = app.clone();
    let label_clone = label.clone();
    nova_janela.on_window_event(move |evento| {
        if matches!(
            evento,
            WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed
        ) {
            let estado_janelas = app_clone.state::<EstadoJanelas>();
            estado_janelas.liberar_todos_locks_da_janela(&label_clone);
        }
    });

    Ok(ResultadoDestacarAba { label, token })
}

#[tauri::command]
pub fn aba_consumir_handoff(estado: State<'_, EstadoJanelas>, token: String) -> Option<String> {
    estado.consumir_handoff(&token)
}

#[tauri::command]
pub fn aba_transferir_para_janela(
    app: AppHandle,
    janela_origem: WebviewWindow,
    janela_destino: String,
    aba_json: String,
    indice_destino: Option<usize>,
    fechar_origem_se_ultima: bool,
) -> Result<bool, ErroDesktop> {
    let destino_limpo =
        validar_transferencia_aba(janela_origem.label(), &janela_destino, &aba_json)?;

    let Some(alvo) = app.get_webview_window(&destino_limpo) else {
        return Ok(false);
    };

    let payload = PayloadAbaRecebida {
        aba_json,
        indice_destino,
    };

    app.emit_to(&destino_limpo, EVENTO_ABA_RECEBIDA, &payload)
        .map_err(|_| {
            ErroDesktop::Interno(
                "Não foi possível transferir a aba para a janela de destino.".to_string(),
            )
        })?;

    let _ = alvo.unminimize();
    let _ = alvo.show();
    let _ = alvo.set_focus();

    if fechar_origem_se_ultima && janela_origem.label() != LABEL_JANELA_PRINCIPAL {
        let label_origem = janela_origem.label().to_string();
        if let Some(estado_janelas) = app.try_state::<EstadoJanelas>() {
            estado_janelas.liberar_todos_locks_da_janela(&label_origem);
        }
        let _ = janela_origem.close();
    }

    Ok(true)
}

#[tauri::command]
pub fn janelas_listar_alvos_encaixe(
    app: AppHandle,
    janela_atual: WebviewWindow,
) -> Vec<AlvoEncaixeJanela> {
    let label_atual = janela_atual.label();
    let mut alvos = Vec::new();

    for (label, janela) in app.webview_windows() {
        if label == label_atual || label == LABEL_PAINEL {
            continue;
        }
        if !janela.is_visible().unwrap_or(false) || janela.is_minimized().unwrap_or(false) {
            continue;
        }
        if let (Ok(pos), Ok(tam)) = (janela.outer_position(), janela.outer_size()) {
            alvos.push(AlvoEncaixeJanela {
                eh_principal: label == LABEL_JANELA_PRINCIPAL,
                label,
                x: pos.x,
                y: pos.y,
                largura: tam.width,
                altura: tam.height,
            });
        }
    }

    alvos
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn janela_auxiliar_nao_usa_o_prefixo_da_verificacao() {
        assert!(validar_label_janela(" verificacao-1 ").is_err());
        assert!(validar_label_janela("painel").is_err());
        assert!(validar_label_janela("ovt-aux-1").is_ok());
    }

    #[test]
    fn lock_exclusivo_permite_apenas_uma_janela_escritora_e_libera_ao_fechar() {
        let estado = EstadoJanelas::novo();

        let res_a = estado
            .adquirir_lock("rascunho-treino-1", "ovt-aux-a")
            .expect("janela A deve adquirir o lock");
        assert!(res_a.adquirido);
        assert_eq!(res_a.janela_dona, "ovt-aux-a");

        // Reaquisição pela própria janela A continua válida.
        let res_a_novamente = estado
            .adquirir_lock("rascunho-treino-1", "ovt-aux-a")
            .expect("janela A deve manter o lock");
        assert!(res_a_novamente.adquirido);

        // Janela B é recusada e recebe quem detém o lock.
        let res_b = estado
            .adquirir_lock("rascunho-treino-1", "ovt-aux-b")
            .expect("consulta de lock pela janela B deve funcionar");
        assert!(!res_b.adquirido);
        assert_eq!(res_b.janela_dona, "ovt-aux-a");

        // Janela B não pode liberar o lock de A.
        assert!(
            !estado
                .liberar_lock("rascunho-treino-1", "ovt-aux-b")
                .unwrap()
        );

        // Ao fechar a janela A, todos os locks dela são liberados automaticamente.
        let liberados = estado.liberar_todos_locks_da_janela("ovt-aux-a");
        assert_eq!(liberados, 1);

        // Agora janela B consegue adquirir o lock.
        let res_b_pos_fechamento = estado
            .adquirir_lock("rascunho-treino-1", "ovt-aux-b")
            .expect("janela B deve adquirir o lock após fechamento de A");
        assert!(res_b_pos_fechamento.adquirido);
        assert_eq!(res_b_pos_fechamento.janela_dona, "ovt-aux-b");
    }

    #[test]
    fn ajusta_geometria_quando_monitor_secundario_foi_desconectado() {
        let monitor_principal = AreaMonitor {
            x: 0,
            y: 0,
            largura: 1920,
            altura: 1080,
        };

        // Janela estava salva em um segundo monitor à direita (x = 2100), agora desconectado.
        let geom_monitor_desconectado = GeometriaJanela {
            x: 2100,
            y: 120,
            largura: 1200,
            altura: 800,
        };

        let ajustada =
            ajustar_geometria_aos_monitores(geom_monitor_desconectado, &[monitor_principal]);

        assert!(ajustada.x >= monitor_principal.x);
        assert!(ajustada.y >= monitor_principal.y);
        assert!(
            ajustada.x + ajustada.largura as i32
                <= monitor_principal.x + monitor_principal.largura as i32
        );
        assert!(
            ajustada.y + ajustada.altura as i32
                <= monitor_principal.y + monitor_principal.altura as i32
        );
    }

    #[test]
    fn preserva_geometria_quando_monitor_secundario_continua_ativo() {
        let monitores = [
            AreaMonitor {
                x: 0,
                y: 0,
                largura: 1920,
                altura: 1080,
            },
            AreaMonitor {
                x: 1920,
                y: 0,
                largura: 1920,
                altura: 1080,
            },
        ];

        let geom = GeometriaJanela {
            x: 2050,
            y: 100,
            largura: 1100,
            altura: 760,
        };

        let ajustada = ajustar_geometria_aos_monitores(geom, &monitores);
        assert_eq!(ajustada, geom);
    }

    #[test]
    fn valida_rotas_internas_estritamente() {
        assert_eq!(
            validar_rota_interna("/treinador/alunos").unwrap(),
            "/treinador/alunos"
        );
        assert_eq!(
            validar_rota_interna("/treinador/treinos/editor?aba=series").unwrap(),
            "/treinador/treinos/editor?aba=series"
        );

        assert!(validar_rota_interna("https://evil.com").is_err());
        assert!(validar_rota_interna("//evil.com/phishing").is_err());
        assert!(validar_rota_interna("/../segredo").is_err());
        assert!(validar_rota_interna("/treinador/../admin").is_err());
        assert!(validar_rota_interna("javascript:alert(1)").is_err());
        assert!(validar_rota_interna("/caminho\\windows").is_err());
        assert!(validar_rota_interna("").is_err());
    }

    #[test]
    fn sanitiza_titulo_sem_expor_dados_clinicos() {
        assert_eq!(
            sanitizar_titulo_janela(Some("Treino"), Some("auxiliar")),
            "Overtraining — Treino"
        );
        assert_eq!(
            sanitizar_titulo_janela(Some("Overtraining — Dieta"), Some("leitura")),
            "Overtraining — Dieta (Somente leitura)"
        );
        assert_eq!(
            sanitizar_titulo_janela(Some("Ficha de João Silva - 82kg"), Some("auxiliar")),
            "Overtraining — Janela auxiliar"
        );
        assert_eq!(
            sanitizar_titulo_janela(Some("Protocolo confidencial"), None),
            "Overtraining"
        );
    }

    #[test]
    fn handoff_aba_single_use_e_expiracao_ttl() {
        let estado = EstadoJanelas::novo();
        let inicio = Instant::now();

        let token = estado
            .registrar_handoff_em(
                r#"{"id":"aba-1","rota":"/treinador/alunos"}"#.to_string(),
                inicio,
            )
            .expect("registro do handoff deve funcionar");

        // Primeiro consumo dentro do TTL retorna o JSON da aba.
        let consumido = estado.consumir_handoff_em(&token, inicio + Duration::from_secs(5));
        assert_eq!(
            consumido.as_deref(),
            Some(r#"{"id":"aba-1","rota":"/treinador/alunos"}"#)
        );

        // Segundo consumo com o mesmo token deve falhar (single-use).
        assert!(
            estado
                .consumir_handoff_em(&token, inicio + Duration::from_secs(6))
                .is_none()
        );

        // Token expirado após TTL de 30s deve ser descartado automaticamente.
        let token_expirado = estado
            .registrar_handoff_em(
                r#"{"id":"aba-2","rota":"/treinador/agenda"}"#.to_string(),
                inicio,
            )
            .expect("segundo registro deve funcionar");
        assert!(
            estado
                .consumir_handoff_em(&token_expirado, inicio + Duration::from_secs(30))
                .is_none()
        );
    }

    #[test]
    fn normalizar_fator_zoom_respeita_limites() {
        assert!((normalizar_fator_zoom(0.2) - 0.7).abs() < f64::EPSILON);
        assert!((normalizar_fator_zoom(0.7) - 0.7).abs() < f64::EPSILON);
        assert!((normalizar_fator_zoom(1.0) - 1.0).abs() < f64::EPSILON);
        assert!((normalizar_fator_zoom(1.25) - 1.25).abs() < f64::EPSILON);
        assert!((normalizar_fator_zoom(1.75) - 1.75).abs() < f64::EPSILON);
        assert!((normalizar_fator_zoom(3.5) - 1.75).abs() < f64::EPSILON);
        assert!((normalizar_fator_zoom(f64::NAN) - 1.0).abs() < f64::EPSILON);
        assert!((normalizar_fator_zoom(f64::INFINITY) - 1.0).abs() < f64::EPSILON);
        assert!((normalizar_fator_zoom(f64::NEG_INFINITY) - 1.0).abs() < f64::EPSILON);
    }

    #[test]
    fn limpar_sessao_remove_locks_e_handoffs() {
        let estado = EstadoJanelas::novo();
        estado
            .adquirir_lock("recurso-1", "ovt-aux-1")
            .expect("deve adquirir lock");
        let token = estado
            .registrar_handoff(r#"{"id":"aba-1"}"#.to_string())
            .expect("deve registrar handoff");

        estado.limpar_sessao();

        assert!(estado.consumir_handoff(&token).is_none());
        let novo = estado
            .adquirir_lock("recurso-1", "ovt-aux-2")
            .expect("lock deve estar livre após limpar_sessao");
        assert!(novo.adquirido);
        assert_eq!(novo.janela_dona, "ovt-aux-2");
    }

    #[test]
    fn validar_transferencia_aba_rejeita_propria_janela_e_payload_grande() {
        assert_eq!(
            validar_transferencia_aba("main", "ovt-aux-1", r#"{"id":"aba-1"}"#).unwrap(),
            "ovt-aux-1"
        );
        assert!(validar_transferencia_aba("main", "main", r#"{"id":"aba-1"}"#).is_err());
        assert!(validar_transferencia_aba("main", "   ", r#"{"id":"aba-1"}"#).is_err());

        let limite = "x".repeat(TAMANHO_MAXIMO_ABA_JSON_BYTES);
        assert!(validar_transferencia_aba("main", "ovt-aux-1", &limite).is_ok());

        let excedente = "x".repeat(TAMANHO_MAXIMO_ABA_JSON_BYTES + 1);
        assert!(validar_transferencia_aba("main", "ovt-aux-1", &excedente).is_err());
    }
}
