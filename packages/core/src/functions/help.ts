export interface FunctionHelp {
  signature: string;
  description: string;
}

export const FUNCTION_HELP: Record<string, FunctionHelp> = {
  SUM: { signature: "SUM(number1, [number2], …)", description: "Adds its arguments." },
  PRODUCT: {
    signature: "PRODUCT(number1, [number2], …)",
    description: "Multiplies its arguments.",
  },
  ABS: { signature: "ABS(number)", description: "Absolute value." },
  ROUND: { signature: "ROUND(number, num_digits)", description: "Rounds to a number of digits." },
  ROUNDUP: { signature: "ROUNDUP(number, num_digits)", description: "Rounds away from zero." },
  ROUNDDOWN: { signature: "ROUNDDOWN(number, num_digits)", description: "Rounds toward zero." },
  INT: { signature: "INT(number)", description: "Rounds down to the nearest integer." },
  MOD: { signature: "MOD(number, divisor)", description: "Remainder after division." },
  POWER: { signature: "POWER(number, power)", description: "Number raised to a power." },
  SQRT: { signature: "SQRT(number)", description: "Positive square root." },
  CEILING: { signature: "CEILING(number, significance)", description: "Rounds up to a multiple." },
  FLOOR: { signature: "FLOOR(number, significance)", description: "Rounds down to a multiple." },
  TRUNC: { signature: "TRUNC(number, [num_digits])", description: "Truncates to an integer." },
  SIGN: { signature: "SIGN(number)", description: "Sign of a number (-1, 0, 1)." },

  AVERAGE: { signature: "AVERAGE(number1, [number2], …)", description: "Arithmetic mean." },
  COUNT: { signature: "COUNT(value1, [value2], …)", description: "Counts numbers." },
  COUNTA: { signature: "COUNTA(value1, [value2], …)", description: "Counts non-empty values." },
  MIN: { signature: "MIN(number1, [number2], …)", description: "Smallest value." },
  MAX: { signature: "MAX(number1, [number2], …)", description: "Largest value." },
  MEDIAN: { signature: "MEDIAN(number1, [number2], …)", description: "Median value." },

  IF: {
    signature: "IF(logical_test, value_if_true, [value_if_false])",
    description: "Conditional.",
  },
  IFS: { signature: "IFS(test1, value1, [test2, value2], …)", description: "Multiple conditions." },
  AND: { signature: "AND(logical1, [logical2], …)", description: "TRUE if all are TRUE." },
  OR: { signature: "OR(logical1, [logical2], …)", description: "TRUE if any is TRUE." },
  NOT: { signature: "NOT(logical)", description: "Reverses a logical value." },
  IFERROR: { signature: "IFERROR(value, value_if_error)", description: "Traps errors." },

  CONCAT: { signature: "CONCAT(text1, [text2], …)", description: "Joins text." },
  LEFT: { signature: "LEFT(text, [num_chars])", description: "Leftmost characters." },
  RIGHT: { signature: "RIGHT(text, [num_chars])", description: "Rightmost characters." },
  MID: { signature: "MID(text, start_num, num_chars)", description: "Substring." },
  LEN: { signature: "LEN(text)", description: "Length of text." },
  UPPER: { signature: "UPPER(text)", description: "Uppercase." },
  LOWER: { signature: "LOWER(text)", description: "Lowercase." },
  TRIM: { signature: "TRIM(text)", description: "Removes extra spaces." },
  FIND: {
    signature: "FIND(find_text, within_text, [start_num])",
    description: "Position (case-sensitive).",
  },
  SEARCH: {
    signature: "SEARCH(find_text, within_text, [start_num])",
    description: "Position (wildcards).",
  },

  VLOOKUP: {
    signature: "VLOOKUP(lookup_value, table_array, col_index, [range_lookup])",
    description: "Vertical lookup.",
  },
  HLOOKUP: {
    signature: "HLOOKUP(lookup_value, table_array, row_index, [range_lookup])",
    description: "Horizontal lookup.",
  },
  INDEX: { signature: "INDEX(array, row_num, [col_num])", description: "Value at a position." },
  MATCH: {
    signature: "MATCH(lookup_value, lookup_array, [match_type])",
    description: "Position of a value.",
  },
  CHOOSE: {
    signature: "CHOOSE(index_num, value1, [value2], …)",
    description: "Picks from a list.",
  },

  SUMIF: { signature: "SUMIF(range, criteria, [sum_range])", description: "Conditional sum." },
  COUNTIF: { signature: "COUNTIF(range, criteria)", description: "Conditional count." },
  AVERAGEIF: {
    signature: "AVERAGEIF(range, criteria, [average_range])",
    description: "Conditional mean.",
  },
  SUMIFS: {
    signature: "SUMIFS(sum_range, criteria_range1, criteria1, …)",
    description: "Multi-criteria sum.",
  },
  COUNTIFS: {
    signature: "COUNTIFS(criteria_range1, criteria1, …)",
    description: "Multi-criteria count.",
  },
  AVERAGEIFS: {
    signature: "AVERAGEIFS(average_range, criteria_range1, criteria1, …)",
    description: "Multi-criteria mean.",
  },
  XLOOKUP: {
    signature: "XLOOKUP(lookup, lookup_array, return_array, [if_not_found], [match_mode])",
    description: "Modern lookup.",
  },
  SWITCH: {
    signature: "SWITCH(expression, value1, result1, …, [default])",
    description: "Match an expression.",
  },
  TEXTJOIN: {
    signature: "TEXTJOIN(delimiter, ignore_empty, text1, …)",
    description: "Join text with a delimiter.",
  },
  PMT: { signature: "PMT(rate, nper, pv, [fv], [type])", description: "Loan/annuity payment." },
  FV: { signature: "FV(rate, nper, pmt, [pv], [type])", description: "Future value." },
  PV: { signature: "PV(rate, nper, pmt, [fv], [type])", description: "Present value." },
  NPV: { signature: "NPV(rate, value1, …)", description: "Net present value." },
  IRR: { signature: "IRR(values, [guess])", description: "Internal rate of return." },
  SUMPRODUCT: { signature: "SUMPRODUCT(array1, [array2], …)", description: "Sum of products." },

  FILTER: {
    signature: "FILTER(array, include, [if_empty])",
    description: "Filter rows by a condition.",
  },
  SORT: {
    signature: "SORT(array, [sort_index], [sort_order], [by_col])",
    description: "Sort an array.",
  },
  SORTBY: {
    signature: "SORTBY(array, by_array, [sort_order])",
    description: "Sort by another array.",
  },
  UNIQUE: { signature: "UNIQUE(array, [by_col], [exactly_once])", description: "Distinct rows." },
  SEQUENCE: {
    signature: "SEQUENCE(rows, [cols], [start], [step])",
    description: "Generate a sequence.",
  },
  RANDARRAY: {
    signature: "RANDARRAY([rows], [cols], [min], [max], [integer])",
    description: "Random array.",
  },
  TRANSPOSE: { signature: "TRANSPOSE(array)", description: "Flip rows ↔ columns." },

  ROW: { signature: "ROW([reference])", description: "Row number of a reference." },
  COLUMN: { signature: "COLUMN([reference])", description: "Column number of a reference." },
  OFFSET: {
    signature: "OFFSET(reference, rows, cols, [height], [width])",
    description: "A range offset from a base.",
  },
  INDIRECT: { signature: "INDIRECT(ref_text, [a1])", description: "Reference from a text string." },
  ADDRESS: {
    signature: "ADDRESS(row_num, column_num, [abs_num], [a1], [sheet])",
    description: "Address as text.",
  },

  DATE: { signature: "DATE(year, month, day)", description: "Builds a date serial." },
  TODAY: { signature: "TODAY()", description: "Current date." },
  NOW: { signature: "NOW()", description: "Current date and time." },
  YEAR: { signature: "YEAR(serial)", description: "Year of a date." },
  MONTH: { signature: "MONTH(serial)", description: "Month of a date." },
  DAY: { signature: "DAY(serial)", description: "Day of a date." },
};
