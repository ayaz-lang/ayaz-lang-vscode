// From a script to places: always from top to bottom, ways side by side, and what is started to the right of it.
const Width = 290, Gap = 44, Side = 48, Empty = 70;
const HeightOf = { script: 48, end: 48, trigger: 42, wait: 52, until: 58, dot: 8 };
/** One thing to say, and how many of them a box shows by itself. */
const Say = 32, Most = 5;

/** A long question stands in lines, so that nothing of it is hidden. */
const broken = (kind, text) => {
  if (!['trigger', 'until', 'if', 'repeat', 'await'].includes(kind) || text.length <= 30) return text;
  if (kind === 'trigger') text = text.replace(/ when /, '\n   when ');
  if (kind === 'await') return text.replace(/ within (?=\S+$)/, '\n   within ');
  text = text.replace(/^repeat (… )?until /, 'repeat $1until\n   ').replace(/ within (?=\S+$)/, '\nwithin ');
  // What stands in parentheses is one step to the right.
  let depth = 0;
  return text.replace(/[()]| (and|or|xor) /g, (all, word) => {
    if (word) return `\n${'   '.repeat(depth)}${word} `;
    depth += all === '(' ? 1 : -1;
    return all;
  });
};

/** Every box has the id "<where its script stands>:<line>", so that a step finds it. */
export function lay(charts, address, asksAt, opened) {
  const nodes = [], edges = [];
  const add = (id, kind, x, y, data) => {
    const rows = (data.says?.length ?? 0) + (data.more > 0 ? 1 : 0), lines = Math.max(1, (data.text ?? '').split('\n').length), height = (HeightOf[kind] ?? 42) + (lines - 1) * 18 + (rows ? rows * Say + 8 : 0), width = kind === 'dot' ? 8 : Width;
    nodes.push({ id, type: 'box', position: { x: x - width / 2, y }, width, height, data: { kind, ...data }, draggable: false, selectable: false, connectable: false });
    return y + height;
  };
  const join = (from, to, extra) => edges.push({ id: `${from.id}>${to}${extra?.back ? '<' : ''}`, source: from.id, target: to, type: 'way', data: { name: from.name, ...extra }, sourceHandle: extra?.out ?? 'bottom', targetHandle: extra?.in ?? 'top' });
  // The line that goes back to the top of a 'repeat' runs beside it, and has room on both sides, so that the box stays in the middle.
  const wide = boxes => Math.max(Width, ...boxes.map(b => b.ways.length ? b.ways.reduce((sum, w) => sum + wideOf(w) + Side, -Side) + (b.kind === 'repeat' ? Side * 2 : 0) : Width));
  const wideOf = way => way.boxes.length ? wide(way.boxes) : Empty;

  /** Puts one script at x (its left edge) and gives back how far it reaches. */
  function script(chart, where, x, y, name, open) {
    const file = chart.file, middle = x + Math.max(wide(chart.do), wide(chart.finally)) / 2;
    const awaited = new Map(), started = new Map();
    let ends = [], right = middle * 2 - x;
    // Where the script waits, everything stands that it waits for. Else a thing is asked once, where it counts first.
    const said = new Set();
    const saysOf = (id, kind, line) => {
      const waits = kind === 'trigger' || kind === 'until';
      const all = asksAt(chart.address, where, line).filter(q => waits || !said.has(q.text));
      all.forEach(q => said.add(q.text));
      const says = all.length > Most + 1 && !opened.has(id) ? all.slice(0, Most) : all;
      return { says, more: all.length - says.length };
    };
    const put = (id, kind, at, data) => {
      data.address = chart.address;
      if (kind !== 'end') Object.assign(data, saysOf(id, kind, data.line));
      const bottom = add(id, kind, data.x ?? middle, at, { file, where, ...data });
      ends.forEach(e => join(e, id));
      ends = [{ id }];
      return bottom + Gap;
    };
    const lines = (boxes, cx, at, section) => {
      boxes.forEach((box, i) => {
        const id = `${where}:${box.line}`;
        const seen = box.kind === 'task' ? started : awaited;
        if (box.inject && !seen.has(box.inject)) seen.set(box.inject, { id, y: at });
        at = put(id, box.kind, at, { x: cx, text: broken(box.kind, box.text), line: box.line, section: i === 0 ? section : undefined });
        if (!box.ways.length) return;
        const loops = box.kind === 'repeat';
        let left = cx - box.ways.reduce((sum, w) => sum + wideOf(w) + Side, -Side) / 2, lowest = at;
        const all = [], edge = left - Side / 2;
        for (const way of box.ways) {
          const wayMiddle = left + wideOf(way) / 2;
          ends = [{ id, name: way.name }];
          // Every way begins with a small turn, so that its name has a place.
          const turn = at + 10;
          add(`${id}~${way.name}`, 'dot', wayMiddle, turn, {});
          join(ends[0], `${id}~${way.name}`);
          ends = [{ id: `${id}~${way.name}` }];
          if (way.boxes.length) lowest = Math.max(lowest, lines(way.boxes, wayMiddle, turn + 8 + Gap / 2));
          else lowest = Math.max(lowest, turn + 8 + Gap);
          // The first way of a 'repeat' comes back to it, and only the other one leads on.
          if (loops && way === box.ways[0]) ends.forEach(e => join(e, id, { out: 'leftOut', in: 'left', loop: edge }));
          else all.push(...ends);
          left += wideOf(way) + Side;
        }
        ends = all;
        at = lowest;
      });
      return at;
    };

    const head = `${where}:head`, top = y;
    y = put(head, 'script', y, { text: name ? `${name}  (${chart.name})` : chart.name, line: chart.line });
    if (chart.trigger) y = put(`${where}:${chart.trigger.line}`, 'trigger', y, { text: broken('trigger', chart.trigger.text), line: chart.trigger.line });
    y = lines(chart.do, middle, y);
    y = lines(chart.finally, middle, y + (chart.finally.length ? 12 : 0), 'finally');
    y = lines(chart.ensure, middle, y + (chart.ensure.length ? 12 : 0), 'ensure');
    y = put(`${where}:end`, 'end', y, { text: '', line: chart.line });

    let below = top, bottom = y;
    const column = right + Side * 1.6;
    for (const beside of chart.beside) {
      const other = charts.get(beside.script);
      if (!other || open.includes(beside.script)) continue;
      const wait = awaited.get(beside.line), from = started.get(beside.line) ?? wait, inside = `${where}/${beside.line}`;
      const reach = script(other, inside, column, Math.max(below, from.y), beside.name, [...open, beside.script]);
      join({ id: from.id }, `${inside}:head`, { out: 'right', in: 'left', task: true });
      if (beside.task && wait) join({ id: `${inside}:end` }, wait.id, { out: 'leftOut', in: 'rightIn', task: true, back: true });
      below = reach.bottom + Gap;
      right = Math.max(right, reach.right);
      bottom = Math.max(bottom, reach.bottom);
    }
    return { right, bottom };
  }

  const size = script(charts.get(address), address, 0, 0, undefined, [address]);
  // A line begins with a dot and ends with the head of an arrow. They belong to the box, so where many come in there is one head. A turn has neither.
  const at = new Map(nodes.map(n => [n.id, n.data]));
  for (const edge of edges) {
    const [from, to] = [at.get(edge.source), at.get(edge.target)];
    if (from.kind !== 'dot') ((from.starts ??= {})[edge.sourceHandle] ??= []).push(edge);
    if (to.kind !== 'dot') { ((to.tips ??= {})[edge.targetHandle] ??= []).push(edge); edge.data.tip = true; }
  }
  return { nodes, edges, width: size.right, height: size.bottom };
}
