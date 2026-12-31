// Shows where every block begins and ends: a line in the colour of its word, from the word down to its 'end'. The block in which the cursor stands has a thicker line and a light ground.
const colours = { script: '#FF7B72', type: '#4EC9B0', trait: '#4EC9B0', repeat: '#FFB454', each: '#FFB454', if: '#569CD6', on: '#7EE0A1', measure: '#B8D7A3', fun: '#DCDCAA' }, other = '#D8A0DF';

/** Every block that has its 'end', from the outside to the inside. The end belongs to the nearest word above it that stands as far to the left. */
exports.blocksOf = function (text) {
  const open = [], found = [];
  let quoted = false;
  text.split(/\r?\n/).forEach((line, at) => {
    const began = quoted;
    // What stands in a comment or between quotes opens nothing and closes nothing.
    const bare = line.replace(/"|#.*/g, piece => { if (piece === '"') quoted = !quoted; return quoted ? '"' : ''; });
    if (began) return;
    const [, space, first, second] = /^( *)(?:secret +)?([a-z]+)(?: +([a-z]+))?/.exec(bare) ?? [];
    if (!first) return;
    if (first !== 'end') { open.push({ word: first, column: space.length, from: at }); return; }
    const mine = open.findLastIndex(o => o.word === second && o.column === space.length);
    if (mine < 0) return;
    found.push({ ...open[mine], to: at });
    open.length = mine;
  });
  return found.sort((a, b) => a.from - b.from || b.to - a.to);
};

exports.showBlocks = function (vscode, context) {
  // One kind of decoration for each picture that stands in front of a line. There are only as many as there are ways to lie in blocks.
  const lines = new Map(), grounds = new Map(), known = new WeakMap();
  const colour = block => colours[block.word] ?? other;
  const kindOf = (all, key, make) => { if (!all.has(key)) { const kind = vscode.window.createTextEditorDecorationType(make()); all.set(key, kind); context.subscriptions.push(kind); } return all.get(key); };
  const wants = document => vscode.workspace.getConfiguration('ayaz', document).get('blocks.show', true);

  function blocks(document) {
    const before = known.get(document);
    if (before?.version === document.version) return before.found;
    const found = exports.blocksOf(document.getText());
    known.set(document, { version: document.version, found });
    return found;
  }
  function draw(editor) {
    if (editor?.document.languageId !== 'ayaz') return;
    const all = wants(editor.document) ? blocks(editor.document) : [], cursor = editor.selection.active.line, mine = all.findLast(b => b.from <= cursor && cursor <= b.to);
    const drawn = new Map(), light = new Map();
    const put = (to, kind, range) => to.has(kind) ? to.get(kind).push(range) : to.set(kind, [range]);
    for (let at = 0; at < editor.document.lineCount; at++) {
      // Below its own word and above its 'end'; and where an 'else' stands, there is no room.
      const text = editor.document.lineAt(at).text, around = all.filter(b => b.from < at && at < b.to && !/\S/.test(text[b.column] ?? ''));
      if (!around.length) continue;
      const looks = around.map(b => `linear-gradient(${colour(b)}${b === mine ? '' : '70'},${colour(b)}${b === mine ? '' : '70'}) ${b.column + .4}ch 0/${b === mine ? 2 : 1}px 100% no-repeat`).join(',');
      const wide = Math.max(...around.map(b => b.column)) + 1;
      put(drawn, kindOf(lines, looks, () => ({ rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed, before: { contentText: '', textDecoration: `none; position: absolute; left: 0; top: 0; width: ${wide}ch; height: 100%; pointer-events: none; background: ${looks}` } })), new vscode.Range(at, 0, at, 0));
    }
    if (mine) put(light, kindOf(grounds, colour(mine), () => ({ isWholeLine: true, backgroundColor: `${colour(mine)}12`, overviewRulerColor: `${colour(mine)}80`, overviewRulerLane: vscode.OverviewRulerLane.Left })), new vscode.Range(mine.from, 0, mine.to, 0));
    for (const kind of lines.values()) editor.setDecorations(kind, drawn.get(kind) ?? []);
    for (const kind of grounds.values()) editor.setDecorations(kind, light.get(kind) ?? []);
  }
  const all = () => vscode.window.visibleTextEditors.forEach(draw);
  context.subscriptions.push(
    vscode.window.onDidChangeVisibleTextEditors(all),
    vscode.window.onDidChangeTextEditorSelection(change => draw(change.textEditor)),
    vscode.workspace.onDidChangeTextDocument(change => vscode.window.visibleTextEditors.filter(e => e.document === change.document).forEach(draw)),
    vscode.workspace.onDidChangeConfiguration(change => { if (change.affectsConfiguration('ayaz.blocks')) all(); }));
  all();
};
