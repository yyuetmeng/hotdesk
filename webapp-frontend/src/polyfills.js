// What older browsers lack (the office TV runs Chrome 69). Imported first in main.jsx; newer browsers skip it all.

if (typeof globalThis === 'undefined') window.globalThis = window;

if (!Object.fromEntries) {
  Object.fromEntries = (entries) => {
    const out = {};
    for (const [key, value] of entries) out[key] = value;
    return out;
  };
}

if (!Promise.allSettled) {
  Promise.allSettled = (promises) => Promise.all(Array.from(promises, (p) => Promise.resolve(p).then(
    (value) => ({ status: 'fulfilled', value }),
    (reason) => ({ status: 'rejected', reason }),
  )));
}

if (typeof queueMicrotask !== 'function') {
  window.queueMicrotask = (callback) => Promise.resolve().then(callback).catch((e) => setTimeout(() => { throw e; }));
}

// Flex `gap` arrived in Chrome 84; before that it is read but ignored. Mark the page so CSS can use margins instead.
const probe = document.createElement('div');
probe.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
probe.append(document.createElement('div'), document.createElement('div'));
document.body.append(probe);
if (probe.scrollHeight !== 1) document.documentElement.classList.add('no-flex-gap');
probe.remove();
