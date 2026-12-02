import React, { useState, useEffect } from 'react';
import { Technician, OffRequest, AppUser } from '../types';
import { formatDisplayDate, isWeekend } from '../utils/dateUtils';
import { checkCltConsecutiveWorkViolation, CltViolationDetails } from '../utils/validator';
import { CltViolationModal } from './CltViolationModal';
import { X, Plus, Trash2, Calendar, CheckCircle2, Clock, Check, Ban } from 'lucide-react';

const normalizeText = (val?: string): string =>
  String(val || '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

interface OffRequestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  technicians: Technician[];
  dates: string[];
  requests: OffRequest[];
  currentUser?: AppUser | null;
  initialTechId?: string;
  initialDate?: string;
  onAddRequest: (req: Omit<OffRequest, 'id' | 'createdAt' | 'status'>) => void;
  onDeleteRequest: (id: string) => void;
  onApproveRequest?: (id: string) => void;
  onRejectRequest?: (id: string, reason?: string) => void;
  schedules: Record<string, { days: Record<string, { shift: string }> }>;
}

export const OffRequestsModal: React.FC<OffRequestsModalProps> = ({
  isOpen,
  onClose,
  technicians,
  dates,
  requests,
  currentUser,
  initialTechId,
  initialDate,
  onAddRequest,
  onDeleteRequest,
  onApproveRequest,
  onRejectRequest,
  schedules
}) => {
  const isAdmin = currentUser?.role === 'leader' || currentUser?.role === 'admin';

  const resolvedLoggedTech = React.useMemo(() => {
    if (isAdmin) return null;
    if (initialTechId) {
      const fromInitial = technicians.find(t => t.id === initialTechId);
      if (fromInitial) return fromInitial;
    }
    if (!currentUser) return null;
    const targetName = normalizeText(currentUser.name);
    const targetLogin = (currentUser.login || '').trim().toLowerCase();
    return (
      technicians.find(
        t =>
          (currentUser.technicianId && t.id === currentUser.technicianId) ||
          (currentUser.id && t.id === currentUser.id) ||
          (targetLogin && t.login && t.login.trim().toLowerCase() === targetLogin) ||
          (targetName && normalizeText(t.name) === targetName)
      ) || null
    );
  }, [isAdmin, initialTechId, technicians, currentUser]);

  const myTechId = !isAdmin
    ? resolvedLoggedTech?.id || initialTechId || currentUser?.technicianId || technicians[0]?.id || ''
    : initialTechId || technicians[0]?.id || '';

  const [selectedTechId, setSelectedTechId] = useState<string>(myTechId);
  const [selectedDate, setSelectedDate] = useState<string>(initialDate || dates[0] || '');
  const [category, setCategory] = useState<'casamento' | 'medico' | 'aniversario' | 'pessoal' | 'outro'>('casamento');
  const [priority, setPriority] = useState<'alta' | 'media' | 'baixa'>('alta');
  const [observations, setObservations] = useState<string[]>(['']);
  const [filterTech, setFilterTech] = useState<string>(!isAdmin ? myTechId : 'all');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [cltViolation, setCltViolation] = useState<CltViolationDetails | null>(null);

  const dateOptions = React.useMemo(() => {
    if (initialDate && !dates.includes(initialDate)) {
      return [initialDate, ...dates].sort();
    }
    return dates;
  }, [dates, initialDate]);

  useEffect(() => {
    if (!isAdmin && myTechId) {
      setSelectedTechId(myTechId);
      setFilterTech(myTechId);
    } else if (isAdmin) {
      if (initialTechId) {
        setSelectedTechId(initialTechId);
      }
      setFilterTech('all');
    }
  }, [myTechId, isAdmin, initialTechId, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setCltViolation(null);
      return;
    }
    if (initialDate) {
      setSelectedDate(initialDate);
    } else if ((!selectedDate || !dateOptions.includes(selectedDate)) && dateOptions.length > 0) {
      setSelectedDate(dateOptions[0]);
    }
  }, [isOpen, initialDate, dateOptions]);

  if (!isOpen) return null;

  const handleAddObsField = () => {
    setObservations([...observations, '']);
  };

  const handleUpdateObs = (index: number, val: string) => {
    const updated = [...observations];
    updated[index] = val;
    setObservations(updated);
  };

  const handleRemoveObsField = (index: number) => {
    if (observations.length > 1) {
      setObservations(observations.filter((_, i) => i !== index));
    } else {
      setObservations(['']);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanObs = observations.map(o => o.trim()).filter(Boolean);
    if (!selectedTechId || !selectedDate) return;

    // Trava CLT: Analisa 7 dias para trás e 7 dias para frente
    const targetTech = technicians.find(t => t.id === selectedTechId);
    const violationCheck = checkCltConsecutiveWorkViolation(selectedTechId, selectedDate, schedules, targetTech?.name);
    if (violationCheck.hasViolation) {
      setCltViolation(violationCheck);
      return; // Bloqueia o envio imediatamente!
    }

    onAddRequest({
      technicianId: selectedTechId,
      date: selectedDate,
      reasonCategory: category,
      priority,
      notes: cleanObs.length > 0 ? cleanObs : ['Solicitação de folga programada']
    });

    // Reset form
    setObservations(['']);
  };

  // Sort technicians alphabetically without DDD prefixes
  const sortedTechs = [...technicians]
    .filter(t => t.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  // Sort filtered requests by date descending (most recent first)
  const filteredRequests = (filterTech === 'all'
    ? [...requests]
    : requests.filter(r => r.technicianId === filterTech)
  ).sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#1E1E1E] rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-[#E5E7EB] dark:border-[#2E2E2E] transition-colors">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E7EB] dark:border-[#2E2E2E] flex items-center justify-between bg-[#F4F5F7] dark:bg-[#1A1A1A]">
          <div>
            <h2 className="text-xl font-bold text-[#1F2937] dark:text-white flex items-center gap-2">
              <Calendar className="w-6 h-6 text-[#E1261C] dark:text-red-400" />
              Solicitações de Folga dos Técnicos
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-neutral-400 mt-0.5">
              Toda solicitação permanece <strong>Em Análise</strong> até que o líder aprove individualmente.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#6B7280] hover:text-[#1F2937] dark:hover:text-neutral-200 rounded-lg hover:bg-white dark:hover:bg-[#262626] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Form to add request (only for technicians, not admin) */}
            {!isAdmin && (
              <div className="md:col-span-5 bg-[#F4F5F7] dark:bg-[#262626] p-5 rounded-xl border border-[#E5E7EB] dark:border-[#2E2E2E]">
                <h3 className="font-semibold text-[#1F2937] dark:text-neutral-100 text-sm mb-4 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#E1261C] dark:text-red-400" />
                  Nova Solicitação de Folga
                </h3>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#1F2937] dark:text-neutral-300 mb-1">
                      Técnico Solicitante:
                    </label>
                    <div className="w-full text-xs font-bold bg-white dark:bg-[#1E1E1E] border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-lg px-3 py-2 text-[#1F2937] dark:text-neutral-100">
                      {technicians.find(t => t.id === myTechId)?.name}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#1F2937] dark:text-neutral-300 mb-1">
                      Data Desejada:
                    </label>
                    <select
                      value={selectedDate}
                      onChange={e => setSelectedDate(e.target.value)}
                      className="w-full text-xs bg-white dark:bg-[#1E1E1E] border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-lg px-3 py-2 text-[#1F2937] dark:text-neutral-100 focus:ring-2 focus:ring-[#E1261C]"
                    >
                      {dateOptions.map(d => (
                        <option key={d} value={d}>
                          {formatDisplayDate(d)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#1F2937] dark:text-neutral-300 mb-1">
                      Motivo Principal:
                    </label>
                    <select
                      value={category}
                      onChange={e => setCategory(e.target.value as any)}
                      className="w-full text-xs bg-white dark:bg-[#1E1E1E] border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-lg px-3 py-2 text-[#1F2937] dark:text-neutral-100 focus:ring-2 focus:ring-[#E1261C]"
                    >
                      <option value="casamento">Casamento</option>
                      <option value="medico">Consulta / Procedimento Médico</option>
                      <option value="aniversario">Aniversário / Celebração</option>
                      <option value="pessoal">Compromisso Pessoal</option>
                      <option value="outro">Outro Motivo</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Prioridade:
                    </label>
                    <div className="flex gap-2">
                      {(['alta', 'media', 'baixa'] as const).map(p => (
                        <button
                          type="button"
                          key={p}
                          onClick={() => setPriority(p)}
                          className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer capitalize transition-all ${
                            priority === p
                              ? p === 'alta'
                                ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                                : p === 'media'
                                ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                                : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Observações do Pedido:
                      </label>
                      <button
                        type="button"
                        onClick={handleAddObsField}
                        className="text-[11px] font-bold text-[#E1261C] dark:text-red-400 hover:text-[#B81D15] dark:hover:text-red-300 cursor-pointer"
                      >
                        + Adicionar Observação
                      </button>
                    </div>
                    <div className="space-y-2">
                      {observations.map((obs, idx) => (
                        <div key={idx} className="flex gap-1.5">
                          <input
                            type="text"
                            value={obs}
                            onChange={e => handleUpdateObs(idx, e.target.value)}
                            placeholder={`Observação ${idx + 1}...`}
                            className="flex-1 text-xs bg-white dark:bg-[#1E1E1E] border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-lg px-3 py-1.5 text-[#1F2937] dark:text-neutral-100"
                            required={idx === 0}
                          />
                          {observations.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveObsField(idx)}
                              className="px-2 text-[#E1261C] hover:text-[#B81D15] cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 bg-[#E1261C] hover:bg-[#B81D15] text-white font-semibold rounded-lg text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    Cadastrar Solicitação (Em Análise)
                  </button>
                </form>
              </div>
            )}

            {/* List of existing requests */}
            <div className={`${isAdmin ? 'md:col-span-12' : 'md:col-span-7'} flex flex-col`}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-slate-800 dark:text-slate-200 text-sm">
                Solicitações Registradas ({filteredRequests.length})
              </h3>

              {isAdmin && (
                <select
                  value={filterTech}
                  onChange={e => setFilterTech(e.target.value)}
                  className="text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
                >
                  <option value="all">Todos os técnicos (Ordem Alfabética)</option>
                  {sortedTechs.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {filteredRequests.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl text-center text-slate-400">
                <Calendar className="w-12 h-12 mb-2 text-slate-300 dark:text-slate-600" />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">Nenhuma solicitação cadastrada</p>
                <p className="text-xs text-slate-400 max-w-xs mt-1">
                  Os colaboradores podem registrar pedidos que ficam aguardando a aprovação do líder.
                </p>
              </div>
            ) : (
              <div className="space-y-3 flex-1 overflow-y-auto pr-1">
                {filteredRequests.map(req => {
                  const tech = technicians.find(t => t.id === req.technicianId);
                  const isApproved = req.status === 'atendido' || req.status === 'aprovado';
                  const isRejected = req.status === 'recusado' || req.status === 'reprovado';
                  const isPending = !isApproved && !isRejected;

                  return (
                    <div
                      key={req.id}
                      className="p-3.5 bg-white dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#2E2E2E] rounded-xl shadow-xs hover:border-[#E1261C]/40 transition-all flex items-start justify-between gap-3"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-[#1F2937] dark:text-neutral-100 text-sm">
                            {tech?.name || 'Técnico'}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full font-medium uppercase tracking-wider bg-red-50 dark:bg-[#E1261C]/20 text-[#B81D15] dark:text-red-300 border border-red-200 dark:border-[#E1261C]/40">
                            {req.reasonCategory}
                          </span>
                          {req.priority === 'alta' && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950 text-[#B81D15] dark:text-red-300 font-bold border border-red-200 dark:border-red-800">
                              ALTA PRIORIDADE
                            </span>
                          )}
                        </div>

                        <div className="text-xs font-semibold text-[#1F2937] dark:text-neutral-300 mt-1 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#E1261C] dark:text-red-400" />
                          Data Desejada: <strong className="text-[#1F2937] dark:text-white">{formatDisplayDate(req.date)}</strong>
                        </div>

                        {/* Notes */}
                        <div className="mt-2 text-xs text-[#6B7280] dark:text-neutral-300 bg-[#F4F5F7] dark:bg-[#1E1E1E] p-2 rounded-lg border border-[#E5E7EB] dark:border-[#2E2E2E] space-y-1">
                          {req.notes.map((n, i) => (
                            <div key={i} className="flex items-start gap-1.5">
                              <span className="text-[#E1261C] font-bold">•</span>
                              <span>{n}</span>
                            </div>
                          ))}
                        </div>

                        {/* Status Indicator & Admin Action Buttons */}
                        <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
                          <div>
                            {isApproved && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-1 rounded-md border border-emerald-300 dark:border-emerald-800">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                                Folga Concedida (Aprovada pelo Líder)
                              </span>
                            )}
                            {isPending && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/70 px-2.5 py-1 rounded-md border border-amber-300 dark:border-amber-800">
                                <Clock className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 animate-pulse" />
                                Solicitação em Análise (Aguardando Aprovação)
                              </span>
                            )}
                            {isRejected && (
                              <div className="space-y-1.5 w-full mt-1">
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-800 dark:text-rose-300 bg-rose-100 dark:bg-rose-950/70 px-2.5 py-1 rounded-md border border-rose-300 dark:border-rose-800">
                                  <Ban className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400" />
                                  Solicitação Recusada
                                </span>
                                <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 p-2 rounded-lg border border-rose-200 dark:border-rose-800">
                                  <span className="font-bold block mb-0.5">Motivo da Recusa (Líder):</span>
                                  <span>{req.notes.find(n => n.startsWith('Recusado:'))?.replace('Recusado: ', '') || 'Recusado pelo líder.'}</span>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Admin Approval Actions */}
                          {isAdmin && isPending && (
                            <div className="flex items-center gap-1.5">
                              {onApproveRequest && (
                                <button
                                  type="button"
                                  onClick={() => onApproveRequest(req.id)}
                                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs flex items-center gap-1 shadow-xs cursor-pointer transition-colors"
                                  title={
                                    isWeekend(req.date)
                                      ? 'Aprovar no fim de semana: vira FG e o outro dia do fim de semana vira TB'
                                      : 'Aprovar folga'
                                  }
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{isWeekend(req.date) ? 'Aprovar (FG / FDS)' : 'Aprovar Folga'}</span>
                                </button>
                              )}
                              {onRejectRequest && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectingId(req.id);
                                    setRejectReason('');
                                  }}
                                  className="px-2.5 py-1 bg-slate-200 hover:bg-rose-100 hover:text-rose-700 text-slate-700 font-semibold rounded-lg text-xs transition-colors cursor-pointer"
                                >
                                  Recusar
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Inline Rejection Observation Input Form */}
                        {isAdmin && isPending && rejectingId === req.id && (
                          <div className="mt-3 p-3 bg-rose-50 dark:bg-rose-950/50 rounded-xl border border-rose-200 dark:border-rose-900 space-y-2">
                            <label className="block text-xs font-bold text-rose-800 dark:text-rose-300">
                              Motivo da Recusa / Observação do Líder:
                            </label>
                            <textarea
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              placeholder="Digite o motivo da recusa para o colaborador saber..."
                              className="w-full text-xs bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 rounded-lg p-2 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-rose-500"
                              rows={2}
                              autoFocus
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingId(null);
                                  setRejectReason('');
                                }}
                                className="px-3 py-1 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold rounded-lg text-xs cursor-pointer hover:bg-slate-300"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!rejectReason.trim()) {
                                    alert('Por favor, informe o motivo da recusa.');
                                    return;
                                  }
                                  if (onRejectRequest) {
                                    onRejectRequest(req.id, rejectReason.trim());
                                  }
                                  setRejectingId(null);
                                  setRejectReason('');
                                }}
                                className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
                              >
                                Confirmar Recusa
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Exclusão exclusiva do Líder */}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => onDeleteRequest(req.id)}
                          className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors cursor-pointer"
                          title="Excluir solicitação (Ação exclusiva do Líder)"
                        >
                          <Trash2 className="w-4 h-4 text-rose-500" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#E5E7EB] dark:border-[#2E2E2E] bg-[#F4F5F7] dark:bg-[#1A1A1A] flex items-center justify-between">
          <div className="text-xs text-[#6B7280] dark:text-neutral-400">
            Total de pedidos: <span className="font-semibold text-[#1F2937] dark:text-white">{requests.length}</span>
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-[#1F2937] hover:bg-black text-white font-medium rounded-lg text-sm transition-colors cursor-pointer"
          >
            Concluir & Fechar
          </button>
        </div>
      </div>

      {/* Modal de Alerta de Infração Trabalhista CLT */}
      <CltViolationModal
        isOpen={!!cltViolation}
        onClose={() => setCltViolation(null)}
        violation={cltViolation}
        technicianName={technicians.find(t => t.id === selectedTechId)?.name}
      />
    </div>
  );
};
