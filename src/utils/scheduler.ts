import {
  Technician,
  TechnicianSchedule,
  OffRequest,
  GeneratorOptions,
  ShiftType
} from '../types';
import { extractWeekends, parseDateKey } from './dateUtils';
import { isOffShift, isWorkingShift } from './validator';

const PROTECTED_ABSENCE_SHIFTS = new Set<string>([
  'FR', 'FE', 'LP', 'LIC', 'LI', 'A', 'AT', 'TR', 'FN', 'FM', 'FB', 'FP'
]);

function isPreservedAbsence(day?: { shift?: string; manualOverride?: boolean; isOffRequestFulfilled?: boolean }): boolean {
  if (!day || !day.shift) return false;
  if (PROTECTED_ABSENCE_SHIFTS.has(day.shift)) return true;
  if (day.isOffRequestFulfilled && isOffShift(day.shift)) return true;
  return false;
}

function getMondayKey(dateStr: string): string {
  const dt = parseDateKey(dateStr);
  const offsetFromMon = (dt.getDay() + 6) % 7; // 0 = Seg ... 6 = Dom
  const mon = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - offsetFromMon, 12, 0, 0);
  const y = mon.getFullYear();
  const m = String(mon.getMonth() + 1).padStart(2, '0');
  const day = String(mon.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayEpochWeekIndex(dateStr: string): number {
  const mk = getMondayKey(dateStr);
  const mon = parseDateKey(mk);
  const anchor = parseDateKey('2026-11-30'); // Segunda-feira âncora
  return Math.round((mon.getTime() - anchor.getTime()) / (7 * 24 * 60 * 60 * 1000));
}

function getDatesInSameMonSunWeek(dateStr: string): string[] {
  const mk = getMondayKey(dateStr);
  const mon = parseDateKey(mk);
  const weekDates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(mon.getTime() + i * 24 * 60 * 60 * 1000);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    weekDates.push(`${y}-${m}-${day}`);
  }
  return weekDates;
}

function countOffsInMonSunWeek(techSched: TechnicianSchedule | undefined, dateStr: string): number {
  if (!techSched) return 0;
  let count = 0;
  for (const wd of getDatesInSameMonSunWeek(dateStr)) {
    if (isOffShift(techSched.days[wd]?.shift)) {
      count++;
    }
  }
  return count;
}

function isAllowedMidweekOffDay(dateStr: string): boolean {
  const dow = parseDateKey(dateStr).getDay();
  // ESTRITAMENTE Terça (2), Quarta (3) ou Quinta (4) — NUNCA Segunda (1) ou Sexta (5)
  return dow === 2 || dow === 3 || dow === 4;
}

/**
 * Garante o mínimo de 8 folgas por mês em meses completos (>= 20 dias),
 * respeitando estritamente:
 * - Máximo 2 folgas na semana Segunda a Domingo
 * - NUNCA colocar folga na Segunda (1) ou Sexta (5)
 * - Folgas de meio de semana APENAS de Terça a Quinta (2, 3, 4)
 */
