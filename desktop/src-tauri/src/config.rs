use serde::{Deserialize, Serialize};
use url::Url;

use crate::erro::ErroDesktop;

/// Endereço padrão da API em produção.
pub const URL_API_PRODUCAO: &str = "https://overtraining.app/api";

/// Endereço padrão da API em desenvolvimento local.
pub const URL_API_DEV_PADRAO: &str = "http://localhost:8088/api";

/// Base dos manifestos de atualização (`{base}/{canal}/latest.json`), fixa no binário de produção.
pub const URL_MANIFESTOS_PRODUCAO: &str = "https://overtraining.app/downloads/desktop";

/// Ambiente de execução do aplicativo desktop.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AmbienteDesktop {
    Producao,
    Piloto,
    Dev,
}

impl AmbienteDesktop {
    /// Interpreta o nome do ambiente a partir de variável de ambiente.
    pub fn de_str(valor: &str) -> Result<Self, ErroDesktop> {
        match valor.trim().to_ascii_lowercase().as_str() {
            "producao" | "prod" => Ok(Self::Producao),
            "piloto" => Ok(Self::Piloto),
            "dev" | "desenvolvimento" => Ok(Self::Dev),
            _ => Err(ErroDesktop::ConfiguracaoInvalida(
                "Ambiente desktop desconhecido. Use producao, piloto ou dev.".to_string(),
            )),
        }
    }

    /// Indica se o ambiente atual é de desenvolvimento local.
    pub fn eh_dev(self) -> bool {
        matches!(self, Self::Dev)
    }
}

/// Configuração validada do aplicativo desktop.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ConfigDesktop {
    pub ambiente: AmbienteDesktop,
    pub url_api: String,
    /// `None` desliga o atualizador (desenvolvimento e homologação sem endereço de teste).
    pub base_manifestos: Option<String>,
}

impl ConfigDesktop {
    /// Carrega a configuração a partir do ambiente do processo, aplicando padrões seguros.
    pub fn carregar() -> Result<Self, ErroDesktop> {
        Self::carregar_com_identificador("")
    }

    /// Carrega a configuração considerando também o identificador do pacote Tauri
    /// (ex.: `app.overtraining.desktop.homolog` inicia em ambiente `Dev` por padrão).
    ///
    /// `OVERTRAINING_DESKTOP_AMBIENTE`, `OVERTRAINING_DESKTOP_API_URL` e `OVERTRAINING_DESKTOP_ATUALIZACAO_URL` só valem em
    /// desenvolvimento e homologação: no binário de produção são ignoradas, senão quem define o ambiente da máquina libera
    /// API (e a página da verificação humana) em `localhost` ou aponta o atualizador para outro servidor.
    pub fn carregar_com_identificador(identificador: &str) -> Result<Self, ErroDesktop> {
        let eh_homologacao = identificador.trim().ends_with(".homolog");
        Self::resolver(
            cfg!(debug_assertions) || eh_homologacao,
            std::env::var("OVERTRAINING_DESKTOP_AMBIENTE").ok(),
            std::env::var("OVERTRAINING_DESKTOP_API_URL").ok(),
            std::env::var("OVERTRAINING_DESKTOP_ATUALIZACAO_URL").ok(),
        )
    }

    /// `local`: build de desenvolvimento ou homologação (padrão `Dev` e variáveis de ambiente aceitas).
    fn resolver(
        local: bool,
        ambiente: Option<String>,
        url_api: Option<String>,
        url_manifestos: Option<String>,
    ) -> Result<Self, ErroDesktop> {
        let variavel = |valor: Option<String>| valor.filter(|v| local && !v.trim().is_empty());
        let ambiente = match variavel(ambiente) {
            Some(valor) => AmbienteDesktop::de_str(&valor)?,
            None if local => AmbienteDesktop::Dev,
            None => AmbienteDesktop::Producao,
        };

        let url_bruta = variavel(url_api).unwrap_or_else(|| {
            if ambiente.eh_dev() {
                URL_API_DEV_PADRAO.to_string()
            } else {
                URL_API_PRODUCAO.to_string()
            }
        });

        let mut config = Self::nova(ambiente, &url_bruta)?;
        if local {
            config.base_manifestos =
                variavel(url_manifestos).map(|url| url.trim().trim_end_matches('/').to_string());
        }
        Ok(config)
    }

