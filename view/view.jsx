// The drawing beside the code. The language says what happens, and here it is shown. Whoever plays says from here what the game would say; the script itself is changed in its text alone.
import { createContext, memo, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { Background, BaseEdge, Controls, EdgeLabelRenderer, Handle, MiniMap, Position, ReactFlow, ReactFlowProvider, getSmoothStepPath, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './view.css';
import { lay } from './layout.js';

const editor = acquireVsCodeApi();
/** Between two steps that happen in the same moment, so that an eye can follow. */
const Pace = 240;

// ---- What is known: the scripts, and how every box of them stands ----
const state = { charts: new Map(), shown: '', picked: false, boxes: new Map(), going: new Map(), last: '', main: '', over: false, version: 0, asks: [], shape: '', values: new Map(), open: new Set(), pace: { held: false, flows: true }, clock: { now: 0, came: 0 }, next: '', said: [], written: new Map(), starts: new Map(), spans: new Map(), passed: '', busy: new Map() };
const listeners = new Set();
const changed = () => { state.version++; listeners.forEach(l => l()); };
const useStore = () => useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, () => state.version);

/** The time of the scripts. Between two messages it goes on by itself, as long as nobody holds it. */
const tells = now => { state.clock = { now, came: performance.now() }; };
const time = () => state.clock.now + (state.pace.flows && !state.over && state.charts.size ? (performance.now() - state.clock.came) / 1000 : 0);

let queue = [], timer;
const places = new Map();   // run -> where its script stands in the drawing

/** The first script of the file, or the one that the cursor stands in. One that never wakes up by itself is shown inside the one that works with it. */
function choose({ file, line }) {
  const here = [...state.charts.values()].filter(c => c.file === file).sort((a, b) => a.line - b.line);
  const all = [...state.charts.values()], meant = here.findLast(c => c.line <= line) ?? here[0] ?? all[0];
  const uses = (chart, seen = []) => !seen.includes(chart.address) && chart.beside.some(b => b.script === meant.address || state.charts.has(b.script) && uses(state.charts.get(b.script), [...seen, chart.address]));
  return (!meant || meant.trigger ? meant : [...here, ...all].find(c => c.trigger && uses(c)) ?? meant)?.address ?? '';
}

addEventListener('message', ({ data }) => {
  if (data.over) { tells(time()); state.spans.forEach(span => { span.left ??= performance.now(); }); queue.push({ over: true }); next(); return; }
  for (const message of data) {
    if (message.asks) hear(message.asks);
    else if (message.pace) {
      const { next: line, now, ...pace } = message.pace;
      state.pace = pace;
      tells(now);
      queue.push({ line: line ?? null });
      changed();
    }
    else if (message.charts) {
      clearTimeout(timer);
      [queue, timer] = [[], undefined];
      places.clear();
      state.charts = new Map(message.charts.map(c => [c.address, c]));
      const before = state.shown, repeat = message.again ? theSame() : [], shown = message.again && state.charts.has(before) ? before : choose(message.at);
      Object.assign(state, { boxes: new Map(), going: new Map(), last: '', main: '', picked: message.again && state.picked, over: false, shown, said: [], written: new Map(), starts: new Map(), spans: new Map(), passed: '', asks: [], shape: '', values: new Map(), open: new Set(), pace: { held: false, flows: true }, next: '', busy: new Map() });
      tells(0);
      if (!state.shown) state.shown = before;
      repeat.forEach(say);
      changed();
    } else {
      if (message.mark === 'began' && !state.starts.has(message.script)) state.starts.set(message.script, state.said.length);
      // From when to when a script ran last. What was started belongs to the one that started it.
      if (message.mark === 'began' && message.parent === undefined) state.spans.set(message.script, { run: message.run, from: message.now, came: performance.now() });
      if (message.mark === 'began' && message.script === state.shown) { state.passed = ''; state.goAlong?.(); }
      const span = state.spans.get(message.script);
      if (message.mark === 'ended' && span?.run === message.run) Object.assign(span, { to: message.now, left: performance.now() });
      tells(message.now); queue.push(message); }
  }
  next();
});

/** What every line listens for. The values are shown at once; the boxes are laid out anew only when there is something else to say. */
function hear(asks) {
  state.asks = asks;
  state.shape = JSON.stringify(asks.map(a => [a.script, a.run, a.line, a.asks.map(q => q.text)]));
  state.values = new Map(asks.flatMap(a => a.asks.map(q => [q.text, q.is])));
  changed();
}

/** What somebody says by hand. A number may be written after the end too, for the next time. */
function say(text) {
  const number = /^(.*\)) (-?[\d.]+)$/.exec(text);
  if (number) state.written.set(number[1], number[2]); else state.said.push(text);
  if (!state.over) editor.postMessage({ say: text });
  else if (number) { state.values.set(number[1], Number(number[2])); changed(); }
}

