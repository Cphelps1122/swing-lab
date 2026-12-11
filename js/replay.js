/* Swing Lab replay player: pause, slow motion, frame stepping, reverse, fast forward, a scrubber with
   markers, jump-to buttons and a swing loop, for the overlay videos Swing Lab records.

   SLReplay.create(src, {poster, play}) returns an element.
   play (saved with each swing/pitch; older records have none):
     real   video seconds per real-world second (the overlay is recorded slowed down; 4 = recorded at 1/4 speed)
     step   video seconds per frame of the original clip
     dur    video length in seconds (MediaRecorder WebM files can report no duration)
     marks  [{t, label, kind}]  kind: "pitch" | "load" | "stride" | "plant" | "swing" | "contact" | "release" | "catch" | "full"   (t in video seconds)
            load/stride/plant/swing/contact/release also draw the phase strip: colored stretches under the scrubber
            with how long each part of the swing or delivery took in real time
     loop   [a, b]  the part to loop (video seconds)
*/
(function () {
  const SPEEDS = [0.1, 0.25, 0.5, 1, 2];
  const COL = { pitch: "#e8c800", load: "#4fb3ff", stride: "#ff9f1c", plant: "#ff6b3d", swing: "#ff4fd8", contact: "#22b24c", release: "#e8c800", catch: "#22b24c", full: "#8aa0b8" };
  // phase strip: each stretch is named for where it starts and runs to the next phase mark
  const PH = { load: "Load", stride: "Stride", plant: "Foot down", swing: "Swing" };
  const PH_END = { contact: 1, release: 1 };
  const ICON = {
    back1s: '<path d="M11 6v12l-8.5-6zM20 6v12l-8.5-6z"/>',
    rev: '<path d="M17 5v14L6 12z"/>',
    stepB: '<path d="M6 5h2.5v14H6zM19 5v14L9.5 12z"/>',
    play: '<path d="M7 5v14l11-7z"/>',
    pause: '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>',
    stepF: '<path d="M15.5 5H18v14h-2.5zM5 5v14l9.5-7z"/>',
    ffw: '<path d="M3 6v12l8.5-6zM12 6v12l8.5-6z"/>',
    fwd1s: '<path d="M4 6v12l8.5-6zM13 6v12l8.5-6z"/><path d="M21 6h1.5v12H21z"/>'
  };
  let cssDone = false;
  function css() {
    if (cssDone) return; cssDone = true;
    const s = document.createElement("style");
    s.textContent = `
.slr{--slr-line:rgba(127,127,127,.35);--slr-key:currentColor;margin:0 0 10px}
.slr-screen{position:relative;background:#000;border-radius:8px;overflow:hidden}
.slr-screen video{width:100%;display:block;max-height:70vh;background:#000;object-fit:contain}
.slr-hud{position:absolute;left:8px;top:8px;display:flex;gap:6px;pointer-events:none;flex-wrap:wrap}
.slr-tag{background:rgba(0,0,0,.72);color:#fff;border-radius:6px;padding:2px 8px;font:600 14px/1.4 system-ui,sans-serif;font-variant-numeric:tabular-nums}
.slr-tag.c{background:#22b24c;color:#04140a;display:none}
.slr-load{position:absolute;inset:0;display:grid;place-items:center;color:#ddd;font-size:14px;pointer-events:none}
.slr-deck{border:1px solid var(--slr-line);border-radius:8px;margin-top:8px;padding:8px}
.slr-time{display:flex;justify-content:space-between;gap:8px;font-size:14px;font-variant-numeric:tabular-nums;margin:0 2px}
.slr-time em{font-style:normal;opacity:.7}
.slr-rail{position:relative;height:40px;touch-action:none;cursor:pointer}
.slr-rail .tr{position:absolute;left:0;right:0;top:17px;height:6px;border-radius:3px;background:var(--slr-line)}
.slr-rail .fi{position:absolute;left:0;top:17px;height:6px;border-radius:3px;background:currentColor;opacity:.85}
.slr-rail .lp{position:absolute;top:13px;height:14px;border-radius:3px;background:rgba(232,200,0,.35);display:none}
.slr-rail .mk{position:absolute;top:6px;width:3px;height:28px;border-radius:2px;transform:translateX(-1px)}
.slr-rail .kn{position:absolute;top:9px;width:22px;height:22px;border-radius:50%;background:currentColor;border:3px solid rgba(255,255,255,.9);transform:translateX(-11px);box-shadow:0 1px 4px rgba(0,0,0,.35)}
.slr-keys{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;margin-top:6px}
.slr button{font:inherit;color:inherit;min-height:44px;border-radius:8px;border:1px solid var(--slr-line);background:transparent;cursor:pointer}
.slr-keys button{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:3px 1px}
.slr-keys svg{width:22px;height:22px;fill:currentColor}
.slr-keys span{font-size:10.5px;opacity:.75;line-height:1.2}
.slr button.on{outline:2px solid #e8c800;outline-offset:-2px}
.slr-ph{position:relative;height:8px;margin:-6px 0 2px}
.slr-ph i{position:absolute;top:0;height:8px;border-radius:2px;opacity:.85}
.slr-tm{display:flex;gap:6px 12px;flex-wrap:wrap;margin-top:4px;font-size:12.5px}
.slr-tm span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.slr-tm span::before{content:"";width:9px;height:9px;border-radius:2px;background:var(--c)}
.slr-tm b{font-variant-numeric:tabular-nums}
.slr-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px;align-items:center}
.slr-row .lab{font-size:12.5px;opacity:.7;margin-right:2px}
.slr-row button{padding:0 11px;font-size:14px;font-weight:600}
.slr-row .sp{min-width:52px;font-variant-numeric:tabular-nums}
.slr button:focus-visible{outline:3px solid #e8c800;outline-offset:2px}
@media(max-width:600px){.slr-keys span{display:none}}`;
    document.head.appendChild(s);
  }
  const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  function create(src, opts) {
    css();
    opts = opts || {};
    const P = opts.play || {};
    const REAL = P.real > 0 ? P.real : 1;            // playbackRate that shows real-world speed
    const STEP = P.step > 0 ? P.step : 1 / 30;
    const marks = (P.marks || []).filter(m => Number.isFinite(m.t));
    const loopAB = P.loop && P.loop.length === 2 ? P.loop : null;
    const known = !!opts.play;                          // without metadata, speeds are video speeds

    const root = h("div", "slr");
    const screen = h("div", "slr-screen");
    const v = document.createElement("video");
    v.playsInline = true; v.muted = true; v.preload = "auto"; v.src = src; if (opts.poster) v.poster = opts.poster;
    const load = h("div", "slr-load", "Loading video…");
    const hud = h("div", "slr-hud"); const hSp = h("span", "slr-tag", "1×"), hFr = h("span", "slr-tag", ""), hC = h("span", "slr-tag c", "CONTACT");
    hud.append(hSp, hFr, hC); screen.append(v, load, hud);

    const deck = h("div", "slr-deck");
    const time = h("div", "slr-time"); const tNow = h("span", null, "0.00 s"), tPh = h("em", null, ""), tEnd = h("span", null, "");
    time.append(tNow, tPh, tEnd);
    const rail = h("div", "slr-rail"); rail.tabIndex = 0; rail.setAttribute("role", "slider"); rail.setAttribute("aria-label", "Scrub through the video");
    const tr = h("div", "tr"), lp = h("div", "lp"), fi = h("div", "fi"), kn = h("div", "kn");
    rail.append(tr, lp, fi);
    const mkEls = marks.map(m => { const e = h("div", "mk"); e.style.background = COL[m.kind] || "#fff"; e.title = m.label; rail.append(e); return e; });
    rail.append(kn);
    // phase strip: stretches between phase marks (Load → Stride → Foot down → Swing → Contact; pitching Stride → Foot down → Release)
    const phm = marks.filter(m => PH[m.kind] || PH_END[m.kind]).sort((a, b) => a.t - b.t);
    const phSeg = []; for (let i = 0; i < phm.length - 1; i++) if (PH[phm[i].kind] && phm[i + 1].t > phm[i].t) phSeg.push({ a: phm[i], b: phm[i + 1] });
    const phStrip = h("div", "slr-ph"), phTimes = h("div", "slr-tm");
    const phEls = phSeg.map(sg => { const e = h("i"); e.style.background = COL[sg.a.kind]; e.title = PH[sg.a.kind]; phStrip.append(e);
      const sec = (sg.b.t - sg.a.t) / (known ? REAL : 1); const lab = h("span"); lab.style.setProperty("--c", COL[sg.a.kind]);
      lab.append(PH[sg.a.kind] + (sg.a.kind === "plant" ? " → " + sg.b.label.toLowerCase() : "") + " ", h("b", null, sec.toFixed(2) + " s" + (known ? "" : " video"))); phTimes.append(lab); return e; });

    const keys = h("div", "slr-keys"); const B = {};
    const keyDefs = [["back1s", known ? "−0.25 s" : "−1 s"], ["rev", "Rewind"], ["stepB", "−1 frame"], ["play", "Play"], ["stepF", "+1 frame"], ["ffw", "Fast fwd"], ["fwd1s", known ? "+0.25 s" : "+1 s"]];
    for (const [id, lab] of keyDefs) { const b = h("button"); b.type = "button"; b.setAttribute("aria-label", lab); b.innerHTML = `<svg viewBox="0 0 24 24">${ICON[id]}</svg>`; const s = h("span", null, lab); b.append(s); B[id] = b; keys.append(b); }
    const spRow = h("div", "slr-row"); spRow.append(h("span", "lab", known ? "Speed (real time)" : "Speed"));
    const spBtns = SPEEDS.map(s => { const b = h("button", "sp", s + "×"); b.type = "button"; b.onclick = () => { ffSaved = null; setSpeed(s); }; spRow.append(b); return b; });
    const jRow = h("div", "slr-row"); jRow.append(h("span", "lab", "Jump to"));
    const jump = (label, fn) => { const b = h("button", null, label); b.type = "button"; b.onclick = fn; jRow.append(b); return b; };
    jump("Start", () => seek(0));
    for (const m of marks) jump(m.label, () => seek(m.t));
    let loopBtn = null;
    if (loopAB) { loopBtn = jump(opts.loopLabel || "Loop the swing", () => toggleLoop()); loopBtn.setAttribute("aria-pressed", "false"); }
    deck.append(time, rail); if (phSeg.length) deck.append(phStrip, phTimes); deck.append(keys, spRow, jRow);
    root.append(screen, deck);

    // ---- state
    let speed = 1, mode = "pause", loop = false, revBusy = false, last = 0, ffSaved = null, dragging = false, durFix = null;
    const dur = () => (isFinite(v.duration) && v.duration > 0 ? v.duration : (durFix || P.dur || 0));
    const rate = s => Math.max(0.0625, Math.min(16, s * REAL));
    function setSpeed(s) {
      speed = s; try { v.playbackRate = rate(s); } catch (e) { }
      spBtns.forEach((b, i) => b.classList.toggle("on", SPEEDS[i] === s));
      hSp.textContent = s + "×" + (known ? "" : " video"); B.ffw.classList.toggle("on", mode === "play" && s > 1);
    }
    function setMode(m) {
      mode = m;
      if (m === "play") { const p = v.play(); if (p && p.catch) p.catch(() => { }); } else v.pause();
      if (m === "rev") { last = performance.now(); requestAnimationFrame(revTick); }
      B.play.querySelector("svg").innerHTML = m === "play" ? ICON.pause : ICON.play;
      B.play.querySelector("span").textContent = m === "play" ? "Pause" : "Play";
      B.rev.classList.toggle("on", m === "rev"); B.ffw.classList.toggle("on", m === "play" && speed > 1);
    }
    function revTick(now) {
      if (mode !== "rev") return;
      const dt = (now - last) / 1000;
      if (!revBusy && dt >= 1 / 120) {
        last = now; let t = v.currentTime - dt * rate(speed);
        if (loop && loopAB && t < loopAB[0]) t = loopAB[1];
        if (t <= 0) { t = 0; setMode("pause"); }
        revBusy = true; v.currentTime = t; setTimeout(() => { revBusy = false; }, 250);
      }
      requestAnimationFrame(revTick);
    }
    v.addEventListener("seeked", () => { revBusy = false; });
    function seek(t) { if (mode !== "pause") setMode("pause"); v.currentTime = Math.max(0, Math.min(Math.max(0, dur() - 0.01), t)); }
    const frameNo = () => Math.round(v.currentTime / STEP);
    B.play.onclick = () => {
      if (mode === "play") return setMode("pause");
      if (ffSaved !== null) { setSpeed(ffSaved); ffSaved = null; }
      if (dur() && v.currentTime >= dur() - 0.05) v.currentTime = 0;
      setMode("play");
    };
    B.rev.onclick = () => setMode(mode === "rev" ? "pause" : "rev");
    B.ffw.onclick = () => {
      if (mode === "play" && speed > 1) { setSpeed(ffSaved == null ? 1 : ffSaved); ffSaved = null; return setMode("pause"); }
      if (ffSaved == null) ffSaved = speed; setSpeed(2); setMode("play");
    };
    B.stepB.onclick = () => seek(v.currentTime - STEP);
    B.stepF.onclick = () => seek(v.currentTime + STEP);
    const jumpSec = known ? 0.25 * REAL : 1;
    B.back1s.onclick = () => { v.currentTime = Math.max(0, v.currentTime - jumpSec); };
    B.fwd1s.onclick = () => { v.currentTime = Math.min(Math.max(0, dur() - 0.01), v.currentTime + jumpSec); };
    function toggleLoop() {
      loop = !loop; loopBtn.classList.toggle("on", loop); loopBtn.setAttribute("aria-pressed", String(loop)); lp.style.display = loop ? "block" : "none";
      if (loop) { if (v.currentTime < loopAB[0] || v.currentTime > loopAB[1]) v.currentTime = loopAB[0]; if (speed > 0.5) setSpeed(0.25); setMode("play"); }
    }
    v.addEventListener("timeupdate", () => { if (loop && mode === "play" && v.currentTime >= loopAB[1]) v.currentTime = loopAB[0]; });
    v.addEventListener("ended", () => { if (loop) { v.currentTime = loopAB[0]; setMode("play"); } else setMode("pause"); });
    v.addEventListener("click", () => B.play.click());

    // scrubber
    const railSeek = e => { const r = rail.getBoundingClientRect(); const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); if (mode !== "pause") setMode("pause"); if (dur()) v.currentTime = x * dur(); };
    rail.addEventListener("pointerdown", e => { dragging = true; try { rail.setPointerCapture(e.pointerId); } catch (x) { } railSeek(e); });
    rail.addEventListener("pointermove", e => { if (dragging) railSeek(e); });
    rail.addEventListener("pointerup", () => { dragging = false; });
    root.addEventListener("keydown", e => {
      const k = e.key.toLowerCase();
      if (k === " ") { e.preventDefault(); B.play.click(); }
      else if (k === "arrowleft") { e.preventDefault(); e.shiftKey ? B.back1s.click() : B.stepB.click(); }
      else if (k === "arrowright") { e.preventDefault(); e.shiftKey ? B.fwd1s.click() : B.stepF.click(); }
      else if (k === "j") setMode("rev"); else if (k === "k") setMode("pause"); else if (k === "l") setMode("play");
      else if (k === "[") { const i = SPEEDS.indexOf(speed); setSpeed(SPEEDS[Math.max(0, (i < 0 ? 3 : i) - 1)]); }
      else if (k === "]") { const i = SPEEDS.indexOf(speed); setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, (i < 0 ? 3 : i) + 1)]); }
      else if (k === "c") { const c = marks.find(m => m.kind === "contact"); if (c) seek(c.t); }
    });
    root.tabIndex = -1;

    const contact = marks.find(m => m.kind === "contact");
    function phase(t) {
      let lab = ""; for (const m of marks) if (t >= m.t - 1e-3) lab = m.label; return lab;
    }
    function place() {
      const d = dur(); if (!d) return;
      marks.forEach((m, i) => { mkEls[i].style.left = (m.t / d * 100) + "%"; });
      phSeg.forEach((sg, i) => { phEls[i].style.left = (sg.a.t / d * 100) + "%"; phEls[i].style.width = ((sg.b.t - sg.a.t) / d * 100) + "%"; });
      if (loopAB) { lp.style.left = (loopAB[0] / d * 100) + "%"; lp.style.width = ((loopAB[1] - loopAB[0]) / d * 100) + "%"; }
      tEnd.textContent = (known ? d / REAL : d).toFixed(2) + " s";
    }
    function draw() {
      const d = dur(), t = v.currentTime, p = d ? Math.min(100, t / d * 100) : 0;
      fi.style.width = p + "%"; kn.style.left = p + "%";
      tNow.textContent = (known ? t / REAL : t).toFixed(known ? 3 : 2) + " s";
      hFr.textContent = "frame " + frameNo(); tPh.textContent = phase(t);
      hC.style.display = contact && t >= contact.t - STEP / 2 && t <= contact.t + 4 * STEP ? "inline-block" : "none";
      rail.setAttribute("aria-valuenow", String(frameNo()));
    }
    let alive = true;
    (function tick() { if (!alive) return; if (!root.isConnected && root.__seen) { alive = false; v.pause(); return; } if (root.isConnected) root.__seen = true; draw(); requestAnimationFrame(tick); })();
    v.addEventListener("loadedmetadata", () => {
      if (!isFinite(v.duration)) {   // MediaRecorder WebM: find the real length once
        const fix = () => { v.removeEventListener("timeupdate", fix); durFix = v.currentTime || P.dur || 0; v.currentTime = 0; place(); };
        v.addEventListener("timeupdate", fix); v.currentTime = 1e7;
      }
      place(); draw();
    });
    v.addEventListener("canplay", () => { load.style.display = "none"; });
    v.addEventListener("error", () => { load.textContent = opts.errorText || "This video isn't available in this view."; });
    setSpeed(1); place();
    root.video = v;
    return root;
  }

  window.SLReplay = { create };
})();