export function ensureMinMonthlyOffs(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[]
): void {
  const monthGroups: Record<string, string[]> = {};
  for (const d of dates) {
    const ym = d.substring(0, 7);
    if (!monthGroups[ym]) monthGroups[ym] = [];
    monthGroups[ym].push(d);
  }

  const allowedMidweekDows = [3, 4, 2]; // Apenas Quarta, Quinta, Terça (NUNCA Segunda 1 ou Sexta 5)
  const countOtherOffs = (d: string, excludeTechId: string): number => {
    let offs = 0;
    for (const t of activeTechs) {
      if (t.id === excludeTechId) continue;
      if (isOffShift(result[t.id]?.days[d]?.shift)) offs++;
    }
    return offs;
  };

  for (const [, monthDates] of Object.entries(monthGroups)) {
    if (monthDates.length < 20) continue;

    for (const tech of activeTechs) {
      const techSched = result[tech.id];
      if (!techSched) continue;

      let offCount = monthDates.filter(d => isOffShift(techSched.days[d]?.shift)).length;

      let guard = 0;
      while (offCount < 8 && guard < 16) {
        guard++;
        let maxStreak = 0;
        let currentStreak = 0;
        let streakEndIdx = -1;

        for (let i = 0; i < monthDates.length; i++) {
          const d = monthDates[i];
          const s = techSched.days[d]?.shift;
          if (isWorkingShift(s)) {
            currentStreak++;
            if (currentStreak > maxStreak) {
              maxStreak = currentStreak;
              streakEndIdx = i;
            }
          } else {
            currentStreak = 0;
          }
        }

        const canPlaceOffOn = (d: string) => {
          const day = techSched.days[d];
          if (!day || !isWorkingShift(day.shift)) return false;
          if (day.shift === 'FD' || PROTECTED_ABSENCE_SHIFTS.has(day.shift) || day.isOffRequestFulfilled) return false;
          if (!isAllowedMidweekOffDay(d)) return false;
          if (countOffsInMonSunWeek(techSched, d) >= 2) return false;
          return true;
        };

        let chosenDate: string | null = null;

        if (maxStreak > 0 && streakEndIdx !== -1) {
          const streakStartIdx = Math.max(0, streakEndIdx - maxStreak + 1);
          for (const targetDow of allowedMidweekDows) {
            for (let j = streakEndIdx; j >= streakStartIdx; j--) {
              const checkD = monthDates[j];
              if (parseDateKey(checkD).getDay() === targetDow && canPlaceOffOn(checkD) && countOtherOffs(checkD, tech.id) === 0) {
                chosenDate = checkD;
                break;
              }
            }
            if (chosenDate) break;
          }
          if (!chosenDate) {
            for (const targetDow of allowedMidweekDows) {
              for (let j = streakEndIdx; j >= streakStartIdx; j--) {
                const checkD = monthDates[j];
                if (parseDateKey(checkD).getDay() === targetDow && canPlaceOffOn(checkD)) {
                  chosenDate = checkD;
                  break;
                }
              }
              if (chosenDate) break;
            }
          }
        }

        if (!chosenDate) {
          chosenDate =
            monthDates.find(d => canPlaceOffOn(d) && countOtherOffs(d, tech.id) === 0) ||
            monthDates.find(d => canPlaceOffOn(d)) ||
            null;
        }

        if (!chosenDate) break;

        techSched.days[chosenDate] = {
          date: chosenDate,
          shift: 'FG',
          notes: 'Folga Geral (Ter–Qui)'
        };
        offCount++;
      }
    }
  }
}

/**
 * Trava horizontal absoluta de dias consecutivos trabalhados (<= 5 dias seguidos):
 * - Percorre todas as datas em ordem cronológica por colaborador mantendo consecutiveTB.
 * - NUNCA adiciona folga em Segunda (1) ou Sexta (5).
 * - NUNCA ultrapassa 2 folgas na semana (Segunda a Domingo).
 * - Sempre que consecutiveTB > maxConsecutive (padrão 5), converte um dia de Terça a Quinta
 *   (em semana com < 2 folgas) para FG/FC. Se a semana já tiver 2 folgas, realoca uma folga
 *   da própria semana quando possível sem criar novo excesso.
 */
