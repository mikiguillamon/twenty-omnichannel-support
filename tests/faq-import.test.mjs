import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { readDelimited, readFaqFile, readXlsx } from '../src/lib/faq-files.ts';
import { guessColumns, importFaqRows, planFaqImport } from '../src/lib/faq-import.ts';
import { unansweredFaqs } from '../src/lib/faq-manager.ts';

const defaults = { language: 'ES', categories: 'General', scopes: 'GENERAL', publish: false };
const sample =
  '\uFEFFPregunta;Respuesta;Categorías;Alcances;Idioma;Variantes;Etiquetas;URL\r\n' +
  '"¿Cuándo?";"Hoy; mañana\r\ny el lunes";Envíos|Pedidos;general, Verano 26;Español;Fecha;Web|Tienda;https://example.org\r\n' +
  '¿Dónde?;  ;envios;General;ca-ES;;;;\r\n' +
  '¿cuando?;Otra;;Verano 26|GENERAL;es;;;;\r\n' +
  ';Sin pregunta;;;;;;;\r\n';
function plans(options = defaults, existing = []) {
  const [header, ...rows] = readDelimited(sample).rows;
  return planFaqImport(rows, guessColumns(header.cells), options, existing, []);
}

test('Excel CSV recognizes BOM, multiline values, mappings, duplicates and unanswered rows', async () => {
  const [draft, pending, duplicate, missing] = plans();
  assert.equal(draft.status, 'DRAFT');
  assert.equal(draft.payload.answer, 'Hoy; mañana\r\ny el lunes');
  assert.deepEqual(draft.payload.scopeTags, ['GENERAL', 'VERANO_26']);
  assert.deepEqual(draft.payload.customTags, ['Web', 'Tienda']);
  assert.deepEqual(draft.categories, ['Envíos', 'Pedidos']);
  assert.equal(draft.payload.sourceUrl, 'https://example.org');
  assert.equal(pending.payload.language, 'CA');
  assert.equal(pending.payload.status, 'UNANSWERED');
  assert.equal(pending.payload.preguntado, 1);
  assert.equal(duplicate.status, 'DUPLICATE');
  assert.equal(missing.error, 'IMPORT_QUESTION');
  const publish = plans({ ...defaults, publish: true }, [pending.payload]);
  assert.ok(publish[0].payload.publishedAt);
  assert.equal(publish[1].status, 'DUPLICATE');
  assert.equal(plans({ ...defaults, publish: true })[1].status, 'UNANSWERED');
});

test('pasted tables map custom columns, reject invalid inputs and support files of questions alone', async () => {
  const [header, ...rows] = readDelimited(
    'Títol\tIdioma\tAbast\nHoraris\tCA\tCampus estiu\nBad\tFR\tX\nBad2\tEN\t!!!',
  ).rows;
  const result = planFaqImport(rows, { ...guessColumns(header.cells), question: 0 }, defaults, [], []);
  assert.deepEqual(
    result.map((r) => r.error),
    [undefined, 'IMPORT_LANGUAGE', 'IMPORT_SCOPES'],
  );
  assert.equal(result[0].payload.status, 'UNANSWERED');
  assert.deepEqual(result[0].payload.scopeTags, ['CAMPUS_ESTIU']);
  assert.deepEqual(result[0].categories, ['General']);
  const [sheet] = await readFaqFile(new File(['Question\nOne\nTwo'], 'questions.csv'));
  assert.equal(sheet.rows.length, 3);
  assert.throws(() => readDelimited('a\tb\n"unclosed', '\t'), /INVALID_IMPORT_FILE/);
  await assert.rejects(readFaqFile(new File(['abc'], 'input.xls')), /INVALID_IMPORT_FILE/);
  assert.throws(() => readDelimited('a,b\n'.repeat(1002)), /LIMIT/);
});

function workbook(cell = '') {
  return zipSync({
    'xl/workbook.xml': strToU8(
      '<workbook><sheets><sheet name="Inicio" r:id="r1"/><sheet name="FAQ" r:id="r2"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<Relationships><Relationship Id="r1" Target="/xl/worksheets/sheet1.xml"/><Relationship Id="r2" Target="worksheets/sheet2.xml"/></Relationships>',
    ),
    'xl/sharedStrings.xml': strToU8('<sst><si><r><t>¿Qué </t></r><r><t>día?</t></r></si></sst>'),
    'xl/worksheets/sheet1.xml': strToU8('<worksheet/>'),
    'xl/worksheets/sheet2.xml': strToU8(
      '<worksheet><sheetData><row r="7"><c r="A7" t="s"><v>0</v></c><c r="C7" t="inlineStr"><is><t>Jueves &amp; viernes</t></is></c>' +
        cell +
        '</row></sheetData></worksheet>',
    ),
  });
}

test('xlsx reads actual sheet order, rich text, sparse cells and cached values without evaluating formulas', async () => {
  const sheets = await readFaqFile(new File([workbook('<c r="D7"><f>2+3</f><v>5</v></c>')], 'faq.xlsx'));
  assert.deepEqual(
    sheets.map((s) => s.name),
    ['Inicio', 'FAQ'],
  );
  assert.deepEqual(sheets[1].rows, [{ number: 7, cells: ['¿Qué día?', '', 'Jueves & viernes', '5'] }]);
  assert.throws(() => readXlsx(workbook('<c r="D7"><f>2+3</f></c>')), /IMPORT_FORMULA/);
  assert.throws(() => readXlsx(workbook('<c r="XY7"><v>1</v></c>')), /IMPORT_LIMIT/);
});

test('import creates each category once, skips invalid rows, counts confirmed writes and can stop', async () => {
  const categories = [],
    faqs = [];
  const api = {
    post: async (url, data) => {
      if (url.endsWith('supportCategories')) {
        categories.push(data.name);
        return { data: { createSupportCategory: { id: data.code } } };
      }
      faqs.push(data);
      return { data: { createSupportFaq: { id: 'faq' + faqs.length } } };
    },
  };
  const saved = [];
  await importFaqRows(
    api,
    plans(),
    [],
    (plan, row) => saved.push(row),
    () => false,
  );
  assert.deepEqual(categories, ['Envíos', 'Pedidos']);
  assert.equal(faqs.length, 2);
  assert.deepEqual(faqs[0].additionalCategoryIds, ['PEDIDOS']);
  assert.equal(faqs[1].categoryId, 'ENVIOS');
  assert.deepEqual(unansweredFaqs(saved, 'recent'), [saved[1]]);
  await importFaqRows(
    api,
    plans(),
    [],
    () => {},
    () => faqs.length > 2,
  );
  assert.equal(faqs.length, 3);
  await assert.rejects(
    importFaqRows(
      { post: async () => ({}) },
      [{ payload: {}, categories: [] }],
      [],
      () => assert.fail(),
      () => false,
    ),
    /FAQ_NOT_FOUND/,
  );
});
