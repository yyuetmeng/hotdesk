// Pas strength as you type (owner 2026-10-16): a bar, a label and the three rules ticked off.
// usePasCheck hashes what is typed in the browser and compares it with the well-known pas hashes, so
// the pas is never sent while typing; the server checks again when it is saved.
import { useEffect, useState } from 'react';
import { flaskRequest } from './api.js';
import { checkPas, commonFormsHex, loadCommonHashes } from './pasPolicy.js';
import './pasStrength.css';

export function usePasCheck(pas, { username, email } = {}) {
  const [common, setCommon] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!pas || !globalThis.crypto?.subtle) { setCommon(false); return undefined; }   // no Web Crypto: server checks
    Promise.all([loadCommonHashes(flaskRequest), commonFormsHex(pas)])
      .then(([hashes, forms]) => { if (alive) setCommon(forms.some((h) => hashes.has(h))); })
      .catch(() => { if (alive) setCommon(false); });
    return () => { alive = false; };
  }, [pas]);
  return checkPas(pas, { common, username, email });
}

export function PasStrength({ check }) {
  return <div className="pw-strength" aria-live="polite">
    <div className="pw-bar" aria-hidden="true">{[1, 2, 3, 4].map((n) => <span key={n} className={check.score >= n ? `on s${check.score}` : ''} />)}</div>
    {check.label && <small className={`pw-label s${check.score}`}>{check.label}</small>}
    <ul className="pw-rules">{check.rules.map((r) => <li key={r.text} className={r.ok ? 'ok' : ''}>{r.ok ? '✓' : '•'} {r.text}</li>)}</ul>
  </div>;
}
