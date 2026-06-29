export type Lang = "en" | "uk";

interface Txt {
  l: string;
  t: string;
}

export interface Strings {
  rows: string;
  cells: string;
  ms: string;
  language: string;
  formulaPlaceholder: string;
  nameBox: string;
  formulaBar: string;
  tabs: { Home: string; Insert: string; Data: string; View: string };
  groups: {
    clipboard: string;
    font: string;
    alignment: string;
    number: string;
    styles: string;
    cells: string;
    editing: string;
    charts: string;
    sort: string;
    dataTools: string;
    show: string;
    window: string;
    comments: string;
  };
  tool: {
    copyFmt: Txt;
    applyFmt: Txt;
    values: Txt;
    clrFmt: Txt;
    bold: Txt;
    italic: Txt;
    underline: Txt;
    fill: Txt;
    borders: Txt;
    noBorder: Txt;
    wrap: Txt;
    merge: Txt;
    unmerge: Txt;
    number: Txt;
    percent: Txt;
    date: Txt;
    rule: Txt;
    scale: Txt;
    bars: Txt;
    icons: Txt;
    good: Txt;
    insRow: Txt;
    delRow: Txt;
    insCol: Txt;
    delCol: Txt;
    autofit: Txt;
    autoSum: Txt;
    sortAsc: Txt;
    sortDesc: Txt;
    dedupe: Txt;
    split: Txt;
    validate: Txt;
    gridlines: Txt;
    headings: Txt;
    freeze: Txt;
    unfreeze: Txt;
    note: Txt;
    column: Txt;
    line: Txt;
    pie: Txt;
  };
}

const en: Strings = {
  rows: "rows",
  cells: "cells",
  ms: "ms",
  language: "Language",
  formulaPlaceholder: "enter a value or =formula",
  nameBox: "name box",
  formulaBar: "formula bar",
  tabs: { Home: "Home", Insert: "Insert", Data: "Data", View: "View" },
  groups: {
    clipboard: "Clipboard",
    font: "Font",
    alignment: "Alignment",
    number: "Number",
    styles: "Styles",
    cells: "Cells",
    editing: "Editing",
    charts: "Charts",
    sort: "Sort",
    dataTools: "Data Tools",
    show: "Show",
    window: "Window",
    comments: "Comments",
  },
  tool: {
    copyFmt: { l: "Copy format", t: "Format Painter: copy formatting" },
    applyFmt: { l: "Apply format", t: "Apply the copied format" },
    values: { l: "Values", t: "Paste values only" },
    clrFmt: { l: "Clear format", t: "Clear formatting (keep contents)" },
    bold: { l: "Bold", t: "Bold" },
    italic: { l: "Italic", t: "Italic" },
    underline: { l: "Underline", t: "Underline" },
    fill: { l: "Fill", t: "Fill colour" },
    borders: { l: "Borders", t: "All borders" },
    noBorder: { l: "No border", t: "Remove borders" },
    wrap: { l: "Wrap", t: "Wrap text" },
    merge: { l: "Merge", t: "Merge cells" },
    unmerge: { l: "Unmerge", t: "Unmerge cells" },
    number: { l: "1,000", t: "Number (#,##0.00)" },
    percent: { l: "Percent", t: "Percent (0%)" },
    date: { l: "Date", t: "Date (dd.mm.yyyy)" },
    rule: { l: "Rule >50", t: "Conditional rule: > 50" },
    scale: { l: "Scale", t: "Colour scale" },
    bars: { l: "Bars", t: "Data bars" },
    icons: { l: "Icons", t: "Icon set" },
    good: { l: "Good", t: "Named style: Good" },
    insRow: { l: "Ins row", t: "Insert row" },
    delRow: { l: "Del row", t: "Delete row" },
    insCol: { l: "Ins col", t: "Insert column" },
    delCol: { l: "Del col", t: "Delete column" },
    autofit: { l: "Autofit", t: "Autofit column width" },
    autoSum: { l: "AutoSum", t: "AutoSum (Alt+=)" },
    sortAsc: { l: "A→Z", t: "Sort ascending" },
    sortDesc: { l: "Z→A", t: "Sort descending" },
    dedupe: { l: "Dedupe", t: "Remove duplicate rows" },
    split: { l: "Split", t: "Text to columns (comma)" },
    validate: { l: "Validate", t: "Data validation: yes / no list" },
    gridlines: { l: "Gridlines", t: "Toggle grid lines" },
    headings: { l: "Headings", t: "Toggle row/column headings" },
    freeze: { l: "Freeze", t: "Freeze panes at the active cell" },
    unfreeze: { l: "Unfreeze", t: "Unfreeze panes" },
    note: { l: "Note", t: "Add a comment to the cell" },
    column: { l: "Column", t: "Column chart from selection" },
    line: { l: "Line", t: "Line chart from selection" },
    pie: { l: "Pie", t: "Pie chart from selection" },
  },
};

