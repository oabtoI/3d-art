// After the scene is drawn: ambient occlusion, light shafts and mist in the air, bloom, then the ACES film curve.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { uTime, brush } from './common.js';

const vertexShader = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const screen = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false });

export function makePost(renderer, sun) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const half = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const aoA = half(), aoB = half(), airA = half(), airB = half();
  const cam = { tDepth: { value: rt.depthTexture }, uInv: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() } };

  // ambient occlusion: how much of the space just above each point is filled by something else
  const ao = new FullScreenQuad(screen(cam, `varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInv,uProj; uniform vec2 uPx;
    vec3 at(vec2 u){ vec4 p=uInv*vec4(vec3(u,texture2D(tDepth,u).r)*2.-1.,1.); return p.xyz/p.w; }
    void main(){ vec3 p=at(vUv); vec3 r=at(vUv+vec2(uPx.x,0.))-p,l=p-at(vUv-vec2(uPx.x,0.)),u=at(vUv+vec2(0.,uPx.y))-p,d=p-at(vUv-vec2(0.,uPx.y));
      vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d)); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283,o=0.;
      for(int i=0;i<14;i++){ float k=(float(i)+.5)/14.,a=float(i)*2.4+j,z=1.-k*.9,q=sqrt(1.-z*z);
        vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0.,1.,0.)):vec3(1.,0.,0.)); vec3 b=cross(n,t);
        float R=.6*mix(.15,1.,fract(float(i)*.618+j)); vec3 s=p+n*.02+(t*cos(a)*q+b*sin(a)*q+n*z)*R;
        vec4 c=uProj*vec4(s,1.); vec2 w=c.xy/c.w*.5+.5; float g=at(w).z-s.z; o+=step(.015,g)*smoothstep(1.,.25,g); }
      gl_FragColor=vec4(vec3(1.-o/14.),1.); }`));
  const blur = new FullScreenQuad(screen({ t: { value: null }, ...cam }, `varying vec2 vUv; uniform sampler2D t,tDepth; uniform vec2 uPx; uniform mat4 uInv;
    float z(vec2 u){ vec4 p=uInv*vec4(0.,0.,texture2D(tDepth,u).r*2.-1.,1.); return p.z/p.w; }
    void main(){ float c=z(vUv),w=0.; vec4 s=vec4(0.); for(int y=-2;y<3;y++) for(int x=-2;x<3;x++){ vec2 u=vUv+vec2(x,y)*uPx*1.5; float k=exp(-abs(z(u)-c)*6.); s+=texture2D(t,u)*k; w+=k; } gl_FragColor=s/w; }`));

  // volumetric fog: walk along each view ray, asking the sun's shadow map whether that bit of air is lit
  const air = { tDepth: cam.tDepth, tShadow: { value: null }, uShadowM: { value: sun.shadow.matrix }, uTime, tNoise: brush, uWorld: { value: new THREE.Matrix4() },
    uCam: { value: new THREE.Vector3() }, uSun: { value: sun.position.clone().sub(sun.target.position).normalize() }, uK: { value: 0 } };
  const march = new FullScreenQuad(screen(air, `#include <common>
    #include <packing>
    varying vec2 vUv; uniform sampler2D tDepth,tShadow,tNoise; uniform float uTime,uK; uniform mat4 uWorld,uShadowM; uniform vec3 uCam,uSun;
    void main(){ vec4 w=uWorld*vec4(vec3(vUv,texture2D(tDepth,vUv).r)*2.-1.,1.); vec3 ray=w.xyz/w.w-uCam; float len=length(ray); ray/=len; len=min(len,42.);
      float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), st=len/28.;
      float g=max(dot(ray,uSun),0.), phase=.22+1.3*g*g*g*g; vec3 sum=vec3(0.); float clear=1.;
      for(int i=0;i<28;i++){ vec3 p=uCam+ray*st*(float(i)+jit);
        bool garden = p.x + uK*p.z > 0.;
        vec4 s=uShadowM*vec4(p,1.); s.xyz/=s.w;
        float lit = (s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&s.z<1.) ? step(s.z-.002,unpackRGBAToDepth(texture2D(tShadow,s.xy))) : 1.;
        float n=texture2D(tNoise,p.xz*.045+vec2(uTime*.006,p.y*.08)).r;
        float mist=exp(-max(p.y,0.)*1.1)*smoothstep(.35,.7,n)*smoothstep(3.,14.,st*float(i));
        float dens = garden ? .0028 + mist*.03 : .0008 + mist*.01;
        vec3 q=p-uSun*(p.y/uSun.y); float shaft=smoothstep(.45,.62,texture2D(tNoise,q.xz*.07+vec2(uTime*.002,0.)).r);
        vec3 glow = garden ? vec3(1.,.82,.48)*lit*(.1+2.2*shaft)*phase + vec3(.2,.36,.4)*.35
                           : mix(vec3(.55,.12,.3),vec3(.1,.18,.55),smoothstep(-8.,14.,-p.x))*(.8+n);
        sum+=clear*glow*dens*st; clear*=exp(-dens*st); }
      gl_FragColor=vec4(sum,clear); }`));

  const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
  const mix = new ShaderPass(screen({ tScene: { value: rt.texture }, tAO: { value: aoB.texture }, tAir: { value: airB.texture }, tDepth: cam.tDepth },
    `varying vec2 vUv; uniform sampler2D tScene,tAO,tAir,tDepth;
    void main(){ vec3 c=texture2D(tScene,vUv).rgb; float solid=step(texture2D(tDepth,vUv).r,.99999);
      float o=smoothstep(.15,.95,texture2D(tAO,vUv).r); c*=mix(vec3(1.),mix(vec3(.2,.19,.3),vec3(1.),o),solid);
      vec4 a=texture2D(tAir,vUv); c=c*mix(1.,a.a,solid)+a.rgb*mix(.45,1.,solid); gl_FragColor=vec4(c,1.); }`));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .32, .5, 1.25);
  const film = new ShaderPass(screen({ tDiffuse: { value: null }, toneMappingExposure: { value: .82 } }, `varying vec2 vUv; uniform sampler2D tDiffuse;
    #include <tonemapping_pars_fragment>
    void main(){ vec3 c=ACESFilmicToneMapping(max(texture2D(tDiffuse,vUv).rgb,0.));
      float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,1.28),0.);
      vec2 v=vUv-.5; c*=1.-dot(v,v)*.45;
      c=clamp(c,0.,1.); c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
      c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
      gl_FragColor=vec4(c,1.); }`));
  comp.addPass(mix); comp.addPass(bloom); comp.addPass(film);

  return {
    size(w, h, ratio) {
      const fw = Math.round(w * ratio), fh = Math.round(h * ratio), a = fw >> 1, b = fh >> 1;
      rt.setSize(fw, fh); for (const t of [aoA, aoB, airA, airB]) t.setSize(a, b);
      cam.uPx.value.set(1 / a, 1 / b); comp.setPixelRatio(ratio); comp.setSize(w, h);
    },
    render(scene, camera, k) {
      renderer.setRenderTarget(rt); renderer.render(scene, camera);
      cam.uInv.value.copy(camera.projectionMatrixInverse); cam.uProj.value.copy(camera.projectionMatrix);
      renderer.setRenderTarget(aoA); ao.render(renderer);
      renderer.setRenderTarget(aoB); blur.material.uniforms.t.value = aoA.texture; blur.render(renderer);
      air.uWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); air.uCam.value.copy(camera.position); air.uK.value = k;
      air.tShadow.value = sun.shadow.map?.texture ?? null;
      renderer.setRenderTarget(airA); march.render(renderer);
      renderer.setRenderTarget(airB); blur.material.uniforms.t.value = airA.texture; blur.render(renderer);
      renderer.setRenderTarget(null);
      comp.render();
    },
  };
}
