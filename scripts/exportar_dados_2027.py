"""
Script SOMENTE LEITURA para gerar `public/data/bootstrap-2027.json` do Brasileirão 2027.
- Executa apenas SELECT no MotherDuck (nunca altera tabelas originais).
- Carrega os 20 clubes da Série A 2027 (16 remanescentes de 2026 + Fortaleza, Juventude, Novorizontino e Vila Nova-GO).
- Monta elencos, fotos, técnicos e preços iniciais a partir do desempenho de 2026.
- Inclui as 38 rodadas (380 jogos) oficiais de 2027 com hora em branco e datas editáveis no Calendário.
"""
from __future__ import annotations

import json
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
APP_ROOT = SCRIPT_DIR.parent
sys.path.insert(0, str(SCRIPT_DIR))

from api_admin import get_con  # noqa: E402

BOOTSTRAP_2026_PATH = APP_ROOT / "public" / "data" / "bootstrap.json"
BOOTSTRAP_2027_PATH = APP_ROOT / "public" / "data" / "bootstrap-2027.json"

PROMOVIDOS_2027_IDS: dict[str, int] = {
    "Fortaleza": 2020,
    "Juventude": 1980,
    "Novorizontino": 135514,
    "Vila Nova-GO": 2021,
}

PALETA_EXTRAS_2027: dict[str, tuple[str, str, str]] = {
    "Fortaleza": ("FOR", "#1D4ED8", "#DC2626"),
    "Juventude": ("JUV", "#15803D", "#F8FAFC"),
    "Novorizontino": ("NOV", "#EAB308", "#111827"),
    "Vila Nova-GO": ("VIL", "#DC2626", "#F8FAFC"),
}

NORMALIZACAO_CLUBE_2027: dict[str, str] = {
    "Atlético Mineiro": "Atlético",
    "Red Bull Bragantino": "Bragantino",
    "Grêmio Novorizontino": "Novorizontino",
    "Athletico Paranaense": "Athletico-PR",
    "Vila Nova": "Vila Nova-GO",
}

MAPA_POSICAO = {
    "Goleiro": "GOL",
    "Defensor": "DEF",
    "Meio-campista": "MEI",
    "Atacante": "ATA",
}

