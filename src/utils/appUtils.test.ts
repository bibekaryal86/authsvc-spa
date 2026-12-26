import { DEFAULT_PARAMS } from '@constants'
import type { Profile } from '@types'
import { checkNumber, getFormattedDate, getNumber, getRequestParams, getString, getUserFullName } from '@utils'
import { describe, expect, it } from 'vitest'

import { makeProfile } from '../test/fixtures'

describe('getNumber', () => {
  it.each([
    [5, 5],
    ['12', 12],
    ['abc', 0],
    ['', 0],
    [null, 0],
    [undefined, 0],
  ])('converts %o to %i', (value, expected) => {
    expect(getNumber(value)).toBe(expected)
  })
})

describe('checkNumber', () => {
  it.each([
    [1, true],
    ['7', true],
    [0, false],
    [-1, false],
    ['abc', false],
    [null, false],
  ])('checks that %o is a positive number: %s', (value, expected) => {
    expect(checkNumber(value)).toBe(expected)
  })
})

describe('getString', () => {
  it.each([
    [' hi ', 'hi'],
    [42, '42'],
    [null, ''],
    [undefined, ''],
  ])('converts %o to "%s"', (value, expected) => {
    expect(getString(value)).toBe(expected)
  })
})

describe('getRequestParams', () => {
  it('omits flags that are off', () => {
    expect(getRequestParams(DEFAULT_PARAMS)).toEqual({})
  })

  it('includes flags that are on', () => {
    expect(getRequestParams({ ...DEFAULT_PARAMS, isIncludeDeleted: true, isIncludeHistory: true })).toEqual({
      isIncludeDeleted: true,
      isIncludeHistory: true,
    })
  })
})

describe('getUserFullName', () => {
  it('formats as last name, first name', () => {
    expect(getUserFullName(makeProfile())).toBe('Doe, Jane')
  })

  it('returns an empty string when the API sends no profile', () => {
    expect(getUserFullName(null as unknown as Profile)).toBe('')
  })
})

describe('getFormattedDate', () => {
  it('formats as MM/DD/YYYY', () => {
    expect(getFormattedDate(new Date(2025, 0, 5))).toBe('01/05/2025')
  })

  it('shows a dash when there is no date', () => {
    expect(getFormattedDate(null)).toBe('-')
  })
})
