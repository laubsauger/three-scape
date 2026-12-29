// Fogged glass in WebGL2: a soft picture of the tank, condensation on the pane, beads that grow, merge and run. See opening.js.
// Lengths are CSS pixels, y down, unless said otherwise. "Tan" units are the tangent of the angle from the hero camera's axis.
const V = `#version 300 es
precision highp float; out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0,1); }`;
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 uv; out vec4 o;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 hash3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
float fbm(vec2 p){ return vnoise(p)*.55+vnoise(p*2.1+7.)*.3+vnoise(p*4.3+3.)*.15; }
`;
// Two stills blended for the hour.
const BLEND = `uniform sampler2D a,b; uniform float k; void main(){ vec2 p=vec2(uv.x,1.-uv.y); o=vec4(mix(texture(a,p).rgb,texture(b,p).rgb,k),1); }`;
// The tank, out of focus and alive: swaying water, light from the ripples, a school passing. Covers OVER times the screen.
const OVER = 1.3, FISH = 15, SHARE = 0.2;
const SCENE = `uniform sampler2D sharp,wide; uniform vec2 view,sharpHalf,wideHalf; uniform float blur,t,here,life; uniform vec3 lamp; uniform vec4 fish[${FISH}];
vec3 pic(vec2 q,float lod){
  vec2 s=q/sharpHalf; float in_=here*smoothstep(1.,.93,max(abs(s.x),abs(s.y)));
  vec3 c=textureLod(wide,q/wideHalf*.5+.5,0.).rgb; return in_>0.?mix(c,textureLod(sharp,s*.5+.5,lod).rgb,in_):c; }
