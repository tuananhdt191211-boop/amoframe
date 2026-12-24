import type { PhotoFit } from "@/lib/section-photos";
import { isScene, SCENE, type SceneKind } from "./shot-kinds";

/**
 * Ba màn mở "Ảnh cưới" vẽ bằng một shader phủ màn hình (WebGL2, không cần Three.js): ảnh của chính hai bạn
 * ngoài vùng nét rồi rõ dần (`laynet`), trên tấm thiệp dưới nắng cửa sổ (`nang`), sau lớp lụa mỏng (`voan`).
 * 25 màn mở trong shot-scenes.ts chạy chung bộ máy này và chỉ tải khi mẫu cần tới.
 * Chữ là HTML phủ bên trên (ShotOpening.tsx). Khi chạm, canvas trong dần để lộ chính tấm thiệp bên dưới.
 */
export type ShotGL = "laynet" | "nang" | "voan";

const HEAD = `#version 300 es
precision highp float;
uniform vec2 R;      // cỡ canvas (px)
uniform float D;     // px canvas trên một px CSS
uniform float t;     // giây
uniform float p;     // 0 = đóng, 1 = mở xong
uniform vec4 F;      // tỉ lệ ảnh, điểm giữ lại x, y (gốc trên trái), độ phóng
uniform vec3 E, S;   // màu trầm của mẫu, màu nền của mẫu
uniform sampler2D T, W, P;
out vec4 o;
float h(vec2 q){q=fract(q*vec2(123.34,456.21));q+=dot(q,q+45.32);return fract(q.x*q.y);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 q){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(q);q=mat2(.8,.6,-.6,.8)*q*2.03+3.1;a*=.5;}return s;}
// Lấp khung như object-fit: cover; st gốc trên trái
vec2 cov(vec2 st,float box){vec2 s=(box>F.x?vec2(1.,F.x/box):vec2(box/F.x,1.))/F.w;return F.yz*(1.-s)+st*s;}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
`;

const FOCUS = `
// ảnh ngoài vùng nét như qua ống kính mở khẩu lớn; chạm vào thì vùng nét lan ra từ giữa
void main(){
 vec2 u=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/R;float asp=R.x/R.y;
 float r=length((u-vec2(.5,.40))*vec2(asp,1.)),e=p*p*(3.-2.*p);
 float bl=1.-smoothstep(0.,1.,clamp((e*1.75-r*.85)/.9,0.,1.));      // 1 = nhoè hết, 0 = nét
 vec2 q=(u-.5)*(1.-.07*(1.-e))+.5+vec2(.006*sin(t*.23),.005*cos(t*.19))*(1.-e);
 vec3 c=vec3(0);float w=0.,rot=h(gl_FragCoord.xy)*6.283;
 for(int i=0;i<26;i++){float k=(float(i)+.5)/26.,a=float(i)*2.39996+rot*.35;vec2 d=vec2(cos(a),sin(a)*asp)*sqrt(k)*.080*bl;
  vec3 s=pow(textureLod(T,cov(q+d,asp),4.2*bl).rgb,vec3(2.2));float g=1.+3.*bl*pow(lum(s),3.);c+=s*g;w+=g;}
 c=pow(c/w,vec3(1./2.2));
 // phủ nhẹ màu trầm của mẫu cho chữ ngà nổi lên, tan đi khi ảnh vào nét
 float m=1.-smoothstep(0.,.55,p);
 c=mix(c,c*mix(vec3(1.),E,.5)+E*.10,(.78+.22*smoothstep(.45,1.,u.y))*m);
 c+=vec3(1.,.72,.45)*.13*exp(-pow(length((u-vec2(1.02+.03*sin(t*.3),.06))*vec2(asp*1.5,1.)),2.)*7.)*m;
 o=vec4(c+(h(gl_FragCoord.xy)-.5)*.014,1.);}`;

