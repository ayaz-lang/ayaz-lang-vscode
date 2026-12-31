// The picture beside every .ayaz file: the letter A, or Pamuk for whoever wants him.
// VS Code reads it from the files of the extension and has no setting for it, so the chosen picture is laid into its place.
// The editor keeps the old one in mind as long as it is open, also over a reload; so it is seen when VS Code is opened again.
const vscode = require('vscode'), fs = require('fs'), path = require('path');

/** Lays the chosen picture into its place. True when it was another one before. */
const lay = (folder, chosen) => {
  let isNew = false;
  for (const ground of ['light', 'dark']) {
    const wanted = fs.readFileSync(path.join(folder, chosen === 'pamuk' ? 'pamuk.svg' : `letter-${ground}.svg`)), place = path.join(folder, `file-${ground}.svg`);
    if (fs.readFileSync(place).equals(wanted)) continue;
    fs.writeFileSync(place, wanted);
    isNew = true;
  }
  return isNew;
};

exports.lay = lay;
exports.start = context => {
  const look = () => {
    try { if (!lay(path.join(context.extensionPath, 'icons'), vscode.workspace.getConfiguration('ayaz').get('icon', 'letter'))) return; }
    catch (error) { vscode.window.showWarningMessage(`Ayaz: the picture beside the files stays as it is, because its file cannot be written. ${error.message}`); return; }
    vscode.window.showInformationMessage('Ayaz: close VS Code and open it again to see the new picture beside your files.');
  };
  context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(change => { if (change.affectsConfiguration('ayaz.icon')) look(); }));
  look();
};
