/**
 * Just enough of a terminal to replay what skycast writes and look at the
 * screen it leaves: cursor moves, erasing, colours and the alternate
 * screen, with xterm's rules. Anything it doesn't know is recorded in
 * `problems`, so a test notices codes it didn't expect.
 */

interface Style {
  fg: string;
  bg: string;
  bold: boolean;
  dim: boolean;
}

const plain = (): Style => ({ fg: '', bg: '', bold: false, dim: false });

/**
 * A control sequence: ESC [, an optional ?, parameters and a letter. Sticky,
 * so it matches where lastIndex points without copying the rest of a write.
 */
const CSI = new RegExp(
  `${String.fromCharCode(27)}\\[(\\??)([0-9;]*)([A-Za-z])`,
  'y'
);

export class VirtualTerminal {
  readonly cols: number;
  readonly rows: number;
  /** Things a real terminal would do differently, or codes not understood. */
  readonly problems: string[] = [];
  cursorVisible = true;
  alternate = false;
  /** Lines that scrolled off the top. */
  scrolled = 0;
  /** Characters written into the last column. */
  lastColumnWrites = 0;
  private main: string[][];
  private screen: string[][];
  private y = 0;
  private x = 0;
  private wrapPending = false;
  private style = plain();

  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    this.main = this.blankScreen();
    this.screen = this.main;
  }

  private blank(): string {
    // Erased cells take the current background (BCE); a space shows only that.
    return ` |${this.style.bg}`;
  }

  private blankScreen(): string[][] {
    return Array.from({ length: this.rows }, () =>
      Array<string>(this.cols).fill(` |`)
    );
  }

  private lineFeed(): void {
    if (this.y < this.rows - 1) this.y++;
    else {
      this.screen.shift();
      this.screen.push(Array<string>(this.cols).fill(this.blank()));
      this.scrolled++;
    }
  }

  private put(ch: string): void {
    if (this.wrapPending) {
      this.problems.push(`wrapped at row ${this.y + 1}`);
      this.wrapPending = false;
      this.x = 0;
      this.lineFeed();
    }
    const s = this.style;
    const row = this.screen[this.y];
    if (row)
      row[this.x] =
        ch === ' '
          ? this.blank()
          : `${ch}|${s.bg}|${s.fg}|${s.bold ? 'b' : ''}${s.dim ? 'd' : ''}`;
    if (this.x === this.cols - 1) {
      this.lastColumnWrites++;
      this.wrapPending = true;
    } else this.x++;
  }

  private sgr(params: number[]): void {
    for (let k = 0; k < params.length; k++) {
      const v = params[k] ?? 0;
      if (v === 0) this.style = plain();
      else if (v === 1) this.style.bold = true;
      else if (v === 2) this.style.dim = true;
      else if (v === 22) this.style.bold = this.style.dim = false;
      else if (v === 39) this.style.fg = '';
      else if (v === 49) this.style.bg = '';
      else if ((v === 38 || v === 48) && params[k + 1] === 2) {
        const colour = params.slice(k + 2, k + 5).join(',');
        if (v === 38) this.style.fg = colour;
        else this.style.bg = colour;
        k += 4;
      } else if ((v === 38 || v === 48) && params[k + 1] === 5) {
        const colour = `#${params[k + 2] ?? 0}`;
        if (v === 38) this.style.fg = colour;
        else this.style.bg = colour;
        k += 2;
      } else if ((v >= 30 && v <= 37) || (v >= 90 && v <= 97))
        this.style.fg = `c${v}`;
      else if ((v >= 40 && v <= 47) || (v >= 100 && v <= 107))
        this.style.bg = `c${v}`;
      else this.problems.push(`unknown SGR ${v}`);
    }
  }

  private mode(params: number[], on: boolean): void {
    for (const p of params) {
      if (p === 25) this.cursorVisible = on;
      else if (p === 1049) {
        if (on === this.alternate) continue;
        this.alternate = on;
        this.screen = on ? this.blankScreen() : this.main;
        if (!on) this.wrapPending = false;
      } else if (p !== 2026) this.problems.push(`unknown mode ${p}`);
    }
  }

  write(data: string): void {
    for (let i = 0; i < data.length;) {
      CSI.lastIndex = i;
      const esc = CSI.exec(data);
      if (esc) {
        i += esc[0].length;
        const [, priv, raw = '', cmd] = esc;
        const params = raw.split(';').map(v => (v === '' ? 0 : Number(v)));
        const n = Math.max(1, params[0] ?? 0);
        if (priv) {
          if (cmd === 'h' || cmd === 'l') this.mode(params, cmd === 'h');
          else this.problems.push(`unknown private ${esc[0]}`);
          continue;
        }
        switch (cmd) {
          case 'A':
            this.y = Math.max(0, this.y - n);
            break;
          case 'B':
            this.y = Math.min(this.rows - 1, this.y + n);
            break;
          case 'C':
            this.x = Math.min(this.cols - 1, this.x + n);
            break;
          case 'D':
            this.x = Math.max(0, this.x - n);
            break;
          case 'G':
            this.x = Math.min(this.cols - 1, n - 1);
            break;
          case 'H':
            this.y = Math.min(this.rows - 1, Math.max(1, params[0] ?? 1) - 1);
            this.x = Math.min(this.cols - 1, Math.max(1, params[1] ?? 1) - 1);
            break;
          case 'J': {
            const all = params[0] === 2;
            const row = this.screen[this.y];
            if (!all && row)
              for (let x = this.x; x < this.cols; x++) row[x] = this.blank();
            for (let y = all ? 0 : this.y + 1; y < this.rows; y++)
              this.screen[y]?.fill(this.blank());
            break;
          }
          case 'K': {
            const row = this.screen[this.y];
            const from = params[0] === 2 ? 0 : this.x;
            if (row)
              for (let x = from; x < this.cols; x++) row[x] = this.blank();
            break;
          }
          case 'm':
            this.sgr(params);
            continue;
          case undefined:
          default:
            this.problems.push(`unknown escape ${JSON.stringify(esc[0])}`);
        }
        this.wrapPending = false;
        continue;
      }
      const ch = String.fromCodePoint(data.codePointAt(i) ?? 32);
      i += ch.length;
      if (ch === '\r') {
        this.x = 0;
        this.wrapPending = false;
      } else if (ch === '\n') {
        // A terminal's line discipline turns \n into \r\n (onlcr).
        this.x = 0;
        this.wrapPending = false;
        this.lineFeed();
      } else if (ch === '\u001b') this.problems.push('stray escape');
      else this.put(ch);
    }
  }

  /** The characters on screen, one string per row. */
  text(): string[] {
    return this.screen.map(row => row.map(cell => cell[0] ?? ' ').join(''));
  }

  /** Every cell's character and colours, one string per row: for comparing. */
  dump(): string[] {
    return this.screen.map(row => row.join('\u0000'));
  }

  /** Where the cursor is, from 0. */
  cursor(): { row: number; col: number } {
    return { row: this.y, col: this.x };
  }
}