/** An event that wakes nobody is over without a trace. Whoever said it hears of that. */
function call(text) {
  const before = state.spans.get(state.shown)?.run;
  state.passed = '';
  say(text);
  setTimeout(() => {
    if (state.over || state.spans.get(state.shown)?.run !== before) return;
    state.passed = state.shown;
    changed();
  }, 600);
}

/** What has to be said so that the script begins as it did: the numbers as they were written last, what was true before, and what woke it. What came later is up to whoever plays. */
function theSame() {
  const before = state.said.slice(0, state.starts.get(state.shown) ?? 0);
  return [...[...state.written].map(([text, number]) => `${text} ${number}`), ...before.filter((text, i) => text.endsWith(')') || i === before.length - 1)];
}

function next() {
  if (timer || !queue.length) return;
  // What has nothing to show takes no time.
  let step;
  do { step = queue.shift(); take(step); } while (queue.length && step.mark !== 'reached' && step.mark !== 'ended');
  changed();
  // Far behind, it hurries.
  timer = setTimeout(() => { timer = undefined; next(); }, queue.length > 60 ? 15 : queue.length > 25 ? 80 : Pace);
}

/** Where it happened last, and where it did in the script that is shown. */
function at(id) {
  state.last = id;
  if (id.startsWith(`${state.shown}:`)) state.main = id;
}

/** The lines that stand in the 'repeat' of this line; none when it is something else. */
function inside(address, line) {
  const all = boxes => boxes.flatMap(b => [b.line, ...b.ways.flatMap(w => all(w.boxes))]);
  const find = boxes => { for (const box of boxes) { if (box.line === line) return box.kind === 'repeat' ? all(box.ways[0].boxes) : []; const deeper = box.ways.map(w => find(w.boxes)).find(Boolean); if (deeper) return deeper; } };
  return find(state.charts.get(address)?.do ?? []) ?? [];
}

/** Somebody who runs for another one lies behind the drawing, and what he does is written down there. Here he comes to the front, and whoever stood there goes behind it. */
function toFront(script, run) {
  const back = places.get(run), front = [...places].find(([, where]) => where === script)?.[0];
  if (!back || back === script) return;
  const moved = (text, from, to) => text === from || text.startsWith(`${from}:`) || text.startsWith(`${from}/`) ? to + text.slice(from.length) : text;
  const move = (from, to) => {
    for (const [own, where] of places) places.set(own, moved(where, from, to));
    state.boxes = new Map([...state.boxes].map(([id, box]) => [moved(id, from, to), box]));
    Object.assign(state, { last: moved(state.last, from, to), main: moved(state.main, from, to), next: moved(state.next, from, to) });
  };
  if (front === undefined) for (const id of state.boxes.keys()) { if (moved(id, script, '') !== id) state.boxes.delete(id); }
  else move(script, `${script}#${front}`);
  move(back, script);
  state.shape += ' ';
}

