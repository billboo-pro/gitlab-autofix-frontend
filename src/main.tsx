import { createRoot } from 'react-dom/client'
import './styles.css'
import { startDashboard } from './startup'

const root = createRoot(document.getElementById('root')!)
void startDashboard(root, { origin: window.location.origin, allowedOrigins: __AUTOFIX_ALLOWED_ORIGINS__, mode: __AUTOFIX_MODE__ })
