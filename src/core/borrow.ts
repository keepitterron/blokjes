// The borrowing workshop: one sum taken apart into small steps, plus the phase rule for take-away moves.
import { ri, type Rand } from './skills.ts'

/** 1 Build, 2 Picture, 3 Numbers, 4 Teach Spartacus. */
export type Level = 1 | 2 | 3 | 4
export interface BorrowState { level: Level; smooth: number; rounds: number }
export const blankBorrow = (): BorrowState => ({ level: 1, smooth: 0, rounds: 0 })

const count = (x: unknown) => (typeof x === 'number' && x >= 0 ? Math.floor(x) : 0)

export function repairBorrow(raw: unknown): BorrowState {
  const d = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const level = count(d['level'])
  return { level: level >= 1 && level <= 4 ? level as Level : 1, smooth: count(d['smooth']), rounds: count(d['rounds']) }
}

/**
 * ten: 10 − n. open: a as one ten fewer and ten ones more. teen: (10 + ones) − n.
 * ones: a − n. full: a − b. `borrow` says whether a ten has to be opened on the mat.
 */
export type StepKind = 'ten' | 'open' | 'teen' | 'ones' | 'full'
export interface Step { kind: StepKind; a: number; b: number; ans: number; at: number; ao: number; bt: number; bo: number; borrow: boolean }

function step(kind: StepKind, a: number, b: number): Step {
  const ao = a % 10, bo = b % 10
  return { kind, a, b, ans: a - b, at: Math.floor(a / 10), ao, bt: Math.floor(b / 10), bo, borrow: (kind === 'ones' || kind === 'full') && bo > ao }
}

/**
 * A round. Levels 1 to 3 unpack one sum: 10 − 7, 25 as 1 ten and 15 ones, 15 − 7, 25 − 7, 25 − 17.
 * After the first round, the fourth step is sometimes a sum with enough ones, so opening a ten stays a decision.
 * Level 4 is three whole sums, one of them with enough ones. Tens stay small for the first rounds.
 */
export function genRound(level: Level, rounds: number, rand: Rand = Math.random): Step[] {
  const r = (a: number, b: number) => ri(a, b, rand), hi = rounds < 4 ? 4 : 9
  const hard = () => { const at = r(2, hi), ao = r(1, 8); return { at, ao, bo: r(ao + 1, 9), bt: r(1, at - 1) } }
  if (level === 4) {
    const steps = [hard(), hard()].map(s => step('full', s.at * 10 + s.ao, s.bt * 10 + s.bo))
    const at = r(2, hi), bo = r(2, 8)
    steps.splice(r(0, 2), 0, step('full', at * 10 + r(bo, 9), r(1, at - 1) * 10 + bo))
    return steps
  }
  const s = hard(), a = s.at * 10 + s.ao
  const easy = rounds > 0 && rand() < 1 / 3
  return [
    step('ten', 10, s.bo),
    step('open', a, 0),
    step('teen', 10 + s.ao, s.bo),
    step('ones', easy ? s.at * 10 + r(s.bo, 9) : a, s.bo),
    step('full', a, s.bt * 10 + s.bo),
  ]
}

/** What she writes for a step, in order: ones before tens, except when naming the opened number. */
export function answers(s: Step): { k: 't' | 'o'; want: number }[] {
  if (s.kind === 'open') return [{ k: 't', want: s.at - 1 }, { k: 'o', want: s.ao + 10 }]
  if (s.kind === 'ten' || s.kind === 'teen') return [{ k: 'o', want: s.ans }]
  return [{ k: 'o', want: s.ans % 10 }, { k: 't', want: Math.floor(s.ans / 10) }]
}

export const SMOOTH_ROUNDS = 2

/** Ends a round. Two smooth rounds (no slips, no blocks asked for) move up a level; nothing ever moves down. */
export function finishRound(b: BorrowState, smooth: boolean): boolean {
  b.rounds++
  if (!smooth || b.level === 4) return false
  b.smooth++
  if (b.smooth < SMOOTH_ROUNDS) return false
  b.level = (b.level + 1) as Level
  b.smooth = 0
  return true
}

/**
 * The next move on a take-away mat. open: too few ones, open a ten. group: take all the ones in one go from the last
 * ten-frame. ones: take them one at a time. join: put the ones left in the opened ten with the loose ones. Then tens.
 */
export type SubPhase = 'open' | 'group' | 'ones' | 'join' | 'tens' | 'done'
export function subPhase(s: { frames: number[]; takenO: number; takenT: number }, bo: number, bt: number, group: boolean): SubPhase {
  const rem = bo - s.takenO
  if (rem > 0) return s.frames.reduce((x, y) => x + y, 0) < rem ? 'open' : group ? 'group' : 'ones'
  if (s.frames.length > 1) return 'join'
  return s.takenT < bt ? 'tens' : 'done'
}
