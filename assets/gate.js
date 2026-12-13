/* 더현장 경매임장센터 — 인증형 자료실 공통 스크립트
 * 데이터는 PBKDF2(SHA-256)로 키를 만들고 AES-GCM으로 암호화해 두었습니다.
 * 비밀번호는 이 파일 어디에도 저장하지 않으며, 화면에서 입력받아 그 자리에서만 복호화합니다.
 */
(function () {
  'use strict';

  const B64 = {
    toBytes(b64) {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
  };

  async function deriveKey(password, salt, iter) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: iter || 310000, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
  }

  async function decrypt(payload, password) {
    if (!window.crypto || !crypto.subtle) {
      throw new Error('이 브라우저에서는 암호화 자료를 열 수 없습니다. 최신 브라우저로 열어 주세요.');
    }
    const key = await deriveKey(password, B64.toBytes(payload.salt), payload.iter);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: B64.toBytes(payload.iv) },
      key,
      B64.toBytes(payload.ct)
    );
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }

  const won = (n) => (n === null || n === undefined || isNaN(n)) ? '—' : Math.round(n).toLocaleString('ko-KR');

  function daysLeft(deadline) {
    const m = /(\d{4})-(\d{2})-(\d{2})/.exec(deadline || '');
    if (!m) return null;
    const dt = new Date(+m[1], +m[2] - 1, +m[3], 23, 59, 59);
    return dt - new Date();
  }

  function ddayLabel(deadline) {
    const diff = daysLeft(deadline);
    if (diff === null) return '';
    if (diff <= 0) return '마감';
    const days = Math.floor(diff / 86400000);
    return 'D-' + Math.max(1, days);
  }

  /** 인증 게이트: 성공하면 onReady(data) */
  function mountGate(opts) {
    const form = document.getElementById(opts.formId);
    const input = document.getElementById(opts.inputId);
    const btn = document.getElementById(opts.buttonId);
    const msg = document.getElementById(opts.msgId);
    const gate = document.getElementById(opts.gateId);
    const content = document.getElementById(opts.contentId);

    async function tryOpen() {
      const pw = (input.value || '').trim();
      if (!pw) { msg.textContent = '비밀번호를 입력해 주세요.'; msg.className = 'gate-msg'; return; }
      btn.disabled = true;
      msg.textContent = '확인 중…';
      msg.className = 'gate-msg ok';
      try {
        const res = await fetch(opts.dataUrl, { cache: 'no-store' });
        if (!res.ok) throw new Error('자료를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
        const payload = await res.json();
        const data = await decrypt(payload, pw);
        gate.classList.add('hidden');
        content.classList.remove('hidden');
        msg.textContent = '';
        opts.onReady(data);
      } catch (err) {
        msg.textContent = (err && err.message && /불러오지|브라우저/.test(err.message))
          ? err.message
          : '비밀번호가 맞지 않습니다. 다시 확인해 주세요.';
        msg.className = 'gate-msg';
        input.value = '';
        input.focus();
      } finally {
        btn.disabled = false;
      }
    }

    form.addEventListener('submit', function (e) { e.preventDefault(); tryOpen(); });
    return { tryOpen };
  }

  window.ThxGate = { decrypt, mountGate, won, ddayLabel, daysLeft };
})();
