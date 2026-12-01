import { UpdateBanner } from './components/UpdateBanner';
import { formatNextUp } from './core/nextUp';

export default function App() {
  return (
    <div className="safe-area mx-auto flex min-h-dvh max-w-md flex-col">
      <header className="text-sm font-medium text-slate-400">Workout Pacer</header>
      <main className="flex flex-1 items-center justify-center">
        <h1 className="text-center text-4xl font-bold">{formatNextUp()}</h1>
      </main>
      <footer>
        <UpdateBanner />
      </footer>
    </div>
  );
}
