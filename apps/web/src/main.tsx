import '@fontsource/stardos-stencil/400.css';
import '@fontsource/stardos-stencil/700.css';
import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/instrument-sans/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './app/App';
import { AppProvider } from './app/providers/AppProvider';
import { ensureDemoSeed } from './data/repositories';
import './index.css';

function DataBootstrap({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    ensureDemoSeed()
      .then(() => setReady(true))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'No se pudo inicializar la base de datos local'));
  }, []);
  if (error) return <main className="bootError">Error de datos locales: {error}</main>;
  if (!ready) return <main className="bootError">Cargando datos de demostración…</main>;
  return <>{children}</>;
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 1000 * 30, refetchOnWindowFocus: false } },
});

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AppProvider>
        <DataBootstrap>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </DataBootstrap>
      </AppProvider>
    </QueryClientProvider>
  </StrictMode>,
);
