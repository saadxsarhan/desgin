import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider>
      <App />
      <Toaster
        dir="rtl"
        position="bottom-center"
        toastOptions={{ classNames: { toast: '!bg-ivory !text-ink !border-0 !rounded-2xl !shadow-xl font-sans', description: '!text-ink/70' } }}
      />
    </TooltipProvider>
  </StrictMode>,
)
