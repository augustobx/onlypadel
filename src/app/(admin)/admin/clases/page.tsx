import { getAdminClassesData } from '@/actions/classes';
import ClassesAdminClient from './ClassesAdminClient';

export const dynamic = 'force-dynamic';

export default async function AdminClassesPage() {
  const res = await getAdminClassesData();

  if (!res.success || !res.data) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="rounded-3xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/20 p-6 text-rose-700 dark:text-rose-300 font-bold">
          {res.error || 'No se pudo cargar el módulo de Clases.'}
        </div>
      </div>
    );
  }

  return <ClassesAdminClient initialData={res.data} />;
}
