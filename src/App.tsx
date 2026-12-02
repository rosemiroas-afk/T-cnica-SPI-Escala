import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Technician,
  TechnicianSchedule,
  SchedulePeriod,
  OffRequest,
  ShiftType,
  GeneratorOptions,
  AppUser,
  Atestado,
  BancoHorasRecord,
  DDDNumber
} from './types';
import { generateDateRange, MONTHS_PT, isSaturday, isSunday, parseDateKey, formatDateKey, getCurrentAndNextMonthWindow } from './utils/dateUtils';
import { generateSchedule, enforce5x2CoverageRules, enforceMax6ConsecutiveTB, enforceStrictWeeklyOffRules } from './utils/scheduler';
import { validateSchedule, checkCltConsecutiveWorkViolation, isOffShift, isWorkingShift } from './utils/validator';
import { exportScheduleToExcel } from './utils/exportUtils';
import { parseScheduleFile, normalizeName } from './utils/csvScheduleParser';
import { ParsedTeamRow, extractDddAndPhone } from './utils/csvTeamParser';
import { normalizeBancoHorasRecord, isCollaboratorNameMatch } from './utils/csvBancoHorasParser';
import { Header, AppTab } from './components/Header';
import { RosterTable } from './components/RosterTable';
import { DDDView } from './components/DDDView';
import { TechnicianView } from './components/TechnicianView';
import { ValidationReport } from './components/ValidationReport';
import { GeneratorModal } from './components/GeneratorModal';
import { OffRequestsModal } from './components/OffRequestsModal';
import { TeamManagementModal } from './components/TeamManagementModal';
import { WhatsAppModal } from './components/WhatsAppModal';
import { LoginModal } from './components/LoginModal';
import { AdminPendingAlert } from './components/AdminPendingAlert';
import { PendingRequestsNotificationWidget } from './components/PendingRequestsNotificationWidget';
import { WhatsAppPushAlertWidget } from './components/WhatsAppPushAlertWidget';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { AtestadoUploadModal } from './components/AtestadoUploadModal';
import { BancoHorasModal } from './components/BancoHorasModal';
import { BancoHorasView } from './components/BancoHorasView';
import { AdminLeadersPanel } from './components/AdminLeadersPanel';
import { LeaderOnboardingGate, TeamCsvImportModal } from './components/LeaderOnboardingGate';
import {
  ADMIN_USER,
  DEFAULT_LEADERS,
  DEFAULT_LEADER_MAP,
  LEGACY_DEFAULT_LEADER_IDS,
  COORD_ALL_SUPERVISORS_SCOPE,
  isCoordinatorUser,
  isSupervisorUser,
  isLeadershipFuncao,
  resolveLinkedSupervisors,
  normalizeHierarchyText
} from './data/defaultLeaders';
import { Check, X, ArrowLeft, Shield, Eye, Users, Database, Copy, RefreshCw, AlertTriangle } from 'lucide-react';
import {
  supabase,
  SUPABASE_TABLES,
  upsertRegionalUsers,
  isMissingTableError,
  REGIONAL_SPI_SETUP_SQL,
  RegionalUserUpsertRow
} from './supabase';

const STORAGE_KEY_TECHS = 'REGIONAL_SPI_techs_v5';
const STORAGE_KEY_PERIOD = 'REGIONAL_SPI_period_v3';
const STORAGE_KEY_SCHEDULE = 'REGIONAL_SPI_schedule_v7';
const STORAGE_KEY_LEADER_TEAM_PREFIX = 'REGIONAL_SPI_leader_team_v1_';
const STORAGE_KEY_LEADER_SCHEDULE_PREFIX = 'REGIONAL_SPI_leader_schedule_v1_';
const STORAGE_KEY_REQUESTS = 'REGIONAL_SPI_requests_v3';
const STORAGE_KEY_USERS = 'REGIONAL_SPI_users_v4';
const STORAGE_KEY_AUTH_USER = 'REGIONAL_SPI_auth_user_v4';
const STORAGE_KEY_DELETED_LEADERS = 'REGIONAL_SPI_deleted_leaders_v1';
const STORAGE_KEY_THEME = 'REGIONAL_SPI_theme_v2';
const STORAGE_KEY_ATESTADOS = 'REGIONAL_SPI_atestados_v2';
const STORAGE_KEY_BANCO_HORAS_PREFIX = 'REGIONAL_SPI_banco_horas_v2_';
const STORAGE_KEY_CLEAN_LEADERS_V1 = 'REGIONAL_SPI_clean_leaders_v1';

const ATESTADOS_IDB_NAME = 'REGIONAL_SPI_files_db';
const ATESTADOS_IDB_STORE = 'atestados';

function openAtestadosDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(ATESTADOS_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ATESTADOS_IDB_STORE)) {
        db.createObjectStore(ATESTADOS_IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveAtestadosToIndexedDb(list: Atestado[]): Promise<void> {
  try {
    const db = await openAtestadosDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ATESTADOS_IDB_STORE, 'readwrite');
      const store = tx.objectStore(ATESTADOS_IDB_STORE);
      store.clear();
      list.forEach(item => {
        store.put(item);
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // IndexedDB may be unavailable in private contexts; ignore gracefully
  }
}

async function loadAtestadosFromIndexedDb(): Promise<Atestado[]> {
  try {
    const db = await openAtestadosDb();
    const items = await new Promise<Atestado[]>((resolve, reject) => {
      const tx = db.transaction(ATESTADOS_IDB_STORE, 'readonly');
      const store = tx.objectStore(ATESTADOS_IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items;
  } catch {
    return [];
  }
}

function saveAtestadosToLocalStorage(list: Atestado[]): void {
  try {
    if (list.length === 0) {
      localStorage.removeItem(STORAGE_KEY_ATESTADOS);
      return;
    }
    let totalBytes = 0;
    const compact = list.map(a => {
      const size = a.fileData ? a.fileData.length : 0;
      if (size > 0 && size <= 60_000 && totalBytes + size <= 250_000) {
        totalBytes += size;
        return a;
      }
      const { fileData: _omitted, ...rest } = a;
      return rest;
    });
    const serialized = JSON.stringify(compact);
    if (serialized.length <= 350_000) {
      localStorage.setItem(STORAGE_KEY_ATESTADOS, serialized);
    } else {
      const metadataOnly = list.map(({ fileData: _omitted, ...rest }) => rest);
      localStorage.setItem(STORAGE_KEY_ATESTADOS, JSON.stringify(metadataOnly));
    }
  } catch {
    try {
      localStorage.removeItem(STORAGE_KEY_ATESTADOS);
      const metadataOnly = list.slice(0, 50).map(({ fileData: _omitted, ...rest }) => rest);
      if (metadataOnly.length > 0) {
        localStorage.setItem(STORAGE_KEY_ATESTADOS, JSON.stringify(metadataOnly));
      }
    } catch {
      // Ignore if localStorage cannot store metadata
    }
  }
}

let shouldCleanRemoteLegacy = false;
if (typeof window !== 'undefined') {
  try {
    if (!localStorage.getItem(STORAGE_KEY_CLEAN_LEADERS_V1)) {
      shouldCleanRemoteLegacy = true;
      localStorage.removeItem(STORAGE_KEY_USERS);
      localStorage.removeItem(STORAGE_KEY_TECHS);
      localStorage.removeItem(STORAGE_KEY_SCHEDULE);
      localStorage.removeItem(STORAGE_KEY_DELETED_LEADERS);
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (
          key &&
          (key.startsWith(STORAGE_KEY_LEADER_TEAM_PREFIX) ||
            key.startsWith(STORAGE_KEY_LEADER_SCHEDULE_PREFIX))
        ) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(k => localStorage.removeItem(k));
      const rawAuth = localStorage.getItem(STORAGE_KEY_AUTH_USER);
      if (rawAuth) {
        try {
          const parsedAuth = JSON.parse(rawAuth);
          if (!parsedAuth || parsedAuth.id !== 'admin') {
            localStorage.removeItem(STORAGE_KEY_AUTH_USER);
          }
        } catch {
          localStorage.removeItem(STORAGE_KEY_AUTH_USER);
        }
      }
      localStorage.setItem(STORAGE_KEY_CLEAN_LEADERS_V1, 'done');
    }
  } catch (e) {
    console.error('Failed running one-time clean leaders migration', e);
  }
}

function makeSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'item';
}

function buildLeaderId(login: string): string {
  return `leader_${makeSlug(login)}`;
}

function buildTechId(leaderId: string, matriculaOrLogin: string): string {
  return `tech__${leaderId}__${makeSlug(matriculaOrLogin)}`;
}

function extractLeaderIdFromTechId(techId: string): string | undefined {
  if (!techId.startsWith('tech__')) return undefined;
  const parts = techId.split('__');
  return parts.length >= 3 ? parts[1] : undefined;
}

const SESSION_PIN_GUARD_KEY = 'REGIONAL_SPI_pin_guard_v1';
const PIN_GUARD_TTL_MS = 120_000;

function readSessionPinGuard(): Map<string, { pin: string; updatedAt: number }> {
  const map = new Map<string, { pin: string; updatedAt: number }>();
  try {
    const raw = sessionStorage.getItem(SESSION_PIN_GUARD_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const now = Date.now();
      if (parsed && typeof parsed === 'object') {
        for (const [id, entry] of Object.entries(parsed)) {
          const e = entry as { pin?: string; updatedAt?: number };
          if (e && typeof e.pin === 'string' && typeof e.updatedAt === 'number' && now - e.updatedAt < PIN_GUARD_TTL_MS) {
            map.set(id, { pin: e.pin, updatedAt: e.updatedAt });
          }
        }
      }
    }
  } catch {
    // ignore sessionStorage errors
  }
  return map;
}

function writeSessionPinGuard(map: Map<string, { pin: string; updatedAt: number }>): void {
  try {
    const now = Date.now();
    const obj: Record<string, { pin: string; updatedAt: number }> = {};
    map.forEach((entry, id) => {
      if (now - entry.updatedAt < PIN_GUARD_TTL_MS) {
        obj[id] = entry;
      }
    });
    sessionStorage.setItem(SESSION_PIN_GUARD_KEY, JSON.stringify(obj));
  } catch {
    // ignore sessionStorage errors
  }
}

export default function App() {
  const isSavingCloudRef = useRef(false);
  const needsRemoteLegacyCleanupRef = useRef(shouldCleanRemoteLegacy);
  const recentLocalPinUpdatesRef = useRef<Map<string, { pin: string; updatedAt: number }>>(readSessionPinGuard());
  const [missingCloudTables, setMissingCloudTables] = useState<boolean>(false);
  const [isCloudSetupModalOpen, setIsCloudSetupModalOpen] = useState<boolean>(false);
  const [sqlCopied, setSqlCopied] = useState<boolean>(false);
  const [isResyncingCloud, setIsResyncingCloud] = useState<boolean>(false);

  // Dark Mode State (persisted to localStorage)
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_THEME);
      if (saved) return saved === 'dark';
    } catch (e) {
      console.error('Failed reading dark mode preference', e);
    }
    return false;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_THEME, darkMode ? 'dark' : 'light');
      if (darkMode) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    } catch (e) {
      console.error('Failed saving dark mode preference', e);
    }
  }, [darkMode]);

  // 1. Period State (always anchored to Current Month + Next Month window while preserving regime)
  const [period, setPeriod] = useState<SchedulePeriod>(() => {
    const win = getCurrentAndNextMonthWindow();
    let savedRegime: '6x1' | '5x2' = '6x1';
    let savedId = `period-${win.currentMonthKey}-${win.nextMonthKey}`;
    let savedCreatedAt = new Date().toISOString();
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PERIOD);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.regime === '6x1' || parsed?.regime === '5x2') savedRegime = parsed.regime;
        if (parsed?.id) savedId = parsed.id;
        if (parsed?.createdAt) savedCreatedAt = parsed.createdAt;
      }
    } catch (e) {
      console.error('Failed reading period from localStorage', e);
    }
    return {
      id: savedId,
      name: win.periodName,
      startMonth: win.currentMonth,
      startYear: win.currentYear,
      durationMonths: 2,
      startDate: win.startDate,
      endDate: win.endDate,
      regime: savedRegime,
      createdAt: savedCreatedAt,
      updatedAt: new Date().toISOString()
    };
  });

  // 2. All Technicians State (strictly populated via Leader CSV uploads & per-leader localStorage backups)
  const [allTechnicians, setAllTechnicians] = useState<Technician[]>(() => {
    const mergedMap = new Map<string, Technician>();
    try {
      const saved = localStorage.getItem(STORAGE_KEY_TECHS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          parsed.forEach((t: Technician) => {
            if (t && t.id && t.name && t.leaderId) {
              mergedMap.set(t.id, t);
            }
          });
        }
      }
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(STORAGE_KEY_LEADER_TEAM_PREFIX)) {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            parsed.forEach((t: Technician) => {
              if (t && t.id && t.name && t.leaderId && !mergedMap.has(t.id)) {
                mergedMap.set(t.id, t);
              }
            });
          }
        }
      }
    } catch (e) {
      console.error('Failed reading techs from localStorage', e);
    }
    return Array.from(mergedMap.values());
  });

  // 3. Deleted default leader IDs (so deleted pre-seeded leaders stay deleted)
  const [deletedLeaderIds, setDeletedLeaderIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DELETED_LEADERS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error('Failed reading deleted leaders from localStorage', e);
    }
    return [];
  });

  const deletedLeaderIdsRef = useRef<string[]>(deletedLeaderIds);

  useEffect(() => {
    deletedLeaderIdsRef.current = deletedLeaderIds;
    try {
      localStorage.setItem(STORAGE_KEY_DELETED_LEADERS, JSON.stringify(deletedLeaderIds));
    } catch (e) {
      console.error('Failed saving deleted leaders', e);
    }
  }, [deletedLeaderIds]);

  // 4. User Accounts (starts with Admin only; Leaders are registered by Admin; Collaborators loaded by Leaders)
  const [users, setUsers] = useState<AppUser[]>(() => {
    const deletedSet = new Set<string>(deletedLeaderIds);
    try {
      const saved = localStorage.getItem(STORAGE_KEY_USERS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const map = new Map<string, AppUser>();
          map.set('admin', { ...ADMIN_USER });

          parsed.forEach((u: any) => {
            if (!u || !u.id) return;
            if (u.id === 'admin') {
              map.set('admin', { ...ADMIN_USER });
              return;
            }
            if (LEGACY_DEFAULT_LEADER_IDS.has(String(u.id))) return;
            const extractedLid = extractLeaderIdFromTechId(String(u.id));
            if (extractedLid && LEGACY_DEFAULT_LEADER_IDS.has(extractedLid)) return;
            map.set(u.id, { ...u } as AppUser);
          });

          DEFAULT_LEADERS.forEach(seed => {
            if (!map.has(seed.id) && !deletedSet.has(seed.id)) {
              map.set(seed.id, { ...seed });
            }
          });

          return Array.from(map.values());
        }
      }
    } catch (e) {
      console.error('Failed reading users from localStorage', e);
    }
    return [{ ...ADMIN_USER }];
  });

  // Current Logged In User
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_AUTH_USER);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.id) {
          if (parsed.id === 'admin') {
            return { ...ADMIN_USER };
          }
          return parsed;
        }
      }
    } catch (e) {
      console.error('Failed reading auth user from localStorage', e);
    }
    return null;
  });

  const usersRef = useRef<AppUser[]>(users);
  usersRef.current = users;

  // Keep technician user accounts synchronized with allTechnicians while preserving admin & leaders
  useEffect(() => {
    setUsers(prevUsers => {
      const existingMap = new Map<string, AppUser>(prevUsers.map(u => [u.id, u]));
      const nonTechUsers: AppUser[] = [{ ...ADMIN_USER }];

      for (const u of prevUsers) {
        if (u.id === 'admin') continue;
        if (u.role === 'leader') {
          const hasTeam = allTechnicians.some(t => t.leaderId === u.id);
          const defaultSeed = DEFAULT_LEADER_MAP[u.id];
          nonTechUsers.push({
            ...u,
            funcao: u.funcao || defaultSeed?.funcao,
            hasImportedTeam: u.hasImportedTeam || hasTeam
          });
        }
      }

      const techUsers: AppUser[] = allTechnicians
        .filter(t => !isLeadershipFuncao(t.funcao))
        .map(t => {
          const existing = existingMap.get(t.id);
          return {
            id: t.id,
            name: t.name,
            login: t.login || existing?.login || makeSlug(t.name).replace(/_/g, '.'),
            role: 'technician',
            pin: existing?.pin || '1234',
            primeiro_acesso: existing?.primeiro_acesso ?? existing?.isFirstLogin ?? true,
            isFirstLogin: existing?.isFirstLogin ?? existing?.primeiro_acesso ?? true,
            technicianId: t.id,
            leaderId: t.leaderId,
            funcao: t.funcao,
            matricula: t.matricula,
            phone: t.phone,
            ddd: t.ddd,
            active: t.active
          };
        });

      return [...nonTechUsers, ...techUsers];
    });
  }, [allTechnicians]);

  // Keep currentUser synchronized when users list updates (e.g., first-access / hasImportedTeam)
  useEffect(() => {
    if (!currentUser) return;
    const latest = users.find(u => u.id === currentUser.id);
    if (latest) {
      if (
        latest.pin !== currentUser.pin ||
        latest.primeiro_acesso !== currentUser.primeiro_acesso ||
        latest.hasImportedTeam !== currentUser.hasImportedTeam ||
        latest.active !== currentUser.active ||
        latest.name !== currentUser.name ||
        latest.login !== currentUser.login
      ) {
        if (latest.active === false) {
          setCurrentUser(null);
        } else {
          setCurrentUser(latest);
        }
      }
    }
  }, [users, currentUser]);

  // 4. Off Requests State (starts empty — no hardcoded sample requests)
  const [offRequests, setOffRequests] = useState<OffRequest[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_REQUESTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error('Failed reading requests from localStorage', e);
    }
    return [];
  });

  // 5. Schedules State (hydrated from global & per-leader localStorage backups)
  const [schedules, setSchedules] = useState<Record<string, TechnicianSchedule>>(() => {
    const cleaned: Record<string, TechnicianSchedule> = {};
    const mergeScheduleBlob = (parsed: any) => {
      if (!parsed || typeof parsed !== 'object') return;
      for (const [techId, techSched] of Object.entries(parsed)) {
        if (techSched && (techSched as any).days) {
          const existingDays = cleaned[techId]?.days || {};
          const mergedDays: Record<string, any> = { ...existingDays };
          for (const [d, dayObj] of Object.entries((techSched as any).days)) {
            if (d && d.length === 10 && d.slice(0, 7) >= '2026-11') {
              mergedDays[d] = dayObj;
            }
          }
          cleaned[techId] = { technicianId: techId, days: mergedDays };
        }
      }
    };

    try {
      const saved = localStorage.getItem(STORAGE_KEY_SCHEDULE);
      if (saved) {
        mergeScheduleBlob(JSON.parse(saved));
      }
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(STORAGE_KEY_LEADER_SCHEDULE_PREFIX)) {
          const raw = localStorage.getItem(key);
          if (raw) mergeScheduleBlob(JSON.parse(raw));
        }
      }
    } catch (e) {
      console.error('Failed reading schedules from localStorage', e);
    }
    return cleaned;
  });

  // =========================================================================
  // HIERARCHY (COORD -> SUP), MASTER ADMIN & LEADER DATA ISOLATION SELECTORS
  // =========================================================================
  const isAdmin = currentUser?.role === 'admin';
  const isLeader = currentUser?.role === 'leader';
  const isTechnician = currentUser?.role === 'technician';
  const hasManagerAccess = isAdmin || isLeader;
  const isCoordinator = isLeader && isCoordinatorUser(currentUser);

  const [selectedSupervisorId, setSelectedSupervisorId] = useState<string>('');
  const hasUserChosenCoordScopeRef = useRef<boolean>(false);
  const [adminViewScope, setAdminViewScope] = useState<string>('all');
  const [csvTargetLeaderId, setCsvTargetLeaderId] = useState<string | null>(null);

  const leadersList = useMemo(() => {
    return users.filter(u => u.role === 'leader');
  }, [users]);

  const registeredSupervisors = useMemo(() => {
    return leadersList.filter(l => l.active !== false && isSupervisorUser(l));
  }, [leadersList]);

  const linkedSupervisorMatches = useMemo(() => {
    if (!isCoordinator || !currentUser) return [];
    return resolveLinkedSupervisors(currentUser.id, allTechnicians, leadersList);
  }, [isCoordinator, currentUser, allTechnicians, leadersList]);

  const linkedSupervisorsForCoord = useMemo(
    () => linkedSupervisorMatches.map(m => m.supervisor),
    [linkedSupervisorMatches]
  );

  const linkedSupervisorMap = useMemo(() => {
    const map: Record<string, AppUser> = {};
    linkedSupervisorMatches.forEach(m => {
      map[m.rowTech.id] = m.supervisor;
    });
    return map;
  }, [linkedSupervisorMatches]);

  const [isTeamOpen, setIsTeamOpen] = useState(false);

  // Default Coordinator to Consolidated View of their linked Supervisors so the panel opens with real operational schedules
  useEffect(() => {
    if (!isCoordinator || isTeamOpen) return;
    if (!hasUserChosenCoordScopeRef.current && linkedSupervisorsForCoord.length > 0 && !selectedSupervisorId) {
      setSelectedSupervisorId(COORD_ALL_SUPERVISORS_SCOPE);
    }
  }, [isCoordinator, isTeamOpen, linkedSupervisorsForCoord.length, selectedSupervisorId]);

  useEffect(() => {
    if (!selectedSupervisorId) return;
    if (selectedSupervisorId === COORD_ALL_SUPERVISORS_SCOPE) {
      if (linkedSupervisorsForCoord.length === 0) {
        setSelectedSupervisorId('');
      }
      return;
    }
    if (!linkedSupervisorsForCoord.some(s => s.id === selectedSupervisorId)) {
      setSelectedSupervisorId('');
    }
  }, [selectedSupervisorId, linkedSupervisorsForCoord]);

  // Ensure all linked Supervisors' localStorage teams and schedules are hydrated into global state
  useEffect(() => {
    if (!isCoordinator || linkedSupervisorsForCoord.length === 0) return;

    const supIds = linkedSupervisorsForCoord.map(s => s.id);
    const hydratedTechs: Technician[] = [];
    const hydratedSchedules: Record<string, TechnicianSchedule> = {};

    for (const supId of supIds) {
      try {
        const rawTeam = localStorage.getItem(`${STORAGE_KEY_LEADER_TEAM_PREFIX}${supId}`);
        if (rawTeam) {
          const parsedTeam = JSON.parse(rawTeam);
          if (Array.isArray(parsedTeam)) {
            parsedTeam.forEach((t: Technician) => {
              if (t && t.id && t.name) {
                hydratedTechs.push({
                  ...t,
                  leaderId: t.leaderId || supId,
                  active: t.active !== false
                });
              }
            });
          }
        }

        const rawSched = localStorage.getItem(`${STORAGE_KEY_LEADER_SCHEDULE_PREFIX}${supId}`);
        if (rawSched) {
          const parsedSched = JSON.parse(rawSched);
          if (parsedSched && typeof parsedSched === 'object') {
            for (const [techId, techSched] of Object.entries(parsedSched)) {
              if (techSched && (techSched as any).days) {
                const validDays: Record<string, any> = {};
                for (const [d, dayObj] of Object.entries((techSched as any).days)) {
                  if (d && d.length === 10 && d.slice(0, 7) >= '2026-11') {
                    validDays[d] = dayObj;
                  }
                }
                if (Object.keys(validDays).length > 0) {
                  hydratedSchedules[techId] = { technicianId: techId, days: validDays };
                }
              }
            }
          }
        }
      } catch (e) {
        console.warn(`Erro ao hidratar dados do supervisor ${supId} do localStorage:`, e);
      }
    }

    if (hydratedTechs.length > 0) {
      setAllTechnicians(prev => {
        const existingIds = new Set(prev.map(t => t.id));
        const missing = hydratedTechs.filter(t => !existingIds.has(t.id));
        if (missing.length === 0) return prev;
        return [...prev, ...missing].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      });
    }

    if (Object.keys(hydratedSchedules).length > 0) {
      setSchedules(prev => {
        let changed = false;
        const next = { ...prev };
        for (const [techId, sched] of Object.entries(hydratedSchedules)) {
          const existingDays = prev[techId]?.days || {};
          const incomingKeys = Object.keys(sched.days);
          if (!prev[techId] || incomingKeys.some(k => !existingDays[k])) {
            next[techId] = {
              technicianId: techId,
              days: { ...sched.days, ...existingDays }
            };
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }, [isCoordinator, linkedSupervisorsForCoord, selectedSupervisorId]);

  const activeLeaderIds = useMemo<string[]>(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'technician') {
      const tid =
        currentUser.leaderId ||
        allTechnicians.find(t => t.id === currentUser.technicianId || t.id === currentUser.id)?.leaderId ||
        extractLeaderIdFromTechId(currentUser.id);
      return tid ? [tid] : [];
    }
    if (currentUser.role === 'leader') {
      if (isCoordinator && selectedSupervisorId === COORD_ALL_SUPERVISORS_SCOPE) {
        return linkedSupervisorsForCoord.map(s => s.id);
      }
      if (isCoordinator && selectedSupervisorId) {
        return [selectedSupervisorId];
      }
      return [currentUser.id];
    }
    if (currentUser.role === 'admin') {
      if (adminViewScope.startsWith('leader:')) {
        const lid = adminViewScope.slice('leader:'.length);
        return lid ? [lid] : [];
      }
      if (adminViewScope.startsWith('coord_subtree:')) {
        const cid = adminViewScope.slice('coord_subtree:'.length);
        const linked = resolveLinkedSupervisors(cid, allTechnicians, leadersList).map(m => m.supervisor.id);
        return Array.from(new Set([cid, ...linked]));
      }
      return leadersList.map(l => l.id);
    }
    return [];
  }, [currentUser, isCoordinator, selectedSupervisorId, linkedSupervisorsForCoord, adminViewScope, allTechnicians, leadersList]);

  const singleEditableLeaderId = activeLeaderIds.length === 1 ? activeLeaderIds[0] : undefined;
  const activeLeaderId = singleEditableLeaderId;

  const visibleTechnicians = useMemo<Technician[]>(() => {
    if (!currentUser) return [];
    if (isAdmin && adminViewScope === 'all') {
      return [...allTechnicians].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    }
    if (activeLeaderIds.length === 0) return [];
    const allowedNormIdSet = new Set(activeLeaderIds.map(id => normalizeHierarchyText(id)));
    const allowedLoginSet = new Set(
      leadersList
        .filter(l => allowedNormIdSet.has(normalizeHierarchyText(l.id)) && l.login)
        .map(l => normalizeHierarchyText(l.login))
    );
    return allTechnicians
      .filter(t => {
        const extractedLid = extractLeaderIdFromTechId(t.id);
        if (t.leaderId) {
          return allowedNormIdSet.has(normalizeHierarchyText(t.leaderId));
        }
        if (extractedLid) {
          return allowedNormIdSet.has(normalizeHierarchyText(extractedLid));
        }
        if (t.leaderLogin && allowedLoginSet.has(normalizeHierarchyText(t.leaderLogin))) {
          return true;
        }
        return false;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [currentUser, isAdmin, adminViewScope, allTechnicians, activeLeaderIds, leadersList]);

  const leaderNameByTechId = useMemo<Record<string, string>>(() => {
    const isConsolidatedCoord = isCoordinator && selectedSupervisorId === COORD_ALL_SUPERVISORS_SCOPE;
    if (activeLeaderIds.length <= 1 && !isConsolidatedCoord && !(isAdmin && adminViewScope === 'all')) return {};
    const leaderLookup = new Map(leadersList.map(l => [l.id, l.name]));
    const map: Record<string, string> = {};
    visibleTechnicians.forEach(t => {
      const lid = t.leaderId || extractLeaderIdFromTechId(t.id);
      if (lid && leaderLookup.has(lid)) {
        map[t.id] = leaderLookup.get(lid)!;
      }
    });
    return map;
  }, [activeLeaderIds.length, isCoordinator, selectedSupervisorId, isAdmin, adminViewScope, leadersList, visibleTechnicians]);

  const visibleTechIds = useMemo<Set<string>>(() => {
    return new Set(visibleTechnicians.map(t => t.id));
  }, [visibleTechnicians]);

  const visibleSchedules = useMemo<Record<string, TechnicianSchedule>>(() => {
    if (visibleTechIds.size === 0) return {};
    const scoped: Record<string, TechnicianSchedule> = {};
    for (const techId of visibleTechIds) {
      if (schedules[techId]) {
        scoped[techId] = schedules[techId];
      }
    }
    return scoped;
  }, [schedules, visibleTechIds]);

  const visibleOffRequests = useMemo<OffRequest[]>(() => {
    if (visibleTechIds.size === 0) return [];
    return offRequests.filter(r => visibleTechIds.has(r.technicianId));
  }, [offRequests, visibleTechIds]);

  const pendingRequests = useMemo(() => {
    return visibleOffRequests.filter(r => r.status === 'pendente');
  }, [visibleOffRequests]);

  const activeDdds = useMemo<number[]>(() => {
    return Array.from(new Set(visibleTechnicians.filter(t => t.active !== false).map(t => t.ddd))).sort((a, b) => a - b);
  }, [visibleTechnicians]);

  // 6. Dynamic Date Array strictly restricted to Current Month and Next Month
  const dates = useMemo(() => {
    const { currentYear, currentMonth, allowedMonthSet } = getCurrentAndNextMonthWindow();
    return generateDateRange(currentYear, currentMonth, 2).filter(d => allowedMonthSet.has(d.slice(0, 7)));
  }, []);

  // Active View Tab
  const [activeTab, setActiveTab] = useState<AppTab>('matrix');

  // Shared Global Selection States
  const [selectedTechId, setSelectedTechId] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentAndNextMonthWindow().currentMonthKey);

  useEffect(() => {
    if (currentUser?.role === 'technician') {
      const targetName = normalizeName(currentUser.name || '');
      const matched = visibleTechnicians.find(t =>
        (currentUser.technicianId && t.id === currentUser.technicianId) ||
        (currentUser.id && t.id === currentUser.id) ||
        (currentUser.login && t.login && t.login.toLowerCase() === currentUser.login.toLowerCase()) ||
        (targetName && normalizeName(t.name) === targetName)
      );
      setSelectedTechId(matched?.id || currentUser.technicianId || '');
    } else if (visibleTechnicians.length > 0) {
      if (!selectedTechId || !visibleTechIds.has(selectedTechId)) {
        setSelectedTechId(visibleTechnicians[0].id);
      }
    } else {
      if (selectedTechId) setSelectedTechId('');
    }
  }, [currentUser, visibleTechnicians, visibleTechIds, selectedTechId]);

  // Modals
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [isRequestsOpen, setIsRequestsOpen] = useState(false);
  const [isTeamCsvModalOpen, setIsTeamCsvModalOpen] = useState(false);
  const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false);
  const [selectedTechForRequests, setSelectedTechForRequests] = useState<string | undefined>(undefined);
  const [selectedDateForRequests, setSelectedDateForRequests] = useState<string | undefined>(undefined);
  const [isAtestadoModalOpen, setIsAtestadoModalOpen] = useState(false);
  const [isBancoHorasModalOpen, setIsBancoHorasModalOpen] = useState(false);
  const [techForAtestado, setTechForAtestado] = useState<Technician | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Banco de Horas State (loaded across activeLeaderIds)
  const [bancoHorasRecords, setBancoHorasRecords] = useState<BancoHorasRecord[]>([]);

  useEffect(() => {
    if (activeLeaderIds.length === 0) {
      setBancoHorasRecords([]);
      return;
    }
    const merged: BancoHorasRecord[] = [];
    for (const lid of activeLeaderIds) {
      try {
        const saved = localStorage.getItem(`${STORAGE_KEY_BANCO_HORAS_PREFIX}${lid}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) merged.push(...parsed);
        }
      } catch (e) {
        console.error('Failed reading leader banco_horas from localStorage', e);
      }
    }
    setBancoHorasRecords(merged);
  }, [activeLeaderIds]);

  useEffect(() => {
    if (!singleEditableLeaderId) return;
    try {
      localStorage.setItem(
        `${STORAGE_KEY_BANCO_HORAS_PREFIX}${singleEditableLeaderId}`,
        JSON.stringify(bancoHorasRecords)
      );
    } catch (e) {
      console.error('Failed to save banco_horas', e);
    }
  }, [bancoHorasRecords, singleEditableLeaderId]);

  const visibleBancoHoras = useMemo<BancoHorasRecord[]>(() => {
    if (visibleTechnicians.length === 0) return [];
    return bancoHorasRecords.filter(r => {
      const recMat = String(r.matricula || '').trim();
      const recName = String(r.nome_colaborador || (r as any).nome || '').trim();
      return visibleTechnicians.some(tech =>
        (recMat && (recMat === tech.id || (tech.matricula && recMat === tech.matricula))) ||
        isCollaboratorNameMatch(tech.name, recName)
      );
    });
  }, [bancoHorasRecords, visibleTechnicians]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  // Atestados State (hydrates metadata from localStorage safely & full fileData from IndexedDB/Supabase)
  const [atestados, setAtestados] = useState<Atestado[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ATESTADOS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          if (saved.length > 350_000) {
            saveAtestadosToLocalStorage(parsed);
          }
          return parsed;
        }
      }
    } catch (e) {
      console.error('Failed reading atestados from localStorage', e);
    }
    return [];
  });

  useEffect(() => {
    let active = true;
    loadAtestadosFromIndexedDb().then(idbItems => {
      if (!active || idbItems.length === 0) return;
      setAtestados(prev => {
        if (prev.length === 0) return idbItems;
        const idbById = new Map(idbItems.map(item => [item.id, item]));
        let changed = false;
        const merged = prev.map(item => {
          const idbMatch = idbById.get(item.id);
          if (idbMatch && !item.fileData && idbMatch.fileData) {
            changed = true;
            return { ...item, fileData: idbMatch.fileData };
          }
          return item;
        });
        return changed ? merged : prev;
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const visibleAtestados = useMemo<Atestado[]>(() => {
    if (visibleTechIds.size === 0) return [];
    return atestados.filter(a => visibleTechIds.has(a.technicianId));
  }, [atestados, visibleTechIds]);

  // Persistence Effects
  useEffect(() => {
    saveAtestadosToLocalStorage(atestados);
    saveAtestadosToIndexedDb(atestados);
  }, [atestados]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_TECHS, JSON.stringify(allTechnicians));
      const byLeader = new Map<string, Technician[]>();
      allTechnicians.forEach(t => {
        if (!t.leaderId) return;
        const list = byLeader.get(t.leaderId) || [];
        list.push(t);
        byLeader.set(t.leaderId, list);
      });

      const existingLeaderTeamKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(STORAGE_KEY_LEADER_TEAM_PREFIX)) {
          existingLeaderTeamKeys.push(key);
        }
      }
      existingLeaderTeamKeys.forEach(key => {
        const lid = key.slice(STORAGE_KEY_LEADER_TEAM_PREFIX.length);
        if (!byLeader.has(lid)) {
          localStorage.setItem(key, JSON.stringify([]));
        }
      });

      byLeader.forEach((team, lid) => {
        localStorage.setItem(`${STORAGE_KEY_LEADER_TEAM_PREFIX}${lid}`, JSON.stringify(team));
      });
    } catch (e) {
      console.error('Failed to save techs', e);
    }
  }, [allTechnicians]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
    } catch (e) {
      console.error('Failed to save users', e);
    }
  }, [users]);

  useEffect(() => {
    try {
      if (currentUser) {
        localStorage.setItem(STORAGE_KEY_AUTH_USER, JSON.stringify(currentUser));
      } else {
        localStorage.removeItem(STORAGE_KEY_AUTH_USER);
      }
    } catch (e) {
      console.error('Failed to save auth user', e);
    }
  }, [currentUser]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PERIOD, JSON.stringify(period));
    } catch (e) {
      console.error('Failed to save period', e);
    }
  }, [period]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_REQUESTS, JSON.stringify(offRequests));
    } catch (e) {
      console.error('Failed to save requests', e);
    }
  }, [offRequests]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SCHEDULE, JSON.stringify(schedules));
      const techLeaderMap = new Map<string, string>();
      allTechnicians.forEach(t => {
        if (t.id && t.leaderId) techLeaderMap.set(t.id, t.leaderId);
      });
      const schedByLeader = new Map<string, Record<string, TechnicianSchedule>>();
      Object.entries(schedules).forEach(([techId, techSched]) => {
        const lid = techLeaderMap.get(techId) || extractLeaderIdFromTechId(techId);
        if (!lid) return;
        const bucket = schedByLeader.get(lid) || {};
        bucket[techId] = techSched;
        schedByLeader.set(lid, bucket);
      });
      schedByLeader.forEach((bucket, lid) => {
        localStorage.setItem(`${STORAGE_KEY_LEADER_SCHEDULE_PREFIX}${lid}`, JSON.stringify(bucket));
      });
    } catch (e) {
      console.error('Failed to save schedules', e);
    }
  }, [schedules, allTechnicians]);

  // Real-time Validation Audit (strictly scoped to visibleTechnicians & visibleSchedules)
  const auditResult = useMemo(() => {
    return validateSchedule(visibleTechnicians, visibleSchedules, dates, visibleOffRequests);
  }, [visibleTechnicians, visibleSchedules, dates, visibleOffRequests]);

  // Normalize folga records from Supabase
  const normalizeFolga = useCallback((row: any): OffRequest => ({
    id: String(row.id || `req-${Date.now()}`),
    technicianId: String(row.id_usuario || row.technicianId || row.technician_id || ''),
    date: String(row.data_desejada || row.date || ''),
    reasonCategory: (row.motivo || row.reasonCategory || 'pessoal') as any,
    notes: Array.isArray(row.notes)
      ? row.notes
      : typeof row.observacoes === 'string'
      ? row.observacoes.split(' | ').filter(Boolean)
      : Array.isArray(row.observacoes)
      ? row.observacoes
      : [row.motivo || row.observacoes || row.notes || 'Solicitação de folga'],
    priority: (row.priority || 'alta') as any,
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    status: (row.status === 'aprovado' || row.status === 'atendido')
      ? 'aprovado'
      : (row.status === 'reprovado' || row.status === 'recusado')
      ? 'reprovado'
      : 'pendente'
  }), []);

  // Fetch Banco de Horas scoped to visibleTechnicians
  const fetchBancoHoras = useCallback(async () => {
    if (visibleTechnicians.length === 0) return;
    try {
      const { data: bhData, error: bhError } = await supabase.from(SUPABASE_TABLES.banco_horas).select('*');
      if (bhData && Array.isArray(bhData) && !bhError) {
        const normalized = bhData.map(normalizeBancoHorasRecord);
        const scoped = normalized.filter(r => {
          const recMat = String(r.matricula || '').trim();
          const recName = String(r.nome_colaborador || '').trim();
          return visibleTechnicians.some(tech =>
            (recMat && (recMat === tech.id || (tech.matricula && recMat === tech.matricula))) ||
            isCollaboratorNameMatch(tech.name, recName)
          );
        });
        if (scoped.length > 0) {
          setBancoHorasRecords(scoped);
        }
      }
    } catch (err) {
      console.error('Erro ao buscar banco_horas no Supabase:', err);
    }
  }, [visibleTechnicians]);

  const fetchBancoHorasRef = useRef(fetchBancoHoras);
  fetchBancoHorasRef.current = fetchBancoHoras;

  useEffect(() => {
    fetchBancoHoras();
  }, [fetchBancoHoras]);

  useEffect(() => {
    const handleBancoHorasUpdated = () => {
      fetchBancoHoras();
    };
    window.addEventListener('banco-horas-updated', handleBancoHorasUpdated);
    return () => {
      window.removeEventListener('banco-horas-updated', handleBancoHorasUpdated);
    };
  }, [fetchBancoHoras]);

  // Real-time synchronization using Supabase
  const fetchData = useCallback(async (): Promise<boolean> => {
    const fetchStartedAt = Date.now();
    try {
      fetchBancoHorasRef.current();

      // A. Fetch Off Requests & Atestados from solicitacoes_folga
      const { data: folgas, error: folgasError } = await supabase.from(SUPABASE_TABLES.solicitacoes_folga).select('*');
      if (isMissingTableError(folgasError)) {
        setMissingCloudTables(true);
      }
      if (folgas && Array.isArray(folgas) && !folgasError) {
        const normalRequests: OffRequest[] = [];
        const cloudAtestados: Atestado[] = [];

        folgas.forEach((row: any) => {
          const isAtestado = row.status === 'atestado' ||
            (typeof row.motivo === 'string' && row.motivo.includes('atestado_medico'));

          if (isAtestado) {
            try {
              const parsed = JSON.parse(row.motivo);
              if (parsed) {
                cloudAtestados.push({
                  id: String(row.id),
                  technicianId: String(parsed.technicianId || row.id_usuario),
                  technicianName: String(parsed.technicianName || row.nome_colaborador || ''),
                  ddd: Number(parsed.ddd) || 13,
                  dataAtestado: String(parsed.dataAtestado || row.data_desejada),
                  mesReferencia: String(parsed.mesReferencia || (row.data_desejada ? row.data_desejada.substring(0, 7) : '')),
                  diasAfastamento: Number(parsed.diasAfastamento || 1),
                  medicoOuClinica: parsed.medicoOuClinica,
                  cid: parsed.cid,
                  observacoes: parsed.observacoes,
                  fileName: parsed.fileName || 'atestado.pdf',
                  fileType: parsed.fileType || 'application/pdf',
                  fileData: parsed.fileData || '',
                  fileSize: parsed.fileSize,
                  createdAt: parsed.createdAt || row.created_at || new Date().toISOString()
                });
                return;
              }
            } catch (e) {
              console.warn('Error parsing atestado from solicitacoes_folga:', e);
            }
          }
          normalRequests.push(normalizeFolga(row));
        });

        setOffRequests(normalRequests);

        setAtestados(() => {
          const uniqueMap = new Map<string, Atestado>();
          cloudAtestados.forEach(att => {
            const uniqueKey = `${att.technicianId}__${att.dataAtestado}__${att.fileName}`;
            if (!uniqueMap.has(att.id) && !uniqueMap.has(uniqueKey)) {
              uniqueMap.set(att.id, att);
              uniqueMap.set(uniqueKey, att);
            }
          });
          return Array.from(new Set(uniqueMap.values())).sort((a, b) =>
            (b.createdAt || b.dataAtestado).localeCompare(a.createdAt || a.dataAtestado)
          );
        });
      }

      // B. Fetch Users from usuarios (preserve Master Admin, Registered Leaders & scoped Technicians)
      const { data: usersData, error: usersError } = await supabase.from(SUPABASE_TABLES.usuarios).select('*');
      const recoveredRemoteTechs: Technician[] = [];

      if (usersError) {
        if (isMissingTableError(usersError)) {
          setMissingCloudTables(true);
        }
        return false;
      }

      setMissingCloudTables(false);

      if (usersData && Array.isArray(usersData)) {
        const deletedSet = new Set<string>(deletedLeaderIdsRef.current);

        const adminRow = usersData.find((r: any) => r?.id === 'admin');
        if (!adminRow || adminRow.nome !== ADMIN_USER.name || String(adminRow.pin) !== ADMIN_USER.pin) {
          upsertRegionalUsers([
            {
              id: 'admin',
              nome: ADMIN_USER.name,
              role: 'admin',
              pin: ADMIN_USER.pin,
              primeiro_acesso: false,
              login: ADMIN_USER.login,
              funcao: ADMIN_USER.funcao,
              active: true
            }
          ]);
        }

        // One-time cleanup of legacy pre-seeded leaders/techs in Supabase (without touching new Admin-registered leaders)
        const isLegacyRowId = (rowId: string): boolean => {
          if (LEGACY_DEFAULT_LEADER_IDS.has(rowId)) return true;
          const lid = extractLeaderIdFromTechId(rowId);
          return Boolean(lid && LEGACY_DEFAULT_LEADER_IDS.has(lid));
        };

        if (needsRemoteLegacyCleanupRef.current) {
          needsRemoteLegacyCleanupRef.current = false;
          const legacyRowsToDelete = usersData
            .map((r: any) => String(r?.id || ''))
            .filter(id => id && isLegacyRowId(id));
          if (legacyRowsToDelete.length > 0) {
            supabase.from(SUPABASE_TABLES.usuarios).delete().in('id', legacyRowsToDelete).then();
            supabase.from(SUPABASE_TABLES.escalas).delete().in('id_usuario', legacyRowsToDelete).then();
          }
        }

        const remoteTechsByLeader = new Set<string>();
        usersData.forEach((row: any) => {
          const rowId = String(row?.id || '');
          const isTech = row?.role === 'tecnico' || row?.role === 'technician' || rowId.startsWith('tech__');
          if (isTech) {
            const lid = row?.leader_id || extractLeaderIdFromTechId(rowId);
            if (lid) remoteTechsByLeader.add(lid);
          }
        });

        setUsers(prev => {
          const combinedMap = new Map<string, AppUser>(prev.map(u => [u.id, u]));

          usersData.forEach((row: any) => {
            if (!row || !row.id) return;
            const rowId = String(row.id);
            if (rowId === 'admin') {
              combinedMap.set('admin', { ...ADMIN_USER });
              return;
            }
            if (row.role === 'viewer' || deletedSet.has(rowId) || isLegacyRowId(rowId)) {
              return;
            }

            const existing = combinedMap.get(rowId);
            const defaultSeed = DEFAULT_LEADER_MAP[rowId];
            const isLeaderRow = row.role === 'leader' || rowId.startsWith('leader_');
            const isTechRow = row.role === 'tecnico' || row.role === 'technician' || rowId.startsWith('tech__');

            const localPinEntry = recentLocalPinUpdatesRef.current.get(rowId);
            const preserveLocalPin = Boolean(
              localPinEntry &&
                (localPinEntry.updatedAt >= fetchStartedAt ||
                  (Date.now() - localPinEntry.updatedAt < PIN_GUARD_TTL_MS &&
                    (String(row.pin || '') !== localPinEntry.pin || row.primeiro_acesso !== false)))
            );

            if (isLeaderRow) {
              const recoveredLogin =
                row.login || existing?.login || defaultSeed?.login || rowId.replace(/^leader_/, '');
              const pinVal = preserveLocalPin ? localPinEntry!.pin : String(row.pin || existing?.pin || '1234');
              const primeiroAcesso = preserveLocalPin
                ? false
                : row.primeiro_acesso !== undefined
                ? Boolean(row.primeiro_acesso)
                : (existing?.primeiro_acesso ?? pinVal === '1234');
              combinedMap.set(rowId, {
                ...existing,
                id: rowId,
                name: row.nome || row.name || existing?.name || defaultSeed?.name || recoveredLogin,
                funcao: row.funcao || existing?.funcao || defaultSeed?.funcao || 'LÍDER',
                login: recoveredLogin,
                matricula: row.matricula || existing?.matricula,
                phone: row.telefone || row.phone || existing?.phone,
                ddd: row.ddd ? Number(row.ddd) : existing?.ddd,
                role: 'leader',
                pin: pinVal,
                defaultPin: existing?.defaultPin || defaultSeed?.defaultPin || '1234',
                primeiro_acesso: primeiroAcesso,
                isFirstLogin: primeiroAcesso,
                hasImportedTeam:
                  existing?.hasImportedTeam ||
                  remoteTechsByLeader.has(rowId) ||
                  allTechnicians.some(t => t.leaderId === rowId),
                active: row.active !== undefined ? Boolean(row.active) : (existing?.active ?? true)
              });
            } else if (isTechRow && (existing || rowId.startsWith('tech__') || row.leader_id || row.matricula || row.login)) {
              const leaderId = row.leader_id || existing?.leaderId || extractLeaderIdFromTechId(rowId);
              const extractedIdCred = rowId.startsWith('tech__') ? rowId.split('__').slice(2).join('__') : '';
              const pinVal = preserveLocalPin ? localPinEntry!.pin : String(row.pin || existing?.pin || '1234');
              const primeiroAcesso = preserveLocalPin
                ? false
                : row.primeiro_acesso !== undefined
                ? Boolean(row.primeiro_acesso)
                : (pinVal === '1234');
              const techName = row.nome || row.name || existing?.name || 'Colaborador';
              const techLogin =
                row.login ||
                existing?.login ||
                (extractedIdCred && !/^\d+$/.test(extractedIdCred) ? extractedIdCred : '') ||
                makeSlug(techName || rowId).replace(/_/g, '.');
              const techMatricula =
                row.matricula ||
                existing?.matricula ||
                (/^\d+$/.test(extractedIdCred) ? extractedIdCred : '');
              const techFuncao = row.funcao || existing?.funcao || 'Técnico remoto';
              const techPhone = row.telefone || row.phone || existing?.phone;
              const techDdd = row.ddd ? Number(row.ddd) : existing?.ddd || 13;
              const techActive = row.active !== undefined ? Boolean(row.active) : existing?.active !== false;

              if (!isLeadershipFuncao(techFuncao)) {
                combinedMap.set(rowId, {
                  ...existing,
                  id: rowId,
                  name: techName,
                  login: techLogin,
                  role: 'technician',
                  pin: pinVal,
                  primeiro_acesso: primeiroAcesso,
                  isFirstLogin: primeiroAcesso,
                  technicianId: rowId,
                  leaderId,
                  funcao: techFuncao,
                  matricula: techMatricula || undefined,
                  phone: techPhone,
                  ddd: techDdd,
                  active: techActive
                });
              }
              if (leaderId && !deletedSet.has(leaderId) && !LEGACY_DEFAULT_LEADER_IDS.has(leaderId)) {
                recoveredRemoteTechs.push({
                  id: rowId,
                  leaderId,
                  name: techName,
                  funcao: techFuncao,
                  login: techLogin,
                  matricula: techMatricula,
                  phone: techPhone,
                  ddd: techDdd,
                  active: techActive,
                  shiftHours: row.shift_hours || '08:00 AS 16:20'
                });
              }
            }
          });

          combinedMap.set('admin', { ...ADMIN_USER });
          return Array.from(combinedMap.values());
        });
      }

      // C. Fetch Schedule Shifts from escalas (only >= 2026-11) with full pagination
      const escalasData: any[] = [];
      let escalasError: any = null;
      const pageSize = 1000;
      for (let from = 0; from < 20000; from += pageSize) {
        const { data: pageRows, error: pageError } = await supabase
          .from(SUPABASE_TABLES.escalas)
          .select('*')
          .gte('data', '2026-11-01')
          .order('updated_at', { ascending: false })
          .range(from, from + pageSize - 1);

        if (pageError) {
          escalasError = pageError;
          break;
        }
        if (!pageRows || pageRows.length === 0) break;
        escalasData.push(...pageRows);
        if (pageRows.length < pageSize) break;
      }

      if (isMissingTableError(escalasError)) {
        setMissingCloudTables(true);
      }

      const recoveredHoursByTechId = new Map<string, string>();
      if (escalasData.length > 0 && !escalasError) {
        setSchedules(prev => {
          const next: Record<string, TechnicianSchedule> = { ...prev };
          let detectedRegime: '6x1' | '5x2' | undefined;
          const seenTechDates = new Set<string>();

          escalasData.forEach((row: any) => {
            const techId = row.id_usuario;
            const date = row.data;
            if (!date || date.slice(0, 7) < '2026-11' || !techId) return;

            if (row.horario && !recoveredHoursByTechId.has(techId)) {
              recoveredHoursByTechId.set(techId, String(row.horario));
            }

            const key = `${techId}__${date}`;
            if (seenTechDates.has(key)) return;
            seenTechDates.add(key);

            const rawShift = row.legenda_dia || 'TB';
            const shift: ShiftType = rawShift === 'T' ? 'TB' : rawShift === 'F' ? 'FG' : rawShift;

            if (row.tipo_escala === '6x1' || row.tipo_escala === '5x2') {
              detectedRegime = row.tipo_escala;
            }

            if (!next[techId]) {
              next[techId] = { technicianId: techId, days: {} };
            }
            next[techId].days[date] = {
              date,
              shift,
              manualOverride: false,
              notes: row.horario || undefined
            };
          });

          if (detectedRegime) {
            setPeriod(p => ({ ...p, regime: detectedRegime }));
          }

          return next;
        });
      }

      if (recoveredRemoteTechs.length > 0) {
        setAllTechnicians(prev => {
          const existingMap = new Map(prev.map(t => [t.id, t]));
          let changed = false;
          recoveredRemoteTechs.forEach(rt => {
            const existingTech = existingMap.get(rt.id);
            const shiftHours = recoveredHoursByTechId.get(rt.id) || rt.shiftHours || existingTech?.shiftHours;
            if (!existingTech) {
              existingMap.set(rt.id, { ...rt, shiftHours });
              changed = true;
            } else if (
              (rt.login && rt.login !== existingTech.login) ||
              (rt.matricula && rt.matricula !== existingTech.matricula) ||
              (rt.name && rt.name !== existingTech.name) ||
              (rt.phone && rt.phone !== existingTech.phone) ||
              (rt.funcao && rt.funcao !== existingTech.funcao) ||
              rt.ddd !== existingTech.ddd ||
              rt.active !== existingTech.active
            ) {
              existingMap.set(rt.id, {
                ...existingTech,
                name: rt.name || existingTech.name,
                login: rt.login || existingTech.login,
                matricula: rt.matricula || existingTech.matricula,
                funcao: rt.funcao || existingTech.funcao,
                phone: rt.phone || existingTech.phone,
                ddd: rt.ddd || existingTech.ddd,
                active: rt.active,
                shiftHours
              });
              changed = true;
            }
          });
          return changed ? Array.from(existingMap.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) : prev;
        });
      }
      return true;
    } catch (err) {
      console.error('Error fetching initial data from Supabase:', err);
      return false;
    }
  }, [normalizeFolga]);

  useEffect(() => {
    fetchData();

    const channel = supabase.channel('realtime_sync_regional_spi')
      .on('postgres_changes', { event: '*', schema: 'public', table: SUPABASE_TABLES.solicitacoes_folga }, payload => {
        const row: any = payload.new;
        const oldRow: any = payload.old;

        if (payload.eventType === 'INSERT' && row) {
          if (row.status === 'atestado' || (typeof row.motivo === 'string' && row.motivo.includes('atestado_medico'))) {
            try {
              const parsed = JSON.parse(row.motivo);
              const newAtt: Atestado = {
                id: String(row.id),
                technicianId: String(parsed.technicianId || row.id_usuario),
                technicianName: String(parsed.technicianName || row.nome_colaborador || ''),
                ddd: Number(parsed.ddd) || 13,
                dataAtestado: String(parsed.dataAtestado || row.data_desejada),
                mesReferencia: String(parsed.mesReferencia || (row.data_desejada ? row.data_desejada.substring(0, 7) : '')),
                diasAfastamento: Number(parsed.diasAfastamento || 1),
                medicoOuClinica: parsed.medicoOuClinica,
                cid: parsed.cid,
                observacoes: parsed.observacoes,
                fileName: parsed.fileName || 'atestado.pdf',
                fileType: parsed.fileType || 'application/pdf',
                fileData: parsed.fileData || '',
                fileSize: parsed.fileSize,
                createdAt: parsed.createdAt || row.created_at || new Date().toISOString()
              };
              setAtestados(prev => [newAtt, ...prev.filter(a => a.id !== newAtt.id)]);
              return;
            } catch (e) {
              console.warn('Realtime parse atestado error:', e);
            }
          }
          const newReq = normalizeFolga(row);
          setOffRequests(prev => [...prev.filter(r => r.id !== newReq.id), newReq]);
        } else if (payload.eventType === 'UPDATE' && row) {
          if (row.status === 'atestado' || (typeof row.motivo === 'string' && row.motivo.includes('atestado_medico'))) {
            try {
              const parsed = JSON.parse(row.motivo);
              const updatedAtt: Atestado = {
                id: String(row.id),
                technicianId: String(parsed.technicianId || row.id_usuario),
                technicianName: String(parsed.technicianName || row.nome_colaborador || ''),
                ddd: Number(parsed.ddd) || 13,
                dataAtestado: String(parsed.dataAtestado || row.data_desejada),
                mesReferencia: String(parsed.mesReferencia || (row.data_desejada ? row.data_desejada.substring(0, 7) : '')),
                diasAfastamento: Number(parsed.diasAfastamento || 1),
                medicoOuClinica: parsed.medicoOuClinica,
                cid: parsed.cid,
                observacoes: parsed.observacoes,
                fileName: parsed.fileName || 'atestado.pdf',
                fileType: parsed.fileType || 'application/pdf',
                fileData: parsed.fileData || '',
                fileSize: parsed.fileSize,
                createdAt: parsed.createdAt || row.created_at || new Date().toISOString()
              };
              setAtestados(prev => prev.map(a => a.id === updatedAtt.id ? updatedAtt : a));
              return;
            } catch (e) {
              console.warn('Realtime update atestado error:', e);
            }
          }
          const updatedReq = normalizeFolga(row);
          setOffRequests(prev => prev.map(r => r.id === updatedReq.id ? updatedReq : r));
        } else if (payload.eventType === 'DELETE' && oldRow) {
          const deletedId = String(oldRow.id);
          if (deletedId) {
            setOffRequests(prev => prev.filter(r => r.id !== deletedId));
            setAtestados(prev => prev.filter(a => a.id !== deletedId));
          }
        } else {
          fetchData();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: SUPABASE_TABLES.escalas }, payload => {
        if (isSavingCloudRef.current) return;
        const newRecord: any = payload.new;
        if (newRecord) {
          const techId = newRecord.id_usuario;
          const date = newRecord.data;
          const rawShift = newRecord.legenda_dia;
          const shift = (rawShift === 'T' ? 'TB' : rawShift === 'F' ? 'FG' : rawShift || 'TB') as ShiftType;
          const notes = newRecord.horario;

          if (techId && date && date.slice(0, 7) >= '2026-11') {
            setSchedules(prev => {
              const currentTech = prev[techId] || { technicianId: techId, days: {} };
              return {
                ...prev,
                [techId]: {
                  ...currentTech,
                  days: {
                    ...currentTech.days,
                    [date]: {
                      date,
                      shift,
                      manualOverride: false,
                      notes: notes || currentTech.days[date]?.notes
                    }
                  }
                }
              };
            });
          }
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: SUPABASE_TABLES.usuarios }, payload => {
        if (payload.new) {
          const row: any = payload.new;
          if (row.id === 'admin') return;
          const rowId = String(row.id || '');
          const localPinEntry = recentLocalPinUpdatesRef.current.get(rowId);
          const preserveLocalPin = Boolean(
            localPinEntry &&
              Date.now() - localPinEntry.updatedAt < PIN_GUARD_TTL_MS &&
              (String(row.pin || '') !== localPinEntry.pin || row.primeiro_acesso !== false)
          );
          const isLeaderRow = row.role === 'leader' || rowId.startsWith('leader_');
          const leaderId = row.leader_id || extractLeaderIdFromTechId(rowId);

          setUsers(prev => {
            const exists = prev.some(u => u.id === rowId);
            if (!exists) {
              const newUser: AppUser = {
                id: rowId,
                name: row.nome || row.name || 'Colaborador',
                login: row.login || rowId.replace(/^leader_/, ''),
                matricula: row.matricula || undefined,
                funcao: row.funcao || (isLeaderRow ? 'LÍDER' : 'Técnico remoto'),
                phone: row.telefone || row.phone || undefined,
                ddd: row.ddd ? Number(row.ddd) : 13,
                role: isLeaderRow ? 'leader' : 'technician',
                leaderId: isLeaderRow ? undefined : leaderId,
                technicianId: isLeaderRow ? undefined : rowId,
                pin: preserveLocalPin ? localPinEntry!.pin : String(row.pin || '1234'),
                primeiro_acesso: preserveLocalPin ? false : (row.primeiro_acesso ?? true),
                isFirstLogin: preserveLocalPin ? false : (row.primeiro_acesso ?? true),
                active: row.active !== undefined ? Boolean(row.active) : true
              };
              return [...prev, newUser];
            }
            return prev.map(u =>
              u.id === rowId
                ? {
                    ...u,
                    name: row.nome || row.name || u.name,
                    login: row.login || u.login,
                    matricula: row.matricula || u.matricula,
                    funcao: row.funcao || u.funcao,
                    phone: row.telefone || row.phone || u.phone,
                    ddd: row.ddd ? Number(row.ddd) : u.ddd,
                    active: row.active !== undefined ? Boolean(row.active) : u.active,
                    pin: preserveLocalPin ? localPinEntry!.pin : String(row.pin || u.pin),
                    primeiro_acesso: preserveLocalPin ? false : (row.primeiro_acesso ?? false),
                    isFirstLogin: preserveLocalPin ? false : (row.primeiro_acesso ?? false)
                  }
                : u
            );
          });
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: SUPABASE_TABLES.banco_horas }, () => {
        fetchBancoHorasRef.current();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchData, normalizeFolga]);

  // Leader Pending Requests Alert Modal
  const [isLeaderAlertOpen, setIsLeaderAlertOpen] = useState<boolean>(false);
  const [hasTriggeredInitialAlert, setHasTriggeredInitialAlert] = useState<boolean>(false);

  const leaderNeedsPasswordChange = Boolean(
    isLeader &&
      ((currentUser?.primeiro_acesso ?? currentUser?.isFirstLogin ?? true) || currentUser?.pin === '1234')
  );
  const leaderOwnTeamExists = Boolean(
    currentUser &&
      allTechnicians.some(
        t =>
          normalizeHierarchyText(t.leaderId) === normalizeHierarchyText(currentUser.id) ||
          normalizeHierarchyText(extractLeaderIdFromTechId(t.id)) === normalizeHierarchyText(currentUser.id)
      )
  );
  const leaderNeedsTeamImport = Boolean(
    isLeader &&
      !leaderNeedsPasswordChange &&
      (!currentUser?.hasImportedTeam || !leaderOwnTeamExists)
  );
  const isLeaderBlockedOnOnboarding = leaderNeedsPasswordChange || leaderNeedsTeamImport;

  useEffect(() => {
    if (isLeader && !isLeaderBlockedOnOnboarding && pendingRequests.length > 0 && !hasTriggeredInitialAlert) {
      setIsLeaderAlertOpen(true);
      setHasTriggeredInitialAlert(true);
    }
  }, [isLeader, isLeaderBlockedOnOnboarding, pendingRequests.length, hasTriggeredInitialAlert]);

  // Reserved logins: Coordinators can list Supervisors in their CSV; Supervisors cannot collide with any Leader login
  const getReservedLoginsForLeader = useCallback(
    (targetLeaderId?: string) => {
      const targetUser = leadersList.find(l => l.id === targetLeaderId);
      const targetIsCoord = isCoordinatorUser(targetUser);
      const set = new Set<string>(['admin']);
      leadersList.forEach(u => {
        if (!u.login) return;
        const clean = u.login.trim().toLowerCase();
        if (targetIsCoord) {
          // A Coordinator imports their Supervisors; block only Admin, self, and other Coordinators
          if (u.id === targetLeaderId || isCoordinatorUser(u)) {
            set.add(clean);
          }
        } else {
          set.add(clean);
        }
      });
      return set;
    },
    [leadersList]
  );

  const leaderTeamStatusMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    leadersList.forEach(l => {
      map[l.id] = Boolean(l.hasImportedTeam) || allTechnicians.some(t => t.leaderId === l.id);
    });
    return map;
  }, [leadersList, allTechnicians]);

  const leaderTeamCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    leadersList.forEach(l => {
      map[l.id] = allTechnicians.filter(t => t.leaderId === l.id).length;
    });
    return map;
  }, [leadersList, allTechnicians]);

  // =========================================================================
  // AUTHENTICATION & ADMIN LEADER MANAGEMENT HANDLERS
  // =========================================================================
  const handleLogin = useCallback((user: AppUser) => {
    hasUserChosenCoordScopeRef.current = false;
    setCurrentUser(user);
    setSelectedSupervisorId('');
    setAdminViewScope('all');
    setCsvTargetLeaderId(null);
    if (user.role === 'technician') {
      setActiveTab('individual');
    } else {
      setActiveTab('matrix');
      setHasTriggeredInitialAlert(false);
    }
  }, []);

  const handleLogout = useCallback(() => {
    hasUserChosenCoordScopeRef.current = false;
    setCurrentUser(null);
    setSelectedSupervisorId('');
    setAdminViewScope('all');
    setCsvTargetLeaderId(null);
    setHasTriggeredInitialAlert(false);
    setIsLeaderAlertOpen(false);
    setIsTeamOpen(false);
    setIsTeamCsvModalOpen(false);
    setIsGeneratorOpen(false);
    setIsRequestsOpen(false);
    setIsWhatsAppOpen(false);
    setIsBancoHorasModalOpen(false);
    setIsAtestadoModalOpen(false);
  }, []);

  const handleUpdateUserPin = useCallback((userId: string, newPin: string) => {
    // Master Admin fixed password cannot be altered by any workflow
    if (userId === 'admin') return;

    recentLocalPinUpdatesRef.current.set(userId, { pin: newPin, updatedAt: Date.now() });
    writeSessionPinGuard(recentLocalPinUpdatesRef.current);

    const targetUser = usersRef.current.find(u => u.id === userId);

    setUsers(prev => {
      const next = prev.map(u =>
        u.id === userId ? { ...u, pin: newPin, primeiro_acesso: false, isFirstLogin: false } : u
      );
      try {
        localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(next));
      } catch (e) {
        console.error('Failed saving users on PIN update:', e);
      }
      return next;
    });

    setCurrentUser(curr => {
      if (curr && curr.id === userId) {
        const updated = { ...curr, pin: newPin, primeiro_acesso: false, isFirstLogin: false };
        try {
          localStorage.setItem(STORAGE_KEY_AUTH_USER, JSON.stringify(updated));
        } catch (e) {
          console.error(e);
        }
        return updated;
      }
      return curr;
    });

    upsertRegionalUsers([
      {
        id: userId,
        nome: targetUser?.name || 'Usuário',
        role: targetUser?.role === 'technician' ? 'tecnico' : (targetUser?.role || 'leader'),
        pin: newPin,
        primeiro_acesso: false,
        login: targetUser?.login || null,
        matricula: targetUser?.matricula || null,
        funcao: targetUser?.funcao || null,
        ddd: targetUser?.ddd || null,
        telefone: targetUser?.phone || null,
        leader_id: targetUser?.leaderId || null,
        active: targetUser?.active !== false
      }
    ]).then(res => {
      if (res.missingTable) {
        setMissingCloudTables(true);
      } else if (!res.ok) {
        console.error('Failed to upsert PIN in Supabase:', res.error);
      }
    });
  }, []);

  // ADM: Create Leader
  const handleCreateLeader = useCallback(
    ({
      name,
      funcao,
      login,
      matricula,
      phone,
      initialPin
    }: {
      name: string;
      funcao?: string;
      login: string;
      matricula: string;
      phone: string;
      initialPin: string;
    }): { ok: boolean; error?: string } => {
      const cleanLogin = login.trim().toLowerCase().replace(/\s+/g, '.');
      const cleanMatricula = matricula.trim();
      if (cleanLogin === 'admin') {
        return { ok: false, error: 'O login "admin" é reservado ao Administrador Geral.' };
      }

      const duplicate = users.some(u => (u.login || '').toLowerCase() === cleanLogin);
      if (duplicate) {
        return { ok: false, error: `Já existe um usuário com o login "${cleanLogin}".` };
      }

      if (
        cleanMatricula &&
        users.some(
          u =>
            u.role === 'leader' &&
            u.matricula &&
            u.matricula.trim().toLowerCase() === cleanMatricula.toLowerCase()
        )
      ) {
        return { ok: false, error: `Já existe um Líder cadastrado com a matrícula "${cleanMatricula}".` };
      }

      let leaderId = buildLeaderId(cleanLogin);
      if (LEGACY_DEFAULT_LEADER_IDS.has(leaderId) || users.some(u => u.id === leaderId)) {
        leaderId = `${leaderId}_${Date.now().toString(36)}`;
      }

      const phoneParsed = extractDddAndPhone(phone || '');

      const newLeader: AppUser = {
        id: leaderId,
        name: name.trim(),
        funcao: funcao?.trim() || 'LÍDER',
        login: cleanLogin,
        matricula: cleanMatricula,
        phone: phoneParsed.valid ? phoneParsed.formatted : phone.trim(),
        ddd: phoneParsed.valid ? phoneParsed.ddd : 13,
        role: 'leader',
        pin: initialPin,
        defaultPin: initialPin,
        primeiro_acesso: true,
        isFirstLogin: true,
        hasImportedTeam: false,
        active: true,
        createdAt: new Date().toISOString()
      };

      setDeletedLeaderIds(prev => prev.filter(id => id !== leaderId));
      setUsers(prev => [...prev, newLeader]);

      upsertRegionalUsers([
        {
          id: newLeader.id,
          nome: newLeader.name,
          role: 'leader',
          pin: newLeader.pin,
          primeiro_acesso: true,
          login: newLeader.login || null,
          matricula: newLeader.matricula || null,
          funcao: newLeader.funcao || 'LÍDER',
          ddd: newLeader.ddd || 13,
          telefone: newLeader.phone || null,
          active: true
        }
      ]).then(res => {
        if (res.missingTable) setMissingCloudTables(true);
        else if (!res.ok) console.warn('Erro ao salvar Líder no Supabase:', res.error);
      });

      showToast(`Líder "${newLeader.name}" cadastrado com sucesso!`);
      return { ok: true };
    },
    [users, showToast]
  );

  // TEAM MODAL: Register Coordenador or Supervisor as standard Leadership user (strictly isolated to own team)
  const handleCreateLeaderFromTeam = useCallback(
    ({
      name,
      funcao,
      login,
      matricula,
      phone,
      ddd,
      initialPin,
      linkToCoordinatorId
    }: {
      name: string;
      funcao: string;
      login: string;
      matricula: string;
      phone: string;
      ddd: DDDNumber;
      initialPin: string;
      linkToCoordinatorId?: string;
    }): { ok: boolean; error?: string } => {
      const cleanLogin = login.trim().toLowerCase().replace(/\s+/g, '.');
      const cleanMatricula = matricula.trim();
      if (!name.trim() || !cleanLogin) {
        return { ok: false, error: 'Nome e Login são obrigatórios.' };
      }
      if (cleanLogin === 'admin') {
        return { ok: false, error: 'O login "admin" é reservado ao Administrador Geral.' };
      }

      const duplicateLogin = users.some(u => (u.login || '').toLowerCase() === cleanLogin);
      if (duplicateLogin) {
        return { ok: false, error: `Já existe um usuário com o login "${cleanLogin}".` };
      }

      if (
        cleanMatricula &&
        users.some(
          u =>
            u.role === 'leader' &&
            u.matricula &&
            u.matricula.trim().toLowerCase() === cleanMatricula.toLowerCase()
        )
      ) {
        return { ok: false, error: `Já existe um Líder cadastrado com a matrícula "${cleanMatricula}".` };
      }

      let leaderId = buildLeaderId(cleanLogin);
      if (LEGACY_DEFAULT_LEADER_IDS.has(leaderId) || users.some(u => u.id === leaderId)) {
        leaderId = `${leaderId}_${Date.now().toString(36)}`;
      }

      const phoneParsed = extractDddAndPhone(phone || '');
      const resolvedDdd: DDDNumber = phoneParsed.valid ? phoneParsed.ddd : ddd || 13;
      const resolvedPhone = phoneParsed.valid ? phoneParsed.formatted : phone.trim();
      const resolvedPin = initialPin || '1234';

      const newLeader: AppUser = {
        id: leaderId,
        name: name.trim(),
        funcao: funcao.trim() || 'Supervisor',
        login: cleanLogin,
        matricula: cleanMatricula,
        phone: resolvedPhone || undefined,
        ddd: resolvedDdd,
        role: 'leader',
        pin: resolvedPin,
        defaultPin: resolvedPin,
        primeiro_acesso: true,
        isFirstLogin: true,
        hasImportedTeam: false,
        active: true,
        createdAt: new Date().toISOString()
      };

      setDeletedLeaderIds(prev => prev.filter(id => id !== leaderId));
      setUsers(prev => [...prev, newLeader]);

      upsertRegionalUsers([
        {
          id: newLeader.id,
          nome: newLeader.name,
          role: 'leader',
          pin: newLeader.pin,
          primeiro_acesso: true,
          login: newLeader.login || null,
          matricula: newLeader.matricula || null,
          funcao: newLeader.funcao || 'Supervisor',
          ddd: newLeader.ddd || 13,
          telefone: newLeader.phone || null,
          active: true
        }
      ]).then(res => {
        if (res.missingTable) setMissingCloudTables(true);
        else if (!res.ok) console.warn('Erro ao salvar Líder no Supabase:', res.error);
      });

      if (linkToCoordinatorId) {
        const coordUser = users.find(u => u.id === linkToCoordinatorId);
        const linkedTechId = buildTechId(linkToCoordinatorId, cleanMatricula || cleanLogin);
        const linkedRow: Technician = {
          id: linkedTechId,
          leaderId: linkToCoordinatorId,
          leaderLogin: coordUser?.login,
          name: newLeader.name,
          funcao: newLeader.funcao || 'Supervisor',
          login: cleanLogin,
          matricula: cleanMatricula,
          ddd: resolvedDdd,
          active: true,
          phone: resolvedPhone || undefined,
          shiftHours: '08:00 AS 16:20'
        };

        setAllTechnicians(prev => {
          const filtered = prev.filter(t => t.id !== linkedTechId);
          return [...filtered, linkedRow].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        });
      }

      showToast(`${newLeader.funcao} "${newLeader.name}" cadastrado(a) no Acesso Liderança / Admin (PIN: ${resolvedPin})!`);
      return { ok: true };
    },
    [users, showToast]
  );

  // ADM: Update Leader Name, Funcao, Login, Matricula & Phone
  const handleUpdateLeader = useCallback(
    (
      leaderId: string,
      {
        name,
        funcao,
        login,
        matricula,
        phone
      }: { name: string; funcao?: string; login: string; matricula?: string; phone?: string }
    ): { ok: boolean; error?: string } => {
      if (leaderId === 'admin') {
        return { ok: false, error: 'O usuário Administrador Mestre é protegido e não pode ser editado.' };
      }
      const cleanLogin = login.trim().toLowerCase().replace(/\s+/g, '.');
      if (!name.trim() || !cleanLogin) {
        return { ok: false, error: 'Nome e Login são obrigatórios.' };
      }
      if (cleanLogin === 'admin') {
        return { ok: false, error: 'O login "admin" é reservado.' };
      }
      const conflict = users.some(u => u.id !== leaderId && (u.login || '').toLowerCase() === cleanLogin);
      if (conflict) {
        return { ok: false, error: `O login "${cleanLogin}" já está em uso.` };
      }

      const cleanMatricula = matricula !== undefined ? matricula.trim() : undefined;
      if (
        cleanMatricula &&
        users.some(
          u =>
            u.id !== leaderId &&
            u.role === 'leader' &&
            u.matricula &&
            u.matricula.trim().toLowerCase() === cleanMatricula.toLowerCase()
        )
      ) {
        return { ok: false, error: `A matrícula "${cleanMatricula}" já está em uso por outro Líder.` };
      }

      const phoneParsed = phone ? extractDddAndPhone(phone) : null;

      setUsers(prev =>
        prev.map(u =>
          u.id === leaderId
            ? {
                ...u,
                name: name.trim(),
                funcao: funcao?.trim() || u.funcao || 'LÍDER',
                login: cleanLogin,
                matricula: cleanMatricula !== undefined ? cleanMatricula : u.matricula,
                phone: phone !== undefined ? (phoneParsed?.valid ? phoneParsed.formatted : phone.trim()) : u.phone,
                ddd: phoneParsed?.valid ? phoneParsed.ddd : u.ddd
              }
            : u
        )
      );
      setAllTechnicians(prev =>
        prev.map(t => (t.leaderId === leaderId ? { ...t, leaderLogin: cleanLogin } : t))
      );

      const existingLeader = users.find(u => u.id === leaderId);
      upsertRegionalUsers([
        {
          id: leaderId,
          nome: name.trim(),
          role: 'leader',
          pin: existingLeader?.pin || '1234',
          primeiro_acesso: existingLeader?.primeiro_acesso ?? true,
          login: cleanLogin,
          matricula: cleanMatricula !== undefined ? cleanMatricula : existingLeader?.matricula || null,
          funcao: funcao?.trim() || existingLeader?.funcao || 'LÍDER',
          ddd: phoneParsed?.valid ? phoneParsed.ddd : existingLeader?.ddd || 13,
          telefone: phone !== undefined ? (phoneParsed?.valid ? phoneParsed.formatted : phone.trim()) : existingLeader?.phone || null,
          active: existingLeader?.active !== false
        }
      ]).then(res => {
        if (res.missingTable) setMissingCloudTables(true);
        else if (!res.ok) console.warn('Erro ao atualizar Líder no Supabase:', res.error);
      });

      showToast('Dados do Líder atualizados!');
      return { ok: true };
    },
    [users, showToast]
  );

  // ADM: Reset Leader Password to a new initial password (triggers First Access again)
  const handleResetLeaderPin = useCallback(
    (leaderId: string, newInitialPin: string) => {
      if (leaderId === 'admin') return;
      recentLocalPinUpdatesRef.current.delete(leaderId);
      writeSessionPinGuard(recentLocalPinUpdatesRef.current);

      setUsers(prev =>
        prev.map(u =>
          u.id === leaderId
            ? {
                ...u,
                pin: newInitialPin,
                defaultPin: newInitialPin,
                primeiro_acesso: true,
                isFirstLogin: true
              }
            : u
        )
      );

      supabase
        .from(SUPABASE_TABLES.usuarios)
        .update({ pin: newInitialPin, primeiro_acesso: true })
        .eq('id', leaderId)
        .then(({ error }) => {
          if (error) console.warn('Erro ao redefinir senha do Líder no Supabase:', error);
        });

      showToast('Senha padrão inicial do Líder redefinida! Troca obrigatória no próximo acesso.');
    },
    [showToast]
  );

  // ADM: Toggle Leader Active
  const handleToggleLeaderActive = useCallback((leaderId: string) => {
    if (leaderId === 'admin') return;
    setUsers(prev =>
      prev.map(u => (u.id === leaderId ? { ...u, active: u.active === false ? true : false } : u))
    );
  }, []);

  // ADM: Delete Leader (and isolate cleanup of their linked team data)
  const handleDeleteLeader = useCallback(
    (leaderId: string) => {
      if (leaderId === 'admin') return;
      const teamIds = allTechnicians.filter(t => t.leaderId === leaderId).map(t => t.id);
      const teamIdSet = new Set(teamIds);

      if (DEFAULT_LEADER_MAP[leaderId]) {
        setDeletedLeaderIds(prev => (prev.includes(leaderId) ? prev : [...prev, leaderId]));
      }
      setAllTechnicians(prev => prev.filter(t => t.leaderId !== leaderId));
      setUsers(prev => prev.filter(u => u.id !== leaderId && u.leaderId !== leaderId));
      setSchedules(prev => {
        const next = { ...prev };
        teamIds.forEach(id => delete next[id]);
        return next;
      });
      setOffRequests(prev => prev.filter(r => !teamIdSet.has(r.technicianId)));
      setAtestados(prev => prev.filter(a => !teamIdSet.has(a.technicianId)));

      try {
        localStorage.removeItem(`${STORAGE_KEY_BANCO_HORAS_PREFIX}${leaderId}`);
        localStorage.removeItem(`${STORAGE_KEY_LEADER_TEAM_PREFIX}${leaderId}`);
        localStorage.removeItem(`${STORAGE_KEY_LEADER_SCHEDULE_PREFIX}${leaderId}`);
      } catch (e) {
        console.warn(e);
      }

      supabase.from(SUPABASE_TABLES.usuarios).delete().eq('id', leaderId).then();
      if (teamIds.length > 0) {
        supabase.from(SUPABASE_TABLES.usuarios).delete().in('id', teamIds).then();
        supabase.from(SUPABASE_TABLES.escalas).delete().in('id_usuario', teamIds).then();
      }

      showToast('Líder e equipe vinculada removidos.');
    },
    [allTechnicians, showToast]
  );

  // LEADER: Import / Reimport Team via CSV (Strictly isolated to this Leader)
  const handleLeaderImportTeam = useCallback(
    (leaderId: string, rows: ParsedTeamRow[]) => {
      const leaderUser = users.find(u => u.id === leaderId) || currentUser;
      const existingTeam = allTechnicians.filter(t => t.leaderId === leaderId);

      // Build lookup maps to preserve IDs, schedules and PINs on re-import
      const byMatricula = new Map<string, Technician>();
      const byLogin = new Map<string, Technician>();
      existingTeam.forEach(t => {
        if (t.matricula) byMatricula.set(t.matricula.trim().toLowerCase(), t);
        if (t.login) byLogin.set(t.login.trim().toLowerCase(), t);
      });

      const newTeam: Technician[] = rows.map(row => {
        const existing =
          byMatricula.get(row.matricula.trim().toLowerCase()) ||
          byLogin.get(row.login.trim().toLowerCase());

        const techId = existing?.id || buildTechId(leaderId, row.matricula || row.login);

        return {
          id: techId,
          leaderId,
          leaderLogin: leaderUser?.login,
          name: row.name,
          funcao: row.funcao,
          login: row.login,
          matricula: row.matricula,
          ddd: row.ddd,
          phone: row.phone,
          active: true,
          shiftHours: existing?.shiftHours || '08:00 AS 16:20'
        };
      });

      const sortedNewTeam = [...newTeam].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

      // Replace ONLY this leader's collaborators inside allTechnicians
      setAllTechnicians(prev => [
        ...prev.filter(t => t.leaderId !== leaderId),
        ...sortedNewTeam
      ]);

      // Auto-register any Coordenador / Supervisor rows in the CSV as Leadership accounts (Acesso Liderança / Admin)
      const autoCreatedLeaders: AppUser[] = [];
      const takenLogins = new Set(
        users.map(u => (u.login || '').trim().toLowerCase()).filter(Boolean)
      );
      const takenLeaderMats = new Set(
        users
          .filter(u => u.role === 'leader' && u.matricula)
          .map(u => u.matricula!.trim().toLowerCase())
      );

      for (const rowTech of sortedNewTeam) {
        if (!isLeadershipFuncao(rowTech.funcao)) continue;
        const cleanLogin = (rowTech.login || '').trim().toLowerCase().replace(/\s+/g, '.');
        const cleanMat = (rowTech.matricula || '').trim().toLowerCase();
        if (!cleanLogin || cleanLogin === 'admin') continue;
        if (takenLogins.has(cleanLogin) || (cleanMat && takenLeaderMats.has(cleanMat))) continue;

        let newLeaderId = buildLeaderId(cleanLogin);
        if (LEGACY_DEFAULT_LEADER_IDS.has(newLeaderId) || users.some(u => u.id === newLeaderId)) {
          newLeaderId = `${newLeaderId}_${Date.now().toString(36)}`;
        }
        takenLogins.add(cleanLogin);
        if (cleanMat) takenLeaderMats.add(cleanMat);

        autoCreatedLeaders.push({
          id: newLeaderId,
          name: rowTech.name,
          funcao: rowTech.funcao || 'Supervisor',
          login: cleanLogin,
          matricula: rowTech.matricula,
          phone: rowTech.phone,
          ddd: rowTech.ddd,
          role: 'leader',
          pin: '1234',
          defaultPin: '1234',
          primeiro_acesso: true,
          isFirstLogin: true,
          hasImportedTeam: false,
          active: true,
          createdAt: new Date().toISOString()
        });
      }

      // Mark leader as having imported their team & include auto-registered leadership users
      setUsers(prev => {
        const updated = prev.map(u => (u.id === leaderId ? { ...u, hasImportedTeam: true } : u));
        return autoCreatedLeaders.length > 0 ? [...updated, ...autoCreatedLeaders] : updated;
      });

      setCurrentUser(curr => {
        if (curr && curr.id === leaderId) {
          const updated = { ...curr, hasImportedTeam: true };
          try {
            localStorage.setItem(STORAGE_KEY_AUTH_USER, JSON.stringify(updated));
          } catch (e) {
            console.error(e);
          }
          return updated;
        }
        return curr;
      });

      // Upsert non-leadership collaborator accounts + auto-created leadership accounts to Supabase usuarios
      const existingUserMap = new Map<string, AppUser>(users.map(u => [u.id, u]));
      const techUserRows: RegionalUserUpsertRow[] = sortedNewTeam
        .filter(t => !isLeadershipFuncao(t.funcao))
        .map(t => {
          const prevUser = existingUserMap.get(t.id);
          return {
            id: t.id,
            nome: t.name,
            role: 'tecnico',
            pin: prevUser?.pin || '1234',
            primeiro_acesso: prevUser?.primeiro_acesso ?? true,
            login: t.login || null,
            matricula: t.matricula || null,
            funcao: t.funcao || 'Técnico remoto',
            ddd: t.ddd || 13,
            telefone: t.phone || null,
            leader_id: t.leaderId || leaderId,
            active: t.active !== false,
            shift_hours: t.shiftHours || null
          };
        });

      const autoLeaderRows: RegionalUserUpsertRow[] = autoCreatedLeaders.map(l => ({
        id: l.id,
        nome: l.name,
        role: 'leader',
        pin: '1234',
        primeiro_acesso: true,
        login: l.login || null,
        matricula: l.matricula || null,
        funcao: l.funcao || 'Supervisor',
        ddd: l.ddd || 13,
        telefone: l.phone || null,
        active: true
      }));

      const supabaseUserUpserts = [...techUserRows, ...autoLeaderRows];
      if (supabaseUserUpserts.length > 0) {
        upsertRegionalUsers(supabaseUserUpserts).then(res => {
          if (res.missingTable) {
            setMissingCloudTables(true);
          } else if (!res.ok) {
            console.warn('Erro ao sincronizar equipe CSV com Supabase:', res.error);
          }
        });
      }

      if (sortedNewTeam.length > 0 && currentUser?.id === leaderId) {
        setSelectedTechId(sortedNewTeam[0].id);
      }
      if (currentUser?.id === leaderId) {
        if (isCoordinatorUser(leaderUser || currentUser)) {
          hasUserChosenCoordScopeRef.current = false;
        }
        setActiveTab('matrix');
      }
      setCsvTargetLeaderId(null);
      setIsTeamCsvModalOpen(false);
      showToast(
        `✅ Equipe de ${leaderUser?.name || 'Líder'} importada com sucesso (${sortedNewTeam.length} integrantes)!`
      );
    },
    [users, currentUser, allTechnicians, showToast]
  );

  // LEADER / ADMIN: Reset Collaborator PIN back to 1234
  const handleResetUserPin = useCallback(
    (techId: string) => {
      if (!hasManagerAccess || (!isAdmin && !visibleTechIds.has(techId))) {
        alert('Acesso negado: Apenas o Líder responsável pela equipe ou Administrador pode resetar senhas dos colaboradores.');
        return;
      }

      let targetUserId = techId;
      if (!users.some(u => u.id === techId)) {
        const techRow = allTechnicians.find(t => t.id === techId);
        if (techRow && isLeadershipFuncao(techRow.funcao)) {
          const normLogin = normalizeHierarchyText(techRow.login);
          const normMat = normalizeHierarchyText(techRow.matricula);
          const matchedLeader = users.find(
            u =>
              u.role === 'leader' &&
              ((normLogin && normalizeHierarchyText(u.login) === normLogin) ||
                (normMat && normalizeHierarchyText(u.matricula) === normMat))
          );
          if (matchedLeader) {
            targetUserId = matchedLeader.id;
          }
        }
      }

      recentLocalPinUpdatesRef.current.delete(targetUserId);
      writeSessionPinGuard(recentLocalPinUpdatesRef.current);

      setUsers(prev =>
        prev.map(u => (u.id === targetUserId ? { ...u, pin: '1234', primeiro_acesso: true, isFirstLogin: true } : u))
      );

      supabase
        .from(SUPABASE_TABLES.usuarios)
        .update({ pin: '1234', primeiro_acesso: true })
        .eq('id', targetUserId)
        .then(({ error }) => {
          if (error) console.error('Failed resetting PIN in Supabase:', error);
        });

      showToast('Senha resetada para o padrão inicial: 1234.');
    },
    [hasManagerAccess, isAdmin, visibleTechIds, users, allTechnicians, showToast]
  );

  // =========================================================================
  // SCHEDULE & OPERATIONAL HANDLERS (STRICTLY SCOPED TO ACTIVE LEADER TEAM)
  // =========================================================================
  const handleUpdateShift = useCallback(
    (techId: string, date: string, shift: ShiftType, notes?: string) => {
      setSchedules(prev => {
        const currentTechSched = prev[techId] || { technicianId: techId, days: {} };
        const updatedDays = {
          ...currentTechSched.days,
          [date]: {
            date,
            shift,
            manualOverride: true,
            notes: notes !== undefined ? notes : currentTechSched.days[date]?.notes
          }
        };
        return {
          ...prev,
          [techId]: {
            ...currentTechSched,
            days: updatedDays
          }
        };
      });

      (async () => {
        try {
          const tech = allTechnicians.find(t => t.id === techId);
          const sel = await supabase.from(SUPABASE_TABLES.escalas).select('id').match({ id_usuario: techId, data: date });
          if (sel.data && sel.data.length > 0) {
            await supabase
              .from(SUPABASE_TABLES.escalas)
              .update({
                legenda_dia: shift,
                tipo_escala: period.regime || '6x1',
                horario: notes || tech?.shiftHours || null,
                updated_at: new Date().toISOString()
              })
              .eq('id', sel.data[0].id);
          } else {
            await supabase.from(SUPABASE_TABLES.escalas).insert([
              {
                id_usuario: techId,
                data: date,
                tipo_escala: period.regime || '6x1',
                legenda_dia: shift,
                horario: notes || tech?.shiftHours || null
              }
            ]);
          }
        } catch (err) {
          console.warn('Failed updating shift in Supabase', err);
        }
      })();
    },
    [allTechnicians, period.regime]
  );

  const handleApplyVacation = useCallback(
    async (techId: string, startDate: string, endDate: string) => {
      if (!techId || !startDate || !endDate || endDate < startDate) return;

      const tech = allTechnicians.find(t => t.id === techId);
      const startObj = parseDateKey(startDate);
      const endObj = parseDateKey(endDate);
      const vacationDates: string[] = [];

      const cursor = new Date(startObj.getTime());
      while (cursor <= endObj && vacationDates.length < 366) {
        vacationDates.push(formatDateKey(cursor));
        cursor.setDate(cursor.getDate() + 1);
      }

      if (vacationDates.length === 0) return;

      const vacationNote = `Férias (Saída: ${formatDateKey(startObj)} - Retorno: ${formatDateKey(endObj)})`;

      setSchedules(prev => {
        const currentTechSched = prev[techId] || { technicianId: techId, days: {} };
        const updatedDays = { ...currentTechSched.days };
        for (const d of vacationDates) {
          updatedDays[d] = {
            date: d,
            shift: 'FR',
            manualOverride: true,
            notes: vacationNote
          };
        }
        return {
          ...prev,
          [techId]: {
            ...currentTechSched,
            days: updatedDays
          }
        };
      });

      try {
        await supabase
          .from(SUPABASE_TABLES.escalas)
          .delete()
          .eq('id_usuario', techId)
          .gte('data', vacationDates[0])
          .lte('data', vacationDates[vacationDates.length - 1]);

        const rows = vacationDates.map(d => ({
          id_usuario: techId,
          data: d,
          tipo_escala: period.regime || '6x1',
          legenda_dia: 'FR',
          horario: tech?.shiftHours || null,
          updated_at: new Date().toISOString()
        }));

        for (let i = 0; i < rows.length; i += 100) {
          const chunk = rows.slice(i, i + 100);
          await supabase.from(SUPABASE_TABLES.escalas).insert(chunk);
        }
      } catch (err) {
        console.warn('Falha ao salvar férias FR no Supabase:', err);
      }

      showToast(
        `✅ Férias (FR) lançadas para ${tech?.name || 'colaborador'}: ${vacationDates.length} dia(s) (${vacationDates[0]} a ${vacationDates[vacationDates.length - 1]})!`
      );
    },
    [allTechnicians, period.regime, showToast]
  );

  const handleAddRequest = useCallback(
    (req: Omit<OffRequest, 'id' | 'createdAt' | 'status'>) => {
      const tech = visibleTechnicians.find(t => t.id === req.technicianId);
      const violation = checkCltConsecutiveWorkViolation(req.technicianId, req.date, visibleSchedules, tech?.name);
      if (violation.hasViolation) {
        showToast(
          `⚠️ Infração CLT: Esta solicitação geraria ${violation.consecutiveDays} dias seguidos de trabalho.`
        );
        return;
      }

      const newReq: OffRequest = {
        ...req,
        id: `req-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        createdAt: new Date().toISOString(),
        status: 'pendente'
      };

      setOffRequests(prev => [...prev.filter(r => r.id !== newReq.id), newReq]);

      const motivoText =
        newReq.reasonCategory + (newReq.notes && newReq.notes.length > 0 ? ` (${newReq.notes.join(' | ')})` : '');
      const payload = {
        id_usuario: newReq.technicianId,
        nome_colaborador: tech?.name || 'Colaborador',
        data_desejada: newReq.date,
        motivo: motivoText,
        status: 'pendente'
      };

      supabase
        .from(SUPABASE_TABLES.solicitacoes_folga)
        .insert([payload])
        .then(({ error }) => {
          if (error) console.error('Erro ao cadastrar folga:', error);
        });

      showToast('✅ Solicitação de folga enviada para análise do líder!');

      if (hasManagerAccess) {
        setIsLeaderAlertOpen(true);
      }
    },
    [visibleTechnicians, visibleSchedules, hasManagerAccess, showToast]
  );

  const handleApproveRequest = useCallback(
    (id: string) => {
      setOffRequests(prevRequests => {
        const req = prevRequests.find(r => r.id === id);
        if (!req) return prevRequests;

        const updatedRequests: OffRequest[] = prevRequests.map(r =>
          r.id === id ? { ...r, status: 'aprovado' as const } : r
        );

        const isReqSat = isSaturday(req.date);
        const isReqSun = isSunday(req.date);

        if (isReqSat || isReqSun) {
          if (isReqSat) {
            const satDate = parseDateKey(req.date);
            const sunDate = new Date(satDate.getTime() + 24 * 60 * 60 * 1000);
            const sundayKey = formatDateKey(sunDate);

            handleUpdateShift(
              req.technicianId,
              req.date,
              'FG',
              `Folga Regular (FG) - Troca Fim de Semana (Aprovada): ${req.notes.join(' | ')}`
            );
            handleUpdateShift(req.technicianId, sundayKey, 'TB', 'Dia Trabalhado (TB) - Troca Fim de Semana (Folga no Sábado)');
          } else {
            const sunDate = parseDateKey(req.date);
            const satDate = new Date(sunDate.getTime() - 24 * 60 * 60 * 1000);
            const saturdayKey = formatDateKey(satDate);

            handleUpdateShift(
              req.technicianId,
              req.date,
              'FG',
              `Folga Regular (FG) - Troca Fim de Semana (Aprovada): ${req.notes.join(' | ')}`
            );
            handleUpdateShift(req.technicianId, saturdayKey, 'TB', 'Dia Trabalhado (TB) - Troca Fim de Semana (Folga no Domingo)');
          }
        } else {
          const isMedical =
            req.reasonCategory === 'medico' ||
            (req.notes && req.notes.some(n => /m[eé]dic|consult|exame|sa[uú]de|doutor|dentist/i.test(n))) ||
            /m[eé]dic|consult|exame|sa[uú]de/i.test(req.reasonCategory || '');

          const targetShift: ShiftType = isMedical ? 'FP' : 'FB';
          const labelText = isMedical ? 'Folga Parcial (FP)' : 'Folga Banco (FB)';
          handleUpdateShift(req.technicianId, req.date, targetShift, `${labelText}: ${req.notes.join(' | ')}`);
        }

        supabase
          .from(SUPABASE_TABLES.solicitacoes_folga)
          .update({ status: 'aprovado' })
          .eq('id', id)
          .then(({ error }) => {
            if (error) console.error('Failed to approve request in Supabase:', error);
          });

        return updatedRequests;
      });
    },
    [handleUpdateShift]
  );

  const handleRejectRequest = useCallback(
    (id: string, reason?: string) => {
      setOffRequests(prev => {
        const targetReq = prev.find(r => r.id === id);
        if (targetReq) {
          handleUpdateShift(targetReq.technicianId, targetReq.date, 'TB', 'Dia Trabalhado (TB) - Solicitação reprovada pelo líder');
        }

        const updated: OffRequest[] = prev.map(r => {
          if (r.id === id) {
            const recNote = reason ? `Recusado: ${reason}` : 'Recusado pelo líder';
            const newNotes = [...r.notes.filter(n => !n.startsWith('Recusado:')), recNote];
            return { ...r, status: 'reprovado' as const, notes: newNotes };
          }
          return r;
        });

        const req = updated.find(r => r.id === id);
        const motivoText = req ? `${req.reasonCategory} (${req.notes.join(' | ')})` : 'Recusado';

        supabase
          .from(SUPABASE_TABLES.solicitacoes_folga)
          .update({
            status: 'reprovado',
            motivo: motivoText
          })
          .eq('id', id)
          .then(({ error }) => {
            if (error) console.error('Failed to reject request in Supabase:', error);
          });

        return updated;
      });
    },
    [handleUpdateShift]
  );

  useEffect(() => {
    const rejectedReqs = visibleOffRequests.filter(r => r.status === 'reprovado' || r.status === 'recusado');
    for (const req of rejectedReqs) {
      const currentShift = visibleSchedules[req.technicianId]?.days[req.date]?.shift;
      if (currentShift && currentShift !== 'TB' && currentShift !== 'T' && (currentShift === 'FB' || currentShift === 'FP' || currentShift === 'FG')) {
        handleUpdateShift(req.technicianId, req.date, 'TB', 'Dia Trabalhado (TB) - Solicitação reprovada pelo líder');
      }
    }
  }, [visibleOffRequests, visibleSchedules, handleUpdateShift]);

  const handleDeleteRequest = useCallback((id: string) => {
    setOffRequests(prev => {
      const updated: OffRequest[] = prev.filter(r => r.id !== id);
      supabase.from(SUPABASE_TABLES.solicitacoes_folga).delete().eq('id', id).then();
      return updated;
    });
  }, []);

  const handleOpenRequestsModal = (techId?: string, date?: string) => {
    setSelectedTechForRequests(techId);
    setSelectedDateForRequests(date);
    setIsRequestsOpen(true);
  };

  const handleSyncCloudShifts = useCallback((techId: string, shiftMap: Record<string, ShiftType>) => {
    if (!techId || !shiftMap || Object.keys(shiftMap).length === 0) return;
    setSchedules(prev => {
      const current = prev[techId] || { technicianId: techId, days: {} };
      const mergedDays = { ...current.days };
      let changed = false;

      for (const [d, shift] of Object.entries(shiftMap)) {
        if (d.slice(0, 7) < '2026-11') continue;
        if (!mergedDays[d] || (!mergedDays[d].manualOverride && mergedDays[d].shift !== shift)) {
          mergedDays[d] = {
            date: d,
            shift,
            manualOverride: false,
            notes: mergedDays[d]?.notes
          };
          changed = true;
        }
      }

      if (!changed) return prev;
      return {
        ...prev,
        [techId]: {
          ...current,
          days: mergedDays
        }
      };
    });
  }, []);

  const handleOpenAtestadoModal = useCallback(
    (tech?: Technician) => {
      if (tech) {
        setTechForAtestado(tech);
      } else if (currentUser) {
        const targetName = normalizeName(currentUser.name || '');
        const userTech = visibleTechnicians.find(
          t =>
            (currentUser.technicianId && t.id === currentUser.technicianId) ||
            (currentUser.id && t.id === currentUser.id) ||
            (targetName && normalizeName(t.name) === targetName)
        );
        setTechForAtestado(userTech || visibleTechnicians[0] || null);
      } else {
        setTechForAtestado(visibleTechnicians[0] || null);
      }
      setIsAtestadoModalOpen(true);
    },
    [currentUser, visibleTechnicians]
  );

  const handleSaveAtestado = useCallback(async (newAtestado: Atestado) => {
    setAtestados(prev => [newAtestado, ...prev.filter(a => a.id !== newAtestado.id)]);

    const payload = JSON.stringify({
      type: 'atestado_medico',
      technicianId: newAtestado.technicianId,
      technicianName: newAtestado.technicianName,
      ddd: newAtestado.ddd,
      dataAtestado: newAtestado.dataAtestado,
      mesReferencia: newAtestado.mesReferencia,
      diasAfastamento: newAtestado.diasAfastamento,
      medicoOuClinica: newAtestado.medicoOuClinica,
      cid: newAtestado.cid,
      observacoes: newAtestado.observacoes,
      fileName: newAtestado.fileName,
      fileType: newAtestado.fileType,
      fileData: newAtestado.fileData,
      fileSize: newAtestado.fileSize,
      createdAt: newAtestado.createdAt
    });

    try {
      const { data, error } = await supabase
        .from(SUPABASE_TABLES.solicitacoes_folga)
        .insert([
          {
            id_usuario: newAtestado.technicianId,
            nome_colaborador: newAtestado.technicianName,
            data_desejada: newAtestado.dataAtestado,
            motivo: payload,
            status: 'atestado'
          }
        ])
        .select();

      if (error) {
        console.error('Erro ao salvar atestado no Supabase:', error);
      } else if (data && data[0]?.id) {
        const cloudId = String(data[0].id);
        setAtestados(prev => prev.map(a => (a.id === newAtestado.id ? { ...a, id: cloudId } : a)));
      }
      showToast(`✅ Atestado médico de ${newAtestado.technicianName} enviado com sucesso ao seu Líder!`);
    } catch (e) {
      console.warn('Supabase atestados insert info:', e);
      showToast(`✅ Atestado médico de ${newAtestado.technicianName} salvo localmente!`);
    }
  }, [showToast]);

  const handleDeleteAtestado = useCallback(async (id: string) => {
    setAtestados(prev => prev.filter(a => a.id !== id));
    try {
      await supabase.from(SUPABASE_TABLES.solicitacoes_folga).delete().eq('id', id);
    } catch (e) {
      console.warn('Supabase atestados delete info:', e);
    }
  }, []);

  // Scoped Clear Schedule (NEVER clears other leaders' schedules!)
  const handleClearSchedule = useCallback(async () => {
    const teamIds = Array.from(visibleTechIds);
    if (teamIds.length === 0) return;

    if (window.confirm('Deseja realmente apagar 100% da escala da sua equipe?')) {
      setSchedules(prev => {
        const next = { ...prev };
        teamIds.forEach(id => {
          delete next[id];
        });
        return next;
      });
      try {
        await supabase.from(SUPABASE_TABLES.escalas).delete().in('id_usuario', teamIds);
      } catch (err) {
        console.warn('Erro ao limpar escalas no Supabase:', err);
      }
      showToast('Escala da sua equipe apagada com sucesso!');
    }
  }, [visibleTechIds, showToast]);

  // Scoped Upload Matrix (.xlsx/.xls/.csv) or Long CSV Schedule
  const handleUploadScheduleFile = useCallback(
    async (file: File) => {
      if (!hasManagerAccess) return;
      try {
        const result = await parseScheduleFile(file, dates);

        if (result.validRowsCount === 0) {
          alert(
            `Não foi possível carregar a escala do arquivo:\n` +
              (result.errors.length > 0
                ? result.errors.slice(0, 3).join('\n')
                : 'Nenhuma linha válida no padrão da matriz (NOME, DDD, ESCALA, datas) ou CSV longo.')
          );
          return;
        }

        const newTeamSchedules: Record<string, TechnicianSchedule> = {};
        const updatedVisibleTechs = visibleTechnicians.map(t => ({ ...t }));
        const techMapByName = new Map<string, Technician>();

        for (const t of updatedVisibleTechs) {
          techMapByName.set(normalizeName(t.name), t);
          newTeamSchedules[t.id] = { technicianId: t.id, days: {} };
        }

        const findTech = (name: string): Technician | undefined => {
          const norm = normalizeName(name);
          if (techMapByName.has(norm)) return techMapByName.get(norm);

          for (const [existingNorm, t] of techMapByName.entries()) {
            if (existingNorm === norm) return t;
            if (existingNorm.includes(norm) || norm.includes(existingNorm)) return t;
            const pA = existingNorm.split(' ');
            const pB = norm.split(' ');
            if (pA.length >= 2 && pB.length >= 2 && pA[0] === pB[0] && pA[pA.length - 1] === pB[pB.length - 1]) {
              return t;
            }
          }
          return undefined;
        };

        let newTechsCount = 0;
        const createdTechs: Technician[] = [];
        const skippedNewNames = new Set<string>();

        for (const row of result.rows) {
          let tech = findTech(row.name);
          if (!tech) {
            if (!singleEditableLeaderId) {
              skippedNewNames.add(row.name);
              continue;
            }
            const targetLeader = leadersList.find(l => l.id === singleEditableLeaderId) || currentUser;
            const newTechId = buildTechId(
              singleEditableLeaderId,
              `${row.name}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`
            );
            tech = {
              id: newTechId,
              leaderId: singleEditableLeaderId,
              leaderLogin: targetLeader?.login,
              name: row.name,
              funcao: 'Colaborador',
              login: makeSlug(row.name).replace(/_/g, '.'),
              matricula: String(Date.now()).slice(-6),
              ddd: row.ddd || 13,
              active: true,
              shiftHours: row.shiftHours || '08:00 AS 16:20'
            };
            updatedVisibleTechs.push(tech);
            createdTechs.push(tech);
            techMapByName.set(normalizeName(tech.name), tech);
            newTeamSchedules[tech.id] = { technicianId: tech.id, days: {} };
            newTechsCount++;
          } else {
            if (row.ddd && tech.ddd !== row.ddd) {
              tech.ddd = row.ddd;
            }
            if (row.shiftHours && tech.shiftHours !== row.shiftHours) {
              tech.shiftHours = row.shiftHours;
            }
          }

          newTeamSchedules[tech.id].days[row.date] = {
            date: row.date,
            shift: row.status,
            manualOverride: true,
            notes: row.shiftHours || tech.shiftHours
          };
        }

        const updatedById = new Map(updatedVisibleTechs.map(t => [t.id, t]));
        setAllTechnicians(prev => {
          const updatedExisting = prev.map(t => updatedById.get(t.id) || t);
          return [...updatedExisting, ...createdTechs].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        });

        setSchedules(prev => {
          const next = { ...prev };
          for (const t of updatedVisibleTechs) {
            if (newTeamSchedules[t.id] && Object.keys(newTeamSchedules[t.id].days).length > 0) {
              next[t.id] = {
                technicianId: t.id,
                days: {
                  ...(prev[t.id]?.days || {}),
                  ...newTeamSchedules[t.id].days
                }
              };
            }
          }
          return next;
        });

        alert(
          `✅ Escala da Planilha carregada com sucesso!\n\n` +
            `• Arquivo: ${file.name}\n` +
            `• Linhas válidas processadas: ${result.validRowsCount}\n` +
            `• Colaboradores identificados: ${result.uniqueNames.length}\n` +
            (newTechsCount > 0 ? `• Novos colaboradores adicionados à equipe: ${newTechsCount}\n` : '') +
            (skippedNewNames.size > 0
              ? `• ${skippedNewNames.size} nome(s) não encontrado(s) na visão consolidada (selecione um Líder específico no Seletor Mestre para cadastrar novos).\n`
              : '') +
            `\nRevise os dias na tela e clique no botão verde "Salvar Escala" para gravar na nuvem.`
        );
      } catch (err) {
        console.error('Erro ao ler arquivo da escala:', err);
        alert('Erro inesperado ao processar o arquivo. Certifique-se de que é uma planilha Excel (.xlsx) ou CSV no formato da matriz.');
      }
    },
    [hasManagerAccess, singleEditableLeaderId, visibleTechnicians, leadersList, currentUser, dates]
  );

  // Scoped Cloud Save (NEVER deletes another leader's escalas!)
  const saveSchedulesToCloud = useCallback(
    async (
      targetSchedules: Record<string, TechnicianSchedule>,
      currentRegime: string,
      techsList: Technician[],
      usersList: AppUser[]
    ) => {
      isSavingCloudRef.current = true;
      try {
        const rows: any[] = [];
        for (const tech of techsList) {
          const techSched = targetSchedules[tech.id];
          if (!techSched || !techSched.days) continue;
          for (const [d, day] of Object.entries(techSched.days)) {
            if (!d || d.length !== 10) continue;
            rows.push({
              id_usuario: tech.id,
              data: d,
              tipo_escala: currentRegime,
              legenda_dia: day?.shift || 'TB',
              horario: tech.shiftHours || null,
              updated_at: new Date().toISOString()
            });
          }
        }

        if (rows.length > 0) {
          const allDates = Array.from(new Set(rows.map(r => r.data))).sort();
          const minDate = allDates[0];
          const maxDate = allDates[allDates.length - 1];
          const teamIds = techsList.map(t => t.id);

          if (minDate && maxDate && teamIds.length > 0) {
            await supabase
              .from(SUPABASE_TABLES.escalas)
              .delete()
              .in('id_usuario', teamIds)
              .gte('data', minDate)
              .lte('data', maxDate);
          }

          for (let i = 0; i < rows.length; i += 100) {
            const chunk = rows.slice(i, i + 100);
            const { error } = await supabase.from(SUPABASE_TABLES.escalas).insert(chunk);
            if (error) {
              if (isMissingTableError(error)) setMissingCloudTables(true);
              console.error('Error inserting chunk into escalas:', error);
            }
          }
        }

        if (usersList && usersList.length > 0) {
          const userRows: RegionalUserUpsertRow[] = usersList
            .filter(u => u.id !== 'admin')
            .map(u => ({
              id: u.id,
              nome: u.name,
              role: u.role === 'technician' ? 'tecnico' : u.role,
              pin: u.pin,
              primeiro_acesso: u.primeiro_acesso ?? u.isFirstLogin ?? false,
              login: u.login || null,
              matricula: u.matricula || null,
              funcao: u.funcao || null,
              ddd: u.ddd || null,
              telefone: u.phone || null,
              leader_id: u.leaderId || null,
              active: u.active !== false
            }));
          if (userRows.length > 0) {
            const res = await upsertRegionalUsers(userRows);
            if (res.missingTable) setMissingCloudTables(true);
          }
        }
      } catch (err) {
        console.error('Error saving schedules to cloud:', err);
      } finally {
        isSavingCloudRef.current = false;
      }
    },
    []
  );

  // Export Excel scoped to visibleTechnicians & visibleSchedules
  const handleExportExcel = () => {
    exportScheduleToExcel(visibleTechnicians, visibleSchedules, dates, period, visibleOffRequests);
  };

  // Generate Schedule strictly for visibleTechnicians
  const handleGenerate = useCallback(
    async (options: GeneratorOptions, periodConfig: { startYear: number; startMonth: number }) => {
      const currentMonthDates = generateDateRange(periodConfig.startYear, periodConfig.startMonth, 1);
      let targetDates = [...currentMonthDates];

      if (options.regime === '6x1' || options.generateNextMonthPreview !== false) {
        const nextMonth = (periodConfig.startMonth + 1) % 12;
        const nextYear = periodConfig.startMonth === 11 ? periodConfig.startYear + 1 : periodConfig.startYear;
        const nextDates = generateDateRange(nextYear, nextMonth, 1);
        targetDates = [...currentMonthDates, ...nextDates];
      }

      const currentRegime = options.regime || '6x1';

      const win = getCurrentAndNextMonthWindow();
      const newPeriod: SchedulePeriod = {
        ...period,
        name: win.periodName,
        startYear: win.currentYear,
        startMonth: win.currentMonth,
        durationMonths: 2,
        startDate: win.startDate,
        endDate: win.endDate,
        regime: currentRegime,
        updatedAt: new Date().toISOString()
      };
      setPeriod(newPeriod);

      const newSchedule = generateSchedule(
        visibleTechnicians,
        targetDates,
        visibleOffRequests,
        options,
        visibleSchedules
      );

      const mergedTeam: Record<string, TechnicianSchedule> = {};
      for (const tech of visibleTechnicians) {
        const existingDays = visibleSchedules[tech.id]?.days || {};
        const generatedDays = newSchedule[tech.id]?.days || {};
        mergedTeam[tech.id] = {
          technicianId: tech.id,
          days: { ...existingDays, ...generatedDays }
        };
      }

      const activeVisibleTechs = visibleTechnicians.filter(t => t.active !== false);
      const fullWindowDates = Array.from(new Set([...dates, ...targetDates])).sort();

      if (currentRegime === '5x2') {
        enforce5x2CoverageRules(mergedTeam, fullWindowDates, activeVisibleTechs, options.weekendSplitRatio, 5);
      } else {
        enforceStrictWeeklyOffRules(mergedTeam, fullWindowDates, activeVisibleTechs);
      }

      // Trava horizontal contínua em toda a janela (máximo <= 5 dias trabalhados seguidos, FG apenas Ter-Qui)
      enforceMax6ConsecutiveTB(mergedTeam, fullWindowDates, activeVisibleTechs, 5, 'FG');
      enforceStrictWeeklyOffRules(mergedTeam, fullWindowDates, activeVisibleTechs);

      for (const tech of visibleTechnicians) {
        if (mergedTeam[tech.id]?.days) {
          for (const d of Object.keys(mergedTeam[tech.id].days)) {
            if (d.slice(0, 7) < '2026-11') {
              delete mergedTeam[tech.id].days[d];
            }
          }
        }
      }

      setSchedules(prev => ({
        ...prev,
        ...mergedTeam
      }));

      const activeSet = new Set(activeLeaderIds);
      const teamUsers = users.filter(
        u => u.id !== 'admin' && (activeSet.has(u.id) || (u.leaderId && activeSet.has(u.leaderId)))
      );
      await saveSchedulesToCloud(mergedTeam, currentRegime, visibleTechnicians, teamUsers);

      setIsGeneratorOpen(false);
      showToast(
        `Escala de ${MONTHS_PT[periodConfig.startMonth]} de ${periodConfig.startYear} (${currentRegime}) gerada e SALVA!`
      );
    },
    [visibleTechnicians, visibleOffRequests, visibleSchedules, dates, period, users, activeLeaderIds, saveSchedulesToCloud, showToast]
  );

  // Save visible team's schedules to cloud
  const handleSave = useCallback(async () => {
    try {
      const currentRegime = period.regime || '6x1';
      const activeSet = new Set(activeLeaderIds);
      const teamUsers = users.filter(
        u => u.id !== 'admin' && (activeSet.has(u.id) || (u.leaderId && activeSet.has(u.leaderId)))
      );
      await saveSchedulesToCloud(visibleSchedules, currentRegime, visibleTechnicians, teamUsers);
      showToast('✅ Escala salva com sucesso na nuvem!');
    } catch (err) {
      console.error('Error saving to Supabase:', err);
      showToast('⚠️ Erro ao salvar na nuvem Supabase. Verifique a conexão.');
    }
  }, [visibleTechnicians, visibleSchedules, period.regime, users, activeLeaderIds, saveSchedulesToCloud, showToast]);

  // Manual resync of all local leaders, technicians & schedules to Supabase
  const handleResyncAllToCloud = useCallback(async () => {
    setIsResyncingCloud(true);
    try {
      const existingUserMap = new Map<string, AppUser>(usersRef.current.map(u => [u.id, u]));
      const leaderRows: RegionalUserUpsertRow[] = usersRef.current
        .filter(u => u.role === 'leader')
        .map(u => ({
          id: u.id,
          nome: u.name,
          role: 'leader',
          pin: u.pin || '1234',
          primeiro_acesso: u.primeiro_acesso ?? u.isFirstLogin ?? true,
          login: u.login || null,
          matricula: u.matricula || null,
          funcao: u.funcao || 'LÍDER',
          ddd: u.ddd || 13,
          telefone: u.phone || null,
          active: u.active !== false
        }));

      const techRows: RegionalUserUpsertRow[] = allTechnicians
        .filter(t => !isLeadershipFuncao(t.funcao))
        .map(t => {
          const u = existingUserMap.get(t.id);
          return {
            id: t.id,
            nome: t.name,
            role: 'tecnico',
            pin: u?.pin || '1234',
            primeiro_acesso: u?.primeiro_acesso ?? u?.isFirstLogin ?? true,
            login: t.login || null,
            matricula: t.matricula || null,
            funcao: t.funcao || 'Técnico remoto',
            ddd: t.ddd || 13,
            telefone: t.phone || null,
            leader_id: t.leaderId || null,
            active: t.active !== false,
            shift_hours: t.shiftHours || null
          };
        });

      const res = await upsertRegionalUsers([
        {
          id: 'admin',
          nome: ADMIN_USER.name,
          role: 'admin',
          pin: ADMIN_USER.pin,
          primeiro_acesso: false,
          login: ADMIN_USER.login,
          funcao: ADMIN_USER.funcao,
          active: true
        },
        ...leaderRows,
        ...techRows
      ]);

      if (res.missingTable) {
        setMissingCloudTables(true);
        showToast('⚠️ As tabelas *_regional_spi ainda não foram criadas no Supabase.');
        return;
      }

      if (allTechnicians.length > 0 && Object.keys(schedules).length > 0) {
        await saveSchedulesToCloud(schedules, period.regime || '6x1', allTechnicians, []);
      }

      await fetchData();
      setMissingCloudTables(false);
      setIsCloudSetupModalOpen(false);
      showToast(`✅ Nuvem Regional SPI sincronizada (${leaderRows.length} líderes, ${techRows.length} colaboradores)!`);
    } catch (err) {
      console.error('Erro ao sincronizar nuvem:', err);
      showToast('⚠️ Falha ao verificar tabelas no Supabase.');
    } finally {
      setIsResyncingCloud(false);
    }
  }, [allTechnicians, schedules, period.regime, saveSchedulesToCloud, fetchData, showToast]);

  // Update Technicians (supports single-leader, coordinator consolidated, and ADM scopes)
  const handleUpdateTechnicians = useCallback(
    (updatedVisible: Technician[]) => {
      const updatedIdSet = new Set(updatedVisible.map(t => t.id));
      const removedIds = Array.from(visibleTechIds).filter(id => !updatedIdSet.has(id));

      const syncUpsertedTechs = (techList: Technician[]) => {
        const currentUserMap = new Map<string, AppUser>(usersRef.current.map(u => [u.id, u]));
        const rows: RegionalUserUpsertRow[] = techList
          .filter(t => !isLeadershipFuncao(t.funcao))
          .map(t => {
            const existingUser = currentUserMap.get(t.id);
            return {
              id: t.id,
              nome: t.name,
              role: 'tecnico',
              pin: existingUser?.pin || '1234',
              primeiro_acesso: existingUser?.primeiro_acesso ?? existingUser?.isFirstLogin ?? true,
              login: t.login || null,
              matricula: t.matricula || null,
              funcao: t.funcao || 'Técnico remoto',
              ddd: t.ddd || 13,
              telefone: t.phone || null,
              leader_id: t.leaderId || null,
              active: t.active !== false,
              shift_hours: t.shiftHours || null
            };
          });
        if (rows.length > 0) {
          upsertRegionalUsers(rows).then(res => {
            if (res.missingTable) setMissingCloudTables(true);
            else if (!res.ok) console.warn('Erro ao sincronizar colaboradores no Supabase:', res.error);
          });
        }
      };

      const cleanupRemovedData = (idsToRemove: string[]) => {
        if (idsToRemove.length === 0) return;
        const removedSet = new Set(idsToRemove);
        setSchedules(prev => {
          const next = { ...prev };
          let changed = false;
          idsToRemove.forEach(id => {
            if (next[id]) {
              delete next[id];
              changed = true;
            }
          });
          return changed ? next : prev;
        });
        setOffRequests(prev => prev.filter(r => !removedSet.has(r.technicianId)));
        setAtestados(prev => prev.filter(a => !removedSet.has(a.technicianId)));

        supabase.from(SUPABASE_TABLES.usuarios).delete().in('id', idsToRemove).then();
        supabase.from(SUPABASE_TABLES.escalas).delete().in('id_usuario', idsToRemove).then();
      };

      if (singleEditableLeaderId) {
        const targetLeader = leadersList.find(l => l.id === singleEditableLeaderId) || currentUser;
        const stamped = updatedVisible
          .map(t => ({
            ...t,
            id: t.id.startsWith('tech__') ? t.id : buildTechId(singleEditableLeaderId, t.matricula || t.login || t.id),
            leaderId: singleEditableLeaderId,
            leaderLogin: t.leaderLogin || targetLeader?.login
          }))
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

        const normTargetLid = normalizeHierarchyText(singleEditableLeaderId);
        setAllTechnicians(prev => [
          ...prev.filter(
            t =>
              normalizeHierarchyText(t.leaderId) !== normTargetLid &&
              normalizeHierarchyText(extractLeaderIdFromTechId(t.id)) !== normTargetLid
          ),
          ...stamped
        ]);
        syncUpsertedTechs(stamped);
        cleanupRemovedData(removedIds);
        if (removedIds.length > 0) {
          showToast('Integrante removido da equipe com sucesso.');
        }
        return;
      }

      if (hasManagerAccess) {
        const fallbackLeader =
          leadersList.find(l => activeLeaderIds.includes(l.id)) || currentUser || leadersList[0];
        const stamped = updatedVisible.map(t => {
          const targetLid = t.leaderId || extractLeaderIdFromTechId(t.id) || fallbackLeader?.id || 'unassigned';
          const targetLeader = leadersList.find(l => l.id === targetLid);
          return {
            ...t,
            id: t.id.startsWith('tech__') ? t.id : buildTechId(targetLid, t.matricula || t.login || t.id),
            leaderId: targetLid,
            leaderLogin: t.leaderLogin || targetLeader?.login
          };
        });
        setAllTechnicians(prev =>
          [...prev.filter(t => !visibleTechIds.has(t.id)), ...stamped].sort((a, b) =>
            a.name.localeCompare(b.name, 'pt-BR')
          )
        );
        syncUpsertedTechs(stamped);
        cleanupRemovedData(removedIds);
        if (removedIds.length > 0) {
          showToast('Integrante removido da equipe com sucesso.');
        }
      }
    },
    [singleEditableLeaderId, hasManagerAccess, activeLeaderIds, leadersList, currentUser, visibleTechIds, showToast]
  );

  // =========================================================================
  // GATE 1: UNAUTHENTICATED -> LOGIN SCREEN
  // =========================================================================
  if (!currentUser) {
    return (
      <div
        className={`min-h-screen flex flex-col font-sans transition-colors duration-200 ${
          darkMode ? 'dark bg-[#121212] text-neutral-100' : 'bg-[#F4F5F7] text-[#1F2937]'
        }`}
      >
        <LoginModal
          isOpen={true}
          users={users}
          onLogin={handleLogin}
          onUpdateUserPin={handleUpdateUserPin}
          cloudTablesMissing={missingCloudTables}
        />
      </div>
    );
  }

  // =========================================================================
  // GATE 2: LEADER FIRST ACCESS (MANDATORY PASSWORD CHANGE + MANDATORY CSV)
  // =========================================================================
  if (isLeader && isLeaderBlockedOnOnboarding) {
    return (
      <LeaderOnboardingGate
        leader={currentUser}
        needsPasswordChange={leaderNeedsPasswordChange}
        needsTeamImport={leaderNeedsTeamImport}
        reservedLogins={getReservedLoginsForLeader(currentUser.id)}
        registeredSupervisors={registeredSupervisors}
        onUpdatePassword={handleUpdateUserPin}
        onImportTeam={handleLeaderImportTeam}
        onLogout={handleLogout}
        darkMode={darkMode}
      />
    );
  }

  // =========================================================================
  // GATE 3: MASTER ADMIN, LEADER (COORD / SUP) & COLLABORATOR OPERATIONAL PANEL
  // =========================================================================
  const isConsolidatedCoordScope = isCoordinator && selectedSupervisorId === COORD_ALL_SUPERVISORS_SCOPE;
  const activeSupervisorForBanner =
    isCoordinator && selectedSupervisorId && !isConsolidatedCoordScope
      ? linkedSupervisorsForCoord.find(s => s.id === selectedSupervisorId) || null
      : null;

  const adminScopeLabel = (() => {
    if (!isAdmin || adminViewScope === 'all') return '';
    if (adminViewScope.startsWith('leader:')) {
      const lid = adminViewScope.slice('leader:'.length);
      const found = leadersList.find(l => l.id === lid);
      return found ? `${found.name} (${found.funcao || 'LÍDER'})` : 'Líder Selecionado';
    }
    if (adminViewScope.startsWith('coord_subtree:')) {
      const cid = adminViewScope.slice('coord_subtree:'.length);
      const found = leadersList.find(l => l.id === cid);
      return found ? `${found.name} + Supervisores Vinculados` : 'Coordenação + Supervisores';
    }
    return '';
  })();

  const analyticsScopeTitle = isCoordinator
    ? isConsolidatedCoordScope
      ? `Visão Consolidada — Todos os Meus Supervisores (${linkedSupervisorsForCoord.length} supervisores, ${visibleTechnicians.length} colaboradores)`
      : activeSupervisorForBanner
      ? `Equipe do Supervisor: ${activeSupervisorForBanner.name}`
      : `Minha Lista Direta (Coordenador: ${currentUser.name})`
    : isAdmin
    ? adminScopeLabel
      ? `Modo ADM — ${adminScopeLabel}`
      : 'Modo ADM — Visão Consolidada Geral'
    : `Equipe de ${currentUser.name}`;

  const csvTargetLeader: AppUser | null = csvTargetLeaderId
    ? leadersList.find(l => l.id === csvTargetLeaderId) || null
    : isLeader && currentUser
    ? isCoordinator && selectedSupervisorId && !isConsolidatedCoordScope
      ? leadersList.find(l => l.id === selectedSupervisorId) || currentUser
      : currentUser
    : isAdmin && singleEditableLeaderId
    ? leadersList.find(l => l.id === singleEditableLeaderId) || null
    : null;

  return (
    <div
      className={`min-h-screen flex flex-col font-sans transition-colors duration-200 ${
        darkMode ? 'dark bg-[#121212] text-neutral-100' : 'bg-[#F4F5F7] text-[#1F2937]'
      }`}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-emerald-700 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 text-xs sm:text-sm font-bold border border-emerald-500/40 backdrop-blur-xs">
          <Check className="w-5 h-5 text-emerald-200 shrink-0" />
          <span>{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="ml-3 hover:bg-emerald-800 p-1 rounded-lg text-emerald-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header & Navigation */}
      <Header
        period={period}
        auditResult={auditResult}
        offRequestsCount={visibleOffRequests.length}
        pendingRequestsCount={pendingRequests.length}
        activeTab={activeTab}
        currentUser={currentUser}
        activeDdds={activeDdds}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode(prev => !prev)}
        onSelectTab={setActiveTab}
        onOpenGenerator={() => setIsGeneratorOpen(true)}
        onOpenRequests={() => handleOpenRequestsModal()}
        onOpenTeam={() => setIsTeamOpen(true)}
        onOpenTeamCsvReimport={csvTargetLeader ? () => setIsTeamCsvModalOpen(true) : undefined}
        onOpenWhatsApp={() => setIsWhatsAppOpen(true)}
        onOpenAtestado={() => handleOpenAtestadoModal()}
        onOpenBancoHorasModal={() => setIsBancoHorasModalOpen(true)}
        onExportExcel={handleExportExcel}
        onLogout={handleLogout}
        isCoordinator={isCoordinator}
        linkedSupervisors={linkedSupervisorsForCoord}
        selectedSupervisorId={selectedSupervisorId}
        onSelectSupervisor={supId => {
          hasUserChosenCoordScopeRef.current = true;
          setSelectedSupervisorId(supId);
          setActiveTab(prev => (prev === 'analytics' ? 'analytics' : 'matrix'));
        }}
        adminViewScope={adminViewScope}
        onChangeAdminViewScope={scope => {
          setAdminViewScope(scope);
          if (activeTab === 'leaders') {
            setActiveTab('matrix');
          }
        }}
        allLeaders={leadersList}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6">
        {/* Missing Supabase Isolated Tables Alert for Managers */}
        {hasManagerAccess && missingCloudTables && (
          <div
            className={`mb-5 p-4 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-sm ${
              darkMode
                ? 'bg-red-950/40 border-red-800/80 text-red-100'
                : 'bg-red-50 border-red-300 text-red-950'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E1261C] text-white flex items-center justify-center shrink-0 shadow-xs">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="text-xs">
                <h4 className="font-extrabold text-sm flex items-center gap-2 flex-wrap">
                  <span>Banco de Nuvem Isolado (*_regional_spi) Pendente no Supabase</span>
                </h4>
                <p className={`mt-0.5 leading-relaxed ${darkMode ? 'text-red-200/90' : 'text-red-900'}`}>
                  As tabelas isoladas (<code className="font-mono font-bold">usuarios_regional_spi</code>,{' '}
                  <code className="font-mono font-bold">escalas_regional_spi</code>,{' '}
                  <code className="font-mono font-bold">solicitacoes_folga_regional_spi</code> e{' '}
                  <code className="font-mono font-bold">banco_horas_regional_spi</code>) ainda não foram criadas no
                  Supabase. Enquanto não forem criadas, os colaboradores ficam salvos só neste navegador e não conseguem
                  acessar de outros celulares.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
              <button
                type="button"
                onClick={() => setIsCloudSetupModalOpen(true)}
                className="px-3.5 py-2 bg-[#E1261C] hover:bg-[#B81D15] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                <span>Ver / Copiar SQL</span>
              </button>
              <button
                type="button"
                disabled={isResyncingCloud}
                onClick={handleResyncAllToCloud}
                className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  darkMode
                    ? 'border-red-700 hover:bg-red-900/40 text-red-200'
                    : 'border-red-300 bg-white hover:bg-red-100 text-red-900'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isResyncingCloud ? 'animate-spin' : ''}`} />
                <span>{isResyncingCloud ? 'Sincronizando...' : 'Sincronizar Agora'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Coordinator -> Supervisor Drill-Down or Consolidated Banner */}
        {isCoordinator && (activeSupervisorForBanner || isConsolidatedCoordScope) && (
          <div
            className={`mb-5 p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm ${
              darkMode
                ? 'bg-[#1E1E1E] border-[#E1261C]/40 text-neutral-100'
                : 'bg-white border-[#E1261C]/30 text-[#1F2937]'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E1261C] text-white flex items-center justify-center shrink-0 shadow-xs">
                {isConsolidatedCoordScope ? <Users className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </div>
              <div>
                <h4 className="font-extrabold text-sm sm:text-base flex items-center gap-2 flex-wrap">
                  {isConsolidatedCoordScope ? (
                    <>
                      <span>Todos os Meus Supervisores (Visão Consolidada da Coordenação)</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-md font-bold uppercase tabular-nums ${
                          darkMode ? 'bg-[#E1261C]/20 text-red-300 border border-[#E1261C]/40' : 'bg-red-50 text-[#B81D15] border border-red-200'
                        }`}
                      >
                        {linkedSupervisorsForCoord.length} Supervisores &bull; {visibleTechnicians.length} Colaboradores
                      </span>
                    </>
                  ) : (
                    <>
                      <span>Visualizando equipe de: {activeSupervisorForBanner?.name}</span>
                      {activeSupervisorForBanner?.funcao && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-md font-bold uppercase ${
                            darkMode ? 'bg-[#E1261C]/20 text-red-300 border border-[#E1261C]/40' : 'bg-red-50 text-[#B81D15] border border-red-200'
                          }`}
                        >
                          {activeSupervisorForBanner.funcao}
                        </span>
                      )}
                    </>
                  )}
                </h4>
                <p className={`text-xs mt-0.5 ${darkMode ? 'text-neutral-400' : 'text-[#6B7280]'}`}>
                  {isConsolidatedCoordScope
                    ? 'Matriz Completa, ATUANTES DIA, DDDs, Banco de Horas, Auditoria e Dashboard consolidados com todas as equipes subordinadas.'
                    : 'Matriz Completa, ATUANTES DIA, DDDs, Banco de Horas, Auditoria e Dashboard carregados com a escala real salva deste Supervisor.'}
                </p>
              </div>
            </div>

            <button
              onClick={() => {
                hasUserChosenCoordScopeRef.current = true;
                setSelectedSupervisorId('');
              }}
              className="px-4 py-2 bg-[#E1261C] hover:bg-[#B81D15] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0 self-end sm:self-center"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar para minha visão de Coordenador</span>
            </button>
          </div>
        )}

        {/* Master Admin Scope Banner */}
        {isAdmin && adminViewScope !== 'all' && activeTab !== 'leaders' && (
          <div
            className={`mb-5 p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm ${
              darkMode
                ? 'bg-[#1E1E1E] border-[#2E2E2E] text-neutral-100'
                : 'bg-white border-[#E5E7EB] text-[#1F2937]'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#1F2937] dark:bg-[#E1261C] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-extrabold text-sm sm:text-base">
                  Modo ADM — Visualizando: {adminScopeLabel}
                </h4>
                <p className={`text-xs mt-0.5 ${darkMode ? 'text-neutral-400' : 'text-[#6B7280]'}`}>
                  Escala, Banco de Horas, Auditoria e Análises filtrados pelo escopo selecionado no Seletor Mestre.
                </p>
              </div>
            </div>

            <button
              onClick={() => setAdminViewScope('all')}
              className="px-4 py-2 bg-[#1F2937] hover:bg-black dark:bg-[#E1261C] dark:hover:bg-[#B81D15] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0 self-end sm:self-center"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar para Visão Consolidada Geral</span>
            </button>
          </div>
        )}

        {/* ADM Leaders Management Tab */}
        {isAdmin && activeTab === 'leaders' && (
          <AdminLeadersPanel
            adminUser={ADMIN_USER}
            leaders={leadersList}
            leaderTeamStatusMap={leaderTeamStatusMap}
            leaderTeamCountMap={leaderTeamCountMap}
            onCreateLeader={handleCreateLeader}
            onUpdateLeader={handleUpdateLeader}
            onResetLeaderPin={handleResetLeaderPin}
            onToggleLeaderActive={handleToggleLeaderActive}
            onDeleteLeader={handleDeleteLeader}
            onOpenImportCsvForLeader={leader => {
              setCsvTargetLeaderId(leader.id);
              setIsTeamCsvModalOpen(true);
            }}
            onSelectLeaderInPanel={leaderId => {
              setAdminViewScope(`leader:${leaderId}`);
              setActiveTab('matrix');
            }}
            darkMode={darkMode}
          />
        )}

        {/* Pending Requests Alert Banner for Leader / Master Admin */}
        {hasManagerAccess && activeTab !== 'leaders' && pendingRequests.length > 0 && (
          <div
            className={`mb-5 p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm transition-all ${
              darkMode
                ? 'bg-amber-950/40 border-amber-800/80 text-amber-200'
                : 'bg-amber-50 border-amber-300 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-lg shrink-0 shadow-sm animate-pulse">
                🔔
              </div>
              <div>
                <h4 className="font-bold text-sm sm:text-base flex items-center gap-2">
                  <span>Atenção: {pendingRequests.length} Solicitação(ões) de Folga Pendente(s)</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black">
                    Ação Necessária
                  </span>
                </h4>
                <p className={`text-xs mt-0.5 ${darkMode ? 'text-amber-300/80' : 'text-amber-800'}`}>
                  Colaboradores da equipe visível enviaram pedidos de folga que aguardam aprovação.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                onClick={() => setIsLeaderAlertOpen(true)}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-xl text-xs cursor-pointer shadow-sm transition-colors"
              >
                Revisar Agora ({pendingRequests.length})
              </button>
              <button
                onClick={() => handleOpenRequestsModal()}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  darkMode
                    ? 'border-amber-700/80 hover:bg-amber-900/40 text-amber-300'
                    : 'border-amber-300 hover:bg-amber-100 text-amber-900'
                }`}
              >
                Ver Todas
              </button>
            </div>
          </div>
        )}

        {hasManagerAccess && activeTab !== 'leaders' && pendingRequests.length > 0 && (
          <PendingRequestsNotificationWidget
            pendingRequests={pendingRequests}
            technicians={visibleTechnicians}
            onApprove={handleApproveRequest}
            onReject={handleRejectRequest}
            darkMode={darkMode}
          />
        )}

        {/* Collaborator (Technician) View */}
        {isTechnician && (
          <>
            {activeTab === 'banco_horas' ? (
              <BancoHorasView
                records={visibleBancoHoras}
                currentUser={currentUser}
                technicians={visibleTechnicians}
                leaderId={singleEditableLeaderId}
                leaderIds={activeLeaderIds}
                selectedTechId={selectedTechId}
                onSelectTechId={setSelectedTechId}
                darkMode={darkMode}
              />
            ) : (
              <TechnicianView
                technicians={visibleTechnicians}
                schedules={visibleSchedules}
                dates={dates}
                period={period}
                auditResult={auditResult}
                offRequests={visibleOffRequests}
                currentUser={currentUser}
                atestados={visibleAtestados}
                bancoHorasRecords={visibleBancoHoras}
                selectedTechId={selectedTechId}
                onSelectTechId={setSelectedTechId}
                selectedMonth={selectedMonth}
                onSelectMonth={setSelectedMonth}
                onAddRequest={handleAddRequest}
                onUpdateShift={handleUpdateShift}
                onOpenRequestsModal={handleOpenRequestsModal}
                onOpenAtestadoModal={handleOpenAtestadoModal}
                onDeleteAtestado={handleDeleteAtestado}
                onSyncCloudShifts={handleSyncCloudShifts}
                darkMode={darkMode}
              />
            )}
          </>
        )}

        {/* Manager (Master Admin & Leader) Operational Views */}
        {hasManagerAccess && activeTab !== 'leaders' && (
          <>
            {activeTab === 'matrix' && (
              <RosterTable
                technicians={visibleTechnicians}
                schedules={visibleSchedules}
                dates={dates}
                period={period}
                auditResult={auditResult}
                offRequests={visibleOffRequests}
                onUpdateShift={handleUpdateShift}
                onApplyVacation={handleApplyVacation}
                onOpenRequests={handleOpenRequestsModal}
                onClearSchedule={handleClearSchedule}
                onSave={handleSave}
                onUploadScheduleFile={handleUploadScheduleFile}
                onOpenGenerator={() => setIsGeneratorOpen(true)}
                linkedSupervisorMap={isCoordinator && !selectedSupervisorId ? linkedSupervisorMap : undefined}
                onSelectSupervisorFromRow={
                  isCoordinator && !selectedSupervisorId
                    ? supId => {
                        hasUserChosenCoordScopeRef.current = true;
                        setSelectedSupervisorId(supId);
                        setActiveTab('matrix');
                      }
                    : undefined
                }
                leaderNameByTechId={leaderNameByTechId}
              />
            )}

            {activeTab === 'by_ddd' && (
              <DDDView
                technicians={visibleTechnicians}
                schedules={visibleSchedules}
                dates={dates}
                period={period}
                auditResult={auditResult}
              />
            )}

            {activeTab === 'individual' && (
              <TechnicianView
                technicians={visibleTechnicians}
                schedules={visibleSchedules}
                dates={dates}
                period={period}
                auditResult={auditResult}
                offRequests={visibleOffRequests}
                currentUser={currentUser}
                atestados={visibleAtestados}
                bancoHorasRecords={visibleBancoHoras}
                selectedTechId={selectedTechId}
                onSelectTechId={setSelectedTechId}
                selectedMonth={selectedMonth}
                onSelectMonth={setSelectedMonth}
                onAddRequest={handleAddRequest}
                onUpdateShift={handleUpdateShift}
                onOpenRequestsModal={handleOpenRequestsModal}
                onOpenAtestadoModal={handleOpenAtestadoModal}
                onDeleteAtestado={handleDeleteAtestado}
                onSyncCloudShifts={handleSyncCloudShifts}
                onSave={handleSave}
                darkMode={darkMode}
              />
            )}

            {activeTab === 'banco_horas' && (
              <BancoHorasView
                records={visibleBancoHoras}
                currentUser={currentUser}
                technicians={visibleTechnicians}
                leaderId={singleEditableLeaderId}
                leaderIds={activeLeaderIds}
                selectedTechId={selectedTechId}
                onSelectTechId={setSelectedTechId}
                darkMode={darkMode}
              />
            )}

            {activeTab === 'audit' && (
              <ValidationReport
                auditResult={auditResult}
                technicians={visibleTechnicians}
                onOpenGenerator={() => setIsGeneratorOpen(true)}
              />
            )}

            {activeTab === 'whatsapp_push' && (
              <WhatsAppPushAlertWidget
                technicians={visibleTechnicians}
                schedules={visibleSchedules}
                dates={dates}
                period={period}
                darkMode={darkMode}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsDashboard
                technicians={visibleTechnicians}
                schedules={visibleSchedules}
                dates={dates}
                period={period}
                auditResult={auditResult}
                offRequests={visibleOffRequests}
                darkMode={darkMode}
                scopeTitle={analyticsScopeTitle}
                leaderNameByTechId={leaderNameByTechId}
              />
            )}
          </>
        )}
      </main>

      {/* Leader / Admin Startup Alert for Pending Requests */}
      <AdminPendingAlert
        isOpen={isLeaderAlertOpen && hasManagerAccess}
        onClose={() => setIsLeaderAlertOpen(false)}
        pendingRequests={pendingRequests}
        technicians={visibleTechnicians}
        onApprove={handleApproveRequest}
        onReject={handleRejectRequest}
        onOpenAllRequests={() => {
          setIsLeaderAlertOpen(false);
          setIsRequestsOpen(true);
        }}
        darkMode={darkMode}
      />

      {/* Operational Modals */}
      <GeneratorModal
        isOpen={isGeneratorOpen && hasManagerAccess}
        onClose={() => setIsGeneratorOpen(false)}
        onGenerate={handleGenerate}
        currentPeriod={period}
      />

      <OffRequestsModal
        isOpen={isRequestsOpen}
        onClose={() => {
          setIsRequestsOpen(false);
          setSelectedDateForRequests(undefined);
        }}
        technicians={visibleTechnicians}
        dates={dates}
        requests={visibleOffRequests}
        currentUser={currentUser}
        initialTechId={selectedTechForRequests}
        initialDate={selectedDateForRequests}
        onAddRequest={handleAddRequest}
        onDeleteRequest={handleDeleteRequest}
        onApproveRequest={handleApproveRequest}
        onRejectRequest={handleRejectRequest}
        schedules={visibleSchedules}
      />

      <TeamManagementModal
        isOpen={isTeamOpen && hasManagerAccess}
        onClose={() => setIsTeamOpen(false)}
        technicians={visibleTechnicians}
        onUpdateTechnicians={handleUpdateTechnicians}
        onResetUserPin={handleResetUserPin}
        onOpenCsvReimport={csvTargetLeader ? () => setIsTeamCsvModalOpen(true) : undefined}
        leaders={isAdmin ? leadersList : undefined}
        defaultTargetLeaderId={singleEditableLeaderId}
        registeredSupervisors={isCoordinator ? registeredSupervisors : undefined}
        isCoordinatorDirectMode={isCoordinator && !selectedSupervisorId}
        onSwitchToDirectList={
          isCoordinator && selectedSupervisorId
            ? () => {
                hasUserChosenCoordScopeRef.current = true;
                setSelectedSupervisorId('');
              }
            : undefined
        }
        isAdmin={isAdmin}
        currentCoordinatorId={isCoordinator ? currentUser?.id : undefined}
        onCreateLeaderFromTeam={handleCreateLeaderFromTeam}
        leaderTeamCountMap={isAdmin ? leaderTeamCountMap : undefined}
        onResetLeaderPin={isAdmin ? handleResetLeaderPin : undefined}
        onUpdateLeader={isAdmin ? handleUpdateLeader : undefined}
        onDeleteLeader={isAdmin ? handleDeleteLeader : undefined}
      />

      {hasManagerAccess && csvTargetLeader && (
        <TeamCsvImportModal
          isOpen={isTeamCsvModalOpen}
          onClose={() => {
            setIsTeamCsvModalOpen(false);
            setCsvTargetLeaderId(null);
          }}
          leader={csvTargetLeader}
          reservedLogins={getReservedLoginsForLeader(csvTargetLeader.id)}
          onConfirmImport={rows => handleLeaderImportTeam(csvTargetLeader.id, rows)}
          darkMode={darkMode}
        />
      )}

      <WhatsAppModal
        isOpen={isWhatsAppOpen}
        onClose={() => setIsWhatsAppOpen(false)}
        technicians={visibleTechnicians}
        schedules={visibleSchedules}
        dates={dates}
        period={period}
        offRequests={visibleOffRequests}
        currentUser={currentUser}
      />

      <AtestadoUploadModal
        isOpen={isAtestadoModalOpen}
        onClose={() => setIsAtestadoModalOpen(false)}
        technician={
          techForAtestado ||
          (currentUser
            ? visibleTechnicians.find(
                t =>
                  (currentUser.technicianId && t.id === currentUser.technicianId) ||
                  (currentUser.id && t.id === currentUser.id) ||
                  (currentUser.name && normalizeName(t.name) === normalizeName(currentUser.name))
              )
            : null) ||
          visibleTechnicians[0]
        }
        onSaveAtestado={handleSaveAtestado}
        darkMode={darkMode}
      />

      <BancoHorasModal
        isOpen={isBancoHorasModalOpen && hasManagerAccess}
        onClose={() => setIsBancoHorasModalOpen(false)}
        darkMode={darkMode}
        leaderId={singleEditableLeaderId}
        allowedTechnicians={visibleTechnicians}
        onSuccess={(records: BancoHorasRecord[]) => {
          setBancoHorasRecords(records);
          showToast('✅ Banco de Horas atualizado com sucesso!');
        }}
      />

      {isCloudSetupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#1E1E1E] rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-[#E5E7EB] dark:border-[#2E2E2E]">
            <div className="px-5 py-4 bg-[#E1261C] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5" />
                <h3 className="font-bold text-sm sm:text-base">
                  Ativar Tabelas Isoladas Regional SPI no Supabase
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCloudSetupModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-[#1F2937] dark:text-neutral-200">
              <p className="leading-relaxed">
                Para manter os dados 100% separados do projeto <strong>Escala-Tecnico-Remoto-SPI</strong> e liberar o
                acesso dos colaboradores em qualquer celular:
              </p>
              <ol className="list-decimal pl-5 space-y-1">
                <li>
                  Acesse o <strong>SQL Editor</strong> do seu projeto Supabase, cole o SQL abaixo e clique em{' '}
                  <strong>Run</strong>.
                </li>
                <li>
                  Depois volte aqui e clique em <strong>Sincronizar Agora</strong> para enviar imediatamente sua equipe e
                  escala para a nuvem.
                </li>
              </ol>
              <div className="relative">
                <pre className="p-3 rounded-xl bg-[#111827] text-emerald-300 font-mono text-[11px] max-h-64 overflow-y-auto whitespace-pre-wrap border border-slate-700">
                  {REGIONAL_SPI_SETUP_SQL}
                </pre>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(REGIONAL_SPI_SETUP_SQL);
                    setSqlCopied(true);
                    setTimeout(() => setSqlCopied(false), 3000);
                  }}
                  className="px-4 py-2 bg-[#1F2937] hover:bg-black dark:bg-[#262626] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{sqlCopied ? 'SQL Copiado!' : 'Copiar SQL'}</span>
                </button>
                <button
                  type="button"
                  disabled={isResyncingCloud}
                  onClick={handleResyncAllToCloud}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isResyncingCloud ? 'animate-spin' : ''}`} />
                  <span>{isResyncingCloud ? 'Sincronizando...' : 'Já executei — Sincronizar Agora'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
