import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { passwordProblems, passwordStrength } from '../src/auth/passwordPolicy.js'

// Shared with Backend/.../PasswordPolicyTest.java so both sides give the same answer.
const cases = JSON.parse(readFileSync(new URL('../../Backend/src/test/resources/password-policy-cases.json', import.meta.url)))

test('shared password cases produce the same problems as the backend', () => {
  assert.ok(cases.length > 0)
  for (const { password, email, problems } of cases) {
    assert.deepEqual(passwordProblems(password, email), problems, `password: [${password}]`)
  }
})

test('strength is zero for rejected passwords and grows with length and variety', () => {
  assert.equal(passwordStrength('password'), 0)
  assert.equal(passwordStrength('Kx7#mQ2v!Lp9'), 2)
  assert.equal(passwordStrength('Harbour-Lantern-58!'), 3)
  assert.equal(passwordStrength('correct horse battery staple'), 3)
})
