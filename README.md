# Ayaz for VS Code

*Imagined by Alper Atay, coded with [Claude](https://claude.ai). Claude is an artificial intelligence and can make mistakes. So can we.*

> **Alpha**, as [the language itself](https://github.com/ayaz-lang/ayaz-script-language). Not for a real project yet.

> **Never written a script before?** Begin with [Ayaz IDE](https://github.com/ayaz-lang/ayaz-ide), also an alpha: one file for Windows, and nothing to install. The same folder opens here later, and nothing in it has to change.

```
code --install-extension ayaz-0.41.1.vsix
```

The language itself runs beside the editor (`ayaz lsp`), so what the editor says and what `ayaz check` says is the same. The command has to be on the computer:

```
cargo install --git https://github.com/ayaz-lang/ayaz-script-language ayaz-command
```

Without it there are only simple colours, and the extension says so. Behind `{}` at the bottom right stands which one answers.

- **Colours**: every name has the colour of what it is, also where it is used.
- **Foundation**: behind every `def` stands the lowest stone of a wall, because everything else stands on it.
- **Keystone**: behind every `trait` stands the stone at the top of an arch, where it is declared and where a type has it. Like the lightning it is only drawn.
- **Arch**: behind every `type`, where it is declared, stand the stones of that arch, bright, and the place of the keystone, dim: here a trait may sit.
- **Scroll**: behind every `script`, where it is written, stands the order of a sultan. It is read out, and others do the work.
- **How it went**: `flawless` is green with a tick, `flawed` amber with a broken tick, because something was not done, `failed` red with a cross, like the boxes in the drawing.
- **Lightning**: behind every event stands a small lightning, where it is declared and where it is listened for. It is only drawn, never written into the file.
- **Errors** while typing, and with Ctrl+. what helps: the missing `use`, the word that was meant.
- **F12** goes to where a name was declared, Shift+F12 shows where it is used, F2 gives it another name everywhere, Ctrl+T finds it in the project. The mouse over a name shows its whole address, its declaration and the comment above it.
- **Blocks**: every block has a line in the colour of its word, from the word down to its `end`. The block in which the cursor stands has a thicker line and a light ground. `ayaz.blocks.show` in the settings turns it off.
- **The picture beside the files** is the letter A. Whoever likes the little dog better takes `pamuk` for `ayaz.icon` in the settings; it is seen when VS Code is closed and opened again. After an update of the extension one has to do that once more.
- **Proposals** hold only what may stand there: in `work` what a thing does, in `trigger` what happens to it, between parentheses what fits. A name of another package brings its `use` along, and a block its `end`. Behind `use` they lead through the house: `@` shows the solutions, the second `@` the modules, and each dot what lies there.
- **F5**, or the triangle at the top right, plays the project of the open file; an empty line ends it. It works in the terminal and in the drawing too. When a `Cargo.toml` lies beside `src`, F5 starts that program in place of `ayaz run`; [evening](https://github.com/ayaz-lang/ayaz-script-language/tree/main/samples/evening) is one. When a folder `page` with an `index.html` lies there, it opens in the browser and does what the scripts say; [cezeri](https://github.com/ayaz-lang/ayaz-lang-project-cezeri) is one.
- **The drawing** opens beside the code with F5 and shows the script while it runs:

  | One sees | It means |
  |---|---|
  | a line from a dot to the head of an arrow | from here to there; green when it was gone |
  | a dot runs along an arrow | the work has just gone this way |
  | a box fills up | `wait`: when it is full, the time is over |
  | a box breathes, `2 >= 3` below it | `wait until`, and how it stands |
  | the way of an `on` turns green while its `await` still breathes | the work told of something and goes on |
  | a dashed arrow to the right | a script that is started here; a task runs at the same time |
  | green, amber, red | done, not done or not kept, failed; the reason stands below |

  **One plays in it, too.** Each box shows what its line listens for: ▶ for an event, a switch for yes or no, a field for a number. As long as nobody has said yes or no, there is no switch yet: "yes" and "no" stand there to choose from. So nothing has to be written in the terminal, though it still can be. An event can be said only while somebody listens for it.

  **An answer that the script cannot do without is asked for in red**, as a page asks for a password, and the ▶ above has a lock until it is written. A click on the lock goes to what is missing. Only what is needed for certain is red: not what stands inside an `if` or behind a wait, because nobody may ever come there, or it is told meanwhile. **The same with a switch that stands the wrong way:** a trigger such as `gate.entered and not gate.is_saved()` says at `gate.is_saved()` that it has to be off, or the event would pass by without a trace. The lock is one of the drawing alone. In the real program the event comes all the same, and the script fails and says which number was never told.

  **At the top stand two times.** Both begin with the shown script and stop at its end. Beside the page is its own time, which stands still while it is held. Beside the globe is the time of the world outside, where the host lives; nobody can hold that one. As long as nobody holds the script they are the same. Next to them are the buttons for the time:

  | Button | What it does |
  |---|---|
  | round arrow | plays it again as it began: with the numbers as they were written last, and with what woke the script. What was said on its way is up to you again. Held stays held. After the end the triangle does the same, and numbers can be changed before. F5 begins empty |
  | hold, and then go on | the time of the scripts stands still, also in the middle of a `wait` |
  | step | does one box, then everything stands still again; the box that comes next shines. A `wait` is over at once, and the time jumps. What stands in `finally` and `ensure` is done in one step, because nothing may come between |
  | end | stops everything, as an empty line does |

  Only the time of the scripts can stand still. Work of the host, a library or the network, has a clock of its own and goes on. What it tells meanwhile waits at the door until the scripts go on, or until a step lets it in, one at a time; nothing is lost. When a step needs work that is not done yet, it waits for it.

  A click on a box goes to its line. At the top one chooses the script; as long as nobody has, the drawing goes where the first thing happens. "Follow" goes along when the script leaves the picture, and rests when one moves the drawing by hand. What happens in one moment is shown one after the other, a quarter of a second each, so the drawing may be a little behind the terminal. The script itself is changed in its text alone.

The colours began with those of Visual Studio's dark theme. What opens and closes a declaration is red, and an address is amber: the solution bright, the module darker, its folders darkest. A `type` is green, a `trait` turquoise, and a thing with `def` has the orange of a brick still in the fire, because it is the foundation. An event is as yellow as its lightning, and nothing else is: parentheses are plain. A `const` is rose. What the language brings along, `Number`, `Time`, `Text`, `Bool` and `Any`, has the blue of `not` and `or`. The small pictures have the colour of their word. They touch only `.ayaz` files, and are hard to read on a light theme. Rules of your own under `editor.tokenColorCustomizations` take the place of all of them; then the extension asks whether to add its own to them.

## Build

```
npm install
npm run bundle
npx @vscode/vsce package
```

The drawing is made with [React Flow](https://reactflow.dev) (MIT). It gets what it shows from `ayaz run <folder> --draw <address>`: first every script as boxes, then each step and what every line listens for, one JSON in a line. Back come `{"say":"horse.is_thirsty()"}` and `{"stop":true}`. Another editor can do the same.

Any other editor that speaks the Language Server Protocol can start `ayaz lsp` too.

## The pictures

The small pictures behind the words belong to the language and not to this editor. They are drawn in [art](https://github.com/ayaz-lang/ayaz-script-language/tree/main/art) there, and the community decides which ones they are. Here lies a copy, in `icons/words`: when one of them changes, copy it here and build again.

## Build it

```
npm install
npm run bundle
npx @vscode/vsce package
```
