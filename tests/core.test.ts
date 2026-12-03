import { describe, expect, it } from 'vitest'
import { answers, blankBorrow, finishRound, genRound, subPhase, type Step } from '../src/core/borrow.ts'
import { blankSkill, grade, planSession, queueMissed, repair, startHere, type TimeEntry } from '../src/core/progress.ts'
import { fill, gen, slip, SK, type SkillId } from '../src/core/skills.ts'
import { hasRecord, quicker, record, timeSummary, zoom } from '../src/core/speed.ts'

const many = (skill: SkillId) => Array.from({ length: 2000 }, () => gen(skill))

describe('gen', () => {
  it('add1: no carrying, answer under 100', () => {
    for (const p of many('add1')) {
      expect(p.ao + p.bo).toBeLessThanOrEqual(9)
      expect(p.at + p.bt).toBeLessThanOrEqual(8)
      expect(p.ans).toBe(p.a + p.b)
    }
  })
  it('add2: always carries, answer under 100', () => {
    for (const p of many('add2')) {
      expect(p.ao + p.bo).toBeGreaterThanOrEqual(10)
      expect(p.at + p.bt).toBeLessThanOrEqual(7)
      expect(p.ans).toBeLessThan(100)
    }
  })
  it('sub1: never borrows, never negative', () => {
    for (const p of many('sub1')) {
      expect(p.bo).toBeLessThanOrEqual(p.ao)
      expect(p.bt).toBeGreaterThanOrEqual(1)
      expect(p.ans).toBe(p.a - p.b)
      expect(p.ans).toBeGreaterThan(0)
    }
  })
  it('sub2: always borrows, never negative', () => {
    for (const p of many('sub2')) {
      expect(p.bo).toBeGreaterThan(p.ao)
      expect(p.ans).toBe(p.a - p.b)
      expect(p.ans).toBeGreaterThan(0)
    }
  })
  it('mul and div stay in range and divide exactly', () => {
    for (const p of many('mul')) { expect(p.a).toBeGreaterThanOrEqual(2); expect(p.a).toBeLessThanOrEqual(5); expect(p.b).toBeLessThanOrEqual(6); expect(p.ans).toBe(p.a * p.b) }
    for (const p of many('div')) { expect(p.a % p.b).toBe(0); expect(p.ans).toBe(p.a / p.b); expect(p.ans).toBeLessThanOrEqual(6) }
  })
})

it('fill splits ones into ten-frames', () => {
  expect(fill(0)).toEqual([0])
  expect(fill(23)).toEqual([10, 10, 3])
})

describe('slip', () => {
  const add = { ...gen('add2'), at: 2, ao: 7, bt: 1, bo: 5, a: 27, b: 15, ans: 42 }
  const sub = { ...gen('sub2'), at: 5, ao: 3, bt: 1, bo: 7, a: 53, b: 17, ans: 36 }
  it('spots the classic slips', () => {
    expect(slip(add, 32)).toBe('carry')
    expect(slip(sub, 44)).toBe('flip')
    expect(slip(sub, 46)).toBe('keep')
    expect(slip({ ...gen('mul'), a: 3, b: 4, ans: 12 }, 7)).toBe('added')
    expect(slip(add, 41)).toBe('other')
  })
})

describe('grade', () => {
  it('3 first-try moves up a stage; 4 at Numbers masters', () => {
    const s = blankSkill()
    expect(grade(s, 'first', false)).toBeNull()
    expect(grade(s, 'first', false)).toBeNull()
    expect(grade(s, 'first', false)).toEqual({ kind: 'stage', stage: 2 })
    for (let i = 0; i < 3; i++) grade(s, 'first', false)
    expect(s.stage).toBe(3)
    for (let i = 0; i < 3; i++) expect(grade(s, 'first', false)).toBeNull()
    expect(grade(s, 'first', false)).toEqual({ kind: 'master' })
    expect(s.mastered).toBe(true)
  })
  it('2 wrong in a row drops a stage, never below Build', () => {
    const s = { ...blankSkill(), stage: 2 as const }
    grade(s, 'wrong', false)
    expect(grade(s, 'wrong', false)).toEqual({ kind: 'down' })
    expect(s.stage).toBe(1)
    grade(s, 'wrong', false)
    expect(grade(s, 'wrong', false)).toBeNull()
  })
  it('second try resets the streak without counting as a miss; helped is neutral', () => {
    const s = blankSkill()
    grade(s, 'first', false); grade(s, 'first', false)
    grade(s, 'second', false)
    expect(s.streak).toBe(0)
    grade(s, 'wrong', false)
    expect(s.wrongRun).toBe(1)
    grade(s, 'helped', false)
    expect(s).toMatchObject({ streak: 0, wrongRun: 1 })
  })
  it('reviews count but never move the stage', () => {
    const s = blankSkill()
    for (let i = 0; i < 5; i++) expect(grade(s, 'first', true)).toBeNull()
    expect(s).toMatchObject({ stage: 1, streak: 0, seen: 5, first: 5 })
  })
})

