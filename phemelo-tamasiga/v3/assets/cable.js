/* The cable: every strand is one documented piece of work.
   WebGL 2, no libraries. Positions are worked out here on the processor each frame,
   the graphics card only turns them into round wires and lights them. */
(function () {
  'use strict';

  var VS = `#version 300 es
precision highp float; precision highp sampler2D; precision highp int;
layout(location=0) in vec4 aV;            // sample, angle, cap (-1, 0, 1), radius factor
layout(location=1) in vec4 aS;            // each strand: material, lift, dim, seed
layout(location=2) in vec4 aT;            // each strand: layer, how solid, does the light run through it
uniform sampler2D uPos, uAux;             // position + radius, outward direction + how tightly bundled
uniform vec2 uView; uniform float uDist, uShift; uniform int uS, uSplit, uFlip;
out vec3 vN, vP, vO; out float vB, vQ, vC; out vec2 vU; flat out vec4 vS; flat out vec2 vT;
void main(){
  int j=int(aV.x+.5), i=gl_InstanceID;
  vec4 c=texelFetch(uPos,ivec2(j,i),0);
  vec3 a=texelFetch(uPos,ivec2(max(j-1,0),i),0).xyz, b=texelFetch(uPos,ivec2(min(j+1,uS-1),i),0).xyz;
  vec3 T=normalize(b-a+vec3(1e-5,0.,0.));
  vec3 n1=normalize(cross(T,vec3(0.,0.,1.))+vec3(0.,1e-5,0.)), n2=cross(n1,T);
  vec3 n=cos(aV.y)*n1+sin(aV.y)*n2;
  vS=aS; vT=aT.yz;
  float r=c.w*(1.+.28*vS.y)*(.7+.3*vT.x);
  vec3 P=c.xyz+n*r*aV.w;
  vec4 x=texelFetch(uAux,ivec2(j,i),0);
  vN=aV.z==0.?n:T*aV.z; vC=abs(aV.z)*(1.+aV.w); vP=P; vO=x.xyz; vB=x.w; vU=vec2(aV.x/float(uS-1),aV.y); vQ=(uFlip>0?1.-vU.x:vU.x)+(uSplit>0&&vS.w>=2.?1.:0.);
  float w=uDist-P.z;                       // camera on the z axis; the page plane is z = 0, one unit is one pixel
  gl_Position=vec4(P.x*uDist*2./uView.x,(P.y*uDist-uShift*w)*2./uView.y,(w*1.0004-40.),w); // the eye stays level with the middle of the window
  gl_Position.z-=aT.x*2400./w*smoothstep(.003,.013,vU.x)*smoothstep(.997,.987,vU.x); // outside the contacts a cable of a higher layer always lies on top
  if(c.w<=.001) gl_Position=vec4(2.,2.,2.,1.);
}`;

  var FS = `#version 300 es
precision highp float;
in vec3 vN, vP, vO; in float vB, vQ, vC; in vec2 vU; flat in vec4 vS; flat in vec2 vT;
uniform float uDist, uLight, uTime, uPulse, uFade; uniform vec3 uKey, uGround;
out vec4 o;
float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float bx(vec3 r, vec3 L, vec2 s, float k){
  vec3 X=normalize(cross(vec3(0.,1.,.001),L)), Y=cross(L,X); float d=dot(r,L); if(d<=.02) return 0.;
  vec2 q=abs(vec2(dot(r,X),dot(r,Y))/d)-s; vec2 e=1.-smoothstep(vec2(-k),vec2(k),q); return e.x*e.y; }
vec3 studio(vec3 r, float k, float vis){   // a dark cobalt room, one large soft light, one strip, a warm floor
  vec3 c=mix(vec3(.004,.007,.022),vec3(.020,.032,.105),smoothstep(-.9,.9,r.y));
  c+=vec3(.030,.052,.19)*pow(max(-r.z,0.),2.);
  c+=vec3(1.,.90,.78)*(3.1*vis)*bx(r,uKey,vec2(.66,.22),k);
  c+=vec3(1.,.86,.70)*(.34*vis)*bx(r,uKey,vec2(1.5,.75),.75);
  c+=vec3(.80,.88,1.)*.55*bx(r,normalize(vec3(.72,-.50,.25)),vec2(.10,.9),k);
  c+=vec3(.27,.20,.155)*smoothstep(.0,1.,r.z);
  c+=vec3(.16,.06,.022)*smoothstep(.1,-.95,r.y);
  return c; }
vec3 daylight(vec3 r, float k, float vis){ // the same light in a white room, with dark cards to hold the edges
  vec3 c=mix(vec3(.16,.13,.11),vec3(.86,.87,.90),smoothstep(-.70,.85,r.y));
  c*=mix(1.,.30,smoothstep(-.05,-.75,r.z));
  c+=vec3(1.,.95,.88)*(1.9*vis)*bx(r,uKey,vec2(.62,.20),k);
  c+=vec3(1.)*.35*bx(r,normalize(vec3(.72,-.50,.25)),vec2(.10,.9),k);
  return c; }
vec3 env(vec3 r, float k, float v){ return uLight<=0.?studio(r,k,v):uLight>=1.?daylight(r,k,v):mix(studio(r,k,v),daylight(r,k,v),uLight); }
vec3 film(vec3 x){ float l=max(dot(x,vec3(.30,.50,.20)),1e-4), m=l*(1.+l*.16)/(1.+l); vec3 a=x*(m/l), b=x/(1.+x)*1.12; return clamp(mix(a,b,.55),0.,1.); }
void main(){
  vec3 V=normalize(vec3(0.,0.,uDist)-vP), N=normalize(vN);
  float len=vU.x*220.;
  float g=ns(vec2(vU.y*7.+vS.w*40.,len*.045+vS.w*13.))-.5, g2=ns(vec2(vU.y*26.+vS.w*11.,len*.12+vS.w*5.))-.5;   // drawing marks run along the wire
  vec3 R=reflect(-V,N); float nv=max(dot(N,V),0.), fr=pow(1.-nv,5.);
  R=normalize(R+(.10*g+.07*g2)*normalize(cross(N,V)+1e-4));
  float out1=dot(N,vO), ao=mix(1.,smoothstep(-.30,.92,out1),vB), vis=mix(1.,smoothstep(-.62,.50,dot(vO,uKey)),vB);
  float under=mix(1.,.38+.62*smoothstep(-.9,.55,dot(vO,normalize(uKey+vec3(0.,0.,.5)))),vB);
  vec3 cu=vec3(.955,.565,.375), c, e=env(R,.20,vis);
  vec3 f=mix(mix(cu,cu*cu,.35+.65*vB*(1.-ao)),vec3(1.),fr*.45);              // light that bounces between wires gets redder
  c=e*f*(1.+.20*g+.16*g2);
  c+=cu*cu*.10*env(N,.95,vis);
  if(vS.x>.5&&vS.x<1.5){                                                     // copper that has met the weather
    float p=ns(vec2(len*.20+vS.w*91.,vU.y*1.3+vS.w*7.))*.60+ns(vec2(len*.9+vS.w*31.,vU.y*3.2))*.28+ns(vec2(len*3.6+vS.w*3.,vU.y*9.))*.12;
    float k=smoothstep(.36,.50,p), rim=smoothstep(.28,.38,p)*(1.-smoothstep(.44,.54,p));
    vec3 al=mix(vec3(.030,.120,.100),vec3(.150,.360,.300),ns(vec2(len*.7+vS.w*17.,vU.y*3.))*.7+ns(vec2(len*4.+vS.w,vU.y*11.))*.3);
    vec3 di=mix(vec3(.05,.07,.16),vec3(.62,.62,.62),uLight)+1.25*vis*vec3(1.,.92,.82)*pow(max(dot(N,uKey)*.5+.5,0.),2.4);
    c=mix(c*mix(vec3(1.),vec3(.34,.22,.17),rim*.8),al*di*1.25+.05*e,k);
  } else if(vS.x>1.5){                                                       // varnished wire: work still in progress
    vec3 di=mix(vec3(.05,.05,.09),vec3(.50),uLight)+.9*vis*pow(max(dot(N,uKey)*.5+.5,0.),2.);
    c=vec3(.135,.020,.014)*di+e*mix(.06,.8,fr)*vec3(1.,.90,.86);
  }
  if(vC>.5){ float q=vC-1.; float face=.42+.58*max(dot(N,normalize(uKey+vec3(0.,-.25,.9))),0.);      // a freshly cut end is bright copper
    c=vec3(1.,.55,.33)*face*(.86+.10*sin(q*34.)+.10*g2)*1.12; c=mix(c,vec3(.9,.42,.24)*.45,smoothstep(.86,1.,q)); }
  else c*=mix(ao*under,.30+.70*ao*under,uLight);
  float ah=vQ-uPulse, w=uPulse<0.?0.:ah>0.?exp(-pow(ah*30.,2.)):exp(ah*12.);          // light that runs through: a sharp front, a soft trail
  c+=(vec3(1.,.62,.30)*.55+c*2.2)*(w*1.25*vT.y);
  c=mix(c,c*1.5+cu*.06,vS.y);
  float l=dot(c,vec3(.3,.5,.2));
  c=mix(c,mix(uGround*(.75+l*.8),uGround*(.80+.10*l),uLight),vS.z*.94);
  c=pow(film(c*1.35),vec3(1./2.2));
  o=vec4(c,1.)*uFade*vT.x;
}`;

  /* The soft shadow a cable throws on the cables under it. It interrupts them at the crossing, so that the eye can follow the upper one */
  var RVS = `#version 300 es
precision highp float; precision highp sampler2D; precision highp int;
layout(location=0) in vec2 aV;            // sample, side
uniform sampler2D uRow; uniform vec2 uView; uniform float uDist, uShift, uMid; uniform int uS;
out float vD; flat out vec2 vW; flat out float vA; out float vE;
void main(){
  int j=int(aV.x+.5), i=gl_InstanceID; vec4 c=texelFetch(uRow,ivec2(j,i),0), m=texelFetch(uRow,ivec2(uS,i),0);  // the last column holds: layer, darkness, softness, half the width
  vec2 a=texelFetch(uRow,ivec2(max(j-1,0),i),0).xy, b=texelFetch(uRow,ivec2(min(j+1,uS-1),i),0).xy, t=normalize(b-a+vec2(1e-5,0.));
  float u=aV.x/float(uS-1), hw=m.w+m.z; vD=aV.y*hw; vW=vec2(m.w,m.z); vA=m.y; vE=smoothstep(.07,.27,u)*smoothstep(.93,.73,u); // only where the cables have parted
  vec3 P=vec3(c.x-t.y*aV.y*hw+1.5,uMid-(c.y+t.x*aV.y*hw)-m.z*.22,c.z-m.w-1.); float w=uDist-P.z;
  gl_Position=vec4(P.x*uDist*2./uView.x,(P.y*uDist-uShift*w)*2./uView.y,(w*1.0004-40.)-(m.x-.5)*2400./w,w);
  if(m.y<=.002) gl_Position=vec4(2.,2.,2.,1.);
}`, RFS = `#version 300 es
precision highp float; in float vD; flat in vec2 vW; flat in float vA; in float vE; out vec4 o;
void main(){ float q=1.-smoothstep(vW.x*.55,vW.x+vW.y,abs(vD)); o=vec4(.010,.018,.055,1.)*(vA*vE*q); }`;

  function program(gl, v, f, names, U) {
    var p = gl.createProgram(); gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, v)); gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, f));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    names.forEach(function (k) { U[k] = gl.getUniformLocation(p, k); }); return p;
  }
  function compile(gl, t, s) {
    var x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x));
    return x;
  }

  /* n strands, s samples along each, k sides */
  window.Cable = function (canvas, o) {
    var gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) return null;
    var N = o.n, S = o.s, K = o.k, U = {}, tex = [], W = 0, H = 0, D = 1;
    var p = program(gl, VS, FS, ['uPos', 'uAux', 'uView', 'uDist', 'uS', 'uLight', 'uTime', 'uPulse', 'uFade', 'uKey', 'uGround', 'uSplit', 'uShift', 'uFlip'], U);

    // one wire: a tube with a flat cut at each end
    var v = [], ix = [], ring = 0, j, a;
    function addRing(s, cap, rad) { for (a = 0; a <= K; a++) v.push(s, a / K * Math.PI * 2, cap, rad); return ring++; }
    function join(r) { for (a = 0; a < K; a++) { var q = r * (K + 1) + a, w = q + K + 1; ix.push(q, w, q + 1, q + 1, w, w + 1); } }
    addRing(0, -1, 0); addRing(0, -1, 1); join(0);
    var first = ring; for (j = 0; j < S; j++) addRing(j, 0, 1);
    for (j = 0; j < S - 1; j++) join(first + j);
    var e = addRing(S - 1, 1, 1); addRing(S - 1, 1, 0); join(e);
    var wire = gl.createVertexArray(), band = gl.createVertexArray(); gl.bindVertexArray(wire);
    var vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    var ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    var count = ix.length;
    var sb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferData(gl.ARRAY_BUFFER, N * 32, gl.DYNAMIC_DRAW);
    [1, 2].forEach(function (a) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 32, (a - 1) * 16); gl.vertexAttribDivisor(a, 1); });
    // the shadows: one soft band along each cable
    var R = 64, C = 64, V = {}, q = program(gl, RVS, RFS, ['uRow', 'uView', 'uDist', 'uShift', 'uMid', 'uS'], V), bv = [];
    for (j = 0; j < R; j++) bv.push(j, -1, j, 1);
    gl.bindVertexArray(band); var bb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(bv), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    [0, 1, 2].forEach(function (u) {
      tex[u] = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, tex[u]);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, u < 2 ? S : R + 1, u < 2 ? N : C);
      [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
    });
    gl.useProgram(q); gl.uniform1i(V.uRow, 2); gl.uniform1i(V.uS, R); gl.useProgram(p); gl.uniform1i(U.uPos, 0); gl.uniform1i(U.uAux, 1); gl.uniform1i(U.uS, S);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(o.cull === 'front' ? gl.FRONT : gl.BACK); gl.clearColor(0, 0, 0, 0);

    var me = {
      gl: gl, N: N, S: S, R: R, C: C,
      pos: new Float32Array(N * S * 4), aux: new Float32Array(N * S * 4), strand: new Float32Array(N * 8), row: new Float32Array((R + 1) * C * 4), fresh: true,
      size: function (w, h, ratio, over) {       // over: how far the picture reaches past the window, above and below
        W = w; H = h + 2 * (over || 0); var pw = Math.round(W * ratio), ph = Math.round(H * ratio);
        if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; } // setting a size empties the picture, even when it is the same
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); D = h / 2 / Math.tan(.24); me.dist = D;
        gl.useProgram(q); gl.uniform2f(V.uView, W, H); gl.uniform1f(V.uDist, D); gl.useProgram(p); gl.uniform2f(U.uView, W, H); gl.uniform1f(U.uDist, D);
      },
      draw: function (o) {
        gl.bindVertexArray(wire); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, me.strand);
        gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, N, gl.RGBA, gl.FLOAT, me.pos);
        gl.activeTexture(gl.TEXTURE1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, N, gl.RGBA, gl.FLOAT, me.aux);
        gl.uniform1f(U.uLight, o.light || 0); gl.uniform1f(U.uTime, o.time || 0); gl.uniform1f(U.uPulse, o.pulse == null ? -1 : o.pulse); gl.uniform1f(U.uFade, o.fade == null ? 1 : o.fade); gl.uniform1i(U.uSplit, o.split || 0); gl.uniform1i(U.uFlip, o.flip || 0); gl.uniform1f(U.uShift, o.shift || 0);
        var k = o.key || [-.35, .80, .49], m = Math.hypot(k[0], k[1], k[2]); gl.uniform3f(U.uKey, k[0] / m, k[1] / m, k[2] / m);
        var g = o.ground || [.05, .08, .25]; gl.uniform3f(U.uGround, g[0], g[1], g[2]);
        me.clear(); if (o.to != null) { var f = canvas.height / H; gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.round((H - o.to) * f), canvas.width, Math.max(0, Math.round((o.to - o.from) * f))); } // only between these two heights
        gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, N);
        if (!o.shades) return;
        gl.useProgram(q); gl.bindVertexArray(band); gl.uniform1f(V.uShift, o.shift || 0); gl.uniform1f(V.uMid, o.mid);
        if (me.fresh) { gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, R + 1, C, gl.RGBA, gl.FLOAT, me.row); me.fresh = false; }
        gl.enable(gl.BLEND); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, R * 2, o.shades);
        gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.useProgram(p);
      },
      clear: function () { gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
    };
    return me;
  };

  /* ---------- shapes the strands can take ---------- */
  var P = window.Poses = {};

  P.rings = function (n) {                       // how a conductor is packed: a core of two, then full rings around it
    var R = [.52, 1.68, 2.86, 4.02, 5.2, 6.36, 7.52], even = [2, 8, 16, 24, 32, 40, 48], full = [2, 11, 19, 26, 34, 42, 50], caps = [], out = [], K = 0, room = 0, left = n, k, a, m, sum = 0;
    while (room < n) room += full[K++];          // as few rings as will hold them all
    for (k = 0; k < K; k++) { caps[k] = Math.min(even[k], left); left -= caps[k]; }
    for (k = K - 1; k > 0 && left > 0; k--) { m = Math.min(full[k] - caps[k], left); caps[k] += m; left -= m; }
    if (K > 2 && caps[K - 1] < even[K - 1] * .6) { // a nearly empty outer ring would look torn: share the strands out
      for (k = 1; k < K; k++) sum += R[k];
      for (left = n - 2, k = 1; k < K - 1; k++) { caps[k] = Math.round((n - 2) * R[k] / sum); left -= caps[k]; } caps[K - 1] = left;
    }
    for (k = 0; k < K; k++) for (a = 0; a < caps[k]; a++) out.push({ ring: k, R: R[k], th: a / caps[k] * Math.PI * 2 + k * .5 });
    return out;
  };

  P.pack = function (n) {                        // how a few wires lie in a round cable: one to five in the middle, full rings around them, the slimmest that holds them all
    var CORE = [0, 0, .52, .6, .73, .87], best = null, c, a;
    for (c = 1; c <= Math.min(5, n); c++) {
      var left = n - c, R = CORE[c], list = [[c, R]], fill = 1;
      while (left > 0) { R += 1.04; var cap = Math.floor(Math.PI / Math.asin(.515 / R) + .02), m = Math.min(cap, left); list.push([m, R]); left -= m; fill = m / cap; }
      if (fill >= .5 && (!best || R < best.R - 1e-6)) best = { R: R, list: list };
    }
    var out = []; best.list.forEach(function (r, k) { for (a = 0; a < r[0]; a++) { var th = a / r[0] * Math.PI * 2 + k * .4; out.push({ R: r[1], th: th }); } }); out.R = best.R; return out;
  };

  function bez(p, t) { var u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0], a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1], a * p[0][2] + b * p[1][2] + c * p[2][2] + d * p[3][2]]; }
  P.bez = bez;

  P.axis = function (curve, S) {                 // samples a path and carries a frame along it without twisting
    var c = [], j, prev = null;
    for (j = 0; j < S; j++) c.push(curve(j / (S - 1)));
    var len = 0, out = [];
    for (j = 0; j < S; j++) {
      var a = c[Math.max(0, j - 1)], b = c[Math.min(S - 1, j + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], m = Math.hypot(t[0], t[1], t[2]) || 1;
      t = [t[0] / m, t[1] / m, t[2] / m];
      var n = prev ? prev : [-t[1], t[0], 0], d = n[0] * t[0] + n[1] * t[1] + n[2] * t[2];
      n = [n[0] - d * t[0], n[1] - d * t[1], n[2] - d * t[2]]; m = Math.hypot(n[0], n[1], n[2]) || 1; n = [n[0] / m, n[1] / m, n[2] / m]; prev = n;
      if (j) len += Math.hypot(c[j][0] - c[j - 1][0], c[j][1] - c[j - 1][1], c[j][2] - c[j - 1][2]);
      out.push({ p: c[j], t: t, n: n, b: [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]], l: len });
    }
    return out;
  };
})();