function take(step) {
  if (step.over) { state.over = true; state.next = ''; return; }
  // Who comes next, while the scripts are held.
  if (step.line !== undefined && !step.mark) {
    state.next = step.line ? `${places.get(step.line.run)}:${step.line.line}` : '';
    if (state.next) at(state.next);
    return;
  }
  if (step.mark === 'began') {
    const where = step.parent === undefined ? step.script : `${places.get(step.parent)}/${step.line}`;
    if (step.who !== undefined) {
      // Somebody runs for another one already. The one who came last is shown.
      if (!state.busy.has(where)) state.busy.set(where, new Map());
      const busy = state.busy.get(where), behind = `${where}#${step.run}`;
      if (busy.size) { places.set(step.run, behind); toFront(where, step.run); }
      busy.set(step.run, step.who);
    }
    places.set(step.run, where);
    if (state.asks.some(a => a.run === step.run)) state.shape += ' ';
    // It runs again: what the last time left is wiped away.
    for (const id of state.boxes.keys()) if (id.startsWith(`${where}:`) || id.startsWith(`${where}/`)) state.boxes.delete(id);
    state.boxes.set(`${where}:head`, { mark: 'done', who: step.who });
    if (step.parent === undefined) {
      state.going.set(step.script, 'runs');
      // Whoever has chosen a script himself keeps it. Else the drawing goes where something happens.
      if (!state.picked && state.going.get(state.shown) === undefined) state.shown = step.script;
    }
    at(`${where}:head`);
    return;
  }
  const where = places.get(step.run);
  if (step.mark === 'ended') {
    for (const [id, box] of state.boxes) if (id.startsWith(`${where}:`) && (box.mark === 'waits' || box.mark === 'reached')) state.boxes.set(id, { ...box, mark: 'stopped' });
    state.boxes.set(`${where}:end`, { mark: { flawless: 'done' }[step.result] ?? step.result, text: step.result, why: step.text });
    at(`${where}:end`);
    places.delete(step.run);
    const busy = step.parent === undefined ? state.busy.get(step.script) : undefined;
    if (busy?.delete(step.run) && busy.size) {
      // The others still run: the next one of them comes to the front.
      if (where === step.script) toFront(step.script, [...busy.keys()].at(-1));
    } else if (where === step.script) state.going.set(step.script, step.result);
    return;
  }
  const id = `${where}:${step.line}`, before = state.boxes.get(id);
  if (state.next === id) state.next = '';
  // The work goes on, and told of something on its way: the box keeps waiting, and the way beside it is taken.
  if (step.mark === 'told') { state.boxes.set(`${id}~${step.text}`, { mark: 'done' }); return; }
  // The time of a 'repeat' is over while it stands in its block: it says so there, and goes on trying.
  if (step.mark === 'late') { state.boxes.set(id, { mark: 'flawed', text: step.text }); at(id); return; }
  const box = { mark: step.mark, text: step.text, who: step.who ?? (step.mark === 'reached' ? before?.who : undefined) };
  if (step.mark === 'waits' && step.until !== undefined) {
    // The filling began when the script began to wait, not when it is shown.
    const late = Math.max(0, time() - step.now), all = step.until - step.now;
    Object.assign(box, { all, late: Math.min(late, all) });
  }
  if (step.mark === 'waits' && before?.mark === 'waits') box.again = (before.again ?? 0) + 1;
  state.boxes.set(id, box);
  // Round again: what the last round left is wiped away.
  if (step.mark === 'done' && (step.text === 'no' || step.text === 'again')) for (const line of inside(step.script, step.line)) for (const old of state.boxes.keys()) if (old === `${where}:${line}` || old.startsWith(`${where}:${line}~`) || old.startsWith(`${where}/${line}:`)) state.boxes.delete(old);
  if (step.mark === 'done' && step.text) state.boxes.set(`${id}~${step.text}`, { mark: 'done' });
  at(id);
}

// ---- Boxes and arrows ----
const Boxes = createContext(state.boxes);
const Sign = { done: '✓', flawed: '!', failed: '✕', stopped: '■' };
const At = { top: ['target', Position.Top], bottom: ['source', Position.Bottom], left: ['target', Position.Left], leftOut: ['source', Position.Left], right: ['source', Position.Right], rightIn: ['target', Position.Right] };
const handles = Object.entries(At).map(([id, [type, position]]) => <Handle key={id} id={id} type={type} position={position} isConnectable={false} />);
const seconds = all => all >= 86400 ? `${+(all / 86400).toFixed(1)} days` : all >= 3600 ? `${+(all / 3600).toFixed(1)} h` : all >= 60 ? `${+(all / 60).toFixed(1)} min` : `${+all.toFixed(1)} s`;