void main(){
  vec2 q=(uv*2.-1.)*view*${OVER.toFixed(2)};
  float wet=smoothstep(.29,.27,abs(q.x))*smoothstep(-.15,-.135,q.y)*smoothstep(.018,.008,q.y);
  q+=wet*life*vec2(sin(q.y*70.+t*.7+sin(q.x*40.)),.5*sin(q.x*55.-t*.5))*.0011;
  float lod=max(0.,log2(blur*2200.*.42)); vec3 c=vec3(0); float w=0.;
  float turn=hash(gl_FragCoord.xy)*.6;
  for(int i=0;i<28;i++){ float f=(float(i)+.5)/28.,a=float(i)*2.39996+turn; vec3 s=pic(q+blur*sqrt(f)*vec2(cos(a),sin(a)),lod); float k=1.+5.*dot(s,s); c+=s*k; w+=k; }
  c/=w;
  // light through moving water
  vec2 p=vec2(q.x*30.+q.y*8.,q.y*62.); p+=1.3*vec2(vnoise(p*.7+t*.16),vnoise(p*.7+5.-t*.13));
  float ca=smoothstep(.35,.95,vnoise(p*.8+t*.1))*(.3+1.4*vnoise(p*.4-t*.12)), beam=smoothstep(.42,.8,vnoise(vec2((q.x+q.y*.28)*17.+t*.05,t*.07)))*smoothstep(-.17,.01,q.y);
  c*=1.+wet*life*(ca*.9-.14); c+=wet*life*beam*lamp*vec3(.028,.05,.045);
  c*=1.+life*.1*sin(t*.23+q.x*7.)*sin(t*.17-q.y*9.);
  float soft=.25+blur*42.;
  for(int i=0;i<${FISH};i++){ vec4 f=fish[i]; float z=abs(f.w); vec2 d=(q-f.xy)/z; d.x*=sign(f.w); d.y+=d.x*f.z; 
    if(dot(d,d)>9.) continue;
    float s2=soft*.0075/z, body=length(d*vec2(1.,3.1)), m=smoothstep(1.+s2,1.-s2*.8,body);
    c=mix(c,c*.3,m*.6*life*wet); c+=wet*life*smoothstep(1.+s2,.0,length((d-vec2(.1,.12))*vec2(.9,4.)))*(vec3(.02,.075,.14)+c*.5)/(1.+s2*1.6); }
  o=vec4(c,1); }`;
const SHRINK = `uniform sampler2D a; uniform vec2 px; void main(){ vec3 c=vec3(0); for(int y=0;y<4;y++) for(int x=0;x<4;x++) c+=texture(a,uv+(vec2(x,y)-1.5)*.25*px).rgb; o=vec4(c/16.,1); }`;
const GAUSS = `uniform sampler2D a; uniform vec2 dir; void main(){ vec3 c=vec3(0); float w=0.; for(int i=-12;i<=12;i++){ float g=exp(-float(i*i)/50.); c+=texture(a,uv+dir*float(i)).rgb*g; w+=g; } o=vec4(c/w,1); }`;
// Small condensation, baked once: per pixel the place inside the nearest bead (rg), distance / radius (b), and who it is (a).
const BEADS = `uniform float cells,share; void main(){ vec2 p=uv*cells,c=floor(p); float best=9.; vec4 r=vec4(.5,.5,1,0);
  for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 g=c+vec2(x,y); float id=hash(mod(g,cells)+3.7), full=1.7-id/share*.7; if(full<=0.) continue; vec3 h=hash3(mod(g,cells)+cells); vec2 d=p-g-.5-(h.xy-.5)*.86; float R=(.2+.52*h.z*h.z)*sqrt(min(full,1.)); 
    float a=atan(d.y,d.x), e=length(d)/(R*(1.+.07*sin(a*2.+h.x*40.)+.05*sin(a*3.+h.y*40.))); if(e<best){ best=e; r=vec4(d/R*.5+.5,min(e,2.)*.5,id); } } o=r; }`;
// How much water sits on the glass (r) and how freshly it was wiped (g).
const FOG = `uniform sampler2D a; uniform vec2 aspect; uniform float front,dt,t,haste,start; void main(){
  vec2 f=texture(a,uv).rg, p=(uv*2.-1.)*aspect;
  if(start>.5){ o=vec4(.6+.3*fbm(p*3.),0,0,1); return; }
  float d=length(p*vec2(.82,1.12)+vec2(0,.1))+(fbm(p*1.7+vec2(0,t*.012))-.5)*.5+(vnoise(p*9.)-.5)*.07;
  float want=smoothstep(front-.3,front+.26,d)*(.93+.07*sin(t*.7-d*2.2));
  float rate=want>f.r?dt/(haste>0.?1.2:9.):dt/(haste>0.?.45:1.5);
  o=vec4(f.r+(want-f.r)*(1.-exp(-rate*(.6+.8*vnoise(p*14.)))),f.g*exp(-dt/3.),0,1); }`;
const QUAD = `#version 300 es
precision highp float; layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 size; out vec2 p; out vec4 A,B;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1), lo, hi; BOX p=mix(lo,hi,c); A=a; B=b; vec2 s=p/size*2.-1.; gl_Position=vec4(s.x,-s.y,0,1); }`;
// Water taken off the glass along a line: a = from, to; b = half width, strength, wetness.
const STROKE = `#version 300 es
precision highp float; in vec2 p; in vec4 A,B; out vec4 o; void main(){ vec2 e=A.zw-A.xy, d=p-A.xy; float l=length(d-e*clamp(dot(d,e)/max(dot(e,e),1e-4),0.,1.));
  float k=smoothstep(B.x,B.x*.7,l)*B.y; o=vec4(0,k*B.z,0,k); }`;
// Beads as a field that melts together where they touch: r = field, g = field * radius. a = x, y, radius, seed; b.x = how stretched.
const DROP = `#version 300 es
precision highp float; in vec2 p; in vec4 A,B; out vec4 o; void main(){ vec2 d=(p-A.xy)/(A.z*1.414); d.x*=1.+B.x*.12*(1.-d.y); if(d.y<0.) d.y/=1.+B.x*1.5;
  float a=atan(d.y,d.x); d/=1.+(.09*sin(a*2.+A.w)+.06*sin(a*3.+A.w*1.7))*(1.-min(1.,B.x)); float k=max(0.,1.-dot(d,d)); k*=k; o=vec4(k,k*A.z,0,1); }`;
const GLASS = `uniform sampler2D scene,haze,fog,drops,fine,mid,sharp; uniform vec2 size,view,sharpHalf; uniform float px,t,live,focus,up,here; uniform vec3 lamp;
vec2 over(vec2 q){ return (q-.5)/${OVER.toFixed(2)}+.5; }
vec3 clear(vec2 q){ return textureLod(scene,over(q),0.).rgb; }
// What a bead shows: the whole tank, small and upside down.
vec3 lens(vec2 n,float r){ return textureLod(scene,over(.5+(uv-.5)*.42-n*vec2(.42,.43)),clamp(log2(420./(r*px)),0.,6.)).rgb; }
// one layer of small beads: xy = lens direction, z = cover
vec3 layer(sampler2D s,vec2 c,float amount,float share){ vec4 b=texture(s,c); float k=b.a/share*.7, g=sqrt(clamp(amount*1.7-k,0.,1.)/clamp(1.7-k,.01,1.)); float e=b.b*2./max(g,.001); return vec3((b.rg*2.-1.)/max(g,.05),smoothstep(1.,.8,e)*step(.02,g)); }
void main(){
  vec2 css=vec2(uv.x,1.-uv.y)*size, asp=vec2(size.y/size.x,1); vec2 one=1./size;
  vec2 f=texture(fog,uv).rg; float a=f.r;
  vec2 D=texture(drops,uv).rg; float F=D.r, R=D.g/max(F,1e-4);
  a*=1.-.75*smoothstep(.0,.2,F);
  // wet film where water has just been, thicker at its rim
  vec2 e=2.*one, ga=vec2(texture(fog,uv+vec2(e.x,0)).r-texture(fog,uv-vec2(e.x,0)).r,texture(fog,uv+vec2(0,e.y)).r-texture(fog,uv-vec2(0,e.y)).r)*f.g;
  vec2 film=(vec2(vnoise(css*vec2(.09,.03)),vnoise(css*vec2(.08,.028)+9.))-.5)*f.g;
  vec2 q=uv+film*.010*asp+ga*.05*asp;
  vec3 c=clear(q); if(focus>0.){ vec2 s=((q*2.-1.)*view)/sharpHalf; float k=focus*here*smoothstep(1.,.95,max(abs(s.x),abs(s.y))); c=mix(c,texture(sharp,s*.5+.5).rgb,k); }
  c+=lamp*clamp(-ga.y,0.,1.)*.10;
  // the milky part: droplets too small to see
  vec3 h=texture(haze,over(uv)).rgb; float lum=dot(h,vec3(.33)); h=max(mix(vec3(lum),h,1.25),0.); float veil=smoothstep(0.,.9,a);
  vec2 v=(uv-.5)*vec2(1.,.9); vec3 milk=h*(.55+4.2*lum/(lum+.12)*.42)*(1.45-1.9*dot(v,v))+vec3(.002,.003,.0042);
  float shade=texture(drops,uv+vec2(0,7.)*one).r; milk*=1.-.35*smoothstep(.02,.6,shade)*(1.-smoothstep(.2,.3,F));
  c=mix(c,milk,veil);
  float cover=veil;
  vec3 b=layer(fine,css*px/1024.,a,1.), m=layer(mid,css*px/1024.+.37,a,${SHARE});
  vec3 l1=mix(milk,lens(b.xy,6.),.45)*(1.12-.4*smoothstep(.4,1.,length(b.xy)))+lamp*lum*smoothstep(.4,.0,length(b.xy-vec2(-.15,.5)))*.7;
  c=mix(c,l1,b.z*.42*(1.-m.z)); cover=max(cover,b.z*.6);
  float r2=dot(m.xy,m.xy); vec3 l2=lens(m.xy,22.)*1.5;
  l2*=mix(1.,.3,smoothstep(.4,1.,r2)*(.55+.45*smoothstep(-.6,.6,m.y))); l2+=lamp*(lum+.01)*(smoothstep(.2,.05,length(m.xy-vec2(-.12,.52)))*2.2+smoothstep(.45,.95,r2)*smoothstep(-.2,-.9,m.y)*.6);
  c=mix(c,l2,m.z*.9); cover=max(cover,m.z*.9);
  // big beads
  if(F>.22){
    vec2 g=1./size/px; float x1=texture(drops,uv+vec2(g.x,0)).r,x0=texture(drops,uv-vec2(g.x,0)).r,y1=texture(drops,uv+vec2(0,g.y)).r,y0=texture(drops,uv-vec2(0,g.y)).r;
    vec2 dF=vec2(x1-x0,y1-y0)*.5; float s=sqrt(F), qd=2.*min(s,1.)-1.; vec2 dq=dF/s; // field slope in render pixels
    float edge=clamp(qd/max(length(dq),1e-3)+.5,0.,1.); float hq=sqrt(max(qd,.004)); vec2 gr=-dq/hq*.5*R*px*.95;
    vec3 N=normalize(vec3(gr,1.)); float rim=length(N.xy);
    vec3 d=lens(N.xy,R)*1.65;
    d*=mix(1.,.10,smoothstep(.62,.99,rim)*(.6+.4*smoothstep(-.7,.5,N.y)));
    float big=smoothstep(2.5,8.,R); 
    d+=lamp*(.03+lum*1.4)*smoothstep(.55,.9,rim)*smoothstep(-.25,-.95,N.y/max(rim,.01))*.55*smoothstep(1.,.93,rim);
    for(int i=-1;i<2;i++) d+=lamp*big*smoothstep(.105,.03,length((N.xy-vec2(float(i)*.17-.06,.60-abs(float(i))*.03))*vec2(1.,1.5)))*(.25+lum*4.);
    c=mix(c,d,edge); cover=max(cover,edge);
  }
  float A=1.-live*(1.-cover); c=pow(max(c,0.),vec3(1./2.2)); c+=(hash(gl_FragCoord.xy+fract(t)*61.)-.5)/255.; A*=up; o=vec4(c*A,A); }`;

let gl, W = 1, H = 1, px = 1, view = [1, 1], cfg, progs = {}, tex = {}, fbo = {}, vao, ibuf;
const compile = (vs, fs) => {
  const p = gl.createProgram();
  for (const [k, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); }
  gl.linkProgram(p); const u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const { name, type } = gl.getActiveUniform(p, i), k = name.replace('[0]', ''); u[k] = [gl.getUniformLocation(p, name), type]; }
  return { p, u };
};
function texture(name, w, h, fmt, wrap = gl.CLAMP_TO_EDGE, mips = false) {
  if (tex[name]) { gl.deleteTexture(tex[name].t); gl.deleteFramebuffer(fbo[name]); }
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, fmt, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  tex[name] = { t, w, h }; fbo[name] = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[name]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
}
function use(prog, target, uni) {
  const { p, u } = progs[prog]; gl.useProgram(p); let unit = 0;
  for (const k in u) {
    const [loc, type] = u[k], v = uni[k];
    if (type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.t ?? v); gl.uniform1i(loc, unit++); } else if (type === gl.FLOAT) gl.uniform1f(loc, v); else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, v); else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, v); else gl.uniform4fv(loc, v);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, target ? fbo[target] : null); const s = target ? tex[target] : gl.canvas; gl.viewport(0, 0, s.w ?? s.width, s.h ?? s.height);
}
const pass = (prog, target, uni) => { gl.bindVertexArray(null); use(prog, target, uni); gl.drawArrays(gl.TRIANGLES, 0, 3); };
function quads(prog, target, list) {
  use(prog, target, { size: [W, H] }); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, ibuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, list); gl.enable(gl.BLEND);
}

function resize({ w, h, dpr }) {
  W = w; H = h; px = Math.min(dpr, 2, Math.sqrt(2.6e6 / (w * h)));
  gl.canvas.width = Math.round(w * px); gl.canvas.height = Math.round(h * px);
  // The same framing as the live hero view, see update() in camera.js.
  const a = w / h, t = Math.tan(Math.atan(10.125 / 56) * (a < 1.5 ? Math.min(2.2, 1.5 / a) : 1)) * Math.max(1, 1.5 / a / 2.2); view = [t * a, t];
  const k = 900 / Math.max(w, h), f = gl.RGBA16F;
  texture('scene', Math.round(w * k), Math.round(h * k), f, gl.CLAMP_TO_EDGE, true);
  for (const n of ['haze', 'tmp']) texture(n, Math.round(w * k / 6), Math.round(h * k / 6), f);
  for (const n of ['fog', 'fog2']) texture(n, Math.round(w / 2), Math.round(h / 2), gl.RG16F);
  texture('drops', gl.canvas.width, gl.canvas.height, gl.RG16F);
  S = cl(Math.min(w * 1.5, h * 1.1) / 1000, 0.6, 1.6); fresh = true;
}

// ---- water that moves ----
const MAX = 1400, data = new Float32Array(MAX * 8), rnd = Math.random, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
let S = 1, beads = [], strokes = [], fresh = true, front = -0.4, time = 0, next = 2.6, seed = 0;
const bead = (x, y, r, k = 0) => { if (beads.length < 900) beads.push({ x, y, r, v: 0, k: 0.8 + rnd() * 0.45, s: rnd() * 40, gap: 20 + rnd() * 20, born: k }); };
// The clear middle as the fog shader draws it, without its noise. Below 0 inside.
const outside = (x, y) => { const a = W / H, m = Math.min(1, 1.35 / a) * Math.max(1, 0.8 / a), u = (x / W * 2 - 1) * a * m, v = (1 - y / H * 2) * m; return Math.hypot(u * 0.82, v * 1.12 + 0.1) - front; };
function water(dt, clearing) {
  const area = W * H;
  if (fresh) { beads = []; for (let i = 0; i < area / (9500 * S * S); i++) bead(rnd() * W, rnd() * H, S * (2 + 9 * rnd() ** 3 + 13 * rnd() ** 14), 1); }
  if (!clearing && beads.length < area / (6000 * S * S) && rnd() < dt * area / 90000) { const x = rnd() * W, y = rnd() * H; if (outside(x, y) > 0) bead(x, y, 0.8); }
  // Now and then one lets go by itself.
  if (!clearing && (next -= dt) < 0) { next = 1.6 + rnd() * 3.2; const c = beads.filter((b) => b.r > 7 * S && !b.v && b.y < H * 0.7); const b = c[Math.floor(rnd() * c.length)]; if (b) { b.r = Math.max(b.r, 13 * S); b.k = 0.6; } }
  const gone = new Set();
  for (const b of beads) {
    const o = outside(b.x, b.y);
    b.born = Math.min(1, b.born + dt * 0.8);
    if (clearing) { if ((b.r < 13 * S && !b.v) || b.k > 1) b.r -= dt * S * (2 + b.k * 4 + b.r * 0.1); else if (o < 0.1 && !b.go) { b.go = 1; b.k = 0.35; } } else if (o < -0.1) b.r -= dt * S * (b.r < 5 * S ? 0.5 : 0.08); else b.r += dt * S * 0.14 * (b.r < 12 * S ? 1 : 0.2);
    if (b.r < 0.5) { gone.add(b); continue; }
    const over = b.r / S - 19 * b.k;
    if (over > 0 || b.v > 4) {
      // Water on glass sticks and slips.
      const slip = 0.5 + 0.5 * Math.sin(time * 1.3 * b.k + b.s) * Math.sin(time * 0.71 + b.s * 3), want = over > -2 ? S * (34 + 18 * Math.max(0, over)) * (0.12 + 1.3 * slip * slip) * (clearing ? 3.4 : 1) : 0;
      b.v += (want - b.v) * (1 - Math.exp(-dt * 3.2));
      const x = b.x, y = b.y; b.y += b.v * dt; b.x += (Math.sin(b.y * 0.021 + b.s) + 0.6 * Math.sin(b.y * 0.057 + b.s * 2)) * b.v * dt * 0.16;
      strokes.push([x, y, b.x, b.y, b.r * 1.02, 1, 0.35]);
      if ((b.gap -= b.v * dt) < 0) { b.gap = b.r * (1.6 + rnd() * 5); const r = b.r * (0.13 + 0.2 * rnd()); bead(x + (rnd() - 0.5) * b.r * 0.7, y - b.r * 1.5, r); b.r = Math.cbrt(Math.max(1, b.r ** 3 - r ** 3 * 2.2 - (clearing ? 0 : 9 * S))); }
      for (const c of beads) if (c !== b && !gone.has(c) && c.y > b.y - b.r * 1.2) { const s = (b.r + c.r) * 0.86, dx = c.x - b.x, dy = c.y - b.y; if (dx * dx + dy * dy < s * s && c.r <= b.r) { b.r = Math.min(25 * S, Math.cbrt(b.r ** 3 + c.r ** 3)); b.x += dx * 0.12; gone.add(c); } }
      if (b.y > H + b.r * 4) gone.add(b);
    }
  }
  // Neighbours that have grown into each other become one.
  for (let n = 0; n < 60 && beads.length; n++) { const b = beads[(seed = (seed + 1) % beads.length)]; if (gone.has(b)) continue; for (const c of beads) if (c !== b && !gone.has(c) && Math.hypot(c.x - b.x, c.y - b.y) < (b.r + c.r) * 0.8) { const [p, q] = b.r > c.r ? [b, c] : [c, b]; p.x += (q.x - p.x) * 0.2; p.y += (q.y - p.y) * 0.2; p.r = Math.cbrt(p.r ** 3 + q.r ** 3); gone.add(q); break; } }
  if (gone.size) beads = beads.filter((b) => !gone.has(b));
}
let from = null, swept = 0, run = 0;
function wipe([x, y]) {
  if (!from) { from = [x, y]; return; }
  const [x0, y0] = from, dx = x - x0, dy = y - y0, l = Math.hypot(dx, dy), R = 30; if (l < 2) return;
  strokes.push([x0, y0, x, y, R, 1, 1]); from = [x, y]; run += l; swept = Math.min(4000, swept + l * 7);
  beads = beads.filter((b) => { const k = cl(((b.x - x0) * dx + (b.y - y0) * dy) / (l * l)), hit = Math.hypot(b.x - x0 - dx * k, b.y - y0 - dy * k) < R; if (hit) swept += b.r ** 3; return !hit; });
  const down = dx >= 0 ? 1 : -1; // the water that was pushed aside gathers at the lower border
  while (run > 13) { run -= 13; const low = rnd() < 0.72, s = low ? down : -down, r = cl(Math.cbrt(swept * (low ? 0.25 : 0.03) * rnd()), 1, 7.5), d = R + r * 0.5; swept -= r ** 3 * 0.9; bead(x - (dy / l) * s * d + (rnd() - 0.5) * 6, y + (dx / l) * s * d + (rnd() - 0.5) * 6, r, 0.5); }
}
const lift = () => { if (from && swept > 300) bead(from[0], from[1] + 27, cl(Math.cbrt(swept), 5, 12)); from = null; swept = run = 0; };

// ---- a school far behind the glass ----
const fish = new Float32Array(FISH * 4), who = Array.from({ length: FISH }, (_, i) => ({ a: rnd() * 6.3, r: Math.sqrt(rnd()), s: rnd() * 9  }));
function swim(t) {
  who.forEach((f, i) => {
    const at = (t) => { const w = t * 0.075 + 2, x = Math.sin(w) * 0.17, y = -0.06 + 0.022 * Math.sin(w * 1.7 + 1); return [x + Math.cos(f.a + t * 0.05) * f.r * 0.06, y + Math.sin(f.a + t * 0.04) * f.r * 0.026 + 0.002 * Math.sin(t * 0.9 + f.s)]; };
    const [x, y] = at(t), [x1, y1] = at(t + 0.6), v = x1 - x, turn = cl(v * 260, -1, 1), size = 0.0052 + f.r * 0.0012;
    fish.set([x, y, cl((y1 - y) / (Math.abs(v) + 0.004), -0.5, 0.5) , (turn >= 0 ? 1 : -1) * size * (0.55 + 0.45 * Math.abs(turn))], i * 4);
  });
}

// ---- time ----
let goal = 0, since = 0, shown = 0, done = 0, here = 0, last = 0, up = 0, focus = 0, slow = 0;
const ease = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
function frame(now) {
  const dt = cl((now - last) / 1000, 0.001, 0.05); last = now; time += dt; since += dt;
  if (gl.isContextLost()) { postMessage('none'); return; }
  // Real progress comes in jumps, seconds apart. The fog follows it like something heavy, and never quite stands still.
  const aim = done ? 1 : goal + (goal > 0 ? (1 - goal) * 0.3 * (1 - Math.exp(-since / 6)) : 0); shown += (aim - shown) * (1 - Math.exp(-dt / (done ? 0.9 : 2.4)));
  if (done) done += dt;
  const breath = 0.02 * Math.sin(time * 0.7), reach = ease((done - 0.6) / 2.8) * 2;
  front = -0.2 + shown * 1.3 + breath + reach;
  up = cl(up + dt / 0.9); if (cfg.ready) here = cl(here + dt / 1.2);
  focus = ease((done - 2.1) / 0.9);
  const live = ease((done - 2.4) / 1.4), blur = 0.0125 - 0.005 * ease(shown * 1.2) - 0.0073 * ease((done - 0.8) / 1.7);
  strokes.length = 0; if (cfg.wipes.length) { for (const p of cfg.wipes) p ? wipe(p) : lift(); cfg.wipes.length = 0; }
  water(dt, done > 1); swim(time);
  gl.disable(gl.BLEND);
  const { lamp, sharp, wide } = cfg, aspect = W / H, m = Math.min(1, 1.35 / aspect) * Math.max(1, 0.8 / aspect);
  if (live < 1 || beads.length) {
    pass('scene', 'scene', { sharp: tex.sharp, wide: tex.wide, view, sharpHalf: sharp, wideHalf: wide, blur, t: time, here, life: 1 - live, lamp, fish });
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.scene.t); gl.generateMipmap(gl.TEXTURE_2D);
    pass('shrink', 'tmp', { a: tex.scene, px: [1 / tex.tmp.w, 1 / tex.tmp.h] });
    pass('gauss', 'haze', { a: tex.tmp, dir: [1 / tex.tmp.w, 0] }); pass('gauss', 'tmp', { a: tex.haze, dir: [0, 1 / tex.tmp.h] }); [tex.haze, tex.tmp, fbo.haze, fbo.tmp] = [tex.tmp, tex.haze, fbo.tmp, fbo.haze];
  }
  pass('fog', 'fog2', { a: tex.fog, aspect: [aspect * m, m], front, dt, t: time, haste: done || time < 3 ? 1 : 0, start: fresh ? 1 : 0 }); [tex.fog, tex.fog2, fbo.fog, fbo.fog2] = [tex.fog2, tex.fog, fbo.fog2, fbo.fog];
  fresh = false;
  let n = 0; for (const s of strokes) if (n < MAX) data.set(s, n++ * 8);
  if (n) { quads('stroke', 'fog', data.subarray(0, n * 8)); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); }
  n = 0; for (const b of beads) data.set([b.x, b.y, b.r * b.born, b.s, cl(b.v / (110 * S), 0, 0.75) * (0.6 + 0.4 * Math.sin(b.s * 5)), 0, 0, 0], n++ * 8);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.drops); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  if (n) { quads('drop', 'drops', data.subarray(0, n * 8)); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); }
  pass('glass', null, { scene: tex.scene, haze: tex.haze, fog: tex.fog, drops: tex.drops, fine: tex.fine, mid: tex.mid, sharp: tex.sharp, size: [W, H], view, sharpHalf: sharp, px, t: time, live, focus, up: ease(up), here, lamp });
  if (cfg.debug) postMessage({ now, n: beads.length, shown });
  if (done > 5.2 || (done > 3.8 && !beads.length)) { gl.getExtension('WEBGL_lose_context')?.loseContext(); postMessage('clear'); return; }
  requestAnimationFrame(frame);
}

async function still(name, urls, w, h, k) {
  const im = await Promise.all(urls.map(async (u) => createImageBitmap(await (await fetch(u)).blob())));
  const t = im.map((b) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; });
  texture(name, w, h, gl.SRGB8_ALPHA8, gl.CLAMP_TO_EDGE, true); gl.disable(gl.BLEND);
  pass('blend', name, { a: t[0], b: t[1], k }); gl.bindTexture(gl.TEXTURE_2D, tex[name].t); gl.generateMipmap(gl.TEXTURE_2D); t.forEach((x) => gl.deleteTexture(x));
}
async function begin(d) {
  cfg = { ...d, wipes: [] };
  gl = d.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl?.getExtension('EXT_color_buffer_float') && !gl?.getExtension('EXT_color_buffer_half_float')) { postMessage('none'); return; }
  gl.canvas.addEventListener('webglcontextlost', () => { if (done < 3) postMessage('none'); });
  for (const [k, f] of Object.entries({ blend: BLEND, scene: SCENE, shrink: SHRINK, gauss: GAUSS, beads: BEADS, fog: FOG, glass: GLASS })) progs[k] = compile(V, HEAD + f);
  progs.stroke = compile(QUAD.replace('BOX', 'lo=min(a.xy,a.zw)-b.x; hi=max(a.xy,a.zw)+b.x;'), STROKE);
  progs.drop = compile(QUAD.replace('BOX', 'float R=a.z*1.62; lo=a.xy-R*vec2(1.,1.+b.x*1.5); hi=a.xy+R;'), DROP);
  vao = gl.createVertexArray(); gl.bindVertexArray(vao); ibuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ibuf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); }
  texture('sharp', 1, 1, gl.RGBA8);
  for (const [n, cells, share] of [['fine', 150, 1], ['mid', 56, SHARE]]) { texture(n, 1024, 1024, gl.RGBA8, gl.REPEAT); pass('beads', n, { cells, share }); }
  await still('wide', d.tiny, 112, 72, d.mix);
  resize(d); last = performance.now(); requestAnimationFrame(frame);
  still('sharp', d.still, 1920, 872, d.mix).then(() => { cfg.ready = true; }, () => {});
}
const hear = ({ data: d }) => {
  if (d.canvas) begin(d).catch((e) => { console.error(e); postMessage('none'); });
  else if (d.w) { cfg && Object.assign(cfg, d); if (gl && tex.scene) resize(d); }
  else if (d.port) d.port.onmessage = hear;
  else if (d.wipe && cfg) { if (d.down) cfg.wipes.push(null, d.down); cfg.wipes.push(...d.wipe); } else if (d.lift) cfg?.wipes.push(null);
  else if (d.done) done ||= 0.001;
  else if ('progress' in d) { goal = cl(d.progress); since = 0; }
};
onmessage = hear;
