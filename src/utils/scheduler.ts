import {
  Technician,
  TechnicianSchedule,
  OffRequest,
  GeneratorOptions,
  ShiftType
} from '../types';
import { extractWeekends, parseDateKey } from './dateUtils';
import { MASTER_PATTERN_5X2, resolvePatternKey, getShiftFromMasterPattern } from './masterPattern5x2';
import { isOffShift, isWorkingShift } from './validator';

const PROTECTED_ABSENCE_SHIFTS = new Set<string>([
  'FR', 'FE', 'LP', 'LIC', 'LI', 'A', 'AT', 'TR', 'FN', 'FM', 'FB', 'FP'
]);

function isPreservedAbsence(day?: { shift?: string; manualOverride?: boolean; isOffRequestFulfilled?: boolean }): boolean {
  if (!day || !day.shift) return false;
  if (PROTECTED_ABSENCE_SHIFTS.has(day.shift)) return true;
  if ((day.manualOverride || day.isOffRequestFulfilled) && isOffShift(day.shift)) return true;
  return false;
}

/**
 * Calcula o mínimo proporcional de colaboradores atuando por dia (~2/3 = ~66% da equipe).
 * Nunca exige mais colaboradores do que o total disponível e nunca zera a operação.
 */
function getMinProportionalWorking(totalActive: number): number {
  if (totalActive <= 1) return totalActive;
  return Math.max(1, Math.floor((totalActive * 2) / 3));
}

/**
 * Garante o mínimo absoluto de 8 folgas por mês em meses completos (>= 20 dias).
 * Prioriza dias com folga na cobertura (> 2/3 atuando) para não derrubar a operação,
 * mantendo a prioridade de meio de semana (Quarta, Quinta, Sexta, Terça).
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

  const minWorking = getMinProportionalWorking(activeTechs.length);
  const midweekPriority = [3, 4, 5, 2, 1]; // Quarta, Quinta, Sexta, Terça, Segunda

  for (const [, monthDates] of Object.entries(monthGroups)) {
    if (monthDates.length < 20) continue;

    for (const tech of activeTechs) {
      const techSched = result[tech.id];
      if (!techSched) continue;

      let offCount = 0;
      for (const d of monthDates) {
        if (isOffShift(techSched.days[d]?.shift)) {
          offCount++;
        }
      }

      while (offCount < 8) {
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

        if (maxStreak === 0 || streakEndIdx === -1) {
          const anyTbDate = monthDates.find(d => isWorkingShift(techSched.days[d]?.shift));
          if (anyTbDate) {
            techSched.days[anyTbDate] = {
              date: anyTbDate,
              shift: 'FG',
              notes: 'Folga Geral 5x2 (Garantia Mínima 8 Folgas CLT)'
            };
            offCount++;
            continue;
          }
          break;
        }

        const streakStartIdx = Math.max(0, streakEndIdx - maxStreak + 1);
        let chosenDate: string | null = null;

        // Passo 1: tentar escolher dia na maior sequência onde a equipe tenha excedente (> 2/3)
        for (const targetDow of midweekPriority) {
          for (let j = streakEndIdx; j >= streakStartIdx; j--) {
            const checkD = monthDates[j];
            if (parseDateKey(checkD).getDay() === targetDow && isWorkingShift(techSched.days[checkD]?.shift)) {
              const workingCount = activeTechs.filter(t => isWorkingShift(result[t.id]?.days[checkD]?.shift)).length;
              if (activeTechs.length <= 1 || workingCount - 1 >= minWorking) {
                chosenDate = checkD;
                break;
              }
            }
          }
          if (chosenDate) break;
        }

        // Passo 2: fallback para prioridade de meio de semana mesmo sem excedente
        if (!chosenDate) {
          for (const targetDow of midweekPriority) {
            for (let j = streakEndIdx; j >= streakStartIdx; j--) {
              const checkD = monthDates[j];
              if (parseDateKey(checkD).getDay() === targetDow && isWorkingShift(techSched.days[checkD]?.shift)) {
                chosenDate = checkD;
                break;
              }
            }
            if (chosenDate) break;
          }
        }

        if (!chosenDate) {
          chosenDate = monthDates[streakEndIdx];
        }

        techSched.days[chosenDate] = {
          date: chosenDate,
          shift: 'FG',
          notes: 'Folga Geral 5x2 (Garantia Mínima 8 Folgas CLT)'
        };
        offCount++;
      }

      let finalOffs = monthDates.filter(d => isOffShift(techSched.days[d]?.shift)).length;
      if (finalOffs < 8) {
        for (const d of monthDates) {
          if (finalOffs >= 8) break;
          if (isWorkingShift(techSched.days[d]?.shift)) {
            techSched.days[d] = {
              date: d,
              shift: 'FG',
              notes: 'Folga Geral 5x2 (Garantia Mínima 8 Folgas CLT)'
            };
            finalOffs++;
          }
        }
      }
    }
  }
}

/**
 * Trava horizontal absoluta anti-7 dias seguidos (CLT):
 * Percorre todas as datas em ordem cronológica por colaborador mantendo consecutiveTB.
 * Apenas TB (e alias legado T) conta como dia trabalhado; todas as demais siglas zeram o contador.
 * Ao atingir 7 dias seguidos, busca preferencialmente um dia recente (ex: Segunda-feira com 100% da equipe)
 * onde a conversão para FG mantenha a cobertura >= 2/3, ou força o 7º dia para FG.
 */
