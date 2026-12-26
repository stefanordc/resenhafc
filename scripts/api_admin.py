"""
API local segura para persistência de dados do Resenha FC no MotherDuck.

Segurança:
- O token MOTHERDUCK_TOKEN permanece somente no servidor local (.env).
- Modifica EXCLUSIVAMENTE tabelas dedicadas `resenha_fc_*`:
  - `resenha_fc_jogadores` (edições de nome e posição)
  - `resenha_fc_pontuacoes_rodada` (comparativo anônimo da comunidade)
  - `resenha_fc_escalacoes` (histórico estruturado de escalações por rodada)
  - `resenha_fc_progresso` (estado completo da temporada por perfil)
- Nunca altera tabelas originais do banco como `jogadores`, `jogos` ou `estatisticas_jogadores`.
- Sincroniza automaticamente `public/data/bootstrap.json` a cada edição de jogador.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import duckdb
from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

SCRIPT_DIR = Path(__file__).resolve().parent
APP_ROOT = SCRIPT_DIR.parent
BOOTSTRAP_PATH = APP_ROOT / "public" / "data" / "bootstrap.json"

POSICOES_VALIDAS = {"GOL", "DEF", "LAT", "ZAG", "VOL", "MEI", "ATA"}
STATUS_ESCALACAO_VALIDOS = {"rascunho", "confirmada", "concluida"}
STATUS_DISPONIBILIDADE_VALIDOS = {"disponivel", "suspenso", "lesionado"}
USUARIO_RE = re.compile(r"^[a-zA-Z0-9_-]{1,60}$")
ADMIN_EMAIL = "stefanobrunofaria@gmail.com"


def carregar_env() -> None:
    candidatos = [
        APP_ROOT / ".env",
        APP_ROOT.parent / "futebol_dados" / ".env",
        APP_ROOT.parent / "jogos_ogol" / ".env",
    ]
    for env_path in candidatos:
        if not env_path.is_file():
            continue
        for linha in env_path.read_text(encoding="utf-8-sig").splitlines():
            linha = linha.strip()
            if not linha or linha.startswith("#") or "=" not in linha:
                continue
            k, v = linha.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
        if os.environ.get("MOTHERDUCK_TOKEN"):
            break


def normalizar_usuario_id(raw: str | None) -> str:
    limpo = (raw or "principal").strip().lower()
    limpo = re.sub(r"\s+", "_", limpo)
    limpo = re.sub(r"[^a-z0-9_-]", "", limpo)[:60]
    return limpo or "principal"


def posicao_jogo_para_exibicao(pos_det: str) -> str:
    if pos_det in ("LAT", "ZAG"):
        return "DEF"
    if pos_det == "VOL":
        return "MEI"
    if pos_det in ("GOL", "DEF", "MEI", "ATA"):
        return pos_det
    return "MEI"


carregar_env()
DB_NAME = os.environ.get("MOTHERDUCK_DB", "futebol")

_LOCK = threading.Lock()
_CON: duckdb.DuckDBPyConnection | None = None
_SCHEMA_INICIALIZADO = False


def _garantir_schema(con: duckdb.DuckDBPyConnection) -> None:
    global _SCHEMA_INICIALIZADO
    if _SCHEMA_INICIALIZADO:
        return
    con.execute(
        """
        CREATE TABLE IF NOT EXISTS resenha_fc_jogadores (
            id_jogador BIGINT PRIMARY KEY,
            nome_exibicao VARCHAR,
            posicao_exibicao VARCHAR,
            atualizado_em TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_tecnicos (
            id_tecnico BIGINT PRIMARY KEY,
            nome_exibicao VARCHAR,
            atualizado_em TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_pontuacoes_rodada (
            id_registro VARCHAR PRIMARY KEY,
            rodada INTEGER,
            pontos DOUBLE,
            patrimonio DOUBLE,
            criado_em TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_escalacoes (
            id_registro VARCHAR PRIMARY KEY,
            usuario_id VARCHAR,
            temporada INTEGER,
            rodada INTEGER,
            status VARCHAR,
            formacao VARCHAR,
            titulares_json VARCHAR,
            titulares_nomes_json VARCHAR,
            reservas_json VARCHAR,
            id_tecnico BIGINT,
            nome_tecnico VARCHAR,
            custo_total DOUBLE,
            caixa DOUBLE,
            patrimonio DOUBLE,
            pontos_total DOUBLE,
            pontos_tecnico DOUBLE,
            atualizado_em TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_progresso (
            usuario_id VARCHAR PRIMARY KEY,
            temporada INTEGER,
            rodada_atual INTEGER,
            confirmada_rodada_atual BOOLEAN,
            caixa DOUBLE,
            patrimonio DOUBLE,
            pontos_acumulados DOUBLE,
            estado_json VARCHAR,
            atualizado_em TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_disponibilidade (
            id_registro VARCHAR PRIMARY KEY,
            temporada INTEGER,
            rodada INTEGER,
            id_jogador BIGINT,
            status VARCHAR,
            motivo VARCHAR,
            atualizado_em TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_usuarios (
            usuario_id VARCHAR PRIMARY KEY,
            nome VARCHAR NOT NULL,
            email VARCHAR NOT NULL,
            data_nascimento VARCHAR,
            clube_coracao VARCHAR,
            whatsapp VARCHAR,
            senha_hash VARCHAR NOT NULL,
            foto_url VARCHAR,
            nome_time VARCHAR,
            sigla_time VARCHAR,
            escudo_cor_primaria VARCHAR,
            escudo_cor_secundaria VARCHAR,
            escudo_url VARCHAR,
            is_admin BOOLEAN DEFAULT FALSE,
            primeiro_acesso BOOLEAN DEFAULT FALSE,
            auth_provider VARCHAR DEFAULT 'local',
            google_sub VARCHAR,
            time_criado BOOLEAN DEFAULT FALSE,
            uniforme_formato VARCHAR DEFAULT 'listrada_vertical',
            escudo_modelo INTEGER DEFAULT 1,
            uniforme_cor_primaria VARCHAR DEFAULT '#16A34A',
            uniforme_cor_secundaria VARCHAR DEFAULT '#EAB308',
            uniforme_cor_gola VARCHAR DEFAULT '#EAB308',
            uniforme_cor_calcao VARCHAR DEFAULT '#16A34A',
            patrocinador_id VARCHAR DEFAULT 'nenhum',
            criado_em TIMESTAMP,
            atualizado_em TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_ligas (
            liga_id VARCHAR PRIMARY KEY,
            nome VARCHAR NOT NULL,
            tipo VARCHAR NOT NULL,
            visibilidade VARCHAR NOT NULL DEFAULT 'publica',
            codigo_convite VARCHAR NOT NULL,
            criador_usuario_id VARCHAR NOT NULL,
            rodada_inicio INTEGER NOT NULL,
            duracao_rodadas INTEGER NOT NULL,
            rodada_fim INTEGER NOT NULL,
            max_participantes INTEGER,
            criado_em TIMESTAMP
        );
        ALTER TABLE resenha_fc_ligas ADD COLUMN IF NOT EXISTS visibilidade VARCHAR DEFAULT 'publica';
        CREATE TABLE IF NOT EXISTS resenha_fc_liga_membros (
            liga_id VARCHAR NOT NULL,
            usuario_id VARCHAR NOT NULL,
            entrou_em TIMESTAMP,
            PRIMARY KEY (liga_id, usuario_id)
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_liga_solicitacoes (
            liga_id VARCHAR NOT NULL,
            usuario_id VARCHAR NOT NULL,
            status VARCHAR NOT NULL DEFAULT 'pendente',
            criado_em TIMESTAMP,
            respondido_em TIMESTAMP,
            PRIMARY KEY (liga_id, usuario_id)
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_mercado_transferencias (
            id_transferencia VARCHAR PRIMARY KEY,
            temporada INTEGER NOT NULL,
            rodada_efetiva INTEGER NOT NULL,
            id_jogador BIGINT NOT NULL,
            id_clube_origem BIGINT,
            tipo VARCHAR NOT NULL,
            id_clube_destino BIGINT,
            ativo BOOLEAN NOT NULL DEFAULT TRUE,
            criado_em TIMESTAMP,
            cancelado_em TIMESTAMP,
            jogador_json VARCHAR
        );
        ALTER TABLE resenha_fc_mercado_transferencias ADD COLUMN IF NOT EXISTS jogador_json VARCHAR;
        CREATE TABLE IF NOT EXISTS resenha_fc_sumulas (
            id_registro VARCHAR PRIMARY KEY,
            temporada INTEGER NOT NULL,
            rodada INTEGER NOT NULL,
            id_jogo BIGINT NOT NULL,
            gols_mandante INTEGER,
            gols_visitante INTEGER,
            gols_json VARCHAR,
            cartoes_json VARCHAR,
            atualizado_em TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_calendario_jogos (
            id_registro VARCHAR PRIMARY KEY,
            temporada INTEGER NOT NULL,
            rodada INTEGER NOT NULL,
            id_jogo BIGINT NOT NULL,
            valido BOOLEAN NOT NULL DEFAULT TRUE,
            atualizado_em TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_jogadores_temporada (
            id_registro VARCHAR PRIMARY KEY,
            temporada INTEGER NOT NULL,
            id_jogador BIGINT NOT NULL,
            nome_exibicao VARCHAR,
            posicao_exibicao VARCHAR,
            atualizado_em TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_tecnicos_temporada (
            id_registro VARCHAR PRIMARY KEY,
            temporada INTEGER NOT NULL,
            id_tecnico BIGINT NOT NULL,
            nome_exibicao VARCHAR,
            atualizado_em TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_mercado_config (
            id_registro VARCHAR PRIMARY KEY,
            temporada INTEGER NOT NULL,
            rodada INTEGER NOT NULL,
            fechamento_em VARCHAR,
            fechado_manual BOOLEAN NOT NULL DEFAULT FALSE,
            aberto_em VARCHAR,
            atualizado_em TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS resenha_fc_calendario_edicoes (
            id_registro VARCHAR PRIMARY KEY,
            temporada INTEGER NOT NULL,
            id_jogo BIGINT NOT NULL,
            rodada INTEGER NOT NULL,
            data_jogo VARCHAR,
            hora_jogo VARCHAR,
            adiado BOOLEAN NOT NULL DEFAULT FALSE,
            id_mandante BIGINT,
            id_visitante BIGINT,
            valido BOOLEAN NOT NULL DEFAULT TRUE,
            atualizado_em TIMESTAMP
        );
        """
    )

    # Garante a conta administradora padrão com definição de senha no primeiro acesso
    admin_existe = con.execute(
        "SELECT usuario_id FROM resenha_fc_usuarios WHERE LOWER(email) = ?",
        [ADMIN_EMAIL],
    ).fetchone()
    if not admin_existe:
        agora_seed = datetime.now(timezone.utc).replace(tzinfo=None)
        con.execute(
            """
            INSERT INTO resenha_fc_usuarios (
                usuario_id, nome, email, data_nascimento, clube_coracao, whatsapp,
                senha_hash, foto_url, nome_time, sigla_time,
                escudo_cor_primaria, escudo_cor_secundaria, escudo_url,
                is_admin, primeiro_acesso, criado_em, atualizado_em
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                "stefanobrunofaria",
                "Stefano Faria",
                ADMIN_EMAIL,
                "",
                "",
                "",
                "",
                None,
                "Resenha do Stefano",
                "STF",
                "#16A34A",
                "#FACC15",
                None,
                True,
                True,
                agora_seed,
                agora_seed,
            ],
        )
    _SCHEMA_INICIALIZADO = True


def get_con() -> duckdb.DuckDBPyConnection:
    global _CON
    if _CON is not None:
        return _CON
    if not os.environ.get("MOTHERDUCK_TOKEN"):
        raise RuntimeError("MOTHERDUCK_TOKEN não encontrado nas variáveis de ambiente.")
    if os.environ.get("VERCEL"):
        os.environ["HOME"] = "/tmp"
        ext_dir = Path("/tmp/.duckdb/extensions")
        ext_dir.mkdir(parents=True, exist_ok=True)
        con = duckdb.connect(
            f"md:{DB_NAME}",
            config={
                "home_directory": "/tmp",
                "extension_directory": str(ext_dir),
            },
        )
        # Em produção na Vercel, as tabelas já estão provisionadas — evita ~25 round-trips de DDL no cold start
    else:
        con = duckdb.connect(f"md:{DB_NAME}")
        _garantir_schema(con)
    _CON = con
    return _CON


def sincronizar_bootstrap_local(edicoes: dict[int, dict[str, Any]]) -> None:
    """Atualiza public/data/bootstrap.json com as edições salvas em ambiente local."""
    if os.environ.get("VERCEL") or not BOOTSTRAP_PATH.is_file():
        return
    try:
        data = json.loads(BOOTSTRAP_PATH.read_text(encoding="utf-8"))
        for j in data.get("jogadores", []):
            jid = int(j["id"])
            nome_orig = j.get("nomeOriginal") or j["nome"]
            pos_orig = j.get("posicaoOriginal") or j["posicao"]
            j["nomeOriginal"] = nome_orig
            j["posicaoOriginal"] = pos_orig

            ed = edicoes.get(jid)
            if ed:
                j["nome"] = ed["nomeExibicao"] or nome_orig
                pos_det = ed["posicaoExibicao"] or pos_orig
                j["posicaoDetalhada"] = pos_det
                j["posicao"] = posicao_jogo_para_exibicao(pos_det)
            else:
                j["nome"] = nome_orig
                j["posicaoDetalhada"] = pos_orig
                j["posicao"] = posicao_jogo_para_exibicao(pos_orig)

        tmp = BOOTSTRAP_PATH.with_suffix(".tmp")
        tmp.write_text(
            json.dumps(data, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        tmp.replace(BOOTSTRAP_PATH)
    except Exception:
        pass


def sincronizar_bootstrap_tecnicos_local(edicoes_tec: dict[int, dict[str, Any]]) -> None:
    """Atualiza os nomes editados dos técnicos em public/data/bootstrap.json em ambiente local."""
    if os.environ.get("VERCEL") or not BOOTSTRAP_PATH.is_file():
        return
    try:
        data = json.loads(BOOTSTRAP_PATH.read_text(encoding="utf-8"))
        for t in data.get("tecnicos", []):
            tid = int(t["id"])
            nome_orig = t.get("nomeOriginal") or t["nome"]
            t["nomeOriginal"] = nome_orig
            ed = edicoes_tec.get(tid)
            if ed and ed.get("nomeExibicao"):
                t["nome"] = ed["nomeExibicao"]
            else:
                t["nome"] = nome_orig

        tmp = BOOTSTRAP_PATH.with_suffix(".tmp")
        tmp.write_text(
            json.dumps(data, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        tmp.replace(BOOTSTRAP_PATH)
    except Exception:
        pass


def listar_edicoes_tecnicos_db(temporada: int = 2026) -> dict[int, dict[str, Any]]:
    con = get_con()
    if int(temporada) == 2026:
        rows = con.execute(
            """
            SELECT id_tecnico, nome_exibicao, CAST(atualizado_em AS VARCHAR)
            FROM resenha_fc_tecnicos
            ORDER BY id_tecnico
            """
        ).fetchall()
    else:
        rows = con.execute(
            """
            SELECT id_tecnico, nome_exibicao, CAST(atualizado_em AS VARCHAR)
            FROM resenha_fc_tecnicos_temporada
            WHERE temporada = ?
            ORDER BY id_tecnico
            """,
            [int(temporada)],
        ).fetchall()
    return {
        int(r[0]): {
            "idTecnico": int(r[0]),
            "nomeExibicao": str(r[1]) if r[1] else "",
            "atualizadoEm": str(r[2]) if r[2] else None,
        }
        for r in rows
    }


def listar_edicoes_db(temporada: int = 2026) -> dict[int, dict[str, Any]]:
    con = get_con()
    if int(temporada) == 2026:
        rows = con.execute(
            """
            SELECT id_jogador, nome_exibicao, posicao_exibicao, CAST(atualizado_em AS VARCHAR)
            FROM resenha_fc_jogadores
            ORDER BY id_jogador
            """
        ).fetchall()
    else:
        rows = con.execute(
            """
            SELECT id_jogador, nome_exibicao, posicao_exibicao, CAST(atualizado_em AS VARCHAR)
            FROM resenha_fc_jogadores_temporada
            WHERE temporada = ?
            ORDER BY id_jogador
            """,
            [int(temporada)],
        ).fetchall()
    return {
        int(r[0]): {
            "idJogador": int(r[0]),
            "nomeExibicao": str(r[1]) if r[1] else None,
            "posicaoExibicao": str(r[2]) if r[2] else None,
            "atualizadoEm": str(r[3]) if r[3] else None,
        }
        for r in rows
    }


def _safe_json_loads(raw: Any, fallback: Any) -> Any:
    if not raw:
        return fallback
    try:
        return json.loads(str(raw))
    except Exception:
        return fallback


def listar_escalacoes_db(usuario_id: str, temporada: int = 2026) -> list[dict[str, Any]]:
    con = get_con()
    rows = con.execute(
        """
        SELECT
            id_registro,
            usuario_id,
            temporada,
            rodada,
            status,
            formacao,
            titulares_json,
            titulares_nomes_json,
            reservas_json,
            id_tecnico,
            nome_tecnico,
            custo_total,
            caixa,
            patrimonio,
            pontos_total,
            pontos_tecnico,
            CAST(atualizado_em AS VARCHAR)
        FROM resenha_fc_escalacoes
        WHERE usuario_id = ? AND temporada = ?
        ORDER BY rodada ASC
        """,
        [usuario_id, temporada],
    ).fetchall()
    resultado: list[dict[str, Any]] = []
    for r in rows:
        resultado.append(
            {
                "idRegistro": str(r[0]),
                "usuarioId": str(r[1]),
                "temporada": int(r[2]),
                "rodada": int(r[3]),
                "status": str(r[4]),
                "formacao": str(r[5]),
                "titulares": _safe_json_loads(r[6], []),
                "titularesDetalhes": _safe_json_loads(r[7], []),
                "reservas": _safe_json_loads(r[8], {}),
                "idTecnico": int(r[9]) if r[9] is not None else None,
                "nomeTecnico": str(r[10]) if r[10] else None,
                "custoTotal": float(r[11]) if r[11] is not None else 0.0,
                "caixa": float(r[12]) if r[12] is not None else 0.0,
                "patrimonio": float(r[13]) if r[13] is not None else 0.0,
                "pontosTotal": float(r[14]) if r[14] is not None else None,
                "pontosTecnico": float(r[15]) if r[15] is not None else None,
                "atualizadoEm": str(r[16]) if r[16] else None,
            }
        )
    return resultado


def _upsert_escalacao(
    con: duckdb.DuckDBPyConnection,
    usuario_id: str,
    item: EscalacaoRodadaBody,
    agora: datetime,
) -> None:
    if item.rodada < 1 or item.rodada > 38:
        raise HTTPException(status_code=400, detail=f"Rodada inválida: {item.rodada}.")
    status = item.status.strip().lower()
    if status not in STATUS_ESCALACAO_VALIDOS:
        raise HTTPException(status_code=400, detail=f"Status de escalação inválido: {status}.")

    id_registro = f"{usuario_id}_{item.temporada}_r{item.rodada:02d}"
    titulares_json = json.dumps(item.titulares, ensure_ascii=False, separators=(",", ":"))
    titulares_nomes_json = json.dumps(
        [d.model_dump() for d in item.titularesDetalhes],
        ensure_ascii=False,
        separators=(",", ":"),
    )
    reservas_json = json.dumps(item.reservas, ensure_ascii=False, separators=(",", ":"))

    con.execute("DELETE FROM resenha_fc_escalacoes WHERE id_registro = ?", [id_registro])
    con.execute(
        """
        INSERT INTO resenha_fc_escalacoes (
            id_registro,
            usuario_id,
            temporada,
            rodada,
            status,
            formacao,
            titulares_json,
            titulares_nomes_json,
            reservas_json,
            id_tecnico,
            nome_tecnico,
            custo_total,
            caixa,
            patrimonio,
            pontos_total,
            pontos_tecnico,
            atualizado_em
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            id_registro,
            usuario_id,
            int(item.temporada),
            int(item.rodada),
            status,
            item.formacao.strip(),
            titulares_json,
            titulares_nomes_json,
            reservas_json,
            item.idTecnico,
            item.nomeTecnico,
            float(item.custoTotal),
            float(item.caixa),
            float(item.patrimonio),
            float(item.pontosTotal) if item.pontosTotal is not None else None,
            float(item.pontosTecnico) if item.pontosTecnico is not None else None,
            agora,
        ],
    )


class EdicaoJogadorBody(BaseModel):
    nomeExibicao: str = Field(..., min_length=1, max_length=120)
    posicaoExibicao: str = Field(..., min_length=2, max_length=10)


class EdicaoTecnicoBody(BaseModel):
    nomeExibicao: str = Field(..., min_length=1, max_length=120)


class ItemEdicaoLoteBody(BaseModel):
    idJogador: int
    nomeExibicao: str = Field(..., min_length=1, max_length=120)


class EdicaoPosicaoLoteBody(BaseModel):
    itens: list[ItemEdicaoLoteBody] = Field(..., min_length=1, max_length=1000)
    posicaoExibicao: str = Field(..., min_length=2, max_length=10)


class AtualizarDisponibilidadeBody(BaseModel):
    temporada: int = Field(default=2026, ge=2020, le=2100)
    rodada: int = Field(..., ge=1, le=38)
    idsJogadores: list[int] = Field(..., min_length=1, max_length=1000)
    status: str = Field(..., min_length=3, max_length=20)
    motivo: str | None = Field(default=None, max_length=200)


class JogadorDetalheEscalacao(BaseModel):
    id: int
    nome: str
    posicao: str
    clube: str = ""
    preco: float = 0.0


class EscalacaoRodadaBody(BaseModel):
    usuarioId: str = Field(default="principal", min_length=1, max_length=60)
    temporada: int = Field(default=2026, ge=2020, le=2100)
    rodada: int = Field(..., ge=1, le=38)
    status: str = Field(default="rascunho")
    formacao: str = Field(..., min_length=3, max_length=12)
    titulares: list[int] = Field(default_factory=list)
    titularesDetalhes: list[JogadorDetalheEscalacao] = Field(default_factory=list)
    reservas: dict[str, int] = Field(default_factory=dict)
    idTecnico: int | None = None
    nomeTecnico: str | None = None
    custoTotal: float = 0.0
    caixa: float = 0.0
    patrimonio: float = 0.0
    pontosTotal: float | None = None
    pontosTecnico: float | None = None


class SalvarProgressoBody(BaseModel):
    usuarioId: str = Field(default="principal", min_length=1, max_length=60)
    temporada: int = Field(default=2026, ge=2020, le=2100)
    rodadaAtual: int = Field(..., ge=1, le=39)
    confirmadaRodadaAtual: bool = False
    caixa: float
    patrimonio: float
    pontosAcumulados: float = 0.0
    estado: dict[str, Any]
    escalacoes: list[EscalacaoRodadaBody] = Field(default_factory=list)


class PontuacaoComunidadeBody(BaseModel):
    idRegistro: str = Field(..., min_length=4, max_length=120)
    pontos: float
    patrimonio: float


class CadastroUsuarioBody(BaseModel):
    nome: str = Field(..., min_length=2, max_length=120)
    dataNascimento: str = Field(..., min_length=8, max_length=20)
    clubeCoracao: str = Field(..., min_length=2, max_length=80)
    whatsapp: str = Field(..., min_length=8, max_length=30)
    email: str = Field(..., min_length=5, max_length=160)
    senha: str = Field(..., min_length=6, max_length=128)


class LoginUsuarioBody(BaseModel):
    identificador: str = Field(..., min_length=2, max_length=160)
    senha: str = Field(default="", max_length=128)


class PrimeiroAcessoSenhaBody(BaseModel):
    identificador: str = Field(..., min_length=2, max_length=160)
    nome: str | None = Field(default=None, max_length=120)
    novaSenha: str = Field(..., min_length=6, max_length=128)


class AtualizarPerfilBody(BaseModel):
    usuarioId: str = Field(..., min_length=1, max_length=60)
    nome: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=160)
    dataNascimento: str = Field(default="", max_length=20)
    clubeCoracao: str = Field(default="", max_length=80)
    whatsapp: str = Field(default="", max_length=30)
    fotoUrl: str | None = Field(default=None, max_length=1_500_000)
    nomeTime: str = Field(default="", max_length=80)
    siglaTime: str = Field(default="", max_length=5)
    escudoCorPrimaria: str = Field(default="#16A34A", max_length=20)
    escudoCorSecundaria: str = Field(default="#FACC15", max_length=20)
    escudoUrl: str | None = Field(default=None, max_length=1_500_000)
    senhaAtual: str | None = Field(default=None, max_length=128)
    novaSenha: str | None = Field(default=None, max_length=128)


class RecuperarSenhaBody(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)


class GoogleAuthBody(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    nome: str = Field(default="", max_length=120)
    fotoUrl: str | None = Field(default=None, max_length=1_500_000)
    googleSub: str | None = Field(default=None, max_length=120)


class GoogleCompleteBody(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    nome: str = Field(..., min_length=2, max_length=120)
    dataNascimento: str = Field(..., min_length=8, max_length=20)
    clubeCoracao: str = Field(..., min_length=2, max_length=80)
    whatsapp: str = Field(..., min_length=8, max_length=30)
    fotoUrl: str | None = Field(default=None, max_length=1_500_000)
    googleSub: str | None = Field(default=None, max_length=120)


class SalvarTimeBody(BaseModel):
    usuarioId: str = Field(..., min_length=1, max_length=60)
    nomeTime: str = Field(..., min_length=3, max_length=25)
    siglaTime: str = Field(..., min_length=3, max_length=3)
    uniformeFormato: str = Field(default="listrada_vertical", max_length=40)
    escudoModelo: int = Field(default=1, ge=1, le=10)
    uniformeCorPrimaria: str = Field(default="#16A34A", max_length=20)
    uniformeCorSecundaria: str = Field(default="#EAB308", max_length=20)
    uniformeCorGola: str = Field(default="#EAB308", max_length=20)
    uniformeCorCalcao: str = Field(default="#16A34A", max_length=20)
    patrocinadorId: str = Field(default="nenhum", max_length=40)


def _validar_senha_forte(senha: str) -> str | None:
    if len(senha) < 6:
        return "A senha deve ter no mínimo 6 dígitos."
    if not re.search(r"[A-Z]", senha):
        return "A senha deve conter ao menos uma letra maiúscula."
    if not re.search(r"[a-z]", senha):
        return "A senha deve conter ao menos uma letra minúscula."
    if not re.search(r"\d", senha):
        return "A senha deve conter ao menos um número."
    if not re.search(r"[^A-Za-z0-9\s]", senha):
        return "A senha deve conter ao menos um caractere especial."
    return None


def _hash_senha(senha: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", senha.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"pbkdf2_sha256${salt}${digest.hex()}"


def _verificar_senha(senha: str, armazenado: str) -> bool:
    partes = armazenado.split("$")
    if len(partes) != 3 or partes[0] != "pbkdf2_sha256":
        return False
    _, salt, hex_esperado = partes
    digest = hashlib.pbkdf2_hmac("sha256", senha.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return hmac.compare_digest(digest.hex(), hex_esperado)


def _gerar_usuario_id_unico(con: duckdb.DuckDBPyConnection, email: str, nome: str) -> str:
    base_raw = email.split("@", 1)[0] or nome
    base = normalizar_usuario_id(base_raw)
    candidato = base
    sufixo = 2
    while con.execute(
        "SELECT 1 FROM resenha_fc_usuarios WHERE usuario_id = ?", [candidato]
    ).fetchone():
        candidato = f"{base[:54]}_{sufixo}"
        sufixo += 1
    return candidato


USUARIO_SELECT_COLS = """
    usuario_id,
    nome,
    email,
    data_nascimento,
    clube_coracao,
    whatsapp,
    foto_url,
    nome_time,
    sigla_time,
    escudo_cor_primaria,
    escudo_cor_secundaria,
    escudo_url,
    COALESCE(is_admin, FALSE),
    COALESCE(primeiro_acesso, FALSE),
    CAST(criado_em AS VARCHAR),
    COALESCE(time_criado, FALSE),
    COALESCE(uniforme_formato, 'listrada_vertical'),
    COALESCE(escudo_modelo, 1),
    COALESCE(uniforme_cor_primaria, '#16A34A'),
    COALESCE(uniforme_cor_secundaria, '#EAB308'),
    COALESCE(uniforme_cor_gola, '#EAB308'),
    COALESCE(uniforme_cor_calcao, '#16A34A'),
    COALESCE(patrocinador_id, 'nenhum')
"""


def _serializar_usuario_row(row: Any) -> dict[str, Any]:
    email = str(row[2]).strip().lower()
    nome = str(row[1])
    primeiro_nome = nome.split()[0] if nome.strip() else "Meu"
    sigla_default = re.sub(r"[^A-Za-z]", "", nome.upper())[:3].ljust(3, "X")
    cor_prim = str(row[18]) if row[18] else (str(row[9]) if row[9] else "#16A34A")
    cor_sec = str(row[19]) if row[19] else (str(row[10]) if row[10] else "#EAB308")
    return {
        "usuarioId": str(row[0]),
        "nome": nome,
        "email": email,
        "dataNascimento": str(row[3]) if row[3] else "",
        "clubeCoracao": str(row[4]) if row[4] else "",
        "whatsapp": str(row[5]) if row[5] else "",
        "fotoUrl": str(row[6]) if row[6] else None,
        "nomeTime": str(row[7]) if row[7] else f"Resenha de {primeiro_nome}",
        "siglaTime": str(row[8]) if row[8] else sigla_default,
        "escudoCorPrimaria": cor_prim,
        "escudoCorSecundaria": cor_sec,
        "escudoUrl": str(row[11]) if row[11] else None,
        "isAdmin": bool(row[12]) or email == ADMIN_EMAIL,
        "primeiroAcesso": bool(row[13]),
        "criadoEm": str(row[14]) if row[14] else None,
        "timeCriado": bool(row[15]),
        "uniformeFormato": str(row[16]) if row[16] else "listrada_vertical",
        "escudoModelo": int(row[17]) if row[17] is not None else 1,
        "uniformeCorPrimaria": cor_prim,
        "uniformeCorSecundaria": cor_sec,
        "uniformeCorGola": str(row[20]) if row[20] else cor_sec,
        "uniformeCorCalcao": str(row[21]) if row[21] else cor_prim,
        "patrocinadorId": str(row[22]) if row[22] else "nenhum",
    }


app = FastAPI(title="API Local do Resenha FC")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, Any]:
    try:
        with _LOCK:
            con = get_con()
            total_edicoes = con.execute("SELECT COUNT(*) FROM resenha_fc_jogadores").fetchone()[0]
            total_escalacoes = con.execute("SELECT COUNT(*) FROM resenha_fc_escalacoes").fetchone()[0]
            total_perfis = con.execute("SELECT COUNT(*) FROM resenha_fc_progresso").fetchone()[0]
            total_usuarios = con.execute("SELECT COUNT(*) FROM resenha_fc_usuarios").fetchone()[0]
        return {
            "ok": True,
            "banco": DB_NAME,
            "tabela": "resenha_fc_jogadores",
            "totalEdicoes": int(total_edicoes),
            "totalEscalacoes": int(total_escalacoes),
            "totalPerfis": int(total_perfis),
            "totalUsuarios": int(total_usuarios),
        }
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/tecnicos/edicoes")
def get_edicoes_tecnicos(
    temporada: int = Query(default=2026, ge=2020, le=2100),
) -> dict[str, Any]:
    with _LOCK:
        edicoes = listar_edicoes_tecnicos_db(temporada)
    return {"temporada": temporada, "edicoes": list(edicoes.values())}


@app.put("/api/tecnicos/{id_tecnico}")
def salvar_edicao_tecnico(
    id_tecnico: int,
    body: EdicaoTecnicoBody,
    temporada: int = Query(default=2026, ge=2020, le=2100),
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode editar técnicos.",
        )
    nome = body.nomeExibicao.strip()
    if not nome:
        raise HTTPException(status_code=400, detail="Informe um nome válido.")

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    with _LOCK:
        con = get_con()
        if int(temporada) == 2026:
            con.execute("DELETE FROM resenha_fc_tecnicos WHERE id_tecnico = ?", [id_tecnico])
            con.execute(
                """
                INSERT INTO resenha_fc_tecnicos (id_tecnico, nome_exibicao, atualizado_em)
                VALUES (?, ?, ?)
                """,
                [id_tecnico, nome, agora],
            )
            edicoes = listar_edicoes_tecnicos_db(2026)
            sincronizar_bootstrap_tecnicos_local(edicoes)
        else:
            id_reg = f"{int(temporada)}_{id_tecnico}"
            con.execute(
                "DELETE FROM resenha_fc_tecnicos_temporada WHERE id_registro = ?", [id_reg]
            )
            con.execute(
                """
                INSERT INTO resenha_fc_tecnicos_temporada (
                    id_registro, temporada, id_tecnico, nome_exibicao, atualizado_em
                )
                VALUES (?, ?, ?, ?, ?)
                """,
                [id_reg, int(temporada), id_tecnico, nome, agora],
            )
            edicoes = listar_edicoes_tecnicos_db(temporada)

    return {
        "ok": True,
        "temporada": temporada,
        "edicao": edicoes[id_tecnico],
    }


@app.delete("/api/tecnicos/{id_tecnico}")
def remover_edicao_tecnico(
    id_tecnico: int,
    temporada: int = Query(default=2026, ge=2020, le=2100),
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode restaurar técnicos.",
        )
    with _LOCK:
        con = get_con()
        if int(temporada) == 2026:
            con.execute("DELETE FROM resenha_fc_tecnicos WHERE id_tecnico = ?", [id_tecnico])
            edicoes = listar_edicoes_tecnicos_db(2026)
            sincronizar_bootstrap_tecnicos_local(edicoes)
        else:
            id_reg = f"{int(temporada)}_{id_tecnico}"
            con.execute(
                "DELETE FROM resenha_fc_tecnicos_temporada WHERE id_registro = ?", [id_reg]
            )
    return {"ok": True, "temporada": temporada, "idTecnico": id_tecnico}


@app.get("/api/jogadores/edicoes")
def get_edicoes(
    temporada: int = Query(default=2026, ge=2020, le=2100),
) -> dict[str, Any]:
    with _LOCK:
        edicoes = listar_edicoes_db(temporada)
    return {"temporada": temporada, "edicoes": list(edicoes.values())}


def listar_disponibilidade_db(rodada: int, temporada: int = 2026) -> list[dict[str, Any]]:
    """
    Regras de disponibilidade:
    - 'lesionado': permanece ativo em todas as rodadas da temporada até ser removido pelo admin.
    - 'suspenso': vale exclusivamente para a rodada em que o jogador foi marcado.
    """
    con = get_con()
    rows = con.execute(
        """
        SELECT id_jogador, rodada, status, motivo, CAST(atualizado_em AS VARCHAR)
        FROM resenha_fc_disponibilidade
        WHERE temporada = ?
          AND (
            status = 'lesionado'
            OR (status = 'suspenso' AND rodada = ?)
          )
        ORDER BY CASE WHEN status = 'lesionado' THEN 0 ELSE 1 END, id_jogador
        """,
        [temporada, rodada],
    ).fetchall()

    por_jogador: dict[int, dict[str, Any]] = {}
    for r in rows:
        jid = int(r[0])
        st = str(r[2])
        if st not in ("suspenso", "lesionado"):
            continue
        if jid in por_jogador:
            continue
        por_jogador[jid] = {
            "idJogador": jid,
            "rodada": int(r[1]),
            "status": st,
            "motivo": str(r[3]) if r[3] else None,
            "atualizadoEm": str(r[4]) if r[4] else None,
        }
    return [por_jogador[k] for k in sorted(por_jogador.keys())]


@app.get("/api/jogadores/disponibilidade")
def get_disponibilidade(
    rodada: int = Query(..., ge=1, le=38),
    temporada: int = Query(default=2026, ge=2020, le=2100),
) -> dict[str, Any]:
    with _LOCK:
        itens = listar_disponibilidade_db(rodada, temporada)
    return {
        "ok": True,
        "temporada": temporada,
        "rodada": rodada,
        "indisponiveis": itens,
    }


@app.put("/api/jogadores/disponibilidade")
def atualizar_disponibilidade(
    body: AtualizarDisponibilidadeBody,
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode alterar a disponibilidade.",
        )

    status = body.status.strip().lower()
    if status not in STATUS_DISPONIBILIDADE_VALIDOS:
        raise HTTPException(
            status_code=400,
            detail="Status inválido. Use: disponivel, suspenso ou lesionado.",
        )

    ids_unicos: list[int] = []
    vistos: set[int] = set()
    for jid in body.idsJogadores:
        n = int(jid)
        if n not in vistos:
            vistos.add(n)
            ids_unicos.append(n)

    if not ids_unicos:
        raise HTTPException(status_code=400, detail="Nenhum jogador selecionado.")

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    motivo = (body.motivo or "").strip() or None

    with _LOCK:
        con = get_con()
        placeholders_jids = ", ".join(["?"] * len(ids_unicos))
        # Remove qualquer lesão permanente anterior desses jogadores e qualquer suspensão nesta rodada
        con.execute(
            f"""
            DELETE FROM resenha_fc_disponibilidade
            WHERE temporada = ?
              AND id_jogador IN ({placeholders_jids})
              AND (status = 'lesionado' OR rodada = ?)
            """,
            [int(body.temporada), *ids_unicos, int(body.rodada)],
        )

        if status == "lesionado":
            # Lesionado fica ativo em todas as rodadas (rodada = 0) até ser retirado pelo admin
            con.executemany(
                """
                INSERT INTO resenha_fc_disponibilidade (
                    id_registro, temporada, rodada, id_jogador, status, motivo, atualizado_em
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        f"{body.temporada}_lesionado_j{jid}",
                        int(body.temporada),
                        0,
                        jid,
                        "lesionado",
                        motivo,
                        agora,
                    )
                    for jid in ids_unicos
                ],
            )
        elif status == "suspenso":
            # Suspenso vale somente para a rodada selecionada
            con.executemany(
                """
                INSERT INTO resenha_fc_disponibilidade (
                    id_registro, temporada, rodada, id_jogador, status, motivo, atualizado_em
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        f"{body.temporada}_r{body.rodada:02d}_j{jid}",
                        int(body.temporada),
                        int(body.rodada),
                        jid,
                        "suspenso",
                        motivo,
                        agora,
                    )
                    for jid in ids_unicos
                ],
            )

        itens = listar_disponibilidade_db(body.rodada, body.temporada)

    return {
        "ok": True,
        "temporada": body.temporada,
        "rodada": body.rodada,
        "atualizados": len(ids_unicos),
        "indisponiveis": itens,
    }


@app.put("/api/jogadores/lote/posicao")
def salvar_posicao_em_massa(
    body: EdicaoPosicaoLoteBody,
    temporada: int = Query(default=2026, ge=2020, le=2100),
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode editar jogadores.",
        )
    pos = body.posicaoExibicao.strip().upper()
    if pos not in POSICOES_VALIDAS:
        raise HTTPException(
            status_code=400,
            detail=f"Posição inválida. Use uma de: {', '.join(sorted(POSICOES_VALIDAS))}.",
        )

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    itens_limpos: list[tuple[int, str]] = []
    vistos: set[int] = set()
    for item in body.itens:
        jid = int(item.idJogador)
        nome = item.nomeExibicao.strip()
        if not nome or jid in vistos:
            continue
        vistos.add(jid)
        itens_limpos.append((jid, nome))

    if not itens_limpos:
        raise HTTPException(status_code=400, detail="Nenhum jogador válido informado.")

    with _LOCK:
        con = get_con()
        ids = [jid for jid, _ in itens_limpos]
        placeholders = ", ".join(["?"] * len(ids))
        if int(temporada) == 2026:
            con.execute(
                f"DELETE FROM resenha_fc_jogadores WHERE id_jogador IN ({placeholders})", ids
            )
            con.executemany(
                """
                INSERT INTO resenha_fc_jogadores (id_jogador, nome_exibicao, posicao_exibicao, atualizado_em)
                VALUES (?, ?, ?, ?)
                """,
                [(jid, nome, pos, agora) for jid, nome in itens_limpos],
            )
            edicoes = listar_edicoes_db(2026)
            sincronizar_bootstrap_local(edicoes)
        else:
            con.execute(
                f"DELETE FROM resenha_fc_jogadores_temporada WHERE temporada = ? AND id_jogador IN ({placeholders})",
                [int(temporada), *ids],
            )
            con.executemany(
                """
                INSERT INTO resenha_fc_jogadores_temporada (
                    id_registro, temporada, id_jogador, nome_exibicao, posicao_exibicao, atualizado_em
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                [
                    (f"{int(temporada)}_{jid}", int(temporada), jid, nome, pos, agora)
                    for jid, nome in itens_limpos
                ],
            )
            edicoes = listar_edicoes_db(temporada)

    return {
        "ok": True,
        "temporada": temporada,
        "atualizados": len(itens_limpos),
        "edicoes": [edicoes[jid] for jid, _ in itens_limpos if jid in edicoes],
    }


@app.put("/api/jogadores/{id_jogador}")
def salvar_edicao(
    id_jogador: int,
    body: EdicaoJogadorBody,
    temporada: int = Query(default=2026, ge=2020, le=2100),
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode editar jogadores.",
        )
    nome = body.nomeExibicao.strip()
    pos = body.posicaoExibicao.strip().upper()
    if not nome:
        raise HTTPException(status_code=400, detail="Informe um nome válido.")
    if pos not in POSICOES_VALIDAS:
        raise HTTPException(
            status_code=400,
            detail=f"Posição inválida. Use uma de: {', '.join(sorted(POSICOES_VALIDAS))}.",
        )

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    with _LOCK:
        con = get_con()
        if int(temporada) == 2026:
            con.execute("DELETE FROM resenha_fc_jogadores WHERE id_jogador = ?", [id_jogador])
            con.execute(
                """
                INSERT INTO resenha_fc_jogadores (id_jogador, nome_exibicao, posicao_exibicao, atualizado_em)
                VALUES (?, ?, ?, ?)
                """,
                [id_jogador, nome, pos, agora],
            )
            edicoes = listar_edicoes_db(2026)
            sincronizar_bootstrap_local(edicoes)
        else:
            id_reg = f"{int(temporada)}_{id_jogador}"
            con.execute(
                "DELETE FROM resenha_fc_jogadores_temporada WHERE id_registro = ?", [id_reg]
            )
            con.execute(
                """
                INSERT INTO resenha_fc_jogadores_temporada (
                    id_registro, temporada, id_jogador, nome_exibicao, posicao_exibicao, atualizado_em
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                [id_reg, int(temporada), id_jogador, nome, pos, agora],
            )
            edicoes = listar_edicoes_db(temporada)

    return {
        "ok": True,
        "temporada": temporada,
        "edicao": edicoes[id_jogador],
    }


@app.delete("/api/jogadores/{id_jogador}")
def remover_edicao(
    id_jogador: int,
    temporada: int = Query(default=2026, ge=2020, le=2100),
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode restaurar jogadores.",
        )
    with _LOCK:
        con = get_con()
        if int(temporada) == 2026:
            con.execute("DELETE FROM resenha_fc_jogadores WHERE id_jogador = ?", [id_jogador])
            edicoes = listar_edicoes_db(2026)
            sincronizar_bootstrap_local(edicoes)
        else:
            id_reg = f"{int(temporada)}_{id_jogador}"
            con.execute(
                "DELETE FROM resenha_fc_jogadores_temporada WHERE id_registro = ?", [id_reg]
            )
    return {"ok": True, "temporada": temporada, "idJogador": id_jogador}


@app.get("/api/escalacoes")
def get_escalacoes(
    usuarioId: str = Query(default="principal"),
    temporada: int = Query(default=2026),
) -> dict[str, Any]:
    uid = normalizar_usuario_id(usuarioId)
    with _LOCK:
        escalacoes = listar_escalacoes_db(uid, temporada)
    return {
        "ok": True,
        "usuarioId": uid,
        "temporada": temporada,
        "escalacoes": escalacoes,
    }


@app.put("/api/escalacoes/{rodada}")
def salvar_escalacao_rodada(rodada: int, body: EscalacaoRodadaBody) -> dict[str, Any]:
    if rodada != body.rodada:
        body = body.model_copy(update={"rodada": rodada})
    uid = normalizar_usuario_id(body.usuarioId)
    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    with _LOCK:
        con = get_con()
        _upsert_escalacao(con, uid, body, agora)
        escalacoes = listar_escalacoes_db(uid, body.temporada)
    return {
        "ok": True,
        "usuarioId": uid,
        "rodada": rodada,
        "atualizadoEm": agora.isoformat(),
        "totalEscalacoes": len(escalacoes),
    }


def _obter_rodada_referencia_db(
    con: duckdb.DuckDBPyConnection, temporada: int = 2026
) -> int:
    """Retorna a rodada atual da conta principal (ADMIN_EMAIL) como referência global."""
    row_admin = con.execute(
        "SELECT usuario_id FROM resenha_fc_usuarios WHERE LOWER(email) = ? LIMIT 1",
        [ADMIN_EMAIL],
    ).fetchone()
    admin_uid = str(row_admin[0]) if row_admin and row_admin[0] else "stefanobrunofaria"
    row_prog = con.execute(
        "SELECT rodada_atual FROM resenha_fc_progresso WHERE usuario_id = ? AND temporada = ? LIMIT 1",
        [admin_uid, int(temporada)],
    ).fetchone()
    if not row_prog or row_prog[0] is None:
        return 1
    return max(1, min(39, int(row_prog[0])))


@app.get("/api/rodada-referencia")
def get_rodada_referencia(temporada: int = Query(default=2026)) -> dict[str, Any]:
    with _LOCK:
        con = get_con()
        rod_ref = _obter_rodada_referencia_db(con, temporada)
    return {
        "ok": True,
        "temporada": int(temporada),
        "rodadaReferencia": rod_ref,
    }


@app.get("/api/progresso")
def get_progresso(
    usuarioId: str = Query(default="principal"),
    temporada: int = Query(default=2026),
) -> dict[str, Any]:
    uid = normalizar_usuario_id(usuarioId)
    with _LOCK:
        con = get_con()
        rod_ref = _obter_rodada_referencia_db(con, temporada)
        row = con.execute(
            """
            SELECT
                usuario_id,
                temporada,
                rodada_atual,
                confirmada_rodada_atual,
                caixa,
                patrimonio,
                pontos_acumulados,
                estado_json,
                CAST(atualizado_em AS VARCHAR)
            FROM resenha_fc_progresso
            WHERE usuario_id = ? AND temporada = ?
            """,
            [uid, temporada],
        ).fetchone()
        escalacoes = listar_escalacoes_db(uid, temporada)

    if not row:
        return {
            "ok": True,
            "encontrado": False,
            "usuarioId": uid,
            "temporada": temporada,
            "rodadaReferencia": rod_ref,
            "estado": None,
            "atualizadoEm": None,
            "escalacoes": escalacoes,
        }

    return {
        "ok": True,
        "encontrado": True,
        "usuarioId": str(row[0]),
        "temporada": int(row[1]),
        "rodadaAtual": int(row[2]),
        "rodadaReferencia": rod_ref,
        "confirmadaRodadaAtual": bool(row[3]),
        "caixa": float(row[4]),
        "patrimonio": float(row[5]),
        "pontosAcumulados": float(row[6]),
        "estado": _safe_json_loads(row[7], None),
        "atualizadoEm": str(row[8]) if row[8] else None,
        "escalacoes": escalacoes,
    }


@app.put("/api/progresso")
def salvar_progresso(body: SalvarProgressoBody) -> dict[str, Any]:
    uid = normalizar_usuario_id(body.usuarioId)
    agora = datetime.now(timezone.utc).replace(tzinfo=None)

    # Nunca guarda rodadasReveladas pesadas no banco (são recarregadas sob demanda dos JSONs)
    estado_compacto = dict(body.estado)
    estado_compacto["rodadasReveladas"] = {}
    estado_json = json.dumps(estado_compacto, ensure_ascii=False, separators=(",", ":"))

    with _LOCK:
        con = get_con()
        con.execute(
            "DELETE FROM resenha_fc_progresso WHERE usuario_id = ? AND temporada = ?",
            [uid, int(body.temporada)],
        )
        con.execute(
            """
            INSERT INTO resenha_fc_progresso (
                usuario_id,
                temporada,
                rodada_atual,
                confirmada_rodada_atual,
                caixa,
                patrimonio,
                pontos_acumulados,
                estado_json,
                atualizado_em
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                uid,
                int(body.temporada),
                int(body.rodadaAtual),
                bool(body.confirmadaRodadaAtual),
                float(body.caixa),
                float(body.patrimonio),
                float(body.pontosAcumulados),
                estado_json,
                agora,
            ],
        )

        for esc in body.escalacoes:
            _upsert_escalacao(con, uid, esc, agora)

        escalacoes = listar_escalacoes_db(uid, body.temporada)
        rod_ref = _obter_rodada_referencia_db(con, body.temporada)

    return {
        "ok": True,
        "usuarioId": uid,
        "temporada": int(body.temporada),
        "rodadaAtual": int(body.rodadaAtual),
        "rodadaReferencia": rod_ref,
        "atualizadoEm": agora.isoformat(),
        "totalEscalacoes": len(escalacoes),
    }


@app.delete("/api/progresso")
def apagar_progresso(
    usuarioId: str = Query(default="principal"),
    temporada: int = Query(default=2026),
) -> dict[str, Any]:
    uid = normalizar_usuario_id(usuarioId)
    with _LOCK:
        con = get_con()
        con.execute(
            "DELETE FROM resenha_fc_progresso WHERE usuario_id = ? AND temporada = ?",
            [uid, temporada],
        )
        con.execute(
            "DELETE FROM resenha_fc_escalacoes WHERE usuario_id = ? AND temporada = ?",
            [uid, temporada],
        )
    return {"ok": True, "usuarioId": uid, "temporada": temporada}


@app.post("/api/rodadas/{rodada}/pontuacao")
def registrar_pontuacao_comunidade(rodada: int, body: PontuacaoComunidadeBody) -> dict[str, Any]:
    if rodada < 1 or rodada > 38:
        raise HTTPException(status_code=400, detail="Rodada inválida.")
    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    with _LOCK:
        con = get_con()
        con.execute("DELETE FROM resenha_fc_pontuacoes_rodada WHERE id_registro = ?", [body.idRegistro])
        con.execute(
            """
            INSERT INTO resenha_fc_pontuacoes_rodada (id_registro, rodada, pontos, patrimonio, criado_em)
            VALUES (?, ?, ?, ?, ?)
            """,
            [body.idRegistro, rodada, float(body.pontos), float(body.patrimonio), agora],
        )
        rows = con.execute(
            "SELECT pontos FROM resenha_fc_pontuacoes_rodada WHERE rodada = ?", [rodada]
        ).fetchall()
    return {"ok": True, "rodada": rodada, "pontuacoes": [float(r[0]) for r in rows]}


@app.post("/api/auth/register")
def registrar_usuario(body: CadastroUsuarioBody) -> dict[str, Any]:
    nome = body.nome.strip()
    email = body.email.strip().lower()
    data_nasc = body.dataNascimento.strip()
    clube = body.clubeCoracao.strip()
    whatsapp = body.whatsapp.strip()

    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        raise HTTPException(status_code=400, detail="Informe um e-mail válido.")

    erro_senha = _validar_senha_forte(body.senha)
    if erro_senha:
        raise HTTPException(status_code=400, detail=erro_senha)

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    primeiro_nome = nome.split()[0] if nome else "Meu"
    nome_time_default = f"Resenha de {primeiro_nome}"
    sigla_default = re.sub(r"[^A-Za-z]", "", nome.upper())[:3] or "RFC"

    with _LOCK:
        con = get_con()
        existente = con.execute(
            "SELECT COALESCE(primeiro_acesso, FALSE) FROM resenha_fc_usuarios WHERE LOWER(email) = ?",
            [email],
        ).fetchone()
        if existente:
            if bool(existente[0]):
                raise HTTPException(
                    status_code=409,
                    detail="Este e-mail já está pré-cadastrado! Volte para o login para definir sua senha no primeiro acesso.",
                )
            raise HTTPException(status_code=409, detail="Já existe uma conta cadastrada com este e-mail.")

        usuario_id = _gerar_usuario_id_unico(con, email, nome)
        senha_hash = _hash_senha(body.senha)
        eh_admin = email == ADMIN_EMAIL
        con.execute(
            """
            INSERT INTO resenha_fc_usuarios (
                usuario_id, nome, email, data_nascimento, clube_coracao, whatsapp,
                senha_hash, foto_url, nome_time, sigla_time,
                escudo_cor_primaria, escudo_cor_secundaria, escudo_url,
                is_admin, primeiro_acesso, criado_em, atualizado_em
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                usuario_id,
                nome,
                email,
                data_nasc,
                clube,
                whatsapp,
                senha_hash,
                None,
                nome_time_default,
                sigla_default,
                "#16A34A",
                "#FACC15",
                None,
                eh_admin,
                False,
                agora,
                agora,
            ],
        )
        row = con.execute(
            f"SELECT {USUARIO_SELECT_COLS} FROM resenha_fc_usuarios WHERE usuario_id = ?",
            [usuario_id],
        ).fetchone()

    return {"ok": True, "usuario": _serializar_usuario_row(row)}


@app.get("/api/auth/check-first-access")
def verificar_primeiro_acesso(identificador: str = Query(default="")) -> dict[str, Any]:
    ident = identificador.strip().lower()
    if not ident:
        return {"primeiroAcesso": False}
    ident_norm = normalizar_usuario_id(ident)
    with _LOCK:
        con = get_con()
        row = con.execute(
            """
            SELECT email, nome, COALESCE(primeiro_acesso, FALSE), COALESCE(senha_hash, '')
            FROM resenha_fc_usuarios
            WHERE LOWER(email) = ? OR LOWER(usuario_id) = ?
            LIMIT 1
            """,
            [ident, ident_norm],
        ).fetchone()
    if not row:
        return {"primeiroAcesso": False}
    eh_primeiro = bool(row[2]) or not str(row[3]).strip()
    return {
        "primeiroAcesso": eh_primeiro,
        "email": str(row[0]),
        "nome": str(row[1]),
    }


@app.post("/api/auth/login")
def autenticar_usuario(body: LoginUsuarioBody) -> dict[str, Any]:
    ident = body.identificador.strip().lower()
    ident_norm = normalizar_usuario_id(ident)
    with _LOCK:
        con = get_con()
        row = con.execute(
            f"""
            SELECT {USUARIO_SELECT_COLS}, COALESCE(senha_hash, ''), COALESCE(auth_provider, 'local')
            FROM resenha_fc_usuarios
            WHERE LOWER(email) = ? OR LOWER(usuario_id) = ? OR LOWER(nome) = ?
            LIMIT 1
            """,
            [ident, ident_norm, ident],
        ).fetchone()

    if not row:
        raise HTTPException(status_code=401, detail="E-mail/usuário ou senha inválidos.")

    senha_armazenada = str(row[-2]).strip()
    provedor = str(row[-1]).strip().lower()
    primeiro_acesso = bool(row[13])
    if primeiro_acesso:
        return {
            "ok": False,
            "primeiroAcesso": True,
            "email": str(row[2]),
            "nome": str(row[1]),
        }

    if not senha_armazenada and provedor == "google":
        raise HTTPException(
            status_code=401,
            detail="Esta conta foi criada com Google. Clique no botão Google para entrar.",
        )

    if not body.senha or not _verificar_senha(body.senha, senha_armazenada):
        raise HTTPException(status_code=401, detail="E-mail/usuário ou senha inválidos.")

    return {"ok": True, "usuario": _serializar_usuario_row(row)}


@app.post("/api/auth/google")
def autenticar_google(body: GoogleAuthBody) -> dict[str, Any]:
    email = body.email.strip().lower()
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        raise HTTPException(status_code=400, detail="Informe um e-mail Google válido.")

    nome_google = body.nome.strip() or email.split("@", 1)[0].replace(".", " ").title()
    agora = datetime.now(timezone.utc).replace(tzinfo=None)

    with _LOCK:
        con = get_con()
        row = con.execute(
            f"""
            SELECT {USUARIO_SELECT_COLS}
            FROM resenha_fc_usuarios
            WHERE LOWER(email) = ? OR (google_sub IS NOT NULL AND google_sub = ?)
            LIMIT 1
            """,
            [email, body.googleSub or ""],
        ).fetchone()

        if row:
            usuario = _serializar_usuario_row(row)
            tem_complemento = bool(
                usuario["clubeCoracao"] and usuario["whatsapp"] and usuario["dataNascimento"]
            )
            if tem_complemento and not usuario["primeiroAcesso"]:
                # Atualiza foto/google_sub se ainda não preenchidos e faz login direto
                foto_final = usuario["fotoUrl"] or body.fotoUrl
                con.execute(
                    """
                    UPDATE resenha_fc_usuarios
                    SET foto_url = ?, google_sub = COALESCE(google_sub, ?), atualizado_em = ?
                    WHERE usuario_id = ?
                    """,
                    [foto_final, body.googleSub, agora, usuario["usuarioId"]],
                )
                atualizado = con.execute(
                    f"SELECT {USUARIO_SELECT_COLS} FROM resenha_fc_usuarios WHERE usuario_id = ?",
                    [usuario["usuarioId"]],
                ).fetchone()
                return {
                    "ok": True,
                    "precisaCompletar": False,
                    "usuario": _serializar_usuario_row(atualizado),
                }

            return {
                "ok": True,
                "precisaCompletar": True,
                "perfilGoogle": {
                    "email": usuario["email"],
                    "nome": usuario["nome"] or nome_google,
                    "fotoUrl": usuario["fotoUrl"] or body.fotoUrl,
                    "googleSub": body.googleSub,
                    "dataNascimento": usuario["dataNascimento"],
                    "clubeCoracao": usuario["clubeCoracao"],
                    "whatsapp": usuario["whatsapp"],
                },
            }

    return {
        "ok": True,
        "precisaCompletar": True,
        "perfilGoogle": {
            "email": email,
            "nome": nome_google,
            "fotoUrl": body.fotoUrl,
            "googleSub": body.googleSub,
            "dataNascimento": "",
            "clubeCoracao": "",
            "whatsapp": "",
        },
    }


@app.post("/api/auth/google/complete")
def concluir_cadastro_google(body: GoogleCompleteBody) -> dict[str, Any]:
    email = body.email.strip().lower()
    nome = body.nome.strip()
    data_nasc = body.dataNascimento.strip()
    clube = body.clubeCoracao.strip()
    whatsapp = body.whatsapp.strip()

    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        raise HTTPException(status_code=400, detail="Informe um e-mail válido.")
    if len(nome) < 2:
        raise HTTPException(status_code=400, detail="Informe seu nome completo.")

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    primeiro_nome = nome.split()[0] if nome else "Meu"
    nome_time_default = f"Resenha de {primeiro_nome}"
    sigla_default = re.sub(r"[^A-Za-z]", "", nome.upper())[:3] or "RFC"

    with _LOCK:
        con = get_con()
        existente = con.execute(
            "SELECT usuario_id, foto_url, nome_time, sigla_time FROM resenha_fc_usuarios WHERE LOWER(email) = ?",
            [email],
        ).fetchone()

        if existente:
            uid = str(existente[0])
            foto_final = body.fotoUrl or (str(existente[1]) if existente[1] else None)
            con.execute(
                """
                UPDATE resenha_fc_usuarios
                SET
                    nome = ?,
                    data_nascimento = ?,
                    clube_coracao = ?,
                    whatsapp = ?,
                    foto_url = ?,
                    google_sub = COALESCE(google_sub, ?),
                    auth_provider = 'google',
                    primeiro_acesso = FALSE,
                    is_admin = ?,
                    atualizado_em = ?
                WHERE usuario_id = ?
                """,
                [
                    nome,
                    data_nasc,
                    clube,
                    whatsapp,
                    foto_final,
                    body.googleSub,
                    email == ADMIN_EMAIL,
                    agora,
                    uid,
                ],
            )
        else:
            uid = _gerar_usuario_id_unico(con, email, nome)
            con.execute(
                """
                INSERT INTO resenha_fc_usuarios (
                    usuario_id, nome, email, data_nascimento, clube_coracao, whatsapp,
                    senha_hash, foto_url, nome_time, sigla_time,
                    escudo_cor_primaria, escudo_cor_secundaria, escudo_url,
                    is_admin, primeiro_acesso, auth_provider, google_sub,
                    criado_em, atualizado_em
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    uid,
                    nome,
                    email,
                    data_nasc,
                    clube,
                    whatsapp,
                    "",
                    body.fotoUrl,
                    nome_time_default,
                    sigla_default,
                    "#16A34A",
                    "#FACC15",
                    None,
                    email == ADMIN_EMAIL,
                    False,
                    "google",
                    body.googleSub,
                    agora,
                    agora,
                ],
            )

        row = con.execute(
            f"SELECT {USUARIO_SELECT_COLS} FROM resenha_fc_usuarios WHERE usuario_id = ?",
            [uid],
        ).fetchone()

    return {"ok": True, "usuario": _serializar_usuario_row(row)}


@app.post("/api/auth/first-access-password")
def definir_senha_primeiro_acesso(body: PrimeiroAcessoSenhaBody) -> dict[str, Any]:
    ident = body.identificador.strip().lower()
    ident_norm = normalizar_usuario_id(ident)
    erro_senha = _validar_senha_forte(body.novaSenha)
    if erro_senha:
        raise HTTPException(status_code=400, detail=erro_senha)

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    with _LOCK:
        con = get_con()
        row = con.execute(
            """
            SELECT usuario_id, nome, COALESCE(primeiro_acesso, FALSE), COALESCE(senha_hash, '')
            FROM resenha_fc_usuarios
            WHERE LOWER(email) = ? OR LOWER(usuario_id) = ?
            LIMIT 1
            """,
            [ident, ident_norm],
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Conta não encontrada.")
        if not bool(row[2]) and str(row[3]).strip():
            raise HTTPException(
                status_code=400,
                detail="Esta conta já possui senha cadastrada. Faça login normalmente.",
            )

        uid = str(row[0])
        nome_final = (body.nome or "").strip() or str(row[1])
        novo_hash = _hash_senha(body.novaSenha)
        con.execute(
            """
            UPDATE resenha_fc_usuarios
            SET nome = ?, senha_hash = ?, primeiro_acesso = FALSE, atualizado_em = ?
            WHERE usuario_id = ?
            """,
            [nome_final, novo_hash, agora, uid],
        )
        atualizado = con.execute(
            f"SELECT {USUARIO_SELECT_COLS} FROM resenha_fc_usuarios WHERE usuario_id = ?",
            [uid],
        ).fetchone()

    return {"ok": True, "usuario": _serializar_usuario_row(atualizado)}


@app.put("/api/auth/profile")
def atualizar_perfil_usuario(body: AtualizarPerfilBody) -> dict[str, Any]:
    uid = normalizar_usuario_id(body.usuarioId)
    nome = body.nome.strip()
    email = body.email.strip().lower()
    if len(nome) < 2:
        raise HTTPException(status_code=400, detail="Informe um nome válido.")
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        raise HTTPException(status_code=400, detail="Informe um e-mail válido.")

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    sigla = re.sub(r"[^A-Za-z0-9]", "", (body.siglaTime or "").upper())[:3] or "RFC"
    nome_time = (body.nomeTime or "").strip() or f"Time de {nome.split()[0]}"

    with _LOCK:
        con = get_con()
        atual = con.execute(
            "SELECT usuario_id, email, COALESCE(senha_hash, '') FROM resenha_fc_usuarios WHERE usuario_id = ?",
            [uid],
        ).fetchone()
        if not atual:
            raise HTTPException(status_code=404, detail="Usuário não encontrado.")

        conflito = con.execute(
            "SELECT 1 FROM resenha_fc_usuarios WHERE LOWER(email) = ? AND usuario_id != ?",
            [email, uid],
        ).fetchone()
        if conflito:
            raise HTTPException(status_code=409, detail="Este e-mail já está em uso por outra conta.")

        senha_hash_final = str(atual[2])
        if body.novaSenha and body.novaSenha.strip():
            if not body.senhaAtual or not _verificar_senha(body.senhaAtual, senha_hash_final):
                raise HTTPException(status_code=400, detail="Senha atual incorreta.")
            erro_senha = _validar_senha_forte(body.novaSenha)
            if erro_senha:
                raise HTTPException(status_code=400, detail=erro_senha)
            senha_hash_final = _hash_senha(body.novaSenha)

        eh_admin = email == ADMIN_EMAIL
        con.execute(
            """
            UPDATE resenha_fc_usuarios
            SET
                nome = ?,
                email = ?,
                data_nascimento = ?,
                clube_coracao = ?,
                whatsapp = ?,
                foto_url = ?,
                nome_time = ?,
                sigla_time = ?,
                escudo_cor_primaria = ?,
                escudo_cor_secundaria = ?,
                escudo_url = ?,
                senha_hash = ?,
                is_admin = ?,
                atualizado_em = ?
            WHERE usuario_id = ?
            """,
            [
                nome,
                email,
                body.dataNascimento.strip(),
                body.clubeCoracao.strip(),
                body.whatsapp.strip(),
                body.fotoUrl,
                nome_time,
                sigla,
                body.escudoCorPrimaria.strip() or "#16A34A",
                body.escudoCorSecundaria.strip() or "#FACC15",
                body.escudoUrl,
                senha_hash_final,
                eh_admin,
                agora,
                uid,
            ],
        )
        atualizado = con.execute(
            f"SELECT {USUARIO_SELECT_COLS} FROM resenha_fc_usuarios WHERE usuario_id = ?",
            [uid],
        ).fetchone()

    return {"ok": True, "usuario": _serializar_usuario_row(atualizado)}


@app.get("/api/auth/check-team-name")
def verificar_nome_time(
    nome: str = Query(default=""),
    usuarioId: str = Query(default=""),
) -> dict[str, Any]:
    limpo = re.sub(r"\s+", " ", nome.strip())
    if len(limpo) < 3 or len(limpo) > 25:
        return {"disponivel": False, "motivo": "O nome deve ter entre 3 e 25 caracteres."}
    uid = normalizar_usuario_id(usuarioId) if usuarioId.strip() else ""
    with _LOCK:
        con = get_con()
        conflito = con.execute(
            """
            SELECT 1
            FROM resenha_fc_usuarios
            WHERE LOWER(TRIM(COALESCE(nome_time, ''))) = ?
              AND COALESCE(time_criado, FALSE) = TRUE
              AND (? = '' OR usuario_id != ?)
            LIMIT 1
            """,
            [limpo.lower(), uid, uid],
        ).fetchone()
    if conflito:
        return {"disponivel": False, "motivo": "Este nome de time já está em uso."}
    return {"disponivel": True}


@app.put("/api/auth/team")
def salvar_time_usuario(body: SalvarTimeBody) -> dict[str, Any]:
    uid = normalizar_usuario_id(body.usuarioId)
    nome_time = re.sub(r"\s+", " ", body.nomeTime.strip())
    sigla = re.sub(r"[^A-Za-z]", "", body.siglaTime.strip().upper())

    if len(nome_time) < 3 or len(nome_time) > 25:
        raise HTTPException(
            status_code=400, detail="O nome do time deve ter entre 3 e 25 caracteres."
        )
    if len(sigla) != 3:
        raise HTTPException(
            status_code=400, detail="A sigla do time deve conter exatamente 3 letras (A-Z)."
        )

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    with _LOCK:
        con = get_con()
        existe_user = con.execute(
            "SELECT 1 FROM resenha_fc_usuarios WHERE usuario_id = ?", [uid]
        ).fetchone()
        if not existe_user:
            raise HTTPException(status_code=404, detail="Usuário não encontrado.")

        conflito = con.execute(
            """
            SELECT 1
            FROM resenha_fc_usuarios
            WHERE LOWER(TRIM(COALESCE(nome_time, ''))) = ?
              AND COALESCE(time_criado, FALSE) = TRUE
              AND usuario_id != ?
            LIMIT 1
            """,
            [nome_time.lower(), uid],
        ).fetchone()
        if conflito:
            raise HTTPException(
                status_code=409,
                detail="Já existe um time cadastrado com este nome. Escolha outro nome.",
            )

        cor_p = body.uniformeCorPrimaria.strip() or "#16A34A"
        cor_s = body.uniformeCorSecundaria.strip() or "#EAB308"
        cor_g = body.uniformeCorGola.strip() or cor_s
        cor_c = body.uniformeCorCalcao.strip() or cor_p

        con.execute(
            """
            UPDATE resenha_fc_usuarios
            SET
                nome_time = ?,
                sigla_time = ?,
                escudo_cor_primaria = ?,
                escudo_cor_secundaria = ?,
                uniforme_formato = ?,
                escudo_modelo = ?,
                uniforme_cor_primaria = ?,
                uniforme_cor_secundaria = ?,
                uniforme_cor_gola = ?,
                uniforme_cor_calcao = ?,
                patrocinador_id = ?,
                time_criado = TRUE,
                atualizado_em = ?
            WHERE usuario_id = ?
            """,
            [
                nome_time,
                sigla,
                cor_p,
                cor_s,
                body.uniformeFormato.strip() or "listrada_vertical",
                int(body.escudoModelo),
                cor_p,
                cor_s,
                cor_g,
                cor_c,
                body.patrocinadorId.strip() or "nenhum",
                agora,
                uid,
            ],
        )
        atualizado = con.execute(
            f"SELECT {USUARIO_SELECT_COLS} FROM resenha_fc_usuarios WHERE usuario_id = ?",
            [uid],
        ).fetchone()

    return {"ok": True, "usuario": _serializar_usuario_row(atualizado)}


@app.post("/api/auth/forgot-password")
def recuperar_senha(body: RecuperarSenhaBody) -> dict[str, Any]:
    email = body.email.strip().lower()
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        raise HTTPException(status_code=400, detail="Informe um e-mail válido.")
    return {
        "ok": True,
        "mensagem": "Se o e-mail estiver cadastrado, enviaremos as instruções de recuperação em instantes.",
    }


@app.get("/api/rodadas/{rodada}/comunidade")
def listar_comunidade_rodada(rodada: int) -> dict[str, Any]:
    if rodada < 1 or rodada > 38:
        raise HTTPException(status_code=400, detail="Rodada inválida.")
    with _LOCK:
        con = get_con()
        rows = con.execute(
            "SELECT pontos FROM resenha_fc_pontuacoes_rodada WHERE rodada = ?", [rodada]
        ).fetchall()
    return {"rodada": rodada, "pontuacoes": [float(r[0]) for r in rows]}


# ==================== LIGAS DO RESENHA FC ====================

LIGA_NACIONAL_ID = "liga_nacional_2026"
TIPOS_LIGA_CRIAVEIS = {"pontos_corridos", "mata_mata", "personalizada"}
LIMITE_POR_MODALIDADE = 3
LIMITE_TOTAL_LIGAS = 10
ROTULO_TIPO_LIGA_API = {
    "nacional": "Liga Nacional",
    "pontos_corridos": "Pontos Corridos",
    "mata_mata": "Mata-Mata",
    "personalizada": "Campeonato Personalizado",
}


class CriarLigaBody(BaseModel):
    usuarioId: str = Field(..., min_length=1, max_length=60)
    nome: str = Field(..., min_length=3, max_length=40)
    tipo: str = Field(..., min_length=3, max_length=30)
    visibilidade: str = Field(..., min_length=6, max_length=12)
    rodadaInicio: int = Field(default=1, ge=1, le=38)
    duracaoRodadas: int = Field(default=38, ge=1, le=38)
    maxParticipantes: int | None = Field(default=None, ge=4, le=32)


class EntrarLigaBody(BaseModel):
    usuarioId: str = Field(..., min_length=1, max_length=60)
    codigoConvite: str = Field(default="", max_length=20)
    ligaId: str = Field(default="", max_length=80)


class ResponderSolicitacaoBody(BaseModel):
    criadorUsuarioId: str = Field(..., min_length=1, max_length=60)
    acao: str = Field(..., min_length=5, max_length=12)  # 'aceitar' | 'recusar'


class ApurarRodadaGlobalBody(BaseModel):
    rodada: int = Field(..., ge=1, le=38)
    temporada: int = Field(default=2026, ge=2020, le=2035)
    dadosRodada: dict[str, Any]
    calibracaoK: float = Field(default=0.36, gt=0.0, lt=5.0)
    catalogoJogadores: list[dict[str, Any]]
    catalogoTecnicos: list[dict[str, Any]]


class CriarTransferenciaMercadoBody(BaseModel):
    idJogador: int = Field(..., ge=1)
    temporada: int = Field(default=2026, ge=2020, le=2035)
    rodadaEfetiva: int = Field(..., ge=1, le=38)
    idClubeOrigem: int | None = Field(default=None)
    tipo: str = Field(..., min_length=6, max_length=12)  # 'nacional' | 'vendido'
    idClubeDestino: int | None = Field(default=None)
    precoInicialOverride: float | None = Field(default=None, ge=1.0, le=30.0)
    jogadorSnapshot: dict[str, Any] | None = Field(default=None)


class GolSumulaItem(BaseModel):
    idJogador: int = Field(..., ge=1)
    idClube: int = Field(..., ge=1)
    quantidade: int = Field(default=1, ge=1, le=10)


class CartaoSumulaItem(BaseModel):
    idJogador: int = Field(..., ge=1)
    idClube: int = Field(..., ge=1)
    tipo: str = Field(..., min_length=7, max_length=10)  # 'amarelo' | 'vermelho'


class SalvarSumulaBody(BaseModel):
    temporada: int = Field(default=2026, ge=2020, le=2035)
    rodada: int = Field(..., ge=1, le=38)
    golsMandante: int | None = Field(default=None, ge=0, le=30)
    golsVisitante: int | None = Field(default=None, ge=0, le=30)
    gols: list[GolSumulaItem] = Field(default_factory=list)
    cartoes: list[CartaoSumulaItem] = Field(default_factory=list)


class AtualizarCalendarioJogoBody(BaseModel):
    temporada: int = Field(default=2026, ge=2020, le=2035)
    rodada: int = Field(..., ge=1, le=38)
    valido: bool


TIPOS_TRANSFERENCIA_MERCADO = {"nacional", "vendido"}
TIPOS_CARTAO_VALIDOS = {"amarelo", "vermelho"}


VISIBILIDADES_LIGA_VALIDAS = {"publica", "privada"}
FECHAMENTO_MERCADO_ANTES_MINUTOS = 60
TAXA_VALORIZACAO = 0.15
TETO_VALORIZACAO = 2.5
PISO_PRECO = 1.0
ORCAMENTO_INICIAL = 100.0
TOTAL_RODADAS_TEMPORADA = 38


def _gerar_codigo_convite(con: duckdb.DuckDBPyConnection) -> str:
    alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    for _ in range(30):
        cod = "".join(secrets.choice(alfabeto) for _ in range(6))
        existe = con.execute(
            "SELECT 1 FROM resenha_fc_ligas WHERE codigo_convite = ?", [cod]
        ).fetchone()
        if not existe:
            return cod
    return secrets.token_hex(3).upper()


def _garantir_liga_nacional(con: duckdb.DuckDBPyConnection, uid_extra: str | None = None) -> None:
    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    existe = con.execute(
        "SELECT 1 FROM resenha_fc_ligas WHERE liga_id = ?", [LIGA_NACIONAL_ID]
    ).fetchone()
    if not existe:
        con.execute(
            """
            INSERT INTO resenha_fc_ligas (
                liga_id, nome, tipo, visibilidade, codigo_convite, criador_usuario_id,
                rodada_inicio, duracao_rodadas, rodada_fim, max_participantes, criado_em
            )
            VALUES (?, 'Liga Nacional', 'nacional', 'publica', 'NACIONAL', 'sistema', 1, 38, 38, NULL, ?)
            """,
            [LIGA_NACIONAL_ID, agora],
        )

    # Inscreve automaticamente todos os usuários cadastrados na Liga Nacional
    users = [
        str(r[0])
        for r in con.execute("SELECT usuario_id FROM resenha_fc_usuarios").fetchall()
    ]
    if uid_extra and uid_extra not in users:
        users.append(uid_extra)

    if users:
        atuais = {
            str(r[0])
            for r in con.execute(
                "SELECT usuario_id FROM resenha_fc_liga_membros WHERE liga_id = ?",
                [LIGA_NACIONAL_ID],
            ).fetchall()
        }
        for uid in users:
            if uid not in atuais:
                con.execute(
                    """
                    INSERT INTO resenha_fc_liga_membros (liga_id, usuario_id, entrou_em)
                    VALUES (?, ?, ?)
                    """,
                    [LIGA_NACIONAL_ID, uid, agora],
                )


def _carregar_mapa_membros_ligas(
    con: duckdb.DuckDBPyConnection, usuario_ids: set[str]
) -> dict[str, dict[str, Any]]:
    if not usuario_ids:
        return {}
    ids_lista = sorted(usuario_ids)
    placeholders = ", ".join("?" for _ in ids_lista)

    users_rows = con.execute(
        f"""
        SELECT
            usuario_id, nome, nome_time, sigla_time,
            COALESCE(escudo_modelo, 1),
            COALESCE(uniforme_formato, 'listrada_vertical'),
            COALESCE(uniforme_cor_primaria, COALESCE(escudo_cor_primaria, '#16803C')),
            COALESCE(uniforme_cor_secundaria, COALESCE(escudo_cor_secundaria, '#EAB308')),
            COALESCE(uniforme_cor_gola, COALESCE(uniforme_cor_secundaria, '#EAB308')),
            COALESCE(uniforme_cor_calcao, COALESCE(uniforme_cor_primaria, '#16803C')),
            COALESCE(patrocinador_id, 'nenhum')
        FROM resenha_fc_usuarios
        WHERE usuario_id IN ({placeholders})
        """,
        ids_lista,
    ).fetchall()

    info: dict[str, dict[str, Any]] = {}
    for r in users_rows:
        uid = str(r[0])
        nome_user = str(r[1]) if r[1] else uid
        nome_time = str(r[2]).strip() if r[2] and str(r[2]).strip() else f"Time de {nome_user.split()[0]}"
        sigla = str(r[3]).strip().upper() if r[3] and str(r[3]).strip() else nome_time[:3].upper()
        info[uid] = {
            "usuarioId": uid,
            "nome": nome_user,
            "nomeTime": nome_time,
            "siglaTime": sigla,
            "escudoModelo": int(r[4]) if r[4] is not None else 1,
            "uniformeFormato": str(r[5]) if r[5] else "listrada_vertical",
            "uniformeCorPrimaria": str(r[6]) if r[6] else "#16803C",
            "uniformeCorSecundaria": str(r[7]) if r[7] else "#EAB308",
            "uniformeCorGola": str(r[8]) if r[8] else "#EAB308",
            "uniformeCorCalcao": str(r[9]) if r[9] else "#16803C",
            "patrocinadorId": str(r[10]) if r[10] else "nenhum",
            "pontosPorRodada": {},
            "pontosTotaisTemporada": 0.0,
            "patrimonioAtual": 100.0,
        }

    # Garante entrada mínima para qualquer usuario_id não presente em resenha_fc_usuarios
    for uid in ids_lista:
        if uid not in info:
            info[uid] = {
                "usuarioId": uid,
                "nome": uid,
                "nomeTime": uid,
                "siglaTime": uid[:3].upper(),
                "escudoModelo": 1,
                "uniformeFormato": "listrada_vertical",
                "uniformeCorPrimaria": "#16803C",
                "uniformeCorSecundaria": "#EAB308",
                "uniformeCorGola": "#EAB308",
                "uniformeCorCalcao": "#16803C",
                "patrocinadorId": "nenhum",
                "pontosPorRodada": {},
                "pontosTotaisTemporada": 0.0,
                "patrimonioAtual": 100.0,
            }

    # Carrega pontuações por rodada concluída
    esc_rows = con.execute(
        f"""
        SELECT usuario_id, rodada, pontos_total
        FROM resenha_fc_escalacoes
        WHERE temporada = 2026
          AND pontos_total IS NOT NULL
          AND usuario_id IN ({placeholders})
        ORDER BY rodada
        """,
        ids_lista,
    ).fetchall()
    for er in esc_rows:
        uid = str(er[0])
        rod = int(er[1])
        pts = float(er[2])
        if uid in info:
            info[uid]["pontosPorRodada"][rod] = round(pts, 2)

    # Carrega patrimônio e pontos acumulados do progresso salvo
    prog_rows = con.execute(
        f"""
        SELECT usuario_id, patrimonio, pontos_acumulados
        FROM resenha_fc_progresso
        WHERE temporada = 2026
          AND usuario_id IN ({placeholders})
        """,
        ids_lista,
    ).fetchall()
    for pr in prog_rows:
        uid = str(pr[0])
        if uid in info:
            if pr[1] is not None:
                info[uid]["patrimonioAtual"] = round(float(pr[1]), 2)
            if pr[2] is not None:
                info[uid]["pontosTotaisTemporada"] = round(float(pr[2]), 2)

    for uid, item in info.items():
        if item["pontosPorRodada"]:
            item["pontosTotaisTemporada"] = round(sum(item["pontosPorRodada"].values()), 2)

    return info


def _serializar_ligas(
    con: duckdb.DuckDBPyConnection,
    liga_rows: list[tuple[Any, ...]],
    visualizador_uid: str | None = None,
    ocultar_codigo_nao_membro: bool = False,
) -> list[dict[str, Any]]:
    if not liga_rows:
        return []
    liga_ids = [str(r[0]) for r in liga_rows]
    placeholders = ", ".join("?" for _ in liga_ids)
    membro_rows = con.execute(
        f"""
        SELECT liga_id, usuario_id, entrou_em
        FROM resenha_fc_liga_membros
        WHERE liga_id IN ({placeholders})
        ORDER BY entrou_em ASC, usuario_id ASC
        """,
        liga_ids,
    ).fetchall()

    # Busca solicitações pendentes apenas para ligas em que o visualizador é o criador
    ligas_do_criador = [
        str(r[0]) for r in liga_rows if visualizador_uid and str(r[4]) == visualizador_uid
    ]
    solicitacoes_por_liga: dict[str, list[tuple[str, str | None]]] = {}
    todos_uids: set[str] = set()

    if ligas_do_criador:
        ph_sol = ", ".join("?" for _ in ligas_do_criador)
        sol_rows = con.execute(
            f"""
            SELECT liga_id, usuario_id, criado_em
            FROM resenha_fc_liga_solicitacoes
            WHERE liga_id IN ({ph_sol}) AND status = 'pendente'
            ORDER BY criado_em ASC
            """,
            ligas_do_criador,
        ).fetchall()
        for sr in sol_rows:
            lid_s = str(sr[0])
            uid_s = str(sr[1])
            criado_s = sr[2].isoformat() if sr[2] else None
            solicitacoes_por_liga.setdefault(lid_s, []).append((uid_s, criado_s))
            todos_uids.add(uid_s)

    membros_por_liga: dict[str, list[tuple[str, str | None]]] = {}
    for mr in membro_rows:
        lid = str(mr[0])
        uid = str(mr[1])
        entrou = mr[2].isoformat() if mr[2] else None
        membros_por_liga.setdefault(lid, []).append((uid, entrou))
        todos_uids.add(uid)

    mapa_users = _carregar_mapa_membros_ligas(con, todos_uids)

    resultado: list[dict[str, Any]] = []
    for r in liga_rows:
        lid = str(r[0])
        membros_lista = []
        eh_membro_vis = False
        for uid, entrou in membros_por_liga.get(lid, []):
            if visualizador_uid and uid == visualizador_uid:
                eh_membro_vis = True
            base = mapa_users.get(uid)
            if base:
                membros_lista.append({**base, "entrouEm": entrou})

        sols_lista = []
        for uid_s, criado_s in solicitacoes_por_liga.get(lid, []):
            base_s = mapa_users.get(uid_s)
            if base_s:
                sols_lista.append({**base_s, "solicitadoEm": criado_s})

        vis = str(r[10]).strip().lower() if len(r) > 10 and r[10] else "publica"
        if vis not in VISIBILIDADES_LIGA_VALIDAS:
            vis = "publica"

        codigo_out = "" if (ocultar_codigo_nao_membro and not eh_membro_vis) else str(r[3])

        resultado.append(
            {
                "ligaId": lid,
                "nome": str(r[1]),
                "tipo": str(r[2]),
                "visibilidade": vis,
                "codigoConvite": codigo_out,
                "criadorUsuarioId": str(r[4]),
                "rodadaInicio": int(r[5]),
                "duracaoRodadas": int(r[6]),
                "rodadaFim": int(r[7]),
                "maxParticipantes": int(r[8]) if r[8] is not None else None,
                "criadoEm": r[9].isoformat() if r[9] else None,
                "membros": membros_lista,
                "solicitacoesPendentes": sols_lista,
            }
        )
    return resultado


def _contar_ligas_usuario_db(con: duckdb.DuckDBPyConnection, uid: str) -> dict[str, int]:
    rows = con.execute(
        """
        SELECT l.tipo, COUNT(*)
        FROM resenha_fc_liga_membros m
        JOIN resenha_fc_ligas l ON l.liga_id = m.liga_id
        WHERE m.usuario_id = ?
        GROUP BY l.tipo
        """,
        [uid],
    ).fetchall()
    cont = {"nacional": 0, "pontos_corridos": 0, "mata_mata": 0, "personalizada": 0, "total": 0}
    for tipo, qtd in rows:
        t = str(tipo)
        if t in cont:
            cont[t] = int(qtd)
            cont["total"] += int(qtd)
    return cont


@app.get("/api/ligas/notificacoes")
def listar_notificacoes_ligas(
    usuarioId: str = Query(..., min_length=1, max_length=60),
) -> dict[str, Any]:
    """Retorna solicitações pendentes nas ligas criadas pelo usuário (para o sino de notificações)."""
    uid = normalizar_usuario_id(usuarioId)
    with _LOCK:
        con = get_con()
        rows = con.execute(
            """
            SELECT
                s.liga_id,
                l.nome,
                l.tipo,
                s.usuario_id,
                s.criado_em
            FROM resenha_fc_liga_solicitacoes s
            JOIN resenha_fc_ligas l ON l.liga_id = s.liga_id
            WHERE l.criador_usuario_id = ?
              AND s.status = 'pendente'
            ORDER BY s.criado_em DESC
            """,
            [uid],
        ).fetchall()

        solicitante_uids = {str(r[3]) for r in rows}
        mapa_users = _carregar_mapa_membros_ligas(con, solicitante_uids)

    itens: list[dict[str, Any]] = []
    for r in rows:
        sol_uid = str(r[3])
        base = mapa_users.get(sol_uid)
        if not base:
            continue
        itens.append(
            {
                **base,
                "ligaId": str(r[0]),
                "nomeLiga": str(r[1]),
                "tipoLiga": str(r[2]),
                "solicitadoEm": r[4].isoformat() if r[4] else None,
            }
        )

    return {
        "ok": True,
        "totalPendentes": len(itens),
        "solicitacoes": itens,
    }


@app.get("/api/ligas")
def listar_ligas_usuario(usuarioId: str = Query(..., min_length=1, max_length=60)) -> dict[str, Any]:
    uid = normalizar_usuario_id(usuarioId)
    with _LOCK:
        con = get_con()
        _garantir_liga_nacional(con, uid)

        minhas_rows = con.execute(
            """
            SELECT l.liga_id, l.nome, l.tipo, l.codigo_convite, l.criador_usuario_id,
                   l.rodada_inicio, l.duracao_rodadas, l.rodada_fim, l.max_participantes,
                   l.criado_em, COALESCE(l.visibilidade, 'publica')
            FROM resenha_fc_ligas l
            JOIN resenha_fc_liga_membros m ON m.liga_id = l.liga_id
            WHERE m.usuario_id = ?
            ORDER BY CASE WHEN l.tipo = 'nacional' THEN 0 ELSE 1 END, l.criado_em DESC
            """,
            [uid],
        ).fetchall()

        # Apenas ligas PÚBLICAS ficam visíveis para solicitação de entrada; ligas privadas NUNCA aparecem aqui
        disponiveis_rows = con.execute(
            """
            SELECT l.liga_id, l.nome, l.tipo, l.codigo_convite, l.criador_usuario_id,
                   l.rodada_inicio, l.duracao_rodadas, l.rodada_fim, l.max_participantes,
                   l.criado_em, COALESCE(l.visibilidade, 'publica')
            FROM resenha_fc_ligas l
            WHERE l.tipo != 'nacional'
              AND COALESCE(l.visibilidade, 'publica') = 'publica'
              AND l.liga_id NOT IN (
                  SELECT liga_id FROM resenha_fc_liga_membros WHERE usuario_id = ?
              )
            ORDER BY l.criado_em DESC
            LIMIT 40
            """,
            [uid],
        ).fetchall()

        sol_pendentes_rows = con.execute(
            """
            SELECT liga_id
            FROM resenha_fc_liga_solicitacoes
            WHERE usuario_id = ? AND status = 'pendente'
            """,
            [uid],
        ).fetchall()
        minhas_solicitacoes = [str(r[0]) for r in sol_pendentes_rows]

        minhas = _serializar_ligas(con, minhas_rows, visualizador_uid=uid)
        disponiveis = _serializar_ligas(
            con, disponiveis_rows, visualizador_uid=uid, ocultar_codigo_nao_membro=True
        )
        contagem = _contar_ligas_usuario_db(con, uid)

    return {
        "ligas": minhas,
        "ligasDisponiveis": disponiveis,
        "minhasSolicitacoesPendentes": minhas_solicitacoes,
        "contagem": contagem,
    }


@app.post("/api/ligas")
def criar_liga(body: CriarLigaBody) -> dict[str, Any]:
    uid = normalizar_usuario_id(body.usuarioId)
    nome = re.sub(r"\s+", " ", body.nome.strip())
    tipo = body.tipo.strip().lower()
    visibilidade = body.visibilidade.strip().lower()

    if len(nome) < 3 or len(nome) > 40:
        raise HTTPException(
            status_code=400, detail="O nome da liga deve ter entre 3 e 40 caracteres."
        )
    if tipo not in TIPOS_LIGA_CRIAVEIS:
        raise HTTPException(status_code=400, detail="Modalidade de liga inválida.")
    if visibilidade not in VISIBILIDADES_LIGA_VALIDAS:
        raise HTTPException(
            status_code=400, detail="Visibilidade inválida. Escolha pública ou privada."
        )

    with _LOCK:
        con = get_con()
        _garantir_liga_nacional(con, uid)
        contagem = _contar_ligas_usuario_db(con, uid)

        if contagem[tipo] >= LIMITE_POR_MODALIDADE:
            raise HTTPException(
                status_code=400,
                detail=f"Você já participa de {LIMITE_POR_MODALIDADE} ligas na modalidade {ROTULO_TIPO_LIGA_API[tipo]}.",
            )
        if contagem["total"] >= LIMITE_TOTAL_LIGAS:
            raise HTTPException(
                status_code=400,
                detail=f"Você atingiu o limite máximo de {LIMITE_TOTAL_LIGAS} ligas simultâneas.",
            )

        if tipo == "pontos_corridos":
            rodada_inicio = 1
            duracao_rodadas = 38
            rodada_fim = 38
            max_part = None
        elif tipo == "mata_mata":
            max_part = body.maxParticipantes if body.maxParticipantes in (4, 8, 16, 32) else 8
            fases = {4: 2, 8: 3, 16: 4, 32: 5}[max_part]
            rodada_inicio = max(1, min(38, int(body.rodadaInicio)))
            duracao_rodadas = min(fases, 38 - rodada_inicio + 1)
            rodada_fim = min(38, rodada_inicio + duracao_rodadas - 1)
        else:
            # Campeonato personalizado: sempre pontos corridos, criador define quantas rodadas vale
            rodada_inicio = max(1, min(38, int(body.rodadaInicio)))
            max_dur = 38 - rodada_inicio + 1
            duracao_rodadas = max(1, min(max_dur, int(body.duracaoRodadas)))
            rodada_fim = min(38, rodada_inicio + duracao_rodadas - 1)
            max_part = None

        liga_id = f"liga_{secrets.token_hex(6)}"
        codigo = _gerar_codigo_convite(con)
        agora = datetime.now(timezone.utc).replace(tzinfo=None)

        con.execute(
            """
            INSERT INTO resenha_fc_ligas (
                liga_id, nome, tipo, visibilidade, codigo_convite, criador_usuario_id,
                rodada_inicio, duracao_rodadas, rodada_fim, max_participantes, criado_em
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                liga_id,
                nome,
                tipo,
                visibilidade,
                codigo,
                uid,
                rodada_inicio,
                duracao_rodadas,
                rodada_fim,
                max_part,
                agora,
            ],
        )
        con.execute(
            """
            INSERT INTO resenha_fc_liga_membros (liga_id, usuario_id, entrou_em)
            VALUES (?, ?, ?)
            """,
            [liga_id, uid, agora],
        )

        row = con.execute(
            """
            SELECT liga_id, nome, tipo, codigo_convite, criador_usuario_id,
                   rodada_inicio, duracao_rodadas, rodada_fim, max_participantes,
                   criado_em, COALESCE(visibilidade, 'publica')
            FROM resenha_fc_ligas
            WHERE liga_id = ?
            """,
            [liga_id],
        ).fetchall()
        liga_serializada = _serializar_ligas(con, row, visualizador_uid=uid)[0]

    return {"ok": True, "liga": liga_serializada}


def _registrar_solicitacao_liga_publica(
    con: duckdb.DuckDBPyConnection, lid: str, uid: str, tipo: str, max_part: int | None
) -> None:
    if tipo in TIPOS_LIGA_CRIAVEIS:
        contagem = _contar_ligas_usuario_db(con, uid)
        if contagem[tipo] >= LIMITE_POR_MODALIDADE:
            raise HTTPException(
                status_code=400,
                detail=f"Você já atingiu o limite de {LIMITE_POR_MODALIDADE} ligas na modalidade {ROTULO_TIPO_LIGA_API[tipo]}.",
            )
        if contagem["total"] >= LIMITE_TOTAL_LIGAS:
            raise HTTPException(
                status_code=400,
                detail=f"Você já atingiu o limite máximo de {LIMITE_TOTAL_LIGAS} ligas simultâneas.",
            )

    if max_part is not None:
        qtd_atual = int(
            con.execute(
                "SELECT COUNT(*) FROM resenha_fc_liga_membros WHERE liga_id = ?", [lid]
            ).fetchone()[0]
        )
        if qtd_atual >= max_part:
            raise HTTPException(
                status_code=400,
                detail=f"Esta liga já atingiu o limite de {max_part} participantes.",
            )

    ja_sol = con.execute(
        "SELECT status FROM resenha_fc_liga_solicitacoes WHERE liga_id = ? AND usuario_id = ?",
        [lid, uid],
    ).fetchone()
    if ja_sol and str(ja_sol[0]) == "pendente":
        raise HTTPException(
            status_code=409,
            detail="Você já enviou uma solicitação para esta liga. Aguarde a aprovação do criador.",
        )

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    con.execute(
        "DELETE FROM resenha_fc_liga_solicitacoes WHERE liga_id = ? AND usuario_id = ?",
        [lid, uid],
    )
    con.execute(
        """
        INSERT INTO resenha_fc_liga_solicitacoes (liga_id, usuario_id, status, criado_em, respondido_em)
        VALUES (?, ?, 'pendente', ?, NULL)
        """,
        [lid, uid, agora],
    )


@app.post("/api/ligas/entrar")
def entrar_liga(body: EntrarLigaBody) -> dict[str, Any]:
    uid = normalizar_usuario_id(body.usuarioId)
    codigo = body.codigoConvite.strip().upper()
    liga_id_in = body.ligaId.strip()
    if not codigo and not liga_id_in:
        raise HTTPException(status_code=400, detail="Informe o código de convite da liga.")

    with _LOCK:
        con = get_con()
        _garantir_liga_nacional(con, uid)

        if liga_id_in:
            row = con.execute(
                """
                SELECT liga_id, nome, tipo, codigo_convite, criador_usuario_id,
                       rodada_inicio, duracao_rodadas, rodada_fim, max_participantes,
                       criado_em, COALESCE(visibilidade, 'publica')
                FROM resenha_fc_ligas
                WHERE liga_id = ?
                """,
                [liga_id_in],
            ).fetchone()
        else:
            row = con.execute(
                """
                SELECT liga_id, nome, tipo, codigo_convite, criador_usuario_id,
                       rodada_inicio, duracao_rodadas, rodada_fim, max_participantes,
                       criado_em, COALESCE(visibilidade, 'publica')
                FROM resenha_fc_ligas
                WHERE UPPER(codigo_convite) = ?
                """,
                [codigo],
            ).fetchone()

        if not row:
            raise HTTPException(
                status_code=404, detail="Nenhuma liga encontrada com esse código de convite."
            )

        lid = str(row[0])
        nome_liga = str(row[1])
        tipo = str(row[2])
        codigo_real = str(row[3]).strip().upper()
        max_part = int(row[8]) if row[8] is not None else None
        vis = str(row[10]).strip().lower() if row[10] else "publica"

        ja_membro = con.execute(
            "SELECT 1 FROM resenha_fc_liga_membros WHERE liga_id = ? AND usuario_id = ?",
            [lid, uid],
        ).fetchone()
        if ja_membro:
            raise HTTPException(status_code=409, detail="Você já participa desta liga.")

        # Liga PRIVADA: exige obrigatoriamente o código único da liga (nunca por ligaId direto)
        if vis == "privada":
            if not codigo or codigo != codigo_real:
                raise HTTPException(
                    status_code=403,
                    detail="Esta é uma liga privada. Para entrar, informe o código único da liga.",
                )
        else:
            # Liga PÚBLICA: em hipótese alguma entra direto — gera solicitação para o criador aprovar
            _registrar_solicitacao_liga_publica(con, lid, uid, tipo, max_part)
            return {
                "ok": True,
                "pendenteAprovacao": True,
                "ligaId": lid,
                "nomeLiga": nome_liga,
                "mensagem": f'Solicitação enviada para "{nome_liga}"! Aguarde a aprovação do criador.',
            }

        if tipo in TIPOS_LIGA_CRIAVEIS:
            contagem = _contar_ligas_usuario_db(con, uid)
            if contagem[tipo] >= LIMITE_POR_MODALIDADE:
                raise HTTPException(
                    status_code=400,
                    detail=f"Você já atingiu o limite de {LIMITE_POR_MODALIDADE} ligas na modalidade {ROTULO_TIPO_LIGA_API[tipo]}.",
                )
            if contagem["total"] >= LIMITE_TOTAL_LIGAS:
                raise HTTPException(
                    status_code=400,
                    detail=f"Você já atingiu o limite máximo de {LIMITE_TOTAL_LIGAS} ligas simultâneas.",
                )

        if max_part is not None:
            qtd_atual = int(
                con.execute(
                    "SELECT COUNT(*) FROM resenha_fc_liga_membros WHERE liga_id = ?", [lid]
                ).fetchone()[0]
            )
            if qtd_atual >= max_part:
                raise HTTPException(
                    status_code=400,
                    detail=f"Esta liga já atingiu o limite de {max_part} participantes.",
                )

        agora = datetime.now(timezone.utc).replace(tzinfo=None)
        con.execute(
            """
            INSERT INTO resenha_fc_liga_membros (liga_id, usuario_id, entrou_em)
            VALUES (?, ?, ?)
            """,
            [lid, uid, agora],
        )
        liga_serializada = _serializar_ligas(con, [row], visualizador_uid=uid)[0]

    return {"ok": True, "pendenteAprovacao": False, "liga": liga_serializada}


@app.post("/api/ligas/{liga_id}/solicitar")
def solicitar_entrada_liga(
    liga_id: str, usuarioId: str = Query(..., min_length=1, max_length=60)
) -> dict[str, Any]:
    uid = normalizar_usuario_id(usuarioId)
    with _LOCK:
        con = get_con()
        _garantir_liga_nacional(con, uid)
        row = con.execute(
            """
            SELECT liga_id, nome, tipo, max_participantes, COALESCE(visibilidade, 'publica')
            FROM resenha_fc_ligas
            WHERE liga_id = ?
            """,
            [liga_id],
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Liga não encontrada.")

        lid = str(row[0])
        nome_liga = str(row[1])
        tipo = str(row[2])
        max_part = int(row[3]) if row[3] is not None else None
        vis = str(row[4]).strip().lower() if row[4] else "publica"

        if vis != "publica" or tipo == "nacional":
            raise HTTPException(
                status_code=403,
                detail="Esta liga não aceita solicitações públicas. Use o código único se for privada.",
            )

        ja_membro = con.execute(
            "SELECT 1 FROM resenha_fc_liga_membros WHERE liga_id = ? AND usuario_id = ?",
            [lid, uid],
        ).fetchone()
        if ja_membro:
            raise HTTPException(status_code=409, detail="Você já participa desta liga.")

        _registrar_solicitacao_liga_publica(con, lid, uid, tipo, max_part)

    return {
        "ok": True,
        "pendenteAprovacao": True,
        "ligaId": lid,
        "nomeLiga": nome_liga,
        "mensagem": f'Solicitação enviada para "{nome_liga}"! Aguarde a aprovação do criador.',
    }


@app.delete("/api/ligas/{liga_id}/solicitar")
def cancelar_solicitacao_liga(
    liga_id: str, usuarioId: str = Query(..., min_length=1, max_length=60)
) -> dict[str, Any]:
    uid = normalizar_usuario_id(usuarioId)
    with _LOCK:
        con = get_con()
        con.execute(
            """
            DELETE FROM resenha_fc_liga_solicitacoes
            WHERE liga_id = ? AND usuario_id = ? AND status = 'pendente'
            """,
            [liga_id, uid],
        )
    return {"ok": True}


@app.post("/api/ligas/{liga_id}/solicitacoes/{solicitante_id}/responder")
def responder_solicitacao_liga(
    liga_id: str, solicitante_id: str, body: ResponderSolicitacaoBody
) -> dict[str, Any]:
    criador_uid = normalizar_usuario_id(body.criadorUsuarioId)
    sol_uid = normalizar_usuario_id(solicitante_id)
    acao = body.acao.strip().lower()
    if acao not in ("aceitar", "recusar"):
        raise HTTPException(status_code=400, detail="Ação inválida. Use 'aceitar' ou 'recusar'.")

    with _LOCK:
        con = get_con()
        row = con.execute(
            """
            SELECT liga_id, nome, tipo, codigo_convite, criador_usuario_id,
                   rodada_inicio, duracao_rodadas, rodada_fim, max_participantes,
                   criado_em, COALESCE(visibilidade, 'publica')
            FROM resenha_fc_ligas
            WHERE liga_id = ?
            """,
            [liga_id],
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Liga não encontrada.")
        if str(row[4]) != criador_uid:
            raise HTTPException(
                status_code=403,
                detail="Apenas o criador da liga pode aceitar ou recusar solicitações.",
            )

        sol_row = con.execute(
            """
            SELECT status FROM resenha_fc_liga_solicitacoes
            WHERE liga_id = ? AND usuario_id = ?
            """,
            [liga_id, sol_uid],
        ).fetchone()
        if not sol_row or str(sol_row[0]) != "pendente":
            raise HTTPException(status_code=404, detail="Solicitação pendente não encontrada.")

        agora = datetime.now(timezone.utc).replace(tzinfo=None)
        if acao == "recusar":
            con.execute(
                """
                UPDATE resenha_fc_liga_solicitacoes
                SET status = 'recusada', respondido_em = ?
                WHERE liga_id = ? AND usuario_id = ?
                """,
                [agora, liga_id, sol_uid],
            )
            liga_atualizada = _serializar_ligas(con, [row], visualizador_uid=criador_uid)[0]
            return {"ok": True, "acao": "recusar", "liga": liga_atualizada}

        # Aceitar: revalida limites do solicitante e capacidade da liga
        tipo = str(row[2])
        max_part = int(row[8]) if row[8] is not None else None
        ja_membro = con.execute(
            "SELECT 1 FROM resenha_fc_liga_membros WHERE liga_id = ? AND usuario_id = ?",
            [liga_id, sol_uid],
        ).fetchone()

        if not ja_membro:
            if tipo in TIPOS_LIGA_CRIAVEIS:
                cont_sol = _contar_ligas_usuario_db(con, sol_uid)
                if cont_sol[tipo] >= LIMITE_POR_MODALIDADE:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Este usuário já atingiu o limite de {LIMITE_POR_MODALIDADE} ligas em {ROTULO_TIPO_LIGA_API[tipo]}.",
                    )
                if cont_sol["total"] >= LIMITE_TOTAL_LIGAS:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Este usuário já atingiu o limite máximo de {LIMITE_TOTAL_LIGAS} ligas simultâneas.",
                    )
            if max_part is not None:
                qtd_atual = int(
                    con.execute(
                        "SELECT COUNT(*) FROM resenha_fc_liga_membros WHERE liga_id = ?",
                        [liga_id],
                    ).fetchone()[0]
                )
                if qtd_atual >= max_part:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Esta liga já atingiu o limite de {max_part} participantes.",
                    )

            con.execute(
                """
                INSERT INTO resenha_fc_liga_membros (liga_id, usuario_id, entrou_em)
                VALUES (?, ?, ?)
                """,
                [liga_id, sol_uid, agora],
            )

        con.execute(
            """
            UPDATE resenha_fc_liga_solicitacoes
            SET status = 'aceita', respondido_em = ?
            WHERE liga_id = ? AND usuario_id = ?
            """,
            [agora, liga_id, sol_uid],
        )
        liga_atualizada = _serializar_ligas(con, [row], visualizador_uid=criador_uid)[0]

    return {"ok": True, "acao": "aceitar", "liga": liga_atualizada}


@app.get("/api/times/{target_usuario_id}/historico")
def obter_historico_time_adversario(
    target_usuario_id: str,
    solicitanteId: str = Query(default="", max_length=60),
    temporada: int = Query(default=2026),
) -> dict[str, Any]:
    """
    Retorna o perfil e o histórico de pontuações e escalações de um time.
    SEGURANÇA: em hipótese alguma retorna a escalação de uma rodada que ainda não foi fechada
    (enquanto o mercado da rodada atual estiver aberto — fecha 1h antes do 1º jogo).
    """
    alvo_uid = normalizar_usuario_id(target_usuario_id)
    _ = normalizar_usuario_id(solicitanteId) if solicitanteId.strip() else ""

    with _LOCK:
        con = get_con()
        rodada_ref = _obter_rodada_referencia_db(con, temporada)
        mapa = _carregar_mapa_membros_ligas(con, {alvo_uid})
        perfil = mapa.get(alvo_uid)
        if not perfil:
            raise HTTPException(status_code=404, detail="Time não encontrado.")

        # Enquanto a rodada atual (rodada_ref) não foi fechada, retornamos ESTRITAMENTE
        # rodadas concluídas anteriores (rodada < rodada_ref AND status = 'concluida').
        # Nunca expõe 'rascunho' nem 'confirmada' de rodada aberta!
        rows = con.execute(
            """
            SELECT
                rodada,
                status,
                formacao,
                titulares_json,
                titulares_nomes_json,
                reservas_json,
                id_tecnico,
                nome_tecnico,
                custo_total,
                caixa,
                patrimonio,
                pontos_total,
                pontos_tecnico
            FROM resenha_fc_escalacoes
            WHERE usuario_id = ?
              AND temporada = ?
              AND status = 'concluida'
              AND rodada < ?
            ORDER BY rodada ASC
            """,
            [alvo_uid, int(temporada), int(rodada_ref)],
        ).fetchall()

    rodadas_fechadas: list[dict[str, Any]] = []
    for r in rows:
        rodadas_fechadas.append(
            {
                "rodada": int(r[0]),
                "status": str(r[1]),
                "formacao": str(r[2] or "4-3-3"),
                "titulares": _safe_json_loads(r[3], []),
                "titularesDetalhes": _safe_json_loads(r[4], []),
                "reservas": _safe_json_loads(r[5], {}),
                "idTecnico": int(r[6]) if r[6] is not None else None,
                "nomeTecnico": str(r[7]) if r[7] else None,
                "custoTotal": round(float(r[8]), 2) if r[8] is not None else 0.0,
                "caixa": round(float(r[9]), 2) if r[9] is not None else 0.0,
                "patrimonio": round(float(r[10]), 2) if r[10] is not None else 100.0,
                "pontosTotal": round(float(r[11]), 2) if r[11] is not None else 0.0,
                "pontosTecnico": round(float(r[12]), 2) if r[12] is not None else 0.0,
            }
        )

    return {
        "ok": True,
        "temporada": int(temporada),
        "rodadaAtual": int(rodada_ref),
        "mercadoAbertoRodadaAtual": True,
        "fechamentoMercadoMinutosAntes": FECHAMENTO_MERCADO_ANTES_MINUTOS,
        "time": perfil,
        "rodadas": rodadas_fechadas,
    }


@app.delete("/api/ligas/{liga_id}/sair")
def sair_liga(
    liga_id: str, usuarioId: str = Query(..., min_length=1, max_length=60)
) -> dict[str, Any]:
    uid = normalizar_usuario_id(usuarioId)
    with _LOCK:
        con = get_con()
        row = con.execute(
            "SELECT tipo FROM resenha_fc_ligas WHERE liga_id = ?", [liga_id]
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Liga não encontrada.")
        if str(row[0]) == "nacional":
            raise HTTPException(
                status_code=400,
                detail="Todos os técnicos participam automaticamente da Liga Nacional.",
            )

        con.execute(
            "DELETE FROM resenha_fc_liga_membros WHERE liga_id = ? AND usuario_id = ?",
            [liga_id, uid],
        )
        restantes = int(
            con.execute(
                "SELECT COUNT(*) FROM resenha_fc_liga_membros WHERE liga_id = ?", [liga_id]
            ).fetchone()[0]
        )
        if restantes == 0:
            con.execute("DELETE FROM resenha_fc_liga_solicitacoes WHERE liga_id = ?", [liga_id])
            con.execute("DELETE FROM resenha_fc_ligas WHERE liga_id = ?", [liga_id])

    return {"ok": True}


@app.delete("/api/ligas/{liga_id}")
def excluir_liga(
    liga_id: str, usuarioId: str = Query(..., min_length=1, max_length=60)
) -> dict[str, Any]:
    """Permite exclusivamente ao criador da liga excluí-la permanentemente (exceto Liga Nacional)."""
    uid = normalizar_usuario_id(usuarioId)
    if liga_id == LIGA_NACIONAL_ID:
        raise HTTPException(
            status_code=400, detail="A Liga Nacional não pode ser excluída."
        )

    with _LOCK:
        con = get_con()
        row = con.execute(
            "SELECT nome, tipo, criador_usuario_id FROM resenha_fc_ligas WHERE liga_id = ?",
            [liga_id],
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Liga não encontrada.")

        nome_liga = str(row[0])
        tipo = str(row[1])
        criador_uid = normalizar_usuario_id(str(row[2] or ""))

        if tipo == "nacional":
            raise HTTPException(
                status_code=400, detail="A Liga Nacional não pode ser excluída."
            )
        if criador_uid != uid:
            raise HTTPException(
                status_code=403,
                detail="Apenas o criador da liga pode excluí-la.",
            )

        con.execute("DELETE FROM resenha_fc_liga_solicitacoes WHERE liga_id = ?", [liga_id])
        con.execute("DELETE FROM resenha_fc_liga_membros WHERE liga_id = ?", [liga_id])
        con.execute("DELETE FROM resenha_fc_ligas WHERE liga_id = ?", [liga_id])

    return {"ok": True, "ligaId": liga_id, "nome": nome_liga}


# ==================== APURAÇÃO GLOBAL DA RODADA (TODOS OS USUÁRIOS) ====================


def _r2(valor: float) -> float:
    return round(float(valor) + 1e-12, 2) if valor >= 0 else round(float(valor) - 1e-12, 2)


def _calc_novo_preco_py(preco_ant: float, pontos: float, jogou: bool, k: float) -> dict[str, float]:
    meta = _r2(preco_ant * k)
    if not jogou:
        return {
            "precoAnterior": _r2(preco_ant),
            "novoPreco": _r2(preco_ant),
            "variacao": 0.0,
            "meta": meta,
        }
    bruta = TAXA_VALORIZACAO * (pontos - meta)
    limitada = max(-TETO_VALORIZACAO, min(TETO_VALORIZACAO, bruta))
    novo = _r2(max(PISO_PRECO, preco_ant + limitada))
    variacao = _r2(novo - preco_ant)
    return {
        "precoAnterior": _r2(preco_ant),
        "novoPreco": novo,
        "variacao": variacao,
        "meta": meta,
    }


def _criar_estado_inicial_py(
    catalogo_jog: list[dict[str, Any]], catalogo_tec: list[dict[str, Any]]
) -> dict[str, Any]:
    return {
        "versao": 1,
        "rodadaAtual": 1,
        "confirmadaRodadaAtual": False,
        "caixa": ORCAMENTO_INICIAL,
        "escalacaoAtual": {
            "formacao": "4-3-3",
            "titulares": [],
            "reservas": {},
            "idTecnico": None,
        },
        "precosJogadores": {str(j["id"]): float(j.get("precoInicial", 5.08)) for j in catalogo_jog},
        "precosTecnicos": {str(t["id"]): float(t.get("precoInicial", 5.08)) for t in catalogo_tec},
        "ultimasVariacoesJogadores": {},
        "ultimasVariacoesTecnicos": {},
        "clubesAtuaisJogadores": {str(j["id"]): int(j["idClubeInicial"]) for j in catalogo_jog},
        "clubesAtuaisTecnicos": {str(t["id"]): int(t["idClubeInicial"]) for t in catalogo_tec},
        "historicoRodadas": [],
        "rodadasReveladas": {},
        "ligas": [],
    }


def _custo_escalacao_py(
    esc: dict[str, Any], precos_j: dict[str, float], precos_t: dict[str, float]
) -> float:
    total = 0.0
    for jid in esc.get("titulares") or []:
        total += float(precos_j.get(str(jid), 0.0))
    id_tec = esc.get("idTecnico")
    if id_tec is not None:
        total += float(precos_t.get(str(id_tec), 0.0))
    return _r2(total)


def _processar_rodada_usuario_py(
    estado: dict[str, Any],
    dados_rodada: dict[str, Any],
    k: float,
    catalogo_jog: list[dict[str, Any]],
    catalogo_tec: list[dict[str, Any]],
) -> tuple[dict[str, Any], dict[str, Any]]:
    rod = int(dados_rodada["rodada"])
    pont_j_map = dados_rodada.get("pontuacoesJogadores") or {}
    pont_t_map = dados_rodada.get("pontuacoesTecnicos") or {}
    transf_j = dados_rodada.get("transferenciasReveladas") or []
    transf_t = dados_rodada.get("tecnicosClubeRevelados") or []

    pos_por_jog = {int(j["id"]): str(j["posicao"]) for j in catalogo_jog}
    tec_by_id = {int(t["id"]): t for t in catalogo_tec}

    precos_j_ant = {str(k_id): float(v) for k_id, v in (estado.get("precosJogadores") or {}).items()}
    precos_t_ant = {str(k_id): float(v) for k_id, v in (estado.get("precosTecnicos") or {}).items()}
    clubes_j_ant = {str(k_id): int(v) for k_id, v in (estado.get("clubesAtuaisJogadores") or {}).items()}
    clubes_t_ant = {str(k_id): int(v) for k_id, v in (estado.get("clubesAtuaisTecnicos") or {}).items()}

    esc = estado.get("escalacaoAtual") or {
        "formacao": "4-3-3",
        "titulares": [],
        "reservas": {},
        "idTecnico": None,
    }
    titulares = [int(x) for x in (esc.get("titulares") or [])]
    reservas = {str(pos): int(jid) for pos, jid in (esc.get("reservas") or {}).items() if jid is not None}
    id_tec = int(esc["idTecnico"]) if esc.get("idTecnico") is not None else None
    formacao = str(esc.get("formacao") or "4-3-3")
    caixa_ant = float(estado.get("caixa", ORCAMENTO_INICIAL))

    patrimonio_antes = _r2(caixa_ant + _custo_escalacao_py(esc, precos_j_ant, precos_t_ant))

    # Atualiza preços de TODOS os jogadores e técnicos do mercado
    novos_precos_j: dict[str, float] = {}
    novas_var_j: dict[str, float] = {}
    ids_relevantes = set(titulares) | set(reservas.values())
    valorizacoes_time: dict[str, dict[str, float]] = {}

    for j in catalogo_jog:
        jid_str = str(j["id"])
        p_ant = precos_j_ant.get(jid_str, float(j.get("precoInicial", 5.08)))
        pj = pont_j_map.get(jid_str)
        val = _calc_novo_preco_py(
            p_ant, float(pj.get("total", 0.0)) if pj else 0.0, bool(pj and pj.get("jogou")), k
        )
        novos_precos_j[jid_str] = val["novoPreco"]
        novas_var_j[jid_str] = val["variacao"]
        if int(j["id"]) in ids_relevantes:
            valorizacoes_time[jid_str] = val

    novos_precos_t: dict[str, float] = {}
    novas_var_t: dict[str, float] = {}
    val_tec: dict[str, float] | None = None

    for t in catalogo_tec:
        tid_str = str(t["id"])
        p_ant = precos_t_ant.get(tid_str, float(t.get("precoInicial", 5.08)))
        pt = pont_t_map.get(tid_str)
        val = _calc_novo_preco_py(
            p_ant, float(pt.get("total", 0.0)) if pt else 0.0, pt is not None, k
        )
        novos_precos_t[tid_str] = val["novoPreco"]
        novas_var_t[tid_str] = val["variacao"]
        if id_tec is not None and int(t["id"]) == id_tec:
            val_tec = val

    # Transferências reveladas na rodada
    novos_clubes_j = dict(clubes_j_ant)
    for tr in transf_j:
        novos_clubes_j[str(tr["idJogador"])] = int(tr["novoIdClube"])
    novos_clubes_t = dict(clubes_t_ant)
    for tr in transf_t:
        novos_clubes_t[str(tr["idTecnico"])] = int(tr["novoIdClube"])

    participou = bool(estado.get("confirmadaRodadaAtual")) and len(titulares) > 0

    if not participou:
        esc_vazia = {
            "formacao": formacao,
            "titulares": [],
            "reservas": {},
            "idTecnico": None,
        }
        resumo = {
            "rodada": rod,
            "escalacao": esc_vazia,
            "pontosTotal": 0.0,
            "pontosTecnico": 0.0,
            "substituicoes": [],
            "patrimonioAntes": patrimonio_antes,
            "patrimonioDepois": patrimonio_antes,
            "caixaDepois": patrimonio_antes,
            "variacaoPatrimonio": 0.0,
            "valorizacoesJogadores": {},
            "valorizacaoTecnico": None,
        }
        proximo = {
            **estado,
            "rodadaAtual": rod + 1,
            "confirmadaRodadaAtual": False,
            "caixa": patrimonio_antes,
            "escalacaoAtual": esc_vazia,
            "precosJogadores": novos_precos_j,
            "precosTecnicos": novos_precos_t,
            "ultimasVariacoesJogadores": novas_var_j,
            "ultimasVariacoesTecnicos": novas_var_t,
            "clubesAtuaisJogadores": novos_clubes_j,
            "clubesAtuaisTecnicos": novos_clubes_t,
            "historicoRodadas": [*(estado.get("historicoRodadas") or []), resumo],
            "rodadasReveladas": {},
        }
        return proximo, resumo

    # Participou com escalação confirmada: calcula pontuação real + substituições de reservas
    pt_tec_obj = pont_t_map.get(str(id_tec)) if id_tec is not None else None
    pontos_tec = _r2(float(pt_tec_obj.get("total", 0.0))) if pt_tec_obj else 0.0

    ausentes_por_pos: dict[str, list[int]] = {"GOL": [], "DEF": [], "MEI": [], "ATA": []}
    total_pontos = pontos_tec
    for jid in titulares:
        pj = pont_j_map.get(str(jid))
        if pj and pj.get("jogou"):
            total_pontos += float(pj.get("total", 0.0))
        else:
            pos = pos_por_jog.get(jid)
            if pos in ausentes_por_pos:
                ausentes_por_pos[pos].append(jid)

    substituicoes: list[dict[str, Any]] = []
    for pos in ("GOL", "DEF", "MEI", "ATA"):
        if not ausentes_por_pos[pos]:
            continue
        id_res = reservas.get(pos)
        if id_res is None:
            continue
        pj_res = pont_j_map.get(str(id_res))
        if pj_res and pj_res.get("jogou"):
            pts_res = _r2(float(pj_res.get("total", 0.0)))
            total_pontos += pts_res
            substituicoes.append(
                {
                    "posicao": pos,
                    "idTitularAusente": ausentes_por_pos[pos][0],
                    "idReservaEntrou": id_res,
                    "pontosReserva": pts_res,
                }
            )

    total_pontos = _r2(total_pontos)

    # Ajusta reservas que ficaram mais caros que o titular mais barato
    reservas_adj = dict(reservas)
    for pos in ("GOL", "DEF", "MEI", "ATA"):
        id_res = reservas_adj.get(pos)
        if id_res is None:
            continue
        precos_tit_pos = [
            novos_precos_j.get(str(jid), 0.0)
            for jid in titulares
            if pos_por_jog.get(jid) == pos
        ]
        if precos_tit_pos and novos_precos_j.get(str(id_res), 0.0) > min(precos_tit_pos) + 0.001:
            del reservas_adj[pos]

    prox_rod = rod + 1
    prox_id_tec = id_tec
    if prox_id_tec is not None and prox_rod <= TOTAL_RODADAS_TEMPORADA:
        tec_info = tec_by_id.get(prox_id_tec)
        rodadas_ativas = tec_info.get("rodadasAtivas") if tec_info else None
        if rodadas_ativas and prox_rod not in rodadas_ativas:
            prox_id_tec = None

    patrimonio_depois = _r2(
        caixa_ant
        + _custo_escalacao_py(
            {"titulares": titulares, "idTecnico": id_tec},
            novos_precos_j,
            novos_precos_t,
        )
    )
    esc_proxima = {
        "formacao": formacao,
        "titulares": list(titulares),
        "reservas": reservas_adj,
        "idTecnico": prox_id_tec,
    }
    custo_novo = _custo_escalacao_py(esc_proxima, novos_precos_j, novos_precos_t)
    caixa_depois = _r2(patrimonio_depois - custo_novo)

    resumo = {
        "rodada": rod,
        "escalacao": {
            "formacao": formacao,
            "titulares": list(titulares),
            "reservas": dict(reservas),
            "idTecnico": id_tec,
        },
        "pontosTotal": total_pontos,
        "pontosTecnico": pontos_tec,
        "substituicoes": substituicoes,
        "patrimonioAntes": patrimonio_antes,
        "patrimonioDepois": patrimonio_depois,
        "caixaDepois": caixa_depois,
        "variacaoPatrimonio": _r2(patrimonio_depois - patrimonio_antes),
        "valorizacoesJogadores": valorizacoes_time,
        "valorizacaoTecnico": val_tec,
    }

    proximo = {
        **estado,
        "rodadaAtual": prox_rod,
        "confirmadaRodadaAtual": False,
        "caixa": caixa_depois,
        "escalacaoAtual": esc_proxima,
        "precosJogadores": novos_precos_j,
        "precosTecnicos": novos_precos_t,
        "ultimasVariacoesJogadores": novas_var_j,
        "ultimasVariacoesTecnicos": novas_var_t,
        "clubesAtuaisJogadores": novos_clubes_j,
        "clubesAtuaisTecnicos": novos_clubes_t,
        "historicoRodadas": [*(estado.get("historicoRodadas") or []), resumo],
        "rodadasReveladas": {},
    }
    return proximo, resumo


@app.post("/api/admin/apurar-rodada")
def apurar_rodada_todos_usuarios(
    body: ApurarRodadaGlobalBody,
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    """
    Apura a rodada para TODOS os usuários cadastrados no servidor no exato momento em que
    o administrador avança para a próxima rodada, atualizando imediatamente pontuações,
    patrimônio e classificação de todas as ligas.
    """
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode encerrar e apurar a rodada.",
        )

    rod = int(body.rodada)
    temporada = int(body.temporada)
    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    jog_by_id = {int(j["id"]): j for j in body.catalogoJogadores}
    tec_by_id = {int(t["id"]): t for t in body.catalogoTecnicos}

    apurados: list[dict[str, Any]] = []

    with _LOCK:
        con = get_con()
        user_rows = con.execute("SELECT usuario_id FROM resenha_fc_usuarios").fetchall()
        uids = [str(r[0]) for r in user_rows]

        for uid in uids:
            prog_row = con.execute(
                """
                SELECT rodada_atual, confirmada_rodada_atual, estado_json
                FROM resenha_fc_progresso
                WHERE usuario_id = ? AND temporada = ?
                """,
                [uid, temporada],
            ).fetchone()

            if prog_row and int(prog_row[0]) > rod:
                continue

            estado = _safe_json_loads(prog_row[2], None) if prog_row else None
            if not isinstance(estado, dict):
                estado = _criar_estado_inicial_py(body.catalogoJogadores, body.catalogoTecnicos)

            # Só apura usuários que estão exatamente na rodada sendo fechada
            if int(estado.get("rodadaAtual", 1)) != rod:
                continue

            # Sincroniza escalação mais recente da tabela resenha_fc_escalacoes se existir
            esc_row = con.execute(
                """
                SELECT status, formacao, titulares_json, reservas_json, id_tecnico
                FROM resenha_fc_escalacoes
                WHERE usuario_id = ? AND temporada = ? AND rodada = ?
                """,
                [uid, temporada, rod],
            ).fetchone()
            if esc_row:
                st_esc = str(esc_row[0] or "rascunho")
                if st_esc == "confirmada":
                    estado["confirmadaRodadaAtual"] = True
                    tits_db = _safe_json_loads(esc_row[2], [])
                    res_db = _safe_json_loads(esc_row[3], {})
                    if tits_db:
                        estado["escalacaoAtual"] = {
                            "formacao": str(esc_row[1] or "4-3-3"),
                            "titulares": tits_db,
                            "reservas": res_db if isinstance(res_db, dict) else {},
                            "idTecnico": int(esc_row[4]) if esc_row[4] is not None else None,
                        }

            proximo, resumo = _processar_rodada_usuario_py(
                estado,
                body.dadosRodada,
                body.calibracaoK,
                body.catalogoJogadores,
                body.catalogoTecnicos,
            )

            pontos_acum = _r2(
                sum(float(h.get("pontosTotal", 0.0)) for h in proximo.get("historicoRodadas", []))
            )
            estado_json = json.dumps(proximo, ensure_ascii=False, separators=(",", ":"))

            con.execute(
                "DELETE FROM resenha_fc_progresso WHERE usuario_id = ? AND temporada = ?",
                [uid, temporada],
            )
            con.execute(
                """
                INSERT INTO resenha_fc_progresso (
                    usuario_id, temporada, rodada_atual, confirmada_rodada_atual,
                    caixa, patrimonio, pontos_acumulados, estado_json, atualizado_em
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    uid,
                    temporada,
                    int(proximo["rodadaAtual"]),
                    False,
                    float(proximo["caixa"]),
                    float(resumo["patrimonioDepois"]),
                    pontos_acum,
                    estado_json,
                    agora,
                ],
            )

            # Atualiza escalação da rodada concluída com pontuação real
            esc_conc = resumo["escalacao"]
            tits_det = []
            for jid in esc_conc["titulares"]:
                j_info = jog_by_id.get(int(jid))
                tits_det.append(
                    {
                        "id": int(jid),
                        "nome": str(j_info.get("nome", f"Jogador #{jid}")) if j_info else f"Jogador #{jid}",
                        "posicao": str(j_info.get("posicaoDetalhada") or j_info.get("posicao") or "MEI")
                        if j_info
                        else "MEI",
                        "clube": "",
                        "preco": float(proximo["precosJogadores"].get(str(jid), 0.0)),
                    }
                )
            tec_conc = tec_by_id.get(int(esc_conc["idTecnico"])) if esc_conc["idTecnico"] is not None else None

            _upsert_escalacao(
                con,
                uid,
                EscalacaoRodadaBody(
                    usuarioId=uid,
                    temporada=temporada,
                    rodada=rod,
                    status="concluida",
                    formacao=str(esc_conc["formacao"]),
                    titulares=[int(x) for x in esc_conc["titulares"]],
                    titularesDetalhes=tits_det,
                    reservas={str(k_p): int(v_p) for k_p, v_p in (esc_conc["reservas"] or {}).items()},
                    idTecnico=esc_conc["idTecnico"],
                    nomeTecnico=str(tec_conc.get("nome")) if tec_conc else None,
                    custoTotal=_r2(max(0.0, resumo["patrimonioAntes"] - resumo["caixaDepois"])),
                    caixa=float(resumo["caixaDepois"]),
                    patrimonio=float(resumo["patrimonioDepois"]),
                    pontosTotal=float(resumo["pontosTotal"]),
                    pontosTecnico=float(resumo["pontosTecnico"]),
                ),
                agora,
            )

            # Cria rascunho da próxima rodada se ainda dentro da temporada
            prox_rod = int(proximo["rodadaAtual"])
            if prox_rod <= TOTAL_RODADAS_TEMPORADA:
                esc_prox = proximo["escalacaoAtual"]
                tec_prox = (
                    tec_by_id.get(int(esc_prox["idTecnico"]))
                    if esc_prox["idTecnico"] is not None
                    else None
                )
                custo_prox = _custo_escalacao_py(
                    esc_prox, proximo["precosJogadores"], proximo["precosTecnicos"]
                )
                _upsert_escalacao(
                    con,
                    uid,
                    EscalacaoRodadaBody(
                        usuarioId=uid,
                        temporada=temporada,
                        rodada=prox_rod,
                        status="rascunho",
                        formacao=str(esc_prox["formacao"]),
                        titulares=[int(x) for x in esc_prox["titulares"]],
                        titularesDetalhes=tits_det,
                        reservas={str(k_p): int(v_p) for k_p, v_p in (esc_prox["reservas"] or {}).items()},
                        idTecnico=esc_prox["idTecnico"],
                        nomeTecnico=str(tec_prox.get("nome")) if tec_prox else None,
                        custoTotal=custo_prox,
                        caixa=float(proximo["caixa"]),
                        patrimonio=float(resumo["patrimonioDepois"]),
                        pontosTotal=None,
                        pontosTecnico=None,
                    ),
                    agora,
                )

            apurados.append(
                {
                    "usuarioId": uid,
                    "rodada": rod,
                    "pontosTotal": float(resumo["pontosTotal"]),
                    "patrimonioDepois": float(resumo["patrimonioDepois"]),
                }
            )

    return {
        "ok": True,
        "rodada": rod,
        "totalApurados": len(apurados),
        "apurados": apurados,
    }


# ==================== MERCADO DE TRANSFERÊNCIAS (TABELA ISOLADA RESENHA FC) ====================

BOOTSTRAP_2027_PATH = APP_ROOT / "public" / "data" / "bootstrap-2027.json"
_CACHE_BENCHMARK_PRECO: dict[int, tuple[dict[str, float], dict[str, list[float]]]] = {}

MAPA_POSICAO_GLOBAL = {
    "Goleiro": "GOL",
    "Defensor": "DEF",
    "Meio-campista": "MEI",
    "Atacante": "ATA",
}

LIGAS_NIVEL_A = {
    "brasileiro",
    "brasileirão",
    "inglês",
    "espanhol",
    "italiano",
    "alemão",
    "francês",
    "liga dos campeões",
    "libertadores",
    "europa league",
}


def _carregar_benchmark_posicao(temporada: int) -> tuple[dict[str, float], dict[str, list[float]]]:
    chave = 2027 if int(temporada) >= 2027 else 2026
    if chave in _CACHE_BENCHMARK_PRECO:
        return _CACHE_BENCHMARK_PRECO[chave]

    caminho = BOOTSTRAP_2027_PATH if chave == 2027 and BOOTSTRAP_2027_PATH.is_file() else BOOTSTRAP_PATH
    notas_por_pos: dict[str, list[float]] = {"GOL": [], "DEF": [], "MEI": [], "ATA": []}
    if caminho.is_file():
        try:
            boot = json.loads(caminho.read_text(encoding="utf-8"))
            for j in boot.get("jogadores", []):
                pos = str(j.get("posicao") or "MEI")
                orig = j.get("origemPreco") or {}
                nota = orig.get("notaAjustada")
                if nota is None:
                    nota = orig.get("mediaBruta")
                if nota is not None and pos in notas_por_pos:
                    notas_por_pos[pos].append(float(nota))
        except Exception:
            pass

    medias_fallback = {"GOL": 4.2, "DEF": 3.8, "MEI": 3.6, "ATA": 4.0}
    medias_por_pos: dict[str, float] = {}
    for pos, arr in notas_por_pos.items():
        if arr:
            arr.sort()
            medias_por_pos[pos] = sum(arr) / len(arr)
        else:
            medias_por_pos[pos] = medias_fallback[pos]

    _CACHE_BENCHMARK_PRECO[chave] = (medias_por_pos, notas_por_pos)
    return medias_por_pos, notas_por_pos


def _fator_liga_global(campeonato: str | None) -> float:
    nome = (campeonato or "").strip().lower()
    if not nome:
        return 0.82
    if nome in LIGAS_NIVEL_A:
        return 1.0
    if (
        " b" in nome
        or "série b" in nome
        or "serie b" in nome
        or "série c" in nome
        or "divisão" in nome
        or "j2" in nome
        or "j3" in nome
        or "ligue 2" in nome
        or "league 2" in nome
        or "2." in nome
        or "segunda" in nome
        or "championship" in nome
    ):
        return 0.78
    if "estadual" in nome or "paulista" in nome or "carioca" in nome or "gaúcho" in nome or "mineiro" in nome:
        return 0.78
    return 0.85


def _pontuar_partida_resenha_py(pos: str, row: tuple[Any, ...]) -> float:
    """Calcula a pontuação de uma partida na regra oficial do Resenha FC."""
    minutos = int(row[0] or 0)
    if minutos <= 0:
        return 0.0
    gols = int(row[1] or 0)
    ass = int(row[2] or 0)
    trave = int(row[3] or 0)
    fin_gol = max(0, int(row[4] or 0) - gols)
    fin_fora = int(row[5] or 0)
    f_sof = int(row[6] or 0)
    p_sof = int(row[7] or 0)
    des = int(row[8] if row[8] is not None else (row[9] or 0))
    gs = int(row[10] or 0)
    def_tot = int(row[11] or 0)
    def_dif_raw = int(row[12] or 0)
    pen_def = max(0, int(row[13] or 0))
    pen_perd = int(row[14] or 0)
    imp = int(row[15] or 0)
    gc = int(row[16] or 0)
    f_com = int(row[17] or 0)
    p_com = int(row[18] or 0)
    tot_pass = int(row[19] or 0)
    pass_cert = int(row[20] or 0)
    pass_err = max(0, tot_pass - pass_cert)

    pts = (
        gols * 10.0
        + ass * 5.0
        + trave * 3.0
        + fin_gol * 1.0
        + fin_fora * 0.5
        + f_sof * 0.5
        + p_sof * 1.0
        + des * 1.5
        - pen_perd * 5.0
        - imp * 0.1
        - gc * 3.0
        - f_com * 0.3
        - p_com * 2.0
        - pass_err * 0.1
    )

    if pos in ("GOL", "DEF") and gs == 0:
        pts += 5.0 if minutos >= 11 else 2.0

    if pos == "GOL":
        def_nao_pen = max(0, def_tot - pen_def)
        def_dif = min(def_nao_pen, max(0, def_dif_raw))
        def_sim = max(0, def_nao_pen - def_dif)
        pts += pen_def * 10.0 + def_dif * 3.0 + def_sim * 1.0 - gs * 1.0

    return round(pts, 2)


def _calcular_precificacao_jogador_global_db(
    con: duckdb.DuckDBPyConnection, id_jogador: int, temporada: int = 2027
) -> dict[str, Any]:
    j_row = con.execute(
        "SELECT id_jogador, nome_jogador, url_foto FROM jogadores WHERE id_jogador = ?",
        [int(id_jogador)],
    ).fetchone()

    partidas = con.execute(
        """
        SELECT
            e.minutos_jogados, e.gols, e.assistencias, e.bolas_na_trave,
            e.finalizacoes_no_gol, e.finalizacoes_fora, e.faltas_sofridas,
            e.penaltis_sofridos, e.desarmes_ganhos, e.total_desarmes,
            e.gols_sofridos, e.defesas_goleiro, e.defesas_dentro_area,
            e.penaltis_defendidos, e.penaltis_perdidos, e.impedimentos,
            e.gols_contra, e.faltas_cometidas, e.penaltis_cometidos,
            e.total_passes, e.passes_certos,
            e.posicao, e.temporada, e.campeonato, e.id_clube,
            c.clube, c.pais, c.url_escudo, e.nome_jogador
        FROM estatisticas_jogadores e
        LEFT JOIN clubes c ON c.id_clube = e.id_clube
        WHERE e.id_jogador = ?
          AND COALESCE(e.minutos_jogados, 0) > 0
        ORDER BY e.data_partida DESC, e.id_jogo DESC
        LIMIT 80
        """,
        [int(id_jogador)],
    ).fetchall()

    if not j_row and not partidas:
        raise HTTPException(status_code=404, detail="Jogador não encontrado na base cadastrada.")

    nome = str(j_row[1]).strip() if j_row and j_row[1] else str(partidas[0][28] or f"Jogador #{id_jogador}").strip()
    url_foto = str(j_row[2]) if j_row and j_row[2] else None
    pos_raw = str(partidas[0][21] or "") if partidas else ""
    pos = MAPA_POSICAO_GLOBAL.get(pos_raw, "MEI")
    id_clube_atual = int(partidas[0][24]) if partidas and partidas[0][24] is not None else None
    nome_clube_atual = str(partidas[0][25]) if partidas and partidas[0][25] else None
    pais_clube_atual = str(partidas[0][26]) if partidas and partidas[0][26] else None
    escudo_clube_atual = str(partidas[0][27]) if partidas and partidas[0][27] else None

    medias_por_pos, notas_por_pos = _carregar_benchmark_posicao(temporada)
    media_pos = medias_por_pos.get(pos, 3.8)
    dist_pos = notas_por_pos.get(pos, [])

    if not partidas:
        preco_sem_hist = round(3.0 + 17.0 * (0.35 ** 2), 2)
        return {
            "id": int(id_jogador),
            "nome": nome,
            "posicao": pos,
            "urlFoto": url_foto,
            "idClubeOrigem": id_clube_atual,
            "nomeClubeOrigem": nome_clube_atual,
            "paisClubeOrigem": pais_clube_atual,
            "urlEscudoClubeOrigem": escudo_clube_atual,
            "precoInicial": preco_sem_hist,
            "origemPreco": {
                "origem": "sem_historico",
                "temporadaUsada": None,
                "jogos": 0,
                "somaPontosBruta": 0.0,
                "mediaBruta": None,
                "notaAjustada": None,
                "percentil": 0.35,
            },
            "resumoHistorico": {
                "campeonatoBase": None,
                "fatorLiga": 1.0,
                "gols": 0,
                "assistencias": 0,
                "desarmes": 0,
                "minutos": 0,
            },
            "historico": [],
        }

    por_temp: dict[str, dict[str, Any]] = {}
    selecionadas_base: list[tuple[Any, ...]] = []
    temp_mais_recente = str(partidas[0][22] or "")

    for row in partidas:
        t_str = str(row[22] or "")
        camp = str(row[23] or "")
        pos_row = MAPA_POSICAO_GLOBAL.get(str(row[21] or ""), pos)
        pts = _pontuar_partida_resenha_py(pos_row, row)
        reg = por_temp.setdefault(
            t_str,
            {
                "temporadaStr": t_str,
                "campeonatos": {},
                "jogos": 0,
                "minutos": 0,
                "gols": 0,
                "assistencias": 0,
                "desarmes": 0,
                "somaPontos": 0.0,
            },
        )
        reg["jogos"] += 1
        reg["minutos"] += int(row[0] or 0)
        reg["gols"] += int(row[1] or 0)
        reg["assistencias"] += int(row[2] or 0)
        reg["desarmes"] += int(row[8] if row[8] is not None else (row[9] or 0))
        reg["somaPontos"] += pts
        reg["campeonatos"][camp] = reg["campeonatos"].get(camp, 0) + 1

        if t_str == temp_mais_recente:
            selecionadas_base.append((row, pts, camp))

    if len(selecionadas_base) < 8:
        selecionadas_base = []
        for row in partidas[:30]:
            pos_row = MAPA_POSICAO_GLOBAL.get(str(row[21] or ""), pos)
            pts = _pontuar_partida_resenha_py(pos_row, row)
            selecionadas_base.append((row, pts, str(row[23] or "")))

    jogos_base = len(selecionadas_base)
    soma_bruta = sum(x[1] for x in selecionadas_base)
    media_bruta = soma_bruta / max(1, jogos_base)

    soma_convertida = sum(x[1] * _fator_liga_global(x[2]) for x in selecionadas_base)
    camp_cont: dict[str, int] = {}
    for _, _, c_nome in selecionadas_base:
        camp_cont[c_nome] = camp_cont.get(c_nome, 0) + 1
    camp_principal = max(camp_cont.items(), key=lambda kv: kv[1])[0] if camp_cont else None
    fator_medio = (
        round((soma_convertida / soma_bruta), 2)
        if abs(soma_bruta) > 0.01
        else _fator_liga_global(camp_principal)
    )

    nota_ajustada = (soma_convertida + 5.0 * media_pos) / (jogos_base + 5.0)

    if dist_pos:
        superados = sum(1 for v in dist_pos if v < nota_ajustada)
        p = round(min(1.0, max(0.0, superados / max(1, len(dist_pos)))), 4)
    else:
        p = round(min(1.0, max(0.0, (nota_ajustada - 1.0) / 8.0)), 4)

    preco_inicial = round(min(20.0, max(3.0, 3.0 + 17.0 * p * p)), 2)

    m_ano = re.search(r"(\d{4})", temp_mais_recente)
    temp_num = int(m_ano.group(1)) if m_ano else None

    historico_lista: list[dict[str, Any]] = []
    for t_key, info in sorted(por_temp.items(), key=lambda kv: kv[0], reverse=True)[:4]:
        m_t = re.search(r"(\d{4})", t_key)
        t_int = int(m_t.group(1)) if m_t else (temp_num or 2026)
        c_top = max(info["campeonatos"].items(), key=lambda kv: kv[1])[0] if info["campeonatos"] else ""
        div = "B" if (" b" in c_top.lower() or "série b" in c_top.lower()) else "A"
        historico_lista.append(
            {
                "temporada": t_int,
                "divisao": div,
                "jogos": int(info["jogos"]),
                "minutos": int(info["minutos"]),
                "gols": int(info["gols"]),
                "assistencias": int(info["assistencias"]),
                "desarmes": int(info["desarmes"]),
                "somaPontos": round(float(info["somaPontos"]), 2),
                "mediaPontos": round(float(info["somaPontos"]) / max(1, int(info["jogos"])), 2),
            }
        )

    gols_base = sum(int(x[0][1] or 0) for x in selecionadas_base)
    ass_base = sum(int(x[0][2] or 0) for x in selecionadas_base)
    des_base = sum(int(x[0][8] if x[0][8] is not None else (x[0][9] or 0)) for x in selecionadas_base)
    min_base = sum(int(x[0][0] or 0) for x in selecionadas_base)

    return {
        "id": int(id_jogador),
        "nome": nome,
        "posicao": pos,
        "urlFoto": url_foto,
        "idClubeOrigem": id_clube_atual,
        "nomeClubeOrigem": nome_clube_atual,
        "paisClubeOrigem": pais_clube_atual,
        "urlEscudoClubeOrigem": escudo_clube_atual,
        "precoInicial": preco_inicial,
        "origemPreco": {
            "origem": "anterior_a" if _fator_liga_global(camp_principal) >= 0.85 else "anterior_b",
            "temporadaUsada": temp_num,
            "jogos": jogos_base,
            "somaPontosBruta": round(soma_bruta, 2),
            "mediaBruta": round(media_bruta, 2),
            "notaAjustada": round(nota_ajustada, 2),
            "percentil": p,
        },
        "resumoHistorico": {
            "campeonatoBase": camp_principal,
            "fatorLiga": fator_medio,
            "gols": gols_base,
            "assistencias": ass_base,
            "desarmes": des_base,
            "minutos": min_base,
        },
        "historico": historico_lista,
    }


@app.get("/api/mercado/global/paises")
def listar_paises_mercado_global() -> dict[str, Any]:
    with _LOCK:
        con = get_con()
        rows = con.execute(
            """
            SELECT pais, COUNT(*) AS qtd
            FROM clubes
            WHERE pais IS NOT NULL AND TRIM(pais) <> ''
            GROUP BY pais
            ORDER BY CASE WHEN pais = 'Brasil' THEN 0 ELSE 1 END, pais ASC
            """
        ).fetchall()
    return {
        "ok": True,
        "paises": [{"pais": str(r[0]), "totalClubes": int(r[1])} for r in rows],
    }


@app.get("/api/mercado/global/clubes")
def buscar_clubes_mercado_global(
    q: str = Query(default="", max_length=80),
    pais: str = Query(default="", max_length=60),
    limit: int = Query(default=100, ge=1, le=500),
) -> dict[str, Any]:
    q_limpo = q.strip()
    pais_limpo = pais.strip()
    with _LOCK:
        con = get_con()
        conds: list[str] = ["clube IS NOT NULL AND TRIM(clube) <> ''"]
        params: list[Any] = []
        if pais_limpo:
            conds.append("strip_accents(lower(coalesce(pais, ''))) = strip_accents(lower(?))")
            params.append(pais_limpo)
        if q_limpo:
            conds.append(
                "(strip_accents(lower(clube)) LIKE strip_accents(lower(?)) OR strip_accents(lower(coalesce(pais, ''))) LIKE strip_accents(lower(?)))"
            )
            like = f"%{q_limpo}%"
            params.extend([like, like])
        where_sql = " AND ".join(conds)
        rows = con.execute(
            f"""
            SELECT id_clube, clube, pais, url_escudo
            FROM clubes
            WHERE {where_sql}
            ORDER BY CASE WHEN pais = 'Brasil' THEN 0 ELSE 1 END, clube ASC
            LIMIT ?
            """,
            [*params, int(limit)],
        ).fetchall()
    return {
        "ok": True,
        "clubes": [
            {
                "id": int(r[0]),
                "nome": str(r[1]),
                "pais": str(r[2]) if r[2] else "",
                "urlEscudo": str(r[3]) if r[3] else None,
            }
            for r in rows
        ],
    }


@app.get("/api/mercado/global/jogadores")
def buscar_jogadores_mercado_global(
    q: str = Query(default="", max_length=80),
    idClube: int = Query(default=0, ge=0),
    pais: str = Query(default="", max_length=60),
    limit: int = Query(default=50, ge=1, le=100),
) -> dict[str, Any]:
    q_limpo = q.strip()
    pais_limpo = pais.strip()
    if not q_limpo and idClube == 0 and not pais_limpo:
        return {"ok": True, "jogadores": []}

    with _LOCK:
        con = get_con()
        if idClube > 0:
            params: list[Any] = [int(idClube)]
            filtro_nome = ""
            if q_limpo:
                filtro_nome = "AND strip_accents(lower(COALESCE(j.nome_jogador, u.nome_jogador))) LIKE strip_accents(lower(?))"
                params.append(f"%{q_limpo}%")
            rows = con.execute(
                f"""
                WITH ult AS (
                    SELECT
                        e.id_jogador, e.id_clube, e.nome_jogador, e.posicao,
                        e.temporada, e.campeonato, e.data_partida,
                        ROW_NUMBER() OVER (PARTITION BY e.id_jogador ORDER BY e.data_partida DESC, e.id_jogo DESC) AS rn
                    FROM estatisticas_jogadores e
                    WHERE e.id_clube = ?
                )
                SELECT
                    u.id_jogador,
                    COALESCE(j.nome_jogador, u.nome_jogador) AS nome,
                    j.url_foto,
                    u.posicao,
                    u.id_clube,
                    c.clube,
                    c.pais,
                    c.url_escudo,
                    u.temporada,
                    u.campeonato
                FROM ult u
                LEFT JOIN jogadores j ON j.id_jogador = u.id_jogador
                LEFT JOIN clubes c ON c.id_clube = u.id_clube
                WHERE u.rn = 1
                  {filtro_nome}
                ORDER BY u.data_partida DESC, nome ASC
                LIMIT ?
                """,
                [*params, int(limit)],
            ).fetchall()
        elif q_limpo:
            like = f"%{q_limpo}%"
            if pais_limpo:
                rows = con.execute(
                    """
                    WITH candidatos AS (
                        SELECT id_jogador, nome_jogador, url_foto
                        FROM jogadores
                        WHERE strip_accents(lower(nome_jogador)) LIKE strip_accents(lower(?))
                        LIMIT 400
                    ),
                    ult AS (
                        SELECT
                            e.id_jogador, e.id_clube, e.posicao, e.temporada, e.campeonato, e.data_partida,
                            ROW_NUMBER() OVER (PARTITION BY e.id_jogador ORDER BY e.data_partida DESC, e.id_jogo DESC) AS rn
                        FROM estatisticas_jogadores e
                        JOIN candidatos cand ON cand.id_jogador = e.id_jogador
                    )
                    SELECT
                        cand.id_jogador, cand.nome_jogador, cand.url_foto,
                        u.posicao, u.id_clube, c.clube, c.pais, c.url_escudo,
                        u.temporada, u.campeonato
                    FROM candidatos cand
                    JOIN ult u ON u.id_jogador = cand.id_jogador AND u.rn = 1
                    JOIN clubes c ON c.id_clube = u.id_clube
                    WHERE strip_accents(lower(coalesce(c.pais, ''))) = strip_accents(lower(?))
                    ORDER BY u.data_partida DESC, cand.nome_jogador ASC
                    LIMIT ?
                    """,
                    [like, pais_limpo, int(limit)],
                ).fetchall()
            else:
                rows = con.execute(
                    """
                    WITH candidatos AS (
                        SELECT id_jogador, nome_jogador, url_foto
                        FROM jogadores
                        WHERE strip_accents(lower(nome_jogador)) LIKE strip_accents(lower(?))
                        LIMIT 300
                    ),
                    ult AS (
                        SELECT
                            e.id_jogador, e.id_clube, e.posicao, e.temporada, e.campeonato, e.data_partida,
                            ROW_NUMBER() OVER (PARTITION BY e.id_jogador ORDER BY e.data_partida DESC, e.id_jogo DESC) AS rn
                        FROM estatisticas_jogadores e
                        JOIN candidatos cand ON cand.id_jogador = e.id_jogador
                    )
                    SELECT
                        cand.id_jogador, cand.nome_jogador, cand.url_foto,
                        u.posicao, u.id_clube, c.clube, c.pais, c.url_escudo,
                        u.temporada, u.campeonato
                    FROM candidatos cand
                    LEFT JOIN ult u ON u.id_jogador = cand.id_jogador AND u.rn = 1
                    LEFT JOIN clubes c ON c.id_clube = u.id_clube
                    ORDER BY COALESCE(u.data_partida, DATE '1900-01-01') DESC, cand.nome_jogador ASC
                    LIMIT ?
                    """,
                    [like, int(limit)],
                ).fetchall()
        else:
            rows = con.execute(
                """
                WITH clubes_pais AS (
                    SELECT id_clube, clube, pais, url_escudo
                    FROM clubes
                    WHERE strip_accents(lower(coalesce(pais, ''))) = strip_accents(lower(?))
                ),
                ult AS (
                    SELECT
                        e.id_jogador, e.id_clube, e.nome_jogador, e.posicao,
                        e.temporada, e.campeonato, e.data_partida,
                        ROW_NUMBER() OVER (PARTITION BY e.id_jogador ORDER BY e.data_partida DESC, e.id_jogo DESC) AS rn
                    FROM estatisticas_jogadores e
                    JOIN clubes_pais cp ON cp.id_clube = e.id_clube
                )
                SELECT
                    u.id_jogador,
                    COALESCE(j.nome_jogador, u.nome_jogador) AS nome,
                    j.url_foto,
                    u.posicao,
                    u.id_clube,
                    cp.clube,
                    cp.pais,
                    cp.url_escudo,
                    u.temporada,
                    u.campeonato
                FROM ult u
                JOIN clubes_pais cp ON cp.id_clube = u.id_clube
                LEFT JOIN jogadores j ON j.id_jogador = u.id_jogador
                WHERE u.rn = 1
                ORDER BY u.data_partida DESC, nome ASC
                LIMIT ?
                """,
                [pais_limpo, int(limit)],
            ).fetchall()

    return {
        "ok": True,
        "jogadores": [
            {
                "id": int(r[0]),
                "nome": str(r[1] or f"Jogador #{r[0]}"),
                "urlFoto": str(r[2]) if r[2] else None,
                "posicao": MAPA_POSICAO_GLOBAL.get(str(r[3] or ""), "MEI"),
                "idClubeAtual": int(r[4]) if r[4] is not None else None,
                "nomeClubeAtual": str(r[5]) if r[5] else None,
                "paisClubeAtual": str(r[6]) if r[6] else None,
                "urlEscudoClubeAtual": str(r[7]) if r[7] else None,
                "ultimaTemporada": str(r[8]) if r[8] else None,
                "ultimoCampeonato": str(r[9]) if r[9] else None,
            }
            for r in rows
        ],
    }


@app.get("/api/mercado/global/jogador/{id_jogador}/precificacao")
def obter_precificacao_jogador_global(
    id_jogador: int,
    temporada: int = Query(default=2027, ge=2020, le=2035),
) -> dict[str, Any]:
    with _LOCK:
        con = get_con()
        dados = _calcular_precificacao_jogador_global_db(con, id_jogador, temporada)
    return {"ok": True, "temporada": int(temporada), "jogador": dados}


def _listar_transferencias_mercado_db(
    con: duckdb.DuckDBPyConnection, temporada: int = 2026
) -> list[dict[str, Any]]:
    rows = con.execute(
        """
        SELECT
            id_transferencia,
            temporada,
            rodada_efetiva,
            id_jogador,
            id_clube_origem,
            tipo,
            id_clube_destino,
            ativo,
            CAST(criado_em AS VARCHAR),
            CAST(cancelado_em AS VARCHAR),
            jogador_json
        FROM resenha_fc_mercado_transferencias
        WHERE temporada = ?
        ORDER BY criado_em DESC, id_transferencia DESC
        """,
        [int(temporada)],
    ).fetchall()
    out: list[dict[str, Any]] = []
    for r in rows:
        snap = _safe_json_loads(r[10], None) if len(r) > 10 and r[10] else None
        out.append(
            {
                "idTransferencia": str(r[0]),
                "temporada": int(r[1]),
                "rodadaEfetiva": int(r[2]),
                "idJogador": int(r[3]),
                "idClubeOrigem": int(r[4]) if r[4] is not None else None,
                "tipo": str(r[5]),
                "idClubeDestino": int(r[6]) if r[6] is not None else None,
                "ativo": bool(r[7]),
                "criadoEm": str(r[8]) if r[8] else None,
                "canceladoEm": str(r[9]) if r[9] else None,
                "jogadorSnapshot": snap if isinstance(snap, dict) else None,
            }
        )
    return out


@app.get("/api/mercado/transferencias")
def listar_transferencias_mercado(
    temporada: int = Query(default=2026, ge=2020, le=2035),
) -> dict[str, Any]:
    with _LOCK:
        con = get_con()
        itens = _listar_transferencias_mercado_db(con, temporada)
    return {"ok": True, "temporada": int(temporada), "transferencias": itens}


@app.post("/api/mercado/transferencias")
def criar_transferencia_mercado(
    body: CriarTransferenciaMercadoBody,
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode registrar transferências.",
        )

    tipo = body.tipo.strip().lower()
    if tipo not in TIPOS_TRANSFERENCIA_MERCADO:
        raise HTTPException(
            status_code=400,
            detail="Tipo de transferência inválido. Escolha 'nacional' ou 'vendido'.",
        )

    destino = int(body.idClubeDestino) if body.idClubeDestino is not None else None
    origem = int(body.idClubeOrigem) if body.idClubeOrigem is not None else None

    if tipo == "nacional":
        if destino is None or destino <= 0:
            raise HTTPException(
                status_code=400, detail="Selecione o clube de destino da transferência."
            )
        if origem is not None and destino == origem:
            raise HTTPException(
                status_code=400,
                detail="O clube de destino deve ser diferente do clube atual do jogador.",
            )
    else:
        destino = None

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    id_tr = f"tr_{secrets.token_hex(6)}"

    with _LOCK:
        con = get_con()
        snap_final: dict[str, Any] | None = (
            dict(body.jogadorSnapshot) if isinstance(body.jogadorSnapshot, dict) else None
        )
        if tipo == "nacional" and (snap_final is None or snap_final.get("precoInicial") is None):
            try:
                calc = _calcular_precificacao_jogador_global_db(
                    con, int(body.idJogador), int(body.temporada)
                )
                if snap_final is None:
                    snap_final = calc
                else:
                    for k_c, v_c in calc.items():
                        snap_final.setdefault(k_c, v_c)
            except Exception:
                pass

        if snap_final is not None and body.precoInicialOverride is not None:
            snap_final["precoInicial"] = round(float(body.precoInicialOverride), 2)

        snap_json_str = (
            json.dumps(snap_final, ensure_ascii=False, separators=(",", ":"))
            if snap_final is not None
            else None
        )

        con.execute(
            """
            INSERT INTO resenha_fc_mercado_transferencias (
                id_transferencia, temporada, rodada_efetiva, id_jogador,
                id_clube_origem, tipo, id_clube_destino, ativo, criado_em, cancelado_em, jogador_json
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, ?, NULL, ?)
            """,
            [
                id_tr,
                int(body.temporada),
                int(body.rodadaEfetiva),
                int(body.idJogador),
                origem,
                tipo,
                destino,
                agora,
                snap_json_str,
            ],
        )
        itens = _listar_transferencias_mercado_db(con, body.temporada)

    criada = next((x for x in itens if x["idTransferencia"] == id_tr), None)
    return {
        "ok": True,
        "transferencia": criada,
        "transferencias": itens,
    }


@app.delete("/api/mercado/transferencias/{id_transferencia}")
def cancelar_transferencia_mercado(
    id_transferencia: str,
    temporada: int = Query(default=2026, ge=2020, le=2035),
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    """Cancela uma transferência (ex.: exame médico reprovado), revertendo o jogador imediatamente."""
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode cancelar transferências.",
        )

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    with _LOCK:
        con = get_con()
        existe = con.execute(
            "SELECT ativo FROM resenha_fc_mercado_transferencias WHERE id_transferencia = ?",
            [id_transferencia],
        ).fetchone()
        if not existe:
            raise HTTPException(status_code=404, detail="Transferência não encontrada.")

        con.execute(
            """
            UPDATE resenha_fc_mercado_transferencias
            SET ativo = FALSE, cancelado_em = ?
            WHERE id_transferencia = ?
            """,
            [agora, id_transferencia],
        )
        itens = _listar_transferencias_mercado_db(con, temporada)

    return {"ok": True, "idTransferencia": id_transferencia, "transferencias": itens}


# ==================== SÚMULAS E SUSPENSÕES AUTOMÁTICAS (TABELA ISOLADA) ====================


def _listar_sumulas_db(
    con: duckdb.DuckDBPyConnection, temporada: int = 2026
) -> list[dict[str, Any]]:
    rows = con.execute(
        """
        SELECT
            id_registro,
            temporada,
            rodada,
            id_jogo,
            gols_mandante,
            gols_visitante,
            gols_json,
            cartoes_json,
            CAST(atualizado_em AS VARCHAR)
        FROM resenha_fc_sumulas
        WHERE temporada = ?
        ORDER BY rodada ASC, id_jogo ASC
        """,
        [int(temporada)],
    ).fetchall()
    out: list[dict[str, Any]] = []
    for r in rows:
        out.append(
            {
                "idRegistro": str(r[0]),
                "temporada": int(r[1]),
                "rodada": int(r[2]),
                "idJogo": int(r[3]),
                "golsMandante": int(r[4]) if r[4] is not None else None,
                "golsVisitante": int(r[5]) if r[5] is not None else None,
                "gols": _safe_json_loads(r[6], []),
                "cartoes": _safe_json_loads(r[7], []),
                "atualizadoEm": str(r[8]) if r[8] else None,
            }
        )
    return out


def _calcular_suspensoes_sumulas_py(
    sumulas: list[dict[str, Any]], rodada_alvo: int
) -> tuple[list[dict[str, Any]], dict[int, int]]:
    """
    Percorre todas as súmulas até `rodada_alvo` e calcula:
    - Amarelos acumulados por jogador até `rodada_alvo`.
    - Jogadores automaticamente suspensos para `rodada_alvo + 1` (apenas 1 rodada):
      * Levou 1 cartão vermelho na `rodada_alvo`; OU
      * Somou múltiplo de 3 cartões amarelos na `rodada_alvo` (3º, 6º, 9º...) ou 2 amarelos na mesma rodada.
    """
    amarelos_antes: dict[int, int] = {}
    amarelos_na_rodada: dict[int, int] = {}
    vermelhos_na_rodada: dict[int, int] = {}

    for s in sumulas:
        rod = int(s["rodada"])
        if rod > rodada_alvo:
            continue
        for c in s.get("cartoes") or []:
            jid = int(c["idJogador"])
            tipo = str(c.get("tipo", "")).lower()
            if rod < rodada_alvo:
                if tipo == "amarelo":
                    amarelos_antes[jid] = amarelos_antes.get(jid, 0) + 1
            else:
                if tipo == "amarelo":
                    amarelos_na_rodada[jid] = amarelos_na_rodada.get(jid, 0) + 1
                elif tipo == "vermelho":
                    vermelhos_na_rodada[jid] = vermelhos_na_rodada.get(jid, 0) + 1

    amarelos_total: dict[int, int] = dict(amarelos_antes)
    for jid, qtd in amarelos_na_rodada.items():
        amarelos_total[jid] = amarelos_total.get(jid, 0) + qtd

    suspensos: list[dict[str, Any]] = []
    rod_susp = rodada_alvo + 1
    if rod_susp <= TOTAL_RODADAS_TEMPORADA:
        candidatos = set(amarelos_na_rodada.keys()) | set(vermelhos_na_rodada.keys())
        for jid in sorted(candidatos):
            qtd_v = vermelhos_na_rodada.get(jid, 0)
            qtd_a = amarelos_na_rodada.get(jid, 0)
            antes_a = amarelos_antes.get(jid, 0)
            depois_a = antes_a + qtd_a

            motivo: str | None = None
            if qtd_v >= 1:
                motivo = f"Suspensão automática: cartão vermelho na Rodada {rodada_alvo}"
            elif qtd_a >= 2:
                motivo = f"Suspensão automática: 2 cartões amarelos na Rodada {rodada_alvo}"
            elif qtd_a > 0 and (antes_a // 3) < (depois_a // 3):
                motivo = f"Suspensão automática: {depois_a}º cartão amarelo na Rodada {rodada_alvo}"

            if motivo:
                suspensos.append(
                    {
                        "idJogador": jid,
                        "rodada": rod_susp,
                        "motivo": motivo,
                    }
                )

    return suspensos, amarelos_total


@app.get("/api/sumulas")
def listar_sumulas(
    temporada: int = Query(default=2026, ge=2020, le=2035),
    rodada: int | None = Query(default=None, ge=1, le=38),
) -> dict[str, Any]:
    with _LOCK:
        con = get_con()
        todas = _listar_sumulas_db(con, temporada)

    rod_ref_calc = rodada if rodada is not None else 38
    suspensos_prox, amarelos_acum = _calcular_suspensoes_sumulas_py(todas, rod_ref_calc)
    return {
        "ok": True,
        "temporada": int(temporada),
        "sumulas": todas,
        "amarelosAcumulados": {str(k): v for k, v in amarelos_acum.items()},
        "suspensoesProximaRodada": suspensos_prox,
    }


@app.put("/api/sumulas/{id_jogo}")
def salvar_sumula_jogo(
    id_jogo: int,
    body: SalvarSumulaBody,
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode registrar súmulas.",
        )

    cartoes_limpos = []
    for c in body.cartoes:
        t = c.tipo.strip().lower()
        if t not in TIPOS_CARTAO_VALIDOS:
            raise HTTPException(status_code=400, detail="Tipo de cartão inválido.")
        cartoes_limpos.append(
            {"idJogador": int(c.idJogador), "idClube": int(c.idClube), "tipo": t}
        )

    gols_limpos = [
        {
            "idJogador": int(g.idJogador),
            "idClube": int(g.idClube),
            "quantidade": int(g.quantidade),
        }
        for g in body.gols
    ]

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    id_reg = f"{body.temporada}_r{body.rodada:02d}_j{id_jogo}"

    with _LOCK:
        con = get_con()
        con.execute("DELETE FROM resenha_fc_sumulas WHERE id_registro = ?", [id_reg])
        con.execute(
            """
            INSERT INTO resenha_fc_sumulas (
                id_registro, temporada, rodada, id_jogo,
                gols_mandante, gols_visitante, gols_json, cartoes_json, atualizado_em
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                id_reg,
                int(body.temporada),
                int(body.rodada),
                int(id_jogo),
                body.golsMandante,
                body.golsVisitante,
                json.dumps(gols_limpos, ensure_ascii=False, separators=(",", ":")),
                json.dumps(cartoes_limpos, ensure_ascii=False, separators=(",", ":")),
                agora,
            ],
        )

        todas = _listar_sumulas_db(con, body.temporada)
        suspensos_prox, amarelos_acum = _calcular_suspensoes_sumulas_py(todas, body.rodada)

        # Sincroniza suspensões automáticas APENAS para a rodada seguinte (rodada + 1)
        rod_prox = int(body.rodada) + 1
        if rod_prox <= TOTAL_RODADAS_TEMPORADA:
            prefixo_auto = f"{body.temporada}_r{rod_prox:02d}_auto_j%"
            con.execute(
                """
                DELETE FROM resenha_fc_disponibilidade
                WHERE temporada = ?
                  AND rodada = ?
                  AND id_registro LIKE ?
                """,
                [int(body.temporada), rod_prox, prefixo_auto],
            )
            if suspensos_prox:
                # Evita duplicar se já havia suspensão manual para o mesmo jogador nesta rodada
                ids_susp = [int(s["idJogador"]) for s in suspensos_prox]
                ph = ", ".join(["?"] * len(ids_susp))
                con.execute(
                    f"""
                    DELETE FROM resenha_fc_disponibilidade
                    WHERE temporada = ?
                      AND rodada = ?
                      AND status = 'suspenso'
                      AND id_jogador IN ({ph})
                    """,
                    [int(body.temporada), rod_prox, *ids_susp],
                )
                con.executemany(
                    """
                    INSERT INTO resenha_fc_disponibilidade (
                        id_registro, temporada, rodada, id_jogador, status, motivo, atualizado_em
                    )
                    VALUES (?, ?, ?, ?, 'suspenso', ?, ?)
                    """,
                    [
                        (
                            f"{body.temporada}_r{rod_prox:02d}_auto_j{int(s['idJogador'])}",
                            int(body.temporada),
                            rod_prox,
                            int(s["idJogador"]),
                            str(s["motivo"]),
                            agora,
                        )
                        for s in suspensos_prox
                    ],
                )

    return {
        "ok": True,
        "idJogo": int(id_jogo),
        "rodada": int(body.rodada),
        "sumulas": todas,
        "amarelosAcumulados": {str(k): v for k, v in amarelos_acum.items()},
        "suspensoesProximaRodada": suspensos_prox,
    }


# ==================== CALENDÁRIO DE JOGOS VÁLIDOS DA RODADA (TABELA ISOLADA) ====================


def _listar_jogos_desmarcados_db(
    con: duckdb.DuckDBPyConnection, temporada: int = 2026
) -> list[dict[str, int]]:
    rows = con.execute(
        """
        SELECT rodada, id_jogo
        FROM resenha_fc_calendario_jogos
        WHERE temporada = ? AND valido = FALSE
        ORDER BY rodada ASC, id_jogo ASC
        """,
        [int(temporada)],
    ).fetchall()
    return [{"rodada": int(r[0]), "idJogo": int(r[1])} for r in rows]


@app.get("/api/calendario/jogos")
def listar_calendario_jogos(
    temporada: int = Query(default=2026, ge=2020, le=2035),
) -> dict[str, Any]:
    with _LOCK:
        con = get_con()
        desmarcados = _listar_jogos_desmarcados_db(con, temporada)
    return {
        "ok": True,
        "temporada": int(temporada),
        "jogosDesmarcados": desmarcados,
    }


@app.put("/api/calendario/jogos/{id_jogo}")
def atualizar_calendario_jogo(
    id_jogo: int,
    body: AtualizarCalendarioJogoBody,
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode alterar o calendário da rodada.",
        )

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    id_reg = f"{body.temporada}_r{body.rodada:02d}_j{id_jogo}"

    with _LOCK:
        con = get_con()
        con.execute("DELETE FROM resenha_fc_calendario_jogos WHERE id_registro = ?", [id_reg])
        if not body.valido:
            con.execute(
                """
                INSERT INTO resenha_fc_calendario_jogos (
                    id_registro, temporada, rodada, id_jogo, valido, atualizado_em
                )
                VALUES (?, ?, ?, ?, FALSE, ?)
                """,
                [id_reg, int(body.temporada), int(body.rodada), int(id_jogo), agora],
            )
        desmarcados = _listar_jogos_desmarcados_db(con, body.temporada)

    return {
        "ok": True,
        "idJogo": int(id_jogo),
        "rodada": int(body.rodada),
        "valido": bool(body.valido),
        "jogosDesmarcados": desmarcados,
    }


# ==================== CONTROLE DE FECHAMENTO / ABERTURA DO MERCADO ====================


class SalvarMercadoConfigBody(BaseModel):
    temporada: int = Field(default=2027, ge=2020, le=2035)
    rodada: int = Field(..., ge=1, le=38)
    fechamentoEm: str | None = Field(default=None, max_length=40)
    fechadoManual: bool = Field(default=False)


class AcaoMercadoConfigBody(BaseModel):
    temporada: int = Field(default=2027, ge=2020, le=2035)
    rodada: int = Field(..., ge=1, le=38)


def _carregar_mercado_config_db(
    con: duckdb.DuckDBPyConnection, temporada: int, rodada: int
) -> dict[str, Any]:
    id_reg = f"{int(temporada)}_r{int(rodada):02d}"
    row = con.execute(
        """
        SELECT fechamento_em, fechado_manual, aberto_em, CAST(atualizado_em AS VARCHAR)
        FROM resenha_fc_mercado_config
        WHERE id_registro = ?
        """,
        [id_reg],
    ).fetchone()
    if not row:
        return {
            "temporada": int(temporada),
            "rodada": int(rodada),
            "fechamentoEm": None,
            "fechadoManual": False,
            "abertoEm": None,
            "atualizadoEm": None,
        }
    return {
        "temporada": int(temporada),
        "rodada": int(rodada),
        "fechamentoEm": str(row[0]) if row[0] else None,
        "fechadoManual": bool(row[1]),
        "abertoEm": str(row[2]) if row[2] else None,
        "atualizadoEm": str(row[3]) if row[3] else None,
    }


@app.get("/api/mercado/config")
def get_mercado_config(
    temporada: int = Query(default=2027, ge=2020, le=2035),
    rodada: int = Query(default=1, ge=1, le=38),
) -> dict[str, Any]:
    with _LOCK:
        con = get_con()
        cfg = _carregar_mercado_config_db(con, temporada, rodada)
    return {"ok": True, "config": cfg}


@app.put("/api/mercado/config")
def salvar_mercado_config(
    body: SalvarMercadoConfigBody,
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode configurar o fechamento do mercado.",
        )
    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    id_reg = f"{int(body.temporada)}_r{int(body.rodada):02d}"
    fechamento = (body.fechamentoEm or "").strip() or None

    with _LOCK:
        con = get_con()
        con.execute("DELETE FROM resenha_fc_mercado_config WHERE id_registro = ?", [id_reg])
        con.execute(
            """
            INSERT INTO resenha_fc_mercado_config (
                id_registro, temporada, rodada, fechamento_em, fechado_manual, aberto_em, atualizado_em
            )
            VALUES (?, ?, ?, ?, ?, NULL, ?)
            """,
            [id_reg, int(body.temporada), int(body.rodada), fechamento, bool(body.fechadoManual), agora],
        )
        cfg = _carregar_mercado_config_db(con, body.temporada, body.rodada)

    return {"ok": True, "config": cfg}


@app.post("/api/mercado/config/abrir")
def abrir_mercado_config(
    body: AcaoMercadoConfigBody,
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode abrir o mercado.",
        )
    agora_utc = datetime.now(timezone.utc)
    agora = agora_utc.replace(tzinfo=None)
    aberto_iso = agora_utc.isoformat()
    id_reg = f"{int(body.temporada)}_r{int(body.rodada):02d}"

    with _LOCK:
        con = get_con()
        con.execute("DELETE FROM resenha_fc_mercado_config WHERE id_registro = ?", [id_reg])
        con.execute(
            """
            INSERT INTO resenha_fc_mercado_config (
                id_registro, temporada, rodada, fechamento_em, fechado_manual, aberto_em, atualizado_em
            )
            VALUES (?, ?, ?, NULL, FALSE, ?, ?)
            """,
            [id_reg, int(body.temporada), int(body.rodada), aberto_iso, agora],
        )
        cfg = _carregar_mercado_config_db(con, body.temporada, body.rodada)

    return {"ok": True, "config": cfg}


# ==================== EDIÇÕES COMPLETAS DO CALENDÁRIO (DATA, HORA, ADIADO, CLUBES) ====================


class SalvarCalendarioEdicaoBody(BaseModel):
    temporada: int = Field(default=2027, ge=2020, le=2035)
    rodada: int = Field(..., ge=1, le=38)
    data: str = Field(default="", max_length=20)
    hora: str | None = Field(default=None, max_length=10)
    adiado: bool = Field(default=False)
    idMandante: int | None = Field(default=None, ge=1)
    idVisitante: int | None = Field(default=None, ge=1)
    valido: bool = Field(default=True)


def _listar_calendario_edicoes_db(
    con: duckdb.DuckDBPyConnection, temporada: int
) -> list[dict[str, Any]]:
    rows = con.execute(
        """
        SELECT
            id_jogo, rodada, data_jogo, hora_jogo, adiado,
            id_mandante, id_visitante, valido, CAST(atualizado_em AS VARCHAR)
        FROM resenha_fc_calendario_edicoes
        WHERE temporada = ?
        ORDER BY rodada ASC, id_jogo ASC
        """,
        [int(temporada)],
    ).fetchall()
    return [
        {
            "idJogo": int(r[0]),
            "rodada": int(r[1]),
            "data": str(r[2]) if r[2] else "",
            "hora": str(r[3]) if r[3] else None,
            "adiado": bool(r[4]),
            "idMandante": int(r[5]) if r[5] is not None else None,
            "idVisitante": int(r[6]) if r[6] is not None else None,
            "valido": bool(r[7]),
            "atualizadoEm": str(r[8]) if r[8] else None,
        }
        for r in rows
    ]


@app.get("/api/calendario/edicoes")
def listar_calendario_edicoes(
    temporada: int = Query(default=2027, ge=2020, le=2035),
) -> dict[str, Any]:
    with _LOCK:
        con = get_con()
        edicoes = _listar_calendario_edicoes_db(con, temporada)
    return {"ok": True, "temporada": int(temporada), "edicoes": edicoes}


@app.put("/api/calendario/edicoes/{id_jogo}")
def salvar_calendario_edicao(
    id_jogo: int,
    body: SalvarCalendarioEdicaoBody,
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> dict[str, Any]:
    if (x_user_email or "").strip().lower() != ADMIN_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Apenas o administrador autorizado pode editar o calendário.",
        )
    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    id_reg = f"{int(body.temporada)}_j{int(id_jogo)}"
    data_limpa = "" if body.adiado else (body.data or "").strip()
    hora_limpa = "" if body.adiado else (body.hora or "").strip()

    with _LOCK:
        con = get_con()
        con.execute("DELETE FROM resenha_fc_calendario_edicoes WHERE id_registro = ?", [id_reg])
        con.execute(
            """
            INSERT INTO resenha_fc_calendario_edicoes (
                id_registro, temporada, id_jogo, rodada, data_jogo, hora_jogo,
                adiado, id_mandante, id_visitante, valido, atualizado_em
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                id_reg,
                int(body.temporada),
                int(id_jogo),
                int(body.rodada),
                data_limpa,
                hora_limpa,
                bool(body.adiado),
                int(body.idMandante) if body.idMandante is not None else None,
                int(body.idVisitante) if body.idVisitante is not None else None,
                bool(body.valido),
                agora,
            ],
        )

        # Mantém resenha_fc_calendario_jogos sincronizada quanto à validade na rodada
        id_cal_val = f"{int(body.temporada)}_r{int(body.rodada):02d}_j{int(id_jogo)}"
        con.execute("DELETE FROM resenha_fc_calendario_jogos WHERE id_registro = ?", [id_cal_val])
        if not body.valido:
            con.execute(
                """
                INSERT INTO resenha_fc_calendario_jogos (
                    id_registro, temporada, rodada, id_jogo, valido, atualizado_em
                )
                VALUES (?, ?, ?, ?, FALSE, ?)
                """,
                [id_cal_val, int(body.temporada), int(body.rodada), int(id_jogo), agora],
            )

        edicoes = _listar_calendario_edicoes_db(con, body.temporada)
        desmarcados = _listar_jogos_desmarcados_db(con, body.temporada)

    return {
        "ok": True,
        "temporada": int(body.temporada),
        "idJogo": int(id_jogo),
        "edicoes": edicoes,
        "jogosDesmarcados": desmarcados,
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8001, log_level="info")
