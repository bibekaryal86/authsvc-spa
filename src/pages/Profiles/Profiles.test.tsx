import { Profiles } from '@pages'
import { useAlertStore } from '@stores'
import { screen, waitFor, within } from '@testing-library/react'
import type { Profile } from '@types'
import { beforeEach, describe, expect, it } from 'vitest'

import { DELETED_DATE, makeAddress, makeProfile } from '../../test/fixtures'
import {
  currentPath,
  makeAxiosError,
  mockApi,
  renderWithProviders,
  selectOption,
  setSuperUser,
} from '../../test/testUtils'

import { ProfilesModal } from './ProfilesModal'

let api: ReturnType<typeof mockApi>
beforeEach(() => {
  api = mockApi()
})

const jane = makeProfile({ id: 1, profileAddress: makeAddress() })
const john = makeProfile({ id: 2, firstName: 'John', lastName: 'Smith', email: 'john@example.com' })
const gone = makeProfile({ id: 3, firstName: 'Al', lastName: 'adams', deletedDate: DELETED_DATE })

const renderPage = async (profiles: Profile[] = [john, jane, gone]) => {
  api.get.mockResolvedValue({ profiles })
  const result = renderWithProviders(<Profiles />)
  await screen.findByRole('table')
  const clickRowAction = (row: string, action: string) =>
    result.user.click(within(screen.getByRole('row', { name: new RegExp(row) })).getByRole('button', { name: action }))
  return { ...result, clickRowAction }
}

const alertState = () => useAlertStore.getState()
const expectModalClosed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0]!.textContent)

