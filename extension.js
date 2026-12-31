// The colours of names, the mistakes, F12 and the proposals come from the language itself: 'ayaz lsp' runs beside the editor. F5 plays the project of the open file, and draws it while it runs.
const { execFileSync } = require('child_process');
const { randomBytes } = require('crypto');
const fs = require('fs'), net = require('net'), os = require('os'), path = require('path'), vscode = require('vscode');
const { LanguageClient } = require('vscode-languageclient/node');
const { showBlocks } = require('./blocks.js');
const icon = require('./icon.js');

const missing = 'The command ayaz is not on this computer, or it is an old one. In the folder of the repository: cargo install --path rust/ayaz-command';
let client, running, drawing, here, turn = 0, last, event, held = false;

/**
 * The command 'ayaz', when 'cargo install' has put it on this computer.
 * An older one may lie there that cannot do it yet, so it is asked: 'can' is what has to stand in its help.
 */
function engine(can) {
  const name = process.platform === 'win32' ? 'ayaz.exe' : 'ayaz';
  const home = path.join(process.env.CARGO_HOME ?? path.join(os.homedir(), '.cargo'), 'bin', name);
  for (const command of [home, name])
    try { if (execFileSync(command, ['help'], { encoding: 'utf8', timeout: 3000, windowsHide: true }).includes(can)) return command; }
    catch { /* It is not there. */ }
}

/** The tool that builds a program in Rust, or nothing. */
function cargo() {
  const name = process.platform === 'win32' ? 'cargo.exe' : 'cargo';
  for (const command of [path.join(process.env.CARGO_HOME ?? path.join(os.homedir(), '.cargo'), 'bin', name), name])
    try { execFileSync(command, ['--version'], { timeout: 5000, windowsHide: true }); return command; }
    catch { /* It is not there. */ }
}

/** Behind the two brackets at the bottom right stands who answers. */
function tellEngine(context, info) {
  const item = vscode.languages.createLanguageStatusItem('ayaz.engine', { language: 'ayaz' });
  item.name = 'Ayaz';
  item.text = info?.version ? `Ayaz ${info.version}` : 'Ayaz: only colours';
  if (!info) Object.assign(item, { detail: missing, severity: vscode.LanguageStatusSeverity.Warning });
  context.subscriptions.push(item);
}

/** The folder "src" that lies around a file, or nothing. */
function sourceOf(file) {
  for (let here = path.dirname(file); here !== path.dirname(here); here = path.dirname(here))
    if (path.basename(here) === 'src') return here;
}

