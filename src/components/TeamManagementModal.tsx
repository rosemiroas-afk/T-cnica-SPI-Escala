import React, { useState, useMemo, useEffect } from 'react';
import { Technician, DDDNumber, AppUser } from '../types';
import { getDddInfo } from '../data/defaultTechnicians';
import { extractDddAndPhone } from '../utils/csvTeamParser';
import {
  ALL_FUNCAO_PRESETS,
  isCoordinatorFuncao,
  isCoordinatorUser,
  isLeadershipFuncao,
  isSupervisorFuncao,
  normalizeHierarchyText
} from '../data/defaultLeaders';
import { Users, Plus, Trash2, Edit3, Check, X, KeyRound, Upload, UserCheck, ArrowRight, ShieldCheck } from 'lucide-react';

interface TeamManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  technicians: Technician[];
  onUpdateTechnicians: (techs: Technician[]) => void;
  onResetUserPin?: (techId: string) => void;
  onOpenCsvReimport?: () => void;
  leaders?: AppUser[];
  defaultTargetLeaderId?: string;
  registeredSupervisors?: AppUser[];
  isCoordinatorDirectMode?: boolean;
  onSwitchToDirectList?: () => void;
  isAdmin?: boolean;
  currentCoordinatorId?: string;
  onCreateLeaderFromTeam?: (payload: {
    name: string;
    funcao: string;
    login: string;
    matricula: string;
    phone: string;
    ddd: DDDNumber;
    initialPin: string;
    linkToCoordinatorId?: string;
  }) => { ok: boolean; error?: string };
  leaderTeamCountMap?: Record<string, number>;
  onResetLeaderPin?: (leaderId: string, newInitialPin: string) => void;
  onUpdateLeader?: (
    leaderId: string,
    payload: { name: string; funcao?: string; login: string; matricula?: string; phone?: string }
  ) => { ok: boolean; error?: string };
  onDeleteLeader?: (leaderId: string) => void;
}

