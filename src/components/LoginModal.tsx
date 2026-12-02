import React, { useMemo, useState } from 'react';
import { AppUser } from '../types';
import { DEFAULT_MANAGEMENT_ORDER, isLeadershipFuncao } from '../data/defaultLeaders';
import {
  Lock,
  User,
  KeyRound,
  ShieldAlert,
  CheckCircle2,
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
  Users
} from 'lucide-react';

interface LoginModalProps {
  isOpen: boolean;
  users: AppUser[];
  onLogin: (user: AppUser) => void;
  onUpdateUserPin: (userId: string, newPin: string) => void;
  cloudTablesMissing?: boolean;
}

type AccessMode = 'management' | 'collaborator';

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  users,
  onLogin,
  onUpdateUserPin,
  cloudTablesMissing = false
}) => {
  const [accessMode, setAccessMode] = useState<AccessMode>('management');
  const [useManagementCredentialInput, setUseManagementCredentialInput] = useState<boolean>(false);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [loginInput, setLoginInput] = useState<string>('');
  const [enteredPin, setEnteredPin] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [showPin, setShowPin] = useState<boolean>(false);

  // First Login Password Setup State (for collaborators/technicians; leaders use LeaderOnboardingGate)
  const [isChangingPassword, setIsChangingPassword] = useState<boolean>(false);
  const [newPin, setNewPin] = useState<string>('');
  const [confirmPin, setConfirmPin] = useState<string>('');
  const [changeError, setChangeError] = useState<string>('');
  const [pendingUser, setPendingUser] = useState<AppUser | null>(null);

  // Ordered list of Admin + Admin-registered Leaders for the dropdown
  const managementUsers = useMemo(() => {
    const orderIndex = new Map<string, number>(
      DEFAULT_MANAGEMENT_ORDER.map((id, idx) => [id, idx])
    );

    return users
      .filter(u => (u.role === 'admin' || u.role === 'leader') && u.active !== false)
      .sort((a, b) => {
        const idxA = orderIndex.get(a.id);
        const idxB = orderIndex.get(b.id);
        if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
        if (idxA !== undefined) return -1;
        if (idxB !== undefined) return 1;
        return a.name.localeCompare(b.name, 'pt-BR');
      });
  }, [users]);

  if (!isOpen) return null;

  const formatUserOptionLabel = (u: AppUser): string => {
    const roleLabel = u.funcao || (u.role === 'admin' ? 'ADMIN' : 'LÍDER');
    const matLabel = u.matricula ? ` (Mat: ${u.matricula})` : '';
    return `${u.name} - ${roleLabel}${matLabel}`;
  };

  const normalizeCredential = (val?: string | null): string =>
    (val || '')
      .trim()
      .replace(/^@+/, '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '');

  const extractTechIdCredential = (id: string): string => {
    if (!id.startsWith('tech__')) return '';
    const parts = id.split('__');
    return parts.length >= 3 ? parts.slice(2).join('__') : '';
  };

  const matchesUserCredential = (u: AppUser, rawInput: string): boolean => {
    const strippedRaw = rawInput.trim().replace(/^@+/, '').toLowerCase();
    const normalizedLogin = strippedRaw.replace(/\s+/g, '.');
    const normCred = normalizeCredential(rawInput);
    const rawNoZeros = normCred.replace(/^0+/, '');
    if (!normCred) return false;

    const uLogin = (u.login || '').trim().replace(/^@+/, '').toLowerCase();
    const uLoginNorm = normalizeCredential(u.login);
    const uMatNorm = normalizeCredential(u.matricula);
    const uMatNoZeros = uMatNorm.replace(/^0+/, '');
    const idCredNorm = normalizeCredential(extractTechIdCredential(u.id));
    const idCredNoZeros = idCredNorm.replace(/^0+/, '');

    return Boolean(
      uLogin === strippedRaw ||
        uLogin === normalizedLogin ||
        (uLoginNorm && uLoginNorm === normCred) ||
        (uMatNorm && (uMatNorm === normCred || (rawNoZeros && uMatNoZeros === rawNoZeros))) ||
        (idCredNorm && (idCredNorm === normCred || (rawNoZeros && idCredNoZeros === rawNoZeros))) ||
        u.id.toLowerCase() === strippedRaw ||
        u.id.toLowerCase() === normalizedLogin
    );
  };

  const handleModeSwitch = (mode: AccessMode) => {
    setAccessMode(mode);
    setErrorMsg('');
    setEnteredPin('');
    setSelectedUserId('');
    setLoginInput('');
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    let matchedUser: AppUser | undefined;

    if (accessMode === 'management') {
      if (useManagementCredentialInput) {
        const rawCred = loginInput.trim().replace(/^@+/, '').toLowerCase();
        if (!rawCred) {
          setErrorMsg('Informe seu Login ou número da Matrícula.');
          return;
        }

        const candidates = users.filter(
          u => (u.role === 'admin' || u.role === 'leader') && matchesUserCredential(u, loginInput)
        );

        if (candidates.length === 0) {
          const isTechInstead = users.some(
            u => u.role === 'technician' && !isLeadershipFuncao(u.funcao) && matchesUserCredential(u, loginInput)
          );
          if (isTechInstead) {
            setErrorMsg('Este login/matrícula pertence a um Colaborador. Alterne para a aba "Acesso Colaborador" acima.');
            return;
          }
          setErrorMsg(
            cloudTablesMissing
              ? 'Tabelas _regional_spi não encontradas no Supabase. Entre como Administrador neste navegador para inicializar a nuvem.'
              : 'Login ou Matrícula não encontrado. Solicite o cadastro ao Administrador.'
          );
          return;
        }

        matchedUser = candidates.find(u => u.pin === enteredPin) || candidates[0];
      } else {
        if (!selectedUserId) {
          setErrorMsg('Selecione seu nome na lista de usuários.');
          return;
        }

        matchedUser = users.find(u => u.id === selectedUserId);
        if (!matchedUser) {
          setErrorMsg('Usuário selecionado não encontrado.');
          return;
        }
      }
    } else {
      const cleanedInput = loginInput.trim().replace(/^@+/, '');
      if (!cleanedInput) {
        setErrorMsg('Informe seu login ou matrícula de colaborador.');
        return;
      }

      const candidates = users.filter(
        u => u.role === 'technician' && !isLeadershipFuncao(u.funcao) && matchesUserCredential(u, loginInput)
      );

      if (candidates.length === 0) {
        const isLeaderInstead = users.some(
          u => (u.role === 'admin' || u.role === 'leader') && matchesUserCredential(u, loginInput)
        );
        if (isLeaderInstead) {
          setErrorMsg('Este usuário está cadastrado como Liderança/Admin. Alterne para "Acesso Liderança / Admin" acima.');
          return;
        }
        const hasAnyCollaborator = users.some(u => u.role === 'technician');
        if (cloudTablesMissing && !hasAnyCollaborator) {
          setErrorMsg(
            'Nuvem Regional SPI ainda não configurada no Supabase (tabelas *_regional_spi ausentes). Peça ao Administrador/Líder para aplicar o SQL de configuração no painel.'
          );
          return;
        }
        setErrorMsg('Login ou matrícula não encontrado. Verifique os dados da planilha do seu líder.');
        return;
      }

      matchedUser = candidates.find(u => u.pin === enteredPin) || candidates[0];
    }

    if (matchedUser.active === false) {
      setErrorMsg('Este acesso foi desativado pelo Administrador.');
      return;
    }

    if (enteredPin !== matchedUser.pin) {
      setErrorMsg(
        matchedUser.role === 'admin'
          ? 'Senha incorreta. Tente novamente.'
          : 'PIN / Senha incorreta. No primeiro acesso utilize o PIN inicial 1234.'
      );
      return;
    }

    // Leaders & Admin go straight into onLogin; App enforces LeaderOnboardingGate for Leaders
    if (matchedUser.role === 'leader' || matchedUser.role === 'admin') {
      onLogin(matchedUser);
      setSelectedUserId('');
      setLoginInput('');
      setEnteredPin('');
      return;
    }

    // Collaborators (technicians): enforce first-access PIN change if still on default '1234'
    const pinVal = String(matchedUser.pin || '1234');
    const isFirstAccess =
      pinVal === '1234' ||
      (matchedUser.primeiro_acesso !== undefined
        ? matchedUser.primeiro_acesso
        : (matchedUser.isFirstLogin ?? true));

    if (isFirstAccess) {
      setPendingUser(matchedUser);
      setIsChangingPassword(true);
      return;
    }

    onLogin(matchedUser);
    setSelectedUserId('');
    setLoginInput('');
    setEnteredPin('');
  };

  const handlePasswordChangeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setChangeError('');

    if (!pendingUser) return;
    const trimmedNew = newPin.trim();
    if (trimmedNew.length < 4) {
      setChangeError('A nova senha deve ter no mínimo 4 caracteres ou dígitos.');
      return;
    }

    if (trimmedNew === '1234') {
      setChangeError('Por favor, crie uma senha diferente do PIN inicial 1234.');
      return;
    }

    if (trimmedNew !== confirmPin.trim()) {
      setChangeError('A confirmação da senha não coincide.');
      return;
    }

    onUpdateUserPin(pendingUser.id, trimmedNew);
    const updatedUser: AppUser = {
      ...pendingUser,
      pin: trimmedNew,
      primeiro_acesso: false,
      isFirstLogin: false
    };

    onLogin(updatedUser);
    setIsChangingPassword(false);
    setPendingUser(null);
    setNewPin('');
    setConfirmPin('');
    setSelectedUserId('');
    setLoginInput('');
    setEnteredPin('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#121212]/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#1E1E1E] rounded-3xl shadow-2xl w-full max-w-md overflow-hidden border border-[#E5E7EB] dark:border-[#2E2E2E] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-gradient-to-br from-[#E1261C] via-[#D32017] to-[#B81D15] p-6 text-white text-center relative">
          <div className="w-14 h-14 bg-white/15 rounded-2xl flex items-center justify-center mx-auto mb-3 backdrop-blur-xs border border-white/25">
            {isChangingPassword ? (
              <KeyRound className="w-7 h-7 text-white" />
            ) : (
              <Lock className="w-7 h-7 text-white" />
            )}
          </div>
          <h2 className="text-xl font-black tracking-tight text-white">
            Escala Técnica Regional SPI
          </h2>
          <p className="text-xs text-red-50/90 mt-1 font-medium">
            Gestão Executiva de Escalas & Equipes Operacionais
          </p>
        </div>

        {/* Form Body */}
        <div className="p-6">
          {!isChangingPassword ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              {/* Access Mode Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F4F5F7] dark:bg-[#141414] rounded-xl border border-[#E5E7EB] dark:border-[#2E2E2E]">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('management')}
                  className={`py-2 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    accessMode === 'management'
                      ? 'bg-white dark:bg-[#262626] text-[#E1261C] dark:text-white shadow-xs border border-[#E5E7EB] dark:border-[#3A3A3A]'
                      : 'text-[#6B7280] dark:text-neutral-400 hover:text-[#1F2937] dark:hover:text-white'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Acesso Liderança / Admin</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('collaborator')}
                  className={`py-2 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    accessMode === 'collaborator'
                      ? 'bg-white dark:bg-[#262626] text-[#E1261C] dark:text-white shadow-xs border border-[#E5E7EB] dark:border-[#3A3A3A]'
                      : 'text-[#6B7280] dark:text-neutral-400 hover:text-[#1F2937] dark:hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>Acesso Colaborador</span>
                </button>
              </div>

              {accessMode === 'management' ? (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor={useManagementCredentialInput ? 'login-management-cred' : 'login-user-select'}
                      className="text-xs font-bold text-[#1F2937] dark:text-neutral-200 uppercase tracking-wider flex items-center gap-1.5"
                    >
                      <User className="w-3.5 h-3.5 text-[#E1261C]" />
                      <span>{useManagementCredentialInput ? 'LOGIN OU MATRÍCULA:' : 'SELECIONE SEU NOME / USUÁRIO:'}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setUseManagementCredentialInput(prev => !prev);
                        setErrorMsg('');
                        setSelectedUserId('');
                        setLoginInput('');
                      }}
                      className="text-[11px] font-bold text-[#E1261C] dark:text-red-400 hover:underline cursor-pointer shrink-0"
                    >
                      {useManagementCredentialInput ? 'Selecionar na lista' : 'Usar Login / Matrícula'}
                    </button>
                  </div>

                  {useManagementCredentialInput ? (
                    <input
                      id="login-management-cred"
                      type="text"
                      value={loginInput}
                      onChange={e => {
                        setLoginInput(e.target.value);
                        setErrorMsg('');
                      }}
                      placeholder="Digite seu login ou matrícula (ex: 10001)"
                      className="w-full text-sm font-semibold bg-[#F4F5F7] dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#3A3A3A] rounded-xl px-3.5 py-3 text-[#1F2937] dark:text-white focus:ring-2 focus:ring-[#E1261C] focus:border-[#E1261C] focus:bg-white dark:focus:bg-[#262626] transition-all"
                      autoFocus
                      required
                    />
                  ) : (
                    <select
                      id="login-user-select"
                      value={selectedUserId}
                      onChange={e => {
                        setSelectedUserId(e.target.value);
                        setErrorMsg('');
                      }}
                      className="w-full text-xs sm:text-sm font-semibold bg-[#F4F5F7] dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#3A3A3A] rounded-xl px-3.5 py-3 text-[#1F2937] dark:text-white focus:ring-2 focus:ring-[#E1261C] focus:border-[#E1261C] focus:bg-white dark:focus:bg-[#262626] transition-all cursor-pointer"
                      required
                    >
                      <option value="">-- Selecione seu nome na lista --</option>
                      {managementUsers.map(u => (
                        <option key={u.id} value={u.id}>
                          {formatUserOptionLabel(u)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="login-collaborator-input"
                    className="block text-xs font-bold text-[#1F2937] dark:text-neutral-200 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                  >
                    <User className="w-3.5 h-3.5 text-[#E1261C]" />
                    LOGIN OU MATRÍCULA DO COLABORADOR:
                  </label>
                  <input
                    id="login-collaborator-input"
                    type="text"
                    value={loginInput}
                    onChange={e => {
                      setLoginInput(e.target.value);
                      setErrorMsg('');
                    }}
                    placeholder="Digite seu login ou matrícula (ex: joao.silva)"
                    className="w-full text-sm font-semibold bg-[#F4F5F7] dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#3A3A3A] rounded-xl px-3.5 py-3 text-[#1F2937] dark:text-white focus:ring-2 focus:ring-[#E1261C] focus:border-[#E1261C] focus:bg-white dark:focus:bg-[#262626] transition-all"
                    autoFocus
                    required
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-[#1F2937] dark:text-neutral-200 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#E1261C]" />
                  Senha / PIN de Acesso:
                </label>

                <div className="relative">
                  <input
                    type={showPin ? 'text' : 'password'}
                    value={enteredPin}
                    onChange={e => {
                      setEnteredPin(e.target.value);
                      setErrorMsg('');
                    }}
                    placeholder="Digite sua senha (PIN inicial: 1234)"
                    className="w-full text-sm font-bold bg-[#F4F5F7] dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#3A3A3A] rounded-xl px-3.5 py-3 pr-10 text-[#1F2937] dark:text-white focus:ring-2 focus:ring-[#E1261C] focus:border-[#E1261C] focus:bg-white dark:focus:bg-[#262626] tracking-widest transition-all"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin(!showPin)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#1F2937] dark:hover:text-white p-1 cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl text-xs text-[#B81D15] dark:text-red-300 flex items-center gap-2 font-semibold">
                  <ShieldAlert className="w-4 h-4 text-[#E1261C] shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 bg-[#E1261C] hover:bg-[#B81D15] text-white font-bold rounded-xl text-sm shadow-md shadow-[#E1261C]/20 transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                <span>Entrar no Sistema</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="p-3 bg-[#F4F5F7] dark:bg-[#141414] rounded-xl border border-[#E5E7EB] dark:border-[#2E2E2E] text-[11px] text-[#6B7280] dark:text-neutral-400 space-y-1">
                <p>
                  🛡️ <strong className="text-[#1F2937] dark:text-neutral-200">Administrador:</strong> Selecione seu nome na lista (ou use seu login) para cadastrar Coordenadores e Supervisores.
                </p>
                <p>
                  👥 <strong className="text-[#1F2937] dark:text-neutral-200">Liderança (Coordenação / Supervisão):</strong> Após cadastro pelo Admin, entre pela lista, Login ou Matrícula usando o PIN inicial <strong>1234</strong>.
                </p>
                <p>
                  📋 <strong className="text-[#1F2937] dark:text-neutral-200">1º Acesso do Líder:</strong> Troque a senha padrão e carregue sua equipe (Supervisores ou Técnicos).
                </p>
                <p>
                  🔑 <strong className="text-[#1F2937] dark:text-neutral-200">Colaboradores:</strong> Alterne para <strong>Acesso Colaborador</strong> e informe login ou matrícula (PIN inicial: <strong>1234</strong>).
                </p>
              </div>
            </form>
          ) : (
            <form onSubmit={handlePasswordChangeSubmit} className="space-y-4">
              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                <div>
                  <strong className="block font-bold">Primeiro Acesso Detectado</strong>
                  <span>
                    Por segurança, cadastre uma nova senha pessoal para <strong>{pendingUser?.name}</strong>.
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F2937] dark:text-neutral-200 uppercase tracking-wider mb-1.5">
                  Nova Senha / Novo PIN Pessoal:
                </label>
                <input
                  type="password"
                  value={newPin}
                  onChange={e => {
                    setNewPin(e.target.value);
                    setChangeError('');
                  }}
                  placeholder="Mínimo 4 caracteres"
                  className="w-full text-sm font-bold bg-[#F4F5F7] dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#3A3A3A] rounded-xl px-3.5 py-3 text-[#1F2937] dark:text-white focus:ring-2 focus:ring-[#E1261C] tracking-widest"
                  autoFocus
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F2937] dark:text-neutral-200 uppercase tracking-wider mb-1.5">
                  Confirmar Nova Senha:
                </label>
                <input
                  type="password"
                  value={confirmPin}
                  onChange={e => {
                    setConfirmPin(e.target.value);
                    setChangeError('');
                  }}
                  placeholder="Repita a nova senha"
                  className="w-full text-sm font-bold bg-[#F4F5F7] dark:bg-[#262626] border border-[#E5E7EB] dark:border-[#3A3A3A] rounded-xl px-3.5 py-3 text-[#1F2937] dark:text-white focus:ring-2 focus:ring-[#E1261C] tracking-widest"
                  required
                />
              </div>

              {changeError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl text-xs text-[#B81D15] dark:text-red-300 flex items-center gap-2 font-semibold">
                  <ShieldAlert className="w-4 h-4 text-[#E1261C] shrink-0" />
                  <span>{changeError}</span>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsChangingPassword(false);
                    setPendingUser(null);
                  }}
                  className="w-1/3 py-2.5 bg-[#F4F5F7] dark:bg-[#262626] hover:bg-[#E5E7EB] text-[#1F2937] dark:text-neutral-200 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  className="w-2/3 py-2.5 bg-[#E1261C] hover:bg-[#B81D15] text-white font-bold rounded-xl text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Salvar Senha & Entrar</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
