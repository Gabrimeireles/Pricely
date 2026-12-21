import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';

import { MonetaryPrivacyProvider } from './app/monetary-privacy-context';
import { PricelyProvider } from './app/pricely-context';
import { createQueryClient } from './app/queries';
import { ThemeProvider } from './app/theme-context';
import { TooltipProvider } from './components/ui/tooltip';
import './index.css';
import { appRouter } from './routes/app-router';

const rootElement = document.getElementById('root');
if (!rootElement)
  throw new Error('index.html sem #root: o app não tem onde montar.');

const queryClient = createQueryClient();

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider>
          <MonetaryPrivacyProvider>
            <PricelyProvider>
              <RouterProvider router={appRouter} />
            </PricelyProvider>
          </MonetaryPrivacyProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
