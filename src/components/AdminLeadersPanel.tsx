import React, { useState } from 'react';
import { AppUser } from '../types';
import { isCoordinatorUser, isSupervisorUser } from '../data/defaultLeaders';
import { extractDddAndPhone } from '../utils/csvTeamParser';
import {
  Shield,
  UserPlus,
  Users,
  KeyRound,
  Edit3,
  Trash2,
  Check,
  X,
  Eye,
  EyeOff,
  Lock,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Power,
  Upload,
  ExternalLink,
  Phone
} from 'lucide-react';

interface AdminLeadersPanelProps {
  adminUser: AppUser;
  leaders: AppUser[];
  leaderTeamStatusMap: Record<string, boolean>;
  leaderTeamCountMap?: Record<string, number>;
  onCreateLeader: (payload: {
    name: string;
    funcao?: string;
    login: string;
    matricula: string;
    phone: string;
    initialPin: string;
  }) => { ok: boolean; error?: string };
  onUpdateLeader: (
    leaderId: string,
    payload: { name: string; funcao?: string; login: string; matricula?: string; phone?: string }
  ) => { ok: boolean; error?: string };
  onResetLeaderPin: (leaderId: string, newInitialPin: string) => void;
  onToggleLeaderActive: (leaderId: string) => void;
  onDeleteLeader: (leaderId: string) => void;
  onOpenImportCsvForLeader?: (leader: AppUser) => void;
  onSelectLeaderInPanel?: (leaderId: string) => void;
  darkMode: boolean;
}

