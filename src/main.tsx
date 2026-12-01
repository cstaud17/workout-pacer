import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { db } from './db/db';
import './index.css';

// Open eagerly so a schema problem shows up at launch, not mid-workout.
db.open().catch((error: unknown) => {
  console.error('Could not open the workout database', error);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