JOGOS_2027_RAW = """
1	Fluminense	Mirassol
1	Vasco	Corinthians
1	Palmeiras	Fortaleza
1	São Paulo	Bahia
1	Grêmio Novorizontino	Coritiba
1	Atlético Mineiro	Juventude
1	Grêmio	Red Bull Bragantino
1	Athletico Paranaense	Santos
1	Vitória	Cruzeiro
1	Vila Nova	Flamengo
2	Flamengo	Athletico Paranaense
2	Red Bull Bragantino	Vitória
2	Corinthians	Fluminense
2	Santos	Atlético Mineiro
2	Mirassol	Grêmio
2	Cruzeiro	Palmeiras
2	Juventude	São Paulo
2	Coritiba	Vasco
2	Bahia	Grêmio Novorizontino
2	Fortaleza	Vila Nova
3	Fluminense	Bahia
3	Red Bull Bragantino	Mirassol
3	Palmeiras	Vasco
3	São Paulo	Cruzeiro
3	Grêmio Novorizontino	Santos
3	Atlético Mineiro	Corinthians
3	Grêmio	Flamengo
3	Athletico Paranaense	Juventude
3	Vitória	Vila Nova
3	Fortaleza	Coritiba
4	Flamengo	Fortaleza
4	Vasco	Grêmio Novorizontino
4	Corinthians	Red Bull Bragantino
4	Santos	Vitória
4	Mirassol	São Paulo
4	Cruzeiro	Fluminense
4	Juventude	Palmeiras
4	Coritiba	Grêmio
4	Bahia	Atlético Mineiro
4	Vila Nova	Athletico Paranaense
5	Fluminense	Grêmio
5	Vasco	Flamengo
5	Palmeiras	Mirassol
5	São Paulo	Corinthians
5	Grêmio Novorizontino	Red Bull Bragantino
5	Atlético Mineiro	Cruzeiro
5	Juventude	Vila Nova
5	Athletico Paranaense	Coritiba
5	Bahia	Vitória
5	Fortaleza	Santos
6	Flamengo	Juventude
6	Red Bull Bragantino	Coritiba
6	Corinthians	Grêmio Novorizontino
6	Santos	Palmeiras
6	Mirassol	Fortaleza
6	Cruzeiro	Bahia
6	Grêmio	Atlético Mineiro
6	Athletico Paranaense	Fluminense
6	Vitória	São Paulo
6	Vila Nova	Vasco
7	Fluminense	Vila Nova
7	Vasco	Athletico Paranaense
7	Palmeiras	Flamengo
7	São Paulo	Grêmio
7	Grêmio Novorizontino	Vitória
7	Atlético Mineiro	Red Bull Bragantino
7	Juventude	Cruzeiro
7	Coritiba	Mirassol
7	Bahia	Santos
7	Fortaleza	Corinthians
8	Fluminense	Atlético Mineiro
8	Red Bull Bragantino	São Paulo
8	Corinthians	Coritiba
8	Santos	Flamengo
8	Mirassol	Bahia
8	Cruzeiro	Vasco
8	Grêmio	Fortaleza
8	Athletico Paranaense	Grêmio Novorizontino
8	Vitória	Juventude
8	Vila Nova	Palmeiras
9	Flamengo	Cruzeiro
9	Vasco	Grêmio
9	Palmeiras	Athletico Paranaense
9	Santos	São Paulo
9	Grêmio Novorizontino	Mirassol
9	Atlético Mineiro	Vitória
9	Juventude	Fluminense
9	Coritiba	Vila Nova
9	Bahia	Corinthians
9	Fortaleza	Red Bull Bragantino
10	Fluminense	Flamengo
10	Red Bull Bragantino	Juventude
10	Palmeiras	Corinthians
10	São Paulo	Grêmio Novorizontino
10	Mirassol	Cruzeiro
10	Atlético Mineiro	Coritiba
10	Grêmio	Santos
10	Athletico Paranaense	Fortaleza
10	Vitória	Vasco
10	Vila Nova	Bahia
11	Flamengo	Vitória
11	Vasco	Atlético Mineiro
11	Corinthians	Vila Nova
11	Santos	Mirassol
11	Grêmio Novorizontino	Palmeiras
11	Cruzeiro	Athletico Paranaense
11	Juventude	Grêmio
11	Coritiba	São Paulo
11	Bahia	Red Bull Bragantino
11	Fortaleza	Fluminense
12	Fluminense	Santos
12	Red Bull Bragantino	Cruzeiro
12	Corinthians	Juventude
12	São Paulo	Vasco
12	Mirassol	Flamengo
12	Atlético Mineiro	Vila Nova
12	Grêmio	Athletico Paranaense
12	Coritiba	Bahia
12	Vitória	Palmeiras
12	Fortaleza	Grêmio Novorizontino
13	Flamengo	Corinthians
13	Vasco	Red Bull Bragantino
13	Palmeiras	Atlético Mineiro
13	Santos	Coritiba
13	Grêmio Novorizontino	Fluminense
13	Cruzeiro	Grêmio
13	Juventude	Mirassol
13	Athletico Paranaense	Vitória
13	Bahia	Fortaleza
13	Vila Nova	São Paulo
14	Fluminense	Vasco
14	Red Bull Bragantino	Palmeiras
14	Corinthians	Santos
14	São Paulo	Athletico Paranaense
14	Grêmio Novorizontino	Vila Nova
14	Atlético Mineiro	Mirassol
14	Grêmio	Vitória
14	Coritiba	Cruzeiro
14	Bahia	Flamengo
14	Fortaleza	Juventude
15	Flamengo	Grêmio Novorizontino
15	Vasco	Bahia
15	Palmeiras	São Paulo
15	Santos	Red Bull Bragantino
15	Mirassol	Corinthians
15	Cruzeiro	Fortaleza
15	Juventude	Coritiba
15	Athletico Paranaense	Atlético Mineiro
15	Vitória	Fluminense
15	Vila Nova	Grêmio
16	Fluminense	Palmeiras
16	Red Bull Bragantino	Vila Nova
16	Corinthians	Cruzeiro
16	Santos	Juventude
16	Mirassol	Vasco
16	Atlético Mineiro	São Paulo
16	Grêmio	Grêmio Novorizontino
16	Coritiba	Flamengo
16	Bahia	Athletico Paranaense
16	Fortaleza	Vitória
17	Flamengo	Red Bull Bragantino
17	Vasco	Fortaleza
17	Palmeiras	Grêmio
17	São Paulo	Fluminense
17	Grêmio Novorizontino	Atlético Mineiro
17	Cruzeiro	Santos
17	Juventude	Bahia
17	Athletico Paranaense	Corinthians
17	Vitória	Coritiba
17	Vila Nova	Mirassol
18	Flamengo	São Paulo
18	Red Bull Bragantino	Fluminense
18	Corinthians	Vitória
18	Santos	Vila Nova
18	Mirassol	Athletico Paranaense
18	Cruzeiro	Grêmio Novorizontino
18	Juventude	Vasco
18	Coritiba	Palmeiras
18	Bahia	Grêmio
18	Fortaleza	Atlético Mineiro
19	Fluminense	Coritiba
19	Vasco	Santos
19	Palmeiras	Bahia
19	São Paulo	Fortaleza
19	Grêmio Novorizontino	Juventude
19	Atlético Mineiro	Flamengo
19	Grêmio	Corinthians
19	Athletico Paranaense	Red Bull Bragantino
19	Vitória	Mirassol
19	Vila Nova	Cruzeiro
20	Flamengo	Vila Nova
20	Red Bull Bragantino	Grêmio
20	Corinthians	Vasco
20	Santos	Athletico Paranaense
20	Mirassol	Fluminense
20	Cruzeiro	Vitória
20	Juventude	Atlético Mineiro
20	Coritiba	Grêmio Novorizontino
20	Bahia	São Paulo
20	Fortaleza	Palmeiras
21	Fluminense	Corinthians
21	Vasco	Coritiba
21	Palmeiras	Cruzeiro
21	São Paulo	Juventude
21	Grêmio Novorizontino	Bahia
21	Atlético Mineiro	Santos
21	Grêmio	Mirassol
21	Athletico Paranaense	Flamengo
21	Vitória	Red Bull Bragantino
21	Vila Nova	Fortaleza
22	Flamengo	Grêmio
22	Vasco	Palmeiras
22	Corinthians	Atlético Mineiro
22	Santos	Grêmio Novorizontino
22	Mirassol	Red Bull Bragantino
22	Cruzeiro	São Paulo
22	Juventude	Athletico Paranaense
22	Coritiba	Fortaleza
22	Bahia	Fluminense
22	Vila Nova	Vitória
23	Fluminense	Cruzeiro
23	Red Bull Bragantino	Corinthians
23	Palmeiras	Juventude
23	São Paulo	Mirassol
23	Grêmio Novorizontino	Vasco
23	Atlético Mineiro	Bahia
23	Grêmio	Coritiba
23	Athletico Paranaense	Vila Nova
23	Vitória	Santos
23	Fortaleza	Flamengo
24	Flamengo	Vasco
24	Red Bull Bragantino	Grêmio Novorizontino
24	Corinthians	São Paulo
24	Santos	Fortaleza
24	Mirassol	Palmeiras
24	Cruzeiro	Atlético Mineiro
24	Grêmio	Fluminense
24	Coritiba	Athletico Paranaense
24	Vitória	Bahia
24	Vila Nova	Juventude
25	Fluminense	Athletico Paranaense
25	Vasco	Vila Nova
25	Palmeiras	Santos
25	São Paulo	Vitória
25	Grêmio Novorizontino	Corinthians
25	Atlético Mineiro	Grêmio
25	Juventude	Flamengo
25	Coritiba	Red Bull Bragantino
25	Bahia	Cruzeiro
25	Fortaleza	Mirassol
26	Flamengo	Palmeiras
26	Red Bull Bragantino	Atlético Mineiro
26	Corinthians	Fortaleza
26	Santos	Bahia
26	Mirassol	Coritiba
26	Cruzeiro	Juventude
26	Grêmio	São Paulo
26	Athletico Paranaense	Vasco
26	Vitória	Grêmio Novorizontino
26	Vila Nova	Fluminense
27	Flamengo	Santos
27	Vasco	Cruzeiro
27	Palmeiras	Vila Nova
27	São Paulo	Red Bull Bragantino
27	Grêmio Novorizontino	Athletico Paranaense
27	Atlético Mineiro	Fluminense
27	Juventude	Vitória
27	Coritiba	Corinthians
27	Bahia	Mirassol
27	Fortaleza	Grêmio
28	Fluminense	Juventude
28	Red Bull Bragantino	Fortaleza
28	Corinthians	Bahia
28	São Paulo	Santos
28	Mirassol	Grêmio Novorizontino
28	Cruzeiro	Flamengo
28	Grêmio	Vasco
28	Athletico Paranaense	Palmeiras
28	Vitória	Atlético Mineiro
28	Vila Nova	Coritiba
29	Flamengo	Fluminense
29	Vasco	Vitória
29	Corinthians	Palmeiras
29	Santos	Grêmio
29	Grêmio Novorizontino	São Paulo
29	Cruzeiro	Mirassol
29	Juventude	Red Bull Bragantino
29	Coritiba	Atlético Mineiro
29	Bahia	Vila Nova
29	Fortaleza	Athletico Paranaense
30	Fluminense	Fortaleza
30	Red Bull Bragantino	Bahia
30	Palmeiras	Grêmio Novorizontino
30	São Paulo	Coritiba
30	Mirassol	Santos
30	Atlético Mineiro	Vasco
30	Grêmio	Juventude
30	Athletico Paranaense	Cruzeiro
30	Vitória	Flamengo
30	Vila Nova	Corinthians
31	Flamengo	Mirassol
31	Vasco	São Paulo
31	Palmeiras	Vitória
31	Santos	Fluminense
31	Grêmio Novorizontino	Fortaleza
31	Cruzeiro	Red Bull Bragantino
31	Juventude	Corinthians
31	Athletico Paranaense	Grêmio
31	Bahia	Coritiba
31	Vila Nova	Atlético Mineiro
32	Fluminense	Grêmio Novorizontino
32	Red Bull Bragantino	Vasco
32	Corinthians	Flamengo
32	São Paulo	Vila Nova
32	Mirassol	Juventude
32	Atlético Mineiro	Palmeiras
32	Grêmio	Cruzeiro
32	Coritiba	Santos
32	Vitória	Athletico Paranaense
32	Fortaleza	Bahia
33	Flamengo	Bahia
33	Vasco	Fluminense
33	Palmeiras	Red Bull Bragantino
33	Santos	Corinthians
33	Mirassol	Atlético Mineiro
33	Cruzeiro	Coritiba
33	Juventude	Fortaleza
33	Athletico Paranaense	São Paulo
33	Vitória	Grêmio
33	Vila Nova	Grêmio Novorizontino
34	Fluminense	Vitória
34	Red Bull Bragantino	Santos
34	Corinthians	Mirassol
34	São Paulo	Palmeiras
34	Grêmio Novorizontino	Flamengo
34	Atlético Mineiro	Athletico Paranaense
34	Grêmio	Vila Nova
34	Coritiba	Juventude
34	Bahia	Vasco
34	Fortaleza	Cruzeiro
35	Flamengo	Coritiba
35	Vasco	Mirassol
35	Palmeiras	Fluminense
35	São Paulo	Atlético Mineiro
35	Grêmio Novorizontino	Grêmio
35	Cruzeiro	Corinthians
35	Juventude	Santos
35	Athletico Paranaense	Bahia
35	Vitória	Fortaleza
35	Vila Nova	Red Bull Bragantino
36	Fluminense	São Paulo
36	Red Bull Bragantino	Flamengo
36	Corinthians	Athletico Paranaense
36	Santos	Cruzeiro
36	Mirassol	Vila Nova
36	Atlético Mineiro	Grêmio Novorizontino
36	Grêmio	Palmeiras
36	Coritiba	Vitória
36	Bahia	Juventude
36	Fortaleza	Vasco
37	Fluminense	Red Bull Bragantino
37	Vasco	Juventude
37	Palmeiras	Coritiba
37	São Paulo	Flamengo
37	Grêmio Novorizontino	Cruzeiro
37	Atlético Mineiro	Fortaleza
37	Grêmio	Bahia
37	Athletico Paranaense	Mirassol
37	Vitória	Corinthians
37	Vila Nova	Santos
38	Flamengo	Atlético Mineiro
38	Red Bull Bragantino	Athletico Paranaense
38	Corinthians	Grêmio
38	Santos	Vasco
38	Mirassol	Vitória
38	Cruzeiro	Vila Nova
38	Juventude	Grêmio Novorizontino
38	Coritiba	Fluminense
38	Bahia	Palmeiras
38	Fortaleza	São Paulo
""".strip()