const SUN = `
uniform float C; // bề ngang tấm thiệp (px canvas)
float bx(vec2 q,vec2 b){vec2 d=abs(q)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
float leaf(vec2 q,float a,float s){q=mat2(cos(a),sin(a),-sin(a),cos(a))*q/s;q.y-=.5;return(.20*(1.-4.*q.y*q.y)-abs(q.x))*s*(step(abs(q.y),.5)*2.-1.);}
// nắng qua khung cửa kính hắt xiên lên tường
float win(vec2 q,float b){q.x+=q.y*.42;q.y+=q.x*.12;q.x=mod(q.x+.12,.92)-.12;vec2 c=vec2(.27,.25),m=q-vec2(.10,.02);vec2 g=abs(fract(m/c)-.5)*c;
 float d=min(c.x*.5-.013-g.x,c.y*.5-.013-g.y);vec2 e=abs(q-vec2(.37,.52))-vec2(.27,.50);return smoothstep(-b,b,d)*smoothstep(b,-b,max(e.x,e.y));}
float leaves(vec2 q,float b){float s=0.;for(int i=0;i<22;i++){float k=float(i),sw=sin(t*.7+k*.35);
 vec2 c=vec2(.50,1.06)+vec2(-.026*k+.05*sin(k*2.1)+.006*sw,-.019*k-.05*fract(k*.618)+.004*sw);
 s=max(s,smoothstep(-b*1.4,b*1.4,leaf(q-c,2.2+sin(k*2.4)*1.1+.06*sw,.10+.05*fract(k*.37))));}return s;}
void main(){
 float U=.372/C;vec2 hs=R*.5*U;
 float e=p*p*(3.-2.*p);
 vec2 pc=vec2(0.,(.5-.445)*R.y*U+.080);                 // tâm ảnh trên thiệp so với tâm màn hình
 float z=pow(max(hs.x/.158,hs.y/.197)*1.03,e);          // chạm: tiến sát tới khi ảnh phủ kín màn hình
 vec2 q=((gl_FragCoord.xy-R*.5)*U-pc*(1.-e))/z+vec2(0.,.080);
 vec2 w=q+vec2(.231,.555),cs=vec2(.186,.305);
 vec3 li=texture(W,w*2.1).rgb;vec3 wall=mix(S,vec3(.94,.89,.83),lum(S)>.5?.45:.08);
 vec3 c=wall*(.80+.26*lum(li)/.85);
 float d=bx(q,cs)+(fb(w*70.)-.5)*.0035+(fb(w*18.)-.5)*.003;
 c*=1.-.26*smoothstep(.055,-.03,bx(q-vec2(.016,-.022),cs));c*=1.-.25*smoothstep(.010,-.004,bx(q-vec2(.003,-.004),cs));
 vec3 pa=texture(P,w*2.6).rgb,card=vec3(.985,.975,.955)*mix(vec3(1.),pa/.93,.55);card*=1.-.08*smoothstep(-.004,0.,d);
 vec2 ph=(q-vec2(0.,.080))/vec2(.158,.197);float dp=max(abs(ph.x),abs(ph.y))-1.;
 if(dp<0.){vec3 f=texture(T,cov(vec2(ph.x,-ph.y)*.5+.5,.158/.197)).rgb;card=f*mix(vec3(1.),pa/.93,.35*(1.-e));}
 else card*=1.-.10*smoothstep(.02,0.,dp);
 c=mix(c,card,smoothstep(.0012,0.,d));
 vec2 ws=w+vec2(.010*sin(t*.12),0.);
 float sun=win(ws,.010)*(1.-.80*leaves(ws,.007));sun=mix(.10+.90*sun,1.,smoothstep(.1,.8,p));
 c*=mix(vec3(.85,.838,.835),mix(vec3(1.13,1.085,1.01),vec3(1.),smoothstep(.5,1.,p)),sun);
 o=vec4(c+(h(gl_FragCoord.xy)-.5)*.01,1.);}`;

