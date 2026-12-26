import '@testing-library/jest-dom/vitest'
import { query } from '@queries'
import { resetAllStores, useAuthStore, useThemeStore } from '@stores'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

// The app logs token refreshes and failed requests; keep test output readable
beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  resetAllStores()
  query.clear()
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  useThemeStore.setState(useThemeStore.getInitialState(), true)
  localStorage.clear()
  sessionStorage.clear()
})