/** The page beside the code. It is opened once, and shows whatever is played next. */
function page() {
  if (drawing) return drawing;
  const out = vscode.Uri.file(path.join(here, 'out'));
  const panel = vscode.window.createWebviewPanel('ayaz.drawing', 'Ayaz', { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
    { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [out] });
  const at = name => panel.webview.asWebviewUri(vscode.Uri.joinPath(out, name));
  panel.webview.html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${panel.webview.cspSource}; style-src ${panel.webview.cspSource} 'unsafe-inline'">
<link rel="stylesheet" href="${at('view.css')}"></head><body><div id="root"></div><script src="${at('view.js')}"></script></body></html>`;
  // What comes before the page is there waits for it.
  let early = [];
  const mine = drawing = { source: '', tell: message => early ? early.push(message) : panel.webview.postMessage(message) };
  panel.webview.onDidReceiveMessage(async message => {
    if (message.ready) { const all = early ?? []; early = undefined; all.forEach(mine.tell); return; }
    // What the game would say, said by hand.
    if (message.again) { run(true); return; }
    // How the time stands stays as it was chosen, also when it is played again.
    if (message.hold !== undefined) held = message.hold;
    if (message.step) held = true;
    if (!message.file) { mine.answer?.(message); return; }
    const place = new vscode.Position(message.line - 1, 0), uri = vscode.Uri.file(path.join(mine.source, message.file));
    // Where the file is open already, there it is shown.
    const open = vscode.window.visibleTextEditors.find(e => e.document.uri.fsPath === uri.fsPath);
    await vscode.window.showTextDocument(uri, { viewColumn: open?.viewColumn ?? vscode.ViewColumn.One, selection: new vscode.Range(place, place) });
  });
  panel.onDidDispose(() => { mine.answer?.({ hold: held = false }); if (drawing === mine) drawing = undefined; });
  return drawing;
}

/**
 * Listens for what 'ayaz run --draw' tells, one JSON in a line, and hands it to the page. Gives back where to call.
 * It is a door of this computer alone, and any program here could knock there; so whoever calls first says a word that only the two of us know.
 */
async function listen(file, line, again) {
  // What is played now; what is left of the one before says nothing any more.
  const now = ++turn;
  const key = randomBytes(16).toString('hex');
  const hears = net.createServer(socket => {
    let rest = '', isKnown = false;
    socket.setEncoding('utf8');
    socket.on('data', text => {
      if (now !== turn) return;
      const lines = (rest + text).split('\n');
      rest = lines.pop();
      if (!isKnown && lines.length) {
        // Whoever does not know the word is sent away, and the right one may still come.
        if (lines.shift() !== JSON.stringify({ key })) { socket.destroy(); return; }
        isKnown = true;
        hears.close();
      }
      // Nobody is let to talk for ever before he has said it.
      if (!isKnown) { if (rest.length > 1000) socket.destroy(); return; }
      const messages = lines.map(l => JSON.parse(l));
      for (const message of messages) if (message.charts) {
        page().source = message.source;
        page().answer = answer => { if (now === turn && socket.writable) socket.write(JSON.stringify(answer) + '\n'); };
        // It waits for this before it begins.
        page().answer({ hold: held });
        message.again = again;
        message.at = { file: path.relative(message.source, file).split(path.sep).join('/'), line };
      }
      if (messages.length) drawing?.tell(messages);
    });
    socket.on('error', () => {});
    socket.on('close', () => { if (isKnown && now === turn) drawing?.tell({ over: true }); });
  });
  await new Promise((good, bad) => { hears.once('error', bad).listen(0, '127.0.0.1', good); });
  // Nobody may ever call, for instance because a script has a mistake.
  setTimeout(() => hears.close(), 300_000).unref();
  return `127.0.0.1:${hears.address().port}/${key}`;
}

async function run(again) {
  // From the drawing it plays again what was played before.
  const editor = again === true && last || vscode.window.activeTextEditor || last, document = editor?.document;
  if (document?.languageId !== 'ayaz') return;
  if (document.isUntitled) { vscode.window.showWarningMessage('Save the file first, inside a folder src.'); return; }
  last = editor;
  await vscode.workspace.saveAll(false);
  const src = sourceOf(document.uri.fsPath);
  if (!src) { vscode.window.showWarningMessage('This file lies in no folder src, so it belongs to no project.'); return; }
  const project = path.dirname(src);
  running?.terminate();
  // A project with a program of its own beside src is played by that one: there the functions really do something, and take their time.
  const host = fs.existsSync(path.join(project, 'Cargo.toml'));
  // Without one, a folder 'page' is given to the browser, and the page does what the scripts say.
  const stands = !host && fs.existsSync(path.join(project, 'page', 'index.html'));
  const command = host ? cargo() : engine(stands ? 'ayaz serve' : '--draw');
  if (!command) {
    vscode.window.showErrorMessage(host ? 'This project has a program in Rust. Rust itself is missing on this computer: https://rust-lang.org/tools/install' : missing);
    return;
  }
  const to = await listen(document.uri.fsPath, editor.selection.active.line + 1, again === true);
  const says = host ? ['run', '--manifest-path', path.join(project, 'Cargo.toml'), '--', '--draw', to] : [stands ? 'serve' : 'run', project, '--draw', to];
  const play = new vscode.ProcessExecution(command, says, { cwd: project });
  const task = new vscode.Task({ type: 'ayaz', project }, vscode.TaskScope.Workspace, path.basename(project), 'ayaz', play);
  task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, focus: true, clear: true, panel: vscode.TaskPanelKind.Dedicated };
  running = await vscode.tasks.executeTask(task);
}

// The rules of 0.3.0 and 0.3.1.
const past = new Set([
  "comment.line.note.ayaz #57A64A",
  "constant.language.ayaz keyword.operator.expression.ayaz #569CD6",
  "constant.numeric.ayaz constant.numeric.unit.ayaz #B5CEA8",
  "entity.name.function.ayaz entity.name.function.script.ayaz support.function.ayaz #DCDCAA",
  "entity.name.function.event.ayaz #E5A03C",
  "entity.name.type.ayaz entity.name.namespace.ayaz entity.name.namespace.solution.ayaz entity.name.type.trait.ayaz #4EC9B0",
  "keyword.control.ayaz #D8A0DF",
  "storage.type.ayaz storage.type.event.ayaz #FF7B72",
  "storage.type.ayaz storage.type.event.ayaz constant.language.ayaz keyword.operator.expression.ayaz #569CD6",
  "string.quoted.double.ayaz #D69D85",
  "variable.other.ayaz keyword.operator.ayaz #DCDCDC",
  "variable.other.inject.ayaz #9CDCFE",
  "variable.other.measure.ayaz #B8D7A3",
  "variable.other.thing.ayaz variable.other.constant.ayaz #4FC1FF",
  "variable.parameter.ayaz #9CDCFE"
]);

/**
 * Small pictures behind some words: a lightning behind every event, which is only heard of, a keystone behind every trait, which sits in a type as the stone at the top holds an arch, the arch itself behind every type, with the place of that stone still dim,
 * and a foundation behind every thing where it is defined, because everything else stands on it. Behind every script, where it is written, stands a scroll: an order that is read out, and others do the work.
 * Behind how it went stands a tick, a broken tick or a cross, so that it is not the colour alone that tells.
 * They are drawn beside the code and never stand in the file.
 */
/** The colour that a kind of word has now, so that its picture has the same, also when somebody chose his own. A rule with the name Ayaz in his settings was put there by an earlier version, so it does not count. */
const colourOf = scope => vscode.workspace.getConfiguration('editor').get('tokenColorCustomizations')?.textMateRules?.findLast(rule => rule.name !== 'Ayaz' && [rule.scope].flat().includes(scope) && rule.settings?.foreground)?.settings.foreground
  ?? require('./package.json').contributes.configurationDefaults['editor.tokenColorCustomizations'].textMateRules.find(rule => [rule.scope].flat().includes(scope)).settings.foreground;
/** A picture out of `icons/words`. They come from `art/icons` in the repository of the language, where the community draws them. Each has one colour, and here it gets the one of its word. */
const picture = (scope, drawn, width, height) => vscode.window.createTextEditorDecorationType({
  rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
  // The size follows the letters, also when somebody zooms.
  after: { contentText: '', textDecoration: `none; display: inline-block; width: ${width}em; height: ${height}em; margin-left: .3em; vertical-align: -.08em; background: url("data:image/svg+xml,${encodeURIComponent(drawn.trim().replace(/#[0-9a-f]{6}/gi, colourOf(scope)))}") center / contain no-repeat` }
});
const lightning = picture('entity.name.function.event.ayaz', require('./icons/words/event.svg'), .55, .85);
const keystone = picture('entity.name.type.trait.ayaz', require('./icons/words/trait.svg'), 1.33, .9);
const arch = picture('entity.name.type.ayaz', require('./icons/words/type.svg'), 1.33, .9);
const scroll = picture('entity.name.function.script.ayaz', require('./icons/words/script.svg'), .8, .9);
const foundation = picture('variable.other.thing.ayaz', require('./icons/words/def.svg'), 1.15, .9);
const sign = (result, drawn) => picture(`constant.language.${result}.ayaz`, drawn, .85, .85);
const signs = { flawless: sign('flawless', require('./icons/words/flawless.svg')), flawed: sign('flawed', require('./icons/words/flawed.svg')), failed: sign('failed', require('./icons/words/failed.svg')) };
const places = new Map();

/** Where the events stand is known from the colours: five numbers for a word, the first two counted from the word before. A trait stands behind its own word, where it is declared and where a type has it. */
function draw(document, data) {
  const [events, traits, things, types, scripts] = [[], [], [], [], []];
  for (let i = 0, line = 0, column = 0; i < data.length; i += 5) {
    column = data[i] ? data[i + 1] : column + data[i + 1];
    line += data[i];
    if (data[i + 3] === event) events.push(new vscode.Range(line, column, line, column + data[i + 2]));
  }
  for (let line = 0; line < document.lineCount; line++) {
    const text = document.lineAt(line).text, found = /^(?:secret\s+|\s*)(trait|type|script)\s+[\p{L}\p{M}_]+/u.exec(text) ?? /^(?:secret\s+)?(def)\s+[\p{L}\p{M}_]+\s+[\p{L}\p{M}_]+/u.exec(text);
    if (found) ({ def: things, type: types, script: scripts, trait: traits })[found[1]].push(new vscode.Range(line, found[0].length, line, found[0].length));
  }
  // How it went is a word of the language, so it is found in the text itself, but not in a comment or between quotes.
  const results = { flawless: [], flawed: [], failed: [] };
  for (const { 0: word, 1: result, index } of document.getText().matchAll(/#.*|"(?:[^"]|"")*"|\b(flawless|flawed|failed)\b/g))
    if (result) results[result].push(new vscode.Range(document.positionAt(index), document.positionAt(index + word.length)));
  places.set(document.uri.toString(), [events, traits, things, types, results, scripts]);
  show(vscode.window.visibleTextEditors.filter(e => e.document === document));
}

const show = editors => editors.forEach(e => {
  const found = places.get(e.document.uri.toString());
  if (!found) return;
  e.setDecorations(lightning, found[0]);
  e.setDecorations(keystone, found[1]);
  e.setDecorations(foundation, found[2]);
  e.setDecorations(arch, found[3]);
  e.setDecorations(scroll, found[5]);
  for (const result in signs) e.setDecorations(signs[result], found[4][result]);
});

/** Colours in somebody's own settings take the place of all that an extension brings. Then they are put together, when he wants it. */
async function colours(context) {
  const settings = vscode.workspace.getConfiguration('editor'), name = 'tokenColorCustomizations';
  const { defaultValue, globalValue, workspaceValue } = settings.inspect(name) ?? {};
  const own = workspaceValue?.textMateRules ? workspaceValue : globalValue;
  const target = own === workspaceValue ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global;
  const ours = defaultValue?.textMateRules ?? [];
  // What this extension once put there follows the extension: it has the name Ayaz, or is one of the rules from before they had a name. Everything else is his.
  // Those of a result had no name up to 0.28.1, and came again with every start.
  const said = rule => [rule.scope].flat().join(' ') + ' ' + rule.settings?.foreground;
  const known = new Set(ours.map(said));
  const once = rule => rule.name === 'Ayaz' || known.has(said(rule)) || past.has(said(rule));
  if (own?.textMateRules?.some(once)) {
    const rules = [...ours, ...own.textMateRules.filter(rule => !once(rule))];
    if (JSON.stringify(rules) !== JSON.stringify(own.textMateRules)) await settings.update(name, { ...own, textMateRules: rules }, target);
    return;
  }
  const has = rules => rules?.some(rule => [rule.scope].flat().includes('variable.other.measure.ayaz'));
  if (!own?.textMateRules || has(own.textMateRules) || !has(defaultValue?.textMateRules) || context.globalState.get('colours')) return;
  const yes = 'Add them', no = 'Never';
  const answer = await vscode.window.showInformationMessage("Your settings have colours of their own, and so the colours of Ayaz do not show. Add them to your settings? Yours stay, and win.", yes, no);
  if (answer === no) await context.globalState.update('colours', 'never');
  if (answer === yes)
    await settings.update(name, { ...own, textMateRules: [...ours, ...own.textMateRules] }, target);
}

exports.activate = async context => {
  here = context.extensionPath;
  context.subscriptions.push(
    lightning, keystone, foundation, arch, scroll, ...Object.values(signs),
    vscode.window.onDidChangeVisibleTextEditors(show),
    vscode.workspace.onDidCloseTextDocument(document => places.delete(document.uri.toString())),
    vscode.commands.registerCommand('ayaz.run', run),
    vscode.tasks.onDidEndTask(end => { if (end.execution === running) running = undefined; }));
  colours(context);
  showBlocks(vscode, context);
  icon.start(context);
  const files = vscode.workspace.createFileSystemWatcher('**/*.ayaz');
  context.subscriptions.push(files);
  const options = { documentSelector: [{ language: 'ayaz', scheme: 'file' }], synchronize: { fileEvents: files }, middleware: {
      async provideDocumentSemanticTokens(document, token, next) {
        const colours = await next(document, token);
        event ??= client.initializeResult.capabilities.semanticTokensProvider.legend.tokenTypes.indexOf('event');
        if (colours && !token.isCancellationRequested) draw(document, colours.data);
        return colours;
      } } };
  const command = engine('ayaz lsp');
  try {
    if (!command) throw new Error(missing);
    client = new LanguageClient('ayaz', 'Ayaz', { command, args: ['lsp'] }, options);
    await client.start();
    tellEngine(context, client.initializeResult?.serverInfo);
  } catch (error) {
    // Without it there are the simple colours, and nothing else.
    tellEngine(context);
    vscode.window.showErrorMessage(`Ayaz: only colours. ${error.message ?? error}`);
  }
};

exports.deactivate = () => client?.stop();
