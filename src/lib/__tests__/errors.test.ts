jest.mock('../supabase', () => ({}));

import { toUserMessage } from '../errors';

describe('toUserMessage', () => {
  it('veritabanı ipuçlarını Türkçeye çevirir', () => {
    expect(toUserMessage({ hint: 'INSUFFICIENT_STOCK', details: '70.56' })).toBe('Yetersiz stok. Mevcut: 70,56');
    expect(toUserMessage({ hint: 'FUTURE_DATE' })).toBe('İşlem tarihi ileri bir zaman olamaz.');
    expect(toUserMessage({ hint: 'DUPLICATE_NAME' })).toBe('Bu adla tanımlı bir malzeme zaten var.');
  });
  it('yetki hatası', () => expect(toUserMessage({ code: '42501', message: 'permission denied' })).toBe('Bu işlem için yetkiniz yok.'));
  it('auth hataları', () => {
    expect(toUserMessage({ message: 'Invalid login credentials' })).toBe('E-posta veya şifre hatalı.');
    expect(toUserMessage({ message: 'User is banned' })).toMatch(/pasif/);
    expect(toUserMessage({ message: 'Token has expired or is invalid' })).toBe('Kod hatalı veya süresi dolmuş.');
    expect(toUserMessage(new TypeError('Network request failed'))).toMatch(/İnternet/);
  });
  it('kullanıcıya dönük hata mesajını aynen gösterir', () => {
    expect(toUserMessage({ userFacing: true, message: 'Sistemde en az bir aktif yönetici kalmalı.' })).toBe(
      'Sistemde en az bir aktif yönetici kalmalı.',
    );
  });
  it('bilinmeyen hatada varsayılan metin', () => {
    expect(toUserMessage({ message: 'xyz' })).toBe('Bir hata oluştu. Lütfen tekrar deneyin.');
    expect(toUserMessage(null, 'Kayıt yapılamadı.')).toBe('Kayıt yapılamadı.');
  });
});