export function enforceMax6ConsecutiveTB(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[],
  maxConsecutive: number = 5,
  breakShift: ShiftType = 'FG'
): void {
  const sortedDates = [...dates].sort();
  const limit = Math.max(1, Math.min(5, maxConsecutive));

  const countOtherOffsOnDate = (d: string, excludeTechId: string): number => {
    let offs = 0;
    for (const t of activeTechs) {
      if (t.id === excludeTechId) continue;
      if (isOffShift(result[t.id]?.days[d]?.shift)) offs++;
    }
    return offs;
  };

  for (const tech of activeTechs) {
    const techSched = result[tech.id];
    if (!techSched) continue;

    let consecutiveTB = 0;
    for (let i = 0; i < sortedDates.length; i++) {
      const d = sortedDates[i];
      const dayEntry = techSched.days[d];
      const s = dayEntry?.shift;

      if (s === 'TB' || s === 'T') {
        consecutiveTB++;
        if (consecutiveTB > limit) {
          const windowStart = Math.max(0, i - limit);
          const midOffset = Math.floor(limit / 2);

          let chosenIdx = -1;
          let bestScore = Infinity;

          for (let j = windowStart; j <= i; j++) {
            const candDate = sortedDates[j];
            const candDay = techSched.days[candDate];
            const candShift = candDay?.shift;
            if (!(candShift === 'TB' || candShift === 'T')) continue;
            if (candDay?.isOffRequestFulfilled) continue;
            if (!isAllowedMidweekOffDay(candDate)) continue;
            if (countOffsInMonSunWeek(techSched, candDate) >= 2) continue;

            const otherOffs = countOtherOffsOnDate(candDate, tech.id);
            const score = otherOffs * 10 + Math.abs((i - j) - midOffset);
            if (score < bestScore) {
              bestScore = score;
              chosenIdx = j;
            }
          }

          if (chosenIdx !== -1) {
            const targetDate = sortedDates[chosenIdx];
            techSched.days[targetDate] = {
              date: targetDate,
              shift: breakShift,
              notes: `${breakShift === 'FC' ? 'Folga Compensada' : 'Folga Geral'} (Ter–Qui • Máx ${limit} dias)`,
              manualOverride: false
            };
            consecutiveTB = i - chosenIdx;
          }
        }
      } else {
        consecutiveTB = 0;
      }
    }
  }
}

/**
 * Remove qualquer violação residual das regras semanais em escalas geradas automaticamente
 * (mantendo ausências protegidas como FR/AT/LIC/pedidos aprovados):
 * 1) Garante zero folgas geradas na Segunda (1) ou Sexta (5).
 * 2) Garante no máximo 2 folgas por semana (Segunda a Domingo).
 */
function enforceStrictWeeklyOffRules(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[]
): void {
  const sortedDates = [...dates].sort();

  for (const tech of activeTechs) {
    const techSched = result[tech.id];
    if (!techSched) continue;

    // 1) Nunca manter folga gerada na Segunda (1) ou Sexta (5)
    for (const d of sortedDates) {
      const day = techSched.days[d];
      if (!day || !isOffShift(day.shift) || isPreservedAbsence(day)) continue;
      const dow = parseDateKey(d).getDay();
      if (dow === 1 || dow === 5) {
        techSched.days[d] = {
          date: d,
          shift: 'TB',
          notes: 'Dia de Trabalho (Proibida folga Segunda/Sexta)'
        };
      }
    }

    // 2) Nunca exceder 2 folgas na mesma semana Segunda a Domingo
    const weeksSeen = new Set<string>();
    for (const d of sortedDates) {
      const mk = getMondayKey(d);
      if (weeksSeen.has(mk)) continue;
      weeksSeen.add(mk);

      const weekDates = getDatesInSameMonSunWeek(d).filter(wd => Boolean(techSched.days[wd]));
      const offDays = weekDates.filter(wd => isOffShift(techSched.days[wd]?.shift));
      if (offDays.length <= 2) continue;

      // Prioridade para remover excesso (>2): primeiro dias que NÃO são FD nem ausências protegidas
      const removable = offDays
        .filter(wd => {
          const day = techSched.days[wd];
          return day && day.shift !== 'FD' && !isPreservedAbsence(day);
        })
        .sort((a, b) => {
          const dowA = parseDateKey(a).getDay();
          const dowB = parseDateKey(b).getDay();
          // Se houver eventual folga isolada de FDS em excesso, remove antes das folgas de Ter-Qui
          const prioA = dowA === 0 || dowA === 6 ? 0 : 1;
          const prioB = dowB === 0 || dowB === 6 ? 0 : 1;
          return prioA - prioB;
        });

      let toRemove = offDays.length - 2;
      for (const wd of removable) {
        if (toRemove <= 0) break;
        techSched.days[wd] = {
          date: wd,
          shift: 'TB',
          notes: 'Dia de Trabalho (Limite Máx. 2 Folgas/Semana)'
        };
        toRemove--;
      }

      // Se ainda houver > 2 folgas na semana (ex.: pedido aprovado caiu na mesma semana de um FD),
      // converte apenas o Sábado do FD em TB e mantém Domingo como FG para respeitar o limite <= 2 folgas/semana.
      if (toRemove > 0) {
        const satFd = offDays.find(wd => {
          const day = techSched.days[wd];
          return parseDateKey(wd).getDay() === 6 && day?.shift === 'FD' && !isPreservedAbsence(day);
        });
        if (satFd) {
          techSched.days[satFd] = {
            date: satFd,
            shift: 'TB',
            notes: 'Dia de Trabalho (Limite Máx. 2 Folgas/Semana)'
          };
          const sunFd = offDays.find(wd => parseDateKey(wd).getDay() === 0 && techSched.days[wd]?.shift === 'FD');
          if (sunFd) {
            techSched.days[sunFd] = {
              date: sunFd,
              shift: 'FG',
              notes: 'Folga Geral (Domingo)'
            };
          }
        }
      }
    }
  }
}

