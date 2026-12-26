// After the scene is drawn: ambient occlusion, sunbeams in the dusty air, then bloom, then the ACES film curve and a final grade.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U } from './detail.js';

const quad = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';

export function finisher(renderer, scene, camera, sun) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  // Ambient occlusion: for each pixel, test nearby points and count how many are buried behind the depth image.
  const half = () => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, type: THREE.HalfFloatType }), aoA = half(), aoB = half();
  const cam = { tDepth: { value: rt.depthTexture }, uInv: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() } };
  const ao = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: cam, vertexShader: quad, fragmentShader: `varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInv,uProj; uniform vec2 uPx;
    vec3 at(vec2 u){ vec4 p=uInv*vec4(vec3(u,texture2D(tDepth,u).r)*2.-1.,1.); return p.xyz/p.w; }
    void main(){ vec3 p=at(vUv); vec3 r=at(vUv+vec2(uPx.x,0.))-p,l=p-at(vUv-vec2(uPx.x,0.)),u=at(vUv+vec2(0.,uPx.y))-p,d=p-at(vUv-vec2(0.,uPx.y));
      vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d)); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283,o=0.;
      for(int i=0;i<9;i++){ float k=(float(i)+.5)/9.,a=float(i)*2.4+j,z=1.-k*.92,q=sqrt(1.-z*z); vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0.,1.,0.)):vec3(1.,0.,0.)); vec3 b=cross(n,t);
        float R=1.1*mix(.15,1.,fract(float(i)*.618+j)); vec3 s=p+n*.03+(t*cos(a)*q+b*sin(a)*q+n*z)*R; vec4 c=uProj*vec4(s,1.); vec2 w=c.xy/c.w*.5+.5; float g=at(w).z-s.z; o+=step(.02,g)*smoothstep(1.8,.4,g); }
      gl_FragColor=vec4(vec3(1.-o/9.),1.); }` }));
  const blur = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: aoA.texture }, ...cam }, vertexShader: quad, fragmentShader: `varying vec2 vUv; uniform sampler2D t,tDepth; uniform vec2 uPx; uniform mat4 uInv;
    float z(vec2 u){ vec4 p=uInv*vec4(0.,0.,texture2D(tDepth,u).r*2.-1.,1.); return p.z/p.w; }
    void main(){ float c=z(vUv),w=0.; vec3 s=vec3(0.); for(int y=-2;y<3;y++) for(int x=-2;x<3;x++){ vec2 u=vUv+vec2(x,y)*uPx*2.; float k=exp(-abs(z(u)-c)*5.); s+=texture2D(t,u).rgb*k; w+=k; } gl_FragColor=vec4(s/w,1.); }` }));

  // Sunbeams, at half size: walk along each view ray and ask the sun's shadow map whether that bit of air is lit.
  const beamA = half(), beamB = half();
  const air = { tDepth: cam.tDepth, tDetail: U.tDetail, tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uTime: U.uTime, uFog: { value: 1 }, uAO: { value: 1 }, uWorld: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uBulb: U.uBulb };
  const beam = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: air, vertexShader: quad, fragmentShader: `#include <common>
    #include <packing>
    varying vec2 vUv; uniform sampler2D tDepth,tDetail,tShadow; uniform float uTime; uniform mat4 uWorld,uShadowM; uniform vec3 uCam,uSun,uBulb;
    float halo(vec3 ro, vec3 rd, float far, vec3 at, float soft){ vec3 q=ro-at; float b=dot(q,rd), h=sqrt(max(dot(q,q)-b*b,0.)+soft); return (atan((far+b)/h)-atan(b/h))/h; }
    void main(){ vec4 w=uWorld*vec4(vec3(vUv,texture2D(tDepth,vUv).r)*2.-1.,1.); vec3 ray=w.xyz/w.w-uCam; float len=length(ray); ray/=len; len=min(len,48.);
      float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),st=len/18.; vec3 L=vec3(0.);
      for(int i=0;i<18;i++){ float along=st*(float(i)+jit); vec3 p=uCam+ray*along; vec4 s=uShadowM*vec4(p,1.);
        float lit = (s.x<0.||s.x>1.||s.y<0.||s.y>1.) ? 1. : step(s.z,unpackRGBAToDepth(texture2D(tShadow,s.xy)));
        vec2 q=p.xz-uSun.xz*(p.y/uSun.y); float soft=texture2D(tDetail,q*.016+vec2(uTime*.0012,.2),1.5).b*.7+texture2D(tDetail,q*.047+.6,1.5).b*.3;
        float thick=texture2D(tDetail,p.xz*.02+vec2(p.y*.025,uTime*.004)).b, deep=smoothstep(1.,-9.,p.y);
        L += lit*smoothstep(.44,.62,soft)*smoothstep(3.,14.,along)*vec3(.34,.5,.72)*.0045 + vec3(.085,.02,.075)*deep*(.4+1.2*thick)*.008 + vec3(.05,.014,.055)*.0009; }
      L *= st;
      L += vec3(1.,.36,.62)*.035*halo(uCam,ray,len,uBulb,.5) + vec3(1.,.55,.2)*.018*halo(uCam,ray,len,vec3(-2.3,1.3,-12.),.6);
      gl_FragColor=vec4(L,1.); }` }));

  const fog = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { ...air, tScene: { value: rt.texture }, tAO: { value: aoB.texture }, tBeam: { value: beamB.texture } },
    vertexShader: quad,
    fragmentShader: `#include <common>
      #include <packing>
      varying vec2 vUv; uniform sampler2D tScene,tDepth,tAO,tBeam,tShadow; uniform float uFog,uAO; uniform mat4 uWorld,uShadowM; uniform vec3 uCam,uSun;
      void main(){
        vec3 c=texture2D(tScene,vUv).rgb; float solid=step(texture2D(tDepth,vUv).r,.9999);
        c*=mix(vec3(1.),mix(vec3(.22,.08,.2),vec3(1.),smoothstep(.15,.92,texture2D(tAO,vUv).r)),uAO*solid);
        c+=texture2D(tBeam,vUv).rgb*uFog*mix(.6,1.,solid);
        gl_FragColor=vec4(c,1.); }`,
  }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.5, 1.05);
  const grade = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uFilm: { value: 1 }, uTime: U.uTime, toneMappingExposure: { value: .85 } },
    vertexShader: quad,
    fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uFilm,uTime;
      #include <tonemapping_pars_fragment>
      void main(){
        vec3 c=max(texture2D(tDiffuse,vUv).rgb,0.);
        if(uFilm>0.){
          vec3 f=ACESFilmicToneMapping(c); float l=dot(f,vec3(.2126,.7152,.0722));
          f=max(mix(vec3(l),f,1.16),0.)*vec3(1.,.985,1.05); f=mix(f,f*f*(3.-2.*f),.25);
          vec2 v=vUv-.5; c=f*(1.-dot(v,v)*.55);
        }
        c=clamp(c,0.,1.); c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
        c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
        gl_FragColor=vec4(c,1.); }`,
  }));
  const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
  comp.addPass(fog); comp.addPass(bloom); comp.addPass(grade);
  const api = {
    fog, bloom, grade,
    size(w, h, pr) { const a = Math.round(w * pr / 2), b = Math.round(h * pr / 2); aoA.setSize(a, b); aoB.setSize(a, b); beamA.setSize(a, b); beamB.setSize(a, b); cam.uPx.value.set(1 / a, 1 / b); rt.setSize(Math.round(w * pr), Math.round(h * pr)); comp.setPixelRatio(pr); comp.setSize(w, h); bloom.setSize(w * pr / 2, h * pr / 2); },
    render(scene, camera) {
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
      const u = fog.material.uniforms; cam.uInv.value.copy(camera.projectionMatrixInverse); cam.uProj.value.copy(camera.projectionMatrix);
      if (u.uAO.value) { renderer.setRenderTarget(aoA); ao.render(renderer); renderer.setRenderTarget(aoB); blur.material.uniforms.t.value = aoA.texture; blur.render(renderer); }
      u.uWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); u.uCam.value.copy(camera.position);
      if (u.uFog.value && u.tShadow.value) { renderer.setRenderTarget(beamA); beam.render(renderer); renderer.setRenderTarget(beamB); blur.material.uniforms.t.value = beamA.texture; blur.render(renderer); }
      renderer.setRenderTarget(null);
      comp.render();
    },
  };
  return {
    size(w, h) { api.size(w, h, 1); },
    draw() {
      if (sun.shadow.map) { air.tShadow.value = sun.shadow.map.texture; air.uShadowM.value.copy(sun.shadow.matrix); }
      air.uSun.value.copy(sun.position).sub(sun.target.position).normalize();
      api.render(scene, camera);
    },
  };
}
