// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';

import { storePopup } from './store-map';

describe('storePopup', () => {
  it('renders store names from the API as text, never as HTML', () => {
    const popup = storePopup(
      { id: 's1', brandName: '<img src=x onerror="alert(1)">', unitName: '<b>Centro</b>', neighborhood: 'Sé' },
      '1.2 km',
    );
    expect(popup.querySelector('img, b')).toBeNull();
    expect(popup.textContent).toContain('<img src=x onerror="alert(1)">');
    expect(popup.textContent).toContain('📍 1.2 km');
  });
});