/** Answers that a script cannot do without, and that nobody told yet. What runs beside it from the beginning counts too. */
function missing(address, seen = []) {
  const chart = state.charts.get(address);
  if (!chart || seen.includes(address)) return [];
  const own = state.asks.filter(a => a.script === address && a.run == null).flatMap(a => a.asks).filter(q => q.needed && state.values.get(q.text) == null);
  return [...new Set([...own, ...chart.beside.filter(b => b.task).flatMap(b => missing(b.script, [...seen, address]))])];
}

/** Answers that the trigger needs, and that are the other way round now. What nobody told yet is missing, and not wrong. */
const wrong = address => state.asks.filter(a => a.script === address && a.run == null).flatMap(a => a.asks).filter(q => q.wants != null && state.values.get(q.text) != null && (state.values.get(q.text) === 1) !== q.wants);

/** Shows where something has to be written first, as a page does that asks for a password. */
function remind() {
  const fields = [...document.querySelectorAll('.say.needs')];
  fields.forEach(f => f.animate([0, -5, 5, -4, 4, 0].map(x => ({ transform: `translateX(${x}px)` })), 320));
  const first = fields[0];
  if (!first) return;
  state.lookAt?.(first.closest('.react-flow__node').dataset.id);
  (first.querySelector('input, button') ?? first).focus({ preventScroll: true });
}

/** One thing that can be said: a button for what happens, a switch for yes or no, a field for a number. As long as nobody has said yes or no there is no switch, but the two to choose from. */
function Say({ ask, isOff, lacks, turns, isLocked, isTrigger }) {
  const is = state.values.get(ask.text) ?? null;
  if (ask.kind === 'event' && isLocked && !isOff) return <button className="say event locked" aria-disabled="true" title={[lacks.length ? `First write ${lacks.join(' and ')}` : '', turns.length ? `First turn ${turns.join(' and ')}` : ''].filter(Boolean).join('. ')} onClick={remind}><b><Icon name="lock" /></b><span>{ask.text}</span><em>{lacks.length ? `write ${lacks.length} first` : `turn ${turns.length} first`}</em></button>;
  if (ask.kind === 'event') return <button className="say event" disabled={isOff} title={isOff ? 'Nobody listens for it now' : `Say that it happened: ${ask.text}`} onClick={() => isTrigger ? call(ask.text) : say(ask.text)}><b>▶</b><span>{ask.text}</span></button>;
  const turn = !isOff && isTrigger && turns.includes(ask.text);
  if (ask.kind === 'question' && is === null) {
    const must = lacks.includes(ask.text);
    return <span className={`say question untold ${must && !isOff ? 'needs' : ''}`} title={`${ask.text} is not in the notebook yet: yes or no?`}>
      <button disabled={isOff} title={ask.text} onClick={() => say(ask.text)}>yes</button><button disabled={isOff} title={`not ${ask.text}`} onClick={() => say(`not ${ask.text}`)}>no</button><span>{ask.text}</span></span>;
  }
  if (ask.kind === 'question') return <button className={`say question ${turn ? 'needs' : ''}`} role="switch" aria-checked={is === 1} disabled={isOff} title={ask.text} onClick={() => say(is === 1 ? `not ${ask.text}` : ask.text)}><i /><span>{ask.text}</span>{turn && <em>has to be {is === 1 ? 'off' : 'on'}</em>}</button>;
  const send = event => { const text = event.target.value.trim().replace(',', '.'); if (text !== '' && isFinite(text) && Number(text) !== is) say(`${ask.text} ${text}`); };
  const needs = is === null && lacks.includes(ask.text);
  return <label className={`say number ${needs ? 'needs' : ''}`} title={needs ? `${ask.text} has to be written first` : ask.text}><span>{ask.text}</span>
    <input key={is ?? ''} type="text" inputMode="decimal" defaultValue={is ?? ''} placeholder={needs ? 'write' : '?'} aria-required={needs} disabled={isOff} aria-label={ask.text} onBlur={send} onKeyDown={event => { if (event.key === 'Enter') event.target.blur(); }} />
    {ask.kind === 'time' && <em>s</em>}</label>;
}

