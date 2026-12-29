// 把 CSV 文字轉成列。每列附上 line（在檔案中的行號），方便指出錯誤位置。
export function parseCsv(text) {
  const src = text.replace(/^\uFEFF/, '');
  const records = [];
  let cells = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let startLine = 1;

  const endRecord = () => {
    cells.push(cell);
    if (cells.some((c) => c.trim() !== '')) records.push({ line: startLine, cells });
    cells = [];
    cell = '';
  };

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\n') line++;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === ',') {
      cells.push(cell);
      cell = '';
    } else if (ch === '\n') {
      endRecord();
      startLine = line;
    } else if (ch !== '\r') cell += ch;
  }
  endRecord();

  const [header, ...body] = records;
  const columns = header ? header.cells.map((c) => c.trim()) : [];
  const rows = body.map(({ line: at, cells: values }) => ({
    line: at,
    values: Object.fromEntries(columns.map((c, i) => [c, unguard((values[i] ?? '').trim())])),
  }));
  // 內容比欄位多的列，通常是文字裡的逗號沒有加引號
  const overflow = body
    .filter((r) => r.cells.slice(columns.length).some((c) => c.trim() !== ''))
    .map((r) => r.line);
  return { columns, rows, overflow };
}

// 試算表會把 =、+、-、@ 開頭的文字當成公式執行，匯出時前面加上單引號；讀取時再拿掉
const guard = (text) => (/^[=+\-@\t]/.test(text) ? `'${text}` : text);
const unguard = (text) => (/^'[=+\-@\t]/.test(text) ? text.slice(1) : text);

// rows 是二維陣列。數字原樣輸出，null 是空白。開頭標記讓 Excel 能正確顯示中文
export function toCsv(columns, rows) {
  const cell = (value) => {
    if (value === null || value === undefined) return '';
    const text = typeof value === 'number' ? String(value) : guard(String(value));
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return `\uFEFF${[columns, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