export function enforceMax6ConsecutiveTB(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[]
): void {
  const sortedDates = [...dates].sort();
  const minWorking = getMinProportionalWorking(activeTechs.length);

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
        if (consecutiveTB >= 7) {
          let chosenIdx = i;

          if (activeTechs.length >= 2) {
            for (let k = i; k >= Math.max(0, i - 3); k--) {
              const candDate = sortedDates[k];
              const candDay = techSched.days[candDate];
              if (candDay && (candDay.shift === 'TB' || candDay.shift === 'T') && !candDay.manualOverride) {
                const workingCount = activeTechs.filter(t => isWorkingShift(result[t.id]?.days[candDate]?.shift)).length;
                if (workingCount - 1 >= minWorking) {
                  chosenIdx = k;
                  break;
                }
              }
            }
          }

          const targetDate = sortedDates[chosenIdx];
          techSched.days[targetDate] = {
            date: targetDate,
            shift: 'FG',
            notes: 'Folga Geral (Prevenção Trava CLT 7 dias seguidos)',
            manualOverride: false
          };

          // Recontagem exata entre chosenIdx + 1 e i
          consecutiveTB = i - chosenIdx;
        }
      } else {
        consecutiveTB = 0;
      }
    }
  }
}

/**
 * Gera a escala dinâmica e proporcional para a lista filtrada atual (5x2 ou 6x1):
 * - 5x2: Distribui globalmente em 3 terços (index % 3) sem reiniciar por DDD;
 *        se balanceDDDCoverage=true, ordena por DDD antes de intercalar 1/3, 2/3 e 3/3.
 *        Aplica rodízio quinzenal oficial (Ciclo 1 Semanas 1-2 / Ciclo 2 Semanas 3-4) e cobertura ~2/3.
 * - 6x1: Divisão 50/50 global ou por lista filtrada, rodízio Sáb/Dom, FD garantida e FC anti-7 dias.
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

  // 1. Inicializa cada colaborador da lista filtrada preservando ausências lançadas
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
    // REGIME 5x2 SPI: DISTRIBUIÇÃO GLOBAL EQUILIBRADA (1/3, 2/3 e 3/3)
    // =========================================================================
    // Regra crítica: NUNCA reiniciar o contador ao separar por DDD!
    // Se "Distribuir por Região (DDD)" estiver marcado, ordena a lista filtrada
    // por DDD (+ nome) antes de aplicar o módulo index % 3.
    const orderedTechs = options.balanceDDDCoverage !== false
      ? [...activeTechs].sort((a, b) => {
          if (a.ddd !== b.ddd) return a.ddd - b.ddd;
          return a.name.localeCompare(b.name, 'pt-BR');
        })
      : [...activeTechs];

    const groupAssignment = new Map<string, { groupKey: 'grupo1' | 'grupo2' | 'grupo3'; groupLabel: string }>();
    orderedTechs.forEach((tech, index) => {
      const mod = index % 3;
      if (mod === 0) {
        groupAssignment.set(tech.id, { groupKey: 'grupo1', groupLabel: 'Colaborador 1/3' });
      } else if (mod === 1) {
        groupAssignment.set(tech.id, { groupKey: 'grupo2', groupLabel: 'Colaborador 2/3' });
      } else {
        groupAssignment.set(tech.id, { groupKey: 'grupo3', groupLabel: 'Colaborador 3/3' });
      }
    });

    for (const d of sortedDates) {
      for (const tech of orderedTechs) {
        const techSched = result[tech.id];
        if (!techSched || !techSched.days[d]) continue;

        // Preserva ausências já lançadas (férias, licenças, atestados, folgas manuais/aprovadas)
        if (isPreservedAbsence(techSched.days[d])) {
          continue;
        }

        const assigned = groupAssignment.get(tech.id) || { groupKey: 'grupo1', groupLabel: 'Colaborador 1/3' };
        const shift = getShiftFromMasterPattern(d, assigned.groupKey);

        const note = shift === 'TB'
          ? `Dia de Trabalho (${assigned.groupLabel})`
          : shift === 'FD'
          ? `Folga Duplada Consecutiva (${assigned.groupLabel})`
          : `Folga Geral Individual (${assigned.groupLabel})`;

        techSched.days[d] = {
          date: d,
          shift,
          notes: note
        };
      }
    }
  } else {
    // ==========================================
    // REGIME 6x1 LOGIC: 6 Dias Trabalhados / 1 Folga Semanal
    // ==========================================
    const ordered6x1 = options.balanceDDDCoverage !== false
      ? [...activeTechs].sort((a, b) => (a.ddd !== b.ddd ? a.ddd - b.ddd : a.name.localeCompare(b.name, 'pt-BR')))
      : [...activeTechs];

    const techGroups: Record<string, number> = {};
    ordered6x1.forEach((tech, index) => {
      techGroups[tech.id] = (index % 2) + 1;
    });

    for (const tech of ordered6x1) {
      const techSched = result[tech.id];
      const group = techGroups[tech.id];

      for (let wkIdx = 0; wkIdx < weekends.length; wkIdx++) {
        const wk = weekends[wkIdx];
        const block = Math.floor(wkIdx / 3);
        const isPatternA = (block % 2 === 0) ? (group === 1) : (group === 2);

        if (isPatternA) {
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

    if (options.ensureDoubleWeekend && weekends.length > 0) {
      let globalWkOffset = 0;
      for (const tech of ordered6x1) {
        const techSched = result[tech.id];
        const targetWkIdx = globalWkOffset % weekends.length;
        globalWkOffset++;

        const wk = weekends[targetWkIdx];
        if (wk) {
          if (!isPreservedAbsence(techSched.days[wk.saturday])) {
            techSched.days[wk.saturday] = { date: wk.saturday, shift: 'FD', notes: 'Fim de Semana Duplado' };
          }
          if (!isPreservedAbsence(techSched.days[wk.sunday])) {
            techSched.days[wk.sunday] = { date: wk.sunday, shift: 'FD', notes: 'Fim de Semana Duplado' };
          }
        }
      }
    }

    // Prevenção de 7 dias seguidos no 6x1 com FC entre Segunda e Quinta
    for (const tech of ordered6x1) {
      const techSched = result[tech.id];
      let consecutiveWork = 0;

      for (let i = 0; i < sortedDates.length; i++) {
        const d = sortedDates[i];
        const shift = techSched.days[d].shift;

        if (shift === 'TB' || shift === 'T') {
          consecutiveWork++;
        } else {
          consecutiveWork = 0;
        }

        if (consecutiveWork >= 7) {
          let placedFC = false;
          for (let j = i; j >= Math.max(0, i - 6); j--) {
            const checkDate = sortedDates[j];
            const dow = parseDateKey(checkDate).getDay();
            if (dow >= 1 && dow <= 4 && (techSched.days[checkDate].shift === 'TB' || techSched.days[checkDate].shift === 'T')) {
              techSched.days[checkDate] = {
                date: checkDate,
                shift: 'FC',
                notes: 'Folga Compensada (Prevenção 7 dias)'
              };
              placedFC = true;
              consecutiveWork = i - j;
              break;
            }
          }

          if (!placedFC) {
            for (let j = i + 1; j < sortedDates.length; j++) {
              const checkDate = sortedDates[j];
              const dow = parseDateKey(checkDate).getDay();
              if (dow >= 1 && dow <= 4 && !isPreservedAbsence(techSched.days[checkDate])) {
                techSched.days[checkDate] = {
                  date: checkDate,
                  shift: 'FC',
                  notes: 'Folga Compensada (Prevenção 7 dias)'
                };
                break;
              }
            }
          }
        }
      }
    }
  }

  // Processa pedidos de folga aprovados/atendidos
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
    // Travas CLT obrigatórias + cobertura proporcional (~2/3 da equipe filtrada por dia)
    ensureMinMonthlyOffs(result, sortedDates, activeTechs);
    enforceMax6ConsecutiveTB(result, sortedDates, activeTechs);
    enforce5x2CoverageRules(result, sortedDates, activeTechs);
  } else {
    enforceMax6ConsecutiveTB(result, sortedDates, activeTechs);
  }

  return result;
}

/**
 * REGRAS PROPORCIONAIS DE COBERTURA OPERACIONAL DA ESCALA 5x2:
 * Sem números absolutos fixos! Adapta-se a qualquer tamanho de equipe filtrada (3, 5, 10, 20, 30+):
 * 1. Garante aproximadamente 2/3 (~66%) da equipe atuando em TODOS os dias (Seg a Dom), nunca zerando a operação.
 * 2. Nunca sobrescreve ausências protegidas (FR, LIC, A, LP, TR, etc.) ou folgas manuais/aprovadas.
 * 3. Reexecuta mínimo de 8 folgas/mês e trava horizontal anti-7 dias seguidos ao final.
 */
