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
    values: Object.fromEntries(columns.map((c, i) => [c, (values[i] ?? '').trim()])),
  }));
  return { columns, rows };
}
