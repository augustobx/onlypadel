import { redirect } from 'next/navigation';
import { getUserSession } from '@/actions/user-auth';
import { getSettings } from '@/actions/settings';
import { getPublicClassesData } from '@/actions/classes';
import PublicNavbar from '@/components/PublicNavbar';
import { getReadableForeground, getThemeColors } from '@/lib/color';
import PublicClassesClient from './PublicClassesClient';

export const dynamic = 'force-dynamic';

export default async function ClasesPage() {
  const session = await getUserSession();
  if (!session) {
    redirect('/login-usuario?next=/clases');
  }

  const [settings, classesRes] = await Promise.all([
    getSettings(),
    getPublicClassesData(),
  ]);

  const themeColors = getThemeColors(
    settings?.theme,
    settings?.primaryColor,
    settings?.secondaryColor
  );
  const primaryColor = themeColors.primary;
  const secondaryColor = themeColors.secondary;

  return (
    <div
      data-theme={themeColors.themeName}
      className={`${themeColors.themeClass} min-h-screen bg-[var(--background,#f8fafc)] text-[var(--foreground,#0f172a)] flex flex-col md:items-center md:py-8`}
      style={
        {
          '--color-primary': primaryColor,
          '--color-primary-foreground': getReadableForeground(primaryColor),
          '--color-secondary': secondaryColor,
          '--color-secondary-foreground': getReadableForeground(secondaryColor),
        } as React.CSSProperties
      }
    >
      <div className="relative flex min-h-dvh w-full max-w-md md:max-w-3xl flex-col overflow-hidden bg-white dark:bg-slate-900 md:min-h-0 md:rounded-[2.5rem] md:border md:border-slate-200 md:shadow-2xl dark:border-slate-800">
        <PublicNavbar sysSettings={settings} />

        {!classesRes.success || !classesRes.data ? (
          <div className="p-6 text-center space-y-3">
            <h1 className="text-xl font-black text-slate-900 dark:text-white">
              Módulo de Clases no disponible
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {classesRes.error || 'El club aún no habilitó las inscripciones a clases.'}
            </p>
          </div>
        ) : (
          <PublicClassesClient initialData={classesRes.data} />
        )}
      </div>
    </div>
  );
}
