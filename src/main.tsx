import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/mountains-of-christmas/700.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource/cormorant-garamond/700.css'
import '@fontsource/lato/400.css'
import '@fontsource/lato/700.css'
import './styles.css'
import { App } from './App.tsx'

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
