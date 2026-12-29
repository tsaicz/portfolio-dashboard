import { readFileSync } from 'node:fs';
import { CSV_FILES, EXTRA_FILES, readDataset, readExtras } from '../js/model.js';
import { evaluatePortfolio } from '../js/rules.js';
import { parseDate } from '../js/dates.js';
import { DEMO_BASE_DATE } from '../js/config.js';

const readAll = (files) =>
  Object.fromEntries(
    Object.entries(files).map(([key, file]) => [
      key,
      readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'),
    ]),
  );

export const today = parseDate(DEMO_BASE_DATE);
export const data = readDataset(readAll(CSV_FILES));
export const extras = readExtras(readAll(EXTRA_FILES));
export const projects = evaluatePortfolio(data, today);