export function enforce5x2CoverageRules(
  result: Record<string, TechnicianSchedule>,
  dates: string[],
  activeTechs: Technician[]
): void {
  const totalActive = activeTechs.length;
  if (totalActive === 0) return;

  const sortedDates = [...dates].sort();
  const minWorkingPerDay = getMinProportionalWorking(totalActive);

  // Para equipe >= 2 pessoas, garante que nenhum dia tenha menos que ~2/3 atuando (sem zerar operação)
  if (totalActive >= 2) {
    for (const d of sortedDates) {
      const workingCount = activeTechs.filter(t => isWorkingShift(result[t.id]?.days[d]?.shift)).length;

      if (workingCount < minWorkingPerDay) {
        let needed = minWorkingPerDay - workingCount;
        const offTechs = activeTechs.filter(t => isOffShift(result[t.id]?.days[d]?.shift));

        // Prioriza converter FG avulso antes de FD (folga duplada de FDS)
        const sortedCandidates = [...offTechs].sort((a, b) => {
          const sa = result[a.id]?.days[d]?.shift;
          const sb = result[b.id]?.days[d]?.shift;
          if (sa === 'FG' && sb !== 'FG') return -1;
          if (sa !== 'FG' && sb === 'FG') return 1;
          return 0;
        });

        for (const tech of sortedCandidates) {
          if (needed <= 0) break;
          const techSched = result[tech.id];
          if (!techSched || !techSched.days[d]) continue;
          const day = techSched.days[d];
          if ((day.shift === 'FG' || day.shift === 'FD') && !day.isOffRequestFulfilled && !day.manualOverride) {
            techSched.days[d] = {
              date: d,
              shift: 'TB',
              notes: `Atuação Proporcional 5x2 (Cobertura Mínima ~2/3: ${minWorkingPerDay}/${totalActive})`
            };
            needed--;
          }
        }
      }
    }
  }

  // Reexecução obrigatória ao final: mínimo 8 folgas/mês e trava horizontal anti-7 dias seguidos
  ensureMinMonthlyOffs(result, sortedDates, activeTechs);
  enforceMax6ConsecutiveTB(result, sortedDates, activeTechs);
}