export const AdminLeadersPanel: React.FC<AdminLeadersPanelProps> = ({
  adminUser,
  leaders,
  leaderTeamStatusMap,
  leaderTeamCountMap = {},
  onCreateLeader,
  onUpdateLeader,
  onResetLeaderPin,
  onToggleLeaderActive,
  onDeleteLeader,
  onOpenImportCsvForLeader,
  onSelectLeaderInPanel,
  darkMode
}) => {
  const [name, setName] = useState('');
  const [funcao, setFuncao] = useState('SUP TECNICO II');
  const [login, setLogin] = useState('');
  const [loginEditedManually, setLoginEditedManually] = useState(false);
  const [matricula, setMatricula] = useState('');
  const [phone, setPhone] = useState('');
  const [initialPin, setInitialPin] = useState('1234');
  const [showCreatePin, setShowCreatePin] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editFuncao, setEditFuncao] = useState('');
  const [editLogin, setEditLogin] = useState('');
  const [editMatricula, setEditMatricula] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editError, setEditError] = useState('');

  // Inline delete confirmation state
  const [confirmDeleteLeaderId, setConfirmDeleteLeaderId] = useState<string | null>(null);

  // Inline reset password state
  const [resettingLeader, setResettingLeader] = useState<AppUser | null>(null);
  const [resetPinValue, setResetPinValue] = useState('1234');
  const [showResetPin, setShowResetPin] = useState(false);
  const [resetError, setResetError] = useState('');

  // Filter by level
  const [levelFilter, setLevelFilter] = useState<'all' | 'coord' | 'sup'>('all');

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

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    const cleanName = name.trim().toUpperCase();
    const cleanFuncao = funcao.trim().toUpperCase();
    const cleanLogin = login.trim().toLowerCase().replace(/\s+/g, '.');
    const cleanMatricula = matricula.trim();
    const cleanPhoneRaw = phone.trim();
    const cleanPin = initialPin.trim();

    if (!cleanName) {
      setFormError('Informe o nome completo do Líder.');
      return;
    }
    if (!cleanFuncao) {
      setFormError('Informe a função/cargo do Líder (ex: COORD TECNICO II ou SUP TECNICO II).');
      return;
    }
    if (!cleanMatricula) {
      setFormError('Informe o número da matrícula do Líder.');
      return;
    }
    const phoneParsed = extractDddAndPhone(cleanPhoneRaw);
    if (!phoneParsed.valid) {
      setFormError('Informe um telefone válido com DDD (ex: (13) 99123-4567).');
      return;
    }
    if (!cleanLogin || cleanLogin.length < 3) {
      setFormError('Informe um login válido (mínimo 3 caracteres).');
      return;
    }
    if (cleanPin.length < 4) {
      setFormError('A senha padrão inicial deve ter no mínimo 4 caracteres.');
      return;
    }

    const res = onCreateLeader({
      name: cleanName,
      funcao: cleanFuncao,
      login: cleanLogin,
      matricula: cleanMatricula,
      phone: phoneParsed.formatted,
      initialPin: cleanPin
    });
    if (!res.ok) {
      setFormError(res.error || 'Não foi possível cadastrar o Líder.');
      return;
    }

    setName('');
    setFuncao('SUP TECNICO II');
    setLogin('');
    setLoginEditedManually(false);
    setMatricula('');
    setPhone('');
    setInitialPin('1234');
    setFormSuccess(
      `Líder "${cleanName}" cadastrado! Ele já aparece no Acesso Liderança / Admin (Login: "${cleanLogin}" ou Matrícula: "${cleanMatricula}", PIN inicial: "${cleanPin}").`
    );
  };

  const startEdit = (leader: AppUser) => {
    setConfirmDeleteLeaderId(null);
    setEditingId(leader.id);
    setEditName(leader.name);
    setEditFuncao(leader.funcao || '');
    setEditLogin(leader.login || '');
    setEditMatricula(leader.matricula || '');
    setEditPhone(leader.phone || '');
    setEditError('');
  };

  const handleSaveEdit = (leaderId: string) => {
    setEditError('');
    let formattedPhone = editPhone.trim();
    if (formattedPhone) {
      const parsed = extractDddAndPhone(formattedPhone);
      if (!parsed.valid) {
        setEditError('Telefone inválido. Informe DDD + número (ex: (13) 99123-4567).');
        return;
      }
      formattedPhone = parsed.formatted;
    }
    const res = onUpdateLeader(leaderId, {
      name: editName.trim().toUpperCase(),
      funcao: editFuncao.trim().toUpperCase() || 'LÍDER',
      login: editLogin.trim().toLowerCase().replace(/\s+/g, '.'),
      matricula: editMatricula.trim(),
      phone: formattedPhone
    });
    if (!res.ok) {
      setEditError(res.error || 'Erro ao atualizar Líder.');
      return;
    }
    setEditingId(null);
  };

  const handleConfirmResetPin = (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    if (!resettingLeader) return;
    const cleanPin = resetPinValue.trim();
    if (cleanPin.length < 4) {
      setResetError('A nova senha padrão inicial deve ter no mínimo 4 caracteres.');
      return;
    }
    onResetLeaderPin(resettingLeader.id, cleanPin);
    setResettingLeader(null);
    setResetPinValue('1234');
  };

  const filteredLeaders = [...leaders]
    .filter(l => {
      if (l.id === 'admin' || l.role === 'admin') return false;
      if (levelFilter === 'coord') return isCoordinatorUser(l);
      if (levelFilter === 'sup') return isSupervisorUser(l);
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return (
    <div className="space-y-6">
      {/* Master Admin Banner + Protected Admin Account Badge */}
      <div
        className={`p-6 rounded-2xl border shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          darkMode
            ? 'bg-[#1E1E1E] border-[#E1261C]/40 text-white'
            : 'bg-white border-[#E5E7EB] text-[#1F2937]'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#E1261C] text-white flex items-center justify-center shadow-md shadow-[#E1261C]/20 shrink-0">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-black tracking-tight">
                Administração Mestre — Coordenadores, Supervisores &amp; Equipes
              </h2>
              <span className="px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-[#E1261C] text-white">
                Acesso Total ADM
              </span>
            </div>
            <p className={`text-xs sm:text-sm mt-1 max-w-2xl ${darkMode ? 'text-neutral-300' : 'text-[#6B7280]'}`}>
              Gerencie Coordenadores (<strong>COORD</strong>) e Supervisores (<strong>SUP</strong>), importe ou atualize planilhas <strong>.CSV</strong> para qualquer equipe, resete o PIN de líderes para <strong>1234</strong> e visualize/edite qualquer escala no Painel Operacional.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap shrink-0">
          {/* Protected Admin Profile Card — NEVER displays or exposes Admin password */}
          <div
            className={`px-4 py-2.5 rounded-xl border ${
              darkMode ? 'bg-[#262626] border-[#2E2E2E]' : 'bg-[#F4F5F7] border-[#E5E7EB]'
            }`}
          >
            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#E1261C] dark:text-red-400">
              <Lock className="w-3 h-3" />
              <span>Conta Mestre Protegida</span>
            </div>
            <div className="text-xs font-black mt-0.5">{adminUser.name}</div>
            <div className="text-[11px] text-[#6B7280] dark:text-neutral-400 font-mono mt-0.5">
              Senha fixa: <span className="tracking-widest font-bold select-none">••••••••••</span>
            </div>
          </div>

          <div
            className={`px-4 py-2.5 rounded-xl border text-center tabular-nums ${
              darkMode ? 'bg-[#262626] border-[#2E2E2E]' : 'bg-[#F4F5F7] border-[#E5E7EB]'
            }`}
          >
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
              Líderes Ativos
            </span>
            <span className="text-2xl font-black text-[#E1261C] dark:text-red-400">
              {leaders.filter(l => l.id !== 'admin' && l.active !== false).length}
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-column Layout: Create Leader Form + Registered Leaders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Register New Leader */}
        <div
          className={`lg:col-span-4 p-6 rounded-2xl border shadow-sm h-fit ${
            darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-neutral-100' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
          }`}
        >
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-[#E5E7EB] dark:border-[#2E2E2E]">
            <UserPlus className="w-5 h-5 text-[#E1261C]" />
            <h3 className="font-extrabold text-base">Cadastrar Coordenador / Supervisor</h3>
          </div>

          <form onSubmit={handleCreateSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-300 mb-1.5">
                Nome Completo do Líder
              </label>
              <input
                type="text"
                value={name}
                onChange={e => {
                  const val = e.target.value;
                  setName(val);
                  if (!loginEditedManually) {
                    setLogin(suggestLoginFromName(val));
                  }
                  setFormError('');
                }}
                placeholder="Ex: MARCOS ANTONIO SILVA"
                className={`w-full text-xs font-semibold rounded-xl px-3.5 py-2.5 border focus:outline-none focus:ring-2 focus:ring-[#E1261C] ${
                  darkMode
                    ? 'bg-[#262626] border-[#2E2E2E] text-white placeholder-neutral-500'
                    : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937] placeholder-[#6B7280]'
                }`}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-300 mb-1.5">
                Cargo / Função (COORD ou SUP)
              </label>
              <div className="flex flex-wrap gap-1 mb-1.5">
                {['Coordenador', 'Supervisor', 'COORD TECNICO II', 'COORD TECNICO I', 'SUP TECNICO II', 'SUP TECNICO EMPREITEIRA'].map(preset => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setFuncao(preset);
                      setFormError('');
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                      funcao.trim().toUpperCase() === preset.toUpperCase()
                        ? 'bg-[#E1261C] text-white border-[#E1261C]'
                        : darkMode
                        ? 'bg-[#262626] text-neutral-300 border-[#3A3A3A] hover:border-[#E1261C]/50'
                        : 'bg-[#F4F5F7] text-[#1F2937] border-[#E5E7EB] hover:border-[#E1261C]/50'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={funcao}
                onChange={e => {
                  setFuncao(e.target.value);
                  setFormError('');
                }}
                placeholder="Ex: Coordenador ou Supervisor"
                className={`w-full text-xs font-semibold rounded-xl px-3.5 py-2.5 border focus:outline-none focus:ring-2 focus:ring-[#E1261C] ${
                  darkMode
                    ? 'bg-[#262626] border-[#2E2E2E] text-white placeholder-neutral-500'
                    : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937] placeholder-[#6B7280]'
                }`}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-300 mb-1.5">
                  Matrícula
                </label>
                <input
                  type="text"
                  value={matricula}
                  onChange={e => {
                    setMatricula(e.target.value);
                    setFormError('');
                  }}
                  placeholder="Ex: 102030"
                  className={`w-full text-xs font-semibold rounded-xl px-3.5 py-2.5 border focus:outline-none focus:ring-2 focus:ring-[#E1261C] ${
                    darkMode
                      ? 'bg-[#262626] border-[#2E2E2E] text-white placeholder-neutral-500'
                      : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937] placeholder-[#6B7280]'
                  }`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-300 mb-1.5">
                  Telefone com DDD
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={e => {
                    setPhone(e.target.value);
                    setFormError('');
                  }}
                  placeholder="Ex: (13) 99123-4567"
                  className={`w-full text-xs font-semibold rounded-xl px-3.5 py-2.5 border focus:outline-none focus:ring-2 focus:ring-[#E1261C] ${
                    darkMode
                      ? 'bg-[#262626] border-[#2E2E2E] text-white placeholder-neutral-500'
                      : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937] placeholder-[#6B7280]'
                  }`}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-300 mb-1.5">
                Login de Acesso
              </label>
              <input
                type="text"
                value={login}
                onChange={e => {
                  setLogin(e.target.value);
                  setLoginEditedManually(true);
                  setFormError('');
                }}
                placeholder="Ex: marcos.silva"
                className={`w-full text-xs font-semibold rounded-xl px-3.5 py-2.5 border focus:outline-none focus:ring-2 focus:ring-[#E1261C] ${
                  darkMode
                    ? 'bg-[#262626] border-[#2E2E2E] text-white placeholder-neutral-500'
                    : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937] placeholder-[#6B7280]'
                }`}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B7280] dark:text-neutral-300 mb-1.5">
                PIN Padrão Inicial
              </label>
              <div className="relative">
                <input
                  type={showCreatePin ? 'text' : 'password'}
                  value={initialPin}
                  onChange={e => {
                    setInitialPin(e.target.value);
                    setFormError('');
                  }}
                  placeholder="Padrão: 1234"
                  className={`w-full text-xs font-bold rounded-xl px-3.5 py-2.5 pr-10 border focus:outline-none focus:ring-2 focus:ring-[#E1261C] ${
                    darkMode
                      ? 'bg-[#262626] border-[#2E2E2E] text-white placeholder-neutral-500'
                      : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937] placeholder-[#6B7280]'
                  }`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePin(prev => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#1F2937] p-1 cursor-pointer"
                >
                  {showCreatePin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <span className="text-[10px] text-[#6B7280] dark:text-neutral-400 mt-1 block">
                No 1º login (com Login ou Matrícula + PIN 1234), o Líder trocará a senha e vinculará sua equipe.
              </span>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-semibold">
                {formError}
              </div>
            )}

            {formSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                {formSuccess}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 bg-[#E1261C] hover:bg-[#B81D15] text-white font-bold rounded-xl text-xs shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Cadastrar Líder</span>
            </button>
          </form>
        </div>

        {/* Right: Leaders List */}
        <div
          className={`lg:col-span-8 p-6 rounded-2xl border shadow-sm ${
            darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-neutral-100' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#E5E7EB] dark:border-[#2E2E2E]">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[#E1261C]" />
              <h3 className="font-extrabold text-base">
                Coordenadores &amp; Supervisores ({filteredLeaders.length})
              </h3>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLevelFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  levelFilter === 'all'
                    ? 'bg-[#E1261C] text-white'
                    : darkMode
                    ? 'bg-[#262626] text-neutral-300'
                    : 'bg-[#F4F5F7] text-[#6B7280]'
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setLevelFilter('coord')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  levelFilter === 'coord'
                    ? 'bg-[#1F2937] dark:bg-[#E1261C] text-white'
                    : darkMode
                    ? 'bg-[#262626] text-neutral-300'
                    : 'bg-[#F4F5F7] text-[#6B7280]'
                }`}
              >
                Coordenadores
              </button>
              <button
                type="button"
                onClick={() => setLevelFilter('sup')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  levelFilter === 'sup'
                    ? 'bg-emerald-700 text-white'
                    : darkMode
                    ? 'bg-[#262626] text-neutral-300'
                    : 'bg-[#F4F5F7] text-[#6B7280]'
                }`}
              >
                Supervisores
              </button>
            </div>
          </div>

          {filteredLeaders.length === 0 ? (
            <div className="p-10 text-center border-2 border-dashed rounded-xl border-[#E5E7EB] dark:border-[#2E2E2E] text-[#6B7280]">
              <Users className="w-12 h-12 mx-auto mb-2 opacity-40" />
              <p className="text-sm font-bold text-[#1F2937] dark:text-neutral-300">
                {leaders.filter(l => l.id !== 'admin' && l.role !== 'admin').length === 0
                  ? 'Nenhum Líder cadastrado ainda'
                  : 'Nenhum Líder encontrado para este filtro'}
              </p>
              <p className="text-xs mt-1">
                Utilize o formulário ao lado para cadastrar Coordenadores e Supervisores.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLeaders.map(leader => {
                const isEditing = editingId === leader.id;
                const isFirstAccess = leader.primeiro_acesso ?? leader.isFirstLogin ?? true;
                const teamCount = leaderTeamCountMap[leader.id] || 0;
                const hasTeam = !!leaderTeamStatusMap[leader.id] || !!leader.hasImportedTeam || teamCount > 0;
                const isActive = leader.active !== false;
                const isCoord = isCoordinatorUser(leader);

                if (isEditing) {
                  return (
                    <div
                      key={leader.id}
                      className={`p-4 rounded-xl border space-y-3 ${
                        darkMode ? 'bg-[#262626] border-[#E1261C]/40' : 'bg-red-50/40 border-red-200'
                      }`}
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        <div className="lg:col-span-2">
                          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Nome</label>
                          <input
                            type="text"
                            value={editName}
                            onChange={e => setEditName(e.target.value)}
                            className={`w-full text-xs font-semibold rounded-lg px-3 py-2 border ${
                              darkMode ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                            }`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Cargo / Função</label>
                          <input
                            type="text"
                            value={editFuncao}
                            onChange={e => setEditFuncao(e.target.value)}
                            className={`w-full text-xs font-semibold rounded-lg px-3 py-2 border ${
                              darkMode ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                            }`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Login</label>
                          <input
                            type="text"
                            value={editLogin}
                            onChange={e => setEditLogin(e.target.value)}
                            className={`w-full text-xs font-semibold rounded-lg px-3 py-2 border ${
                              darkMode ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                            }`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Matrícula</label>
                          <input
                            type="text"
                            value={editMatricula}
                            onChange={e => setEditMatricula(e.target.value)}
                            className={`w-full text-xs font-semibold rounded-lg px-3 py-2 border ${
                              darkMode ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                            }`}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Telefone com DDD</label>
                          <input
                            type="text"
                            value={editPhone}
                            onChange={e => setEditPhone(e.target.value)}
                            placeholder="(13) 99123-4567"
                            className={`w-full text-xs font-semibold rounded-lg px-3 py-2 border ${
                              darkMode ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                            }`}
                          />
                        </div>
                      </div>
                      {editError && <p className="text-xs font-semibold text-rose-600">{editError}</p>}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(leader.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Salvar Alterações</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={leader.id}
                    className={`p-4 rounded-xl border flex flex-col xl:flex-row xl:items-center justify-between gap-3 transition-colors ${
                      !isActive
                        ? darkMode
                          ? 'bg-[#1A1A1A] border-[#2E2E2E] opacity-60'
                          : 'bg-[#F4F5F7] border-[#E5E7EB] opacity-65'
                        : darkMode
                        ? 'bg-[#262626] border-[#2E2E2E] hover:border-[#E1261C]/50'
                        : 'bg-[#F4F5F7]/70 border-[#E5E7EB] hover:border-[#E1261C]/40'
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-sm truncate">{leader.name}</span>
                        {leader.funcao && (
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-md font-bold border ${
                              isCoord
                                ? 'bg-[#1F2937] text-white border-[#1F2937] dark:bg-[#E1261C]/20 dark:text-red-300 dark:border-[#E1261C]/40'
                                : 'bg-red-50 text-[#B81D15] border-red-200 dark:bg-[#2E2E2E] dark:text-neutral-200 dark:border-[#3A3A3A]'
                            }`}
                          >
                            {leader.funcao}
                          </span>
                        )}
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-md font-bold border ${
                            isActive
                              ? 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC] dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-red-50 text-[#B81D15] border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900'
                          }`}
                        >
                          {isActive ? 'Ativo' : 'Desativado'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <span
                          className={`font-mono px-2 py-0.5 rounded-md border ${
                            darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-red-300' : 'bg-white border-[#E5E7EB] text-[#B81D15]'
                          }`}
                        >
                          Login: <strong>{leader.login}</strong>
                        </span>

                        {leader.matricula && (
                          <span
                            className={`font-mono px-2 py-0.5 rounded-md border ${
                              darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-neutral-200' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
                            }`}
                          >
                            Mat: <strong>{leader.matricula}</strong>
                          </span>
                        )}

                        {leader.phone && (
                          <span
                            className={`inline-flex items-center gap-1 font-mono px-2 py-0.5 rounded-md border ${
                              darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-neutral-300' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
                            }`}
                          >
                            <Phone className="w-3 h-3 text-[#E1261C]" />
                            {leader.phone}
                          </span>
                        )}

                        {isFirstAccess ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#FEF3C7] text-[#92400E] border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                            <Clock className="w-3 h-3" />
                            1º Acesso Pendente (PIN 1234)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#DCFCE7] text-[#166534] border border-[#86EFAC] dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                            <ShieldCheck className="w-3 h-3" />
                            Senha Pessoal Ativa
                          </span>
                        )}

                        {hasTeam ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-white dark:bg-[#1E1E1E] text-[#1F2937] dark:text-neutral-200 border border-[#E5E7EB] dark:border-[#2E2E2E] tabular-nums">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            {isCoord ? `${teamCount} Supervisor(es) no CSV` : `${teamCount} Colaborador(es) no CSV`}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#F4F5F7] text-[#6B7280] border border-[#E5E7EB] dark:bg-[#1E1E1E] dark:text-neutral-400 dark:border-[#2E2E2E]">
                            Sem CSV Importado
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      {onSelectLeaderInPanel && (
                        <button
                          type="button"
                          onClick={() => onSelectLeaderInPanel(leader.id)}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1 transition-colors cursor-pointer ${
                            darkMode
                              ? 'bg-[#E1261C]/20 border-[#E1261C]/40 text-red-300 hover:bg-[#E1261C]/30'
                              : 'bg-red-50 border-red-200 text-[#B81D15] hover:bg-red-100'
                          }`}
                          title="Visualizar e editar escala/equipe no Painel Operacional"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Painel</span>
                        </button>
                      )}

                      {onOpenImportCsvForLeader && (
                        <button
                          type="button"
                          onClick={() => onOpenImportCsvForLeader(leader)}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1 transition-colors cursor-pointer ${
                            darkMode
                              ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300 hover:bg-emerald-900/60'
                              : 'bg-[#DCFCE7] border-[#86EFAC] text-[#166534] hover:bg-emerald-200/70'
                          }`}
                          title={isCoord ? 'Importar/atualizar CSV de Supervisores deste Coordenador' : 'Importar/atualizar CSV de colaboradores deste Supervisor'}
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>CSV</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setResettingLeader(leader);
                          setResetPinValue('1234');
                          setResetError('');
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1 transition-colors cursor-pointer ${
                          darkMode
                            ? 'bg-amber-950/40 border-amber-800 text-amber-300 hover:bg-amber-900/60'
                            : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                        }`}
                        title="Resetar PIN para 1234 (ou definir novo PIN inicial)"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Resetar PIN</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => startEdit(leader)}
                        className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                          darkMode
                            ? 'border-slate-700 text-slate-300 hover:bg-slate-700'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                        title="Editar Nome, Cargo e Login"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleLeaderActive(leader.id)}
                        className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                          isActive
                            ? darkMode
                              ? 'border-slate-700 text-emerald-400 hover:bg-slate-700'
                              : 'border-slate-200 text-emerald-600 hover:bg-emerald-50'
                            : darkMode
                            ? 'border-slate-700 text-slate-400 hover:bg-slate-700'
                            : 'border-slate-200 text-slate-500 hover:bg-slate-100'
                        }`}
                        title={isActive ? 'Desativar acesso' : 'Reativar acesso'}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>

                      {confirmDeleteLeaderId === leader.id ? (
                        <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-xl px-2.5 py-1">
                          <span className="text-[11px] font-bold text-[#B81D15] dark:text-red-300 mr-1">
                            Excluir?
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteLeader(leader.id);
                              setConfirmDeleteLeaderId(null);
                            }}
                            className="px-2 py-0.5 bg-[#E1261C] hover:bg-[#B81D15] text-white rounded-md text-[11px] font-bold cursor-pointer transition-colors"
                          >
                            Sim
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLeaderId(null)}
                            className="px-2 py-0.5 bg-white dark:bg-[#262626] text-[#1F2937] dark:text-neutral-200 border border-[#E5E7EB] dark:border-[#3A3A3A] rounded-md text-[11px] font-semibold hover:bg-[#F4F5F7] cursor-pointer transition-colors"
                          >
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteLeaderId(leader.id)}
                          className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                            darkMode
                              ? 'border-rose-900/60 text-rose-400 hover:bg-rose-950/60'
                              : 'border-rose-200 text-rose-600 hover:bg-rose-50'
                          }`}
                          title="Excluir Líder"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal for Resetting Leader PIN (default 1234) */}
      {resettingLeader && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
              darkMode ? 'bg-[#1E1E1E] border-[#2E2E2E] text-white' : 'bg-white border-[#E5E7EB] text-[#1F2937]'
            }`}
          >
            <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#2E2E2E] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-500" />
                <h4 className="font-extrabold text-sm">Resetar PIN do Líder</h4>
              </div>
              <button
                type="button"
                onClick={() => setResettingLeader(null)}
                className="p-1 text-[#6B7280] hover:text-[#1F2937] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmResetPin} className="p-5 space-y-4">
              <p className="text-xs text-[#6B7280] dark:text-neutral-300">
                Redefina o PIN de acesso de <strong>{resettingLeader.name}</strong> (login:{' '}
                <code className="font-mono">{resettingLeader.login}</code>) de volta para <strong>1234</strong> ou informe outro PIN inicial. O líder deverá cadastrar uma nova senha pessoal no próximo acesso.
              </p>

              <div className="relative">
                <input
                  type={showResetPin ? 'text' : 'password'}
                  value={resetPinValue}
                  onChange={e => {
                    setResetPinValue(e.target.value);
                    setResetError('');
                  }}
                  placeholder="PIN inicial (padrão: 1234)"
                  className={`w-full text-xs font-bold rounded-xl px-3.5 py-2.5 pr-10 border focus:outline-none focus:ring-2 focus:ring-[#E1261C] ${
                    darkMode ? 'bg-[#262626] border-[#2E2E2E] text-white' : 'bg-[#F4F5F7] border-[#E5E7EB] text-[#1F2937]'
                  }`}
                  autoFocus
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowResetPin(prev => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] p-1 cursor-pointer"
                >
                  {showResetPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {resetError && <p className="text-xs font-semibold text-[#E1261C]">{resetError}</p>}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResettingLeader(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#F4F5F7] dark:bg-[#262626] text-[#1F2937] dark:text-neutral-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#E1261C] hover:bg-[#B81D15] text-white cursor-pointer"
                >
                  Confirmar Reset (PIN {resetPinValue || '1234'})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
