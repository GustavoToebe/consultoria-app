use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_updater::UpdaterExt;
use url::Url;

use crate::banco::EstadoBanco;
use crate::config::{AmbienteDesktop, ConfigDesktop};
use crate::erro::ErroDesktop;

/// Evento emitido para todas as janelas antes de baixar/aplicar uma atualização.
pub const EVENTO_ATUALIZACAO_EM_ANDAMENTO: &str = "overtraining:atualizacao-em-andamento";

const BASE_DOWNLOADS_DESKTOP: &str = "https://overtraining.app/downloads/desktop";

/// Canais suportados de atualização assinada do aplicativo desktop.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CanalAtualizacao {
    Estavel,
    Piloto,
}

impl CanalAtualizacao {
    pub fn de_str(valor: &str) -> Result<Self, ErroDesktop> {
        match valor.trim().to_ascii_lowercase().as_str() {
            "estavel" | "estável" | "stable" => Ok(Self::Estavel),
            "piloto" | "beta" => Ok(Self::Piloto),
            _ => Err(ErroDesktop::ConfiguracaoInvalida(
                "Canal de atualização inválido. Use 'estavel' ou 'piloto'.".to_string(),
            )),
        }
    }

    pub fn como_str(self) -> &'static str {
        match self {
            Self::Estavel => "estavel",
            Self::Piloto => "piloto",
        }
    }

    pub fn padrao_para_ambiente(ambiente: AmbienteDesktop) -> Self {
        match ambiente {
            AmbienteDesktop::Piloto => Self::Piloto,
            AmbienteDesktop::Producao | AmbienteDesktop::Dev => Self::Estavel,
        }
    }
}

/// Resultado da verificação de atualização disponível.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoVerificarAtualizacao {
    pub disponivel: bool,
    pub versao_atual: String,
    pub nova_versao: Option<String>,
    /// Campo espelho para compatibilidade direta com `TelaSobreEDiagnostico`.
    pub versao: Option<String>,
    pub notas: Option<String>,
    pub canal: String,
    pub mensagem: Option<String>,
}

/// Resultado da aplicação de atualização assinada.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoAplicarAtualizacao {
    pub aplicada: bool,
    pub backup_criado: bool,
    pub versao_instalada: Option<String>,
    pub canal: String,
    pub mensagem: String,
}

/// Retorna a URL oficial do manifesto `latest.json` para o canal informado (`estavel` ou `piloto`).
pub fn url_manifesto_canal(canal: &str) -> Result<String, ErroDesktop> {
    let canal_validado = CanalAtualizacao::de_str(canal)?;
    Ok(format!(
        "{BASE_DOWNLOADS_DESKTOP}/{}/latest.json",
        canal_validado.como_str()
    ))
}

fn resolver_canal(
    canal: Option<&str>,
    ambiente: AmbienteDesktop,
) -> Result<CanalAtualizacao, ErroDesktop> {
    match canal.map(str::trim).filter(|c| !c.is_empty()) {
        Some(valor) => CanalAtualizacao::de_str(valor),
        None => Ok(CanalAtualizacao::padrao_para_ambiente(ambiente)),
    }
}

fn construir_url_endpoint(canal: CanalAtualizacao) -> Result<Url, ErroDesktop> {
    let url_str = url_manifesto_canal(canal.como_str())?;
    Url::parse(&url_str).map_err(|_| {
        ErroDesktop::ConfiguracaoInvalida("URL do manifesto de atualização inválida.".to_string())
    })
}

// ---- Comandos Tauri ----

#[tauri::command]
pub async fn atualizacao_verificar(
    app: AppHandle,
    config: State<'_, ConfigDesktop>,
    canal: Option<String>,
) -> Result<ResultadoVerificarAtualizacao, ErroDesktop> {
    let canal_efetivo = resolver_canal(canal.as_deref(), config.ambiente)?;
    let versao_atual = env!("CARGO_PKG_VERSION").to_string();
    let endpoint = construir_url_endpoint(canal_efetivo)?;

    // Em desenvolvimento local não falha caso não exista manifesto/chave pública configurada.
    if cfg!(debug_assertions) || config.ambiente.eh_dev() {
        return Ok(ResultadoVerificarAtualizacao {
            disponivel: false,
            versao_atual,
            nova_versao: None,
            versao: None,
            notas: None,
            canal: canal_efetivo.como_str().to_string(),
            mensagem: Some(
                "Verificação de atualizações desabilitada em ambiente de desenvolvimento."
                    .to_string(),
            ),
        });
    }

    let construtor = match app.updater_builder().endpoints(vec![endpoint]) {
        Ok(b) => b,
        Err(_) => {
            return Ok(ResultadoVerificarAtualizacao {
                disponivel: false,
                versao_atual,
                nova_versao: None,
                versao: None,
                notas: None,
                canal: canal_efetivo.como_str().to_string(),
                mensagem: Some(
                    "Atualizador ainda não configurado neste pacote do aplicativo.".to_string(),
                ),
            });
        }
    };

    let updater = match construtor.build() {
        Ok(u) => u,
        Err(_) => {
            return Ok(ResultadoVerificarAtualizacao {
                disponivel: false,
                versao_atual,
                nova_versao: None,
                versao: None,
                notas: None,
                canal: canal_efetivo.como_str().to_string(),
                mensagem: Some(
                    "Chave pública de atualização não configurada nesta compilação.".to_string(),
                ),
            });
        }
    };

    match updater.check().await {
        Ok(Some(atualizacao)) => {
            let nova = atualizacao.version.clone();
            Ok(ResultadoVerificarAtualizacao {
                disponivel: true,
                versao_atual,
                nova_versao: Some(nova.clone()),
                versao: Some(nova),
                notas: atualizacao.body.clone(),
                canal: canal_efetivo.como_str().to_string(),
                mensagem: None,
            })
        }
        Ok(None) => Ok(ResultadoVerificarAtualizacao {
            disponivel: false,
            versao_atual,
            nova_versao: None,
            versao: None,
            notas: None,
            canal: canal_efetivo.como_str().to_string(),
            mensagem: Some("Você já está usando a versão mais recente.".to_string()),
        }),
        Err(_) => Ok(ResultadoVerificarAtualizacao {
            disponivel: false,
            versao_atual,
            nova_versao: None,
            versao: None,
            notas: None,
            canal: canal_efetivo.como_str().to_string(),
            mensagem: Some(
                "Não foi possível consultar atualizações no momento. Tente novamente mais tarde."
                    .to_string(),
            ),
        }),
    }
}