/** All that a box listens for. A click here is no click on the box. */
function Says({ id, data, mark }) {
  // An event is over in the moment in which it happens, so it is said only while somebody listens.
  const isTrigger = data.kind === 'trigger', busy = [...state.busy.get(data.where)?.values() ?? []];
  const listens = ask => !isTrigger ? mark === 'waits' : ask.who !== undefined ? !busy.includes(ask.who) : state.going.get(data.where) !== 'runs';
  // What is asked about one of them keeps nobody else from beginning.
  const all = missing(data.address), others = isTrigger ? wrong(data.address) : [];
  const about = (all, ask) => [...new Set(all.filter(q => q.who === undefined || ask.who === undefined || q.who === ask.who).map(q => q.text))];
  return <div className="says nodrag nopan" onClick={event => event.stopPropagation()}>
    {data.says.map(ask => {
      const lacks = about(all, ask), turns = about(others, ask);
      return <Say key={ask.text} ask={ask} lacks={lacks} turns={turns} isTrigger={isTrigger} isLocked={isTrigger && lacks.length + turns.length > 0} isOff={ask.kind === 'event' ? state.over || !listens(ask) : ask.kind === 'question' && state.over} />;
    })}
    {data.more > 0 && <button className="more" onClick={() => { state.open.add(id); state.shape += ' '; changed(); }}>{data.more} more</button>}
  </div>;
}

const Icons = {
  again: <path d="M13 8a5 5 0 1 1-1.6-3.7M13 2v3.2H9.8" />, go: <path className="full" d="M4.5 2.5v11l9-5.5z" />, hold: <path d="M5.5 3v10M10.5 3v10" />,
  step: <><path className="full" d="M3 3v10l7-5z" /><path d="M12.5 3v10" /></>, end: <path className="full" d="M4 4h8v8H4z" />, script: <path d="M4 2h5.5L13 5.5V14H4zM9.5 2v3.5H13M6.5 8.5h4M6.5 11h4" />,
  world: <><circle cx="8" cy="8" r="6" /><path d="M2 8h12M8 2c4 4 4 8 0 12M8 2c-4 4-4 8 0 12" /></>, lock: <><path d="M5 7V5a3 3 0 0 1 6 0v2" /><path className="full" d="M3.5 7h9v6.5h-9z" /></>
};
const Icon = ({ name }) => <svg className="icon" viewBox="0 0 16 16" aria-hidden="true">{Icons[name]}</svg>;

/** Whether the way of an arrow has been gone. The one back from a task counts when the one that waited for it has gone on. */
const isGone = (boxes, edge) => {
  const [from, to] = [boxes.get(edge.source), boxes.get(edge.target)];
  // Back to the top of a 'repeat' it goes only when the round is over.
  if (edge.data.loop !== undefined) return ['done', 'flawed'].includes(from?.mark);
  return !!from && !!to && !(edge.data.back && (to.mark === 'reached' || to.mark === 'waits'));
};
const Ends = ({ kind, all, boxes }) => Object.entries(all ?? {}).map(([side, edges]) => <i key={kind + side} className={`${kind} ${side} ${edges.some(e => isGone(boxes, e)) ? 'gone' : ''}`} />);

