// The borrowing workshop: one sum taken apart into small steps. Nothing here is ever marked wrong:
// a slip gets a nudge, and in Picture or Numbers the step is done again with the blocks.
import { answers, finishRound, genRound, subPhase, type Step } from '../core/borrow.ts'
import { iso, recordDay } from '../core/progress.ts'
import { L, S, save } from '../store.ts'
import { barsHTML, crossed, framesHTML, matPV, ROD, trackFrame, trackTens } from './blocks.ts'
import { $, nav, show } from './dom.ts'
import { dogSVG, mood, petDog } from './dog.ts'
import { renderHome } from './home.ts'
import { ICON } from './icons.ts'
import { cheer, REDUCE, wait } from './motion.ts'
import { SND } from './sound.ts'
import { joinOnes, openTen, takeGroup, takeTen, type SubCtx, type SubState } from './submoves.ts'

type View = 'build' | 'pic' | 'num' | 'teach'
const VIEWS: readonly View[] = ['build', 'pic', 'num', 'teach']
type Card = 'open' | 'ones' | 'tens'
/** A new object per step (or restart), so moves can tell if the step changed mid-flight. */
interface Tray extends SubState { busy: boolean }
interface Field { k: 't' | 'o'; want: number; val: string; ok: boolean }

let round: Step[] = [], idx = 0, smooth = true
let P: Step
let ps: Tray
let view: View = 'build', asked = true, fields: Field[] = []
let finished = false, cooling = false, bad = false, typed: Field | null = null, justOpened = false, advT = 0, chkT = 0

const lone = () => P.kind === 'ten' || P.kind === 'teen'
const onesAtStart = () => (lone() ? P.a : P.ao)
const opened = () => !lone() && ps.tens + ps.takenT < P.at
const phase = () => (P.kind === 'open' ? (opened() ? 'done' : 'open') : subPhase(ps, P.bo, P.bt, true))
const field = () => fields.find(f => !f.ok)

function initTray(): Tray {
  return { busy: false, locked: false, tens: lone() ? 0 : P.at, frames: P.kind === 'ten' ? [10] : P.kind === 'teen' ? [P.ao, 10] : [P.ao], takenO: 0, takenT: 0 }
}

/** What the step is waiting for: the enough-ones question, a block move, a card for Spartacus, or a digit. */
function need(): 'ask' | 'move' | 'cards' | 'write' {
  if (!asked) return 'ask'
  if (view === 'pic' || view === 'num') return 'write'
  const ph = phase()
  if (view === 'teach') return ph === 'done' ? 'write' : 'cards'
  if (ph === 'open' || ph === 'group' || ph === 'join') return 'move'
  // The ones are written before the tens are taken.
  return ph === 'tens' && field()?.k === 't' ? 'move' : 'write'
}

export function startBorrow() {
  round = genRound(S.borrow.level, S.borrow.rounds); idx = 0; smooth = true
  show('borrow')
  $('#bwork').hidden = false; $('#bend').hidden = true
  $('#bdog').innerHTML = dogSVG()
  loadStep()
}

function loadStep() {
  P = round[idx]!
  ps = initTray()
  view = VIEWS[S.borrow.level - 1]!
  asked = view === 'teach' || (P.kind !== 'ones' && P.kind !== 'full')
  fields = answers(P).map(f => ({ ...f, val: '', ok: false }))
  finished = false; cooling = false; bad = false
  clearTimeout(advT); clearTimeout(chkT)
  mood($('#bdog'), '')
  renderStep()
}

export function renderStep() {
  const b = L().bw
  $('#bquit').setAttribute('aria-label', L().quit)
  $('#bname').textContent = b.steps[P.kind]
  $('#bchip').textContent = b.levels[S.borrow.level - 1]!
  const prog = $('#bprog')
  prog.style.gridTemplateColumns = `repeat(${round.length},1fr)`
  prog.innerHTML = round.map((_, i) => `<i class="${i < idx || (i === idx && finished) ? 'done' : i === idx ? 'now' : ''}"></i>`).join('')
  render()
}

function render() { renderTray(); renderEq(); renderPad(); setMsg(hintText()) }