const SILK = `
float fold(float x,float w){return exp(-x*x/(w*w));}
// lụa treo từ góc trên trái: nếp võng mềm toả xuống
float H(vec2 q){float z=0.;vec2 d=q-vec2(-.10,2.75);float a=atan(d.x,-d.y),r=length(d);
 a+=.035*sin(r*2.6+a*5.-t*.5)+.05*(n(vec2(a*2.6,r*.55-t*.08))-.5);
 for(int i=0;i<12;i++){float k=float(i),c=.015+k*.092+.030*sin(k*2.7),w=.016+.014*fract(k*.618+.2);
  z+=fold(a-c,w)*.060*smoothstep(.15,.9,r)*(.55+.45*sin(r*(1.1+.3*fract(k*.37))+k*1.9-t*.35))*r*.62;}
 return z+.05*n(q*vec2(1.1,.8)+vec2(3.,3.+t*.05));}
void main(){
 vec2 u=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/R;float asp=R.x/R.y;
 vec2 q=vec2(u.x*asp,1.-u.y)*2.4;
 // mở: mép lụa kéo từ phải sang trái và lên trên, các nếp dồn lại
 float e=p*p*(3.-2.*p),L=asp*2.4;
 float edge=L*1.12-e*(L*1.45)+.10*sin(q.y*2.1+1.)*e+(q.y-1.2)*.16*e;
 float gather=max(edge,.001)/(L*1.12);vec2 k=vec2(mix(q.x,q.x/max(gather,.12),e),q.y-.5*e);
 float ep=.004,z=H(k);vec2 g=vec2(H(k+vec2(ep,0))-z,H(k+vec2(0,ep))-z)/ep;g.x*=1.+1.2*e;vec3 N=normalize(vec3(-g*1.25,1.));
 vec3 bg=vec3(0);for(int i=0;i<12;i++){float a=float(i)*2.4,r=sqrt(float(i)/12.)*.013;bg+=textureLod(T,cov(u+vec2(cos(a),sin(a)*.66)*r+N.xy*.02,asp),2.).rgb;}bg/=12.;
 vec3 Li=normalize(vec3(-.65,.5,.62));float d=max(dot(N,Li),0.);
 float op=clamp(.56+(1.-N.z)*1.15+z*1.2+.25*e,0.,.96);
 bool light=lum(S)>.5;vec3 hi=light?mix(S,vec3(1.),.55):mix(S,vec3(1.),.16),lo=hi*(light?.80:.55);
 vec3 silk=mix(lo,hi,smoothstep(.2,.95,d))*(.985+.015*sin(gl_FragCoord.x*2.2/D)*sin(gl_FragCoord.y*2.2/D));
 silk+=pow(max(dot(N,normalize(Li+vec3(0,0,1))),0.),40.)*.10;
 vec3 c=mix(mix(bg,hi,.25),silk,op);
 c=mix(c,hi*.97,.5*exp(-pow(length((u-vec2(.5,.455))*vec2(1.5,3.4)),2.)*1.5)*(1.-e));
 float dx=edge-q.x;float a=e>0.?smoothstep(0.,.012,dx):1.;
 c*=1.-.22*smoothstep(.16,.0,dx)*min(1.,e*6.);
 float sh=.32*smoothstep(-.16,0.,dx)*min(1.,e*6.);        // bóng mép lụa đổ lên thiệp
 c+=(h(gl_FragCoord.xy)-.5)*.012;
 o=vec4(c*a,mix(sh,1.,a));}`;

const SHADER: Record<ShotGL, string> = { laynet: FOCUS, nang: SUN, voan: SILK };
/** Giây từ lúc chạm tới lúc mở xong */
export const SHOT_OPEN: Record<ShotGL, number> = { laynet: 1.7, nang: 1.7, voan: 1.9 };