const Box = memo(({ id, data }) => {
  const boxes = useContext(Boxes);
  const box = boxes.get(id) ?? {};
  if (data.kind === 'dot') return <div className={`dot ${box.mark ?? ''}`}>{handles}</div>;
  const why = data.kind === 'end' ? box.why : box.mark === 'flawed' || box.mark === 'failed' ? box.text : undefined;
  return <div className={`box ${data.kind} ${box.mark ?? 'quiet'} ${data.says?.length ? 'speaks' : ''} ${state.next === id ? 'next' : ''} ${data.kind === 'script' && data.where === state.shown && state.going.get(state.shown) === 'runs' && !state.over ? 'going' : ''}`} title={why ?? data.text}>
    {handles}
    <Ends kind="start" all={data.starts} boxes={boxes} /><Ends kind="tip" all={data.tips} boxes={boxes} />
    {data.section && <span className="section">{data.section}</span>}
    {box.mark === 'waits' && box.all > 0 && <i className="fill" style={{ animationDuration: `${box.all}s`, animationDelay: `-${box.late}s` }} />}
    <div className="line"><span className="text">{data.kind === 'end' ? box.text ?? 'end' : data.text}</span>
    {data.kind === 'until' && box.mark === 'waits' && box.text && <span key={box.again} className="stand">{box.text}</span>}
    {box.who && <span className="stand who">{box.who}</span>}
    {data.kind === 'wait' && box.all > 0 && <span className="stand">{seconds(box.all)}</span>}</div>
    {data.says?.length > 0 && <Says id={id} data={data} mark={box.mark} />}
    {box.mark && Sign[box.mark] && data.kind !== 'script' && <b className="sign">{Sign[box.mark]}</b>}
    {why && <span className="why">{why}</span>}
  </div>;
});

/** Back to the top of a 'repeat': out to the left, up beside everything that stands in it, and in again. */
const around = (x, y, tx, ty, left) => `M${x},${y} H${left + 10} Q${left},${y} ${left},${y - 10} V${ty + 10} Q${left},${ty} ${left + 10},${ty} H${tx}`;

const Way = memo(({ id, source, target, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }) => {
  const boxes = useContext(Boxes);
  // It turns where no box can stand: right above the next one, or right beside the script that was started.
  const turn = data.task ? { centerX: data.back ? sourceX - 44 : targetX - 22 } : data.name ? {} : { centerY: targetY - 22, offset: 10 };
  // The line ends inside the head of the arrow, so that its point stays sharp.
  const cut = data.tip ? 6 : 0, side = { left: -cut, right: cut }[targetPosition] ?? 0;
  const [path] = data.loop !== undefined ? [around(sourceX, sourceY, targetX + side, targetY, data.loop)] : getSmoothStepPath({ sourceX, sourceY, targetX: targetX + side, targetY: targetY - (side ? 0 : cut), sourcePosition, targetPosition, borderRadius: 10, ...turn });
  const gone = isGone(boxes, { source, target, data });
  return <>
    <BaseEdge id={id} path={path} className={`${gone ? 'gone' : ''} ${data.task ? 'task' : ''}`} />
    {gone && <circle r="4" className="spark" style={{ offsetPath: `path('${path}')` }} />}
    {data.name && <EdgeLabelRenderer><span className={`name ${gone ? 'gone' : ''}`} style={{ transform: `translate(-50%,-50%) translate(${targetX}px,${targetY - 9}px)` }}>{data.name}</span></EdgeLabelRenderer>}
  </>;
});
const nodeTypes = { box: Box }, edgeTypes = { way: Way };

/** What the line of a script listens for, by its place in the drawing. What only one run knows comes with that run. */
function asksAt(script, where, line) {
  return state.asks.filter(a => a.line === line && a.script === script && (a.run == null || places.get(a.run) === where)).flatMap(a => a.asks);
}

