import { AppStatus } from './components/AppStatus';
import { useRoute } from './components/navigation';
import { secondaryButton } from './components/ui';
import { formatNextUp } from './core/nextUp';
import { formatRoute, type Route } from './core/route';
import { ExerciseForm } from './features/exercises/ExerciseForm';
import { ExerciseList } from './features/exercises/ExerciseList';
import { ExerciseView } from './features/exercises/ExerciseView';
import { ImportGuide } from './features/exercises/ImportGuide';

function Home() {
  return (
    <>
      <header className="text-sm font-medium text-slate-400">Workout Pacer</header>
      <main className="flex flex-1 items-center justify-center">
        <h1 className="text-center text-4xl font-bold">{formatNextUp()}</h1>
      </main>
      <a href={formatRoute({ name: 'exercises' })} className={secondaryButton}>Exercises</a>
    </>
  );
}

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
  }
}

export default function App() {
  const route = useRoute();
  return (
    <div className="safe-area mx-auto flex min-h-dvh max-w-md flex-col">
      {renderScreen(route)}
      {/* Stays mounted on every screen, so the update check only registers once. */}
      <footer className="pt-4" hidden={route.name !== 'home'}>
        <AppStatus />
      </footer>
    </div>
  );
}
