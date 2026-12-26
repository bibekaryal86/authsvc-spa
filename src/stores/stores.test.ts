import { ACTION_TYPE, STORAGE_KEYS, THEME_MODES } from '@constants'
import { query } from '@queries'
import {
  resetAllStores,
  useAlertStore,
  usePermissionStore,
  usePlatformStore,
  useProfileStore,
  useRoleStore,
  useSpinnerStore,
  useThemeStore,
} from '@stores'
import { describe, expect, it } from 'vitest'

import { makePermission, makePlatform, makePpr, makeProfile, makePrp, makeRole } from '../test/fixtures'

describe('entity modals', () => {
  it('opens and closes the platform modal', () => {
    const platform = makePlatform()
    usePlatformStore.getState().openPlatformModal(ACTION_TYPE.UPDATE, platform)
    expect(usePlatformStore.getState()).toMatchObject({
      isPlatformModalOpen: true,
      platformModalAction: 'UPDATE',
      selectedPlatform: platform,
    })

    usePlatformStore.getState().closePlatformModal()
    expect(usePlatformStore.getState()).toEqual(usePlatformStore.getInitialState())

    usePlatformStore.getState().openPlatformModal(ACTION_TYPE.CREATE)
    expect(usePlatformStore.getState().selectedPlatform).toBeNull()
  })

  it('opens and closes the role modal', () => {
    const role = makeRole()
    useRoleStore.getState().openRoleModal(ACTION_TYPE.UPDATE, role)
    expect(useRoleStore.getState()).toMatchObject({
      isRoleModalOpen: true,
      roleModalAction: 'UPDATE',
      selectedRole: role,
    })

    useRoleStore.getState().closeRoleModal()
    expect(useRoleStore.getState()).toEqual(useRoleStore.getInitialState())

    useRoleStore.getState().openRoleModal(ACTION_TYPE.CREATE)
    expect(useRoleStore.getState().selectedRole).toBeNull()
  })

  it('opens and closes the permission modal', () => {
    const permission = makePermission()
    usePermissionStore.getState().openPermissionModal(ACTION_TYPE.UPDATE, permission)
    expect(usePermissionStore.getState()).toMatchObject({
      isPermissionModalOpen: true,
      permissionModalAction: 'UPDATE',
      selectedPermission: permission,
    })

    usePermissionStore.getState().closePermissionModal()
    expect(usePermissionStore.getState()).toEqual(usePermissionStore.getInitialState())

    usePermissionStore.getState().openPermissionModal(ACTION_TYPE.CREATE)
    expect(usePermissionStore.getState().selectedPermission).toBeNull()
  })

  it('opens and closes the profile modal', () => {
    const profile = makeProfile()
    useProfileStore.getState().openProfileModal(ACTION_TYPE.UPDATE_EMAIL, profile)
    expect(useProfileStore.getState()).toMatchObject({
      isProfileModalOpen: true,
      profileModalAction: 'UPDATE_EMAIL',
      selectedProfile: profile,
    })

    useProfileStore.getState().closeProfileModal()
    expect(useProfileStore.getState()).toEqual(useProfileStore.getInitialState())

    useProfileStore.getState().openProfileModal(ACTION_TYPE.CREATE)
    expect(useProfileStore.getState().selectedProfile).toBeNull()
  })
})

describe('assignment modals', () => {
  it.each([
    ['platform', usePlatformStore],
    ['role', useRoleStore],
    ['permission', usePermissionStore],
  ] as const)('opens and closes the PRP modal for a %s', (_, store) => {
    const prp = makePrp()
    store.getState().openPrpModal(ACTION_TYPE.UNASSIGN, prp)
    expect(store.getState()).toMatchObject({ isPrpModalOpen: true, prpModalAction: 'UNASSIGN', selectedPrp: prp })

    store.getState().closePrpModal()
    expect(store.getState()).toEqual(store.getInitialState())

    store.getState().openPrpModal(ACTION_TYPE.ASSIGN)
    expect(store.getState().selectedPrp).toBeNull()
  })

  it.each([
    ['platform', usePlatformStore],
    ['role', useRoleStore],
    ['profile', useProfileStore],
  ] as const)('opens and closes the PPR modal for a %s', (_, store) => {
    const ppr = makePpr()
    store.getState().openPprModal(ACTION_TYPE.UNASSIGN, ppr)
    expect(store.getState()).toMatchObject({ isPprModalOpen: true, pprModalAction: 'UNASSIGN', selectedPpr: ppr })

    store.getState().closePprModal()
    expect(store.getState()).toEqual(store.getInitialState())

    store.getState().openPprModal(ACTION_TYPE.ASSIGN)
    expect(store.getState().selectedPpr).toBeNull()
  })
})

describe('alert, spinner and theme', () => {
  it('shows and hides alerts', () => {
    useAlertStore.getState().showAlert('info', 'Hello')
    expect(useAlertStore.getState()).toMatchObject({ isOpen: true, messageType: 'info', messageText: 'Hello' })

    // The text stays until reset so it does not vanish during the closing animation
    useAlertStore.getState().hideAlert()
    expect(useAlertStore.getState()).toMatchObject({ isOpen: false, messageText: 'Hello' })
  })

  it('sets the spinner', () => {
    useSpinnerStore.getState().setLoading(true)
    expect(useSpinnerStore.getState().isLoading).toBe(true)
  })

  it('toggles, sets and persists the theme', async () => {
    useThemeStore.getState().toggleTheme()
    expect(useThemeStore.getState().mode).toBe('dark')
    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEYS.THEME)!).state.mode).toBe('dark')

    useThemeStore.getState().toggleTheme()
    expect(useThemeStore.getState().mode).toBe('light')

    useThemeStore.getState().setTheme(THEME_MODES.DARK)
    expect(useThemeStore.getState().mode).toBe('dark')
  })

  it('restores a saved theme and can clear it', async () => {
    sessionStorage.setItem(STORAGE_KEYS.THEME, JSON.stringify({ state: { mode: 'dark' }, version: 0 }))
    await useThemeStore.persist.rehydrate()
    expect(useThemeStore.getState().mode).toBe('dark')

    useThemeStore.persist.clearStorage()
    expect(sessionStorage.getItem(STORAGE_KEYS.THEME)).toBeNull()
  })
})

describe('resetAllStores', () => {
  it('returns every store to its initial state and clears cached queries', () => {
    query.setQueryData(['platforms'], [])
    useAlertStore.getState().showAlert('error', 'Oops')
    useSpinnerStore.getState().showSpinner()
    usePermissionStore.getState().setSelectedPlatform('AUTHSVC')
    useProfileStore.getState().setSelectedPlatform('AUTHSVC')
    for (const store of [usePlatformStore, useRoleStore, usePermissionStore, useProfileStore]) {
      store.getState().setSelectedStatus('deleted')
      store.getState().setIncludeDeleted(true)
      store.getState().setShowHistory(true)
    }

    resetAllStores()

    expect(query.getQueryData(['platforms'])).toBeUndefined()
    for (const store of [
      useAlertStore,
      useSpinnerStore,
      usePlatformStore,
      useRoleStore,
      usePermissionStore,
      useProfileStore,
    ]) {
      expect(store.getState()).toEqual(store.getInitialState())
    }
  })
})