/** Two times of the script that is shown, both from its beginning to its end: its own, which stands still while it is held, and the one of the world outside, which nobody can hold. */
function Clock() {
  const [, tick] = useState(0);
  useEffect(() => { const every = setInterval(() => tick(n => n + 1), 100); return () => clearInterval(every); }, []);
  const span = state.spans.get(state.shown), runs = span && span.to === undefined && !state.over, held = runs && !state.pace.flows;
  const now = span ? Math.max(0, (span.to ?? time()) - span.from) : 0, world = span ? ((span.left ?? performance.now()) - span.came) / 1000 : 0;
  const show = all => all < 60 ? `${all.toFixed(1)} s` : `${Math.floor(all / 60)}:${(all % 60).toFixed(1).padStart(4, '0')}`;
  return <span className="clocks">
    <output className={`clock ${held ? 'still' : runs ? 'runs' : ''}`} title={held ? 'This script: its time stands still' : runs ? 'This script: so long it has run' : span ? 'This script: so long it took' : 'This script has not begun yet'}><Icon name="script" />{show(now)}</output>
    <output className={`clock ${runs ? 'runs' : ''}`} title={runs ? 'The world outside: its time goes on, also while the script is held' : span ? 'The world outside: so long it took there' : 'This script has not begun yet'}><Icon name="world" />{show(world)}</output>
  </span>;
}

