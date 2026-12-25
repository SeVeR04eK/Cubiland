import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom has no showModal() or close(); model them by toggling the open
// attribute, which jsdom already maps to display and the open property.
if (typeof HTMLDialogElement.prototype.showModal !== 'function') {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
}

// Nor does it scroll.
Element.prototype.scrollIntoView ??= () => {};
window.scrollBy = () => {};

afterEach(() => {
  cleanup();
});
