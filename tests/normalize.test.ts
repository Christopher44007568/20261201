import { describe, expect, it } from 'vitest';
import { detectLang, fullToHalf, halfToFull, normalize, tokenize } from '../src/engine/normalize';

describe('normalize', () => {
  it('全角转半角:字母、数字、空格、标点', () => {
    expect(fullToHalf('Ａｇｅ　１２３（）')).toBe('Age 123()');
  });

  it('半角转全角往返', () => {
    expect(halfToFull(fullToHalf('ＱＴＹ（克）'))).toBe('ＱＴＹ（克）');
  });

  it('归一化消除全半角/大小写/括号注释差异', () => {
    expect(normalize('Ａｇｅ')).toBe(normalize('age'));
    expect(normalize('QTY（克）')).toBe('qty');
    expect(normalize('Order Date')).toBe(normalize('order_date'));
  });

  it('中文表头归一化后保持稳定', () => {
    expect(normalize('姓名')).toBe('姓名');
    expect(normalize(' 数量（个）')).toBe('数量');
  });

  it('语言检测', () => {
    expect(detectLang('姓名')).toBe('zh');
    expect(detectLang('Phone')).toBe('en');
    expect(detectLang('QTY数量')).toBe('mixed');
  });

  it('分词:驼峰、中英边界、分隔符', () => {
    expect(tokenize('customerName')).toEqual(['customer', 'name']);
    expect(tokenize('下单日期Date')).toEqual(['下单日期', 'date']);
    expect(tokenize('Phone No.')).toEqual(['phone', 'no']);
  });
});