function Drawing() {
  const version = useStore();
  const flow = useReactFlow(), pane = useRef(null);
  const [follow, setFollow] = useState(true);
  const { charts, shown, shape } = state;
  const drawing = useMemo(() => charts.has(shown) ? lay(charts, shown, asksAt, state.open) : { nodes: [], edges: [], width: 0, height: 0 }, [charts, shown, shape]);
  // A new map each time, so that the boxes see that something is different.
  const boxes = useMemo(() => {
    const map = new Map(state.boxes);
    for (const node of drawing.nodes) if (node.data.kind === 'trigger' && map.has(`${node.data.where}:head`)) map.set(node.id, { mark: 'done' });
    return map;
  }, [version, drawing]);

  const home = () => {
    const { clientWidth: w, clientHeight: h } = pane.current;
    const zoom = Math.min(1.1, Math.max(.8, Math.min((w - 48) / drawing.width, (h - 48) / drawing.height)));
    flow.setViewport({ x: Math.max(24, (w - drawing.width * zoom) / 2), y: Math.max(24, Math.min(60, (h - drawing.height * zoom) / 2)), zoom });
  };
  useEffect(() => { if (drawing.nodes.length) { setFollow(true); home(); } }, [charts, shown]);

  // Goes along when what happens leaves the picture.
  useEffect(() => {
    if (!follow) return;
    // The script itself comes first; a task beside it only while the script stands and waits for it.
    const find = id => drawing.nodes.find(n => n.id === id), main = find(state.main);
    show(!main || main.data.kind === 'await' && boxes.get(main.id)?.mark === 'waits' || state.next ? find(state.last) ?? main : main);
  }, [version]);

  function show(node) {
    if (!node) return;
    const { x, y, zoom } = flow.getViewport(), { clientWidth: w, clientHeight: h } = pane.current;
    const [cx, cy] = [node.position.x + node.width / 2, node.position.y + node.height / 2];
    const [left, top, right, bottom] = [node.position.x * zoom + x, node.position.y * zoom + y, (node.position.x + node.width) * zoom + x, (node.position.y + node.height) * zoom + y];
    const [aside, away] = [left < 0 || right > w, top < 0 || bottom > h - 30];
    if (aside || away) flow.setViewport({ x: aside ? w / 2 - cx * zoom : x, y: away ? Math.max(h * .4 - cy * zoom, Math.min(24, h - 60 - drawing.height * zoom)) : y, zoom }, { duration: 350 });
  }
  state.goAlong = () => setFollow(true);
  state.lookAt = id => show(drawing.nodes.find(n => n.id === id));

  const { held, steps, door } = state.pace, isOff = state.over || !charts.size, again = () => editor.postMessage({ again: true });
  const how = state.going.get(shown), stops = drawing.nodes.find(n => n.data.where === shown && boxes.get(n.id)?.mark === 'waits');
  const hint = state.over ? 'It has ended. Play it again with these numbers, or change them first. F5 begins empty.'
    : steps ? 'The step waits until the work outside is done. That has a clock of its own.'
    : held ? (door ? `Held. ${door === 1 ? 'One thing' : `${door} things`} happened outside. Each step lets one in.` : state.next ? 'Held. Each step does one box.' : state.going.size && [...state.going.values()].includes('runs') ? 'Held. The next step goes on where it waits.' : 'Held. Say something with ▶, then go step by step.')
    : state.passed === shown ? 'Heard, but nothing began: the rest of its trigger is not true.'
    : how === 'runs' ? (stops ? `It runs, and stands at: ${stops.data.text.replace(/\s+/g, ' ')}` : 'It runs.')
    : how ? `It has ended: ${how}. It begins again when its trigger is true.`
    : 'It has not begun yet. Say with ▶ what happens.';
  const mood = state.over ? '' : state.passed === shown ? 'bad' : held ? 'held' : how === 'runs' ? 'runs' : how ?? '';
  const scripts = [...charts.values()].filter(c => c.trigger);
  const going = address => ({ runs: '▶ ', flawless: '✓ ', flawed: '! ', failed: '✕ ' })[state.going.get(address)] ?? '';
  return <>
    <header>
      <select value={shown} onChange={e => { state.picked = true; state.shown = e.target.value; changed(); }}>
        {!charts.get(shown)?.trigger && charts.has(shown) && <option value={shown}>{charts.get(shown).name}</option>}
        {scripts.map(c => <option key={c.address} value={c.address}>{going(c.address)}{c.name}</option>)}
      </select>
      <button className={follow ? 'on' : ''} title="Go along with what happens" onClick={() => setFollow(!follow)}>Follow</button>
      <span className="deck">
        <button title="From the beginning, with the same numbers" aria-label="From the beginning" disabled={!charts.size} onClick={again}><Icon name="again" /></button>
        {state.over ? <button className="go" title="Play it again, with the same numbers" aria-label="Play it again" onClick={again}><Icon name="go" /></button>
          : <button className={held ? 'go' : ''} title={held ? 'Go on' : 'Hold: the time of the scripts stands still'} aria-label={held ? 'Go on' : 'Hold'} disabled={isOff} onClick={() => editor.postMessage({ hold: !held })}><Icon name={held ? 'go' : 'hold'} /></button>}
        <button className={steps ? 'busy' : ''} title="One step: one box, or the end of a wait" aria-label="One step" disabled={isOff} onClick={() => editor.postMessage({ step: true })}><Icon name="step" /></button>
        <button className="end" title="End: stop everything, as when the player leaves. Every 'finally' is still done." aria-label="End" disabled={isOff} onClick={() => editor.postMessage({ stop: true })}><Icon name="end" /></button>
      </span>
      <Clock />
      {state.busy.get(shown)?.size > 1 && <span className="whos" title="It runs once for each of them">{[...state.busy.get(shown)].map(([run, who]) => <button key={run} className={places.get(run) === shown ? 'on' : ''} onClick={() => { toFront(shown, run); changed(); }}>{who}</button>)}</span>}
      {hint && <span className={`hint ${mood}`}>{hint}</span>}
    </header>
    <main ref={pane} className={state.pace.flows && !state.over ? '' : 'still'}>
      <Boxes.Provider value={boxes}>
        <ReactFlow nodes={drawing.nodes} edges={drawing.edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} minZoom={.15} maxZoom={2}
          nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} nodesFocusable={false} edgesFocusable={false} zoomOnDoubleClick={false}
          onMoveStart={event => { if (event) setFollow(false); }}
          onNodeClick={(_, { data }) => { if (data.line) editor.postMessage({ file: data.file, line: data.line }); }}>
          <Background gap={22} size={1} />
          <Controls showInteractive={false} showFitView={false} position="bottom-left" />
          {drawing.nodes.length > 16 && <MiniMap pannable zoomable position="bottom-right" style={{ width: 130, height: 110 }}
            nodeColor={n => ({ done: '#4f9d57', waits: '#e5a03c', reached: '#e5a03c', failed: '#e5534b', flawed: '#e5a03c' })[boxes.get(n.id)?.mark] ?? '#7775'} />}
        </ReactFlow>
      </Boxes.Provider>
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<ReactFlowProvider><Drawing /></ReactFlowProvider>);
editor.postMessage({ ready: true });
