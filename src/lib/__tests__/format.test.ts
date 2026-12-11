import {
  formatAmount,
  formatNumber,
  generateTempPassword,
  initials,
  parseAmount,
  roundTo,
  sanitizeAmountInput,
  suggestEmail,
} from '../format';

describe('sanitizeAmountInput', () => {
  it('virgül ve noktayı tek ondalık ayırıcıya çevirir', () => {
    expect(sanitizeAmountInput('125.50')).toBe('125,50');
    expect(sanitizeAmountInput('125,5')).toBe('125,5');
  });
  it('fazla ondalığı ve ikinci ayırıcıyı atar', () => {
    expect(sanitizeAmountInput('1,2345')).toBe('1,23');
    expect(sanitizeAmountInput('1,2345', 3)).toBe('1,234');
    expect(sanitizeAmountInput('1.2.3')).toBe('1,23');
  });
  it('harf ve boşlukları siler, baştaki sıfırları kırpar', () => {
    expect(sanitizeAmountInput('12a kg')).toBe('12');
    expect(sanitizeAmountInput('007')).toBe('7');
    expect(sanitizeAmountInput(',5')).toBe('0,5');
  });
});

describe('parseAmount', () => {
  it.each([
    ['125,50', 125.5],
    ['125.50', 125.5],
    ['3', 3],
    ['3,', 3],
  ])('%s → %d', (input, out) => expect(parseAmount(input)).toBe(out));
  it.each(['', 'abc', '1,2,3', '-5'])('%s geçersiz', (input) => expect(parseAmount(input)).toBeNaN());
});

describe('biçimlendirme', () => {
  it('Türkçe sayı biçimi', () => {
    expect(formatNumber(1250.5)).toBe('1.250,5');
    expect(formatNumber('7.2')).toBe('7,2');
    expect(formatAmount(12.345, 'L', 3)).toBe('12,345 L');
    expect(formatAmount(3, 'KG')).toBe('3 kg');
  });
  it('kayan nokta hatasız yuvarlama', () => {
    expect(roundTo(132.5 - 10.15, 3)).toBe(122.35);
    expect(roundTo(1.005, 2)).toBe(1.01);
  });
});

describe('kişi yardımcıları', () => {
  it('baş harfler', () => expect(initials('ayşe yılmaz')).toBe('AY'));
  it('Türkçe karakterleri e-postada sadeleştirir', () => {
    expect(suggestEmail('Can Öztürk', 'firmaadi.com')).toBe('can.ozturk@firmaadi.com');
    expect(suggestEmail('  Şule  Çağlayan Işık ', 'firmaadi.com')).toBe('sule.caglayan.isik@firmaadi.com');
    expect(suggestEmail('', 'firmaadi.com')).toBe('');
  });
  it('geçici şifre sunucu kurallarını karşılar', () => {
    for (let i = 0; i < 50; i++) {
      const p = generateTempPassword();
      expect(p.length).toBeGreaterThanOrEqual(8);
      expect(p).toMatch(/[a-zA-Z]/);
      expect(p).toMatch(/\d/);
      expect(p).not.toMatch(/[0O1lI]/);
    }
  });
});
