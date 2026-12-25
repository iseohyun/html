/* Common GUI 아래 서랍(BottomSheet) · 범용 <dialog> 모달 코어 · v0.8.0
   sheet.css와 함께 사용한다. 어느 앱에서나 이 파일을 그대로 가져다 쓰고 고치지 않는다.
   제공:
     - CgSheet.openBottomSheet(opts)  : 2단(peek/open) 드래그·휠·ResizeObserver·LIFO Esc 아래 서랍
     - CgSheet.confirmDialog(opts)    : window.confirm() 대체 확인 모달 (위험 동작 재입력 검증 지원)
     - CgSheet.promptDialog(opts)     : window.prompt() 대체 입력 모달
     - CgSheet.openDetailDialog(opts) : 키보드 격리·해시 이동 자동 닫기 범용 상세 <dialog> */
window.CgSheet = (function () {
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ESC[c]);
  const INTERACTIVE = "button,a,input,select,textarea,summary,label,[contenteditable='true']";

  function registerLayer(onClose) {
    if (window.CgShell && typeof window.CgShell.pushLayer === "function") {
      return window.CgShell.pushLayer(onClose);
    }
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); onClose(); } };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (prevFocus && prevFocus.isConnected) { try { prevFocus.focus(); } catch (e) {} }
    };
  }

  function openBottomSheet(opts) {
    opts = opts || {};
    const backdrop = document.createElement("div");
    backdrop.className = "cg-bs-backdrop";
    const sheet = document.createElement("section");
    sheet.className = "cg-bs-sheet";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    if (opts.title) sheet.setAttribute("aria-label", opts.title);

    sheet.innerHTML = `
      <div class="cg-bs-handle" aria-hidden="true"></div>
      <div class="cg-bs-head">
        <span class="cg-bs-title">${esc(opts.title || "")}</span>
        <div class="cg-bs-head-actions">
          ${opts.headActionsHtml || ""}
          <button type="button" class="cg-icon-btn cg-bs-close" aria-label="닫기" title="닫기">×</button>
        </div>
      </div>
      <div class="cg-bs-body"></div>
      ${opts.footHtml ? `<div class="cg-bs-foot">${opts.footHtml}</div>` : ""}
    `;
    const bodyEl = sheet.querySelector(".cg-bs-body");
    if (opts.content instanceof Node) bodyEl.appendChild(opts.content);
    else if (typeof opts.html === "string") bodyEl.innerHTML = opts.html;

    document.body.appendChild(backdrop);
    document.body.appendChild(sheet);

    let state = opts.peek ? "peek" : "open";
    let peekOff = 0;
    let closed = false;
    let ro = null;

    function measurePeek() {
      if (!opts.peek || closed) { peekOff = 0; return; }
      const h = sheet.getBoundingClientRect().height;
      const peekH = typeof opts.peekHeight === "number" ? opts.peekHeight : Math.round(window.innerHeight * 0.44);
      peekOff = Math.max(0, h - peekH);
      if (peekOff <= 4) state = "open";
      sheet.style.setProperty("--bs-offset", state === "peek" ? `${peekOff}px` : "0px");
    }

    function setExpanded(exp) {
      state = exp || peekOff <= 4 ? "open" : "peek";
      sheet.style.setProperty("--bs-offset", state === "peek" ? `${peekOff}px` : "0px");
    }

    let releaseLayer = () => {};
    function close() {
      if (closed) return;
      closed = true;
      releaseLayer();
      if (ro) { ro.disconnect(); ro = null; }
      backdrop.classList.remove("is-open");
      sheet.classList.remove("is-open");
      setTimeout(() => { backdrop.remove(); sheet.remove(); }, 220);
      if (typeof opts.onClose === "function") opts.onClose();
    }
    releaseLayer = registerLayer(close);

    backdrop.addEventListener("click", close);
    sheet.querySelector(".cg-bs-close").addEventListener("click", close);

    // PC에서 peek 상태일 때 마우스 휠로 자연스럽게 2단 펼침
    sheet.addEventListener("wheel", e => {
      if (state === "peek" && e.deltaY > 12) setExpanded(true);
    }, { passive: true });

    // 포인터 드래그(peek↔open 전환, 90px 이상 내리면 닫힘, scrollTop>0 시 스크롤 양보)
    let drag = null;
    let justDragged = false;
    sheet.addEventListener("pointerdown", e => {
      const onHandle = !!e.target.closest(".cg-bs-handle");
      if (!onHandle && e.target.closest(INTERACTIVE)) return;
      if (!onHandle && state === "open" && bodyEl.scrollTop > 0) return;
      drag = { y0: e.clientY, base: state === "peek" ? peekOff : 0, dy: 0 };
      sheet.classList.add("is-dragging");
    });
    window.addEventListener("pointermove", e => {
      if (!drag) return;
      drag.dy = e.clientY - drag.y0;
      const next = Math.max(0, drag.base + drag.dy);
      sheet.style.setProperty("--bs-offset", `${next}px`);
    });
    const endDrag = () => {
      if (!drag) return;
      const dy = drag.dy;
      drag = null;
      sheet.classList.remove("is-dragging");
      if (Math.abs(dy) > 6) justDragged = true;
      setTimeout(() => { justDragged = false; }, 120);
      if (dy > 90) close();
      else if (dy < -40 && state === "peek") setExpanded(true);
      else if (dy > 40 && state === "open" && peekOff > 4) setExpanded(false);
      else setExpanded(state === "open");
    };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    sheet.querySelector(".cg-bs-handle").addEventListener("click", () => {
      if (justDragged || peekOff <= 4) return;
      setExpanded(state !== "open");
    });

    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(measurePeek);
      ro.observe(sheet);
    }
    requestAnimationFrame(() => {
      measurePeek();
      backdrop.classList.add("is-open");
      sheet.classList.add("is-open");
    });

    return { sheet, body: bodyEl, close, setExpanded };
  }

  function isolateDialogKeys(dlg) {
    // 모달이 열린 동안 단일 문자 전역 단축키 충돌 차단 (Escape · Tab은 정상 통과)
    dlg.addEventListener("keydown", e => {
      if (e.key !== "Escape" && e.key !== "Tab") e.stopPropagation();
    });
  }

  function openDetailDialog(opts) {
    opts = opts || {};
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dlg = document.createElement("dialog");
    dlg.className = "cg-dialog" + (opts.wide ? " is-wide" : "");
    dlg.innerHTML = `
      <div class="cg-dialog-wrap">
        <div class="cg-dialog-head">
          <span>${esc(opts.title || "")}</span>
          <button type="button" class="cg-icon-btn cg-dlg-close" aria-label="닫기" title="닫기">×</button>
        </div>
        <div class="cg-dialog-body"></div>
        ${opts.footHtml ? `<div class="cg-dialog-foot">${opts.footHtml}</div>` : ""}
      </div>
    `;
    const bodyEl = dlg.querySelector(".cg-dialog-body");
    if (opts.content instanceof Node) bodyEl.appendChild(opts.content);
    else if (typeof opts.html === "string") bodyEl.innerHTML = opts.html;

    isolateDialogKeys(dlg);
    document.body.appendChild(dlg);

    let closed = false;
    const onHash = () => close();
    function close() {
      if (closed) return;
      closed = true;
      window.removeEventListener("hashchange", onHash);
      try { if (dlg.open) dlg.close(); } catch (e) {}
      dlg.remove();
      if (prevFocus && prevFocus.isConnected) { try { prevFocus.focus(); } catch (e) {} }
      if (typeof opts.onClose === "function") opts.onClose();
    }
    window.addEventListener("hashchange", onHash);
    dlg.addEventListener("cancel", e => { e.preventDefault(); close(); });
    dlg.addEventListener("click", e => {
      if (e.target === dlg) close();
      if (e.target.closest("a[href^='#']")) close();
    });
    dlg.querySelector(".cg-dlg-close").addEventListener("click", close);
    dlg.showModal();
    return { dialog: dlg, body: bodyEl, close };
  }

  function confirmDialog(opts) {
    opts = opts || {};
    return new Promise(resolve => {
      const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const requireText = typeof opts.requireText === "string" && opts.requireText.length ? opts.requireText : "";
      const dlg = document.createElement("dialog");
      dlg.className = "cg-dialog";
      dlg.innerHTML = `
        <form method="dialog" class="cg-dialog-wrap">
          <div class="cg-dialog-head"><span>${esc(opts.title || "확인")}</span></div>
          <div class="cg-dialog-body">
            <div>${esc(opts.message || "")}</div>
            ${requireText ? `<input type="text" class="cg-dialog-input" placeholder="${esc(requireText)}" autocomplete="off">` : ""}
          </div>
          <div class="cg-dialog-foot">
            <button type="button" class="cg-dialog-btn cg-dlg-cancel">${esc(opts.cancelText || "취소")}</button>
            <button type="submit" class="cg-dialog-btn ${opts.danger ? "is-danger" : "is-primary"} cg-dlg-ok"${requireText ? " disabled" : ""}>${esc(opts.confirmText || "확인")}</button>
          </div>
        </form>
      `;
      isolateDialogKeys(dlg);
      document.body.appendChild(dlg);
      const okBtn = dlg.querySelector(".cg-dlg-ok");
      const inp = dlg.querySelector(".cg-dialog-input");
      if (inp && requireText) {
        inp.addEventListener("input", () => { okBtn.disabled = inp.value.trim() !== requireText; });
      }
      let settled = false;
      const finish = val => {
        if (settled) return;
        settled = true;
        try { if (dlg.open) dlg.close(); } catch (e) {}
        dlg.remove();
        if (prevFocus && prevFocus.isConnected) { try { prevFocus.focus(); } catch (e) {} }
        resolve(val);
      };
      dlg.addEventListener("cancel", e => { e.preventDefault(); finish(false); });
      dlg.addEventListener("click", e => { if (e.target === dlg) finish(false); });
      dlg.querySelector(".cg-dlg-cancel").addEventListener("click", () => finish(false));
      dlg.querySelector("form").addEventListener("submit", e => {
        e.preventDefault();
        if (requireText && (!inp || inp.value.trim() !== requireText)) return;
        finish(true);
      });
      dlg.showModal();
      if (inp) inp.focus();
    });
  }

  function promptDialog(opts) {
    opts = opts || {};
    return new Promise(resolve => {
      const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const dlg = document.createElement("dialog");
      dlg.className = "cg-dialog";
      dlg.innerHTML = `
        <form method="dialog" class="cg-dialog-wrap">
          <div class="cg-dialog-head"><span>${esc(opts.title || "입력")}</span></div>
          <div class="cg-dialog-body">
            ${opts.message ? `<div>${esc(opts.message)}</div>` : ""}
            <input type="${esc(opts.inputType || "text")}" class="cg-dialog-input" value="${esc(opts.defaultValue || "")}" placeholder="${esc(opts.placeholder || "")}" autocomplete="off">
          </div>
          <div class="cg-dialog-foot">
            <button type="button" class="cg-dialog-btn cg-dlg-cancel">${esc(opts.cancelText || "취소")}</button>
            <button type="submit" class="cg-dialog-btn is-primary">${esc(opts.confirmText || "확인")}</button>
          </div>
        </form>
      `;
      isolateDialogKeys(dlg);
      document.body.appendChild(dlg);
      const inp = dlg.querySelector(".cg-dialog-input");
      let settled = false;
      const finish = val => {
        if (settled) return;
        settled = true;
        try { if (dlg.open) dlg.close(); } catch (e) {}
        dlg.remove();
        if (prevFocus && prevFocus.isConnected) { try { prevFocus.focus(); } catch (e) {} }
        resolve(val);
      };
      dlg.addEventListener("cancel", e => { e.preventDefault(); finish(null); });
      dlg.addEventListener("click", e => { if (e.target === dlg) finish(null); });
      dlg.querySelector(".cg-dlg-cancel").addEventListener("click", () => finish(null));
      dlg.querySelector("form").addEventListener("submit", e => { e.preventDefault(); finish(inp.value); });
      dlg.showModal();
      inp.focus();
      inp.select();
    });
  }

  return { openBottomSheet, openDetailDialog, confirmDialog, promptDialog };
})();