function renderEq() {
  const l = L(), cur = field(), writing = !finished && need() === 'write'
  const cell = (f: Field) => `<span class="cell ${f.k}${f.want > 9 ? ' wide' : ''}${f === cur && writing ? ' sel' : ''}${f.ok ? ' ok' : ''}${f === cur && bad ? ' bad' : ''}"><span class="cl">${f.k === 't' ? l.colT : l.colO}</span><span class="cv f${f === typed ? ' typed' : ''}">${f.val}</span></span>`
  const cells = fields.toSorted((x, y) => Number(x.k === 'o') - Number(y.k === 'o')).map(cell).join('')
  $('#beq').innerHTML = `<span>${P.a}</span>${P.kind === 'open' ? '' : `<span>−</span><span>${P.b}</span>`}<span>=</span><div class="cells">${cells}</div>`
}

function renderPad() {
  const l = L(), b = l.bw, n = finished ? 'write' : need()
  const pic: Record<Card, string> = {
    open: `${ROD}${ICON.down}<span class="mini">${'<i class="cb o sm"></i>'.repeat(10)}</span>`,
    ones: `<span class="mini">${'<i class="cb o sm"></i>'.repeat(3)}</span>${ICON.down}`,
    tens: `${ROD}${ICON.down}`,
  }
  $('#bpadw').innerHTML = n === 'ask'
    ? `<div class="choice"><button class="btn quiet" data-ans="yes">${b.yes}</button><button class="btn quiet" data-ans="no">${b.no}</button></div>`
    : n === 'cards'
      ? `<div class="choice">${(['open', 'ones', 'tens'] as const).map(c => `<button class="card" data-card="${c}"><span class="cpic">${pic[c]}</span>${b.cards[c]}</button>`).join('')}</div>`
      : `<div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(d => `<button data-d="${d}">${d}</button>`).join('')}<button class="erase" data-erase="1" aria-label="erase">${ICON.erase}</button></div>`
}

/* tray */
function trayHTML() {
  const l = L(), o = view !== 'pic' && opened()
  const nt = { t: lone() ? '' : crossed(P.at, P.at - 1, o, justOpened), o: crossed(onesAtStart(), onesAtStart() + 10, o, justOpened), tWas: view !== 'pic' && ps.takenT > 0, oWas: view !== 'pic' && ps.takenO > 0 }
  const mo = { nt, lone: lone(), bare: P.kind === 'open', rows: true }
  if (view === 'pic') {
    const s = initTray()
    return `<div class="pic">${matPV('−', barsHTML(s.tens, { row: true }), framesHTML(s.frames), trackTens(P.bt, 0, 0, true), trackFrame(P.bo, 0), mo)}</div>`
  }
  if (view === 'num') {
    const showBtn = `<button class="btn quiet sm show-btn" data-act="show">${ICON.eye}${l.showMe}</button>`
    if (lone()) return showBtn
    const can = P.borrow && !o && !finished
    return `<div class="nwrap"><div class="nmat f"><span></span><span class="mh t">${l.colT}</span><span class="mh o">${l.colO}</span>
      <span></span><span class="nd t${can ? ' hot' : ''}"${P.kind === 'open' ? '' : ' data-act="nborrow"'}>${nt.t}</span><span class="nd o">${nt.o}</span>
      ${P.kind === 'open' ? '' : `<span class="sign">−</span><span class="nd">${P.bt || ''}</span><span class="nd">${P.bo}</span><div class="ledge"></div>`}</div>${showBtn}</div>`
  }
  const ph = phase(), live = !finished
  const hot = view === 'build' && live && asked && (ph === 'group' || ph === 'join') ? { fi: ps.frames.length - 1, act: ph } : undefined
  const total = P.kind === 'open' ? `<div class="total">${l.bw.total} <b class="f">${P.a}</b></div>` : ''
  return total + matPV('−',
    barsHTML(ps.tens, live ? { act: 'aten', row: true } : { row: true }),
    framesHTML(ps.frames, { ...(live ? { act: 'aone' } : {}), hot, ghost: live && ph === 'open', unfold: ps.unfold }),
    trackTens(P.bt, ps.takenT, ps.freshT, true), trackFrame(P.bo, ps.takenO, ps.freshO), mo)
}

function renderTray() {
  const tray = $('#btray')
  tray.classList.toggle('compact', view === 'num' && lone())
  tray.innerHTML = trayHTML()
  ps.unfold = ps.freshO = ps.freshT = undefined; justOpened = false
}

function setMsg(html: string, cls?: string) {
  const m = $('#bmsg'); m.className = 'msg' + (cls ? ' ' + cls : ''); m.innerHTML = html
  if (cls === 'flash') void m.offsetWidth
}
const flash = (text: string) => setMsg(text, 'flash')