def norm_nome_clube(raw: str) -> str:
    limpo = raw.strip()
    return NORMALIZACAO_CLUBE_2027.get(limpo, limpo)


def main() -> None:
    boot26 = json.loads(BOOTSTRAP_2026_PATH.read_text(encoding="utf-8"))

    # 1. Parsing e validação rigorosa dos 380 jogos de 2027
    jogos_parsed: list[tuple[int, str, str]] = []
    nomes_clubes_2027: set[str] = set()
    for linha in JOGOS_2027_RAW.splitlines():
        linha = linha.strip()
        if not linha:
            continue
        partes = [p.strip() for p in linha.split("\t")]
        assert len(partes) == 3, f"Linha inválida: {linha}"
        rod = int(partes[0])
        casa = norm_nome_clube(partes[1])
        fora = norm_nome_clube(partes[2])
        assert casa != fora, f"Confronto duplicado: {casa}"
        jogos_parsed.append((rod, casa, fora))
        nomes_clubes_2027.add(casa)
        nomes_clubes_2027.add(fora)

    assert len(jogos_parsed) == 380, f"Esperado 380 jogos, obtido {len(jogos_parsed)}"
    assert len(nomes_clubes_2027) == 20, f"Esperado 20 clubes, obtido {sorted(nomes_clubes_2027)}"
    por_rod = Counter(r for r, _, _ in jogos_parsed)
    for r in range(1, 39):
        assert por_rod[r] == 10, f"Rodada {r} tem {por_rod[r]} jogos"
    pares = Counter((c, f) for _, c, f in jogos_parsed)
    assert len(pares) == 380 and all(v == 1 for v in pares.values()), "Tabela 2027 não é turno e returno exato!"

    # 2. Monta os 20 clubes de 2027 (16 mantidos de 2026 + 4 promovidos com escudos do MotherDuck)
    clubes26_por_nome = {c["nome"]: c for c in boot26["clubes"]}
    con = get_con()

    prom_ids = list(PROMOVIDOS_2027_IDS.values())
    ph_prom = ", ".join(str(x) for x in prom_ids)
    rows_clubes_prom = con.execute(
        f"SELECT id_clube, clube, url_escudo FROM clubes WHERE id_clube IN ({ph_prom})"
    ).fetchall()
    escudos_prom = {int(r[0]): (str(r[2]) if r[2] else None) for r in rows_clubes_prom}

    clubes_2027: list[dict[str, Any]] = []
    for nome in sorted(nomes_clubes_2027):
        if nome in clubes26_por_nome:
            base = dict(clubes26_por_nome[nome])
            base["promovido2026"] = False
            clubes_2027.append(base)
        else:
            cid = PROMOVIDOS_2027_IDS[nome]
            sigla, cor1, cor2 = PALETA_EXTRAS_2027[nome]
            clubes_2027.append(
                {
                    "id": cid,
                    "nome": nome,
                    "sigla": sigla,
                    "urlEscudo": escudos_prom.get(cid),
                    "corPrimaria": cor1,
                    "corSecundaria": cor2,
                    "promovido2026": True,
                }
            )

    clube_id_por_nome = {c["nome"]: int(c["id"]) for c in clubes_2027}
    ids_clubes_2027 = set(clube_id_por_nome.values())

    # 3. Agenda de 380 jogos de 2027 (idJogo determinístico 20270001..20270380, data="", hora=None)
    agenda_2027: list[dict[str, Any]] = []
    cont_rod: Counter[int] = Counter()
    for rod, casa, fora in jogos_parsed:
        cont_rod[rod] += 1
        id_jogo = 20270000 + rod * 100 + cont_rod[rod]
        agenda_2027.append(
            {
                "idJogo": id_jogo,
                "rodada": rod,
                "data": "",
                "hora": None,
                "estadio": None,
                "idMandante": clube_id_por_nome[casa],
                "idVisitante": clube_id_por_nome[fora],
            }
        )

    # 4. Jogadores e técnicos:
    #    - Mantém jogadores de 2026 cujo clube final pertence aos 16 clubes remanescentes
    #    - Adiciona jogadores e técnicos de 2026 (Série B / todas competições 2026) dos 4 clubes promovidos
    jogadores_por_id: dict[int, dict[str, Any]] = {}
    for j in boot26["jogadores"]:
        cid = int(j["idClubeInicial"])
        if cid in ids_clubes_2027:
            copia = dict(j)
            copia["clubesTemporada"] = [cid]
            jogadores_por_id[int(j["id"])] = copia

    # Busca elenco 2026 dos 4 clubes promovidos no MotherDuck (Brasileiro B 2026)
    rows_jog_prom = con.execute(
        f"""
        WITH ult AS (
            SELECT
                e.id_jogador,
                e.id_clube,
                e.nome_jogador,
                e.posicao,
                e.data_partida,
                ROW_NUMBER() OVER (PARTITION BY e.id_jogador ORDER BY e.data_partida DESC, e.id_jogo DESC) AS rn
            FROM estatisticas_jogadores e
            WHERE e.id_clube IN ({ph_prom})
              AND e.temporada = '2026'
              AND e.campeonato = 'Brasileiro B'
              AND COALESCE(e.minutos_jogados, 0) > 0
        ),
        resumo AS (
            SELECT
                e.id_jogador,
                COUNT(DISTINCT e.id_jogo) AS jogos,
                SUM(COALESCE(e.gols, 0)) AS gols,
                SUM(COALESCE(e.assistencias, 0)) AS assistencias
            FROM estatisticas_jogadores e
            WHERE e.id_clube IN ({ph_prom})
              AND e.temporada = '2026'
              AND e.campeonato = 'Brasileiro B'
              AND COALESCE(e.minutos_jogados, 0) > 0
            GROUP BY e.id_jogador
        )
        SELECT
            u.id_jogador, u.id_clube, COALESCE(j.nome_jogador, u.nome_jogador),
            u.posicao, j.url_foto, r.jogos, r.gols, r.assistencias
        FROM ult u
        LEFT JOIN jogadores j ON j.id_jogador = u.id_jogador
        LEFT JOIN resumo r ON r.id_jogador = u.id_jogador
        WHERE u.rn = 1
        ORDER BY u.id_clube, u.nome_jogador
        """
    ).fetchall()

    for r in rows_jog_prom:
        jid = int(r[0])
        cid = int(r[1])
        nome = str(r[2] or "").strip()
        pos_raw = str(r[3] or "").strip()
        pos = MAPA_POSICAO.get(pos_raw, "MEI")
        foto = str(r[4]) if r[4] else None
        jogos_26 = int(r[5] or 0)
        gols_26 = int(r[6] or 0)
        ass_26 = int(r[7] or 0)
        if not nome:
            continue
        # Preço inicial calibrado para promovidos (entre 3.50 e 11.50 conforme produção 2026)
        preco_est = round(min(11.5, max(3.5, 4.2 + jogos_26 * 0.08 + gols_26 * 0.45 + ass_26 * 0.25)), 2)
        if jid not in jogadores_por_id:
            jogadores_por_id[jid] = {
                "id": jid,
                "nome": nome,
                "nomeOriginal": nome,
                "posicao": pos,
                "posicaoOriginal": pos,
                "posicaoDetalhada": pos,
                "idClubeInicial": cid,
                "clubesTemporada": [cid],
                "urlFoto": foto,
                "precoInicial": preco_est,
                "origemPreco": {
                    "origem": "serie_b_2025",
                    "temporadaUsada": 2026,
                    "jogos": jogos_26,
                    "somaPontosBruta": 0,
                    "mediaBruta": None,
                    "notaAjustada": None,
                    "percentil": 0.35,
                },
                "historico": [],
            }

    # Técnicos: mantém técnicos dos 16 clubes + último técnico de 2026 de cada um dos 4 promovidos
    tecnicos_por_id: dict[int, dict[str, Any]] = {}
    for t in boot26["tecnicos"]:
        cid = int(t["idClubeInicial"])
        if cid in ids_clubes_2027:
            copia = dict(t)
            copia["clubesTemporada"] = [cid]
            copia["rodadasAtivas"] = list(range(1, 39))
            tecnicos_por_id[int(t["id"])] = copia

    rows_tec_prom = con.execute(
        f"""
        WITH ult AS (
            SELECT
                id_tecnico, id_clube, nome_tecnico, data_partida,
                ROW_NUMBER() OVER (PARTITION BY id_clube ORDER BY data_partida DESC, id_jogo DESC) AS rn
            FROM tecnicos
            WHERE id_clube IN ({ph_prom})
              AND temporada = '2026'
              AND campeonato = 'Brasileiro B'
              AND id_tecnico IS NOT NULL
        )
        SELECT id_tecnico, id_clube, nome_tecnico
        FROM ult
        WHERE rn = 1
        """
    ).fetchall()

    for r in rows_tec_prom:
        tid = int(r[0])
        cid = int(r[1])
        nome = str(r[2] or "").strip()
        if not nome:
            continue
        tecnicos_por_id[tid] = {
            "id": tid,
            "nome": nome,
            "nomeOriginal": nome,
            "idClubeInicial": cid,
            "clubesTemporada": [cid],
            "rodadasAtivas": list(range(1, 39)),
            "urlFoto": None,
            "precoInicial": 5.08,
            "origemPreco": {
                "origem": "sem_historico",
                "temporadaUsada": 2026,
                "jogos": 0,
                "somaPontosBruta": 0,
                "mediaBruta": None,
                "notaAjustada": None,
                "percentil": 0.35,
            },
            "historico": [],
        }

    # Tabela de referência (20 clubes de 2027 ordenados: 16 remanescentes + 4 promovidos em baixo)
    tabela_ref: list[dict[str, Any]] = []
    pos = 1
    for linha in boot26.get("tabelaFinal2025", []):
        if int(linha["idClube"]) in ids_clubes_2027:
            copia = dict(linha)
            copia["posicao"] = pos
            copia["metade"] = "cima" if pos <= 10 else "baixo"
            tabela_ref.append(copia)
            pos += 1
    ja_na_ref = {int(l["idClube"]) for l in tabela_ref}
    for c in clubes_2027:
        if int(c["id"]) not in ja_na_ref:
            tabela_ref.append(
                {
                    "posicao": pos,
                    "idClube": int(c["id"]),
                    "nomeClube": c["nome"],
                    "pontos": 0,
                    "jogos": 0,
                    "vitorias": 0,
                    "empates": 0,
                    "derrotas": 0,
                    "golsPro": 0,
                    "golsContra": 0,
                    "saldoGols": 0,
                    "metade": "cima" if pos <= 10 else "baixo",
                }
            )
            pos += 1

    bootstrap_2027 = {
        "geradoEm": datetime.now(timezone.utc).isoformat(),
        "temporada": 2027,
        "calibracao": boot26["calibracao"],
        "clubes": clubes_2027,
        "agenda": agenda_2027,
        "tabelaFinal2025": tabela_ref,
        "jogadores": sorted(jogadores_por_id.values(), key=lambda x: x["nome"]),
        "tecnicos": sorted(tecnicos_por_id.values(), key=lambda x: x["nome"]),
    }

    BOOTSTRAP_2027_PATH.write_text(
        json.dumps(bootstrap_2027, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(
        f"BOOTSTRAP_2027_OK clubes={len(clubes_2027)} agenda={len(agenda_2027)} "
        f"jogadores={len(bootstrap_2027['jogadores'])} tecnicos={len(bootstrap_2027['tecnicos'])}"
    )


if __name__ == "__main__":
    main()
