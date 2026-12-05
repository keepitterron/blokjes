// Take-away moves on the place-value mat, shared by the daily session (taps and replay) and the borrowing workshop.
import { BAR, CUBE } from './blocks.ts'
import { burst, center, fly, GREENS, landAt, REDUCE, wait } from './motion.ts'
import { SND } from './sound.ts'

export interface SubState { locked: boolean; tens: number; frames: number[]; takenO: number; takenT: number; unfold?: number | undefined; freshO?: number | undefined; freshT?: number | undefined }
/** root: the tray. cur: the live state, so a move can tell if the sum changed mid-flight. bar: the ten that flies, when it is not the upright bar. */
export interface SubCtx { readonly root: HTMLElement; cur: () => SubState; render: () => void; bar?: string }

/** A cube that landed before the rest of its group stays in its slot until the tray redraws. */
const settle = (c: SubCtx, s: SubState, slot: HTMLElement | undefined) => { if (slot && c.cur() === s) slot.innerHTML = CUBE }

const one = (c: SubCtx, s: string) => c.root.querySelector<HTMLElement>(s)
const all = (c: SubCtx, s: string) => [...c.root.querySelectorAll<HTMLElement>(s)]

export async function takeOne(c: SubCtx, el?: HTMLElement) {
  const s = c.cur()
  const src = el ?? all(c, '#aO [data-act="aone"]').pop(); if (!src) return
  const fi = Number(src.dataset['fi']), dest = one(c, '#tkO'), pt = dest && center(dest)
  await fly(src, dest, CUBE, { fast: s.locked }); if (c.cur() !== s) return
  s.frames[fi]!--; if (s.frames[fi] === 0 && s.frames.length > 1) s.frames.splice(fi, 1)
  s.freshO = s.takenO++; SND.pop(); c.render(); landAt(pt)
}

export async function openTen(c: SubCtx, el?: HTMLElement) {
  const s = c.cur()
  const src = el ?? all(c, '#aT [data-act="aten"]').pop(); if (!src) return
  src.classList.add('shake'); SND.crack()
  await wait(REDUCE ? 0 : 280); if (c.cur() !== s) return
  const dest = one(c, '#gframe'), pt = dest && center(dest)
  await fly(src, dest, c.bar ?? BAR, { dur: 440, fast: s.locked }); if (c.cur() !== s) return
  burst(pt, GREENS, 14, 46)
  s.tens--
  if (s.frames.length === 1 && s.frames[0] === 0) { s.frames = [10]; s.unfold = 0 } else { s.frames.push(10); s.unfold = s.frames.length - 1 }
  SND.snap(); c.render()
}

/** Takes n ones in one go out of the last ten-frame. */
export async function takeGroup(c: SubCtx, n: number) {
  const s = c.cur(), fi = s.frames.length - 1
  const cubes = all(c, `#aO .frame[data-fi="${fi}"] .cb`).slice(-n), dests = all(c, '#bO .sl.tgt').slice(0, n)
  if (n <= 0 || cubes.length < n) return
  const pts = dests.map(center)
  SND.tap()
  await Promise.all(cubes.map((cb, i) => wait(REDUCE ? 0 : i * (s.locked ? 30 : 60)).then(() => fly(cb, dests[i] ?? null, CUBE, { fast: s.locked })).then(() => settle(c, s, dests[i]))))
  if (c.cur() !== s) return
  s.frames[fi] = (s.frames[fi] ?? 0) - n
  if (s.frames[fi] === 0 && s.frames.length > 1) s.frames.splice(fi, 1)
  s.freshO = s.takenO; s.takenO += n; SND.pop(); c.render(); pts.forEach(landAt)
}

/** Puts the ones left in the opened ten with the loose ones. */
export async function joinOnes(c: SubCtx) {
  const s = c.cur(), fi = s.frames.length - 1; if (fi < 1) return
  const cubes = all(c, `#aO .frame[data-fi="${fi}"] .cb`), slots = all(c, '#aO .frame[data-fi="0"] .sl:empty')
  const pts = cubes.map((_, i) => { const d = slots[i]; return d ? center(d) : null })
  SND.tap()
  await Promise.all(cubes.map((cb, i) => wait(REDUCE ? 0 : i * (s.locked ? 30 : 70)).then(() => fly(cb, slots[i] ?? null, CUBE, { fast: s.locked })).then(() => settle(c, s, slots[i]))))
  if (c.cur() !== s) return
  s.frames = [(s.frames[0] ?? 0) + (s.frames[fi] ?? 0)]
  SND.snap(); c.render(); pts.forEach(landAt)
}

export async function takeTen(c: SubCtx, el?: HTMLElement) {
  const s = c.cur()
  const src = el ?? all(c, '#aT [data-act="aten"]').pop(); if (!src) return
  const dest = one(c, '#tkT'), pt = dest && center(dest)
  await fly(src, dest, c.bar ?? BAR, { fast: s.locked }); if (c.cur() !== s) return
  s.tens--; s.freshT = s.takenT++; SND.pop(); c.render(); landAt(pt)
}
