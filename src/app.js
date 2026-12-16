(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const RM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const TAU = Math.PI * 2;
const { sin, cos, abs, min, max, floor, sqrt, exp, PI } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const hash = n => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };

/* ───────── time: tweens and per-slide timers ───────── */
const E = {
  lin: x => x,
  out: x => 1 - (1 - x) ** 4,
  io: x => x < .5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2,
  sine: x => .5 - cos(x * PI) / 2,
};
let tweens = [];
const now = () => performance.now();
function tw(o, to, ms = 900, ease = E.io, delay = 0) {
  if (RM) ms = 1;
  for (const k in to) {
    tweens = tweens.filter(t => !(t.o === o && t.k === k));
    tweens.push({ o, k, to: to[k], from: null, t0: now() + delay, ms, ease });
  }
}
function runTweens(t) {
  tweens = tweens.filter(w => {
    if (t < w.t0) return true;
    if (w.from === null) w.from = w.o[w.k];
    const x = clamp((t - w.t0) / w.ms);
    w.o[w.k] = mix(w.from, w.to, w.ease(x));
    return x < 1;
  });
}
let timers = [];
const later = (fn, ms) => timers.push(setTimeout(fn, RM ? min(ms, 60) : ms));
const clearLater = () => { timers.forEach(clearTimeout); timers = []; };

/* ───────── stage metrics and pointer ───────── */
const view = { w: 1, h: 1, rem: 10 };
const ptr = { x: -9999, y: -9999, sx: 0, sy: 0, on: false, moved: 0 };
function measure() {
  view.w = innerWidth; view.h = innerHeight;
  view.rem = min(view.w / 192, view.h / 108);
  engines.forEach(e => e.size());
}
const engines = [];

