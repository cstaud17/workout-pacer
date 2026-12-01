import { AppStatus } from './components/AppStatus';
import { useEffect, useRef } from 'react';
import { navigate, useRoute } from './components/navigation';
import type { Route } from './core/route';
import { getActiveSession } from './db/sessions';
import { useLiveQuery } from './db/useLiveQuery';
import { ExerciseForm } from './features/exercises/ExerciseForm';
import { ExerciseList } from './features/exercises/ExerciseList';
import { ExerciseView } from './features/exercises/ExerciseView';
import { ImportGuide } from './features/exercises/ImportGuide';
import { OneOff } from './features/runner/OneOff';
import { Runner } from './features/runner/Runner';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { Home } from './features/templates/Home';
import { SplitForm } from './features/templates/SplitForm';
import { SplitView } from './features/templates/SplitView';
import { TemplateForm } from './features/templates/TemplateForm';
import { TemplateList } from './features/templates/TemplateList';
import { TemplateView } from './features/templates/TemplateView';

function renderScreen(route: Route) {
  switch (route.name) {
    case 'home':
      return <Home />;
    case 'exercises':
      return <ExerciseList />;
    case 'exercise-new':
      return <ExerciseForm key="new" />;
    case 'exercise-import':
      return <ImportGuide />;
    case 'exercise':
      return <ExerciseView key={route.id} id={route.id} />;
    case 'exercise-edit':
      return <ExerciseForm key={route.id} id={route.id} />;
    case 'workout':
      return <Runner ending={false} />;
    case 'workout-end':
      return <Runner ending />;
    case 'one-off':
      return <OneOff />;
    case 'settings':
      return <SettingsScreen />;
    case 'workouts':
      return <TemplateList />;
    case 'template-new':
      return <TemplateForm key="new" />;
    case 'template':
      return <TemplateView key={route.id} id={route.id} />;
    case 'template-edit':
      return <TemplateForm key={route.id} id={route.id} />;
    case 'split-new':
      return <SplitForm key="new" />;
    case 'split':
      return <SplitView key={route.id} id={route.id} />;
    case 'split-edit':
      return <SplitForm key={route.id} id={route.id} />;
  }
}

export default function App() {
  const route = useRoute();
  const { data: active } = useLiveQuery(getActiveSession);
  // The app opens on Home after being killed, so go straight back to an open workout, once.
  const resumed = useRef(false);
  useEffect(() => {
    if (active === undefined || resumed.current) return;
    resumed.current = true;
    if (active && route.name === 'home') navigate({ name: 'workout' });
  }, [active, route.name]);

  return (
    <div className="safe-area mx-auto flex min-h-dvh max-w-md flex-col">
      {renderScreen(route)}
      {/* Stays mounted on every screen, so the update check only registers once. */}
      <footer className="pt-4" hidden={route.name !== 'home'}>
        <AppStatus workoutOpen={Boolean(active)} />
      </footer>
    </div>
  );
}
