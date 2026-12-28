/* 0xKit — UI layer. No frameworks, no network, no build step. */
(function () {
  'use strict';

  const K = window.Kit;
  const $ = (sel, root) => (root || document).querySelector(sel);

  const ICON_COPY = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
  const ICON_REFRESH = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>';

  /* DOM helpers -------------------------------------------------------- */

  function append(node, children) {
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false || child === true) continue;
      node.append(child && child.nodeType ? child : document.createTextNode(String(child)));
    }
  }

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) {
        if (value === null || value === undefined || value === false) continue;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else if (key === 'html') node.innerHTML = value;
        else if (key === 'value' || key === 'checked' || key === 'disabled' || key === 'selected') node[key] = value;
        else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
        else node.setAttribute(key, value === true ? '' : value);
      }
    }
    append(node, children);
    return node;
  }

  function button(label, onClick, opts) {
    const o = opts || {};
    const cls = ['btn', o.variant || '', o.sm ? 'sm' : ''].filter(Boolean).join(' ');
    const b = el('button', { class: cls, type: 'button', title: o.title || null, 'aria-label': o.ariaLabel || null },
      o.icon ? el('span', { class: 'icon', 'aria-hidden': 'true', html: o.icon }) : null,
      el('span', { class: 'btn-label', text: label }));
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }

  function textareaEl(attrs) {
    return el('textarea', Object.assign({ class: 'code', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off' }, attrs || {}));
  }

  function shellCard(title, actions, flush, ...children) {
    const head = title
      ? el('div', { class: 'card-head' }, el('span', { text: title }), actions && actions.length ? el('div', { class: 'actions' }, actions) : null)
      : null;
    const parts = [head];
    if (flush) parts.push(...children);
    else parts.push(el('div', { class: 'card-body' }, ...children));
    return el('div', { class: 'card' }, ...parts.filter(Boolean));
  }

  function statusLine() {
    return el('div', { class: 'status', role: 'status' });
  }

  function setStatus(node, text, kind) {
    node.className = 'status' + (kind ? ' ' + kind : '');
    node.textContent = text;
  }

  function setSeg(container, index) {
    Array.from(container.children).forEach((b, i) => b.classList.toggle('active', i === index));
  }

  function debounce(fn, ms) {
    let timer;
    return function () {
      clearTimeout(timer);
      const args = arguments;
      timer = setTimeout(() => fn.apply(null, args), ms);
    };
  }

  function formatBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }

  function formatDuration(minutes) {
    const seconds = Math.round(minutes * 60);
    if (seconds < 60) return seconds + 's';
    return Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's';
  }

  function b64url(obj) {
    return K.encodeBase64(JSON.stringify(obj), { urlSafe: true }).value;
  }

  /* Toast + clipboard --------------------------------------------------- */

  let toastTimer = null;
  function toast(message) {
    const node = $('#toast');
    node.textContent = message;
    node.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('show'), 1700);
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fall through */ }
    try {
      const ta = el('textarea', { style: 'position:fixed;left:-9999px;top:0;opacity:0' });
      ta.value = text;
      document.body.append(ta);
      ta.select();
      const done = document.execCommand('copy');
      ta.remove();
      return done;
    } catch (e) {
      return false;
    }
  }

  function copyBtn(getter, opts) {
    const o = opts || {};
    const b = button(o.label || 'Copy', null, { icon: ICON_COPY, sm: o.sm !== false, variant: 'ghost', ariaLabel: o.ariaLabel || 'Copy' });
    let busy = false;
    b.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      const raw = typeof getter === 'function' ? getter() : getter;
      const text = raw === null || raw === undefined ? '' : String(raw);
      if (!text) { toast('Nothing to copy yet'); busy = false; return; }
      const done = await copyToClipboard(text);
      if (!done) { toast('Copy failed — select the text manually'); busy = false; return; }
      toast(o.toast || 'Copied to clipboard');
      const label = b.querySelector('.btn-label');
      const old = label.textContent;
      label.textContent = 'Copied';
      b.classList.add('copied');
      setTimeout(() => { label.textContent = old; b.classList.remove('copied'); busy = false; }, 1200);
    });
    return b;
  }

  /* Tools ---------------------------------------------------------------- */

  const TOOLS = [];

  /* 1. JSON Studio */
  TOOLS.push({
    id: 'json', name: 'JSON Studio', glyph: '{ }', group: 'Data',
    keywords: 'json format validate prettify beautify minify sort',
    desc: 'Format, validate, sort and minify JSON — with exact error messages.',
    render(panel) {
      const input = textareaEl({ value: '{"project":"0xKit","private":true,"offline":true,"tools":14,"tags":["dev","fast","local"],"nested":{"ok":true}}', placeholder: 'Paste JSON here…', 'aria-label': 'JSON input' });
      const output = el('pre', { class: 'code', 'aria-label': 'JSON output' });
      const sortBox = el('input', { type: 'checkbox' });
      const status = statusLine();
      let mode = 'format';

      function update() {
        const res = mode === 'minify'
          ? K.minifyJson(input.value, { sortKeys: sortBox.checked })
          : K.formatJson(input.value, { indent: 2, sortKeys: sortBox.checked });
        if (!res.ok) {
          output.textContent = '';
          setStatus(status, 'Invalid JSON — ' + res.error, 'error');
          return;
        }
        output.textContent = res.value;
        let keys = 'scalar';
        try {
          const parsed = JSON.parse(input.value);
          if (Array.isArray(parsed)) keys = parsed.length + ' items';
          else if (parsed && typeof parsed === 'object') keys = Object.keys(parsed).length + ' keys';
        } catch (e) { /* unreachable */ }
        const inBytes = new TextEncoder().encode(input.value).length;
        const outBytes = new TextEncoder().encode(res.value).length;
        setStatus(status, 'Valid JSON · ' + keys + ' · ' + formatBytes(inBytes) + ' → ' + formatBytes(outBytes) + (mode === 'minify' ? ' minified' : sortBox.checked ? ' formatted + sorted' : ' formatted'), 'ok');
      }

      const seg = el('div', { class: 'seg' },
        el('button', { type: 'button', class: 'active', text: 'Format' }),
        el('button', { type: 'button', text: 'Minify' }));
      Array.from(seg.children).forEach((btn, i) => btn.addEventListener('click', () => {
        mode = i === 0 ? 'format' : 'minify';
        setSeg(seg, i);
        update();
      }));
      sortBox.addEventListener('change', update);
      input.addEventListener('input', update);

      const controls = el('div', { class: 'tool-controls' },
        seg,
        el('label', { class: 'check' }, sortBox, 'Sort keys'),
        el('span', { class: 'spacer' }),
        button('Clear', () => { input.value = ''; update(); input.focus(); }, { variant: 'ghost' }));

      panel.append(el('div', { class: 'tool' },
        controls,
        el('div', { class: 'split' },
          shellCard('Input', null, true, input),
          shellCard('Output', [copyBtn(() => output.textContent, { ariaLabel: 'Copy JSON output' })], true, output)),
        status));
      update();
    }
  });

  /* 2. Base64 */
  TOOLS.push({
    id: 'base64', name: 'Base64', glyph: '64', group: 'Data',
    keywords: 'base64 encode decode utf8 url safe',
    desc: 'UTF-8 safe Base64 encoding and decoding, including the URL-safe alphabet.',
    render(panel) {
      const input = textareaEl({ value: '0xPwnd — building in the open 🚀', placeholder: 'Text or Base64…', 'aria-label': 'Base64 input' });
      const output = el('pre', { class: 'code wrap', 'aria-label': 'Base64 output' });
      const urlSafe = el('input', { type: 'checkbox' });
      const status = statusLine();
      let mode = 'encode';

      function update() {
        const res = mode === 'encode'
          ? K.encodeBase64(input.value, { urlSafe: urlSafe.checked })
          : K.decodeBase64(input.value, { urlSafe: urlSafe.checked });
        if (!res.ok) {
          output.textContent = '';
          setStatus(status, res.error, 'error');
          return;
        }
        output.textContent = res.value;
        const a = Array.from(input.value).length;
        const b = Array.from(res.value).length;
        setStatus(status, (mode === 'encode' ? 'Encoded' : 'Decoded') + ' · ' + a + ' chars → ' + b + ' chars' + (urlSafe.checked ? ' · URL-safe' : ''), 'ok');
      }

      const seg = el('div', { class: 'seg' },
        el('button', { type: 'button', class: 'active', text: 'Encode' }),
        el('button', { type: 'button', text: 'Decode' }));
      Array.from(seg.children).forEach((btn, i) => btn.addEventListener('click', () => {
        mode = i === 0 ? 'encode' : 'decode';
        setSeg(seg, i);
        update();
      }));
      urlSafe.addEventListener('change', update);
      input.addEventListener('input', update);

      const controls = el('div', { class: 'tool-controls' },
        seg,
        el('label', { class: 'check' }, urlSafe, 'URL-safe (no + / =)'),
        el('span', { class: 'spacer' }),
        button('Swap', () => {
          if (!output.textContent) return;
          input.value = output.textContent;
          mode = mode === 'encode' ? 'decode' : 'encode';
          setSeg(seg, mode === 'encode' ? 0 : 1);
          update();
        }, { variant: 'ghost' }),
        button('Clear', () => { input.value = ''; update(); input.focus(); }, { variant: 'ghost' }));

      panel.append(el('div', { class: 'tool' },
        controls,
        el('div', { class: 'split' },
          shellCard('Input', null, true, input),
          shellCard('Output', [copyBtn(() => output.textContent, { ariaLabel: 'Copy Base64 output' })], true, output)),
        status));
      update();
    }
  });

  /* 3. URL Codec */
  TOOLS.push({
    id: 'url', name: 'URL Codec', glyph: '%20', group: 'Data',
    keywords: 'url uri percent encode decode query component',
    desc: 'Percent-encode or decode text and full URIs safely.',
    render(panel) {
      const input = textareaEl({ value: 'hello world & more/things?x=1#frag', placeholder: 'Text or URL…', style: 'min-height: 190px', 'aria-label': 'URL input' });
      const output = el('pre', { class: 'code wrap', style: 'min-height: 190px', 'aria-label': 'URL output' });
      const status = statusLine();
      let mode = 'encode';
      let component = true;

      function update() {
        const res = mode === 'encode' ? K.encodeUrl(input.value, component) : K.decodeUrl(input.value, component);
        if (!res.ok) {
          output.textContent = '';
          setStatus(status, res.error, 'error');
          return;
        }
        output.textContent = res.value;
        setStatus(status, (mode === 'encode' ? 'Encoded' : 'Decoded') + ' · ' + (component ? 'component (encodeURIComponent)' : 'full URI (encodeURI)'), 'ok');
      }

      const segMode = el('div', { class: 'seg' },
        el('button', { type: 'button', class: 'active', text: 'Encode' }),
        el('button', { type: 'button', text: 'Decode' }));
      Array.from(segMode.children).forEach((btn, i) => btn.addEventListener('click', () => {
        mode = i === 0 ? 'encode' : 'decode';
        setSeg(segMode, i);
        update();
      }));
      const segScope = el('div', { class: 'seg' },
        el('button', { type: 'button', class: 'active', text: 'Component' }),
        el('button', { type: 'button', text: 'Full URI' }));
      Array.from(segScope.children).forEach((btn, i) => btn.addEventListener('click', () => {
        component = i === 0;
        setSeg(segScope, i);
        update();
      }));
      input.addEventListener('input', update);

      const controls = el('div', { class: 'tool-controls' },
        segMode, segScope,
        el('span', { class: 'spacer' }),
        button('Swap', () => {
          if (!output.textContent) return;
          input.value = output.textContent;
          mode = mode === 'encode' ? 'decode' : 'encode';
          setSeg(segMode, mode === 'encode' ? 0 : 1);
          update();
        }, { variant: 'ghost' }),
        button('Clear', () => { input.value = ''; update(); input.focus(); }, { variant: 'ghost' }));

      panel.append(el('div', { class: 'tool' },
        controls,
        el('div', { class: 'split' },
          shellCard('Input', null, true, input),
          shellCard('Output', [copyBtn(() => output.textContent, { ariaLabel: 'Copy URL output' })], true, output)),
        status));
      update();
    }
  });

  /* 4. JWT Decoder */
  TOOLS.push({
    id: 'jwt', name: 'JWT Decoder', glyph: 'JWT', group: 'Data',
    keywords: 'jwt json web token decode header payload claims',
    desc: 'Inspect a JWT header, payload and time claims. Signatures are not verified.',
    render(panel) {
      const demo = [
        b64url({ alg: 'HS256', typ: 'JWT' }),
        b64url({ sub: '0xpwnd69-py', name: '0xPwnd', role: 'builder', iat: 1767225600, exp: 2000000000 }),
        'c2lnbmF0dXJl'
      ].join('.');
      const input = textareaEl({ value: demo, placeholder: 'Paste a JWT (header.payload.signature)…', style: 'min-height: 112px', 'aria-label': 'JWT input' });
      const headerOut = el('pre', { class: 'code wrap short', style: 'min-height: 110px', 'aria-label': 'Decoded header' });
      const payloadOut = el('pre', { class: 'code wrap short', style: 'min-height: 150px', 'aria-label': 'Decoded payload' });
      const meta = el('div', { class: 'chips' });
      const status = statusLine();

      function update() {
        meta.textContent = '';
        const res = K.decodeJwt(input.value);
        if (!res.ok) {
          headerOut.textContent = '';
          payloadOut.textContent = '';
          setStatus(status, res.error, 'error');
          return;
        }
        const d = res.value;
        headerOut.textContent = JSON.stringify(d.header, null, 2);
        payloadOut.textContent = JSON.stringify(d.payload, null, 2);
        meta.append(el('span', { class: 'chip accent', text: 'alg: ' + (d.header.alg || '—') }));
        if (d.header.typ) meta.append(el('span', { class: 'chip', text: 'typ: ' + d.header.typ }));
        for (const key of ['iat', 'nbf', 'exp']) {
          if (d.claims[key]) {
            const c = d.claims[key];
            meta.append(el('span', { class: 'chip', title: c.local, text: key + ': ' + c.iso.replace('T', ' ').replace('.000Z', ' UTC') }));
          }
        }
        if (d.expired === true) meta.append(el('span', { class: 'chip bad', text: '✕ Expired' }));
        else if (d.notYetValid === true) meta.append(el('span', { class: 'chip warn', text: '◷ Not yet valid' }));
        else if (d.expired === false) meta.append(el('span', { class: 'chip good', text: '✓ Not expired' }));
        else meta.append(el('span', { class: 'chip', text: 'no expiry claim' }));
        setStatus(status, 'Decoded locally · signature present (' + String(d.signature).length + ' chars) but not verified', 'ok');
      }
      input.addEventListener('input', update);

      const controls = el('div', { class: 'tool-controls' },
        el('span', { class: 'note', text: 'Decoded entirely in your browser. Never paste production tokens you do not own.' }),
        el('span', { class: 'spacer' }),
        button('Clear', () => { input.value = ''; update(); input.focus(); }, { variant: 'ghost' }));

      panel.append(el('div', { class: 'tool' },
        controls,
        shellCard('Token', null, true, input),
        el('div', { class: 'split' },
          shellCard('Header', [copyBtn(() => headerOut.textContent)], true, headerOut),
          shellCard('Payload', [copyBtn(() => payloadOut.textContent)], true, payloadOut)),
        meta,
        status));
      update();
    }
  });

  /* 5. Hash */
  TOOLS.push({
    id: 'hash', name: 'Hash', glyph: '#', group: 'Crypto',
    keywords: 'hash sha1 sha256 sha384 sha512 digest checksum webcrypto',
    desc: 'SHA-1, SHA-256, SHA-384 and SHA-512 digests computed locally with WebCrypto.',
    render(panel) {
      const input = textareaEl({ value: 'The quick brown fox jumps over the lazy dog', placeholder: 'Text to hash…', 'aria-label': 'Text to hash' });
      const status = statusLine();
      const values = {};
      const rows = [['SHA-1', 'sha-1'], ['SHA-256', 'sha-256'], ['SHA-384', 'sha-384'], ['SHA-512', 'sha-512']].map(([label, key]) => {
        const val = el('span', { class: 'kv-value mono-break', text: '…' });
        values[key] = val;
        return el('div', { class: 'kv-row' },
          el('span', { class: 'kv-label', text: label }),
          val,
          copyBtn(() => val.textContent, { ariaLabel: 'Copy ' + label + ' digest' }));
      });
      let seq = 0;
      async function update() {
        const mine = ++seq;
        const res = await K.hashAll(input.value);
        if (mine !== seq) return;
        if (!res.ok) { setStatus(status, res.error, 'error'); return; }
        for (const key of Object.keys(res.value)) values[key].textContent = res.value[key];
        setStatus(status, '4 digests · ' + new TextEncoder().encode(input.value).length + ' bytes of input · computed in-browser', 'ok');
      }
      input.addEventListener('input', update);

      const controls = el('div', { class: 'tool-controls' },
        el('span', { class: 'note', text: 'Digests update live as you type. Nothing leaves this tab.' }),
        el('span', { class: 'spacer' }),
        button('Clear', () => { input.value = ''; update(); input.focus(); }, { variant: 'ghost' }));

      panel.append(el('div', { class: 'tool' },
        controls,
        el('div', { class: 'split' },
          shellCard('Input', null, true, input),
          shellCard('Digests', null, true, el('div', { class: 'kv' }, rows))),
        status));
      update();
    }
  });

  /* 6. Password Generator */
  TOOLS.push({
    id: 'password', name: 'Password Generator', glyph: '***', group: 'Crypto',
    keywords: 'password generator random secure entropy passphrase',
    desc: 'Cryptographically random passwords with a live entropy meter.',
    render(panel) {
      const out = el('div', { class: 'pw-value', 'aria-live': 'polite' });
      const meterFill = el('div', { class: 'meter-fill' });
      const meterLabel = el('span', { class: 'meter-label' });
      const length = el('input', { type: 'range', min: 8, max: 64, value: 20, 'aria-label': 'Password length' });
      const lengthChip = el('span', { class: 'chip accent', text: 'Length 20' });
      const boxes = {
        lower: el('input', { type: 'checkbox', checked: true }),
        upper: el('input', { type: 'checkbox', checked: true }),
        digits: el('input', { type: 'checkbox', checked: true }),
        symbols: el('input', { type: 'checkbox', checked: true }),
        excludeAmbiguous: el('input', { type: 'checkbox' }),
      };
      const status = statusLine();

      function options() {
        return {
          length: Number(length.value),
          lower: boxes.lower.checked,
          upper: boxes.upper.checked,
          digits: boxes.digits.checked,
          symbols: boxes.symbols.checked,
          excludeAmbiguous: boxes.excludeAmbiguous.checked
        };
      }

      function update() {
        const opts = options();
        lengthChip.textContent = 'Length ' + opts.length;
        const res = K.generatePassword(opts);
        if (!res.ok) {
          out.textContent = '—';
          meterFill.style.width = '0%';
          meterLabel.textContent = '0 bits';
          setStatus(status, res.error, 'error');
          return;
        }
        out.textContent = res.value;
        const pool = K.passwordAlphabet(opts).length;
        const bits = K.entropyBits(opts.length, pool);
        const strength = K.passwordStrength(bits);
        meterFill.style.width = Math.min(100, Math.max(4, (bits / 160) * 100)) + '%';
        meterFill.dataset.level = String(strength.level);
        meterLabel.textContent = bits + ' bits · ' + strength.label;
        setStatus(status, 'Alphabet: ' + pool + ' chars · generated locally with crypto.getRandomValues', 'ok');
      }

      length.addEventListener('input', update);
      Object.values(boxes).forEach((b) => b.addEventListener('change', update));

      const meter = el('div', { class: 'meter' }, meterFill);
      const pwCard = shellCard(null, null, false,
        el('div', { class: 'pw-box' },
          out,
          copyBtn(() => out.textContent, { sm: false, label: 'Copy', ariaLabel: 'Copy password' }),
          button('New', update, { variant: 'primary', icon: ICON_REFRESH })),
        el('div', { class: 'meter-row', style: 'margin-top: 14px' }, meter, meterLabel));

      const optsCard = shellCard('Options', null, false,
        el('div', { class: 'tool-controls' },
          el('span', { class: 'note', style: 'min-width: 56px', text: 'Length' }),
          el('div', { style: 'flex: 1; min-width: 160px; display: flex; align-items: center' }, length),
          lengthChip),
        el('div', { class: 'chips', style: 'margin-top: 14px' },
          el('label', { class: 'check' }, boxes.lower, 'a-z'),
          el('label', { class: 'check' }, boxes.upper, 'A-Z'),
          el('label', { class: 'check' }, boxes.digits, '0-9'),
          el('label', { class: 'check' }, boxes.symbols, 'symbols'),
          el('label', { class: 'check' }, boxes.excludeAmbiguous, 'exclude ambiguous (0O1lI)')));

      panel.append(el('div', { class: 'tool' }, pwCard, optsCard, status));
      update();
    }
  });

  /* 7. UUID Generator */
  TOOLS.push({
    id: 'uuid', name: 'UUID Generator', glyph: 'ID', group: 'Crypto',
    keywords: 'uuid guid v4 random identifier generate bulk',
    desc: 'Generate up to 100 cryptographically random UUID v4 values at once.',
    render(panel) {
      const count = el('input', { class: 'txt', type: 'number', min: 1, max: 100, value: 5, style: 'width: 92px', 'aria-label': 'How many UUIDs' });
      const upper = el('input', { type: 'checkbox' });
      const list = el('div', { class: 'list' });
      const status = statusLine();
      let ids = [];

      function generate() {
        ids = K.generateUuids(count.value, upper.checked);
        list.textContent = '';
        ids.forEach((id) => {
          list.append(el('div', { class: 'list-row' },
            el('span', { class: 'list-value', text: id }),
            copyBtn(() => id, { ariaLabel: 'Copy UUID ' + id })));
        });
        setStatus(status, ids.length + ' UUID v4' + (ids.length === 1 ? '' : 's') + ' · version 4 · RFC 4122 variant', 'ok');
      }
      count.addEventListener('change', generate);
      count.addEventListener('keydown', (e) => { if (e.key === 'Enter') generate(); });
      upper.addEventListener('change', generate);

      const controls = el('div', { class: 'tool-controls' },
        el('label', { class: 'field' }, 'Count', count),
        el('label', { class: 'check', style: 'margin-top: 18px' }, upper, 'Uppercase'),
        el('span', { class: 'spacer' }),
        button('Generate', generate, { variant: 'primary', icon: ICON_REFRESH }),
        copyBtn(() => ids.join('\n'), { label: 'Copy all', ariaLabel: 'Copy all UUIDs' }));

      panel.append(el('div', { class: 'tool' },
        controls,
        shellCard('UUID v4', null, true, list),
        status));
      generate();
    }
  });

  /* 8. Timestamp Converter */
  TOOLS.push({
    id: 'timestamp', name: 'Timestamp Converter', glyph: '⏱', group: 'Convert',
    keywords: 'unix timestamp epoch date time iso utc convert',
    desc: 'Convert Unix seconds, milliseconds and date strings to human time.',
    render(panel) {
      const input = el('input', { class: 'txt grow', type: 'text', spellcheck: 'false', value: String(Math.floor(Date.now() / 1000)), placeholder: '1767225600 or 2026-01-01T00:00:00Z', 'aria-label': 'Timestamp or date' });
      const status = statusLine();
      const values = {};
      const defs = [['Unix seconds', 'unixSeconds'], ['Unix milliseconds', 'unixMillis'], ['ISO 8601', 'iso'], ['UTC string', 'utc'], ['Local time', 'local'], ['Relative', 'relative']];
      const rows = defs.map(([label, key]) => {
        const val = el('span', { class: 'kv-value', text: '—' });
        values[key] = val;
        return el('div', { class: 'kv-row' },
          el('span', { class: 'kv-label', text: label }),
          val,
          copyBtn(() => (val.textContent === '—' ? '' : val.textContent), { ariaLabel: 'Copy ' + label }));
      });

      function update() {
        const res = K.convertTimestamp(input.value);
        if (!res.ok) {
          defs.forEach(([, key]) => { values[key].textContent = '—'; });
          setStatus(status, res.error, 'error');
          return;
        }
        defs.forEach(([, key]) => { values[key].textContent = String(res.value[key]); });
        const isNumeric = /^-?\d+(\.\d+)?$/.test(input.value.trim());
        let unit = 'date string';
        if (isNumeric) unit = Math.abs(Number(input.value.trim())) >= 1e11 ? 'milliseconds' : 'seconds';
        setStatus(status, 'Parsed as ' + unit + ' · updates live', 'ok');
      }
      input.addEventListener('input', update);

      const controls = el('div', { class: 'tool-controls' },
        input,
        button('Now', () => { input.value = String(Math.floor(Date.now() / 1000)); update(); }, { variant: 'primary' }),
        button('Clear', () => { input.value = ''; update(); input.focus(); }, { variant: 'ghost' }));

      panel.append(el('div', { class: 'tool' },
        controls,
        shellCard('Result', null, true, el('div', { class: 'kv' }, rows)),
        status));
      update();
    }
  });

  /* 9. Regex Tester */
  TOOLS.push({
    id: 'regex', name: 'Regex Tester', glyph: '.*', group: 'Text',
    keywords: 'regex regular expression test match groups pattern flags',
    desc: 'Test JavaScript regular expressions with live highlighting and capture groups.',
    render(panel) {
      const pattern = el('input', { class: 'txt pattern', type: 'text', spellcheck: 'false', value: '0x[0-9a-f]+', placeholder: 'Regular expression…', 'aria-label': 'Regular expression' });
      const flags = el('input', { class: 'txt flags', type: 'text', spellcheck: 'false', value: 'gi', placeholder: 'flags', 'aria-label': 'Flags' });
      const text = textareaEl({ value: 'Hex on the wire: 0xDEADBEEF and 0xc0ffee\nCareful: 0xPwnd is not hex\nValid: 0x1, 0x2, 0x42', placeholder: 'Test string…', style: 'min-height: 110px', 'aria-label': 'Test string' });
      const view = el('div', { class: 'regex-view', 'aria-label': 'Highlighted matches' });
      const list = el('div', { class: 'list' });
      const status = statusLine();
      let cancelRun = () => {};

      function renderResult(res, marked, src, activeFlags) {
        if (!res.ok) {
          view.textContent = src;
          setStatus(status, res.error, 'error');
          return;
        }
        view.textContent = '';
        let pos = 0;
        for (const m of marked || res.value.matches) {
          if (!m.match.length) continue;
          if (m.index > pos) view.append(document.createTextNode(src.slice(pos, m.index)));
          view.append(el('mark', { text: m.match }));
          pos = m.index + m.match.length;
        }
        if (pos < src.length) view.append(document.createTextNode(src.slice(pos)));
        if (!src) view.append(document.createTextNode('Nothing to test yet.'));

        res.value.matches.forEach((m, i) => {
          const groups = m.groups.length
            ? 'groups  ' + m.groups.map((g, gi) => '$' + (gi + 1) + ' = ' + (g === null ? 'undefined' : JSON.stringify(g))).join('   ') +
              (m.named ? '   ' + Object.entries(m.named).map(([k, v]) => k + ' = ' + JSON.stringify(v)).join('   ') : '')
            : null;
          list.append(el('div', { class: 'match-row' },
            el('span', { class: 'match-idx', text: '#' + (i + 1) }),
            el('div', { class: 'match-body' },
              el('div', { class: 'match-text', text: m.match === '' ? '(empty match)' : m.match }),
              el('div', { class: 'match-meta', text: 'index ' + m.index + ' · length ' + m.match.length }),
              groups ? el('div', { class: 'match-groups', text: groups }) : null)));
        });
        if (!res.value.matches.length) {
          list.append(el('div', { class: 'list-row' }, el('span', { class: 'list-value', style: 'color: var(--muted); font-family: var(--sans); font-size: 13px', text: 'No matches in this test string.' })));
        }
        const count = res.value.count;
        setStatus(status, count + (count === 1 ? ' match' : ' matches') + ' · flags "' + activeFlags + '"' + (res.value.truncated ? ' · truncated at 500' : ''), 'ok');
      }

      function run(input) {
        let url;
        let worker;
        try {
          url = URL.createObjectURL(new Blob([K.regexWorkerSource()], { type: 'text/javascript' }));
          worker = new Worker(url);
        } catch {
          if (url) URL.revokeObjectURL(url);
          setStatus(status, 'Regex testing requires browser worker support.', 'error');
          return;
        }

        function cancel() {
          clearTimeout(timeout);
          worker.terminate();
          URL.revokeObjectURL(url);
          cancelRun = () => {};
        }

        function finish(result, highlight) {
          if (cancelRun !== cancel) return;
          cancel();
          renderResult(result, highlight, input.text, input.flags);
        }

        const timeout = setTimeout(() => {
          finish({ ok: false, error: 'Match took too long. Try a shorter test string or simpler pattern.' });
        }, 1000);
        cancelRun = cancel;
        worker.onmessage = ({ data }) => finish(data.result, data.highlight);
        worker.onerror = (event) => {
          event.preventDefault();
          finish({ ok: false, error: 'Could not start the regex worker.' });
        };
        worker.postMessage(input);
      }

      function update() {
        cancelRun();
        list.textContent = '';
        view.textContent = '';
        const input = { pattern: pattern.value, flags: flags.value, text: text.value };
        if (input.pattern.length > 4096 || input.text.length > 65536) {
          setStatus(status, 'Use a pattern of at most 4,096 and a test string of at most 65,536 UTF-16 code units.', 'error');
          return;
        }
        setStatus(status, 'Testing…');
        const delay = setTimeout(() => {
          cancelRun = () => {};
          run(input);
        }, 120);
        cancelRun = () => clearTimeout(delay);
      }
      pattern.addEventListener('input', update);
      flags.addEventListener('input', update);
      text.addEventListener('input', update);

      const controls = el('div', { class: 'tool-controls' },
        el('span', { class: 'note', text: 'Pattern' }),
        pattern,
        flags,
        el('span', { class: 'spacer' }),
        button('Clear text', () => { text.value = ''; update(); text.focus(); }, { variant: 'ghost' }));

      panel.append(el('div', { class: 'tool' },
        controls,
        status,
        el('div', { class: 'split' },
          shellCard('Test string', null, true, text),
          shellCard('Highlight', null, true, view)),
        shellCard('Matches', null, true, list)));
      update();
      return () => cancelRun();
    }
  });

  /* 10. Case Converter */
  TOOLS.push({
    id: 'case', name: 'Case Converter', glyph: 'Aa', group: 'Text',
    keywords: 'case camel pascal snake kebab title upper lower constant dot',
    desc: 'Convert text between camelCase, snake_case, kebab-case, CONSTANT_CASE and more.',
    render(panel) {
      const input = textareaEl({ value: 'hello world_from fooBar', placeholder: 'Type text to convert…', style: 'min-height: 160px', 'aria-label': 'Text to convert' });
      const output = el('pre', { class: 'code wrap', style: 'min-height: 160px', 'aria-label': 'Converted text' });
      const modes = [
        ['upper', 'UPPER CASE'], ['lower', 'lower case'], ['title', 'Title Case'], ['sentence', 'Sentence case'],
        ['camel', 'camelCase'], ['pascal', 'PascalCase'], ['snake', 'snake_case'], ['kebab', 'kebab-case'],
        ['constant', 'CONSTANT_CASE'], ['dot', 'dot.case']
      ];
      let active = 'camel';
      const grid = el('div', { class: 'case-grid' });
      const buttons = modes.map(([id, label]) => {
        const b = el('button', { type: 'button', class: 'case-btn' + (id === active ? ' active' : ''), text: label });
        b.addEventListener('click', () => { active = id; update(); });
        grid.append(b);
        return b;
      });
      function update() {
        buttons.forEach((b, i) => b.classList.toggle('active', modes[i][0] === active));
        output.textContent = K.convertCase(input.value, active);
      }
      input.addEventListener('input', update);

      panel.append(el('div', { class: 'tool' },
        el('div', { class: 'tool-controls' },
          el('span', { class: 'note', text: 'Pick a target style — the result updates live.' }),
          el('span', { class: 'spacer' }),
          copyBtn(() => output.textContent, { label: 'Copy result', ariaLabel: 'Copy converted text' })),
        grid,
        el('div', { class: 'split' },
          shellCard('Input', null, true, input),
          shellCard('Output', null, true, output)),
        statusLine()));
      update();
    }
  });

  /* 11. Diff */
  TOOLS.push({
    id: 'diff', name: 'Text Diff', glyph: '±', group: 'Text',
    keywords: 'diff compare text lines changes lcs patch',
    desc: 'Compare two blocks of text line by line with a classic LCS diff.',
    render(panel) {
      const left = textareaEl({ value: 'function greet(name) {\n  console.log("hello " + name);\n  return true;\n}\n\ngreet("world");', placeholder: 'Original text…', style: 'min-height: 150px', 'aria-label': 'Original text' });
      const right = textareaEl({ value: 'function greet(name) {\n  console.log(`hello ${name}`);\n  return true;\n}\n\ngreet("0xPwnd");\n// done', placeholder: 'Changed text…', style: 'min-height: 150px', 'aria-label': 'Changed text' });
      const view = el('div', { class: 'diff-view', 'aria-label': 'Line diff' });
      const chips = el('div', { class: 'diff-stats' });

      const update = debounce(function () {
        const res = K.diffLines(left.value, right.value);
        view.textContent = '';
        chips.textContent = '';
        if (!res.ok) {
          view.append(el('span', { class: 'diff-line diff-del', text: res.error }));
          return;
        }
        const prefix = { equal: '  ', add: '+ ', del: '- ' };
        for (const op of res.value.ops) {
          view.append(el('span', { class: 'diff-line diff-' + op.type, text: prefix[op.type] + op.line }));
        }
        chips.append(
          el('span', { class: 'chip good', text: '+' + res.value.stats.added }),
          el('span', { class: 'chip bad', text: '−' + res.value.stats.removed }),
          el('span', { class: 'chip', text: res.value.stats.unchanged + ' unchanged' }));
      }, 60);
      left.addEventListener('input', update);
      right.addEventListener('input', update);

      panel.append(el('div', { class: 'tool' },
        el('div', { class: 'split' },
          shellCard('Original', null, true, left),
          shellCard('Changed', null, true, right)),
        shellCard('Diff', [chips], true, view)));
      update();
    }
  });

  /* 12. Base Converter */
  TOOLS.push({
    id: 'base', name: 'Base Converter', glyph: '10', group: 'Convert',
    keywords: 'base convert binary octal decimal hex radix number bigint',
    desc: 'Convert numbers between binary, octal, decimal, hexadecimal and base 36 — with BigInt precision.',
    render(panel) {
      const input = el('input', { class: 'txt grow', type: 'text', spellcheck: 'false', value: '255', placeholder: '255 or ff or 11111111', 'aria-label': 'Value to convert' });
      const from = el('select', { class: 'txt', style: 'width: 190px', 'aria-label': 'Input base' },
        el('option', { value: '2', text: 'Base 2 — binary' }),
        el('option', { value: '8', text: 'Base 8 — octal' }),
        el('option', { value: '10', text: 'Base 10 — decimal', selected: true }),
        el('option', { value: '16', text: 'Base 16 — hex' }),
        el('option', { value: '36', text: 'Base 36' }));
      const status = statusLine();
      const targets = [['Binary (2)', 2], ['Octal (8)', 8], ['Decimal (10)', 10], ['Hexadecimal (16)', 16], ['Base 36', 36]];
      const values = {};
      const rows = targets.map(([label, base]) => {
        const val = el('span', { class: 'kv-value mono-break', text: '—' });
        values[base] = val;
        return el('div', { class: 'kv-row' },
          el('span', { class: 'kv-label', text: label }),
          val,
          copyBtn(() => (val.textContent === '—' ? '' : val.textContent), { ariaLabel: 'Copy ' + label }));
      });

      function update() {
        let ok = true;
        let firstError = '';
        for (const [, base] of targets) {
          const res = K.convertBase(input.value, from.value, base);
          if (!res.ok) { ok = false; firstError = res.error; values[base].textContent = '—'; }
          else values[base].textContent = res.value;
        }
        if (!ok) setStatus(status, firstError, 'error');
        else setStatus(status, 'Valid base-' + from.value + ' number · converted with BigInt (no precision loss)', 'ok');
      }
      input.addEventListener('input', update);
      from.addEventListener('change', update);

      const controls = el('div', { class: 'tool-controls' },
        input,
        el('label', { class: 'check' }, 'from'),
        from,
        el('span', { class: 'spacer' }),
        button('Clear', () => { input.value = ''; update(); input.focus(); }, { variant: 'ghost' }));

      panel.append(el('div', { class: 'tool' },
        controls,
        shellCard('Converted', null, true, el('div', { class: 'kv' }, rows)),
        status));
      update();
    }
  });

  /* 13. Color Studio */
  TOOLS.push({
    id: 'color', name: 'Color Studio', glyph: '◐', group: 'Convert',
    keywords: 'color hex rgb hsl contrast wcag accessibility convert',
    desc: 'Convert HEX, RGB and HSL colors and check WCAG contrast against black and white.',
    render(panel) {
      const input = el('input', { class: 'txt grow', type: 'text', spellcheck: 'false', value: '#c2401f', placeholder: '#c2401f, rgb(194, 64, 31), hsl(12, 72%, 44%)', 'aria-label': 'Color value' });
      const status = statusLine();
      const swatch = el('div', { class: 'swatch', 'aria-label': 'Color preview' });
      const values = {};
      const defs = [['HEX', 'hex'], ['RGB', 'rgb'], ['HSL', 'hsl']];
      const rows = defs.map(([label, key]) => {
        const val = el('span', { class: 'kv-value mono-break', text: '—' });
        values[key] = val;
        return el('div', { class: 'kv-row' },
          el('span', { class: 'kv-label', text: label }),
          val,
          copyBtn(() => (val.textContent === '—' ? '' : val.textContent), { ariaLabel: 'Copy ' + label }));
      });
      const contrast = {};
      const contrastCards = [['onBlack', 'On black'], ['onWhite', 'On white']].map(([key, who]) => {
        const ratio = el('div', { class: 'ratio', text: '—' });
        const chip = el('span', { class: 'chip', text: '—' });
        contrast[key] = { ratio, chip };
        return el('div', { class: 'contrast-card' },
          el('div', null, el('div', { class: 'who', text: who }), ratio),
          chip);
      });

      function update() {
        const res = K.colorInfo(input.value);
        if (!res.ok) {
          swatch.style.background = 'repeating-linear-gradient(45deg, #eae4d6, #eae4d6 8px, #d6cebc 8px, #d6cebc 16px)';
          defs.forEach(([, key]) => { values[key].textContent = '—'; });
          ['onBlack', 'onWhite'].forEach((key) => { contrast[key].ratio.textContent = '—'; contrast[key].chip.textContent = '—'; contrast[key].chip.className = 'chip'; });
          setStatus(status, res.error, 'error');
          return;
        }
        const v = res.value;
        swatch.style.background = v.hex;
        defs.forEach(([, key]) => { values[key].textContent = v[key]; });
        ['onBlack', 'onWhite'].forEach((key) => {
          const info = v[key];
          contrast[key].ratio.textContent = info.ratio.toFixed(2) + ' : 1';
          contrast[key].chip.textContent = info.wcag.label;
          contrast[key].chip.className = 'chip ' + (info.wcag.aaa ? 'good' : info.wcag.aa ? 'good' : info.wcag.label === 'AA Large' ? 'warn' : 'bad');
        });
        setStatus(status, 'Relative luminance ' + v.luminance.toFixed(4) + ' · contrast per WCAG 2.1', 'ok');
      }
      input.addEventListener('input', update);

      const controls = el('div', { class: 'tool-controls' },
        input,
        copyBtn(() => (values.hex.textContent === '—' ? '' : values.hex.textContent), { label: 'Copy HEX', ariaLabel: 'Copy hex color' }));

      panel.append(el('div', { class: 'tool' },
        controls,
        el('div', { class: 'split' },
          shellCard('Preview', null, false, swatch),
          shellCard('Formats', null, true, el('div', { class: 'kv' }, rows))),
        el('div', { class: 'split' }, contrastCards),
        status));
      update();
    }
  });

  /* 14. Text Stats */
  TOOLS.push({
    id: 'text', name: 'Text Stats', glyph: '¶', group: 'Text',
    keywords: 'text count words characters lines sentences reading time bytes',
    desc: 'Count words, characters, sentences, bytes and estimate reading time.',
    render(panel) {
      const input = textareaEl({ value: '0xKit is a tiny offline dev toolbox. Everything runs in your browser, so your data never touches a server.\n\nFast, private, and zero dependencies.', placeholder: 'Paste or type text…', style: 'min-height: 170px', 'aria-label': 'Text to analyze' });
      const defs = [
        ['Words', 'words'], ['Characters', 'chars'], ['No spaces', 'charsNoSpaces'], ['Lines', 'lines'],
        ['Sentences', 'sentences'], ['Paragraphs', 'paragraphs'], ['Reading time', 'reading'], ['Speaking time', 'speaking'], ['Bytes', 'bytes']
      ];
      const cells = {};
      const grid = el('div', { class: 'stats-grid' });
      defs.forEach(([label, key]) => {
        const v = el('div', { class: 'v', text: '0' });
        cells[key] = v;
        grid.append(el('div', { class: 'stat-card' }, v, el('div', { class: 'l', text: label })));
      });
      function update() {
        const s = K.textStats(input.value);
        cells.words.textContent = String(s.words);
        cells.chars.textContent = String(s.chars);
        cells.charsNoSpaces.textContent = String(s.charsNoSpaces);
        cells.lines.textContent = String(s.lines);
        cells.sentences.textContent = String(s.sentences);
        cells.paragraphs.textContent = String(s.paragraphs);
        cells.reading.textContent = s.words ? formatDuration(s.readingMinutes) : '0s';
        cells.speaking.textContent = s.words ? formatDuration(s.speakingMinutes) : '0s';
        cells.bytes.textContent = formatBytes(s.bytes);
      }
      input.addEventListener('input', update);

      const controls = el('div', { class: 'tool-controls' },
        el('span', { class: 'note', text: 'Counts update as you type — 230 wpm reading, 130 wpm speaking.' }),
        el('span', { class: 'spacer' }),
        copyBtn(() => {
          const s = K.textStats(input.value);
          return s.words + ' words, ' + s.chars + ' characters, ' + s.lines + ' lines, ' + s.bytes + ' bytes';
        }, { label: 'Copy summary', ariaLabel: 'Copy text summary' }),
        button('Clear', () => { input.value = ''; update(); input.focus(); }, { variant: 'ghost' }));

      panel.append(el('div', { class: 'tool' },
        controls,
        shellCard('Input', null, true, input),
        grid));
      update();
    }
  });

  /* Navigation + boot ---------------------------------------------------- */

  let activeId = null;
  let disposeTool;

  function renderNav(filter) {
    const nav = $('#nav');
    nav.textContent = '';
    const q = String(filter || '').trim().toLowerCase();
    const parts = q.split(/\s+/).filter(Boolean);
    const groups = [];
    for (const tool of TOOLS) {
      const haystack = (tool.name + ' ' + tool.desc + ' ' + tool.keywords + ' ' + tool.group + ' ' + tool.id).toLowerCase();
      if (parts.length && !parts.every((p) => haystack.includes(p))) continue;
      let group = groups.find((g) => g.name === tool.group);
      if (!group) { group = { name: tool.group, tools: [] }; groups.push(group); }
      group.tools.push(tool);
    }
    if (!groups.length) {
      nav.append(el('div', { class: 'nav-empty', text: 'No tools match "' + filter + '".' }));
      return;
    }
    for (const group of groups) {
      const items = el('div', { class: 'nav-items' });
      for (const tool of group.tools) {
        const isActive = tool.id === activeId;
        items.append(el('button', {
          type: 'button',
          class: 'nav-item' + (isActive ? ' active' : ''),
          'aria-current': isActive ? 'page' : null,
          onclick: () => selectTool(tool.id)
        }, el('span', { class: 'nav-glyph', 'aria-hidden': 'true', text: tool.glyph }), tool.name));
      }
      nav.append(el('div', { class: 'nav-group' }, el('div', { class: 'nav-group-label', text: group.name }), items));
    }
  }

  function selectTool(id, opts) {
    const tool = TOOLS.find((t) => t.id === id) || TOOLS.find((t) => t.id === 'json');
    activeId = tool.id;
    $('#toolName').textContent = tool.name;
    $('#toolDesc').textContent = tool.desc;
    $('#toolGlyph').textContent = tool.glyph;
    $('#toolGroup').textContent = tool.group;
    const panel = $('#panel');
    disposeTool?.();
    disposeTool = undefined;
    panel.textContent = '';
    try {
      disposeTool = tool.render(panel);
    } catch (err) {
      console.error(err);
      panel.append(el('pre', { class: 'code', text: 'Something went wrong while rendering this tool:\n' + err.message }));
    }
    renderNav($('#search').value);
    try { history.replaceState(null, '', '#' + tool.id); } catch (e) { /* file:// */ }
    document.title = tool.name + ' — 0xKit';
    const main = $('.main');
    if (main && !(opts && opts.keepScroll)) main.scrollTop = 0;
  }

  function init() {
    const search = $('#search');
    search.setAttribute('placeholder', 'Search ' + TOOLS.length + ' tools…');
    search.addEventListener('input', () => renderNav(search.value));
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { search.value = ''; renderNav(''); search.blur(); }
      if (e.key === 'Enter') {
        const first = $('#nav .nav-item');
        if (first) first.click();
      }
    });
    document.addEventListener('keydown', (e) => {
      const target = e.target;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        search.focus();
        search.select();
      }
    });
    window.addEventListener('hashchange', () => {
      const id = location.hash.replace(/^#/, '');
      if (id && id !== activeId && TOOLS.some((t) => t.id === id)) selectTool(id);
    });
    const initial = location.hash.replace(/^#/, '');
    selectTool(TOOLS.some((t) => t.id === initial) ? initial : 'json');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
