// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeLightbox, isLightboxOpen, openLightbox } from '../src/utils/lightbox.js';

afterEach(() => {
  closeLightbox(true);
  document.body.innerHTML = '';
});

describe('lightbox image viewer', () => {
  const items = [
    { src: 'https://example.com/1.jpg', title: 'Photo One', subtitle: 'ACE081BEI001' },
    { src: 'https://example.com/2.jpg', title: 'Photo Two', subtitle: 'ACE081BEI002' },
    { src: 'https://example.com/3.jpg', title: 'Photo Three', subtitle: 'ACE081BEI003' },
  ];

  it('opens, navigates, jumps via filmstrip, and closes cleanly', () => {
    openLightbox({ items, index: 0 });
    expect(isLightboxOpen()).toBe(true);
    expect(document.querySelector('.vault-lb-count')?.textContent).toBe('1 / 3');
    expect(document.querySelectorAll('.vault-lb-thumb').length).toBe(3);

    document.querySelector('[data-lb-step="1"]').click();
    expect(document.querySelector('.vault-lb-count')?.textContent).toBe('2 / 3');
    expect(document.querySelector('.vault-lb-student strong')?.textContent).toBe('Photo Two');

    document.querySelector('[data-lb-jump="2"]').click();
    expect(document.querySelector('.vault-lb-count')?.textContent).toBe('3 / 3');

    closeLightbox();
    expect(isLightboxOpen()).toBe(false);
    expect(document.querySelector('.vault-lightbox')).toBeNull();
  });

  it('supports zoom, rotate, reset, and custom footer actions', () => {
    const onAction = vi.fn();
    openLightbox({
      items: [{ ...items[0], footerHtml: '<button data-lb-action="datasheet">Open Datasheet</button>' }],
      onAction,
    });

    document.querySelector('[data-lb-zoom-in]').click();
    expect(document.querySelector('[data-lb-zoom-reset]')?.textContent).toBe('150%');
    expect(document.querySelector('.vault-lb-stage')?.classList.contains('is-zoomed')).toBe(true);

    document.querySelector('[data-lb-rotate]').click();
    expect(document.querySelector('.vault-lb-img')?.style.transform).toContain('rotate(90deg)');

    document.querySelector('[data-lb-zoom-reset]').click();
    expect(document.querySelector('[data-lb-zoom-reset]')?.textContent).toBe('100%');
    expect(document.querySelector('.vault-lb-img')?.style.transform).toContain('rotate(0deg)');

    document.querySelector('[data-lb-action="datasheet"]').click();
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
