import { BookOpen, Info } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';

interface RulesTabProps {
  fatorSerieB: number;
  kValorizacao: number;
}

export function RulesTab({ fatorSerieB, kValorizacao }: RulesTabProps) {
  const S = APP_CONFIG.scoring;
  const P = APP_CONFIG.pricing;

  const fmtPts = (valor: number, casasMin = 0): string => {
    const abs = Math.abs(valor);
    const texto =
      casasMin > 0
        ? abs.toFixed(casasMin).replace('.', ',')
        : String(abs).replace('.', ',');
    return valor > 0 ? `+${texto}` : `-${texto}`;
  };

  const tabelaPontos: Array<[string, string, string]> = [
    ['Gol', 'Todos', fmtPts(S.gol)],
    ['Assistência', 'Todos', fmtPts(S.assistencia)],
    ['Finalização na trave', 'Todos', fmtPts(S.finalizacaoTrave)],
    ['Finalização defendida', 'Todos', fmtPts(S.finalizacaoNoGol)],
    ['Finalização para fora', 'Todos', fmtPts(S.finalizacaoFora)],
    ['Falta sofrida', 'Todos', fmtPts(S.faltaSofrida)],
    ['Pênalti sofrido', 'Todos', fmtPts(S.penaltiSofrido)],
    ['Desarme realizado', 'Todos', fmtPts(S.desarme)],
    ['Jogo sem sofrer gols (11+ min em campo)', 'GOL, DEF', fmtPts(S.semSofrerGol11Mais)],
    ['Jogo sem sofrer gols (1 a 10 min em campo)', 'GOL, DEF', fmtPts(S.semSofrerGol1a10)],
    ['Defesa', 'GOL', fmtPts(S.defesaSimples)],
    ['Grande defesa (defesa difícil)', 'GOL', fmtPts(S.defesaDificil)],
    ['Pênalti defendido (total)', 'GOL', fmtPts(S.penaltiDefendidoTotal)],
    ['Gol sofrido', 'GOL', fmtPts(S.golSofridoGoleiro)],
    ['Impedimento', 'Todos', fmtPts(S.impedimento, 2)],
    ['Passe errado', 'Todos', fmtPts(S.passeErrado, 2)],
    ['Falta cometida', 'Todos', fmtPts(S.faltaCometida)],
    ['Cartão amarelo*', 'Todos', fmtPts(S.cartaoAmarelo)],
    ['Pênalti cometido', 'Todos', fmtPts(S.penaltiCometido)],
    ['Gol contra', 'Todos', fmtPts(S.golContra)],
    ['Pênalti perdido com defesa do goleiro', 'Todos', fmtPts(S.penaltiPerdidoDefendido)],
    ['Pênalti perdido na trave (soma com trave = -1 líquido)', 'Todos', fmtPts(S.penaltiPerdidoTrave)],
    ['Pênalti perdido para fora', 'Todos', fmtPts(S.penaltiPerdidoFora)],
    ['Cartão vermelho* (substitui amarelo)', 'Todos', fmtPts(S.cartaoVermelho)],
  ];

  return (
    <div className="space-y-4 max-w-5xl 3xl:max-w-6xl mx-auto">
      <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/85 p-4 sm:p-5 space-y-2">
        <h2 className="text-lg font-black text-white flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-emerald-400" />
          Como funciona o {APP_CONFIG.name}
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Você disputa o <strong>Campeonato Brasileiro Série A 2026</strong> rodada a rodada, da Rodada 1 até a 38, sem nenhum spoiler. Antes de confirmar sua escalação, nenhum placar ou estatística da rodada atual ou das futuras é carregado.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4 space-y-2 text-sm text-slate-300">
          <h3 className="text-base font-black text-amber-300">1. Escalação e Reservas</h3>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
            <li>
              Você começa com <strong>{APP_CONFIG.season.initialBudget} {APP_CONFIG.currency.plural}</strong>.
            </li>
            <li>
              Escale <strong>11 titulares + 1 técnico</strong> em uma das 7 formações (3-4-3, 3-5-2, 4-3-3, 4-4-2, 4-5-1, 5-3-2, 5-4-1).
            </li>
            <li>
              Máximo de <strong>{APP_CONFIG.season.maxPerClub} nomes do mesmo clube</strong> somando titulares e técnico. Não há capitão.
            </li>
            <li>
              <strong>Reservas (opcionais):</strong> até 1 por posição, não gastam orçamento, mas não podem custar mais que o titular mais barato da mesma posição.
            </li>
            <li>
              O reserva só entra se um titular da mesma posição não jogar (cobre no máximo 1 ausência). Titular ausente sem cobertura faz zero.
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4 space-y-2 text-sm text-slate-300">
          <h3 className="text-base font-black text-emerald-300">2. Preço inicial e Valorização</h3>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
            <li>
              <strong>Preço inicial:</strong> calculado apenas com temporadas anteriores a 2026, ajustando poucos jogos e convertendo a Série B pelo fator histórico <strong>{fatorSerieB.toFixed(4).replace('.', ',')}</strong>. Fórmula: <code>3 + 17 × p²</code>. Sem histórico: <strong>5,08 {APP_CONFIG.currency.plural}</strong>.
            </li>
            <li>
              <strong>Meta para valorizar:</strong> <code>{kValorizacao.toFixed(4).replace('.', ',')} × preço atual</code>.
            </li>
            <li>
              <strong>Variação:</strong> <code>{String(P.valuationRate).replace('.', ',')} × (pontos − meta)</code>, limitada entre <strong>+{String(P.valuationCap).replace('.', ',')}</strong> e <strong>−{String(P.valuationCap).replace('.', ',')}</strong>.
            </li>
            <li>
              O preço nunca fica abaixo de <strong>{P.minPrice} {APP_CONFIG.currency.singular}</strong>. Quem não joga mantém o preço.
            </li>
            <li>
              <strong>Patrimônio:</strong> dinheiro em caixa + preço atual dos titulares e do técnico.
            </li>
          </ul>
        </div>
      </div>

      {/* Tabela de Pontuação */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-3">
        <h3 className="text-base font-black text-white">3. Tabela de pontuação</h3>
        <p className="text-xs text-slate-400">
          Todos os scouts são acumulativos (lances positivos e negativos se somam na pontuação final). Pênalti perdido na trave (-4) soma com Finalização na trave (+3), resultando em -1 ponto líquido. Gol não soma finalização; grande defesa substitui defesa simples; pênalti defendido vale +10 no total; cartão vermelho substitui o amarelo.
        </p>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[340px] text-left text-xs sm:text-sm">
            <thead className="bg-white/5 text-slate-400">
              <tr>
                <th className="px-3 py-2">Estatística</th>
                <th className="px-3 py-2">Vale para</th>
                <th className="px-3 py-2 text-right">Pontos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 bg-black/25 tabular-nums">
              {tabelaPontos.map(([stat, quem, pts]) => (
                <tr key={stat}>
                  <td className="px-3 py-2 font-semibold text-white">{stat}</td>
                  <td className="px-3 py-2 text-slate-300">{quem}</td>
                  <td
                    className={`px-3 py-2 text-right font-black ${
                      pts.startsWith('+') ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {pts}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Técnico */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-3">
        <h3 className="text-base font-black text-purple-300">4. Pontuação do técnico</h3>
        <p className="text-xs sm:text-sm text-slate-300">
          Pontos = <strong>média dos titulares do clube na partida + bônus de resultado + saldo de gols do clube + bônus sem sofrer gol</strong>. Parte de cima é do 1º ao 10º; parte de baixo é do 11º ao 20º. Nas rodadas 1 a 5 vale a tabela final de 2025 (com os 4 promovidos na parte de baixo).
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs tabular-nums">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/30 px-3 py-2 flex items-center justify-between">
            <span className="font-semibold text-slate-200">Cada gol marcado pelo clube</span>
            <strong className="font-black text-emerald-300">+0,20</strong>
          </div>
          <div className="rounded-xl border border-rose-500/25 bg-rose-950/30 px-3 py-2 flex items-center justify-between">
            <span className="font-semibold text-slate-200">Cada gol sofrido pelo clube</span>
            <strong className="font-black text-rose-300">-0,20</strong>
          </div>
          <div className="rounded-xl border border-amber-400/25 bg-amber-950/30 px-3 py-2 flex items-center justify-between">
            <span className="font-semibold text-slate-200">Jogo sem sofrer gols (SG)</span>
            <strong className="font-black text-amber-300">+5</strong>
          </div>
        </div>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[380px] text-left text-xs sm:text-sm tabular-nums">
            <thead className="bg-white/5 text-slate-400">
              <tr>
                <th className="px-3 py-2">Confronto</th>
                <th className="px-3 py-2 text-center">Vitória</th>
                <th className="px-3 py-2 text-center">Empate</th>
                <th className="px-3 py-2 text-center">Derrota</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 bg-black/25">
              <tr>
                <td className="px-3 py-2 font-semibold text-white">Time de cima × Time de baixo</td>
                <td className="px-3 py-2 text-center font-bold text-emerald-300">+2</td>
                <td className="px-3 py-2 text-center text-slate-300">0</td>
                <td className="px-3 py-2 text-center font-bold text-rose-300">−2</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-semibold text-white">Time de baixo × Time de cima</td>
                <td className="px-3 py-2 text-center font-bold text-emerald-300">+3</td>
                <td className="px-3 py-2 text-center font-bold text-emerald-300">+1</td>
                <td className="px-3 py-2 text-center font-bold text-rose-300">−1</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-semibold text-white">Cima × Cima ou Baixo × Baixo</td>
                <td className="px-3 py-2 text-center font-bold text-emerald-300">+1</td>
                <td className="px-3 py-2 text-center text-slate-300">0</td>
                <td className="px-3 py-2 text-center font-bold text-rose-300">−1</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Notas gerais das regras */}
      <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4 text-xs text-amber-100/90 space-y-1.5">
        <div className="font-black text-amber-300 flex items-center gap-1.5">
          <Info className="h-4 w-4" />
          Notas sobre a pontuação desta temporada
        </div>
        <p>
          • <strong>Defensores (DEF):</strong> laterais e zagueiros compõem o setor defensivo, por isso as 7 formações unem LAT + ZAG em DEF.
        </p>
        <p>
          • <strong>*Cartões individuais:</strong> cartões amarelos e vermelhos não descontam pontos nesta temporada.
        </p>
        <p>
          • <strong>Sem sofrer gol:</strong> calculado exatamente pelos gols sofridos enquanto o jogador esteve em campo.
        </p>
      </div>
    </div>
  );
}
