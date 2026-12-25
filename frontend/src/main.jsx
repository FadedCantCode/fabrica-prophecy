import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/noto-sans-tc/500.css'
import '@fontsource/noto-sans-tc/900.css'
import '@fontsource/unbounded/latin-900.css'
import './styles.css'
import App from './App.jsx'

// The owner's score entry page. Visitors never download it.
const Editor = lazy(() => import('./Editor.jsx'))
const edit = new URLSearchParams(location.search).has('edit')
createRoot(document.getElementById('root')).render(edit ? <Suspense><Editor /></Suspense> : <App />)
