import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanPlayerName, MAX_NAME_LENGTH } from './names.js'

test('keeps ordinary names', () => {
    assert.equal(cleanPlayerName('Jason'), 'Jason')
    assert.equal(cleanPlayerName('Zoë 🦑'), 'Zoë 🦑')
})

test('trims and collapses whitespace', () => {
    assert.equal(cleanPlayerName('  a   b \t c  '), 'a b c')
})

test('removes control and invisible direction characters', () => {
    const sneaky = 'ab' + String.fromCharCode(0) + 'c' + String.fromCharCode(0x202E) + 'd' + String.fromCharCode(0x200B)
    assert.equal(cleanPlayerName(sneaky), 'abcd')
})

test('limits length without splitting emoji', () => {
    const long = '🦑'.repeat(30)
    const result = cleanPlayerName(long)
    assert.equal(Array.from(result).length, MAX_NAME_LENGTH)
    assert.equal(result, '🦑'.repeat(MAX_NAME_LENGTH))
})

test('rejects non-strings and empty names', () => {
    assert.equal(cleanPlayerName(undefined), '')
    assert.equal(cleanPlayerName({}), '')
    assert.equal(cleanPlayerName('   '), '')
})