export const TeamManagementModal: React.FC<TeamManagementModalProps> = ({
  isOpen,
  onClose,
  technicians,
  onUpdateTechnicians,
  onResetUserPin,
  onOpenCsvReimport,
  leaders = [],
  defaultTargetLeaderId,
  registeredSupervisors = [],
  isCoordinatorDirectMode = false,
  onSwitchToDirectList,
  isAdmin = false,
  currentCoordinatorId,
  onCreateLeaderFromTeam,
  leaderTeamCountMap = {},
  onResetLeaderPin,
  onUpdateLeader,
  onDeleteLeader
}) => {
  const [filterDDD, setFilterDDD] = useState<string>('all');
  const [newName, setNewName] = useState<string>('');
  const [newFuncao, setNewFuncao] = useState<string>('Técnico remoto');
  const [newLogin, setNewLogin] = useState<string>('');
  const [loginEditedManually, setLoginEditedManually] = useState<boolean>(false);
  const [newMatricula, setNewMatricula] = useState<string>('');
  const [newDDD, setNewDDD] = useState<DDDNumber>(13);
  const [newPhone, setNewPhone] = useState<string>('');
  const [targetLeaderId, setTargetLeaderId] = useState<string>(defaultTargetLeaderId || leaders[0]?.id || '');
  const [optionalCoordinatorId, setOptionalCoordinatorId] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [formSuccess, setFormSuccess] = useState<string>('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [editFuncao, setEditFuncao] = useState<string>('');
  const [editDDD, setEditDDD] = useState<DDDNumber>(13);
  const [editPhone, setEditPhone] = useState<string>('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [confirmResetPinId, setConfirmResetPinId] = useState<string | null>(null);

  // Admin inline controls for Coordenadores & Supervisores (leaders)
  const [editingLeaderId, setEditingLeaderId] = useState<string | null>(null);
  const [editLeaderName, setEditLeaderName] = useState<string>('');
  const [editLeaderFuncao, setEditLeaderFuncao] = useState<string>('');
  const [editLeaderLogin, setEditLeaderLogin] = useState<string>('');
  const [editLeaderMatricula, setEditLeaderMatricula] = useState<string>('');
  const [editLeaderPhone, setEditLeaderPhone] = useState<string>('');
  const [leaderEditError, setLeaderEditError] = useState<string>('');
  const [confirmResetLeaderId, setConfirmResetLeaderId] = useState<string | null>(null);
  const [confirmRemoveLeaderId, setConfirmRemoveLeaderId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFormError('');
      setFormSuccess('');
      setLeaderEditError('');
      setEditingLeaderId(null);
      setConfirmResetLeaderId(null);
      setConfirmRemoveLeaderId(null);
      setNewFuncao(isCoordinatorDirectMode ? 'Supervisor' : 'Técnico remoto');
    }
  }, [isOpen, isCoordinatorDirectMode]);

  useEffect(() => {
    if (!targetLeaderId && leaders.length > 0) {
      setTargetLeaderId(leaders[0].id);
    }
  }, [leaders, targetLeaderId]);

  const coordinatorsList = useMemo(
    () => leaders.filter(l => isCoordinatorUser(l) && l.active !== false),
    [leaders]
  );

  const isCreatingLeader = isLeadershipFuncao(newFuncao);

  const activeDdds = useMemo(() => {
    const set = new Set<number>();
    technicians.forEach(t => {
      if (t.ddd) set.add(t.ddd);
    });
    if (isAdmin) {
      leaders.forEach(l => {
        if (l.ddd) set.add(l.ddd);
      });
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [technicians, isAdmin, leaders]);

  const availableSupervisorsToAdd = useMemo(() => {
    if (!isCoordinatorDirectMode || registeredSupervisors.length === 0) return [];
    const existingLogins = new Set(technicians.map(t => normalizeHierarchyText(t.login)).filter(Boolean));
    const existingMats = new Set(technicians.map(t => normalizeHierarchyText(t.matricula)).filter(Boolean));
    const existingNames = new Set(technicians.map(t => normalizeHierarchyText(t.name)).filter(Boolean));

    return registeredSupervisors
      .filter(sup => {
        if (sup.active === false) return false;
        const supLogin = normalizeHierarchyText(sup.login);
        const supMat = normalizeHierarchyText(sup.matricula);
        const supName = normalizeHierarchyText(sup.name);
        if (supLogin && existingLogins.has(supLogin)) return false;
        if (supMat && existingMats.has(supMat)) return false;
        if (supName && existingNames.has(supName)) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [isCoordinatorDirectMode, registeredSupervisors, technicians]);

  if (!isOpen) return null;

  const handleLinkSupervisor = (sup: AppUser) => {
    const parsedPhone = extractDddAndPhone(sup.phone || '');
    const resolvedDdd: DDDNumber = parsedPhone.valid ? parsedPhone.ddd : sup.ddd || 13;
    const resolvedPhone = parsedPhone.valid ? parsedPhone.formatted : sup.phone || undefined;
    const chosenLeaderId = defaultTargetLeaderId || targetLeaderId || leaders[0]?.id;

    const newSupTech: Technician = {
      id: `tech-${resolvedDdd}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: sup.name,
      funcao: sup.funcao || 'SUP TECNICO II',
      login: sup.login || sup.id.replace(/^leader_/, ''),
      matricula: sup.matricula || sup.id.replace(/^leader_/, ''),
      ddd: resolvedDdd,
      active: true,
      phone: resolvedPhone,
      leaderId: chosenLeaderId
    };

    onUpdateTechnicians([...technicians, newSupTech]);
  };

  const suggestLoginFromName = (rawName: string): string => {
    return rawName
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, '')
      .trim()
      .replace(/\s+/g, '.');
  };

  const handleAddTech = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    const trimmedName = newName.trim();
    if (!trimmedName) {
      setFormError('Informe o nome completo.');
      return;
    }

    const cleanLogin =
      newLogin.trim().toLowerCase().replace(/\s+/g, '.') ||
      suggestLoginFromName(trimmedName);

    if (!cleanLogin || cleanLogin.length < 3) {
      setFormError('Informe um login válido (mínimo 3 caracteres).');
      return;
    }

    const rawPhone = newPhone.trim();
    let resolvedDdd: DDDNumber = Number(newDDD) || 13;
    let formattedPhone = rawPhone;
    if (rawPhone) {
      const parsedPhone = extractDddAndPhone(rawPhone);
      if (!parsedPhone.valid) {
        setFormError('Telefone inválido. Informe DDD + número (ex: (13) 99123-4567) ou deixe em branco.');
        return;
      }
      resolvedDdd = parsedPhone.ddd;
      formattedPhone = parsedPhone.formatted;
    }

    if (isLeadershipFuncao(newFuncao) && onCreateLeaderFromTeam) {
      const cleanMat = newMatricula.trim();
      if (!cleanMat) {
        setFormError('Informe o número da matrícula para o Coordenador/Supervisor.');
        return;
      }

      const linkCoordId =
        currentCoordinatorId && isSupervisorFuncao(newFuncao)
          ? currentCoordinatorId
          : isAdmin && isSupervisorFuncao(newFuncao) && optionalCoordinatorId
          ? optionalCoordinatorId
          : undefined;

      const res = onCreateLeaderFromTeam({
        name: trimmedName.toUpperCase(),
        funcao: newFuncao,
        login: cleanLogin,
        matricula: cleanMat,
        phone: formattedPhone,
        ddd: resolvedDdd,
        initialPin: '1234',
        linkToCoordinatorId: linkCoordId
      });

      if (!res.ok) {
        setFormError(res.error || 'Não foi possível cadastrar este usuário.');
        return;
      }

      setNewName('');
      setNewLogin('');
      setLoginEditedManually(false);
      setNewMatricula('');
      setNewPhone('');
      setOptionalCoordinatorId('');
      setFormSuccess(
        `${newFuncao} "${trimmedName.toUpperCase()}" cadastrado no Acesso Liderança / Admin (Login: "${cleanLogin}" • Mat: "${cleanMat}" • PIN inicial: 1234).`
      );
      return;
    }

    if (!defaultTargetLeaderId && leaders.length === 0) {
      setFormError('Cadastre primeiro um Coordenador ou Supervisor antes de adicionar técnicos a uma equipe.');
      return;
    }

    const chosenLeaderId = defaultTargetLeaderId || targetLeaderId || leaders[0]?.id;
    const chosenLeader = leaders.find(l => l.id === chosenLeaderId);

    const newTech: Technician = {
      id: `tech-${resolvedDdd}-${Date.now()}`,
      name: trimmedName,
      funcao: newFuncao.trim() || 'Técnico remoto',
      login: cleanLogin,
      matricula: newMatricula.trim() || String(Date.now()).slice(-6),
      ddd: resolvedDdd,
      active: true,
      phone: formattedPhone || undefined,
      leaderId: chosenLeaderId,
      leaderLogin: chosenLeader?.login
    };

    onUpdateTechnicians([...technicians, newTech]);
    setNewName('');
    setNewLogin('');
    setLoginEditedManually(false);
    setNewMatricula('');
    setNewPhone('');
    setFormSuccess(`Colaborador "${trimmedName}" cadastrado na equipe!`);
  };

  const handleStartEdit = (t: Technician) => {
    setEditingId(t.id);
    setEditName(t.name);
    setEditFuncao(t.funcao || '');
    setEditDDD(t.ddd);
    setEditPhone(t.phone || '');
  };

  const handleSaveEdit = (id: string) => {
    onUpdateTechnicians(
      technicians.map(t =>
        t.id === id
          ? {
              ...t,
              name: editName.trim() || t.name,
              funcao: editFuncao.trim() || t.funcao,
              ddd: Number(editDDD) || t.ddd,
              phone: editPhone.trim() || undefined
            }
          : t
      )
    );
    setEditingId(null);
  };

  const handleRemoveTech = (id: string) => {
    onUpdateTechnicians(technicians.filter(t => t.id !== id));
    setConfirmRemoveId(null);
  };

  const filteredTechs =
    filterDDD === 'all' ? technicians : technicians.filter(t => t.ddd === Number(filterDDD));

  const sortedLeaders = [...leaders].sort((a, b) => {
    const rankA = isCoordinatorUser(a) ? 0 : isSupervisorFuncao(a.funcao) ? 1 : 2;
    const rankB = isCoordinatorUser(b) ? 0 : isSupervisorFuncao(b.funcao) ? 1 : 2;
    if (rankA !== rankB) return rankA - rankB;
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  const filteredLeaders =
    filterDDD === 'all'
      ? sortedLeaders
      : sortedLeaders.filter(l => (l.ddd || 13) === Number(filterDDD));

  const handleStartEditLeader = (leader: AppUser) => {
    setEditingLeaderId(leader.id);
    setEditLeaderName(leader.name);
    setEditLeaderFuncao(leader.funcao || 'Supervisor');
    setEditLeaderLogin(leader.login || '');
    setEditLeaderMatricula(leader.matricula || '');
    setEditLeaderPhone(leader.phone || '');
    setLeaderEditError('');
  };

  const handleSaveEditLeader = (leaderId: string) => {
    if (!onUpdateLeader) return;
    const res = onUpdateLeader(leaderId, {
      name: editLeaderName,
      funcao: editLeaderFuncao,
      login: editLeaderLogin,
      matricula: editLeaderMatricula,
      phone: editLeaderPhone
    });
    if (!res.ok) {
      setLeaderEditError(res.error || 'Não foi possível atualizar o responsável.');
      return;
    }
    setLeaderEditError('');
    setEditingLeaderId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#1E1E1E] rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-[#E5E7EB] dark:border-[#2E2E2E]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E7EB] dark:border-[#2E2E2E] flex items-center justify-between bg-[#F4F5F7] dark:bg-[#1A1A1A]">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#E1261C] dark:text-red-400" />
            <h2 className="text-lg font-bold text-[#1F2937] dark:text-white">
              {isCoordinatorDirectMode
                ? `Gerenciar Meus Supervisores (${technicians.length} vinculados)`
                : isAdmin
                ? `Gerenciar Equipe Geral (${leaders.length} líderes • ${technicians.length} integrantes)`
                : `Gerenciar Minha Equipe (${technicians.length} integrantes)`}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#6B7280] hover:text-[#1F2937] dark:hover:text-neutral-200 rounded-lg hover:bg-white dark:hover:bg-[#262626] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick switch to Coordinator Direct List if viewing Supervisor/Consolidated */}
        {!isCoordinatorDirectMode && onSwitchToDirectList && (
          <div className="px-6 py-2.5 bg-red-50/80 dark:bg-[#E1261C]/15 border-b border-red-200 dark:border-[#E1261C]/40 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#B81D15] dark:text-red-200">
              Para adicionar ou remover Supervisores vinculados à sua Coordenação, acesse sua Lista Direta.
            </span>
            <button
              type="button"
              onClick={onSwitchToDirectList}
              className="px-3 py-1.5 bg-[#E1261C] hover:bg-[#B81D15] text-white font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Gerenciar Meus Supervisores (Lista Direta)</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Add form (4 cols) */}
          <div className="md:col-span-4 space-y-4 h-fit">
            {isCoordinatorDirectMode && (
              <div className="bg-[#F4F5F7] dark:bg-[#262626] p-4 rounded-xl border border-[#E1261C]/30 dark:border-[#E1261C]/40">
                <h3 className="font-bold text-[#B81D15] dark:text-red-300 text-xs uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#E1261C]" />
                  Vincular Supervisor Cadastrado (ADM)
                </h3>

                {registeredSupervisors.length === 0 ? (
                  <p className="text-[11px] text-[#6B7280] dark:text-neutral-400">
                    Nenhum Supervisor cadastrado pelo Administrador ainda.
                  </p>
                ) : availableSupervisorsToAdd.length === 0 ? (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    Todos os Supervisores cadastrados pelo ADM já estão vinculados na sua lista!
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {availableSupervisorsToAdd.map(sup => (
                      <div
                        key={sup.id}
                        className="p-2.5 rounded-lg bg-white dark:bg-[#1E1E1E] border border-[#E5E7EB] dark:border-[#2E2E2E] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-[#1F2937] dark:text-white block truncate">
                            {sup.name}
                          </span>
                          <span className="text-[10px] text-[#6B7280] dark:text-neutral-400 block truncate">
                            {sup.funcao || 'SUP'} {sup.matricula ? `• Mat: ${sup.matricula}` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleLinkSupervisor(sup)}
                          className="px-2.5 py-1 bg-[#E1261C] hover:bg-[#B81D15] text-white font-bold rounded-lg text-[11px] flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                          title="Adicionar Supervisor à minha Coordenação"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Adicionar</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="bg-[#F4F5F7] dark:bg-[#262626] p-4 rounded-xl border border-[#E5E7EB] dark:border-[#2E2E2E]">
            <h3 className="font-semibold text-[#1F2937] dark:text-neutral-100 text-xs uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[#E1261C] dark:text-red-400" />
              {isCoordinatorDirectMode ? 'Ou Cadastrar Manualmente' : 'Adicionar Colaborador'}
            </h3>

            <form onSubmit={handleAddTech} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nome Completo:
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={e => {
                    const val = e.target.value;
                    setNewName(val);
                    if (!loginEditedManually) {
                      setNewLogin(suggestLoginFromName(val));
                    }
                    setFormError('');
                    setFormSuccess('');
                  }}
                  placeholder="Ex: João da Silva"
                  className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-800 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Função:
                </label>
                <select
                  value={newFuncao}
                  onChange={e => {
                    setNewFuncao(e.target.value);
                    setFormError('');
                    setFormSuccess('');
                  }}
                  className="w-full text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-800 dark:text-white cursor-pointer"
                >
                  {ALL_FUNCAO_PRESETS.map(preset => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                </select>

                {isCreatingLeader && (
                  <div className="mt-2 p-2.5 rounded-lg bg-red-50 dark:bg-[#E1261C]/15 border border-red-200 dark:border-[#E1261C]/40 text-[11px] text-[#B81D15] dark:text-red-200 flex items-start gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#E1261C] shrink-0 mt-0.5" />
                    <span>
                      Será cadastrado no <strong>Acesso Liderança / Admin</strong> (PIN inicial: <strong>1234</strong>) com visão restrita apenas à sua equipe.
                    </span>
                  </div>
                )}
              </div>

              {!defaultTargetLeaderId && !isCreatingLeader && (
                leaders.length > 0 ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Líder Responsável:
                    </label>
                    <select
                      value={targetLeaderId || leaders[0]?.id || ''}
                      onChange={e => setTargetLeaderId(e.target.value)}
                      className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-800 dark:text-white"
                    >
                      {leaders.map(l => (
                        <option key={l.id} value={l.id}>
                          {l.name} ({l.funcao || 'LÍDER'})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200">
                    Cadastre primeiro um <strong>Coordenador</strong> ou <strong>Supervisor</strong> para vincular técnicos a uma equipe.
                  </div>
                )
              )}

              {isAdmin && isSupervisorFuncao(newFuncao) && coordinatorsList.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Vincular ao Coordenador (Opcional):
                  </label>
                  <select
                    value={optionalCoordinatorId}
                    onChange={e => setOptionalCoordinatorId(e.target.value)}
                    className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-800 dark:text-white"
                  >
                    <option value="">-- Sem vínculo inicial (Coordenador seleciona depois) --</option>
                    {coordinatorsList.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.funcao || 'Coordenador'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Login:
                  </label>
                  <input
                    type="text"
                    value={newLogin}
                    onChange={e => {
                      setNewLogin(e.target.value);
                      setLoginEditedManually(true);
                      setFormError('');
                    }}
                    placeholder="joao.silva"
                    className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Matrícula:{isCreatingLeader ? ' *' : ''}
                  </label>
                  <input
                    type="text"
                    value={newMatricula}
                    onChange={e => {
                      setNewMatricula(e.target.value);
                      setFormError('');
                    }}
                    placeholder="10001"
                    className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-800 dark:text-white"
                    required={isCreatingLeader}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  DDD (2 dígitos):
                </label>
                <input
                  type="number"
                  min={11}
                  max={99}
                  value={newDDD}
                  onChange={e => setNewDDD(Number(e.target.value) as DDDNumber)}
                  className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Telefone com DDD:
                </label>
                <input
                  type="text"
                  value={newPhone}
                  onChange={e => {
                    setNewPhone(e.target.value);
                    setFormError('');
                  }}
                  placeholder="Ex: (13) 99123-4567"
                  className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-800 dark:text-white"
                />
              </div>

              {formError && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}

              {formSuccess && (
                <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {formSuccess}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2 bg-[#E1261C] hover:bg-[#B81D15] text-white font-semibold rounded-lg text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer mt-2"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {isCreatingLeader ? `Cadastrar ${newFuncao} (Liderança)` : 'Cadastrar Colaborador'}
                </span>
              </button>
            </form>

            {onOpenCsvReimport && (
              <div className="mt-5 pt-4 border-t border-[#E5E7EB] dark:border-[#2E2E2E]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCsvReimport();
                  }}
                  className="w-full py-2 bg-red-50 dark:bg-[#E1261C]/15 hover:bg-red-100 dark:hover:bg-[#E1261C]/25 text-[#B81D15] dark:text-red-300 border border-red-200 dark:border-[#E1261C]/40 font-semibold rounded-lg text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Reimportar Equipe (.CSV)
                </button>
              </div>
            )}
            </div>
          </div>

          {/* List of technicians (8 cols) */}
          <div className="md:col-span-8 flex flex-col">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <span className="text-xs font-bold text-[#1F2937] dark:text-neutral-200 uppercase tracking-wider">
                {isCoordinatorDirectMode
                  ? 'Supervisores Vinculados à Sua Coordenação'
                  : isAdmin
                  ? 'Responsáveis e Integrantes das Equipes'
                  : 'Integrantes da Sua Equipe'}
              </span>

              <div className="flex items-center gap-1 flex-wrap">
                <button
                  onClick={() => setFilterDDD('all')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                    filterDDD === 'all'
                      ? 'bg-[#1F2937] dark:bg-[#E1261C] text-white'
                      : 'bg-[#F4F5F7] dark:bg-[#262626] text-[#6B7280] dark:text-neutral-300'
                  }`}
                >
                  Todos ({isAdmin ? leaders.length + technicians.length : technicians.length})
                </button>
                {activeDdds.map(d => (
                  <button
                    key={d}
                    onClick={() => setFilterDDD(String(d))}
                    className={`px-2 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                      filterDDD === String(d)
                        ? 'bg-[#E1261C] text-white'
                        : 'bg-[#F4F5F7] dark:bg-[#262626] text-[#6B7280] dark:text-neutral-300'
                    }`}
                  >
                    DDD {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 flex-1 overflow-y-auto pr-1">
              {isAdmin && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#B81D15] dark:text-red-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#E1261C]" />
                      <span>Responsáveis pelas Equipes — Coordenadores &amp; Supervisores ({filteredLeaders.length})</span>
                    </span>
                  </div>

                  {leaderEditError && (
                    <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                      {leaderEditError}
                    </div>
                  )}

                  {filteredLeaders.length === 0 ? (
                    <div className="p-4 text-center text-[11px] text-[#6B7280] border border-dashed border-[#E5E7EB] dark:border-[#2E2E2E] rounded-xl">
                      Nenhum Coordenador ou Supervisor encontrado para este filtro.
                    </div>
                  ) : (
                    filteredLeaders.map(leader => {
                      const isCoordRole = isCoordinatorFuncao(leader.funcao);
                      const leaderDdd = (leader.ddd || 13) as DDDNumber;
                      const dddConf = getDddInfo(leaderDdd);
                      const teamCount = leaderTeamCountMap[leader.id] ?? 0;
                      const isFirstAccessPending =
                        (leader.primeiro_acesso ?? leader.isFirstLogin ?? true) || leader.pin === '1234';
                      const isEditingLeader = editingLeaderId === leader.id;

                      if (isEditingLeader) {
                        return (
                          <div
                            key={leader.id}
                            className="p-3 bg-red-50/70 dark:bg-[#E1261C]/15 border border-red-200 dark:border-[#E1261C]/40 rounded-xl space-y-2"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={editLeaderName}
                                onChange={e => setEditLeaderName(e.target.value)}
                                placeholder="Nome completo"
                                className="w-full text-xs bg-white dark:bg-[#1E1E1E] border border-[#E5E7EB] dark:border-[#2E2E2E] rounded px-2 py-1.5 font-semibold"
                              />
                              <select
                                value={editLeaderFuncao}
                                onChange={e => setEditLeaderFuncao(e.target.value)}
                                className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5 font-semibold"
                              >
                                {!ALL_FUNCAO_PRESETS.some(
                                  p => p.toLowerCase() === editLeaderFuncao.trim().toLowerCase()
                                ) &&
                                  editLeaderFuncao && (
                                    <option value={editLeaderFuncao}>{editLeaderFuncao}</option>
                                  )}
                                <option value="Coordenador">Coordenador</option>
                                <option value="Supervisor">Supervisor</option>
                              </select>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="text"
                                value={editLeaderLogin}
                                onChange={e => setEditLeaderLogin(e.target.value)}
                                placeholder="Login"
                                className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5"
                              />
                              <input
                                type="text"
                                value={editLeaderMatricula}
                                onChange={e => setEditLeaderMatricula(e.target.value)}
                                placeholder="Matrícula"
                                className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5"
                              />
                              <input
                                type="text"
                                value={editLeaderPhone}
                                onChange={e => setEditLeaderPhone(e.target.value)}
                                placeholder="Telefone"
                                className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5"
                              />
                            </div>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSaveEditLeader(leader.id)}
                                className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                title="Salvar alterações"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Salvar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLeaderId(null);
                                  setLeaderEditError('');
                                }}
                                className="px-2.5 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                title="Cancelar"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Cancelar</span>
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={leader.id}
                          className={`p-3 rounded-xl border shadow-2xs flex items-center justify-between gap-3 ${
                            isCoordRole
                              ? 'bg-red-50/40 dark:bg-[#E1261C]/10 border-red-200/80 dark:border-[#E1261C]/35'
                              : 'bg-[#F8FAFC] dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full font-bold border shrink-0 ${dddConf.badge}`}
                            >
                              DDD {leaderDdd}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wide shrink-0 ${
                                    isCoordRole
                                      ? 'bg-[#E1261C] text-white'
                                      : 'bg-[#1F2937] dark:bg-neutral-700 text-white'
                                  }`}
                                >
                                  {isCoordRole ? 'Coordenador' : isSupervisorFuncao(leader.funcao) ? 'Supervisor' : 'Líder'}
                                </span>
                                <span className="font-bold text-slate-900 dark:text-white text-xs truncate">
                                  {leader.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 flex-wrap text-[10px] text-[#6B7280] dark:text-neutral-400 mt-0.5">
                                {leader.funcao && <span>{leader.funcao}</span>}
                                {leader.login && (
                                  <span className="font-mono text-[#E1261C] dark:text-red-400">@{leader.login}</span>
                                )}
                                {leader.matricula && <span className="font-mono">Mat: {leader.matricula}</span>}
                                {leader.phone && <span className="font-mono">{leader.phone}</span>}
                                <span className="px-1.5 py-0.2 rounded bg-white dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#3A3A3A] font-semibold">
                                  {teamCount} {teamCount === 1 ? 'integrante' : 'integrantes'}
                                </span>
                                {isFirstAccessPending && (
                                  <span className="px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold">
                                    PIN 1234 (1º acesso)
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {confirmRemoveLeaderId === leader.id && onDeleteLeader ? (
                              <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg px-2 py-1">
                                <span className="text-[10px] font-bold text-[#B81D15] dark:text-red-300 mr-0.5">
                                  Excluir?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteLeader(leader.id);
                                    setConfirmRemoveLeaderId(null);
                                  }}
                                  className="px-2 py-0.5 bg-[#E1261C] hover:bg-[#B81D15] text-white rounded text-[10px] font-bold cursor-pointer transition-colors"
                                >
                                  Sim
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveLeaderId(null)}
                                  className="px-2 py-0.5 bg-white dark:bg-[#262626] text-[#1F2937] dark:text-neutral-200 border border-[#E5E7EB] dark:border-[#3A3A3A] rounded text-[10px] font-semibold hover:bg-[#F4F5F7] cursor-pointer transition-colors"
                                >
                                  Não
                                </button>
                              </div>
                            ) : confirmResetLeaderId === leader.id && onResetLeaderPin ? (
                              <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-2 py-1">
                                <span className="text-[10px] font-bold text-amber-900 dark:text-amber-300 mr-0.5">
                                  PIN 1234?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onResetLeaderPin(leader.id, '1234');
                                    setConfirmResetLeaderId(null);
                                  }}
                                  className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-[10px] font-bold cursor-pointer transition-colors"
                                >
                                  Sim
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmResetLeaderId(null)}
                                  className="px-2 py-0.5 bg-white dark:bg-[#262626] text-[#1F2937] dark:text-neutral-200 border border-[#E5E7EB] dark:border-[#3A3A3A] rounded text-[10px] font-semibold hover:bg-[#F4F5F7] cursor-pointer transition-colors"
                                >
                                  Não
                                </button>
                              </div>
                            ) : (
                              <>
                                {onResetLeaderPin && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmRemoveLeaderId(null);
                                      setConfirmResetLeaderId(leader.id);
                                    }}
                                    className="p-1.5 text-[#6B7280] hover:text-amber-600 rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors cursor-pointer"
                                    title="Resetar senha para 1234"
                                  >
                                    <KeyRound className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {onUpdateLeader && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmRemoveLeaderId(null);
                                      setConfirmResetLeaderId(null);
                                      handleStartEditLeader(leader);
                                    }}
                                    className="p-1.5 text-[#6B7280] hover:text-[#E1261C] rounded-md hover:bg-[#F4F5F7] dark:hover:bg-[#262626] cursor-pointer"
                                    title="Editar responsável"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {onDeleteLeader && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmResetLeaderId(null);
                                      setConfirmRemoveLeaderId(leader.id);
                                    }}
                                    className="p-1.5 text-[#6B7280] hover:text-[#E1261C] rounded-md hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                    title="Remover responsável"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}

                  <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#2E2E2E] px-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-400">
                      Integrantes Cadastrados nas Equipes ({filteredTechs.length})
                    </span>
                  </div>
                </div>
              )}

              {filteredTechs.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#6B7280] border-2 border-dashed border-[#E5E7EB] dark:border-[#2E2E2E] rounded-xl">
                  Nenhum colaborador encontrado para este filtro.
                </div>
              ) : (
                filteredTechs.map(tech => {
                  const isEditing = editingId === tech.id;
                  const dddConf = getDddInfo(tech.ddd);

                  if (isEditing) {
                    return (
                      <div
                        key={tech.id}
                        className="p-3 bg-red-50/60 dark:bg-[#E1261C]/15 border border-red-200 dark:border-[#E1261C]/40 rounded-xl flex flex-col sm:flex-row items-center gap-2"
                      >
                        <input
                          type="text"
                          value={editName}
                          onChange={e => setEditName(e.target.value)}
                          placeholder="Nome completo"
                          className="flex-1 w-full text-xs bg-white dark:bg-[#1E1E1E] border border-[#E5E7EB] dark:border-[#2E2E2E] rounded px-2 py-1.5 font-semibold"
                        />
                        <select
                          value={editFuncao}
                          onChange={e => setEditFuncao(e.target.value)}
                          className="w-full sm:w-36 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5"
                        >
                          {!ALL_FUNCAO_PRESETS.some(p => p.toLowerCase() === editFuncao.trim().toLowerCase()) && editFuncao && (
                            <option value={editFuncao}>{editFuncao}</option>
                          )}
                          {ALL_FUNCAO_PRESETS.map(preset => (
                            <option key={preset} value={preset}>
                              {preset}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={11}
                          max={99}
                          value={editDDD}
                          onChange={e => setEditDDD(Number(e.target.value) as DDDNumber)}
                          className="w-20 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5"
                        />
                        <input
                          type="text"
                          value={editPhone}
                          onChange={e => setEditPhone(e.target.value)}
                          placeholder="Telefone"
                          className="w-full sm:w-32 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5"
                        />
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleSaveEdit(tech.id)}
                            className="p-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 cursor-pointer"
                            title="Salvar"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="p-1.5 bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-400 cursor-pointer"
                            title="Cancelar"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={tech.id}
                      className="p-3 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xs flex items-center justify-between gap-3 hover:border-slate-300"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border shrink-0 ${dddConf.badge}`}>
                          DDD {tech.ddd}
                        </span>
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-800 dark:text-slate-100 text-xs block truncate">
                            {tech.name}
                          </span>
                          <div className="flex items-center gap-2 flex-wrap text-[10px] text-[#6B7280] dark:text-neutral-400">
                            {tech.funcao && <span>{tech.funcao}</span>}
                            {tech.login && <span className="font-mono text-[#E1261C] dark:text-red-400">@{tech.login}</span>}
                            {tech.matricula && <span className="font-mono">Mat: {tech.matricula}</span>}
                            {tech.phone && <span className="font-mono">{tech.phone}</span>}
                            {!defaultTargetLeaderId && tech.leaderId && (
                              <span className="px-1.5 py-0.2 rounded bg-[#F4F5F7] dark:bg-[#262626] font-semibold">
                                Líder: {leaders.find(l => l.id === tech.leaderId)?.name || tech.leaderLogin || tech.leaderId}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {confirmRemoveId === tech.id ? (
                          <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg px-2 py-1">
                            <span className="text-[10px] font-bold text-[#B81D15] dark:text-red-300 mr-0.5">
                              Excluir?
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveTech(tech.id)}
                              className="px-2 py-0.5 bg-[#E1261C] hover:bg-[#B81D15] text-white rounded text-[10px] font-bold cursor-pointer transition-colors"
                              title="Confirmar exclusão"
                            >
                              Sim
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="px-2 py-0.5 bg-white dark:bg-[#262626] text-[#1F2937] dark:text-neutral-200 border border-[#E5E7EB] dark:border-[#3A3A3A] rounded text-[10px] font-semibold hover:bg-[#F4F5F7] cursor-pointer transition-colors"
                              title="Cancelar exclusão"
                            >
                              Não
                            </button>
                          </div>
                        ) : confirmResetPinId === tech.id && onResetUserPin ? (
                          <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-2 py-1">
                            <span className="text-[10px] font-bold text-amber-900 dark:text-amber-300 mr-0.5">
                              PIN 1234?
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onResetUserPin(tech.id);
                                setConfirmResetPinId(null);
                              }}
                              className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-[10px] font-bold cursor-pointer transition-colors"
                            >
                              Sim
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmResetPinId(null)}
                              className="px-2 py-0.5 bg-white dark:bg-[#262626] text-[#1F2937] dark:text-neutral-200 border border-[#E5E7EB] dark:border-[#3A3A3A] rounded text-[10px] font-semibold hover:bg-[#F4F5F7] cursor-pointer transition-colors"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <>
                            {onResetUserPin && (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmRemoveId(null);
                                  setConfirmResetPinId(tech.id);
                                }}
                                className="p-1.5 text-[#6B7280] hover:text-amber-600 rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors cursor-pointer"
                                title="Resetar senha para 1234"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmRemoveId(null);
                                setConfirmResetPinId(null);
                                handleStartEdit(tech);
                              }}
                              className="p-1.5 text-[#6B7280] hover:text-[#E1261C] rounded-md hover:bg-[#F4F5F7] dark:hover:bg-[#262626] cursor-pointer"
                              title="Editar"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmResetPinId(null);
                                setConfirmRemoveId(tech.id);
                              }}
                              className="p-1.5 text-[#6B7280] hover:text-[#E1261C] rounded-md hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                              title="Remover"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[#E5E7EB] dark:border-[#2E2E2E] bg-[#F4F5F7] dark:bg-[#1A1A1A] flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-[#1F2937] hover:bg-black text-white font-medium rounded-lg text-xs cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