function load(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Màu CSS bất kỳ (kể cả color-mix, var đã tính) → ba số 0..1 */
export function cssRgb(host: HTMLElement, css: string): [number, number, number] {
  const probe = document.createElement("span");
  probe.style.color = css;
  host.appendChild(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

/** Chữ hỷ đôi dựng bằng nét thẳng (không phụ thuộc phông chữ của máy); nét ngang chung nằm đúng giữa ảnh */
function drawHy() {
  const c = Object.assign(document.createElement("canvas"), { width: 1024, height: 1024 });
  const ctx = c.getContext("2d")!;
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.fillStyle = "#fff";
  const bar = (x: number, y: number, w: number, h: number) => ctx.fillRect(x * 10.24, (y - 3) * 10.24, w * 10.24, h * 10.24);
  const frame = (x: number, y: number, w: number, h: number, b: number) => {
    bar(x, y, w, b);
    bar(x, y + h - b, w, b);
    bar(x, y, b, h);
    bar(x + w - b, y, b, h);
  };
  bar(3, 11, 94, 5.2);
  bar(1, 50.4, 98, 5.2);
  for (const cx of [26.5, 73.5]) {
    bar(cx - 2.6, 4, 5.2, 22);
    bar(cx - 15, 21, 30, 5);
    frame(cx - 13, 30, 26, 14, 4.6);
    bar(cx - 9.6, 44, 4.6, 7);
    bar(cx + 5, 44, 4.6, 7);
    frame(cx - 16.5, 61, 33, 28, 5.2);
  }
  return c;
}

/** Bản dập của màn `chudap`: vẽ lại đúng chỗ các dòng chữ HTML đang nằm (phần tử có data-press) */
function drawPress(host: HTMLElement, w: number, h: number) {
  const k = Math.min(2, 2048 / Math.max(w, h));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(w * k), height: Math.round(h * k) });
  const ctx = c.getContext("2d")!;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(k, k);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  const at = host.getBoundingClientRect();
  host.querySelectorAll<HTMLElement>("[data-press]").forEach((el) => {
    const b = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const gap = parseFloat(cs.letterSpacing) || 0;
    if ("letterSpacing" in ctx) ctx.letterSpacing = `${gap}px`;
    const text = el.textContent ?? "";
    const m = ctx.measureText(text);
    ctx.fillText(text, b.left - at.left + b.width / 2 + gap / 2, b.top - at.top + b.height / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
  });
  return c;
}

type Options = {
  canvas: HTMLCanvasElement;
  host: HTMLElement;
  kind: ShotGL | SceneKind;
  /** Ảnh bìa; bỏ trống được với màn không dùng ảnh (needsPhoto) */
  photo?: string;
  fit: PhotoFit | null;
  /** Ba số biến thể của mẫu (xem shot-scenes.ts) và hạt giống để hai mẫu cùng kiểu không giống hệt nhau */
  variant?: readonly [number, number, number, number];
  /** Ảnh thứ hai và ba, cho màn dùng nhiều ảnh */
  more?: string[];
  /** Khung hình đầu tiên đã vẽ */
  onReady: () => void;
};

/** Vẽ màn mở. Ném lỗi khi máy không có WebGL2 hoặc ảnh không tải được (bên gọi dùng bản "Khe ảnh" thuần CSS). */
export async function runShot({ canvas, host, kind, photo, fit, variant = [0, 0, 0, 1], more = [], onReady }: Options) {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("no-webgl2");
  const scene = isScene(kind) ? SCENE[kind] : null;
  const needs: readonly string[] = scene ? (scene.needs ?? []) : kind === "nang" ? ["W", "P"] : [];
  // Tên sampler trong shader → ảnh cần tải
  const wanted: [string, string][] = photo ? [["T", photo]] : [];
  if (needs.includes("W")) wanted.push(["W", "/giay/linen.webp"]);
  if (needs.includes("P")) wanted.push(["P", "/giay/paper.webp"]);
  if (needs.includes("photos")) wanted.push(["T2", more[0] ?? photo!], ["T3", more[1] ?? more[0] ?? photo!]);
  const [images, source] = await Promise.all([
    Promise.all(wanted.map(([, src]) => load(src))),
    isScene(kind) ? import("./shot-scenes").then((m) => HEAD + m.SCENE_HEAD + m.SCENES[kind]) : HEAD + SHADER[kind],
  ]);

  const prog = gl.createProgram()!;
  for (const [type, src] of [
    [gl.VERTEX_SHADER, "#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}"],
    [gl.FRAGMENT_SHADER, source],
  ] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`shader: ${gl.getProgramInfoLog(prog)}`);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

  const u = (name: string) => gl.getUniformLocation(prog, name);
  const bind = (unit: number, name: string, img: TexImageSource, repeat: boolean) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.uniform1i(u(name), unit);
  };
  images.forEach((img, i) => bind(i, wanted[i][0], img, wanted[i][0] === "W" || wanted[i][0] === "P"));
  if (needs.includes("hy")) bind(images.length, "T2", drawHy(), false);
  const [img] = images;
  // Chưa chỉnh khung: giữ phần trên của ảnh như SmartPhoto
  if (photo) gl.uniform4f(u("F"), img.naturalWidth / img.naturalHeight, (fit?.focalX ?? 50) / 100, (fit?.focalY ?? 25) / 100, fit?.zoom ?? 1);
  const ground = cssRgb(host, "var(--bg)");
  gl.uniform3f(u("E"), ...cssRgb(host, "var(--env)"));
  gl.uniform3f(u("S"), ...ground);
  if (scene) {
    gl.uniform3f(u("A"), ...cssRgb(host, "var(--accent)"));
    gl.uniform3f(u("K"), ...cssRgb(host, "var(--panel)"));
    gl.uniform4f(u("V"), ...variant);
    const ratio = (img?: HTMLImageElement) => (img ? img.naturalWidth / img.naturalHeight : 1);
    if (needs.includes("photos")) gl.uniform2f(u("F2"), ratio(images.at(-2)), ratio(images.at(-1)));
  }
  const loc = { R: u("R"), D: u("D"), t: u("t"), p: u("p"), C: u("C") };

  // Shader vẽ mọi điểm ảnh: chặn số điểm để máy yếu và màn hình lớn vẫn mượt. Ảnh còn nhoè và lụa mềm không cần nét
  let openAt = 0;
  const cap = () => (scene ? (scene.px ?? 1100) * 1000 : kind === "voan" ? 700_000 : kind === "laynet" && !openAt ? 350_000 : 1_300_000);
  const size = () => {
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    const d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(cap() / (w * h)));
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(loc.R, canvas.width, canvas.height);
    gl.uniform1f(loc.D, d);
    // Khớp --cw trong shot.css
    gl.uniform1f(loc.C, Math.min(0.81 * w, 0.4 * h, 380) * d);
    if (needs.includes("press")) bind(images.length, "T2", drawPress(host, w, h), false);
  };
  if (needs.includes("press")) await document.fonts.ready;
  size();
  const ro = new ResizeObserver(size);
  ro.observe(host);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const seconds = isScene(kind) ? SCENE[kind].s : SHOT_OPEN[kind];
  const t0 = performance.now();
  let raf = 0;
  let last = -1;
  let first = true;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    // Lúc chờ chỉ cần 30 khung hình/giây; giảm chuyển động thì đứng yên
    if (!first && !openAt && (reduced || now - last < 30)) return;
    last = now;
    const time = reduced ? 0 : Math.max(0.001, (now - t0) / 1000);
    gl.uniform1f(loc.t, time);
    gl.uniform1f(loc.p, openAt && !reduced ? Math.min(1, Math.max(0, (now - openAt) / 1000 / seconds)) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (first) {
      first = false;
      onReady();
    }
  };
  raf = requestAnimationFrame(loop);

  return {
    /** Lụa tối thì chữ sáng; cùng ngưỡng với shader */
    dark: 0.299 * ground[0] + 0.587 * ground[1] + 0.114 * ground[2] <= 0.5,
    open: () => {
      openAt = performance.now();
      if (kind === "laynet") size();
    },
    dispose: () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