describe('planSession', () => {
  it('slots 3 and 7 review missed sums first, then mastered skills', () => {
    const d = repair(null, 'en')
    d.skills.add1.mastered = true
    queueMissed(d, gen('add1'))
    const plan = planSession(d)
    expect(plan.map(p => p.review)).toEqual([false, false, true, false, false, false, true, false])
    expect(plan[2]!.missed).toBeDefined()
    expect(plan[6]!.skill).toBe('add1')
    expect(d.missed).toHaveLength(0)
  })
  it('no reviews before anything is mastered', () => {
    expect(planSession(repair(null, 'en')).every(p => !p.review)).toBe(true)
  })
  it('all mastered: 8 mixed reviews', () => {
    const d = repair(null, 'en')
    for (const s of SK) d.skills[s.id].mastered = true
    expect(planSession(d).every(p => p.review && p.skill)).toBe(true)
  })
})

it('queueMissed de-duplicates and keeps 12', () => {
  const d = repair(null, 'en')
  const p = gen('add1')
  queueMissed(d, p); queueMissed(d, p)
  expect(d.missed).toHaveLength(1)
  for (let i = 0; i < 20; i++) queueMissed(d, { ...p, key: `k${i}` })
  expect(d.missed).toHaveLength(12)
})

it('repair keeps stored progress and fills gaps', () => {
  const d = repair({ lang: 'nl', sound: false, skills: { add1: { stage: 2 } } }, 'en')
  expect(d).toMatchObject({ lang: 'nl', sound: false, days: [], missed: [], times: {} })
  expect(d.skills.add1).toMatchObject({ stage: 2, streak: 0, mastered: false })
  expect(d.skills.div.stage).toBe(1)
  expect(repair('garbage', 'nl').lang).toBe('nl')
})

it('startHere masters earlier skills and resets later ones', () => {
  const d = repair(null, 'en')
  d.skills.mul.stage = 3
  queueMissed(d, gen('add1')); queueMissed(d, gen('mul'))
  startHere(d, 'sub1')
  expect(d.skills.add2).toMatchObject({ mastered: true, stage: 3 })
  expect(d.skills.mul).toMatchObject({ mastered: false, stage: 1 })
  expect(d.missed.map(m => m.skill)).toEqual(['add1'])
})

describe('speed', () => {
  const e = (t: number, d: string): TimeEntry => ({ s: 3, t, d })
  it('notes a 10% quicker median only with 3+ sums each side', () => {
    const before = [e(20, '2026-11-01'), e(22, '2026-11-02'), e(18, '2026-11-03')]
    expect(quicker([...before, e(12, 'T'), e(14, 'T'), e(13, 'T')], 'T')).toEqual({ now: 13, before: 20 })
    expect(quicker([...before, e(19, 'T'), e(20, 'T'), e(19, 'T')], 'T')).toBeNull()
    expect(quicker([...before, e(5, 'T'), e(5, 'T')], 'T')).toBeNull()
  })
  it('summarises the latest stage', () => {
    expect(timeSummary([])).toBeNull()
    const s = timeSummary([e(10, 'a'), e(20, 'a'), e(30, 'b')])
    expect(s).toEqual({ stage: 3, last: 20, n: 3, prev: null, daily: [15, 30] })
  })
  const five = [e(20, 'a'), e(16, 'a'), e(24, 'a'), e(20, 'a'), e(18, 'a')]
  it('zooms a quarter under her usual, after 5 sums at the same stage', () => {
    expect(zoom(five, e(15, 'b'))).toBe(true)
    expect(zoom(five, e(16, 'b'))).toBe(false)
    expect(zoom(five.slice(1), e(5, 'b'))).toBe(false)
    expect(zoom(five, { s: 2, t: 5, d: 'b' })).toBe(false)
  })
  it('sets a record only when the whole seconds beat her best', () => {
    expect(record(five, e(15, 'b'))).toEqual({ now: 15, before: 16 })
    expect(record(five, e(15.6, 'b'))).toBeNull()
    expect(record(five.slice(1), e(2, 'b'))).toBeNull()
    expect(record([...five.slice(0, 4), e(0.4, 'a')], e(0.3, 'b'))).toBeNull()
    expect(hasRecord(five)).toBe(false)
    expect(hasRecord([...five, e(15, 'b')])).toBe(true)
  })
})

it('repair keeps a known palette and falls back to the default', () => {
  expect(repair({ palette: 'unicorn' }, 'en').palette).toBe('unicorn')
  expect(repair({ palette: 'neon' }, 'en').palette).toBe('lavender')
  expect(repair(null, 'en').palette).toBe('lavender')
})

