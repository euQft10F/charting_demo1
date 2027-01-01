import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from '@/App'
import '@/index.css'
import { createQueryClient } from '@/lib/queries'
import { required } from '@/lib/required'

const queryClient = createQueryClient()

createRoot(required(document.querySelector('#root'))).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