    /// Constrói e valida uma configuração explícita.
    pub fn nova(ambiente: AmbienteDesktop, url_api: &str) -> Result<Self, ErroDesktop> {
        let url_validada = validar_url_api(url_api, ambiente)?;
        Ok(Self {
            ambiente,
            url_api: url_validada.as_str().trim_end_matches('/').to_string(),
            base_manifestos: Some(URL_MANIFESTOS_PRODUCAO.to_string()),
        })
    }
}

/// Valida estritamente a URL da API de acordo com o ambiente:
/// - `Producao` e `Piloto`: somente `https://overtraining.app/api` (ou subcaminhos de `/api`).
/// - `Dev`: aceita `https://overtraining.app/api` ou `http://localhost[:porta]` / `http://127.0.0.1[:porta]`.
pub fn validar_url_api(url_str: &str, ambiente: AmbienteDesktop) -> Result<Url, ErroDesktop> {
    let url = Url::parse(url_str.trim()).map_err(|_| {
        ErroDesktop::UrlApiNaoPermitida("Formato de URL inválido para a API.".to_string())
    })?;

    if !url.username().is_empty() || url.password().is_some() {
        return Err(ErroDesktop::UrlApiNaoPermitida(
            "A URL da API não pode conter credenciais embutidas.".to_string(),
        ));
    }

    if url.query().is_some() || url.fragment().is_some() {
        return Err(ErroDesktop::UrlApiNaoPermitida(
            "A URL da API não pode conter parâmetros de consulta ou fragmentos.".to_string(),
        ));
    }

    let host = url.host_str().ok_or_else(|| {
        ErroDesktop::UrlApiNaoPermitida("A URL da API precisa informar um host válido.".to_string())
    })?;

    let caminho = url.path();
    let caminho_eh_api = caminho == "/api" || caminho.starts_with("/api/");

    if url.scheme() == "https"
        && host.eq_ignore_ascii_case("overtraining.app")
        && url.port().is_none()
        && caminho_eh_api
    {
        return Ok(url);
    }

    if ambiente.eh_dev()
        && url.scheme() == "http"
        && (host.eq_ignore_ascii_case("localhost") || host == "127.0.0.1")
        && (caminho.is_empty() || caminho == "/" || caminho_eh_api)
    {
        return Ok(url);
    }

    Err(ErroDesktop::UrlApiNaoPermitida(
        "Apenas https://overtraining.app/api é permitido fora do ambiente de desenvolvimento."
            .to_string(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aceita_producao_https_overtraining_api() {
        let url = validar_url_api("https://overtraining.app/api", AmbienteDesktop::Producao)
            .expect("URL oficial de produção deve ser aceita");
        assert_eq!(url.as_str(), "https://overtraining.app/api");

        let config = ConfigDesktop::nova(AmbienteDesktop::Piloto, "https://overtraining.app/api/")
            .expect("Piloto deve aceitar URL oficial");
        assert_eq!(config.url_api, "https://overtraining.app/api");
    }

    #[test]
    fn rejeita_http_ou_localhost_em_producao_e_piloto() {
        for ambiente in [AmbienteDesktop::Producao, AmbienteDesktop::Piloto] {
            assert!(validar_url_api("http://overtraining.app/api", ambiente).is_err());
            assert!(validar_url_api("http://localhost:8088/api", ambiente).is_err());
            assert!(validar_url_api("http://127.0.0.1:8088/api", ambiente).is_err());
            assert!(validar_url_api("https://evil.example.com/api", ambiente).is_err());
            assert!(validar_url_api("https://overtraining.app.evil.com/api", ambiente).is_err());
            assert!(validar_url_api("https://overtraining.app/outro", ambiente).is_err());
        }
    }

    #[test]
    fn aceita_localhost_e_loopback_em_dev() {
        assert!(validar_url_api("http://localhost:8088/api", AmbienteDesktop::Dev).is_ok());
        assert!(validar_url_api("http://127.0.0.1:8088/api", AmbienteDesktop::Dev).is_ok());
        assert!(validar_url_api("http://localhost:3000", AmbienteDesktop::Dev).is_ok());
        assert!(validar_url_api("https://overtraining.app/api", AmbienteDesktop::Dev).is_ok());
    }

    #[test]
    fn rejeita_esquemas_hosts_credenciais_e_queries_invalidas_mesmo_em_dev() {
        assert!(validar_url_api("http://192.168.0.10:8088/api", AmbienteDesktop::Dev).is_err());
        assert!(validar_url_api("https://outro-dominio.com/api", AmbienteDesktop::Dev).is_err());
        assert!(validar_url_api("file:///etc/passwd", AmbienteDesktop::Dev).is_err());
        assert!(
            validar_url_api("http://user:pass@localhost:8088/api", AmbienteDesktop::Dev).is_err()
        );
        assert!(
            validar_url_api(
                "https://overtraining.app/api?x=1",
                AmbienteDesktop::Producao
            )
            .is_err()
        );
        assert!(
            validar_url_api(
                "https://overtraining.app:8443/api",
                AmbienteDesktop::Producao
            )
            .is_err()
        );
    }

    #[test]
    fn interpreta_nomes_de_ambiente() {
        assert_eq!(
            AmbienteDesktop::de_str("producao").unwrap(),
            AmbienteDesktop::Producao
        );
        assert_eq!(
            AmbienteDesktop::de_str("PILOTO").unwrap(),
            AmbienteDesktop::Piloto
        );
        assert_eq!(
            AmbienteDesktop::de_str("dev").unwrap(),
            AmbienteDesktop::Dev
        );
        assert!(AmbienteDesktop::de_str("staging").is_err());
    }

    #[test]
    fn producao_ignora_as_variaveis_de_ambiente() {
        let config = ConfigDesktop::resolver(
            false,
            Some("dev".to_string()),
            Some("http://localhost:8088/api".to_string()),
            Some("http://localhost:8099".to_string()),
        )
        .expect("produção deve carregar");
        assert_eq!(config.ambiente, AmbienteDesktop::Producao);
        assert_eq!(config.url_api, URL_API_PRODUCAO);
        assert_eq!(
            config.base_manifestos.as_deref(),
            Some(URL_MANIFESTOS_PRODUCAO)
        );

        let local = ConfigDesktop::resolver(
            true,
            None,
            Some("http://localhost:8091/api".to_string()),
            Some("http://localhost:8099/".to_string()),
        )
        .expect("desenvolvimento aceita a variável");
        assert_eq!(local.url_api, "http://localhost:8091/api");
        assert_eq!(
            local.base_manifestos.as_deref(),
            Some("http://localhost:8099")
        );

        let sem_teste =
            ConfigDesktop::resolver(true, None, None, None).expect("desenvolvimento deve carregar");
        assert_eq!(sem_teste.base_manifestos, None);
    }

    #[test]
    fn identificador_homolog_usa_ambiente_dev_e_api_local() {
        let config = ConfigDesktop::carregar_com_identificador("app.overtraining.desktop.homolog")
            .expect("Homologação deve carregar com sucesso");
        assert_eq!(config.ambiente, AmbienteDesktop::Dev);
        assert_eq!(config.url_api, URL_API_DEV_PADRAO);
    }

    /// A versão publicada vem do `tauri.conf.json`; a do Cargo aparece no binário e tem de ser a mesma.
    #[test]
    fn versao_do_cargo_e_do_tauri_conf_sao_iguais() {
        let configuracao: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).expect("JSON válido");
        assert_eq!(configuracao["version"], env!("CARGO_PKG_VERSION"));
    }
}
