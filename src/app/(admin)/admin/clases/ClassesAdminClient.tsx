'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  GraduationCap,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Power,
  Search,
  Trash2,
  Unlock,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  deleteClassPlan,
  deleteClubClass,
  enrollStudentByAdmin,
  getAdminClassesData,
  removeStudentEnrollmentByAdmin,
  saveClassPlan,
  saveClubClass,
  toggleClubClassFlags,
  updateEnrollmentPlanByAdmin,
  type ClassScheduleConflicts,
} from '@/actions/classes';
import AdminPlayerPicker, { type AdminPlayer } from '@/components/AdminPlayerPicker';
import { DAY_NAMES_ES, WEEK_DAYS_ORDERED } from '@/lib/classes/schedule';

type AdminPlan = {
  id: string;
  name: string;
  classesPerWeek: number;
  price: number;
  description: string;
  displayOrder: number;
  isActive: boolean;
  activeEnrollmentsCount: number;
};

type AdminEnrollment = {
  id: string;
  userId: string;
  planId: string | null;
  planName: string | null;
  planClassesPerWeek: number | null;
  planPrice: number | null;
  source: 'ADMIN' | 'PWA';
  notes: string;
  enrolledAt: string;
  user: {
    id: string;
    name: string | null;
    lastName: string | null;
    phone: string | null;
    dni: string | null;
    category: string | null;
  };
};

type AdminClass = {
  id: string;
  courtId: string;
  courtName: string;
  courtSurface: string;
  title: string;
  description: string;
  coachName: string;
  level: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  maxCapacity: number;
  isActive: boolean;
  isEnrollmentOpen: boolean;
  enrollments: AdminEnrollment[];
};

type AdminClassesData = {
  classesEnabled: boolean;
  courts: { id: string; name: string; surface: string }[];
  plans: AdminPlan[];
  classes: AdminClass[];
};

type ActiveTab = 'map' | 'plans' | 'students';