describe('borrowing workshop', () => {
  it('levels 1 to 3 unpack one sum into its pieces', () => {
    for (let i = 0; i < 2000; i++) {
      const [ten, open, teen, ones, full] = genRound(1, i % 8) as [Step, Step, Step, Step, Step]
      expect(full.kind).toBe('full')
      expect(full.borrow).toBe(true)
      expect(full.bo).toBeGreaterThan(full.ao)
      expect(full.ao).toBeGreaterThanOrEqual(1)
      expect(full.bt).toBeGreaterThanOrEqual(1)
      expect(full.ans).toBeGreaterThan(0)
      expect([ten.a, ten.b, ten.ans]).toEqual([10, full.bo, 10 - full.bo])
      expect([open.a, open.b]).toEqual([full.a, 0])
      expect([teen.a, teen.b]).toEqual([10 + full.ao, full.bo])
      expect(teen.ans).toBe(ten.ans + full.ao)
      expect(teen.ans).toBeLessThanOrEqual(9)
      expect([ones.at, ones.b]).toEqual([full.at, full.bo])
      if (ones.borrow) expect(ones.a).toBe(full.a); else expect(ones.ao).toBeGreaterThanOrEqual(ones.bo)
      expect(ten.borrow || open.borrow || teen.borrow).toBe(false)
    }
  })
  it('the first round always opens a ten; later rounds sometimes have enough ones', () => {
    for (let i = 0; i < 200; i++) expect(genRound(1, 0)[3]!.borrow).toBe(true)
    const later = Array.from({ length: 600 }, () => genRound(2, 3)[3]!.borrow)
    expect(later).toContain(true)
    expect(later).toContain(false)
  })
  it('tens stay small for the first rounds', () => {
    for (let i = 0; i < 500; i++) expect(genRound(1, 3)[4]!.at).toBeLessThanOrEqual(4)
  })
  it('level 4 is three whole sums, exactly one with enough ones', () => {
    for (let i = 0; i < 1000; i++) {
      const r = genRound(4, 6)
      expect(r.map(s => s.kind)).toEqual(['full', 'full', 'full'])
      expect(r.filter(s => !s.borrow)).toHaveLength(1)
      for (const s of r) { expect(s.ans).toBeGreaterThan(0); expect(s.bt).toBeGreaterThanOrEqual(1); expect(s.borrow).toBe(s.bo > s.ao) }
    }
  })
  it('answers: ones before tens, and the opened number as tens then ones', () => {
    const [ten, open, teen, , full] = genRound(1, 0, () => 0.5) as [Step, Step, Step, Step, Step]
    expect(answers(ten)).toEqual([{ k: 'o', want: ten.ans }])
    expect(answers(teen)).toEqual([{ k: 'o', want: teen.ans }])
    expect(answers(open)).toEqual([{ k: 't', want: open.at - 1 }, { k: 'o', want: open.ao + 10 }])
    expect(answers(full)).toEqual([{ k: 'o', want: full.ans % 10 }, { k: 't', want: Math.floor(full.ans / 10) }])
  })
  it('two smooth rounds move up a level, and nothing moves down', () => {
    const b = blankBorrow()
    expect(finishRound(b, true)).toBe(false)
    expect(finishRound(b, false)).toBe(false)
    expect(b).toEqual({ level: 1, smooth: 1, rounds: 2 })
    expect(finishRound(b, true)).toBe(true)
    expect(b).toEqual({ level: 2, smooth: 0, rounds: 3 })
    b.level = 4
    expect(finishRound(b, true)).toBe(false)
    expect(finishRound(b, true)).toBe(false)
    expect(b.level).toBe(4)
  })
  it('subPhase walks 25 − 17: open, take 7 in one go, join, then the ten', () => {
    const s = { frames: [5], takenO: 0, takenT: 0 }
    expect(subPhase(s, 7, 1, true)).toBe('open')
    s.frames = [5, 10]
    expect(subPhase(s, 7, 1, true)).toBe('group')
    s.frames = [5, 3]; s.takenO = 7
    expect(subPhase(s, 7, 1, true)).toBe('join')
    s.frames = [8]
    expect(subPhase(s, 7, 1, true)).toBe('tens')
    s.takenT = 1
    expect(subPhase(s, 7, 1, true)).toBe('done')
  })
  it('subPhase takes ones one at a time when no ten is opened', () => {
    expect(subPhase({ frames: [8], takenO: 1, takenT: 0 }, 3, 2, false)).toBe('ones')
    expect(subPhase({ frames: [5], takenO: 3, takenT: 0 }, 3, 2, false)).toBe('tens')
  })
  it('repair adds the workshop to older saves and keeps stored levels', () => {
    expect(repair({ lang: 'nl', skills: { sub2: { stage: 2 } } }, 'en').borrow).toEqual({ level: 1, smooth: 0, rounds: 0 })
    expect(repair({ borrow: { level: 3, smooth: 1, rounds: 9 } }, 'en').borrow).toEqual({ level: 3, smooth: 1, rounds: 9 })
    expect(repair({ borrow: { level: 7, smooth: 'x' } }, 'en').borrow).toEqual({ level: 1, smooth: 0, rounds: 0 })
  })
})
