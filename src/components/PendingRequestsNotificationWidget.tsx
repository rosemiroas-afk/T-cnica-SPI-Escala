import React from 'react';
import { OffRequest, Technician } from '../types';
import { formatDisplayDate, isWeekend } from '../utils/dateUtils';
import { Check, X, Calendar, User, AlertCircle, Clock } from 'lucide-react';

interface PendingRequestsNotificationWidgetProps {
  pendingRequests: OffRequest[];
  technicians: Technician[];
  onApprove: (id: string) => void;
  onReject: (id: string, reason?: string) => void;
  darkMode?: boolean;
}

export const PendingRequestsNotificationWidget: React.FC<PendingRequestsNotificationWidgetProps> = ({
  pendingRequests,
  technicians,
  onApprove,
  onReject,
  darkMode = false
}) => {
  if (!pendingRequests || pendingRequests.length === 0) return null;

  const techMap = new Map<string, Technician>(technicians.map(t => [t.id, t]));

  return (
    <div className={`mb-6 p-5 rounded-2xl border transition-all shadow-sm ${
      darkMode
        ? 'bg-[#1E1E1E] border-[#E1261C]/40 text-neutral-100'
        : 'bg-white border-[#E5E7EB] text-[#1F2937]'
    }`}>
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#E5E7EB] dark:border-[#2E2E2E]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#E1261C] text-white flex items-center justify-center font-bold shadow-xs animate-pulse">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-extrabold text-sm sm:text-base text-[#1F2937] dark:text-neutral-100">
              Notificação de Folgas — Solicitações Pendentes
            </h3>
            <p className="text-xs text-[#6B7280] dark:text-neutral-400">
              Aprove ou recuse os pedidos enviados pela equipe técnica abaixo:
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 bg-[#FEF3C7] text-[#92400E] border border-amber-300 rounded-full font-black text-xs shadow-xs tabular-nums">
          {pendingRequests.length} pendente(s)
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {pendingRequests.map(req => {
          const tech = techMap.get(req.technicianId);
          const techName = tech?.name || 'Colaborador';
          const techDDD = tech?.ddd ? `DDD ${tech.ddd}` : '';

          return (
            <div
              key={req.id}
              className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-all ${
                darkMode
                  ? 'bg-[#262626] border-[#2E2E2E] hover:border-[#E1261C]/50'
                  : 'bg-[#F4F5F7] border-[#E5E7EB] hover:border-[#E1261C]/40'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-red-50 dark:bg-[#E1261C]/20 text-[#E1261C] dark:text-red-300 flex items-center justify-center font-bold text-xs">
                      <User className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <span className="font-bold text-xs text-[#1F2937] dark:text-neutral-200 block truncate max-w-[170px]" title={techName}>
                        {techName}
                      </span>
                      {techDDD && (
                        <span className="text-[10px] text-[#6B7280] dark:text-neutral-400 font-semibold">{techDDD}</span>
                      )}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-[#FEF3C7] text-[#92400E] dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                    {req.reasonCategory || 'Folga'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#B81D15] dark:text-red-300 mb-1.5 bg-red-50/80 dark:bg-[#E1261C]/15 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-[#E1261C]/30">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Data Desejada: {formatDisplayDate(req.date)} ({req.date})</span>
                </div>

                {req.notes && req.notes.length > 0 && (
                  <p className="text-xs text-[#6B7280] dark:text-neutral-300 bg-white dark:bg-[#1E1E1E] p-2 rounded-lg border border-[#E5E7EB] dark:border-[#2E2E2E] italic">
                    "{req.notes.join(' | ')}"
                  </p>
                )}
              </div>

              {/* Quick Action Buttons Directly on Card */}
              <div className="flex items-center gap-2 pt-2 border-t border-[#E5E7EB] dark:border-[#2E2E2E]">
                <button
                  onClick={() => onApprove(req.id)}
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  title={
                    isWeekend(req.date)
                      ? 'Aprovar no final de semana: data vira FG e o outro dia do fim de semana vira TB automaticamente.'
                      : req.reasonCategory === 'medico' || (req.notes && req.notes.some(n => /m[eé]dic|consult|exame|sa[uú]de/i.test(n)))
                      ? 'Aprovar e lançar na escala como Folga Parcial (FP)'
                      : 'Aprovar e lançar na escala como Folga Banco (FB)'
                  }
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {isWeekend(req.date)
                      ? 'Aprovar (FG / FDS)'
                      : req.reasonCategory === 'medico' || (req.notes && req.notes.some(n => /m[eé]dic|consult|exame|sa[uú]de/i.test(n)))
                      ? 'Aprovar (FP)'
                      : 'Aprovar (FB)'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    const reason = window.prompt('Informe o motivo da recusa (observação do líder para o colaborador):');
                    if (reason !== null) {
                      onReject(req.id, reason.trim() || undefined);
                    }
                  }}
                  className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  title="Recusar folga"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Recusar</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
