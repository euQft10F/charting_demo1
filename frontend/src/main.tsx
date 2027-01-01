import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import App from '@/App'
import '@/index.css'

// Nothing is refetched once loaded: the data doesn't change, except that an upload adds to the list of
// Indices, which then is reloaded.
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: Infinity } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
