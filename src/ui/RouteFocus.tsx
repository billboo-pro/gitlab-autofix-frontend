import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

export default function RouteFocus() {
  const { pathname } = useLocation()
  useEffect(() => {
    document.getElementById('main-content')?.focus({ preventScroll: true })
    const section = pathname.split('/')[1] || 'overview'
    document.title = `Autofix · ${section[0].toUpperCase()}${section.slice(1)}`
  }, [pathname])
  return null
}