function hintText(): string {
  const l = L(), b = l.bw, n = need(), f = field()
  if (finished) return ''
  if (n === 'ask') return b.ask(P.ao, P.bo)
  if (n === 'cards') return b.teach
  if (view === 'teach') return b.teachWrite
  if (view === 'pic') return P.kind === 'open' ? b.picOpen : l.hPicture
  if (view === 'num') return P.kind === 'open' ? b.picOpen : P.borrow ? (opened() ? l.hWrite : b.num) : l.hNumbers
  if (n === 'move') {
    const ph = phase(), left = ps.frames.at(-1) ?? 0
    if (ph === 'open') return P.kind === 'open' ? b.openTry(P.a) : b.open
    if (ph === 'group') return b.group(P.bo - ps.takenO)
    if (ph === 'join') return l.hJoin(left, ps.frames[0] ?? 0, 10 - left)
    return l.hTakeTens(P.bt - ps.takenT)
  }
  if (P.kind === 'open') return f?.k === 't' ? b.howTens : b.howOnes
  if (f?.k === 't') return b.leftTens
  if (P.kind === 'ten') return b.left
  return P.kind === 'teen' || P.borrow ? b.sumOnes(10 - P.bo, P.ao) : b.leftOnes
}

/* moves */
const ctx: SubCtx = { get root() { return $('#btray') }, cur: () => ps, render, bar: ROD }

function go(fn: () => Promise<void>) {
  const s = ps
  s.busy = true
  fn().finally(() => { s.busy = false }).catch(console.error)
}

/** The step done with the blocks from the start. */
function toBlocks() {
  view = 'build'; ps = initTray()
  for (const f of fields) { f.val = ''; f.ok = false }
  render()
}

function handle(act: string, el: HTMLElement) {
  const l = L()
  if (finished || ps.busy) return
  if (act === 'show') { smooth = false; SND.tap(); toBlocks(); return }
  if (act === 'nborrow') {
    if (!asked) flash(hintText())
    else if (!P.borrow) flash(l.bw.noNeed)
    else if (!opened()) { ps.tens--; ps.frames.push(10); justOpened = true; SND.snap(); render() }
    return
  }
  if (view !== 'build') return
  if (!asked) { flash(hintText()); return }
  const ph = phase(), n = need()
  if (act === 'group') go(() => takeGroup(ctx, P.bo - ps.takenO))
  else if (act === 'join') go(() => joinOnes(ctx))
  else if (act === 'aten' && n === 'move' && ph === 'open') go(async () => { await openTen(ctx, el); justOpened = true })
  else if (act === 'aten' && n === 'move' && ph === 'tens') go(() => takeTen(ctx, el))
  else flash(act === 'aten' && ph === 'group' ? l.hEnough : hintText())
}

function answer(yes: boolean) {
  if (asked || finished) return
  const b = L().bw, enough = !P.borrow
  if (yes === enough) { asked = true; SND.pop(); render(); return }
  smooth = false; SND.soft()
  flash(enough ? b.askFits(P.ao, P.bo) : b.askShort(P.ao, P.bo))
}

/** Teach Spartacus: the right card makes him do that part of the sum. */
function card(c: Card) {
  if (finished || ps.busy || need() !== 'cards') return
  const b = L().bw, ph = phase(), want: Card = ph === 'open' ? 'open' : ph === 'tens' ? 'tens' : 'ones'
  if (c !== want) {
    smooth = false; SND.soft(); mood($('#bdog'), 'think', 1400)
    flash(c === 'tens' ? L().hOnesFirst : want === 'tens' ? b.cOnesDone : c === 'ones' ? b.cShort(ps.frames.reduce((x, y) => x + y, 0), P.bo) : b.cEnough)
    return
  }
  go(async () => {
    const s = ps
    if (c === 'open') await openTen(ctx)
    else if (c === 'tens') for (let n = P.bt - s.takenT; n > 0; n--) { await takeTen(ctx); await wait(REDUCE ? 0 : 60) }
    else {
      await takeGroup(ctx, P.bo - s.takenO)
      if (ps === s && s.frames.length > 1) { await wait(REDUCE ? 0 : 350); await joinOnes(ctx) }
    }
  })
}

/* answer entry */
function typeDigit(d: string) {
  if (finished || cooling) return
  const n = need(), f = field()
  if (n !== 'write' || !f) { flash(n === 'move' ? L().bw.moveFirst : hintText()); return }
  const len = f.want > 9 ? 2 : 1
  f.val = len === 1 || f.val.length >= len ? d : f.val + d
  typed = f; mood($('#bdog'), 'think', 1400); SND.tap(); renderEq(); typed = null
  clearTimeout(chkT)
  if (f.val.length === len) chkT = window.setTimeout(check, REDUCE ? 0 : 280)
}