/* ═════════ WebGL scene: engraved portrait ⇄ field of brackets ═════════ */
const GL = (() => {
  const cv = document.createElement('canvas');
  cv.className = 'gl';
  const S = {
    a: 0, k: 0, dev: 0, open: 0, lid: .02, spread: 1, lens: 0, line: 1,
    f: 0, cell: 8.8, org: 0, mos: 0, texts: 0, photo: 0, dim: 1,
  };
  const rip = [];
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { document.documentElement.classList.add('nogl'); $$('[data-portrait]').forEach(i => i.src = $('#src-portrait').src); return { ok: false, cv, S, rip, draw() {}, ripple() {} }; }
  const VS = `#version 300 es
  void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
  const FS = `#version 300 es
  precision highp float;
  uniform vec2 R; uniform float D,T,rem;
  uniform sampler2D P; uniform vec4 Q;
  uniform float uA,uK,uDev,uOpen,uLid,uSpread,uLine,uF,uMos,uTexts,uPhoto,uDim;
  uniform vec2 uCell,uOrg,uCtr; uniform vec4 uLens; uniform vec3 uRip[8];
  out vec4 O;
  const vec3 BG=vec3(.0431,.0431,.0471), RED=vec3(.949,.322,.373);
  const vec2 EYE=vec2(.643,.409);
  float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float lum(vec2 u,float l){return dot(textureLod(P,clamp(u,0.,1.),l).rgb,vec3(.3,.59,.11));}
  // pointed almond, the contour of the product's eye
  float almond(vec2 p,float h){float x=abs(p.x),y=abs(p.y);return (y+sqrt(y*y+4.*h*h*x*x))/(2.*h);}
  float box(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
  float brk(vec2 q,vec2 hs,float arm,float th){
    vec2 a=abs(q);
    return min(box(a-vec2(hs.x,hs.y*.5),vec2(th,hs.y*.5+th)),box(a-vec2(hs.x-arm*.5,hs.y),vec2(arm*.5+th,th)));
  }
  void main(){
    vec2 px=vec2(gl_FragCoord.x,R.y*D-gl_FragCoord.y)/D;
    vec3 col=BG;
    vec2 uv=(px-Q.xy)/Q.zw;
    bool inside=uv.x>=0.&&uv.x<=1.&&uv.y>=0.&&uv.y<=1.;
    float edge=inside?mix(smoothstep(1.,.70,uv.x),1.,uK):0.;

    if(uA>.001){
      vec2 p=(uv-EYE)*vec2(Q.z/Q.w,1.);
      float L=inside?pow(lum(uv,4.3),.85)*edge:0.;
      float s=almond(p,.52*uLid+.004);
      float ph=(s-L*.030)*44.;
      float aa=fwidth(ph)*1.4+.02;
      float tri=abs(fract(ph-T*.06)-.5)*2.;
      float w=mix(.07,.84,L);
      float ln=1.-smoothstep(w-aa,w+aa,tri);
      ln*=smoothstep(uOpen,uOpen-.16,s);
      float base=inside?mix(.17,1.,L):.17;
      float fall=mix(uSpread*smoothstep(1.35,.35,s),1.,edge);
      float lens=uLens.w*smoothstep(uLens.z,uLens.z*.45,distance(px,uLens.xy));
      float la=ln*base*fall*uLine;
      vec3 lc=mix(vec3(1.),RED,lens*.9);
      la=max(la,ln*lens*.5*smoothstep(1.4,.2,s)*(1.-edge));
      vec3 eng=mix(BG,lc,la);
      // the photograph develops outward from her eye
      float dv=uDev*1.75-.08;
      float front=s+(h21(floor(px*.5))-.5)*.03;
      float m=smoothstep(dv,dv-.22,front)*edge;
      float ring=exp(-pow((s-dv)*62.,2.))*step(.001,uDev)*(1.-smoothstep(.9,1.,uDev));
      eng=mix(eng,RED,ring*ln*.95);
      m*=1.-lens*(1.-uK);
      m=max(m,inside?uPhoto:0.);
      vec3 ph0=inside?texture(P,uv).rgb:BG;
      col=mix(BG,mix(eng,ph0,m),uA);
    }

    if(uF>.001){
      vec2 g=(px-uOrg)/uCell, id=floor(g+.5), q=(g-id)*uCell, c=uOrg+id*uCell;
      vec2 rc=(c-uCtr)/rem;                       // rem from the stage centre
      float n=h21(id+7.);
      float band=smoothstep(-21.,-15.5,rc.y)*(1.-smoothstep(13.,17.,rc.y));
      float I=mix((.20+.10*n+.05*sin(T*.7+n*40.))*band,0.,uMos);
      vec2 cu=(c-Q.xy)/Q.zw;
      float lod=log2(max(1.,uCell.x*1100./Q.z))-.6;
      bool ci=cu.x>0.&&cu.x<1.&&cu.y>0.&&cu.y<1.;
      float Lc=ci?lum(cu,lod):0.;
      float ce=ci?smoothstep(1.,.72,cu.x):0.;
      float far=smoothstep(2.7,.5,(c.x-Q.x)/Q.z);
      float face=mix(.10*far*smoothstep(1.,1.3,(c.x-Q.x)/Q.z),.16+Lc*.95,ce);
      I+=face*uMos;
      float rp=0.;
      for(int i=0;i<8;i++){ if(uRip[i].z<0.)continue;
        float a=uRip[i].z, r=distance(c,uRip[i].xy)/rem;
        rp+=exp(-pow((r-a*34.)/5.5,2.))*exp(-a*1.5);
      }
      rp=min(rp,1.);
      bool home=id==vec2(0.)&&uMos<.5;
      vec2 hs=uCell*mix(vec2(.33,.395),vec2(.40,.435),uMos*ce);
      float th=max(uCell.x*.016,.42)*(1.+uMos*.35+uMos*rp*1.3);
      float d=brk(q,hs,uCell.x*.1,th);
      float ba=clamp(.5-d*D,0.,1.);
      vec3 bc=mix(vec3(1.),RED,home?1.:rp*(uMos>.5?1.:.85));
      float bi=home?1.:clamp(I+rp*mix(.55*band,.55,uMos)*mix(1.,.25+ce+far*.4,uMos),0.,1.);
      // five documented texts
      float tx=0.;
      if(uMos<.5&&(id==vec2(-5.,0.)||id==vec2(-7.,-1.)||id==vec2(-8.,1.)||id==vec2(-6.,1.)||id==vec2(-8.,-1.))){
        float k=clamp(uTexts*5.-mod(-id.x*3.+id.y+20.,5.),0.,1.);
        bi=mix(bi,1.,k);
        vec2 l=q/uCell; float rf=(l.y+.27)/.09, r=floor(rf);
        if(r>=0.&&r<6.){
          float wd=.22-.40*(.55+.45*h21(vec2(r,id.x+id.y*3.)))*clamp(k*7.-r,0.,1.);
          tx=(1.-smoothstep(.13,.2,abs(fract(rf)-.5)))*step(l.x,.21)*step(wd,l.x)*k;
        }
      }
      // last scene: every bracket holds a fragment of her, then the brackets open and dissolve into the photograph
      vec3 avg=ci?textureLod(P,cu,lod).rgb:BG;
      float dv=uDev*2.1-.1, sc=almond((cu-EYE)*vec2(Q.z/Q.w,1.),.52)+n*.22;
      float kd=smoothstep(dv,dv-.35,sc)*uMos;
      vec2 fs=mix(hs-vec2(th*3.4),uCell*.5+1.,smoothstep(.35,1.,kd));
      float fb=clamp(.5-box(q,fs)*D,0.,1.);
      vec3 frag=mix(avg*.7,inside?texture(P,uv).rgb:BG,smoothstep(0.,.5,kd));
      col=mix(col,frag,fb*uMos*mix(ce,edge,kd)*uF);
      bi=mix(bi,rp*.95,smoothstep(.1,.6,kd)*step(.001,ce));
      vec3 warm=mix(vec3(1.),normalize(avg+.03)*1.6,.45*uMos*ce);
      col=mix(col,bc*mix(vec3(1.),warm,.6),ba*bi*uF*uDim);
      col=mix(col,vec3(1.),tx*uF*.92);
    }
    O=vec4(col,1.);
  }`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr); gl.useProgram(pr);
  const U = {}; const u = n => U[n] ?? (U[n] = gl.getUniformLocation(pr, n));
  gl.bindVertexArray(gl.createVertexArray());
  const tex = gl.createTexture();
  function load(img) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  let D = 1;
  function size() {
    D = min(devicePixelRatio || 1, 2);
    const px = view.w * view.h * D * D; if (px > 4.2e6) D *= sqrt(4.2e6 / px);
    cv.width = max(1, Math.round(view.w * D)); cv.height = max(1, Math.round(view.h * D));
    gl.viewport(0, 0, cv.width, cv.height);
  }
  const CELL = { x: 57.6, y: .6 };                // portrait cell, rem from stage centre: above the first card
  function rects() {
    const { w, h, rem } = view, cx = w / 2, cy = h / 2;
    const H = w / h >= 1.25 ? h : 108 * rem, W = H * 1100 / 1700;
    const A = { x: w / h >= 1.25 ? 0 : cx - 96 * rem, y: (h - H) / 2, w: W, h: H };
    const bh = 8.5 * rem, bw = bh * 1100 / 1700;
    const B = { x: cx + CELL.x * rem - bw / 2, y: cy + CELL.y * rem - bh / 2, w: bw, h: bh };
    const s = A.h * (B.h / A.h) ** S.k, t = (A.h - s) / (A.h - B.h);
    return { q: [mix(A.x, B.x, t), mix(A.y, B.y, t), s * 1100 / 1700, s], A, cx, cy };
  }
  function draw(t) {
    const { rem } = view, r = rects();
    const org = S.org ? [r.A.x + .5 * r.A.w, r.A.y + .45 * r.A.h] : [r.cx + CELL.x * rem, r.cy + CELL.y * rem];
    gl.uniform2f(u('R'), view.w, cv.height / D); gl.uniform1f(u('D'), D); gl.uniform1f(u('T'), t / 1000 % 10000); gl.uniform1f(u('rem'), rem);
    gl.uniform4f(u('Q'), ...r.q);
    for (const [n, v] of [['uA', S.a], ['uK', S.k], ['uDev', S.dev], ['uOpen', S.open], ['uLid', S.lid], ['uSpread', S.spread], ['uLine', S.line], ['uF', S.f], ['uMos', S.mos], ['uTexts', S.texts], ['uPhoto', S.photo], ['uDim', S.dim]]) gl.uniform1f(u(n), v);
    gl.uniform2f(u('uCell'), S.cell * rem, S.cell * 1.205 * rem); gl.uniform2f(u('uOrg'), ...org); gl.uniform2f(u('uCtr'), r.cx, r.cy);
    gl.uniform4f(u('uLens'), ptr.sx, ptr.sy, 17 * rem, S.lens);
    const buf = new Float32Array(24);
    for (let i = 0; i < 8; i++) { const q = rip[i]; buf.set(q ? [q.x, q.y, (t - q.t) / 1000] : [0, 0, -1], i * 3); }
    gl.uniform3fv(u('uRip'), buf);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function ripple(x, y) { rip.unshift({ x, y, t: now() }); rip.length = min(rip.length, 8); }
  const eng = { size }; engines.push(eng);
  const warm = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  return { ok: true, warm, cv, S, rip, draw, ripple, load, size, rects, CELL };
})();

/* ═════════ engraver: 40 lines that redraw themselves from one idea to the next ═════════ */
const LN = 40, PT = 76, HID = [0, 0, 1, 0];
// "[" drawn as one stroke; side +1 is the right-hand bracket
function brk(u, x, y, h, arm, side, o) {
  const t = u * (2 * arm + 2 * h);
  if (t < arm) { o[0] = x - side * (arm - t); o[1] = y - h; }
  else if (t < arm + 2 * h) { o[0] = x; o[1] = y - h + (t - arm); }
  else { o[0] = x - side * (t - arm - 2 * h); o[1] = y + h; }
}
const API = [0, 1, 2, 3, 4, 5].map(k => [[.8, -.62], [.98, .06], [.74, .68], [-.8, -.62], [-.98, .06], [-.74, .68]][k]);
const apiEnd = (k, e) => { const s = API[k][0] > 0 ? 1 : -1; return [API[k][0] * min(e.ax, 1.35) * .84, API[k][1] * .92, s]; };
const SH = {
  eye: {
    p(i, u, t, e, o) {
      const a = u * TAU, c = cos(a), s = sin(a);
      if (i < 3) { const r = [.125, .14, .3][i]; o[0] = e.ex + c * r; o[1] = e.ey + s * r; return; }
      const j = i - 3, k = (.62 + j * .038) * (1 + .012 * sin(t * 1.3 - j * .4));
      const lid = s > 0 ? mix(e.lid, 1, min(1, j / 7)) : 1;
      o[0] = -c * k; o[1] = -.54 * k * s * abs(s) * lid;
    },
    s(i, t, e) {
      if (i < 3) return HID;
      const j = i - 3; return j ? [.6 * (1 - j / 38) ** 1.25, 0, .9, 0] : [1, 0, 2.1, 0];
    },
    post(g, e, w, t) {
      g.save(); g.beginPath();
      for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, s = sin(a); g.lineTo(-cos(a) * .62 * e.U, -.54 * .62 * s * abs(s) * (s > 0 ? e.lid : 1) * e.U); }
      g.clip(); g.globalAlpha = w; const U = e.U, x = e.ex * U, y = e.ey * U;
      g.strokeStyle = e.ink; g.lineWidth = .7 * e.lw; g.beginPath();
      for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, r = .255 + .03 * hash(i); g.moveTo(x + cos(a) * .16 * U, y + sin(a) * .16 * U); g.lineTo(x + cos(a) * r * U, y + sin(a) * r * U); }
      g.globalAlpha = w * .4; g.stroke(); g.globalAlpha = w;
      g.lineWidth = 1.4 * e.lw; g.beginPath(); g.arc(x, y, .3 * U, 0, TAU); g.stroke();
      g.strokeStyle = e.red; g.lineWidth = 1.8 * e.lw; g.beginPath(); g.arc(x, y, .135 * U, 0, TAU); g.stroke();
      g.fillStyle = e.ink; g.beginPath(); g.arc(x, y, .112 * U, 0, TAU); g.fill();
      g.fillStyle = e.bg; g.beginPath(); g.arc(x - .05 * U, y - .05 * U, .03 * U, 0, TAU); g.fill();
      g.restore();
      // lashes
      g.globalAlpha = w * .9; g.strokeStyle = e.ink; g.lineWidth = 1.3 * e.lw; g.beginPath();
      for (let i = 2; i < 17; i++) { const x = (-.62 + i / 18 * 1.24), y = -.54 * .62 * (1 - (x / .62) ** 2) * (2 * e.lid - 1); g.moveTo(x * U, y * U); g.lineTo((x * 1.02) * U, (y - .075 * e.lid) * U); }
      g.stroke(); g.globalAlpha = 1;
    },
  },
  waves: {
    p(i, u, t, e, o) {
      const b = i < 20 ? 0 : 1, j = i % 20, x = mix(e.ax, -e.ax, u) * .94, n = x / e.ax;
      const turn = smooth(-.25, .25, sin(t * 1.05)), amp = mix(.16, 1, b ? 1 - turn : turn) * e.act;
      o[0] = x;
      o[1] = (b ? .36 : -.36) * min(e.ay, 1.2) + exp(-n * n * 3.4) * amp * .46 * (j / 19 * 2 - 1) * sin(n * 7 + (b ? -1 : 1) * t * 3.1 + j * .1) * (.62 + .38 * sin(n * 3.1 + t * 1.9 + b));
    },
    s(i) { const j = i % 20; return [.3 + .55 * abs(j / 19 * 2 - 1), i < 20 ? 0 : 1, 1, 0]; },
  },
  ask: {
    p(i, u, t, e, o) { const j = i / 39, x = mix(e.ax, -e.ax, u) * .9, n = x / e.ax; o[0] = x; o[1] = exp(-n * n * 3.6) * mix(.05, 1, e.act) * .62 * (j * 2 - 1) * sin(n * 7.5 + t * 3.4 + j * 1.7) * (.6 + .4 * sin(n * 3 + t * 2.1)); },
    s(i) { return [.25 + .55 * abs(i / 39 * 2 - 1), 0, 1, 0]; },
  },
  answer: {
    p(i, u, t, e, o) { const j = i / 39, x = mix(e.ax, -e.ax, u) * .9, n = x / e.ax; o[0] = x; o[1] = exp(-n * n * 3.1) * mix(.05, 1, e.act) * .7 * (j * 2 - 1) * sin(n * 6 + t * 2.6 + j * 1.4) * (.62 + .38 * sin(n * 4.2 - t * 1.6)); },
    s(i) { return [.3 + .6 * abs(i / 39 * 2 - 1), 1, 1, 0]; },
  },
  rings: {
    p(i, u, t, e, o) {
      const a = u * TAU, r = (.05 + i / 39 * .98) * (1 + .05 * sin(a * 3 + 1) + .03 * sin(a * 5 + i * .13) + .025 * sin(a * 2 - i * .19));
      o[0] = cos(a) * r * 1.12; o[1] = sin(a) * r * .9;
    },
    s(i, t, e) { const g = exp(-(((i - SH.rings.at(t, e)) / .9) ** 2)); return [mix(.3, 1, g), smooth(.3, .7, g), 1 + g * 2.2, 0]; },
    at(t, e) { return e.over ? clamp((Math.hypot(e.mx / 1.12, e.my / .9) - .05) / .98 * 39, 2, 38) : 20 + 16 * sin(t * .55); },
    post(g, e, w, t) { const q = [0, 0]; SH.rings.p(SH.rings.at(t, e), .87, t, e, q); g.globalAlpha = w; g.fillStyle = e.red; g.beginPath(); g.arc(q[0] * e.U, q[1] * e.U, .032 * e.U, 0, TAU); g.fill(); g.globalAlpha = 1; },
  },
  sheets: {
    p(i, u, t, e, o) {
      const k = floor(i / 8), m = i % 8, w = SH.sheets.on(k, t, e);
      let a, b;
      if (!m) { const q = u * 4 % 4, f = q % 1; [a, b] = u === 1 ? [-.5, -.62] : q < 1 ? [-.5 + f, -.62] : q < 2 ? [.5, -.62 + f * 1.24] : q < 3 ? [.5 - f, .62] : [-.5, .62 - f * 1.24]; }
      else { b = -.5 + m * .125; a = mix(.4, m === 7 ? -.05 : -.4 + .12 * hash(i), u); }
      o[0] = ((a - b) * .86 - w * .22) * .9; o[1] = ((a + b) * .46 + (2 - k) * .285 - w * .07) * .88;
    },
    on(k, t, e) { const c = t * .7 % 5, d = min(abs(c - k - .5), 5 - abs(c - k - .5)); return smooth(.75, .3, d) * e.act; },
    s(i, t, e) { const k = floor(i / 8), m = i % 8, w = SH.sheets.on(k, t, e); return m ? [mix(.4, .95, w), m === 4 ? w : 0, m === 4 ? 1.3 + 3.2 * w : 1.2, 0] : [mix(.6, 1, w), 0, 1.5, 1]; },
  },
  tagged: {
    p(i, u, t, e, o) {
      const r = floor(i / 5), m = i % 5, y = (-.77 + r * .22), R = 1.02;
      const w = [.3 + .3 * hash(r), .22 + .34 * hash(r + 20), .2 + .25 * hash(r + 40)], gap = .07, tot = w[0] + w[1] + w[2] + gap * 2;
      if (m < 3) { let s = R; for (let q = 0; q < m; q++) s -= w[q] + gap; o[0] = mix(s, s - w[m], u); o[1] = y; return; }
      const c = SH.tagged.on(r, t), sd = m === 3 ? 1 : -1;
      brk(u, (m === 3 ? R + .09 : R - tot - .09) + sd * (1 - c) * .35, y, .085, .045, sd, o);
    },
    on(r, t) { const x = (t * .55 - r * .1) % 3; return x < 0 ? 0 : smooth(0, .22, x) * (1 - smooth(2.8, 3, x)); },
    s(i, t) { const r = floor(i / 5), m = i % 5, c = SH.tagged.on(r, t), red = r % 3 === 1; return m < 3 ? [mix(.28, r % 3 === 2 ? .45 : .95, c), red ? c : 0, 4.2, 0] : [c * (r % 3 === 2 ? .55 : 1), red ? 1 : 0, 2, 0]; },
  },
  api: {
    p(i, u, t, e, o) {
      if (i < 2) return brk(u, (i ? -1 : 1) * (.2 + .02 * sin(t * 2)), 0, .3, .09, i ? -1 : 1, o);
      if (i < 14) { const k = floor((i - 2) / 2), sd = i % 2 ? -1 : 1, q = apiEnd(k, e); return brk(u, q[0] + sd * .085, q[1], .11, .035, sd, o); }
      if (i < 38) return SH.api.wire(floor((i - 14) / 4), ((i - 14) % 4 - 1.5), u, e, o);
      o[0] = o[1] = 0;
    },
    wire(k, f, u, e, o) { const q = apiEnd(k, e), x0 = q[2] * .3, y0 = (k % 3 - 1) * .16, x1 = q[0] - q[2] * .13, b = f * .03 * sin(u * PI); const v = u * u * (3 - 2 * u); o[0] = mix(x0, x1, u); o[1] = mix(y0, q[1], v) + b; },
    s(i) { return i < 2 ? [1, 0, 2.6, 0] : i < 14 ? [.9, 0, 1.7, 0] : i < 38 ? [.42, 0, .9, 0] : HID; },
    post(g, e, w, t) {
      const q = [0, 0]; g.fillStyle = e.red; g.globalAlpha = w;
      for (let k = 0; k < 6; k++) { let x = (t * .42 + k * .37) % 1; if (k % 2) x = 1 - x; SH.api.wire(k, 0, x, e, q); g.globalAlpha = w * smooth(0, .12, x) * (1 - smooth(.88, 1, x)); g.beginPath(); g.arc(q[0] * e.U, q[1] * e.U, .026 * e.U, 0, TAU); g.fill(); }
      g.beginPath(); g.globalAlpha = w; g.arc(0, 0, (.06 + .01 * sin(t * 3)) * e.U, 0, TAU); g.fill(); g.globalAlpha = 1;
    },
  },
  choose: {
    p(i, u, t, e, o) {
      if (i > 9) { o[0] = o[1] = 0; return; }
      const k = floor(i / 2) - 2, sd = i % 2 ? -1 : 1, c = k ? 0 : 1, z = c ? mix(.8, 1, e.act) : mix(.62, .55, e.act);
      brk(u, k * .74 + sd * .3 * z + Math.sign(k) * .02, 0, .46 * z, .09 * z, sd, o);
    },
    s(i, t, e) { if (i > 9) return HID; const k = abs(floor(i / 2) - 2); return k ? [.5 - k * .17, 0, 1.5, 0] : [1, e.act, 2.4, 0]; },
    post(g, e, w) {
      if (!portrait) return; const z = mix(.8, 1, e.act), h = .74 * z * e.U, b = h * 1100 / 1700;
      g.globalAlpha = w * mix(.35, 1, e.act); g.drawImage(portrait, -b / 2, -h / 2, b, h); g.globalAlpha = 1;
    },
  },
  cube: {
    E: [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]],
    v(k, r, a, b, o) {
      let x = (k & 1 ? 1 : -1) * r, y = (k & 2 ? 1 : -1) * r, z = (k & 4 ? 1 : -1) * r;
      [x, z] = [x * cos(a) - z * sin(a), x * sin(a) + z * cos(a)];
      [y, z] = [y * cos(b) - z * sin(b), y * sin(b) + z * cos(b)];
      const q = 1 / (1 + z * .45); o[0] = x * q; o[1] = y * q;
    },
    p(i, u, t, e, o) {
      if (i >= 24) { o[0] = o[1] = 0; return; }
      const inner = i >= 12, [m, n] = SH.cube.E[i % 12], r = inner ? .26 : .52, a = inner ? -t * .7 + .4 : t * .45, b = inner ? .9 : .42;
      const A = [0, 0], B = [0, 0]; SH.cube.v(m, r, a, b, A); SH.cube.v(n, r, a, b, B);
      o[0] = mix(A[0], B[0], u); o[1] = mix(A[1], B[1], u);
    },
    s(i) { return i < 12 ? [.95, 0, 1.6, 0] : i < 24 ? [.9, 1, 1.4, 0] : HID; },
  },
  open: {
    p(i, u, t, e, o) {
      const x0 = mix(-e.ax, e.ax, i / 39) * .97, y = mix(-e.ay, e.ay, u) * 1.02;
      const mx = e.over ? e.mx : 0, my = e.over ? e.my : .02, g = .5 * (.86 + .14 * sin(t * 1.4)) * e.act, d = x0 - mx || .001;
      o[0] = x0 + Math.sign(d) * g * exp(-(((y - my) / .62) ** 2)) * exp(-abs(d) / .55); o[1] = y;
    },
    s() { return [.6, 0, 1, 0]; },
    post(g, e, w, t) { g.globalAlpha = w * e.act; g.fillStyle = e.red; g.beginPath(); g.arc((e.over ? e.mx : 0) * e.U, (e.over ? e.my : .02) * e.U, .075 * e.U, 0, TAU); g.fill(); g.globalAlpha = 1; },
  },
  dialog: {
    r(i, t) { return (floor(i / 2) / 20 + t * .09) % 1; },
    p(i, u, t, e, o) { const b = i % 2 ? 1 : -1, r = SH.dialog.r(i, t) * .93 + .06, a = u * TAU; o[0] = b * .52 + cos(a) * r; o[1] = sin(a) * r; },
    s(i, t) { const r = SH.dialog.r(i, t); return [.75 * (1 - r) * smooth(0, .08, r), i % 2 ? 1 : 0, 1.1, 0]; },
    post(g, e, w) { g.globalAlpha = w; for (const b of [1, -1]) { g.fillStyle = b > 0 ? e.red : e.ink; g.beginPath(); g.arc(b * .52 * e.U, 0, .065 * e.U, 0, TAU); g.fill(); } g.globalAlpha = 1; },
  },
  ready: {
    p(i, u, t, e, o) {
      const x = mix(e.ax, -e.ax, u) * 1.02, y = mix(-.5, .5, i / 39), f = smooth(-.02, .75, x / e.ax);
      o[0] = x; o[1] = y * (1 - .35 * f * sin(i)) + f * .42 * sin(x * 4.2 + i * 1.9 + t * 1.3) * cos(i * 2.7 + x * 2.2 + t * .5);
    },
    s(i) { return [.62, 0, 1.05, 0]; },
    post(g, e, w) {
      const U = e.U, o = [0, 0]; g.globalAlpha = w; g.strokeStyle = e.red; g.lineWidth = 4 * e.lw; g.lineJoin = 'miter';
      for (const sd of [1, -1]) { g.beginPath(); for (let n = 0; n <= 60; n++) { brk(n / 60, sd * .2 - .12, 0, .64, .12, sd, o); g.lineTo(o[0] * U, o[1] * U); } g.stroke(); }
      g.globalAlpha = 1;
    },
  },
};

class Engraver {
  constructor(cv, shape, { night = false, dx = 0, dy = 0, zoom = 1 } = {}) {
    Object.assign(this, { cv, g: cv.getContext('2d'), A: shape, B: shape, k: 1, act: 1, lid: 1, ex: 0, ey: 0, mx: 0, my: 0, over: false, dx, dy, zoom, look: null });
    this.ink = night ? '#fff' : '#0B0B0C'; this.red = night ? '#F2525F' : '#D7192B'; this.bg = night ? '#0B0B0C' : '#EFEFEC';
    this.c0 = night ? [255, 255, 255] : [11, 11, 12]; this.c1 = night ? [242, 82, 95] : [215, 25, 43];
    this.nb = 2 + Math.random() * 3; engines.push(this);
  }
  size() {
    const r = this.cv.getBoundingClientRect(), d = min(devicePixelRatio || 1, 2);
    this.d = d; this.w = this.cv.clientWidth; this.h = this.cv.clientHeight;
    this.cv.width = max(1, this.w * d); this.cv.height = max(1, this.h * d);
    this.U = min(this.w, this.h) / 2 * this.zoom; this.ax = this.w / 2 / this.U; this.ay = this.h / 2 / this.U; this.lw = view.rem / 10 * 1.15; this.r = r;
  }
  to(s, ms = 1300) { if (s === this.B) return; this.A = this.k > .5 ? this.B : this.A; this.B = s; this.k = 0; tw(this, { k: 1 }, ms, E.lin); }
  draw(t) {
    if (!this.w) this.size();
    const g = this.g, U = this.U, r = this.cv.getBoundingClientRect();
    const px = (ptr.x - r.left - r.width / 2) / U - this.dx, py = (ptr.y - r.top - r.height / 2) / U - this.dy;
    this.over = ptr.on && abs(px) < this.ax && abs(py) < this.ay;
    this.mx += (px - this.mx) * .14; this.my += (py - this.my) * .14;
    // the eye follows the pointer, or wanders gently
    let lx = sin(t * .5) * .5, ly = sin(t * .73) * .25;
    if (this.look) [lx, ly] = this.look; else if (ptr.on) { const q = Math.hypot(px, py) || 1, m = min(1, q / 1.2); lx = px / q * m; ly = py / q * m; }
    this.ex += (lx * .17 - this.ex) * .09; this.ey += (ly * .055 - this.ey) * .09;
    if (t > this.nb) { const q = (t - this.nb) / .26; this.lid = q >= 1 ? 1 : 1 - .96 * sin(q * PI); if (q >= 1) this.nb = t + 2.5 + Math.random() * 4; }
    g.setTransform(this.d, 0, 0, this.d, (this.w / 2 + this.dx * U) * this.d, (this.h / 2 + this.dy * U) * this.d);
    g.clearRect(-this.w * 2, -this.h * 2, this.w * 4, this.h * 4);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const A = SH[this.A], B = SH[this.B], a = [0, 0], b = [0, 0], m = this.k < 1;
    const c0 = this.c0, c1 = this.c1;
    for (let i = 0; i < LN; i++) {
      const k = m ? E.io(clamp(this.k * 1.5 - i / LN * .5)) : 1;
      const sb = B.s(i, t, this), sa = k < 1 ? A.s(i, t, this) : sb;
      const al = mix(sa[0], sb[0], k), rd = mix(sa[1], sb[1], k), wd = mix(sa[2], sb[2], k), fl = mix(sa[3], sb[3], k);
      if (al < .01) continue;
      g.beginPath();
      for (let n = 0; n <= PT; n++) {
        const u = n / PT; B.p(i, u, t, this, b);
        if (k < 1) { A.p(i, u, t, this, a); b[0] = mix(a[0], b[0], k); b[1] = mix(a[1], b[1], k); }
        n ? g.lineTo(b[0] * U, b[1] * U) : g.moveTo(b[0] * U, b[1] * U);
      }
      if (fl > .9) { g.fillStyle = this.bg; g.fill(); }
      g.strokeStyle = `rgba(${mix(c0[0], c1[0], rd) | 0},${mix(c0[1], c1[1], rd) | 0},${mix(c0[2], c1[2], rd) | 0},${al})`;
      g.lineWidth = wd * this.lw; g.stroke();
    }
    if (m && A.post) A.post(g, this, 1 - smooth(0, .3, this.k), t);
    if (B.post) B.post(g, this, m ? smooth(.7, 1, this.k) : 1, t);
  }
}

/* engraved bust: her portrait as 3D relief, cut in horizontal lines. Drag to turn. */
let portrait = null;                              // small pre-scaled copy used by the 2D drawings
class Bust {
  constructor(cv) {
    Object.assign(this, { cv, g: cv.getContext('2d'), yaw: 0, ty: 0, drag: null, grow: 0 }); engines.push(this);
    const host = cv.parentElement;
    host.addEventListener('pointerdown', e => { this.drag = { x: e.clientX, y: this.yaw }; host.setPointerCapture(e.pointerId); });
    host.addEventListener('pointermove', e => { if (this.drag) this.ty = clamp(this.drag.y + (e.clientX - this.drag.x) / (34 * view.rem), -.72, .72); });
    for (const n of ['pointerup', 'pointercancel']) host.addEventListener(n, () => { this.drag = null; this.free = now(); });
  }
  bake(img) {
    const C = this.C = 170, N = this.N = 128, c = document.createElement('canvas'); c.width = C; c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    const m = document.createElement('canvas'); m.width = C * 3; m.height = N * 3; const h = m.getContext('2d'); h.imageSmoothingQuality = 'high';
    h.drawImage(img, 0, 0, C * 3, N * 3); g.drawImage(m, 0, 0, C, N);
    const d = g.getImageData(0, 0, C, N).data; this.L = new Float32Array(C * N); this.Z = new Float32Array(C * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < C; x++) {
      const i = y * C + x, l = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255, u = x / (C - 1), v = y / (N - 1);
      const win = smooth(1, .7, Math.hypot((u - .5) / .53, (v - .46) / .56));
      this.L[i] = clamp((l - .1) / .74) ** 1.7 * win;
      const hd = sqrt(max(0, 1 - ((u - .5) / .47) ** 2 - ((v - .42) / .56) ** 2)), nose = .13 * exp(-(((u - .5) / .075) ** 2) - ((v - .54) / .1) ** 2);
      this.Z[i] = hd * .72 + nose + l * .1 + smooth(.72, .95, v) * .16 * cos((u - .5) * 2.6);
    }
  }
  size() { const d = min(devicePixelRatio || 1, 2); this.d = d; this.w = this.cv.clientWidth; this.h = this.cv.clientHeight; this.cv.width = max(1, this.w * d); this.cv.height = max(1, this.h * d); }
  draw(t) {
    if (!this.L) return; if (!this.w) this.size();
    if (!this.drag && !(now() - this.free < 2500)) this.ty = sin(t * .55) * .5 - .08;
    this.yaw += (this.ty - this.yaw) * .1;
    const { g, C, N, L, Z } = this, U = this.h * .505, c = cos(this.yaw), s = sin(this.yaw), sp = 2 / N * U * .5;
    g.setTransform(this.d, 0, 0, this.d, this.w * .275 * this.d, this.h * .455 * this.d); g.clearRect(-this.w, -this.h, this.w * 2, this.h * 2); g.fillStyle = '#fff';
    const X = new Float32Array(C), Y = new Float32Array(C), H = new Float32Array(C);
    for (let y = 0; y < N; y++) {
      const gr = smooth(0, .25, this.grow * 1.25 - y / N), v = (y / (N - 1) - .48) * 1.86; if (!gr) continue;
      for (let x = 0; x < C; x++) {
        const i = y * C + x, x0 = (x / (C - 1) - .5) * 1.22, z0 = Z[i] - .36, x1 = x0 * c + z0 * s, z1 = z0 * c - x0 * s, p = 1 / (1 - z1 * .2);
        X[x] = x1 * p * U; Y[x] = (v * p - z1 * .05) * U; H[x] = L[i] * sp * 1.06 * gr;
      }
      g.beginPath();
      for (let x = 0; x < C; x++) x ? g.lineTo(X[x], Y[x] - H[x]) : g.moveTo(X[x], Y[x] - H[x]);
      for (let x = C - 1; x >= 0; x--) g.lineTo(X[x], Y[x] + H[x]);
      g.globalAlpha = .96; g.fill();
    }
    g.globalAlpha = 1;
  }
}

/* ═════════ slides ═════════ */
const slides = $$('.slide');
const hooks = slides.map(() => ({ enter() {}, leave() {}, draw() {}, pick() {} }));
// page number on every slide, from its position, so it stays right when slides are added or moved
const pad = n => String(n).padStart(2, '0');
slides.forEach((s, i) => {
  const p = document.createElement('p');
  p.className = 'num'; p.dir = 'ltr';
  p.setAttribute('aria-label', `الشريحة ${i + 1} من ${slides.length}`);
  p.innerHTML = `<b>${pad(i + 1)}</b><span>/</span>${pad(slides.length)}`;
  ($('.box', s) || s).append(p);
});
const S = GL.S;
const mount = i => { if (GL.ok && GL.cv.parentElement !== slides[i]) slides[i].prepend(GL.cv); };
const setGL = o => { for (const k in o) { tweens = tweens.filter(t => !(t.o === S && t.k === k)); S[k] = o[k]; } };
const FULL = { a: 1, k: 0, dev: 1, open: 3, lid: 1, spread: 1, line: 1, lens: 0, f: 0, org: 0, mos: 0, texts: 0, photo: 0, cell: 8.8, dim: 1 };

/* 1 · cover: an eye opens, the engraving spreads, the photograph develops */
hooks[0].enter = from => {
  mount(0);
  if (from === 1) {
    tw(S, { k: 0 }, 1900, E.io); tw(S, { f: 0 }, 700, E.sine); tw(S, { texts: 0 }, 300);
    tw(S, { spread: 1, line: 1, lens: 1 }, 900, E.sine, 1300);
    S.photo = 1; tw(S, { photo: 0 }, 800, E.sine, 1500); S.dev = 1; S.open = 3; S.lid = 1; return;
  }
  setGL(FULL);
  if (RM) return;
  setGL({ dev: 0, open: 0, lid: .02 });
  tw(S, { open: .5 }, 1100, E.out, 250); tw(S, { lid: 1 }, 1700, E.io, 900);
  tw(S, { open: 2.2 }, 2600, E.sine, 1700); tw(S, { dev: 1 }, 3400, E.sine, 2300); tw(S, { lens: 1 }, 800, E.sine, 5200);
};

/* 2 · the problem: one lit bracket among the forgotten */
{
  const cards = $$('.proof .card', slides[1]);
  const show = n => {
    cards.forEach((c, i) => c.classList.toggle('lit', i === n));
    const r = GL.ok && GL.rects(), { CELL } = GL;
    if (n === 1) { setGL({ texts: 0 }); tw(S, { texts: 1 }, 1500, E.lin); }
    if (n === 2 && r) for (const d of [0, 520]) later(() => GL.ripple(r.cx + CELL.x * view.rem, r.cy + CELL.y * view.rem), d);
    if (n === 0 && r) GL.ripple(r.cx + CELL.x * view.rem, r.cy + CELL.y * view.rem);
  };
  hooks[1].pick = n => { clearLater(); show(n); };
  cards.forEach((c, i) => c.addEventListener('click', () => hooks[1].pick(i)));
  hooks[1].enter = from => {
    mount(1); cards.forEach(c => c.classList.remove('lit'));
    let d = 1100;
    if (from === 0) {
      setGL({ org: 0, mos: 0, texts: 0, cell: 8.8, a: 1, dim: 1 });
      tw(S, { photo: 1 }, 500, E.sine); tw(S, { spread: 0, lens: 0 }, 600, E.sine); tw(S, { k: 1 }, 2300, E.io); tw(S, { f: 1 }, 1500, E.sine, 1000);
      d = 2700;
    } else { setGL({ ...FULL, k: 1, photo: 1, spread: 0, f: 0 }); tw(S, { f: 1 }, 1200, E.sine, 500); }
    later(() => show(0), d); later(() => show(1), d + 1300); later(() => show(2), d + 3300); later(() => cards.forEach(c => c.classList.remove('lit')), d + 5300);
  };
}

/* 3 · why Nabiha: four decisions, one life */
{
  const li = $$('.life li', slides[2]);
  const show = n => li.forEach((x, i) => { x.classList.toggle('in', i <= n); x.classList.toggle('now', i === n); });
  hooks[2].pick = n => { clearLater(); if (n < 4) { show(3); li.forEach((x, i) => x.classList.toggle('now', i === n)); } };
  li.forEach((x, i) => x.addEventListener('click', () => hooks[2].pick(i)));
  hooks[2].enter = () => { show(-1); [900, 1900, 2900, 3900].forEach((d, i) => later(() => show(i), d)); };
}

/* 4 · the solution */
{
  const c = $$('.trio canvas', slides[3]);
  const bust = new Bust(c[0]), w = new Engraver(c[1], 'waves', { dy: -.02, zoom: .94 }), p = new Engraver(c[2], 'api', { dy: -.06, zoom: .8 });
  hooks[3].bust = bust;
  hooks[3].enter = () => { bust.grow = 0; tw(bust, { grow: 1 }, 2200, E.sine, 500); };
  hooks[3].draw = t => { bust.draw(t); w.draw(t); p.draw(t); };
}

/* 4 · how it works: the question travels to her voice */
{
  const s = slides[4], li = $$('.steps li', s), bt = $$('.steps .card', s), q = $('.q', s), a = $('.a', s);
  const en = bt.map(b => new Engraver($('canvas', b), b.dataset.v, b.dataset.v === 'sheets' ? { dx: -.42, dy: -.3, zoom: .6 } : { dy: -.06, zoom: .78 }));
  const step = n => {
    li.forEach((l, i) => l.classList.toggle('passed', i <= n));
    bt.forEach((b, i) => b.classList.toggle('now', i === n));
    en.forEach((e, i) => tw(e, { act: i === n || (n === 3 && i === 0) ? 1 : .12 }, 700, E.out));
    q.classList.toggle('in', n >= 1); a.classList.toggle('in', n >= 3);
  };
  hooks[4].pick = n => { clearLater(); step(n); };
  bt.forEach((b, i) => b.addEventListener('click', () => hooks[4].pick(i)));
  hooks[4].enter = () => { en.forEach(e => e.act = .1); step(-1); [900, 2300, 4300, 6500].forEach((d, i) => later(() => step(i), d)); };
  hooks[4].draw = t => en.forEach(e => e.draw(t));
}

/* 5 · features: one engraving, six ideas */
{
  const s = slides[5], b = $$('.feats button', s), e = new Engraver($('.stage canvas', s), 'eye', { zoom: .9 });
  let cur = 0;
  const show = n => { cur = n; b.forEach((x, i) => x.classList.toggle('now', i === n)); e.to(b[n].dataset.v); };
  const auto = () => later(() => { show((cur + 1) % 6); auto(); }, 3300);
  hooks[5].pick = n => { clearLater(); show(n); };
  b.forEach((x, i) => { x.addEventListener('click', () => hooks[5].pick(i)); x.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse' && now() - ptr.moved < 120) hooks[5].pick(i); }); });
  hooks[5].enter = () => { e.A = e.B = 'eye'; e.k = 1; show(0); if (!RM) auto(); };
  hooks[5].draw = t => e.draw(t);
}

/* 6 · the first avatar: three ages on the dial */
{
  const s = slides[6], c = $$('.ages .card', s), q = $('.quote', s), svg = $('.dial', s);
  const AGE = [12, 19, 33], DEV = [.4, .58, 1], CX = -430, CY = 540, R = 640, DEG = .95;
  let h = '<g>';
  for (let y = 0; y <= 90; y++) {
    const a = (y - 33) * DEG, big = AGE.includes(y), len = big ? 46 : y % 10 ? 16 : 28;
    h += `<line x1="${CX + R}" x2="${CX + R + len}" y1="${CY}" y2="${CY}" transform="rotate(${a} ${CX} ${CY})" stroke="${big ? '#F2525F' : '#fff'}" stroke-width="${big ? 5 : 2}" stroke-linecap="round" opacity="${big ? 1 : y % 10 ? .38 : .6}"/>`;
  }
  h += `</g><circle cx="${CX}" cy="${CY}" r="${R - 14}" fill="none" stroke="#fff" opacity=".22" stroke-width="1.5"/><circle cx="${CX + R + 72}" cy="${CY}" r="9" fill="#F2525F"/>`;
  svg.innerHTML = h; const g = $('g', svg);
  const show = n => {
    c.forEach((x, i) => x.classList.toggle('now', i === n));
    g.style.transformOrigin = `${CX}px ${CY}px`; g.style.transform = `rotate(${(33 - AGE[n]) * DEG}deg)`;
    tw(S, { dev: DEV[n] }, 1500, E.sine); q.classList.toggle('in', n >= 1);
  };
  // the dial hugs the edge of the portrait whatever the screen ratio
  engines.push({ size() { if (!GL.ok) return; const A = GL.rects().A; svg.style.left = min(60, (A.x + A.w - view.w / 2) / view.rem + 96 - 25.9) + 'rem'; } });
  hooks[6].pick = n => { clearLater(); show(n); };
  c.forEach((x, i) => x.addEventListener('click', () => hooks[6].pick(i)));
  hooks[6].enter = () => {
    mount(6); setGL({ ...FULL, dev: 0, spread: .8, open: .2 }); tw(S, { open: 2.4 }, 2000, E.sine, 300); tw(S, { lens: 1 }, 600, E.sine, 5200);
    q.classList.remove('in'); show(0); later(() => show(1), 2400); later(() => show(2), 4900);
  };
}

/* 7 · live demo: three screens */
{
  const s = slides[7], f = $$('figure', s);
  let zoomed = null;
  const unzoom = () => { if (!zoomed) return false; zoomed.classList.remove('zoom'); s.classList.remove('zoomed'); zoomed = null; return true; };
  const focus = n => {
    if (f[n].dataset.slot === 'big') { if (!unzoom()) { zoomed = f[n]; zoomed.classList.add('zoom'); s.classList.add('zoomed'); } return; }
    unzoom(); const big = f.find(x => x.dataset.slot === 'big'); s.classList.add('moving');
    setTimeout(() => { [big.dataset.slot, f[n].dataset.slot] = [f[n].dataset.slot, 'big']; }, 130);
    setTimeout(() => s.classList.remove('moving'), RM ? 160 : 900);
  };
  f.forEach((x, i) => $('button', x).addEventListener('click', () => focus(i)));
  hooks[7].pick = n => f[n] && focus(n);
  hooks[7].escape = unzoom;
  hooks[7].enter = () => { unzoom(); ['top', 'low', 'big'].forEach((v, i) => f[i].dataset.slot = v); };
}

/* 8 · demo video: plays from the file beside the deck */
{
  const s = slides[8], pl = $('.player', s), v = $('video', pl), bar = $('.seek u', pl), clock = $('.clock', pl), miss = $('.miss', pl);
  const mmss = t => `${floor(t / 60)}:${String(floor(t % 60)).padStart(2, '0')}`;
  const sync = () => { pl.classList.toggle('playing', !v.paused && !v.ended); if (v.duration) { bar.style.width = v.currentTime / v.duration * 100 + '%'; clock.textContent = `${mmss(v.currentTime)} / ${mmss(v.duration)}`; } };
  const toggle = () => { if (miss.hidden === false) return; if (v.paused || v.ended) { pl.classList.add('started'); v.play().catch(() => {}); } else v.pause(); };
  ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'seeked'].forEach(n => v.addEventListener(n, sync));
  v.addEventListener('error', () => { miss.hidden = false; $('.play', pl).style.display = 'none'; });
  pl.addEventListener('click', e => { if (e.target.closest('.seek')) return; toggle(); });
  $('.seek', pl).addEventListener('click', e => { const r = e.currentTarget.getBoundingClientRect(); if (v.duration) { v.currentTime = clamp((e.clientX - r.left) / r.width) * v.duration; pl.classList.add('started'); } });
  hooks[8].pick = n => { if (n === 0) toggle(); };
  hooks[8].enter = () => { v.pause(); if (v.readyState) v.currentTime = 0; pl.classList.remove('started', 'playing'); bar.style.width = '0%'; };
  hooks[8].leave = () => v.pause();
}

/* 9 · cross-platform: VR headset, and the web on any device */
{
  const s = slides[9], box = $('.devs', s), d = $$('.dev', s);
  // reuse the live-demo screenshots instead of embedding them twice
  $$('[data-shot]', s).forEach(x => { const src = $(`.s7 img[data-key="${x.dataset.shot}"]`)?.src; if (!src) return; if (x.tagName === 'IMG') x.src = src; else x.setAttribute('href', src); });
  const show = n => { box.classList.toggle('focus', n >= 0 && n < d.length); d.forEach((x, i) => x.classList.toggle('now', i === n)); };
  let on = -1;
  hooks[9].pick = n => { clearLater(); on = n === on || n >= d.length ? -1 : n; show(on); };
  d.forEach((x, i) => x.addEventListener('click', () => hooks[9].pick(i)));
  hooks[9].enter = () => { on = -1; show(-1); if (!RM) { d.forEach((_, i) => later(() => show(on = i), 3000 + i * 2400)); later(() => show(on = -1), 3000 + d.length * 2400); } };
}

/* 10 · the technology: WebXR and the LLM */
{
  const en = $$('.tech .card', slides[10]).map(c => new Engraver($('canvas', c), c.dataset.v, { night: true, zoom: .9 }));
  en.forEach(e => e.bg = '#1B1B1E');
  hooks[10].draw = t => en.forEach(e => e.draw(t));
}

/* 8 · the need */
{
  const en = $$('.trio .card', slides[11]).map(c => new Engraver($('canvas', c), c.dataset.v, { zoom: .98 }));
  hooks[11].enter = () => { en[0].act = 0; tw(en[0], { act: 1 }, 1600, E.io, 900); };
  hooks[11].draw = t => en.forEach(e => e.draw(t));
}

/* 9 · partners: benefit flows out, participation flows in */
{
  const s = slides[12], hub = new Engraver($('.hub', s), 'eye', { zoom: .98 }), cv = $('.wires', s), g = cv.getContext('2d'), n = $$('.card', s);
  hub.bg = '#FAFAF8';
  let on = -1, d = 1; const heat = n.map(() => 0); const W = { k: 0 };
  engines.push({ size() { d = min(devicePixelRatio || 1, 2); cv.width = max(1, cv.clientWidth * d); cv.height = max(1, cv.clientHeight * d); } });
  const ends = n.map((_, i) => ({ x: i < 3 ? 129.2 : 62.8, y: 35.5 + (i % 3) * 20.9 + 9.1, s: i < 3 ? 1 : -1, r: i % 3 - 1 }));
  const at = (e, j, u) => { const x1 = 96 + e.s * (e.r ? 13 : 21), y1 = 65 + e.r * 9, f = j * .55 * sin(u * PI), v = u * u * (3 - 2 * u); return [mix(e.x, x1, u), mix(e.y, y1, v) + f]; };
  const set = i => { on = i; n.forEach((c, k) => c.classList.toggle('now', k === i)); hub.look = i < 0 ? null : [ends[i].s, (i % 3 - 1) * .9]; };
  n.forEach((c, i) => { c.addEventListener('pointerenter', () => { clearLater(); set(i); }); c.addEventListener('pointerleave', () => set(-1)); c.addEventListener('focus', () => set(i)); c.addEventListener('blur', () => set(-1)); });
  hooks[12].pick = i => { clearLater(); if (n[i]) set(on === i ? -1 : i); };
  hooks[12].enter = () => { set(-1); W.k = 0; tw(W, { k: 1 }, 1600, E.sine, 600); if (!RM) { n.forEach((_, i) => later(() => set(i), 2400 + i * 650)); later(() => set(-1), 2400 + 6 * 650); } };
  hooks[12].draw = t => {
    const r = view.rem * d; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, 192, 108); g.lineCap = 'round';
    ends.forEach((e, i) => {
      heat[i] += ((on === i ? 1 : 0) - heat[i]) * .12;
      for (let j = -3; j <= 3; j++) {
        g.beginPath(); for (let q = 0; q <= 30; q++) { const p = at(e, j, q / 30 * W.k); q ? g.lineTo(...p) : g.moveTo(...p); }
        g.strokeStyle = heat[i] > .5 && !j ? '#D7192B' : '#0B0B0C'; g.globalAlpha = mix(.2, .75, heat[i]); g.lineWidth = mix(.11, .16, heat[i]); g.stroke();
      }
      if (W.k < 1) return;
      for (let q = 0; q < 2; q++) { const x = (t * mix(.24, .5, heat[i]) + i * .17 + q * .5) % 1, p = at(e, q ? 2 : -2, q ? x : 1 - x); g.globalAlpha = smooth(0, .1, x) * (1 - smooth(.9, 1, x)); g.fillStyle = q ? '#0B0B0C' : '#D7192B'; g.beginPath(); g.arc(p[0], p[1], mix(.5, .75, heat[i]), 0, TAU); g.fill(); }
    });
    g.globalAlpha = 1; hub.draw(t);
  };
}

/* 10 · roadmap: eyes open month by month. Drag to travel. */
{
  const s = slides[13], cv = $('.months', s), g = cv.getContext('2d'), li = $$('.phases li', s), head = $('.head', s), grab = $('.grab', s);
  const M = { v: 0 }, COL = ['#0B0B0C', '#5A5A5F', '#8E8E93', '#D7192B'], PW = 39.8, GAP = 2.4, TW = 166.4;
  const op = new Float32Array(96); let d = 1;
  engines.push({ size() { d = min(devicePixelRatio || 1, 2); cv.width = max(1, cv.clientWidth * d); cv.height = max(1, cv.clientHeight * d); } });
  const xOf = m => { const p = min(3, floor(m / 6)); return TW - p * (PW + GAP) - (m - p * 6) / 6 * PW; };
  const toM = cx => { const x = (cx - view.w / 2) / view.rem + 96 - 12.8, k = TW - x, p = clamp(floor(k / (PW + GAP)), 0, 3); return clamp(p * 6 + clamp((k - p * (PW + GAP)) / PW) * 6, 0, 24); };
  let held = false;
  grab.addEventListener('pointerdown', e => { clearLater(); held = true; grab.setPointerCapture(e.pointerId); tw(M, { v: toM(e.clientX) }, 350, E.out); });
  grab.addEventListener('pointermove', e => { if (held) { tweens = tweens.filter(t => t.o !== M); M.v = toM(e.clientX); } });
  for (const n of ['pointerup', 'pointercancel']) grab.addEventListener(n, () => held = false);
  hooks[13].pick = n => { if (n < 4) tw(M, { v: (n + 1) * 6 }, 1100, E.io); };
  hooks[13].enter = () => { op.fill(0); tweens = tweens.filter(t => t.o !== M); M.v = 0; tw(M, { v: 24 }, 6800, E.sine, 1300); };
  hooks[13].draw = t => {
    li.forEach((l, i) => l.style.setProperty('--p', clamp((M.v - i * 6) / 6)));
    head.style.left = (12.8 + xOf(M.v)) + 'rem';
    const r = view.rem * d; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, TW, 28); g.lineCap = 'butt'; g.lineJoin = 'miter';
    const rc = cv.getBoundingClientRect();
    for (let m = 0; m < 24; m++) for (let q = 0; q < 4; q++) {
      const p = floor(m / 6), i = m * 4 + q, want = q <= p && M.v > m + .35 + q * .12 ? 1 : 0;
      op[i] += (want - op[i]) * .11; const o = op[i], x = xOf(m) - PW / 12, y = 24.4 - q * 6.9;
      g.strokeStyle = o > .04 ? COL[p] : '#0B0B0C'; g.fillStyle = COL[p]; g.globalAlpha = mix(.17, 1, o);
      const hw = mix(1.9, 2.75, o), hh = 2.65, arm = .75; g.lineWidth = mix(.16, .26, o); g.beginPath();
      g.moveTo(x - hw + arm, y - hh); g.lineTo(x - hw, y - hh); g.lineTo(x - hw, y + hh); g.lineTo(x - hw + arm, y + hh);
      g.moveTo(x + hw - arm, y - hh); g.lineTo(x + hw, y - hh); g.lineTo(x + hw, y + hh); g.lineTo(x + hw - arm, y + hh); g.stroke();
      if (!m && !q && portrait) { g.globalAlpha = o; const h = 4.9, w = 3.2; g.drawImage(portrait, 12, 24, 196, 300, x - w / 2, y - h / 2, w, h); continue; }
      if (o < .03) continue;
      const bl = sin(t * .9 + i * 2.3) > .992 ? .1 : 1, e = o * bl, a = 1.95, b = 1.75 * e;
      g.lineWidth = .2; g.beginPath(); g.moveTo(x - a, y); g.quadraticCurveTo(x, y - b * 1.25, x + a, y); g.quadraticCurveTo(x, y + b * 1.25, x - a, y); g.closePath();
      g.save(); g.stroke(); g.clip(); const dx = ptr.x - rc.left - x * view.rem, dy = ptr.y - rc.top - y * view.rem, dl = ptr.on ? Math.hypot(dx, dy) || 1 : 1e9;
      g.beginPath(); g.arc(x + dx / dl * .55, y + dy / dl * .22, .62, 0, TAU); g.fill(); g.restore();
    }
    g.globalAlpha = 1;
  };
}

/* 11 · the team: four irises */
{
  const ir = $$('.iris', slides[15]);
  ir.forEach((x, k) => {
    let h = '<svg viewBox="-110 -110 220 220">';
    for (let i = 0; i < 120; i++) { const a = i / 120 * TAU, r = 92 + 16 * hash(i + k * 200); h += `<line x1="${cos(a) * 78}" y1="${sin(a) * 78}" x2="${cos(a) * r}" y2="${sin(a) * r}" stroke="#0B0B0C" stroke-width="1.3" opacity="${.35 + .5 * hash(i * 3 + k)}"/>`; }
    x.insertAdjacentHTML('afterbegin', h + '</svg>');
  });
  const v = ir.map(() => [0, 0]);
  hooks[15].draw = t => ir.forEach((x, i) => {
    const r = x.getBoundingClientRect(), dx = ptr.x - r.left - r.width / 2, dy = ptr.y - r.top - r.height / 2, l = Math.hypot(dx, dy) || 1, m = min(1, l / (12 * view.rem));
    const tx = ptr.on ? dx / l * m : sin(t * .6 + i), ty = ptr.on ? dy / l * m : cos(t * .8 + i) * .6;
    v[i][0] += (tx - v[i][0]) * .1; v[i][1] += (ty - v[i][1]) * .1;
    x.style.setProperty('--ex', v[i][0]); x.style.setProperty('--ey', v[i][1]);
  });
}

const FIN = 3.5;
/* 12 · the trace: one empty bracket becomes thousands, and they become her */
hooks[14].enter = () => {
  mount(14); GL.rip.length = 0;
  setGL({ ...FULL, a: 0, f: 1, org: 1, mos: 1, cell: FIN });
  if (RM) return;
  setGL({ cell: 62, f: 0, dev: 0 }); tw(S, { dev: 1 }, 3200, E.sine, 3300); tw(S, { f: 1 }, 700, E.sine, 200);
  S.lc = Math.log(62); tw(S, { lc: Math.log(FIN) }, 3300, E.io, 600);
  const speak = () => later(() => { if (now() - ptr.moved > 2500) { const r = GL.rects ? GL.rects().A : null; if (r) GL.ripple(r.x + r.w * .515, r.y + r.h * .61); } speak(); }, 3200);
  later(() => { speak(); }, 3600);
};
hooks[14].draw = () => { if (tweens.some(t => t.o === S && t.k === 'lc')) S.cell = exp(S.lc); };
let lastRip = 0;

/* ═════════ navigation ═════════ */
let cur = -1, anim = [];
const [shL, shR] = $$('.shut');
const nav = $('#nav'), index = $('#index');
const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
nav.innerHTML = `<button data-do="index" aria-label="فهرس الشرائح">${svg('M4 6h16M4 12h16M4 18h16')}</button>` +
  slides.map((s, i) => `<button class="t" data-i="${i}"><span>${s.dataset.name}</span></button>`).join('') +
  `<button data-do="full" aria-label="ملء الشاشة">${svg('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5')}</button>`;
index.innerHTML = '<ol>' + slides.map((s, i) => `<li><button data-i="${i}"><i>${String(i + 1).padStart(2, '0')}</i>${s.dataset.name}</button></li>`).join('') + '</ol>';
const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
const showIndex = v => { index.hidden = !v; if (v) ($('.now', index) || $('button', index)).focus(); };
nav.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; b.blur(); if (b.dataset.do === 'index') showIndex(true); else if (b.dataset.do === 'full') full(); else go(+b.dataset.i); });
index.addEventListener('click', e => { const b = e.target.closest('button'); showIndex(false); if (b) go(+b.dataset.i); });

function go(n) {
  if (n === cur || n < 0 || n >= slides.length) return;
  anim.forEach(a => a.finish()); anim = [];
  const from = cur, a = slides[from], b = slides[n]; cur = n;
  clearLater(); if (a) hooks[from].leave();
  $$('[data-i]', nav).forEach(x => x.classList.toggle('now', +x.dataset.i === n));
  $$('[data-i]', index).forEach(x => x.classList.toggle('now', +x.dataset.i === n));
  try { history.replaceState(null, '', '#' + (n + 1)); } catch { /* some browsers refuse this on local files */ }
  slides.forEach(s => { if (s !== a && s !== b) s.classList.remove('active', 'on'); s.style.zIndex = ''; });
  b.classList.remove('ghost', 'on'); b.classList.add('active');
  void b.offsetWidth;
  engines.forEach(e => e.cv && b.contains(e.cv) && e.size());
  hooks[n].enter(from);
  const done = () => a && a !== slides[cur] && a.classList.remove('active', 'on', 'ghost');
  if (!a) { b.classList.add('on'); return; }
  if (RM) { b.classList.add('on'); done(); return; }
  if (from + n === 1) {                                        // cover ⇄ problem: the camera pulls back, no cut
    b.style.zIndex = 1; a.style.zIndex = 2;
    if (from === 0) a.classList.add('ghost'); else a.classList.remove('active');
    setTimeout(done, 600); setTimeout(() => cur === n && b.classList.add('on'), from === 0 ? 900 : 500); return;
  }
  // red brackets close on the slide, then open onto the next one
  b.style.zIndex = 2;
  const ease = 'cubic-bezier(.76,0,.24,1)', T = 950, P = 230;
  const clip = b.animate([{ clipPath: 'inset(0 50%)' }, { clipPath: 'inset(0 -8%)' }], { duration: T, delay: P, easing: ease, fill: 'backwards' });
  const w = shL.offsetWidth, V = view.w;
  for (const [el, d] of [[shL, -1], [shR, 1]]) {
    el.style.visibility = 'visible';
    const x0 = d < 0 ? V / 2 - w : V / 2, x1 = d < 0 ? -.08 * V - w : 1.08 * V;
    anim.push(el.animate([{ transform: `translateX(${x0}px) scaleY(0)` }, { transform: `translateX(${x0}px) scaleY(1)` }], { duration: P, easing: 'cubic-bezier(.16,1,.3,1)' }));
    const m = el.animate([{ transform: `translateX(${x0}px)` }, { transform: `translateX(${x1}px)` }], { duration: T, delay: P, easing: ease });
    m.onfinish = () => el.style.visibility = 'hidden'; anim.push(m);
  }
  anim.push(clip); clip.onfinish = done;
  setTimeout(() => cur === n && b.classList.add('on'), P + 260);
}
const next = () => go(cur + 1), prev = () => go(cur - 1);

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (!index.hidden) { if (k === 'Escape' || k === 'o' || k === 'O') showIndex(false); return; }
  const btn = document.activeElement?.closest?.('button');
  if ((k === ' ' || k === 'Enter') && btn && btn.matches(':focus-visible')) return;
  if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ' || k === 'Enter') { e.preventDefault(); next(); }
  else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp' || k === 'Backspace') { e.preventDefault(); prev(); }
  else if (k === 'Home') go(0); else if (k === 'End') go(slides.length - 1);
  else if (k === 'f' || k === 'F') full(); else if (k === 'o' || k === 'O') showIndex(true);
  else if (k === 'r' || k === 'R') { clearLater(); hooks[cur].enter(-1); }
  else if (k === 'Escape') hooks[cur].escape?.();
  else if (/^[1-9]$/.test(k)) hooks[cur].pick(+k - 1);
});
let swipe = null;
addEventListener('touchstart', e => { swipe = e.touches.length === 1 && !e.target.closest('.grab,.night') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
addEventListener('touchend', e => { if (!swipe) return; const t = e.changedTouches[0], dx = t.clientX - swipe[0], dy = t.clientY - swipe[1]; if (abs(dx) > 60 && abs(dx) > abs(dy) * 1.6) dx > 0 ? next() : prev(); swipe = null; });

let idle;
const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 2400); };
addEventListener('pointermove', e => {
  if (!ptr.on) { ptr.sx = e.clientX; ptr.sy = e.clientY; }
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true; ptr.moved = now(); wake();
  if (cur === 14 && now() - lastRip > 420) { lastRip = now(); GL.ripple(ptr.x, ptr.y); }
});
addEventListener('pointerdown', e => { if (cur === 14) GL.ripple(e.clientX, e.clientY); });
document.addEventListener('pointerleave', () => { ptr.on = false; });
addEventListener('resize', measure);
addEventListener('hashchange', () => go((parseInt(location.hash.slice(1)) || 1) - 1));

/* ═════════ go ═════════ */
function frame(t) {
  runTweens(t);
  if (ptr.on) { ptr.sx += (ptr.x - ptr.sx) * .13; ptr.sy += (ptr.y - ptr.sy) * .13; } else { ptr.sx = ptr.sy = -9999; }
  if (cur >= 0) { hooks[cur].draw(t / 1000); if (GL.ok && GL.cv.parentElement === slides[cur]) GL.draw(t); }
  requestAnimationFrame(frame);
}
async function start() {
  const img = $('#src-portrait');
  await Promise.all([img.decode().catch(() => {}), document.fonts.load('700 40px "Aref Ruqaa"', 'ذاكرة'), document.fonts.load('700 40px "Readex Pro"', 'ذاكرة 12')]);
  portrait = document.createElement('canvas'); portrait.width = 220; portrait.height = 340;
  const pg = portrait.getContext('2d'); pg.imageSmoothingQuality = 'high'; pg.drawImage(img, 0, 0, 220, 340);
  if (GL.ok) GL.load(img); hooks[3].bust.bake(img);
  measure(); wake();
  if (GL.ok) { setGL(FULL); GL.draw(0); GL.warm(); setGL({ a: 0 }); }
  // paint every slide once behind a black veil, so nothing is drawn for the first time in front of the jury
  const veil = document.createElement('div'); veil.style.cssText = 'position:fixed;inset:0;background:#0B0B0C;z-index:99'; document.body.append(veil);
  slides.forEach(s => s.classList.add('active')); hooks.forEach(h => h.draw(0));
  await new Promise(r => { const go2 = setTimeout(r, 400); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(go2); r(); })); });
  slides.forEach(s => s.classList.remove('active')); veil.remove();
  go(clamp((parseInt(location.hash.slice(1)) || 1) - 1, 0, slides.length - 1));
  requestAnimationFrame(frame);
}
start();
})();
