'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  GraduationCap,
  Loader2,
  Lock,
  MapPin,
  Sparkles,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  enrollInClassesPWA,
  getPublicClassesData,
  leaveClassPWA,
} from '@/actions/classes';
import { DAY_NAMES_ES, DAY_SHORT_ES, WEEK_DAYS_ORDERED } from '@/lib/classes/schedule';

type PublicPlan = {
  id: string;
  name: string;
  classesPerWeek: number;
  price: number;
  description: string;
};

type PublicClass = {
  id: string;
  title: string;
  description: string;
  coachName: string;
  level: string;
  courtName: string;
  courtSurface: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  maxCapacity: number;
  enrolledCount: number;
  freeSpots: number;
  isEnrollmentOpen: boolean;
  isUserEnrolled: boolean;
  userEnrollmentId: string | null;
};

type MyEnrollment = {
  id: string;
  classId: string;
  enrolledAt: string;
  plan: {
    id: string;
    name: string;
    classesPerWeek: number;
    price: number;
  } | null;
  clubClass: {
    id: string;
    title: string;
    coachName: string;
    level: string;
    courtName: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    maxCapacity: number;
    enrolledCount: number;
  };
};

type PublicClassesData = {
  plans: PublicPlan[];
  classes: PublicClass[];
  myEnrollments: MyEnrollment[];
};