export default function ClassesAdminClient({ initialData }: { initialData: AdminClassesData }) {
  const [data, setData] = useState<AdminClassesData>(initialData);
  const [activeTab, setActiveTab] = useState<ActiveTab>('map');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Filtros del mapa
  const [courtFilter, setCourtFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'FREE_SPOTS' | 'CLOSED' | 'PAUSED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal de Clase
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [classForm, setClassForm] = useState({
    courtId: initialData.courts[0]?.id || '',
    title: '',
    description: '',
    coachName: '',
    level: '',
    dayOfWeek: 1,
    startTime: '18:00',
    endTime: '19:30',
    maxCapacity: 4,
    isActive: true,
    isEnrollmentOpen: true,
  });
  const [savingClass, setSavingClass] = useState(false);

  // Modal de Conflictos al guardar clase
  const [conflictsModalOpen, setConflictsModalOpen] = useState(false);
  const [pendingConflicts, setPendingConflicts] = useState<ClassScheduleConflicts | null>(null);
  const [cancelBookingIds, setCancelBookingIds] = useState<string[]>([]);
  const [cancelFixedBookingIds, setCancelFixedBookingIds] = useState<string[]>([]);

  // Modal de Alumnos de una clase
  const [rosterClassId, setRosterClassId] = useState<string | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<AdminPlayer | null>(null);
  const [enrollPlanId, setEnrollPlanId] = useState<string>('');
  const [enrollNotes, setEnrollNotes] = useState('');
  const [enrolling, setEnrolling] = useState(false);

  // Modal de Modalidad / Plan
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planForm, setPlanForm] = useState({
    name: '',
    classesPerWeek: 1,
    price: 0,
    description: '',
    displayOrder: 0,
    isActive: true,
  });
  const [savingPlan, setSavingPlan] = useState(false);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const refreshData = async () => {
    const res = await getAdminClassesData();
    if (res.success && res.data) {
      setData(res.data as AdminClassesData);
    }
  };

  const stats = useMemo(() => {
    const activeClasses = data.classes.filter((c) => c.isActive);
    const totalCapacity = activeClasses.reduce((acc, c) => acc + c.maxCapacity, 0);
    const occupiedSpots = activeClasses.reduce((acc, c) => acc + c.enrollments.length, 0);
    const freeSpots = activeClasses.reduce(
      (acc, c) => acc + Math.max(0, c.maxCapacity - c.enrollments.length),
      0
    );
    const openForSignup = activeClasses.filter(
      (c) => c.isEnrollmentOpen && c.enrollments.length < c.maxCapacity
    ).length;

    return {
      activeClassesCount: activeClasses.length,
      totalCapacity,
      occupiedSpots,
      freeSpots,
      openForSignup,
      activePlansCount: data.plans.filter((p) => p.isActive).length,
    };
  }, [data]);

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.classes.filter((c) => {
      if (courtFilter !== 'ALL' && c.courtId !== courtFilter) return false;
      if (statusFilter === 'OPEN' && (!c.isActive || !c.isEnrollmentOpen)) return false;
      if (statusFilter === 'FREE_SPOTS' && (!c.isActive || c.enrollments.length >= c.maxCapacity)) return false;
      if (statusFilter === 'CLOSED' && (!c.isActive || c.isEnrollmentOpen)) return false;
      if (statusFilter === 'PAUSED' && c.isActive) return false;

      if (q) {
        const hay = [
          c.title,
          c.coachName,
          c.level,
          c.courtName,
          ...c.enrollments.map((e) => `${e.user.name || ''} ${e.user.lastName || ''} ${e.user.phone || ''}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.classes, courtFilter, statusFilter, searchQuery]);

  const allEnrollments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows = data.classes.flatMap((c) =>
      c.enrollments.map((e) => ({
        ...e,
        classId: c.id,
        classTitle: c.title,
        dayOfWeek: c.dayOfWeek,
        startTime: c.startTime,
        endTime: c.endTime,
        courtName: c.courtName,
      }))
    );
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.user.name || ''} ${r.user.lastName || ''} ${r.user.phone || ''} ${r.classTitle} ${r.planName || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [data.classes, searchQuery]);

  const rosterClass = useMemo(
    () => data.classes.find((c) => c.id === rosterClassId) || null,
    [data.classes, rosterClassId]
  );

  // --- Handlers Clases ---
  const openCreateClassModal = (defaultDay = 1) => {
    setEditingClassId(null);
    setClassForm({
      courtId: data.courts[0]?.id || '',
      title: '',
      description: '',
      coachName: '',
      level: '',
      dayOfWeek: defaultDay,
      startTime: '18:00',
      endTime: '19:30',
      maxCapacity: 4,
      isActive: true,
      isEnrollmentOpen: true,
    });
    setClassModalOpen(true);
  };

  const openEditClassModal = (cls: AdminClass) => {
    setEditingClassId(cls.id);
    setClassForm({
      courtId: cls.courtId,
      title: cls.title,
      description: cls.description,
      coachName: cls.coachName,
      level: cls.level,
      dayOfWeek: cls.dayOfWeek,
      startTime: cls.startTime,
      endTime: cls.endTime,
      maxCapacity: cls.maxCapacity,
      isActive: cls.isActive,
      isEnrollmentOpen: cls.isEnrollmentOpen,
    });
    setClassModalOpen(true);
  };

  const handleSubmitClass = async (conflictDecisionMade = false) => {
    setSavingClass(true);
    try {
      const res = await saveClubClass({
        id: editingClassId || undefined,
        ...classForm,
        conflictDecisionMade,
        cancelBookingIds: conflictDecisionMade ? cancelBookingIds : undefined,
        cancelFixedBookingIds: conflictDecisionMade ? cancelFixedBookingIds : undefined,
      });

      const conflictPayload = res as {
        needsConflictDecision?: boolean;
        conflicts?: ClassScheduleConflicts;
      };
      if (conflictPayload.needsConflictDecision && conflictPayload.conflicts) {
        const conflicts = conflictPayload.conflicts;
        setPendingConflicts(conflicts);
        // Por defecto preseleccionamos los conflictos para que el admin decida
        setCancelBookingIds(conflicts.bookings.map((b) => b.id));
        setCancelFixedBookingIds(conflicts.fixedBookings.map((fb) => fb.id));
        setConflictsModalOpen(true);
        return;
      }

      if (!res.success) {
        showToast('error', res.error || 'No se pudo guardar la clase.');
        return;
      }

      const cancelledInfo =
        res.data && (res.data.cancelledBookingsCount > 0 || res.data.cancelledFixedCount > 0)
          ? ` (Anulados: ${res.data.cancelledBookingsCount} turno(s) y ${res.data.cancelledFixedCount} abono(s))`
          : '';

      showToast('success', `Clase guardada correctamente${cancelledInfo}.`);
      setConflictsModalOpen(false);
      setClassModalOpen(false);
      await refreshData();
    } finally {
      setSavingClass(false);
    }
  };

  const handleToggleEnrollment = async (cls: AdminClass) => {
    setBusyId(cls.id);
    try {
      const res = await toggleClubClassFlags(cls.id, {
        isEnrollmentOpen: !cls.isEnrollmentOpen,
      });
      if (!res.success) {
        showToast('error', res.error || 'No se pudo actualizar.');
        return;
      }
      showToast(
        'success',
        !cls.isEnrollmentOpen
          ? `Cupos abiertos para "${cls.title}".`
          : `Inscripción cerrada para "${cls.title}".`
      );
      await refreshData();
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (cls: AdminClass) => {
    setBusyId(cls.id);
    try {
      const res = await toggleClubClassFlags(cls.id, { isActive: !cls.isActive });
      if (!res.success) {
        showToast('error', res.error || 'No se pudo cambiar el estado.');
        return;
      }
      showToast(
        'success',
        !cls.isActive
          ? `Clase "${cls.title}" activada (horario bloqueado en la app).`
          : `Clase "${cls.title}" pausada (cancha liberada).`
      );
      await refreshData();
    } finally {
      setBusyId(null);
    }
  };

  const handleAdjustCapacity = async (cls: AdminClass, delta: number) => {
    const nextCap = Math.max(1, cls.maxCapacity + delta);
    if (nextCap < cls.enrollments.length) {
      showToast('error', `Ya hay ${cls.enrollments.length} alumnos activos en esta clase.`);
      return;
    }
    setBusyId(cls.id);
    try {
      const res = await toggleClubClassFlags(cls.id, { maxCapacity: nextCap });
      if (!res.success) {
        showToast('error', res.error || 'Error al ajustar cupo.');
        return;
      }
      await refreshData();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteClass = async (cls: AdminClass) => {
    if (!confirm(`¿Eliminar la clase "${cls.title}" (${DAY_NAMES_ES[cls.dayOfWeek]} ${cls.startTime})? Se liberará el horario en la app.`)) {
      return;
    }
    setBusyId(cls.id);
    try {
      const res = await deleteClubClass(cls.id);
      if (!res.success) {
        showToast('error', res.error || 'No se pudo eliminar.');
        return;
      }
      showToast('success', 'Clase eliminada y horario liberado.');
      if (rosterClassId === cls.id) setRosterClassId(null);
      await refreshData();
    } finally {
      setBusyId(null);
    }
  };

  // --- Handlers Alumnos ---
  const handleEnrollStudent = async () => {
    if (!rosterClass || !selectedPlayer) return;
    setEnrolling(true);
    try {
      const res = await enrollStudentByAdmin({
        classId: rosterClass.id,
        userId: selectedPlayer.id,
        planId: enrollPlanId || null,
        notes: enrollNotes,
      });
      if (!res.success) {
        showToast('error', res.error || 'No se pudo agregar el alumno.');
        return;
      }
      showToast('success', `${selectedPlayer.name} fue cargado en la clase.`);
      setSelectedPlayer(null);
      setEnrollNotes('');
      await refreshData();
    } finally {
      setEnrolling(false);
    }
  };

  const handleRemoveEnrollment = async (enrollmentId: string, studentName: string) => {
    if (!confirm(`¿Dar de baja a ${studentName} de esta clase?`)) return;
    setBusyId(enrollmentId);
    try {
      const res = await removeStudentEnrollmentByAdmin(enrollmentId);
      if (!res.success) {
        showToast('error', res.error || 'No se pudo dar de baja.');
        return;
      }
      showToast('success', `${studentName} fue dado de baja.`);
      await refreshData();
    } finally {
      setBusyId(null);
    }
  };

  const handleChangeEnrollmentPlan = async (enrollmentId: string, planId: string) => {
    const res = await updateEnrollmentPlanByAdmin(enrollmentId, planId || null);
    if (!res.success) {
      showToast('error', res.error || 'No se pudo actualizar la modalidad.');
      return;
    }
    showToast('success', 'Modalidad actualizada.');
    await refreshData();
  };

  // --- Handlers Modalidades ---
  const openCreatePlanModal = () => {
    setEditingPlanId(null);
    setPlanForm({
      name: '',
      classesPerWeek: 1,
      price: 0,
      description: '',
      displayOrder: data.plans.length + 1,
      isActive: true,
    });
    setPlanModalOpen(true);
  };

  const openEditPlanModal = (plan: AdminPlan) => {
    setEditingPlanId(plan.id);
    setPlanForm({
      name: plan.name,
      classesPerWeek: plan.classesPerWeek,
      price: plan.price,
      description: plan.description,
      displayOrder: plan.displayOrder,
      isActive: plan.isActive,
    });
    setPlanModalOpen(true);
  };

  const handleSubmitPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPlan(true);
    try {
      const res = await saveClassPlan({
        id: editingPlanId || undefined,
        ...planForm,
      });
      if (!res.success) {
        showToast('error', res.error || 'No se pudo guardar la modalidad.');
        return;
      }
      showToast('success', 'Modalidad guardada.');
      setPlanModalOpen(false);
      await refreshData();
    } finally {
      setSavingPlan(false);
    }
  };

  const handleDeletePlan = async (plan: AdminPlan) => {
    if (!confirm(`¿Eliminar la modalidad "${plan.name}"?`)) return;
    const res = await deleteClassPlan(plan.id);
    if (!res.success) {
      showToast('error', res.error || 'No se pudo eliminar.');
      return;
    }
    showToast('success', 'Modalidad eliminada.');
    await refreshData();
  };

  return (
    <div className="p-2 md:p-6 space-y-6 max-w-[1600px] mx-auto animate-in fade-in duration-300">
      {/* TOAST */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[120] flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl border text-sm font-bold animate-in slide-in-from-bottom-4 ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-[var(--color-primary)]/15 text-[var(--color-primary)]">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                Clases & Escuela
              </h1>
              <p className="text-xs md:text-sm font-medium text-slate-500 dark:text-slate-400">
                Mapa semanal de clases, modalidades, cupos e integración automática con turnos.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openCreatePlanModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-xs"
          >
            <Layers className="w-4 h-4 text-[var(--color-primary)]" />
            Nueva Modalidad
          </button>
          <button
            type="button"
            onClick={() => openCreateClassModal(1)}
            disabled={data.courts.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[var(--color-primary)] text-[var(--color-primary-foreground)] text-xs sm:text-sm font-black hover:opacity-95 active:scale-95 transition-all shadow-md disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Nueva Clase
          </button>
        </div>
      </div>

      {!data.classesEnabled && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div className="text-xs sm:text-sm">
              <p className="font-black">El módulo de Clases está desactivado en Configuración</p>
              <p className="font-medium opacity-85">
                Mientras esté desactivado, los alumnos no verán Clases en la PWA ni se bloquearán los turnos de cancha.
              </p>
            </div>
          </div>
          <Link
            href="/admin/settings"
            className="shrink-0 px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 transition-colors text-center"
          >
            Activar en Configuración
          </Link>
        </div>
      )}

      {/* KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">Clases Activas</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{stats.activeClassesCount}</p>
          <p className="text-xs text-slate-500 mt-0.5">{stats.openForSignup} abiertas con cupo</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">Alumnos Cargados</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {stats.occupiedSpots}
            <span className="text-sm font-bold text-slate-400"> / {stats.totalCapacity}</span>
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Lugares ocupados esta semana</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">Cupos Libres</p>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{stats.freeSpots}</p>
          <p className="text-xs text-slate-500 mt-0.5">Disponibles entre clases activas</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">Modalidades</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{stats.activePlansCount}</p>
          <p className="text-xs text-slate-500 mt-0.5">Planes semanales activos</p>
        </div>
      </div>

      {/* TABS + FILTERS BAR */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-3 sm:p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl w-fit">
          {[
            { id: 'map' as const, label: 'Mapa Semanal', icon: Calendar },
            { id: 'plans' as const, label: `Modalidades (${data.plans.length})`, icon: Layers },
            { id: 'students' as const, label: `Alumnos (${allEnrollments.length})`, icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar clase, profe o alumno..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
            />
          </div>

          {activeTab === 'map' && (
            <>
              <select
                value={courtFilter}
                onChange={(e) => setCourtFilter(e.target.value)}
                className="px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 outline-none"
              >
                <option value="ALL">Todas las canchas</option>
                {data.courts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 outline-none"
              >
                <option value="ALL">Todos los estados</option>
                <option value="OPEN">Inscripción abierta</option>
                <option value="FREE_SPOTS">Con cupos libres</option>
                <option value="CLOSED">Inscripción cerrada</option>
                <option value="PAUSED">Clases pausadas</option>
              </select>
            </>
          )}
        </div>
      </div>

      {/* TAB 1: MAPA SEMANAL DE CLASES */}
      {activeTab === 'map' && (
        <div className="overflow-x-auto pb-2">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 min-w-[280px] xl:min-w-[1180px]">
            {WEEK_DAYS_ORDERED.map((dayIdx) => {
              const dayClasses = filteredClasses.filter((c) => c.dayOfWeek === dayIdx);
              return (
                <div
                  key={dayIdx}
                  className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden shadow-xs"
                >
                  <div className="px-3.5 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        {DAY_NAMES_ES[dayIdx]}
                      </h3>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {dayClasses.length} {dayClasses.length === 1 ? 'clase' : 'clases'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCreateClassModal(dayIdx)}
                      title={`Agregar clase el ${DAY_NAMES_ES[dayIdx]}`}
                      className="p-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-2.5 space-y-2.5 flex-1">
                    {dayClasses.length === 0 ? (
                      <div className="py-10 text-center text-xs font-medium text-slate-400">
                        Sin clases este día
                      </div>
                    ) : (
                      dayClasses.map((cls) => {
                        const occupied = cls.enrollments.length;
                        const free = Math.max(0, cls.maxCapacity - occupied);
                        const pct = Math.min(100, Math.round((occupied / cls.maxCapacity) * 100));
                        const isBusy = busyId === cls.id;

                        return (
                          <div
                            key={cls.id}
                            className={`rounded-2xl border p-3 space-y-2.5 transition-all ${
                              !cls.isActive
                                ? 'bg-slate-100/70 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 opacity-70'
                                : free === 0
                                ? 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-200 dark:border-amber-900/40'
                                : cls.isEnrollmentOpen
                                ? 'bg-sky-50/50 dark:bg-sky-950/20 border-sky-200 dark:border-sky-900/50'
                                : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {/* Top row: Hora + Estado */}
                            <div className="flex items-start justify-between gap-2">
                              <span className="inline-flex items-center gap-1 text-[11px] font-black text-slate-800 dark:text-slate-200">
                                <Clock className="w-3 h-3 text-sky-500" />
                                {cls.startTime} - {cls.endTime}
                              </span>
                              <span
                                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                  !cls.isActive
                                    ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                                    : !cls.isEnrollmentOpen
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                                    : free === 0
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                }`}
                              >
                                {!cls.isActive
                                  ? 'Pausada'
                                  : !cls.isEnrollmentOpen
                                  ? 'Cerrada'
                                  : free === 0
                                  ? 'Completa'
                                  : `${free} libre${free > 1 ? 's' : ''}`}
                              </span>
                            </div>

                            {/* Info clase */}
                            <div>
                              <h4 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                                {cls.title}
                              </h4>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-1">
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="w-3 h-3" />
                                  {cls.courtName}
                                </span>
                                {cls.coachName && <span>· Prof. {cls.coachName}</span>}
                                {cls.level && (
                                  <span className="px-1.5 py-0.2 rounded bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-[10px]">
                                    {cls.level}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Barra de cupos + ajuste rápido */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-bold">
                                <span className="text-slate-600 dark:text-slate-300">
                                  Cupos: {occupied}/{cls.maxCapacity}
                                </span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={isBusy || cls.maxCapacity <= 1}
                                    onClick={() => handleAdjustCapacity(cls, -1)}
                                    className="w-5 h-5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-black hover:border-slate-400 disabled:opacity-40"
                                    title="Reducir cupo máximo"
                                  >
                                    -
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleAdjustCapacity(cls, 1)}
                                    className="w-5 h-5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-black hover:border-slate-400 disabled:opacity-40"
                                    title="Ampliar cupo máximo"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    free === 0 ? 'bg-amber-500' : 'bg-sky-500'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>

                            {/* Preview de alumnos */}
                            {cls.enrollments.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {cls.enrollments.slice(0, 4).map((e) => (
                                  <span
                                    key={e.id}
                                    className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 truncate max-w-[115px]"
                                  >
                                    {e.user.name || 'Socio'} {e.user.lastName?.[0] ? `${e.user.lastName[0]}.` : ''}
                                  </span>
                                ))}
                                {cls.enrollments.length > 4 && (
                                  <span className="text-[10px] font-bold text-slate-500 px-1">
                                    +{cls.enrollments.length - 4}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Acciones rápidas */}
                            <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-slate-200/70 dark:border-slate-800">
                              <button
                                type="button"
                                onClick={() => {
                                  setRosterClassId(cls.id);
                                  setSelectedPlayer(null);
                                  setEnrollPlanId(data.plans.find((p) => p.isActive)?.id || '');
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-sky-400 transition-colors"
                              >
                                <Users className="w-3.5 h-3.5 text-sky-500" />
                                Alumnos
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleEnrollment(cls)}
                                title={cls.isEnrollmentOpen ? 'Cerrar cupos (inscripción PWA)' : 'Abrir cupos (inscripción PWA)'}
                                className={`p-1.5 rounded-xl border transition-colors ${
                                  cls.isEnrollmentOpen
                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {cls.isEnrollmentOpen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleActive(cls)}
                                title={cls.isActive ? 'Pausar clase (libera cancha)' : 'Activar clase (anula turnos)'}
                                className={`p-1.5 rounded-xl border transition-colors ${
                                  cls.isActive
                                    ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600'
                                    : 'bg-amber-100 dark:bg-amber-950/60 border-amber-300 text-amber-700'
                                }`}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => openEditClassModal(cls)}
                                title="Editar clase"
                                className="p-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[var(--color-primary)] transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: MODALIDADES / TIPOS DE CLASE */}
      {activeTab === 'plans' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                Modalidades y Tarifas Informativas
              </h2>
              <p className="text-xs text-slate-500">
                Configurá planes como &quot;1 x semana&quot;, &quot;2 x semana&quot;, etc. Los alumnos eligen su modalidad en la PWA.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreatePlanModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--color-primary)] text-[var(--color-primary-foreground)] text-xs font-black"
            >
              <Plus className="w-4 h-4" /> Crear Modalidad
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase tracking-wider text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-4">Modalidad</th>
                  <th className="py-3 px-4">Frecuencia</th>
                  <th className="py-3 px-4">Valor Informativo</th>
                  <th className="py-3 px-4">Inscripciones</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {data.plans.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                      Aún no creaste modalidades. Creá una como &quot;1 x semana&quot; o &quot;2 x semana&quot;.
                    </td>
                  </tr>
                ) : (
                  data.plans.map((plan) => (
                    <tr key={plan.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3.5 px-4">
                        <p className="font-black text-slate-900 dark:text-white">{plan.name}</p>
                        {plan.description && (
                          <p className="text-xs text-slate-500 truncate max-w-xs">{plan.description}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-700 dark:text-slate-300">
                        {plan.classesPerWeek} {plan.classesPerWeek === 1 ? 'clase' : 'clases'} / semana
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900 dark:text-white">
                        ${plan.price.toLocaleString('es-AR')}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 font-semibold">
                        {plan.activeEnrollmentsCount} activas
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-[11px] font-black px-2.5 py-1 rounded-full ${
                            plan.isActive
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {plan.isActive ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditPlanModal(plan)}
                            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                            title="Editar modalidad"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePlan(plan)}
                            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600"
                            title="Eliminar modalidad"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: LISTADO GENERAL DE ALUMNOS INSCRIPTOS */}
      {activeTab === 'students' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase tracking-wider text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-4">Alumno</th>
                  <th className="py-3 px-4">Clase</th>
                  <th className="py-3 px-4">Horario & Cancha</th>
                  <th className="py-3 px-4">Modalidad</th>
                  <th className="py-3 px-4">Origen</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {allEnrollments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                      No hay alumnos inscriptos con ese filtro.
                    </td>
                  </tr>
                ) : (
                  allEnrollments.map((row) => {
                    const fullName = `${row.user.name || ''} ${row.user.lastName || ''}`.trim() || 'Socio';
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900 dark:text-white">{fullName}</p>
                          <p className="text-xs text-slate-500">
                            {row.user.phone || 'Sin teléfono'} {row.user.category ? `· ${row.user.category}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-200">
                          {row.classTitle}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {DAY_NAMES_ES[row.dayOfWeek]} {row.startTime} - {row.endTime} · {row.courtName}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={row.planId || ''}
                            onChange={(e) => handleChangeEnrollmentPlan(row.id, e.target.value)}
                            className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                          >
                            <option value="">Sin modalidad</option>
                            {data.plans.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} (${p.price.toLocaleString('es-AR')})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                              row.source === 'PWA'
                                ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {row.source}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            disabled={busyId === row.id}
                            onClick={() => handleRemoveEnrollment(row.id, fullName)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          >
                            <UserMinus className="w-3.5 h-3.5" /> Baja
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR CLASE */}
      {classModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                {editingClassId ? 'Editar Clase' : 'Nueva Clase'}
              </h3>
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitClass(false);
              }}
              className="p-6 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Nombre de la Clase *
                  </label>
                  <input
                    type="text"
                    required
                    value={classForm.title}
                    onChange={(e) => setClassForm({ ...classForm, title: e.target.value })}
                    placeholder="Ej: Escuela Nivel 6ta/7ma"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Cancha *
                  </label>
                  <select
                    required
                    value={classForm.courtId}
                    onChange={(e) => setClassForm({ ...classForm, courtId: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white"
                  >
                    {data.courts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Día de la semana *
                  </label>
                  <select
                    value={classForm.dayOfWeek}
                    onChange={(e) => setClassForm({ ...classForm, dayOfWeek: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white"
                  >
                    {WEEK_DAYS_ORDERED.map((d) => (
                      <option key={d} value={d}>
                        {DAY_NAMES_ES[d]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Hora Inicio *
                  </label>
                  <input
                    type="time"
                    required
                    value={classForm.startTime}
                    onChange={(e) => setClassForm({ ...classForm, startTime: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Hora Fin *
                  </label>
                  <input
                    type="time"
                    required
                    value={classForm.endTime}
                    onChange={(e) => setClassForm({ ...classForm, endTime: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Profesor / Coach
                  </label>
                  <input
                    type="text"
                    value={classForm.coachName}
                    onChange={(e) => setClassForm({ ...classForm, coachName: e.target.value })}
                    placeholder="Ej: Prof. Martín"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Nivel / Categoría
                  </label>
                  <input
                    type="text"
                    value={classForm.level}
                    onChange={(e) => setClassForm({ ...classForm, level: e.target.value })}
                    placeholder="Ej: Principiante / 6ta"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Cupo Máximo *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={classForm.maxCapacity}
                    onChange={(e) => setClassForm({ ...classForm, maxCapacity: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex flex-col justify-end gap-2">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={classForm.isActive}
                      onChange={(e) => setClassForm({ ...classForm, isActive: e.target.checked })}
                      className="rounded accent-[var(--color-primary)] w-4 h-4"
                    />
                    Clase activa (bloquea turnos en cancha)
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={classForm.isEnrollmentOpen}
                      onChange={(e) => setClassForm({ ...classForm, isEnrollmentOpen: e.target.checked })}
                      className="rounded accent-[var(--color-primary)] w-4 h-4"
                    />
                    Cupos abiertos en la PWA
                  </label>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Descripción / Notas
                  </label>
                  <textarea
                    rows={2}
                    value={classForm.description}
                    onChange={(e) => setClassForm({ ...classForm, description: e.target.value })}
                    placeholder="Detalle opcional visible para los jugadores..."
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
                {editingClassId ? (
                  <button
                    type="button"
                    onClick={() => {
                      const cls = data.classes.find((c) => c.id === editingClassId);
                      if (cls) {
                        setClassModalOpen(false);
                        void handleDeleteClass(cls);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="w-4 h-4" /> Eliminar Clase
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setClassModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingClass}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--color-primary)] text-[var(--color-primary-foreground)] text-xs sm:text-sm font-black disabled:opacity-50"
                  >
                    {savingClass && <Loader2 className="w-4 h-4 animate-spin" />}
                    Guardar Clase
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DECISIÓN DE CONFLICTOS CON TURNOS / ABONOS FIJOS */}
      {conflictsModalOpen && pendingConflicts && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-amber-300 dark:border-amber-800 w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3 bg-amber-50 dark:bg-amber-950/30">
              <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0" />
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Conflictos Detectados en ese Horario
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Elegí qué turnos o abonos fijos querés anular antes de guardar la clase. Los no marcados se conservarán.
                </p>
              </div>
            </div>

            <div className="p-6 space-y-5">
              {pendingConflicts.bookings.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                      Turnos Futuros ({pendingConflicts.bookings.length})
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        setCancelBookingIds(
                          cancelBookingIds.length === pendingConflicts.bookings.length
                            ? []
                            : pendingConflicts.bookings.map((b) => b.id)
                        )
                      }
                      className="text-xs font-bold text-[var(--color-primary)] hover:underline"
                    >
                      {cancelBookingIds.length === pendingConflicts.bookings.length
                        ? 'Desmarcar todos'
                        : 'Marcar todos para anular'}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {pendingConflicts.bookings.map((b) => {
                      const checked = cancelBookingIds.includes(b.id);
                      return (
                        <label
                          key={b.id}
                          className={`flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer transition-colors ${
                            checked
                              ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800'
                              : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setCancelBookingIds((prev) =>
                                  e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id)
                                )
                              }
                              className="w-4 h-4 accent-rose-600"
                            />
                            <div>
                              <p className="text-sm font-bold text-slate-900 dark:text-white">
                                {b.clientName} <span className="text-xs font-normal text-slate-500">({b.clientPhone})</span>
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-400">
                                {b.dateStr} · {b.timeLabel} - {b.endTimeLabel} ({b.status})
                              </p>
                            </div>
                          </div>
                          <span className="text-[11px] font-black text-rose-600">
                            {checked ? 'Se anulará' : 'Se conserva'}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {pendingConflicts.fixedBookings.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                      Turnos Fijos / Abonos ({pendingConflicts.fixedBookings.length})
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        setCancelFixedBookingIds(
                          cancelFixedBookingIds.length === pendingConflicts.fixedBookings.length
                            ? []
                            : pendingConflicts.fixedBookings.map((fb) => fb.id)
                        )
                      }
                      className="text-xs font-bold text-[var(--color-primary)] hover:underline"
                    >
                      {cancelFixedBookingIds.length === pendingConflicts.fixedBookings.length
                        ? 'Desmarcar todos'
                        : 'Marcar todos para anular'}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {pendingConflicts.fixedBookings.map((fb) => {
                      const checked = cancelFixedBookingIds.includes(fb.id);
                      return (
                        <label
                          key={fb.id}
                          className={`flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer transition-colors ${
                            checked
                              ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800'
                              : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setCancelFixedBookingIds((prev) =>
                                  e.target.checked ? [...prev, fb.id] : prev.filter((id) => id !== fb.id)
                                )
                              }
                              className="w-4 h-4 accent-rose-600"
                            />
                            <div>
                              <p className="text-sm font-bold text-slate-900 dark:text-white">
                                {fb.clientName} <span className="text-xs font-normal text-slate-500">({fb.clientPhone})</span>
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-400">
                                Abono {fb.dayName} · {fb.startTime} - {fb.endTime}
                              </p>
                            </div>
                          </div>
                          <span className="text-[11px] font-black text-rose-600">
                            {checked ? 'Se dará de baja' : 'Se conserva'}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setConflictsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Volver y Cambiar Horario
                </button>
                <button
                  type="button"
                  disabled={savingClass}
                  onClick={() => void handleSubmitClass(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-black disabled:opacity-50"
                >
                  {savingClass && <Loader2 className="w-4 h-4 animate-spin" />}
                  Confirmar y Guardar Clase
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ALUMNOS DE UNA CLASE */}
      {rosterClass && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">{rosterClass.title}</h3>
                <p className="text-xs text-slate-500 font-semibold">
                  {DAY_NAMES_ES[rosterClass.dayOfWeek]} {rosterClass.startTime} - {rosterClass.endTime} ·{' '}
                  {rosterClass.courtName} · Cupos {rosterClass.enrollments.length}/{rosterClass.maxCapacity}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRosterClassId(null)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Cargar alumno */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                  <UserPlus className="w-4 h-4 text-[var(--color-primary)]" />
                  Cargar Alumno a esta Clase
                </div>

                <AdminPlayerPicker
                  selectedPlayer={selectedPlayer}
                  onSelect={setSelectedPlayer}
                  required={false}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      Modalidad (opcional)
                    </label>
                    <select
                      value={enrollPlanId}
                      onChange={(e) => setEnrollPlanId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      <option value="">Sin modalidad asignada</option>
                      {data.plans
                        .filter((p) => p.isActive)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (${p.price.toLocaleString('es-AR')})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      Nota interna (opcional)
                    </label>
                    <input
                      type="text"
                      value={enrollNotes}
                      onChange={(e) => setEnrollNotes(e.target.value)}
                      placeholder="Ej: Alumna fija desde marzo"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!selectedPlayer || enrolling || rosterClass.enrollments.length >= rosterClass.maxCapacity}
                    onClick={() => void handleEnrollStudent()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--color-primary)] text-[var(--color-primary-foreground)] text-xs font-black disabled:opacity-50"
                  >
                    {enrolling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {rosterClass.enrollments.length >= rosterClass.maxCapacity
                      ? 'Cupo Completo'
                      : 'Agregar a la Clase'}
                  </button>
                </div>
              </div>

              {/* Lista de inscriptos */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
                  Alumnos Inscriptos ({rosterClass.enrollments.length})
                </h4>

                {rosterClass.enrollments.length === 0 ? (
                  <div className="py-8 text-center text-sm text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                    Todavía no hay alumnos cargados en esta clase.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {rosterClass.enrollments.map((e) => {
                      const name = `${e.user.name || ''} ${e.user.lastName || ''}`.trim() || 'Socio';
                      return (
                        <div
                          key={e.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-slate-900 dark:text-white">{name}</span>
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {e.source}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500">
                              {e.user.phone || 'Sin teléfono'} {e.user.dni ? `· DNI ${e.user.dni}` : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              value={e.planId || ''}
                              onChange={(ev) => void handleChangeEnrollmentPlan(e.id, ev.target.value)}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                              <option value="">Sin modalidad</option>
                              {data.plans.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              disabled={busyId === e.id}
                              onClick={() => void handleRemoveEnrollment(e.id, name)}
                              className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              title="Dar de baja"
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL MODALIDAD / PLAN */}
      {planModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 w-full max-w-md shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                {editingPlanId ? 'Editar Modalidad' : 'Nueva Modalidad de Clases'}
              </h3>
              <button
                type="button"
                onClick={() => setPlanModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPlan} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Nombre de la modalidad *
                </label>
                <input
                  type="text"
                  required
                  value={planForm.name}
                  onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                  placeholder="Ej: 2 x semana"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Clases por semana *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={14}
                    required
                    value={planForm.classesPerWeek}
                    onChange={(e) => setPlanForm({ ...planForm, classesPerWeek: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Valor informativo ($)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    required
                    value={planForm.price}
                    onChange={(e) => setPlanForm({ ...planForm, price: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Descripción (opcional)
                </label>
                <textarea
                  rows={2}
                  value={planForm.description}
                  onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                  placeholder="Ej: Incluye 2 clases semanales fijas, abono mensual informativo."
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={planForm.isActive}
                  onChange={(e) => setPlanForm({ ...planForm, isActive: e.target.checked })}
                  className="w-4 h-4 accent-[var(--color-primary)]"
                />
                Modalidad activa para nuevas inscripciones
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--color-primary)] text-[var(--color-primary-foreground)] text-xs sm:text-sm font-black disabled:opacity-50"
                >
                  {savingPlan && <Loader2 className="w-4 h-4 animate-spin" />}
                  Guardar Modalidad
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
