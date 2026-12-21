import '@fontsource-variable/inter'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { ScanProvider } from './context/ScanContext'
import { AIProvider } from './context/AIContext'
import { PeopleProvider } from './context/PeopleContext'
import { DashboardProvider } from './context/DashboardContext'
import { AlertProvider } from './context/AlertContext'
import { ToastProvider } from './context/ToastContext'
import { QueueRunProvider } from './context/QueueRunContext'
import { AppearanceProvider } from './context/AppearanceContext'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppearanceProvider>
    <ToastProvider>
      <AlertProvider>
        <AIProvider>
          <QueueRunProvider>
            <ScanProvider>
              <PeopleProvider>
                <DashboardProvider>
                  <App />
                </DashboardProvider>
              </PeopleProvider>
            </ScanProvider>
          </QueueRunProvider>
        </AIProvider>
      </AlertProvider>
    </ToastProvider>
    </AppearanceProvider>
  </React.StrictMode>,
)

// Use contextBridge
window.ipcRenderer.on('main-process-message', (_event, message) => {
  console.log(message)
})