export default function PublicClassesClient({ initialData }: { initialData: PublicClassesData }) {
  const [data, setData] = useState<PublicClassesData>(initialData);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(
    initialData.plans[0]?.id || null
  );
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [dayFilter, setDayFilter] = useState<number | 'ALL'>('ALL');
  const [submitting, setSubmitting] = useState(false);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const selectedPlan = useMemo(
    () => data.plans.find((p) => p.id === selectedPlanId) || null,
    [data.plans, selectedPlanId]
  );

  const maxSelectCount = selectedPlan ? selectedPlan.classesPerWeek : 1;

  const filteredClasses = useMemo(() => {
    if (dayFilter === 'ALL') return data.classes;
    return data.classes.filter((c) => c.dayOfWeek === dayFilter);
  }, [data.classes, dayFilter]);

  const reloadData = async () => {
    const res = await getPublicClassesData();
    if (res.success && res.data) {
      setData(res.data as PublicClassesData);
    }
  };

  const handleSelectPlan = (planId: string) => {
    setSelectedPlanId(planId);
    const plan = data.plans.find((p) => p.id === planId);
    if (plan && selectedClassIds.length > plan.classesPerWeek) {
      setSelectedClassIds((prev) => prev.slice(0, plan.classesPerWeek));
    }
    setFeedback(null);
  };

  const toggleClassSelection = (cls: PublicClass) => {
    if (cls.isUserEnrolled || !cls.isEnrollmentOpen || cls.freeSpots <= 0) return;
    setFeedback(null);

    setSelectedClassIds((prev) => {
      if (prev.includes(cls.id)) {
        return prev.filter((id) => id !== cls.id);
      }
      if (maxSelectCount === 1) {
        return [cls.id];
      }
      if (prev.length >= maxSelectCount) {
        setFeedback({
          type: 'error',
          text: `La modalidad "${selectedPlan?.name}" permite hasta ${maxSelectCount} clase(s) por semana.`,
        });
        return prev;
      }
      return [...prev, cls.id];
    });
  };

  const handleEnroll = async () => {
    if (selectedClassIds.length === 0) return;
    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await enrollInClassesPWA({
        planId: selectedPlan?.id || null,
        classIds: selectedClassIds,
      });

      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'No se pudo completar la inscripción.' });
        return;
      }

      setSelectedClassIds([]);
      setFeedback({
        type: 'success',
        text: '¡Inscripción confirmada! Quedaste anotado de forma permanente en tus clases.',
      });
      await reloadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeave = async (enrollment: MyEnrollment) => {
    if (
      !confirm(
        `¿Seguro que querés darte de baja de "${enrollment.clubClass.title}" (${DAY_NAMES_ES[enrollment.clubClass.dayOfWeek]} ${enrollment.clubClass.startTime})?`
      )
    ) {
      return;
    }

    setLeavingId(enrollment.id);
    setFeedback(null);

    try {
      const res = await leaveClassPWA(enrollment.id);
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'No se pudo procesar la baja.' });
        return;
      }
      setFeedback({ type: 'success', text: 'Te diste de baja de la clase correctamente.' });
      await reloadData();
    } finally {
      setLeavingId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col p-4 sm:p-6 space-y-6 overflow-y-auto">
      {/* HEADER */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            aria-label="Volver"
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-slate-200"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <GraduationCap className="w-6 h-6 text-[var(--color-primary)]" />
              Clases del Club
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Consultá tus horarios fijos o sumate si quedan cupos libres
            </p>
          </div>
        </div>
      </div>

      {/* FEEDBACK BANNER */}
      {feedback && (
        <div
          className={`rounded-2xl p-3.5 border text-xs sm:text-sm font-bold flex items-start gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* SECCIÓN 1: MIS CLASES */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[var(--color-primary)]" />
            Mis Clases ({data.myEnrollments.length})
          </h2>
          <span className="text-[11px] font-bold text-slate-400">Inscripción permanente</span>
        </div>

        {data.myEnrollments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-5 text-center space-y-1">
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              Todavía no estás anotado en ninguna clase
            </p>
            <p className="text-xs text-slate-500">
              Elegí una modalidad abajo y sumate a un horario con cupos libres.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.myEnrollments.map((enr) => (
              <div
                key={enr.id}
                className="rounded-2xl border border-cyan-200 dark:border-cyan-900/50 bg-cyan-50/50 dark:bg-cyan-950/20 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-600 text-white">
                      {DAY_NAMES_ES[enr.clubClass.dayOfWeek]}
                    </span>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white mt-1.5">
                      {enr.clubClass.title}
                    </h3>
                  </div>
                  {enr.plan && (
                    <span className="text-[11px] font-black text-cyan-800 dark:text-cyan-300 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-xl border border-cyan-200 dark:border-cyan-800">
                      {enr.plan.name}
                    </span>
                  )}
                </div>

                <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300 font-semibold">
                  <p className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    {enr.clubClass.startTime} - {enr.clubClass.endTime} hs
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    {enr.clubClass.courtName}
                    {enr.clubClass.coachName && ` · Prof. ${enr.clubClass.coachName}`}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    Grupo: {enr.clubClass.enrolledCount}/{enr.clubClass.maxCapacity} alumnos
                    {enr.plan && enr.plan.price > 0 && (
                      <span className="ml-auto font-mono font-bold text-slate-800 dark:text-slate-200">
                        ${enr.plan.price.toLocaleString('es-AR')}
                      </span>
                    )}
                  </p>
                </div>

                <div className="pt-2 border-t border-cyan-200/70 dark:border-cyan-900/40 flex justify-end">
                  <button
                    type="button"
                    disabled={leavingId === enr.id}
                    onClick={() => void handleLeave(enr)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-100/70 dark:hover:bg-rose-950/40 transition-colors disabled:opacity-50"
                  >
                    {leavingId === enr.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UserMinus className="w-3.5 h-3.5" />
                    )}
                    Darme de baja
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SECCIÓN 2: MODALIDADES */}
      {data.plans.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--color-primary)]" />
              1. Elegí tu Modalidad
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Valores informativos de referencia. Tu inscripción queda fija semanalmente.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {data.plans.map((plan) => {
              const isSelected = selectedPlanId === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => handleSelectPlan(plan.id)}
                  className={`text-left p-3.5 rounded-2xl border transition-all ${
                    isSelected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 ring-2 ring-[var(--color-primary)]/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-sm text-slate-900 dark:text-white">
                      {plan.name}
                    </span>
                    <span className="font-mono font-black text-sm text-[var(--color-primary)]">
                      ${plan.price.toLocaleString('es-AR')}
                    </span>
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                    Hasta {plan.classesPerWeek} {plan.classesPerWeek === 1 ? 'clase' : 'clases'} por semana
                  </p>
                  {plan.description && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {plan.description}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* SECCIÓN 3: HORARIOS Y CUPOS */}
      <section className="space-y-3 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              {data.plans.length > 0 ? '2. Elegí tus Horarios Disponibles' : 'Horarios Disponibles'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Seleccionados: {selectedClassIds.length} / {maxSelectCount}
            </p>
          </div>
        </div>

        {/* Filtro por día */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setDayFilter('ALL')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 border transition-colors ${
              dayFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-transparent'
            }`}
          >
            Todos
          </button>
          {WEEK_DAYS_ORDERED.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDayFilter(d)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 border transition-colors ${
                dayFilter === d
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-transparent'
              }`}
            >
              {DAY_SHORT_ES[d]}
            </button>
          ))}
        </div>

        {filteredClasses.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
            No hay clases publicadas para este filtro.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredClasses.map((cls) => {
              const isSelected = selectedClassIds.includes(cls.id);
              const canJoin = !cls.isUserEnrolled && cls.isEnrollmentOpen && cls.freeSpots > 0;

              return (
                <button
                  key={cls.id}
                  type="button"
                  disabled={!canJoin}
                  onClick={() => toggleClassSelection(cls)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                    cls.isUserEnrolled
                      ? 'bg-cyan-50/40 dark:bg-cyan-950/15 border-cyan-200 dark:border-cyan-900/40 opacity-85 cursor-default'
                      : !canJoin
                      ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-65 cursor-not-allowed'
                      : isSelected
                      ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/30'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-black uppercase px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {DAY_NAMES_ES[cls.dayOfWeek]}
                      </span>
                      <span className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                        {cls.startTime} - {cls.endTime}
                      </span>
                      {cls.level && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {cls.level}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      {cls.title}
                    </h3>

                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      {cls.courtName}
                      {cls.coachName ? ` · Prof. ${cls.coachName}` : ''}
                    </p>
                    {cls.description && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {cls.description}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0 flex flex-col items-end gap-2">
                    {cls.isUserEnrolled ? (
                      <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300">
                        Ya anotado
                      </span>
                    ) : !cls.isEnrollmentOpen ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        <Lock className="w-3 h-3" /> Cerrada
                      </span>
                    ) : cls.freeSpots === 0 ? (
                      <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Completa
                      </span>
                    ) : (
                      <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {cls.freeSpots} {cls.freeSpots === 1 ? 'cupo libre' : 'cupos libres'}
                      </span>
                    )}

                    {canJoin && (
                      <div
                        className={`w-6 h-6 rounded-full border flex items-center justify-center transition-colors ${
                          isSelected
                            ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--color-primary-foreground)]'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* BARRA DE CONFIRMACIÓN */}
      {selectedClassIds.length > 0 && (
        <div className="sticky bottom-0 z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-black text-slate-900 dark:text-white truncate">
              {selectedClassIds.length} {selectedClassIds.length === 1 ? 'clase seleccionada' : 'clases seleccionadas'}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {selectedPlan
                ? `${selectedPlan.name} · $${selectedPlan.price.toLocaleString('es-AR')} (informativo)`
                : 'Inscripción permanente'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleEnroll()}
            className="shrink-0 inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[var(--color-primary)] text-[var(--color-primary-foreground)] text-xs sm:text-sm font-black shadow-lg active:scale-95 transition-all disabled:opacity-50"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Anotarme
          </button>
        </div>
      )}
    </div>
  );
}