const uk: Strings = {
  rows: "рядки",
  cells: "клітинок",
  ms: "мс",
  language: "Мова",
  formulaPlaceholder: "введіть значення або =формулу",
  nameBox: "поле імені",
  formulaBar: "рядок формул",
  tabs: { Home: "Головна", Insert: "Вставлення", Data: "Дані", View: "Вигляд" },
  groups: {
    clipboard: "Буфер обміну",
    font: "Шрифт",
    alignment: "Вирівнювання",
    number: "Число",
    styles: "Стилі",
    cells: "Клітинки",
    editing: "Редагування",
    charts: "Діаграми",
    sort: "Сортування",
    dataTools: "Знаряддя даних",
    show: "Показати",
    window: "Вікно",
    comments: "Примітки",
  },
  tool: {
    copyFmt: { l: "Копія формату", t: "Майстер форматів: копіювати формат" },
    applyFmt: { l: "Застос. формат", t: "Застосувати скопійований формат" },
    values: { l: "Значення", t: "Вставити лише значення" },
    clrFmt: { l: "Очист. формат", t: "Очистити формат (зберегти вміст)" },
    bold: { l: "Жирний", t: "Жирний" },
    italic: { l: "Курсив", t: "Курсив" },
    underline: { l: "Підкрес.", t: "Підкреслений" },
    fill: { l: "Заливка", t: "Колір заливки" },
    borders: { l: "Межі", t: "Усі межі" },
    noBorder: { l: "Без меж", t: "Прибрати межі" },
    wrap: { l: "Перенос", t: "Переносити текст" },
    merge: { l: "Об'єднати", t: "Об'єднати клітинки" },
    unmerge: { l: "Розділити", t: "Роз'єднати клітинки" },
    number: { l: "1 000", t: "Число (#,##0.00)" },
    percent: { l: "Відсоток", t: "Відсоток (0%)" },
    date: { l: "Дата", t: "Дата (дд.мм.рррр)" },
    rule: { l: "Правило >50", t: "Умовне правило: > 50" },
    scale: { l: "Шкала", t: "Колірна шкала" },
    bars: { l: "Гістограми", t: "Гістограми даних" },
    icons: { l: "Піктограми", t: "Набір піктограм" },
    good: { l: "Добре", t: "Іменований стиль: Good" },
    insRow: { l: "Вст. рядок", t: "Вставити рядок" },
    delRow: { l: "Вид. рядок", t: "Видалити рядок" },
    insCol: { l: "Вст. стовп.", t: "Вставити стовпець" },
    delCol: { l: "Вид. стовп.", t: "Видалити стовпець" },
    autofit: { l: "Авторозмір", t: "Авторозмір ширини стовпця" },
    autoSum: { l: "Автосума", t: "Автосума (Alt+=)" },
    sortAsc: { l: "А→Я", t: "Сортувати за зростанням" },
    sortDesc: { l: "Я→А", t: "Сортувати за спаданням" },
    dedupe: { l: "Дублікати", t: "Вилучити дублікати рядків" },
    split: { l: "Розбити", t: "Текст за стовпцями (кома)" },
    validate: { l: "Перевірка", t: "Перевірка даних: список yes / no" },
    gridlines: { l: "Сітка", t: "Перемкнути лінії сітки" },
    headings: { l: "Заголовки", t: "Перемкнути заголовки рядків/стовпців" },
    freeze: { l: "Закріпити", t: "Закріпити області біля активної клітинки" },
    unfreeze: { l: "Відкріпити", t: "Відкріпити області" },
    note: { l: "Примітка", t: "Додати примітку до клітинки" },
    column: { l: "Стовпці", t: "Стовпчаста діаграма з виділення" },
    line: { l: "Лінія", t: "Лінійна діаграма з виділення" },
    pie: { l: "Кругова", t: "Кругова діаграма з виділення" },
  },
};

export const STRINGS: Record<Lang, Strings> = { en, uk };