describe('list', () => {
  it('shows a loading state, then an empty one', async () => {
    let finishLoading: (value: unknown) => void = () => {}
    api.get.mockReturnValue(new Promise((resolve) => (finishLoading = resolve)))
    renderWithProviders(<Profiles />)
    expect(screen.getByText('Loading profiles...')).toBeInTheDocument()

    finishLoading({ profiles: [] })
    expect(await screen.findByText('No profiles found.')).toBeInTheDocument()
  })

  it('sorts by last name in both directions and opens a profile', async () => {
    const { user } = await renderPage([john, jane, gone, makeProfile({ id: 5, firstName: 'Jill' })])
    expect(names()).toEqual(['adams, Al', 'Doe, Jane', 'Doe, Jill', 'Smith, John'])

    await user.click(screen.getByRole('button', { name: 'Name' }))
    expect(names()).toEqual(['Smith, John', 'Doe, Jane', 'Doe, Jill', 'adams, Al'])

    await user.click(screen.getByRole('button', { name: 'Smith, John' }))
    expect(currentPath()).toBe('/profiles/2')
  })

  it('filters by status and clears the filter', async () => {
    const { user } = await renderPage()
    await selectOption(user, screen.getByRole('combobox'), 'Active Only')
    expect(screen.getByText('Showing 2 of 3 profiles (filtered)')).toBeInTheDocument()
    expect(names()).toEqual(['Doe, Jane', 'Smith, John'])
    await user.click(screen.getByRole('button', { name: 'Clear All' }))

    await selectOption(user, screen.getByRole('combobox'), 'Deleted Only')
    expect(screen.getByText('Showing 1 of 3 profiles (filtered)')).toBeInTheDocument()
    expect(names()).toEqual(['adams, Al'])
    await user.click(screen.getByTestId('CancelIcon'))
    expect(screen.getByText('Showing 3 of 3 profiles')).toBeInTheDocument()
  })

  it('limits regular users to editing', async () => {
    await renderPage()
    expect(screen.queryByRole('button', { name: 'Add Profile' })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Include Deleted' })).not.toBeInTheDocument()
    for (const action of ['Delete', 'Restore', 'Validate', 'Reset']) {
      expect(screen.queryByRole('button', { name: `${action} profile` })).not.toBeInTheDocument()
    }
  })

  it('lets superusers include deleted profiles and restore only those', async () => {
    setSuperUser()
    const { user } = await renderPage()
    expect(screen.getAllByRole('button', { name: 'Restore profile' })).toHaveLength(1)
    expect(within(screen.getByRole('row', { name: /adams/ })).getByText('Inactive')).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Include Deleted' }))
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/v1/profiles', { isIncludeDeleted: true }))
  })
})

describe('creating', () => {
  beforeEach(() => setSuperUser())

  it('sends the profile and address', async () => {
    const { user } = await renderPage()
    await user.click(screen.getByRole('button', { name: 'Add Profile' }))

    const values: [RegExp, string][] = [
      [/First Name/, 'New'],
      [/Last Name/, 'User'],
      [/^Email/, 'new@example.com'],
      [/Phone/, '555'],
      [/^Password/, 'password1'],
      [/Street Address/, '1 Elm'],
      [/City/, 'Reno'],
      [/State/, 'NV'],
      [/Postal Code/, '89501'],
    ]
    for (const [label, value] of values) await user.type(screen.getByLabelText(label), value)
    await user.clear(screen.getByLabelText(/Country/))
    await user.click(screen.getByRole('checkbox', { name: 'Guest User' }))
    await user.click(screen.getByRole('button', { name: 'Create Profile' }))

    await expectModalClosed()
    expect(api.post.mock.calls[0]![1]).toEqual({
      firstName: 'New',
      lastName: 'User',
      email: 'new@example.com',
      phone: '555',
      password: 'password1',
      guestUser: true,
      addressRequest: {
        id: null,
        profileId: 0,
        street: '1 Elm',
        city: 'Reno',
        state: 'NV',
        postalCode: '89501',
        country: null,
      },
    })
    expect(alertState()).toMatchObject({ messageType: 'success', messageText: 'Profile created successfully!' })
  })

  it('closes a blank form right away, even after typing and clearing', async () => {
    const { user } = await renderPage()
    await user.click(screen.getByRole('button', { name: 'Add Profile' }))
    await user.type(screen.getByLabelText(/City/), 'R')
    await user.clear(screen.getByLabelText(/City/))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await expectModalClosed()
  })

  it('warns before discarding a new profile', async () => {
    const { user } = await renderPage()
    await user.click(screen.getByRole('button', { name: 'Add Profile' }))
    await user.type(screen.getByLabelText(/First Name/), 'New')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    const warning = await screen.findByRole('dialog', { name: 'Unsaved Changes' })
    await user.click(within(warning).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Unsaved Changes' })).not.toBeInTheDocument())
    expect(screen.getByLabelText(/First Name/)).toHaveValue('New')
  })
})

describe('updating', () => {
  it('sends changed fields and keeps the address id', async () => {
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('Doe', 'Edit profile')
    expect(screen.getByLabelText(/^Email/)).toBeDisabled()

    await user.clear(screen.getByLabelText(/City/))
    await user.type(screen.getByLabelText(/City/), 'Boulder')
    await user.click(screen.getByRole('button', { name: 'Update Profile' }))

    await expectModalClosed()
    const [url, payload] = api.put.mock.calls[0]!
    expect(url).toBe('/v1/profiles/profile/1')
    expect(payload).toMatchObject({
      firstName: 'Jane',
      addressRequest: { id: 40, profileId: 1, city: 'Boulder', street: '123 Main St' },
    })
  })

  it('defaults the country when the address has none', async () => {
    const { clickRowAction } = await renderPage([
      makeProfile({ profileAddress: makeAddress({ country: '' }), phone: null }),
    ])
    await clickRowAction('Doe', 'Edit profile')
    expect(screen.getByLabelText(/Country/)).toHaveValue('US')
    expect(screen.getByLabelText(/Phone/)).toHaveValue('')
  })

  it('closes an untouched form for a profile without an address', async () => {
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('Smith', 'Edit profile')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await expectModalClosed()
  })

  it('closes an untouched form, but warns about edits', async () => {
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('Doe', 'Edit profile')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await expectModalClosed()

    await clickRowAction('Doe', 'Edit profile')
    await user.type(screen.getByLabelText(/Postal Code/), '9')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(await screen.findByRole('button', { name: 'Discard Changes' }))
    await expectModalClosed()
    expect(api.put).not.toHaveBeenCalled()
  })

  it('stays open and explains when saving fails', async () => {
    api.put.mockRejectedValue(makeAxiosError(400, 'Bad phone'))
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('Doe', 'Edit profile')
    await user.click(screen.getByRole('button', { name: 'Update Profile' }))

    await waitFor(() => expect(alertState().messageText).toBe('Failed to update profile: Bad phone'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('credentials', () => {
  it('changes the email', async () => {
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('Doe', 'Update Email')
    expect(screen.getByLabelText(/Current Email/)).toHaveValue('jane@example.com')
    await user.type(screen.getByLabelText(/Enter New Email/), 'new@example.com')
    await user.click(screen.getByRole('button', { name: 'Update Email' }))

    await expectModalClosed()
    expect(api.put).toHaveBeenCalledWith('/v1/profiles/platform/{platformId}/profile/1/email', {
      oldEmail: 'jane@example.com',
      newEmail: 'new@example.com',
    })
  })

  const submitPassword = async (password: string, confirm: string) => {
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('Doe', 'Update Password')
    await user.type(screen.getByLabelText(/Enter Password/), password)
    await user.type(screen.getByLabelText(/Confirm Password/), confirm)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Update/ }))
  }

  it('changes the password', async () => {
    await submitPassword('password1', 'password1')
    await expectModalClosed()
    expect(api.put).toHaveBeenCalledWith('/v1/profiles/platform/{platformId}/profile/1/password', {
      email: 'jane@example.com',
      password: 'password1',
    })
  })

  it.each([
    ['password1', 'password2', 'Passwords do not match.'],
    ['short', 'short', 'Password must be at least 8 characters long.'],
  ])('rejects "%s" confirmed as "%s"', async (password, confirm, message) => {
    await submitPassword(password, confirm)
    expect(alertState()).toMatchObject({ messageType: 'error', messageText: message })
    expect(api.put).not.toHaveBeenCalled()
  })
})

describe('superuser actions', () => {
  beforeEach(() => setSuperUser())

  it('soft and hard deletes', async () => {
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('Doe', 'Delete profile')
    expect(screen.getByText('Are you sure you want to delete profile "Jane Doe"?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await expectModalClosed()
    expect(api.delete).toHaveBeenLastCalledWith('/v1/profiles/profile/1')

    await clickRowAction('Doe', 'Delete profile')
    await user.click(screen.getByRole('checkbox', { name: /Permanently/ }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await expectModalClosed()
    expect(api.delete).toHaveBeenLastCalledWith('/v1/profiles/profile/1/hard')
  })

  it('restores', async () => {
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('adams', 'Restore profile')
    await user.click(screen.getByRole('button', { name: 'Restore' }))
    await expectModalClosed()
    expect(api.patch).toHaveBeenCalledWith('/v1/profiles/profile/3/restore', { deletedDate: null })
  })

  it.each([
    ['Validate', 'validate_init'],
    ['Reset', 'reset_init'],
  ])('%ss a profile', async (action, endpoint) => {
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('Doe', `${action} profile`)
    await user.click(screen.getByRole('button', { name: action }))
    await expectModalClosed()
    expect(api.get).toHaveBeenCalledWith(
      `/v1/ba_profiles/platform/{platformId}/${endpoint}`,
      { email: 'jane@example.com' },
      { noAuth: true },
    )
  })
})

it('renders no form without an action', () => {
  renderWithProviders(<ProfilesModal />)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
