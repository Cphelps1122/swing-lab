/* Swing Lab phases + ball gap-fill (window.SLPhase). Plain math on points the page already has: no network, no models.

   Phase timeline (from the body tracking the bat trace already runs):
     hitting:  Load (hands start back) → Foot up (stride starts) → Foot down (stride foot lands) → Launch → Contact
     pitching: Stride (stride foot starts forward) → Foot down → Release
   Input series: [{t, fa:{x,y}|null (front/stride ankle), ba (back ankle), hand:{x,y}|null, hip:{x,y}|null, bh (body height px)}]
   t is file (video) seconds; k turns video seconds into real ones (k = video s per real s).

   Ball gap-fill: where the ball wasn't found for a few frames, put points on the ball's own path
   (x straight-line in time, y a curve that allows gravity and drag), marked {f:1} so they can be drawn dimmer.
   Outlier drop: before a speed/angle fit, leave out a point that sits far off the path the others agree on. */
(function () {
  const med = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  // least squares polynomial in (t - t0); returns f(t)
  function fit(ts, vs, deg) {
    const n = ts.length; deg = Math.min(deg, n - 1); const t0 = ts.reduce((a, b) => a + b, 0) / n;
    const m = deg + 1, A = Array.from({ length: m }, () => new Array(m + 1).fill(0));
    for (let i = 0; i < n; i++) { const x = ts[i] - t0; const p = []; for (let j = 0; j < m; j++) p.push(Math.pow(x, j));
      for (let r = 0; r < m; r++) { for (let c = 0; c < m; c++) A[r][c] += p[r] * p[c]; A[r][m] += p[r] * vs[i]; } }
    for (let c = 0; c < m; c++) { let piv = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r; [A[c], A[piv]] = [A[piv], A[c]];
      if (Math.abs(A[c][c]) < 1e-12) return null;
      for (let r = 0; r < m; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k]; } }
    const co = A.map((row, i) => row[m] / row[i]);
    return (t) => { const x = t - t0; let s = 0; for (let j = co.length - 1; j >= 0; j--) s = s * x + co[j]; return s; };
  }

  /* ---------------------------------------------------------------- ball gap-fill */
  // pts: [{t,x,y,...}] in time order. step: the time between frames (null: the median spacing of pts).
  function gapFill(pts, step, opt) {
    opt = opt || {}; const maxFill = opt.maxFill || 12;
    if (!pts || pts.length < 3) return (pts || []).slice();
    const dts = []; for (let i = 1; i < pts.length; i++) dts.push(pts[i].t - pts[i - 1].t);
    const h = step > 0 ? step : med(dts); if (!(h > 0)) return pts.slice();
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], miss = Math.round((b.t - a.t) / h) - 1;
      if (miss >= 1 && miss <= maxFill) {
        const near = pts.slice(Math.max(0, i - 4), Math.min(pts.length, i + 4));
        const ts = near.map(p => p.t), fx = fit(ts, near.map(p => p.x), 1), fy = fit(ts, near.map(p => p.y), near.length >= 4 ? 2 : 1);
        for (let j = 1; j <= miss; j++) {
          const t = a.t + (b.t - a.t) * j / (miss + 1);
          let x, y;
          if (fx && fy) { x = fx(t); y = fy(t); }
          else { const u = j / (miss + 1); x = a.x + (b.x - a.x) * u; y = a.y + (b.y - a.y) * u; }
          // keep a filled point near the straight line between its neighbors: a bad fit must not draw a wild loop
          const u = j / (miss + 1), lx = a.x + (b.x - a.x) * u, ly = a.y + (b.y - a.y) * u, span = Math.hypot(b.x - a.x, b.y - a.y);
          const d = Math.hypot(x - lx, y - ly), cap = 0.25 * span + 2;
          if (d > cap) { x = lx + (x - lx) * cap / d; y = ly + (y - ly) * cap / d; }
          out.push({ t, x, y, f: 1 });
        }
      }
      out.push(b);
    }
    return out;
  }

  // Returns the points with any far-off one left out (never fewer than 4 kept, never the first point).
  function dropOutliers(pts, minPx) {
    if (!pts || pts.length < 5) return pts;
    const ts = pts.map(p => p.t), fx = fit(ts, pts.map(p => p.x), 1), fy = fit(ts, pts.map(p => p.y), 2);
    if (!fx || !fy) return pts;
    const r = pts.map(p => Math.hypot(p.x - fx(p.t), p.y - fy(p.t))), m = med(r), lim = Math.max(minPx || 3, 4 * m);
    let worst = -1; for (let i = 1; i < pts.length; i++) if (r[i] > lim && (worst < 0 || r[i] > r[worst])) worst = i;
    if (worst < 0) return pts;
    const kept = pts.filter((_, i) => i !== worst);
    return kept.length >= 4 ? dropOutliers(kept, minPx) : pts;
  }

  /* ---------------------------------------------------------------- phases */
  function speedAt(S, i, get) { // px per video second, centered where possible
    const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], pa = get(a), pb = get(b);
    if (!pa || !pb || b.t === a.t) return null; return { vx: (pb.x - pa.x) / (b.t - a.t), vy: (pb.y - pa.y) / (b.t - a.t) };
  }

  // stride foot: when it starts to move (up or forward) and when it lands again
  function stride(S, k, bh, t1, sideView) {
    const R = S.filter(q => q.fa && q.t <= t1); if (R.length < 5) return {};
    // a frame where tracking put the ankle somewhere else entirely (far from where it was just before and after) is left out
    const F0 = R.filter((q, i) => { const nb = R.slice(Math.max(0, i - 2), i).concat(R.slice(i + 1, i + 3)); if (nb.length < 2) return true;
      return Math.hypot(q.fa.x - med(nb.map(p => p.fa.x)), q.fa.y - med(nb.map(p => p.fa.y))) <= 0.12 * bh; });
    if (F0.length < 5) return {};
    // then a 3-sample median, so jitter doesn't count as the foot moving (ends kept as they are)
    const F = F0.map((q, i) => { if (i === 0 || i === F0.length - 1) return { t: q.t, fa: q.fa }; const w = F0.slice(i - 1, i + 2); return { t: q.t, fa: { x: med(w.map(p => p.fa.x)), y: med(w.map(p => p.fa.y)) } }; });
    const n0 = 3;
    const bx = med(F.slice(0, n0).map(q => q.fa.x)), by = med(F.slice(0, n0).map(q => q.fa.y));
    const off = F.map(q => Math.hypot(q.fa.x - bx, q.fa.y - by));
    // tracking jitter: the typical frame-to-frame wobble of a foot that isn't going anywhere
    const steps = F.slice(1).map((q, i) => Math.hypot(q.fa.x - F[i].fa.x, q.fa.y - F[i].fa.y)).sort((x, y) => x - y);
    const jit = steps[Math.floor(steps.length * 0.3)] || 0;        // the quieter steps: while the foot moves, steps aren't jitter
    const noise = Math.max(0.006 * bh, 2 * jit);
    // speed over ~0.05 s of real time (frame-to-frame at 60+ fps is mostly jitter), in body heights per real second
    const sp = (i) => { let j = i + 1; while (j < F.length - 1 && (F[j].t - F[i].t) / k < 0.05) j++; if (j >= F.length) return 0;
      return Math.hypot(F[j].fa.x - F[i].fa.x, F[j].fa.y - F[i].fa.y) / (((F[j].t - F[i].t) / k) || 1) / bh; };
    let up = -1; for (let i = 1; i < F.length - 1; i++) if (off[i] > noise + 0.03 * bh && off[i + 1] > noise + 0.03 * bh) { up = i; break; }
    if (up < 0) return {};
    while (up > 0 && off[up - 1] > noise + 0.02 * bh) up--;          // back up to where it really left the ground
    // side view: ground level is where the foot sat at the start (lowest on screen); the foot is down when it's back there and still
    const ground = Math.max(...F.slice(0, n0).map(q => q.fa.y));
    let peak = up; for (let i = up; i < F.length; i++) if (off[i] > off[peak]) peak = i;
    let down = -1;
    for (let i = Math.max(up + 2, sideView ? up + 2 : peak); i < F.length - 1; i++) {
      const settled = sp(i) < 0.35;
      if (settled && (sideView ? F[i].fa.y >= ground - Math.max(0.015 * bh, noise) : off[i] > 0.08 * bh)) { down = i; break; }
    }
    return { up: F[up].t, down: down >= 0 ? F[down].t : null };
  }

  // hitting. dirX: which way the pitch travels on screen (+1 / -1): the hands load the other way from the pitcher, i.e. along dirX.
  function hit(S, o) {
    const { tc, launchT, k } = o; const dirX = o.dirX >= 0 ? 1 : -1;
    S = (S || []).filter(q => q && Number.isFinite(q.t)).sort((a, b) => a.t - b.t);
    if (S.length < 6) return null;
    const bh = med(S.map(q => q.bh)); if (!(bh > 10)) return null;
    S = solid(S, bh); if (S.length < 6) return null;
    const out = { contact: tc, launch: Number.isFinite(launchT) && launchT < tc ? launchT : null, load: null, up: null, down: null };
    const st = stride(S, k, bh, tc, true); out.up = st.up ?? null; out.down = st.down ?? null;
    if (out.down != null && out.down >= tc) out.down = null;
    // load: hands start drifting back (toward the catcher) and keep going for a couple of samples, before the foot lands
    const H = S.filter(q => q.hand && q.t < (out.down ?? out.launch ?? tc));
    for (let i = 1; i < H.length - 2; i++) {
      const v = (j) => { const s = speedAt(H, j, q => q.hand); return s ? (s.vx * dirX) * k / bh : 0; };   // body heights per real second, + = back
      if (v(i) > 0.25 && v(i + 1) > 0.25) { out.load = H[i - 1].t; break; }      // a slow drift while waiting isn't the load
    }
    if (out.load != null && H.length && out.load <= H[0].t + 1e-6) out.load = null;    // already loading when tracking started: unknown
    // keep the order believable
    const seq = ["load", "up", "down", "launch", "contact"]; let last = -Infinity;
    for (const kk of seq) { if (out[kk] == null) continue; if (out[kk] < last) out[kk] = null; else last = out[kk]; }
    return withTimes(out, k, [["load", "down", "loadToFoot"], ["up", "down", "stride"], ["down", "contact", "footToContact"], ["load", "contact", "loadToContact"], ["launch", "contact", "launchToContact"]]);
  }

  // pitching: stride foot from the pose of the pitcher, release from the ball
  function pitch(S, o) {
    const { release, k } = o;
    S = (S || []).filter(q => q && Number.isFinite(q.t)).sort((a, b) => a.t - b.t);
    if (S.length < 6) return null;
    const bh = med(S.map(q => q.bh)); if (!(bh > 10)) return null;
    S = solid(S, bh); if (S.length < 6) return null;
    const st = stride(S, k, bh, release + 0.1 * k, false);
    const out = { up: st.up ?? null, down: st.down ?? null, release };
    if (out.down != null && out.down > release + 0.08 * k) out.down = null;     // windmill: the foot lands right at release
    if (out.up != null && out.up >= release) out.up = null;
    return withTimes(out, k, [["up", "down", "stride"], ["down", "release", "footToRelease"], ["up", "release", "strideToRelease"]]);
  }

  // body tracking sometimes grabs half a body or the wrong person for a frame: leave out samples whose size is way off
  function solid(S, bh) { return S.filter(q => !Number.isFinite(q.bh) || (q.bh > 0.65 * bh && q.bh < 1.5 * bh)); }

  function withTimes(out, k, defs) {
    const tm = {};
    for (const [a, b, name] of defs) if (out[a] != null && out[b] != null && out[b] > out[a]) tm[name] = Math.round((out[b] - out[a]) / k * 1000) / 1000;
    return { at: out, tm };
  }

  // turns a pose result (MediaPipe landmarks, 0..1) into one series sample, in the given pixel frame
  // front: "L" or "R" - which ankle is the front/stride one (null: pick the one further along -dirX later)
  function sample(t, lm, W, H, map) {
    if (!lm || lm.length < 29) return null;
    const P = (i) => { const p = lm[i]; if (!p || (p.visibility != null && p.visibility < 0.3)) return null; const q = { x: p.x * W, y: p.y * H }; return map ? map(q) : q; };
    const la = P(27), ra = P(28), lw = P(15), rw = P(16), lh = P(23), rh = P(24), ls = P(11), rs = P(12);
    const mid = (a, b) => a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : (a || b);
    const sh = mid(ls, rs), an = mid(la, ra);
    return { t, la, ra, lh, rh, ls, rs, lk: P(25), rk: P(26), hand: mid(lw, rw), hip: mid(lh, rh), bh: sh && an ? Math.hypot(an.x - sh.x, an.y - sh.y) * 1.25 : NaN };
  }

  // picks the front ankle for every sample: hitting = the one toward the pitcher; pitching = the glove-side one
  function frontFoot(S, how) {
    let useL;
    if (how && how.hand) useL = how.hand !== "L";                        // right-hander strides with the left foot
    else { const dirX = how && how.dirX >= 0 ? 1 : -1; const d = med(S.filter(q => q.la && q.ra).slice(0, 8).map(q => (q.la.x - q.ra.x) * dirX)); useL = d < 0; }  // further toward the pitcher (against the pitch's travel)
    for (const q of S) { q.fa = useL ? q.la : q.ra; q.ba = useL ? q.ra : q.la; q.fk = useL ? q.lk : q.rk; q.fh = useL ? q.lh : q.rh; }
    return S;
  }

  /* ---------------------------------------------------------------- body loads (estimates from one side view)
     Seen from the side, hips and shoulders look widest when they're closed (pointing at the pitcher) and narrowest
     when they've turned to face him, so the turn is acos(width now / widest width). That gives how fast they turn,
     and which turns first (hips before shoulders is the good order). Plus the front knee (how hard the front leg
     braces) and how far the hips move from the back foot toward the front foot (weight shift). */
  function bodyLoad(S, o) {
    const { k } = o, at = o.at || {};
    S = (S || []).filter(q => q && Number.isFinite(q.t)).sort((a, b) => a.t - b.t);
    if (S.length < 8 || !Number.isFinite(at.contact)) return null;
    const out = {};
    const t0 = Number.isFinite(at.down) ? at.down - 0.15 * k : at.contact - 0.35 * k, t1 = at.contact + 0.06 * k;
    const turn = (A, B) => {
      const W = S.filter(q => q[A] && q[B] && q.t >= t0 - 0.3 * k && q.t <= t1).map(q => ({ t: q.t, w: Math.abs(q[A].x - q[B].x) }));
      if (W.length < 6) return null;
      const sm = W.map((q, i) => ({ t: q.t, w: med(W.slice(Math.max(0, i - 1), i + 2).map(p => p.w)) }));
      // widest = square to the camera (pointing at the pitcher); that can come mid-stride, so look up to contact
      const wmax = Math.max(...sm.filter(q => q.t <= at.contact + 0.01 * k).map(q => q.w).concat([0]));
      if (!(wmax > 4)) return null;
      const ang = sm.map(q => ({ t: q.t, a: Math.acos(Math.max(-1, Math.min(1, q.w / wmax))) * 180 / Math.PI }));
      let best = null;
      for (let i = 0; i < ang.length; i++) {          // turn speed over ~0.05 s of real time (frame to frame is mostly jitter)
        let j = i + 1; while (j < ang.length && (ang[j].t - ang[i].t) / k < 0.05) j++;
        if (j >= ang.length || ang[i].t < t0 || ang[j].t > t1) continue;
        const dt = (ang[j].t - ang[i].t) / k, v = (ang[j].a - ang[i].a) / dt;
        if (v < 1500 && (!best || v > best.v)) best = { v, t: (ang[i].t + ang[j].t) / 2 };      // faster than 1500 deg/s is a glitch
      }
      return best;
    };
    const hipT = turn("lh", "rh"), shT = turn("ls", "rs");
    if (hipT && hipT.v > 50) { out.hipSpeed = Math.round(hipT.v); }
    if (shT && shT.v > 50) { out.shoulderSpeed = Math.round(shT.v); }
    if (hipT && shT && hipT.v > 50 && shT.v > 50) out.hipLead = Math.round((shT.t - hipT.t) / k * 1000) / 1000;   // + = hips peak first
    const knee = (q) => { if (!q || !q.fh || !q.fk || !q.fa) return null;
      const a = { x: q.fh.x - q.fk.x, y: q.fh.y - q.fk.y }, b = { x: q.fa.x - q.fk.x, y: q.fa.y - q.fk.y };
      const c = (a.x * b.x + a.y * b.y) / ((Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)) || 1); return Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI; };
    const near = (t) => S.reduce((b, q) => (!b || Math.abs(q.t - t) < Math.abs(b.t - t)) ? q : b, null);
    const kc = knee(near(at.contact)), kd = Number.isFinite(at.down) ? knee(near(at.down)) : null;
    if (kc != null) out.frontKnee = Math.round(kc);
    if (kc != null && kd != null) out.kneeExtend = Math.round(kc - kd);         // + = the front leg straightened (braced)
    const shiftAt = (q) => q && q.hip && q.fa && q.ba && Math.abs(q.fa.x - q.ba.x) > 4 ? (q.hip.x - q.ba.x) / (q.fa.x - q.ba.x) : null;
    const s0 = shiftAt(near(Number.isFinite(at.load) ? at.load : t0)), s1 = shiftAt(near(at.contact));
    if (s0 != null && s1 != null) { out.shiftFrom = Math.round(s0 * 100); out.shiftTo = Math.round(s1 * 100); }
    return Object.keys(out).length ? out : null;
  }

  window.SLPhase = { gapFill, dropOutliers, hit, pitch, sample, frontFoot, bodyLoad, _fit: fit };
})();
