'use strict';
// The last script of a page: all is in place, so the loading page goes. On a phone the Studio first arranges its parts.
globalThis.startPhone?.();
document.body.classList.remove('starting');