function erase() {
  const f = field(); if (finished || !f) return
  clearTimeout(chkT); f.val = ''; SND.tap(); renderEq()
}

function check() {
  const f = field(); if (finished || !f || nav.screen !== 'borrow') return
  const b = L().bw
  if (Number(f.val) === f.want) {
    f.ok = true; SND.pop()
    // Numbers: the right ones digit without tapping the tens still shows the ten as opened.
    if (view === 'num' && P.borrow && !opened()) { ps.tens--; ps.frames.push(10) }
    if (fields.every(x => x.ok)) stepDone(); else render()
    return
  }
  const fallback = view === 'pic' || view === 'num'
  smooth = false; SND.soft(); mood($('#bdog'), 'gentle', 1800)
  bad = true; cooling = true; renderEq()
  setMsg(fallback ? b.useBlocks : b.count)
  setTimeout(() => {
    cooling = false; bad = false; f.val = ''
    if (finished || nav.screen !== 'borrow' || field() !== f) return
    if (fallback) { toBlocks(); setMsg(b.useBlocks + ' ' + hintText()) } else renderEq()
  }, 450)
}

function praise() {
  const b = L().bw
  if (P.kind === 'ten') return b.pTen(P.bo, P.ans)
  if (P.kind === 'open') return b.pOpen(P.a, P.at - 1, P.ao + 10)
  if (P.kind === 'teen') return b.pTeen(P.a, P.bo, P.ans)
  if (view === 'teach') return b.pTeach(P.a, P.b, P.ans)
  return P.borrow ? b.pBorrow(P.a, P.b, P.ans) : b.pPlain(P.a, P.b, P.ans)
}

function stepDone() {
  finished = true
  renderStep()
  setMsg(praise(), 'good')
  mood($('#bdog'), 'happy', 1800); SND.good(); cheer($('#borrow'))
  advT = window.setTimeout(() => {
    if (nav.screen !== 'borrow') return
    idx++
    if (idx >= round.length) endRound(); else loadStep()
  }, 2600)
}

/** A round counts as the day's practice. */
function endRound() {
  const l = L(), b = l.bw, level = S.borrow.level, sum = round.at(-1)!
  recordDay(S, iso(new Date()))
  const up = finishRound(S.borrow, smooth)
  save()
  $('#bwork').hidden = true
  const end = $('#bend'); end.hidden = false
  end.innerHTML = `<div class="dogwrap dog" id="edog">${dogSVG()}</div>
    <h1>${b.endTitle}</h1>
    <p>${level === 4 ? b.endTeach : b.endLine(sum.a, sum.b)}</p>
    ${up ? `<ul class="notes"><li>${b.endLevel(b.levels[S.borrow.level - 1]!)}</li></ul>` : ''}
    <div class="acts"><button class="btn" data-end="home">${l.backHome}</button><button class="btn quiet" data-end="again">${l.again}</button></div>`
  mood($('#edog'), 'happy', 2600); SND.done()
}

function leave() {
  clearTimeout(advT); clearTimeout(chkT)
  if (round.length) ps = { ...ps } // new identity: any move still in flight stops
  show('home'); renderHome()
}

export function initBorrow() {
  $('#btray').addEventListener('click', e => { const el = (e.target as Element).closest<HTMLElement>('[data-act]'); if (el) handle(el.dataset['act']!, el) })
  $('#bpadw').addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLElement>('button'); if (!b) return
    if (b.dataset['ans']) answer(b.dataset['ans'] === 'yes')
    else if (b.dataset['card']) card(b.dataset['card'] as Card)
    else if (b.dataset['erase']) erase()
    else if (b.dataset['d']) typeDigit(b.dataset['d'])
  })
  $('#bend').addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLElement>('[data-end]')
    const dog = (e.target as Element).closest<HTMLElement>('#edog')
    if (dog) petDog(dog)
    if (!b) return
    SND.tap()
    if (b.dataset['end'] === 'again') startBorrow(); else leave()
  })
  $('#bquit').addEventListener('click', leave)
  $('#bdog').addEventListener('click', () => petDog($('#bdog')))
  document.addEventListener('keydown', e => {
    if (nav.screen !== 'borrow' || !$('#bend').hidden) return
    if (/^[0-9]$/.test(e.key)) { typeDigit(e.key); e.preventDefault() }
    else if (e.key === 'Backspace') { erase(); e.preventDefault() }
  })
}
