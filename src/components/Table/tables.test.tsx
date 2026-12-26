import { EntityTable, HistoryTable, PprTable, PrpTable } from '@components'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Platform } from '@types'
import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DELETED_DATE, makeAudit, makePlatform, makePpr, makePrp } from '../../test/fixtures'
import { currentPath, renderWithProviders } from '../../test/testUtils'

const bodyRows = () => screen.getAllByRole('row').slice(1)
const firstCells = () => bodyRows().map((row) => within(row).getAllByRole('cell')[0]!.textContent)
const headers = () => screen.getAllByRole('columnheader').map((header) => header.textContent)

describe('EntityTable', () => {
  const onAction = vi.fn()
  beforeEach(() => onAction.mockReset())

  const renderTable = (entities: Platform[], props: Partial<React.ComponentProps<typeof EntityTable<Platform>>> = {}) =>
    renderWithProviders(
      <EntityTable
        entities={entities}
        isLoading={false}
        onAction={onAction}
        isSuperUser={false}
        entityType='platform'
        getName={(p) => p.platformName}
        getDescription={(p) => p.platformDesc}
        getDeletedDate={(p) => p.deletedDate}
        getEntityUrl={(p) => `/platforms/${p.id}`}
        {...props}
      />,
    )

  it('shows loading and empty states', () => {
    const { unmount } = renderTable([], { isLoading: true })
    expect(screen.getByText('Loading platforms...')).toBeInTheDocument()
    unmount()

    renderTable([])
    expect(screen.getByText(/No platforms found/)).toBeInTheDocument()
  })

  it('sorts by name, ignoring case, in both directions', async () => {
    const { user } = renderTable([
      makePlatform({ id: 1, platformName: 'beta' }),
      makePlatform({ id: 2, platformName: 'Alpha' }),
      makePlatform({ id: 3, platformName: 'Gamma' }),
      makePlatform({ id: 4, platformName: 'Beta' }),
    ])
    expect(firstCells()).toEqual(['Alpha', 'beta', 'Beta', 'Gamma'])

    await user.click(screen.getByRole('button', { name: 'Name' }))
    expect(firstCells()).toEqual(['Gamma', 'beta', 'Beta', 'Alpha'])
  })

  it('opens the entity, and reports edit and delete actions', async () => {
    const platform = makePlatform({ id: 7 })
    const { user } = renderTable([platform])

    await user.click(screen.getByRole('button', { name: 'Edit platform' }))
    await user.click(screen.getByRole('button', { name: 'Delete platform' }))
    expect(onAction.mock.calls).toEqual([
      [platform, 'UPDATE'],
      [platform, 'DELETE'],
    ])

    await user.click(screen.getByRole('button', { name: 'Auth Service' }))
    expect(currentPath()).toBe('/platforms/7')
  })

  it('lets only superusers see the status and act on deleted entities', async () => {
    const platform = makePlatform({ deletedDate: DELETED_DATE })
    const { unmount } = renderTable([platform])
    expect(screen.queryByText('Inactive')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete platform' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore platform' })).not.toBeInTheDocument()
    unmount()

    const { user } = renderTable([platform, makePlatform({ id: 8, platformName: 'Live' })], { isSuperUser: true })
    expect(screen.getByText('Inactive')).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Live/ })).getByText('Active')).toBeInTheDocument()

    const deletedRow = within(screen.getByRole('row', { name: /Inactive/ }))
    await user.click(deletedRow.getByRole('button', { name: 'Delete platform' }))
    await user.click(deletedRow.getByRole('button', { name: 'Restore platform' }))
    expect(onAction.mock.calls.map(([, action]) => action)).toEqual(['DELETE', 'RESTORE'])
  })

  it('protects SUPERUSER entities', () => {
    // MUI warns about tooltips on disabled buttons
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderTable([makePlatform({ platformName: 'AUTHSVC_SUPERUSER' })])
    expect(screen.getByRole('button', { name: 'Edit platform' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Delete platform' })).toBeDisabled()
  })
})

describe('HistoryTable', () => {
  const renderHistory = (eventTypes: string[]) =>
    render(
      <HistoryTable
        history={makeAudit(makePlatform(), eventTypes)}
        emptyMessage='Nothing here'
        formatEventType={(type) => type.replace('PLATFORM_', '')}
      />,
    )
  const events = () => bodyRows().map((row) => within(row).getAllByRole('cell')[1]!.textContent)

  it('shows an empty message', () => {
    renderHistory([])
    expect(screen.getByText('Nothing here')).toBeInTheDocument()
  })

  it('shows newest first and sorts by either column', async () => {
    renderHistory(['PLATFORM_UPDATE', 'PLATFORM_CREATE', 'PLATFORM_DELETE', 'PLATFORM_CREATE'])
    expect(events()).toEqual(['CREATE', 'DELETE', 'CREATE', 'UPDATE'])
    expect(screen.getByText('Showing 4 history events')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Timestamp' }))
    expect(events()).toEqual(['UPDATE', 'CREATE', 'DELETE', 'CREATE'])

    await userEvent.click(screen.getByRole('button', { name: 'Event Type' }))
    expect(events()).toEqual(['CREATE', 'CREATE', 'DELETE', 'UPDATE'])

    await userEvent.click(screen.getByRole('button', { name: 'Event Type' }))
    expect(events()).toEqual(['UPDATE', 'DELETE', 'CREATE', 'CREATE'])
  })

  it.each([
    ['CREATE', 'Success'],
    ['RESTORE', 'Warning'],
    ['UPDATE', 'Info'],
    ['DELETE', 'Error'],
    ['ASSIGN', 'Success'],
    ['LOGIN', 'Default'],
  ])('colors %s events as %s', (eventType, color) => {
    renderHistory([eventType])
    expect(screen.getByText(eventType).parentElement).toHaveClass(`MuiChip-color${color}`)
  })
})

describe('PprTable', () => {
  it('shows an empty message', () => {
    render(<PprTable pprList={[]} entityType='role' onUnassignClick={vi.fn()} isSuperUser />)
    expect(screen.getByText(/No platform profile role assignment found/)).toBeInTheDocument()
  })

  it.each([
    ['platform', ['Profile', 'Role']],
    ['profile', ['Platform', 'Role']],
    ['role', ['Platform', 'Profile']],
  ] as const)('omits the %s column on its own page', (entityType, expected) => {
    // The API leaves out the entity that owns the list
    const ppr = { ...makePpr(), [entityType]: null }
    render(<PprTable pprList={[ppr]} entityType={entityType} onUnassignClick={vi.fn()} isSuperUser={false} />)

    expect(headers()).toEqual([...expected, 'Assigned Date', 'Unassigned Date', 'Status'])
    expect(within(bodyRows()[0]!).getAllByRole('cell')).toHaveLength(5)
  })

  it('shows status and lets superusers unassign', async () => {
    const onUnassignClick = vi.fn()
    const pprList = [makePpr(), makePpr({ unassignedDate: DELETED_DATE })]
    render(<PprTable pprList={pprList} entityType='role' onUnassignClick={onUnassignClick} isSuperUser />)

    expect(within(bodyRows()[0]!).getByText('Active')).toBeInTheDocument()
    expect(within(bodyRows()[1]!).getByText('Inactive')).toBeInTheDocument()
    expect(within(bodyRows()[1]!).getByText('03/10/2025')).toBeInTheDocument()

    await userEvent.click(within(bodyRows()[1]!).getByRole('button'))
    expect(onUnassignClick).toHaveBeenCalledWith(pprList[1])
  })
})

describe('PrpTable', () => {
  it('shows an empty message', () => {
    render(<PrpTable prpList={[]} entityType='role' onUnassignClick={vi.fn()} isSuperUser />)
    expect(screen.getByText(/No platform role permission assignments found/)).toBeInTheDocument()
  })

  it.each([
    ['platform', ['Role', 'Permission']],
    ['role', ['Platform', 'Permission']],
    ['permission', ['Platform', 'Role']],
  ] as const)('omits the %s column on its own page', (entityType, expected) => {
    const prp = { ...makePrp(), [entityType]: null }
    render(<PrpTable prpList={[prp]} entityType={entityType} onUnassignClick={vi.fn()} isSuperUser={false} />)

    expect(headers()).toEqual([...expected, 'Assigned', 'Unassigned', 'Status'])
    expect(within(bodyRows()[0]!).getAllByRole('cell')).toHaveLength(5)
  })

  it('shows status and lets superusers unassign', async () => {
    const onUnassignClick = vi.fn()
    const prpList = [makePrp(), makePrp({ unassignedDate: DELETED_DATE })]
    render(<PrpTable prpList={prpList} entityType='role' onUnassignClick={onUnassignClick} isSuperUser />)

    expect(within(bodyRows()[0]!).getByText('Active')).toBeInTheDocument()
    expect(within(bodyRows()[1]!).getByText('Inactive')).toBeInTheDocument()

    await userEvent.click(within(bodyRows()[0]!).getByRole('button'))
    expect(onUnassignClick).toHaveBeenCalledWith(prpList[0])
  })
})
