/**
 * Research tree catalogue tests: the data extracted from the official docs
 * must stay a clean tree — unique ids, resolvable parents, no cycles and
 * costs the simulator can actually charge for.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RESEARCH_ENTRIES, canAffordResearch, normalizeUnlockId } from '../app/utils/tfwr-research.ts'

/** The engine item catalogue, mirrored from the simulator's item list. */
const ENGINE_ITEMS = [
  'Hay', 'Wood', 'Carrot', 'Pumpkin', 'Power', 'Cactus', 'Bone', 'Gold',
  'Water', 'Fertilizer', 'Weird_Substance', 'Cactus_Seed',
]

const byId = new Map(RESEARCH_ENTRIES.map(entry => [entry.id, entry]))

test('every entry has a unique id', () => {
  const ids = RESEARCH_ENTRIES.map(entry => entry.id)
  assert.equal(new Set(ids).size, ids.length, 'duplicate entry ids')
})

test('every parent resolves to another entry', () => {
  for (const entry of RESEARCH_ENTRIES) {
    if (entry.parent === null) continue
    assert.ok(byId.has(entry.parent), `${entry.id} references missing parent ${entry.parent}`)
  }
})

test('the parent chain of every entry terminates (no cycles)', () => {
  for (const entry of RESEARCH_ENTRIES) {
    const seen = new Set<string>()
    let current = entry.parent
    while (current !== null) {
      assert.ok(!seen.has(current), `cycle at ${entry.id} via ${current}`)
      seen.add(current)
      current = byId.get(current)?.parent ?? null
    }
  }
})

test('the tree has at least one root and every child points at a real parent', () => {
  const roots = RESEARCH_ENTRIES.filter(entry => entry.parent === null)
  assert.ok(roots.length >= 1, 'no roots found')
  for (const entry of RESEARCH_ENTRIES) {
    const children = RESEARCH_ENTRIES.filter(child => child.parent === entry.id)
    for (const child of children) assert.ok(byId.has(entry.id))
  }
})

test('every entry costs at least one positive amount of a known shape', () => {
  for (const entry of RESEARCH_ENTRIES) {
    assert.ok(entry.costs.length >= 1, `${entry.id} has no costs`)
    for (const cost of entry.costs) {
      assert.ok(Number.isInteger(cost.amount) && cost.amount > 0, `${entry.id} has a bad amount for ${cost.item}`)
      assert.match(cost.item, /^[A-Z][A-Za-z_]*$/, `${entry.id} has a bad item name ${cost.item}`)
    }
  }
})

test('non-DLC entries only cost items the simulator knows', () => {
  for (const entry of RESEARCH_ENTRIES.filter(candidate => !candidate.dlc)) {
    for (const cost of entry.costs) {
      assert.ok(ENGINE_ITEMS.includes(cost.item), `${entry.id} costs unknown item ${cost.item}`)
    }
  }
})

test('every entry has a title, a description and a sensible max level', () => {
  for (const entry of RESEARCH_ENTRIES) {
    assert.ok(entry.title.length > 0, `${entry.id} has no title`)
    assert.ok(entry.description.length > 0, `${entry.id} has no description`)
    assert.ok(entry.maxLevel >= 1, `${entry.id} has maxLevel below 1`)
  }
})

test('the known roots and headline unlocks are present', () => {
  assert.ok(byId.has('loops'), 'the loops root is missing')
  assert.ok(byId.has('plant'), 'the plant entry is missing')
  assert.ok(byId.has('auto_unlock'), 'auto_unlock is missing')
  // drill is tooltip-only in the docs (no stored cost) and must not be sold.
  assert.ok(!byId.has('drill'), 'drill should not be a purchasable entry')
})

test('normalizeUnlockId lowercases engine unlock names', () => {
  assert.equal(normalizeUnlockId('Loops'), 'loops')
  assert.equal(normalizeUnlockId('Auto_Unlock'), 'auto_unlock')
  assert.equal(normalizeUnlockId('trees'), 'trees')
})

test('canAffordResearch checks every cost against the inventory', () => {
  const costs = [{ item: 'Hay', amount: 5 }, { item: 'Wood', amount: 2 }]
  assert.equal(canAffordResearch(costs, { Hay: 5, Wood: 2 }), true)
  assert.equal(canAffordResearch(costs, { Hay: 5, Wood: 3 }), true)
  assert.equal(canAffordResearch(costs, { Hay: 4, Wood: 3 }), false)
  assert.equal(canAffordResearch(costs, { Hay: 5 }), false)
  assert.equal(canAffordResearch([], {}), true)
})