/// Alias compatível com `TelaSobreEDiagnostico.tsx`.
#[tauri::command]
pub async fn verificar_atualizacoes(
    app: AppHandle,
    config: State<'_, ConfigDesktop>,
    canal: Option<String>,
) -> Result<ResultadoVerificarAtualizacao, ErroDesktop> {
    atualizacao_verificar(app, config, canal).await
}

#[tauri::command]
pub async fn atualizacao_aplicar(
    app: AppHandle,
    config: State<'_, ConfigDesktop>,
    estado_banco: State<'_, EstadoBanco>,
    canal: Option<String>,
) -> Result<ResultadoAplicarAtualizacao, ErroDesktop> {
    let canal_efetivo = resolver_canal(canal.as_deref(), config.ambiente)?;
    let endpoint = construir_url_endpoint(canal_efetivo)?;

    // 1. Executa backup pré-migração do banco local caso haja conta aberta.
    // Se nenhuma conta estiver aberta, prossegue normalmente sem apagar dados.
    let backup_criado = crate::banco::banco_backup_pre_migracao(estado_banco).is_ok();

    if cfg!(debug_assertions) || config.ambiente.eh_dev() {
        return Ok(ResultadoAplicarAtualizacao {
            aplicada: false,
            backup_criado,
            versao_instalada: None,
            canal: canal_efetivo.como_str().to_string(),
            mensagem: "Aplicação de atualização indisponível em ambiente de desenvolvimento."
                .to_string(),
        });
    }

    // 2. Avisa todas as janelas abertas antes de baixar/instalar.
    let _ = app.emit(EVENTO_ATUALIZACAO_EM_ANDAMENTO, canal_efetivo.como_str());

    let updater = app
        .updater_builder()
        .endpoints(vec![endpoint])
        .map_err(|_| {
            ErroDesktop::Interno("Não foi possível configurar o canal de atualização.".to_string())
        })?
        .build()
        .map_err(|_| {
            ErroDesktop::ConfiguracaoInvalida(
                "Chave pública de verificação de assinatura não configurada.".to_string(),
            )
        })?;

    let Some(atualizacao) = updater.check().await.map_err(|_| {
        ErroDesktop::Interno(
            "Não foi possível verificar atualizações assinadas no servidor.".to_string(),
        )
    })?
    else {
        return Ok(ResultadoAplicarAtualizacao {
            aplicada: false,
            backup_criado,
            versao_instalada: None,
            canal: canal_efetivo.como_str().to_string(),
            mensagem: "Você já está na versão mais recente.".to_string(),
        });
    };

    let versao_alvo = atualizacao.version.clone();
    atualizacao
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|_| {
            ErroDesktop::Interno(
                "Falha ao baixar ou validar a assinatura da atualização. Seus dados locais foram preservados."
                    .to_string(),
            )
        })?;

    Ok(ResultadoAplicarAtualizacao {
        aplicada: true,
        backup_criado,
        versao_instalada: Some(versao_alvo),
        canal: canal_efetivo.como_str().to_string(),
        mensagem: "Atualização instalada com sucesso. Reinicie o aplicativo para aplicar."
            .to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gera_url_de_manifesto_por_canal_valido() {
        assert_eq!(
            url_manifesto_canal("estavel").unwrap(),
            "https://overtraining.app/downloads/desktop/estavel/latest.json"
        );
        assert_eq!(
            url_manifesto_canal("piloto").unwrap(),
            "https://overtraining.app/downloads/desktop/piloto/latest.json"
        );
        assert_eq!(
            url_manifesto_canal("ESTAVEL").unwrap(),
            "https://overtraining.app/downloads/desktop/estavel/latest.json"
        );
    }

    #[test]
    fn rejeita_canal_de_atualizacao_invalido() {
        assert!(url_manifesto_canal("nightly").is_err());
        assert!(url_manifesto_canal("../estavel").is_err());
        assert!(url_manifesto_canal("").is_err());
        assert!(url_manifesto_canal("https://evil.com").is_err());
    }
}