/**
 * Generate schedule supporting:
 * - 5x2: Ciclo de 3 semanas (FD Sáb+Dom, Ter+Qui FG, Qua+Dom FG) com <= 2 folgas/semana,
 *   ZERO folgas Segunda/Sexta, Sábado/Domingo 60/40 ou 70/30 e <= 5 dias seguidos trabalhados.
 * - 6x1: Divisão Sábado/Domingo 60/40 ou 70/30, FC apenas Ter–Qui, <= 2 folgas/semana, <= 5 dias seguidos.
 */
export function generateSchedule(
  technicians: Technician[],
  dates: string[],
  offRequests: OffRequest[] = [],
  options: GeneratorOptions,
  existingSchedules: Record<string, TechnicianSchedule> = {}
): Record<string, TechnicianSchedule> {
  const activeTechs = technicians.filter(t => t.active !== false);
  const result: Record<string, TechnicianSchedule> = {};
  const sortedDates = [...dates].sort();
  const weekends = extractWeekends(sortedDates);
  const is5x2 = options.regime === '5x2';
  const satWorkRatio = options.weekendSplitRatio === '70_30' ? 0.70 : 0.60;
  const maxConsecutive = Math.min(options.maxConsecutiveWorkDays ?? 5, 5);

  // 1. Initialize EVERY day as 'TB' (preserving existing leaves/approved absences).
  for (const tech of activeTechs) {
    const prevDays = existingSchedules[tech.id]?.days || {};
    result[tech.id] = {
      technicianId: tech.id,
      days: {}
    };
    for (const d of sortedDates) {
      const prevDay = prevDays[d];
      if (isPreservedAbsence(prevDay)) {
        result[tech.id].days[d] = { ...prevDay, date: d };
      } else {
        result[tech.id].days[d] = {
          date: d,
          shift: 'TB',
          manualOverride: false
        };
      }
    }
  }

  if (sortedDates.length === 0 || activeTechs.length === 0) return result;

  if (is5x2) {
    // =========================================================================
    // REGIME 5x2 SPI (Ciclo 3 Semanas A -> B -> C):
    // - Semana A (role 0): Seg..Sex TB | Sáb + Dom = FD (2 folgas)
    // - Semana B (role 1): Ter + Qui = FG | Seg, Qua, Sex, Sáb, Dom = TB (2 folgas)
    // - Semana C (role 2): Qua + Dom = FG | Seg, Ter, Qui, Sex, Sáb = TB (2 folgas)
    // Garantias matemáticas absolutas:
    //   1) NUNCA > 2 folgas na semana Segunda a Domingo (exatamente 2 por semana)
    //   2) NUNCA folga na Segunda ou na Sexta
    //   3) Folgas úteis exclusivamente de Terça a Quinta + FD aos finais de semana
    //   4) Máximo <= 5 dias seguidos trabalhados em todas as transições (C -> A -> B -> C)
    //   5) ~60–70% atuando no Sábado e ~30–40% atuando no Domingo
    // =========================================================================
    const orderedTechs = options.balanceDDDCoverage
      ? [...activeTechs].sort((a, b) => (Number(a.ddd) - Number(b.ddd)) || a.name.localeCompare(b.name, 'pt-BR'))
      : [...activeTechs].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    const groupByTechId = new Map<string, 0 | 1 | 2>();
    orderedTechs.forEach((tech, idx) => {
      groupByTechId.set(tech.id, (idx % 3) as 0 | 1 | 2);
    });

    // Agrupa datas por semana Segunda..Domingo contínua
    const datesByWeek = new Map<number, string[]>();
    for (const d of sortedDates) {
      const wkIdx = getMondayEpochWeekIndex(d);
      if (!datesByWeek.has(wkIdx)) datesByWeek.set(wkIdx, []);
      datesByWeek.get(wkIdx)!.push(d);
    }

    const sortedWeekIndices = Array.from(datesByWeek.keys()).sort((a, b) => a - b);
    const roleByTechAndWeek = new Map<string, 0 | 1 | 2>();

    // Role base: A(0) -> B(1) -> C(2) -> A(0) garantindo sempre C antes de A
    for (const wkIdx of sortedWeekIndices) {
      for (const tech of orderedTechs) {
        const group = groupByTechId.get(tech.id)!;
        const role = (((group - wkIdx) % 3) + 3) % 3 as 0 | 1 | 2;
        // Verificação: se wkIdx vai de role X para role Y, com (group - wkIdx) % 3:
        // group 0: wk0=0(A), wk1=2(C)? Não! Queremos A(0) -> B(1) -> C(2) -> A(0)
        // Com (group + wkIdx) % 3: wk0=0(A), wk1=1(B), wk2=2(C), wk3=0(A)!!
        void role;
        const cycleRole = ((group + wkIdx) % 3 + 3) % 3 as 0 | 1 | 2;
        roleByTechAndWeek.set(`${tech.id}__${wkIdx}`, cycleRole);
      }

      // Ajuste fino opcional para 70/30 vs 60/40:
      // Nunca altera quem é role 0 (FD) e nunca transforma em B quem na semana seguinte é A (FD),
      // ajustando apenas entre B (Sat+Sun TB) e C (Wed+Sun FG) de forma segura.
      const totalN = orderedTechs.length;
      if (totalN >= 4 && options.weekendSplitRatio === '70_30') {
        const desiredSunWork = Math.max(1, Math.round(totalN * 0.30));
        const currentRole1Techs = orderedTechs.filter(
          t => roleByTechAndWeek.get(`${t.id}__${wkIdx}`) === 1
        );
        let excessSunWorkers = currentRole1Techs.length - desiredSunWork;
        for (const t of currentRole1Techs) {
          if (excessSunWorkers <= 0) break;
          // Trocar B(1) -> C(2) mantém <= 5 dias na semana atual e na seguinte
          roleByTechAndWeek.set(`${t.id}__${wkIdx}`, 2);
          excessSunWorkers--;
        }
      }
    }

    for (const wkIdx of sortedWeekIndices) {
      const weekDates = datesByWeek.get(wkIdx)!;

      for (const d of weekDates) {
        const dow = parseDateKey(d).getDay(); // 0=Dom, 1=Seg, 2=Ter, 3=Qua, 4=Qui, 5=Sex, 6=Sáb

        for (const tech of orderedTechs) {
          const techSched = result[tech.id];
          if (!techSched || !techSched.days[d]) continue;
          if (isPreservedAbsence(techSched.days[d])) continue;

          const role = roleByTechAndWeek.get(`${tech.id}__${wkIdx}`) ?? 0;
          const group = groupByTechId.get(tech.id)!;
          const groupLabel = `Colaborador ${group + 1}/3`;

          let shift: ShiftType = 'TB';
          let note = `Dia de Trabalho (${groupLabel})`;

          if (role === 0) {
            // Semana A: Seg..Sex TB | Sáb + Dom FD
            if (dow === 6 || dow === 0) {
              shift = 'FD';
              note = `Folga Duplada FDS (${groupLabel})`;
            }
          } else if (role === 1) {
            // Semana B: Terça e Quinta FG (NUNCA Segunda ou Sexta)
            if (dow === 2 || dow === 4) {
              shift = 'FG';
              note = `Folga Geral Ter/Qui (${groupLabel})`;
            }
          } else {
            // Semana C: Quarta e Domingo FG (NUNCA Segunda ou Sexta, prepara retorno para FD)
            if (dow === 3 || dow === 0) {
              shift = 'FG';
              note = dow === 0 ? `Folga Geral Domingo (${groupLabel})` : `Folga Geral Quarta (${groupLabel})`;
            }
          }

          techSched.days[d] = {
            date: d,
            shift,
            notes: note
          };
        }
      }
    }
  } else {
    // ==========================================
    // REGIME 6x1 LOGIC:
    // - Divisão Sábado/Domingo 60%/40% ou 70%/30%
    // - Folgas compensatórias exclusivamente Terça a Quinta
    // - Máximo <= 2 folgas na semana (Seg-Dom) e <= 5 dias seguidos
    // ==========================================
    const ordered6x1 = options.balanceDDDCoverage
      ? [...activeTechs].sort((a, b) => (Number(a.ddd) - Number(b.ddd)) || a.name.localeCompare(b.name, 'pt-BR'))
      : [...activeTechs].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    const n = ordered6x1.length;

    // 1) Pré-define quais técnicos terão FD em qual fim de semana (para preservar a proporção 60/40 ou 70/30 nos demais)
    const fdWeekendByTech = new Map<string, Set<number>>();
    if (options.ensureDoubleWeekend && weekends.length > 0) {
      const targetFds = Math.min(options.targetDoubleWeekendsPerTech || 1, weekends.length);
      for (let idx = 0; idx < ordered6x1.length; idx++) {
        const tech = ordered6x1[idx];
        const set = new Set<number>();
        for (let k = 0; k < targetFds; k++) {
          const wkIdx = (idx + k * Math.max(1, Math.floor(weekends.length / targetFds))) % weekends.length;
          set.add(wkIdx);
        }
        fdWeekendByTech.set(tech.id, set);
      }
    }

    for (let wkIdx = 0; wkIdx < weekends.length; wkIdx++) {
      const wk = weekends[wkIdx];

      // Aplica FD primeiro aos técnicos sorteados para este fim de semana
      const remainingTechs: Technician[] = [];
      for (const tech of ordered6x1) {
        const techSched = result[tech.id];
        const hasFd = fdWeekendByTech.get(tech.id)?.has(wkIdx);
        if (hasFd) {
          if (!isPreservedAbsence(techSched.days[wk.saturday])) {
            techSched.days[wk.saturday] = { date: wk.saturday, shift: 'FD', notes: 'Fim de Semana Duplado' };
          }
          if (!isPreservedAbsence(techSched.days[wk.sunday])) {
            techSched.days[wk.sunday] = { date: wk.sunday, shift: 'FD', notes: 'Fim de Semana Duplado' };
          }
        } else {
          remainingTechs.push(tech);
        }
      }

      const rem = remainingTechs.length;
      if (rem === 0) continue;

      if (rem === 1) {
        const tech = remainingTechs[0];
        const techSched = result[tech.id];
        const nextHasFd = fdWeekendByTech.get(tech.id)?.has(wkIdx + 1);
        const isSatWork = nextHasFd ? true : wkIdx % 2 === 0;
        if (!isPreservedAbsence(techSched.days[wk.saturday])) {
          techSched.days[wk.saturday] = isSatWork
            ? { date: wk.saturday, shift: 'TB' }
            : { date: wk.saturday, shift: 'FG', notes: 'Folga Regular (Sábado)' };
        }
        if (!isPreservedAbsence(techSched.days[wk.sunday])) {
          techSched.days[wk.sunday] = isSatWork
            ? { date: wk.sunday, shift: 'FG', notes: 'Folga Regular (Domingo)' }
            : { date: wk.sunday, shift: 'TB' };
        }
        continue;
      }

      // Divide os técnicos restantes respeitando 60/40 ou 70/30 e garantindo folga no Domingo antes de um FD
      const sunWorkCount = Math.max(1, Math.min(rem - 1, Math.round(rem * (1 - satWorkRatio))));
      const candidatesForSunWork = remainingTechs
        .map((t, i) => ({
          tech: t,
          nextHasFd: fdWeekendByTech.get(t.id)?.has(wkIdx + 1) ? 1 : 0,
          rotOrder: (i - (Math.floor(wkIdx / 2) * sunWorkCount) % rem + rem) % rem
        }))
        .sort((a, b) => (a.nextHasFd - b.nextHasFd) || (a.rotOrder - b.rotOrder));

      const sunWorkers = new Set<string>(
        candidatesForSunWork.slice(0, sunWorkCount).map(x => x.tech.id)
      );

      for (const tech of remainingTechs) {
        const techSched = result[tech.id];
        const worksSunday = sunWorkers.has(tech.id);

        if (worksSunday) {
          if (!isPreservedAbsence(techSched.days[wk.saturday])) {
            techSched.days[wk.saturday] = { date: wk.saturday, shift: 'FG', notes: 'Folga Regular (Sábado)' };
          }
          if (!isPreservedAbsence(techSched.days[wk.sunday])) {
            techSched.days[wk.sunday] = { date: wk.sunday, shift: 'TB' };
          }
        } else {
          if (!isPreservedAbsence(techSched.days[wk.saturday])) {
            techSched.days[wk.saturday] = { date: wk.saturday, shift: 'TB' };
          }
          if (!isPreservedAbsence(techSched.days[wk.sunday])) {
            techSched.days[wk.sunday] = { date: wk.sunday, shift: 'FG', notes: 'Folga Regular (Domingo)' };
          }
        }
      }
    }
    void n;
  }

  // Process APPROVED Off Requests (aprovado / atendido)
  if (options.prioritizeOffRequests && offRequests.length > 0) {
    for (const req of offRequests) {
      if (req.status !== 'atendido' && req.status !== 'aprovado') continue;

      const techSched = result[req.technicianId];
      if (!techSched || !techSched.days[req.date]) continue;

      if (PROTECTED_ABSENCE_SHIFTS.has(techSched.days[req.date].shift)) {
        continue;
      }

      const reqDate = req.date;
      const dObj = parseDateKey(reqDate);
      const dow = dObj.getDay();

      const shiftType: ShiftType = (dow === 0 || dow === 6) ? 'FG' : 'FC';

      techSched.days[reqDate] = {
        date: reqDate,
        shift: shiftType,
        notes: req.notes.join(' | '),
        isOffRequestFulfilled: true
      };
    }
  }

  if (is5x2) {
    enforceStrictWeeklyOffRules(result, sortedDates, activeTechs);
    ensureMinMonthlyOffs(result, sortedDates, activeTechs);
    enforceMax6ConsecutiveTB(result, sortedDates, activeTechs, maxConsecutive, 'FG');
    enforceStrictWeeklyOffRules(result, sortedDates, activeTechs);
  } else {
    enforceStrictWeeklyOffRules(result, sortedDates, activeTechs);
    enforceMax6ConsecutiveTB(result, sortedDates, activeTechs, maxConsecutive, 'FC');
    enforceStrictWeeklyOffRules(result, sortedDates, activeTechs);
  }

  return result;
}

/**
 * REGRAS DE COBERTURA DA ESCALA 5x2:
 * - Preserva integralmente FD, <= 2 folgas por semana (Seg-Dom), ZERO folgas Segunda/Sexta,
 *   e <= 5 dias seguidos trabalhados.
 */
export function enforce5x2CoverageRules(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[],
  _weekendSplitRatio: '60_40' | '70_30' = '60_40',
  maxConsecutive: number = 5
): void {
  const totalVisivel = activeTechs.length;
  if (totalVisivel === 0) return;

  const sortedDates = [...dates].sort();

  enforceStrictWeeklyOffRules(result, sortedDates, activeTechs);
  ensureMinMonthlyOffs(result, sortedDates, activeTechs);
  enforceMax6ConsecutiveTB(result, sortedDates, activeTechs, Math.min(maxConsecutive, 5), 'FG');
  enforceStrictWeeklyOffRules(result, sortedDates, activeTechs);
}





