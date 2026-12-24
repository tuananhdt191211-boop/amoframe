import type { SceneKind } from "./shot-kinds";

/**
 * Shader của 25 màn mở "Ảnh cưới" (nối sau SCENE_HEAD của shot-gl.ts). Quy ước chung:
 * `p` 0 = đóng, 1 = mở xong. Màn `ends: "photo"` kết thúc ở tấm ảnh nét kín màn hình rồi canvas mờ đi;
 * màn `ends: "clear"` tự trong suốt dần (alpha) để lộ chính tấm thiệp. `V` = ba số biến thể + hạt giống của mẫu.
 */

export const SCENE_HEAD = `
uniform vec4 V;
uniform vec3 A, K;       // màu nhấn, màu khung của mẫu
uniform sampler2D T2, T3;
uniform vec2 F2;         // tỉ lệ ảnh thứ hai, thứ ba
#define PI 3.14159265
vec2 U(){return vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/R;}
float ez(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
vec2 rot(vec2 q,float a){float c=cos(a),s=sin(a);return vec2(c*q.x-s*q.y,s*q.x+c*q.y);}
vec2 h2(vec2 q){return vec2(h(q),h(q+17.3));}
vec3 ph(vec2 u){return texture(T,cov(u,R.x/R.y)).rgb;}
vec3 phl(vec2 u,float l){return textureLod(T,cov(u,R.x/R.y),l).rgb;}
vec3 soft(vec2 u,float r){vec3 c=vec3(0);float a=R.x/R.y;for(int i=0;i<14;i++){float k=(float(i)+.5)/14.,g=float(i)*2.39996;c+=phl(u+vec2(cos(g),sin(g)*a)*sqrt(k)*r,4.*min(1.,r*18.));}return c/14.;}
vec3 paper(vec2 q){vec3 x=texture(P,q*2.4).rgb/.93;return S*mix(vec3(1.),x,.7);}
float ridge(vec2 q){float s=0.,a=.6;for(int i=0;i<4;i++){s+=a*pow(1.-abs(2.*n(q)-1.),3.);q=rot(q,.6)*2.1+5.;a*=.48;}return s;}
float sdBox(vec2 q,vec2 b){vec2 d=abs(q)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
vec3 tint(vec3 c,vec2 u,float k){return mix(c,c*mix(vec3(1.),E,.5)+E*.10,(.72+.28*smoothstep(.45,1.,u.y))*k);}
void put(vec3 c,float a){c+=(h(gl_FragCoord.xy)-.5)*.012;o=vec4(clamp(c,0.,1.)*a,a);}
`;

/** Lật trang: trang bìa cuộn lên theo hình trụ rồi lật hẳn sang bên */
const lattrang = `
vec3 page(vec2 q,float asp){vec2 u=q/vec2(asp,1.)+.5;vec3 pa=paper(q+V.w);
 if(V.x<.5)return pa*mix(vec3(1.),A,.02);
 if(V.x<1.5){vec3 f=ph(u);return tint(f,u,1.);}
 float w=min(asp,.48);vec2 b=vec2(w*.36,w*.50);float d=sdBox(q-vec2(0.,-.115),b);vec3 f=texture(T,cov((q-vec2(0.,-.115))/b*.5+.5,b.x/b.y)).rgb;return mix(pa,f,step(d,0.));}
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.),hs=vec2(asp,1.)*.5;
 vec2 nn=normalize(vec2(1.,V.y));float ext=dot(hs,abs(nn)),r=.075+.05*V.z;float e=ez(p);
 float idle=.115+.008*sin(t*.9);float L=mix(ext-idle*(1.-e),-ext-r*3.4,e);float s=dot(q,nn)-L;vec3 c=vec3(0);float a=0.;
 float sh=.42*exp(-max(s-r,0.)*16.)*step(0.,s);
 vec3 back=mix(S,vec3(1.),.35)*vec3(.985,.98,.97);vec2 P2,P1;
 if(s>r){c=vec3(0);a=0.;}
 else if(s>0.){float as_=asin(clamp(s/r,0.,1.));P1=q+nn*(as_*r-s);P2=q+nn*((PI-as_)*r-s);
  if(all(lessThan(abs(P2),hs))){c=back*(.70+.33*sin(as_*1.05+.25));a=1.;}
  else if(all(lessThan(abs(P1),hs))){c=page(P1,asp)*(.62+.38*cos(as_));a=1.;}}
 else{P2=q+nn*(PI*r-2.*s);if(all(lessThan(abs(P2),hs))){c=back*(.97-.10*exp(s*9.));a=1.;}
  else{c=page(q,asp);float edge=1e3;vec2 g=hs-abs(P2);edge=max(-min(g.x,g.y),0.);c*=1.-.30*exp(-edge*22.)*step(.001,e);a=1.;}}
 if(a<.5){o=vec4(0.,0.,0.,sh*min(1.,e*9.+.35));if(e<=0.)o=vec4(mix(S,K,.16)*(1.-sh),1.);return;}
 put(c,1.);}`;

/** Cuộn phim: dải phim chạy ngang trên bàn soi, dừng lại và phóng vào khung hình của hai bạn */
const cuonphim = `
vec3 frame(float i,vec2 st,float box){float k=mod(i,3.);if(k<.5)return texture(T,cov(st,box)).rgb;float f=k<1.5?F2.x:F2.y;vec2 s=box>f?vec2(1.,f/box):vec2(box/f,1.);vec2 v=vec2(.5,.25)*(1.-s)+st*s;return k<1.5?texture(T2,v).rgb:texture(T3,v).rgb;}
vec4 strip(vec2 q,float scr,float hh){ // hh: nửa chiều cao dải phim
 float fh=hh*.74,fw=fh*.70,pit=fw*2.+hh*.10;float x=q.x+scr*pit;float i=floor(x/pit+.5),lx=x-i*pit;
 if(abs(q.y)>hh)return vec4(0);vec3 base=mix(vec3(.10,.075,.065),E,.35);vec3 c=base*(1.+.25*n(q*vec2(40.,300.)));
 if(abs(lx)<fw&&abs(q.y)<fh){c=frame(i,vec2(lx/fw,q.y/fh)*.5+.5,fw/fh);if(V.y>.5)c=mix(c,vec3(lum(c))*vec3(1.04,1.,.94),1.-ez(p*1.6));}
 vec2 g=vec2(mod(x+.5*hh*.17,hh*.17)-.5*hh*.17,abs(q.y)-hh*.875);float ho=sdBox(g,vec2(hh*.042,hh*.055))-hh*.014;if(ho<0.)return vec4(0.,0.,0.,0.);
 return vec4(c,1.);}
void main(){vec2 u=U();float asp=R.x/R.y,w=min(asp,.62);vec2 q=(u-.5)*vec2(asp,1.);float e=ez(clamp((p-.32)/.68,0.,1.)),r=ez(p/.5);
 float hh=.185+.03*V.z;vec2 ce=vec2(0.,-.135);float fh=hh*.74,fw=fh*.70;float z=pow(max(asp*.5/fw,.5/fh)*1.02,e);
 vec2 x=rot((q-ce*(1.-e))/z,V.x*(1.-r));float run=t*.09;float scr=mix(run,floor(run/3.+1.)*3.,r);
 vec3 light=mix(S,vec3(1.),.35)*(1.-.18*dot(q,q)*1.6);light*=mix(vec3(1.),paper(q)/S,.5);vec3 c=light;
 float sha=smoothstep(.05,-.02,sdBox(x-vec2(.0,.018),vec2(9.,hh)));c*=1.-.26*sha;
 vec2 y=rot(q-vec2(0.,ce.y-hh*2.25),V.x*1.6);vec4 b=strip(y,-t*.05+1.3,hh*.8);c=mix(c,b.rgb,b.a*(1.-e)*.92);
 vec4 f=strip(x,scr,hh);c=mix(c,f.rgb,f.a);
 c+=vec3(1.,.55,.25)*.16*exp(-pow((u.x-1.05-.04*sin(t*.5))*3.2,2.))*(1.-e);put(c,1.);}`;

/** Quạt giấy: chiếc quạt xoè ra với tấm ảnh in trên nếp giấy; chạm thì quạt mở rộng thành tấm ảnh kín màn hình */
const quatgiay = `
void main(){vec2 u=U();float asp=R.x/R.y,w=min(asp,.62);vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);float un=t<=0.?1.:ez(t/1.5);float r2=w*V.x,r1=r2*.36;vec2 pv=vec2(0.,-.375+r2);
 float z=1.+e*e*3.4;vec2 fc=pv-vec2(0.,(r1+r2)*.52);vec2 x=(q-mix(vec2(0.),-fc,0.)-fc*(1.-e))/z+fc;vec2 d=x-pv;float r=length(d);float an=atan(d.x,-d.y);float hf=mix(.16,V.y,un)+.012*sin(t*.7)*un+e*1.2;
 vec3 pa=mix(S,vec3(1.),.10)*(.965+.05*lum(texture(P,q*2.4).rgb)/.93)*(.98+.03*fb(q*5.+V.w));vec3 c=pa;
 float N=24.;float g=(an/hf*.5+.5)*N;float id=floor(g),f=fract(g);float inA=step(abs(an),hf);float zig=mod(id,2.)<.5?f:1.-f;float edge=r2*(1.-.012*zig);
 {vec2 ds=d-vec2(.010,.020);float rs=length(ds),as_=atan(ds.x,-ds.y);float sd=max(rs-r2,(abs(as_)-hf)*rs);c*=1.-.24*smoothstep(.028,-.012,sd)*(1.-e*.5);}
 vec3 bam=mix(K,vec3(.62,.46,.30),V.z);float st=abs(f-.5)/N*2.*hf*r;float wd=mix(.0034,.0052,clamp(r/r1,0.,1.));if(r<r1+.004&&r>.012&&inA>.5){float m=smoothstep(wd,wd-.0010,st);c=mix(c,bam*(.80+.40*(1.-st/wd)),m);c*=1.-.10*(1.-m)*smoothstep(r1-.03,r1,r);}
 float gd=min((hf-abs(an))*r,1.);if(inA>.5&&gd<.0075&&r<r2+.002&&r>.012)c=bam*(.92+.25*smoothstep(.0075,.0,abs(gd-.0035)));
 else if(inA>.5&&r>r1&&r<edge){vec2 b=vec2(r2*sin(min(V.y,1.5))*1.02,(r2-r1*cos(V.y))*.5*1.02);vec2 bc=pv-vec2(0.,(r2+r1*cos(V.y))*.5);vec2 s1=(x-bc)/b*.5+.5;vec3 im=texture(T,mix(cov(clamp(s1,0.,1.),b.x/b.y),cov(u,asp),ez(p*1.5))).rgb;float fl=(mod(id,2.)<.5?1.:-1.)*.075*(1.-e);c=im*(1.+fl+.05*(zig-.5)*(1.-e));c*=1.-.20*smoothstep(.05,.0,zig)*(1.-e);c=mix(c,K*(1.+fl),smoothstep(.0012,-.0004,edge-r-.0065)*(1.-e));c=mix(c,K*(1.+fl),smoothstep(.0012,-.0004,r-r1-.0045)*(1.-e));}
 float pn=length(d);c=mix(c,mix(bam*.7,vec3(.95,.85,.66),.55),smoothstep(.0062,.0050,pn));c=mix(c,ph(u),ez((p-.5)/.35));put(c,1.);}`;

/** Bokeh: đốm đèn đêm ngoài tiêu cự lơ lửng trước ảnh */
const bokeh = `
vec3 discs(vec2 q,float s,float r0,float sp,float sd){q=q*s+vec2(sin(t*.1+sd)*.2,t*sp+sd*3.);vec2 id=floor(q);vec3 c=vec3(0);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=id+vec2(x,y);float k=h(g+sd+V.w);if(k<.42)continue;vec2 d=q-g-.5-(h2(g+sd)-.5)*.8;float r=r0*(.6+.6*h(g+5.+sd));float l=length(d);
  float m=smoothstep(r,r*.93,l)*(.55+.45*smoothstep(r*.55,r*.98,l));float tw=.55+.45*sin(t*(.5+k)+k*40.);
  vec3 hue=mix(mix(vec3(1.,.72,.40),vec3(1.,.86,.68),h(g+8.)),mix(A,vec3(1.),.25),V.y*step(.6,h(g+12.)));c+=hue*m*tw*(.35+.65*k);}return c;}
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p),k=1.-ez(p*1.25);
 vec3 c=soft(u,.075*(1.-e)+.0002);c=mix(c,c*mix(E,vec3(.35),.35)+E*.35,k*.86);
 vec2 z=q*(1.-.35*e);vec3 d=discs(z,4.2*V.x,.40,.020,1.)*.34+discs(z,7.*V.x,.36,.034,2.)*.40+discs(z,12.*V.x,.30,.05,3.)*.34;
 d*=.40+.80*smoothstep(.16,.44,abs(q.y+.045));c+=d*k*.80;put(c,1.);}`;

/** Trời sao: bầu trời đêm quay chậm, chạm thì sao kéo thành vệt sáng */
const saodem = `
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);vec2 c0=vec2(V.x*.30,V.y);vec2 d=q-c0;float r=length(d),a=atan(d.y,d.x)+t*.012+e*.9;
 vec3 top=E*.62,low=mix(E,K,.62)*1.06;vec3 c=mix(top,low,smoothstep(-.35,.62,q.y+.05*fb(q*3.)));
 float mw=fb(rot(q,.7)*vec2(1.6,5.)+V.w);c+=mix(K,vec3(1.),.45)*pow(mw,3.2)*.34*exp(-pow(rot(q,.7).y*3.2,2.));
 float s=0.;for(int L=0;L<3;L++){float fl=float(L),nr=52.+fl*34.;float ri=floor(r*nr);
  float na=max(6.,floor(ri*1.35));float ai=a/(2.*PI)*na+h(vec2(ri,fl))*7.;float id=floor(ai),k=h(vec2(mod(id,na),ri+fl*91.+V.w));if(k<.80-.05*fl)continue;
  float len=V.z*.42+e*.44;float fa=fract(ai)-.5;float da=max(abs(fa)-len,0.)/na*2.*PI*r,dr=(fract(r*nr)-.5)/nr;float sz=.0007+.0016*pow((k-.75)*4.,3.);
  s+=exp(-(da*da+dr*dr)/(sz*sz))*(.45+.55*sin(t*(1.+k*2.)+k*60.)*(1.-e)+.55*e)*(.35+.9*k);}
 c+=vec3(1.,.97,.92)*s*(1.-.55*V.z);c+=vec3(1.,.9,.76)*.55*exp(-pow((p-.60)/.20,2.))*exp(-r*r*1.4);
 float al=1.-smoothstep(0.,.32,ez((p-.42)/.58)*1.55-r*.9);put(c,al);}`;

/** Sắc trời: dải màu mềm tan vào nhau, có hạt mịn, kéo lên như bình minh */
const sactroi = `
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);
 vec2 w=q+vec2(.16*sin(q.y*3.1+t*.23+V.w),.14*sin(q.x*3.7-t*.19+V.w*2.));
 vec3 a=mix(S,A,.42),b=mix(S,vec3(1.),.6),d=mix(S,K,.30),g=mix(A,vec3(1.,.78,.56),.45);
 vec3 c=mix(b,a,smoothstep(.55,.0,length(w-vec2(-.20+.05*sin(t*.2),-.34))));c=mix(c,g,.85*smoothstep(.50,.0,length(w-vec2(.26,-.02+.05*sin(t*.17)))));c=mix(c,d,.80*smoothstep(.62,.05,length(w-vec2(-.12,.46))));
 c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.045;float ed=mix(-.12,1.25,e)+.030*sin(u.x*5.+t*.4)*(1.-e);float al=1.-smoothstep(-.10,.10,ed-(1.-u.y));put(c,al);}`;

/** Ô vòm: tường vữa mịn có nắng xiên, nhìn qua ô vòm thấy hai bạn; chạm thì bước qua ô vòm */
const ovom = `
float hole(vec2 q,float b){if(V.x<.5){vec2 x=q;x.y=min(x.y+b*.62,0.);return max(max(length(x)-b,q.y-b*1.05),-9.)+0.*q.x+max(abs(q.x)-b,0.)*step(-b*.62,q.y);}
 if(V.x<1.5)return length(q)-b*1.12;if(V.x<2.5)return length(q/vec2(1.,1.22))-b*1.02;return sdBox(q,vec2(b*.94,b*1.16));}
void main(){vec2 u=U();float asp=R.x/R.y,w=min(asp,.60);vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);vec2 ce=vec2(0.,-.125);float b=w*.345;
 float z=pow(max(asp*.5/(b*.62),.5/(b*.80)),e);vec2 x=(q-ce*(1.-e))/z;
 float pl=fb(x*9.+V.w)*.5+fb(x*46.)*.35+n(x*170.)*.15;vec3 wall=mix(S,vec3(1.),.10)*(.90+.13*pl);
 float li=smoothstep(-.03,.03,sin((x.x*.8+x.y*1.25)*3.1+V.y+.12*sin(t*.1))+.15);wall*=mix(vec3(.86,.865,.88),vec3(1.05,1.035,1.),li*.9);
 float d=hole(x,b);vec2 off=vec2(.021,.026);float dd=hole(x-off,b);vec3 c=wall;
 vec3 inn=mix(S,vec3(1.),.05)*.70;vec2 bx=(V.x<.5?vec2(1.22,1.72):V.x<1.5?vec2(1.30,1.30):V.x<2.5?vec2(1.16,1.42):vec2(1.10,1.36))*b;float ex=smoothstep(.80,1.,p);
 vec3 f=texture(T,cov(mix(x/bx*.5+.5,u,ex),mix(bx.x/bx.y,asp,ex))).rgb;
 if(d<0.){c=dd<0.?f*(1.-.20*smoothstep(-.035,0.,dd)*(1.-e)):inn*(.86+.24*smoothstep(-.03,.0,d));}
 else c*=1.-.07*smoothstep(.012,0.,d);
 put(c,1.);}`;

/** Satin: tấm satin một màu gợn chậm, chạm thì trượt khỏi màn hình */
const satin = `
float H(vec2 q){vec2 w=vec2(n(q*1.2+vec2(t*.05,V.w)),n(q*1.2+vec2(V.w,-t*.06)));q=rot(q,V.x)+w*.55;float a=sin(q.x*7.5+2.6*n(q*vec2(1.,2.2)+t*.05)+t*.16);float b=sin(q.x*15.-q.y*5.+3.*n(q*2.+7.)-t*.12);return a*.040+b*.0125+.055*n(q*vec2(2.6,1.2)+3.);}
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);vec2 dir=normalize(vec2(V.y,-1.));float s=dot(q,dir);
 float ext=dot(vec2(asp,1.)*.5,abs(dir));float edge=-ext-.12+e*(2.*ext+.34)+.055*sin(dot(q,vec2(-dir.y,dir.x))*7.+1.+e*3.)*min(1.,e*5.);
 vec2 x=(q-dir*e*.75)*(1.+.7*e*vec2(1.,.15));float ep=.004,z=H(x);vec2 g=vec2(H(x+vec2(ep,0.))-z,H(x+vec2(0.,ep))-z)/ep;vec3 N=normalize(vec3(-g*V.z,1.));
 vec3 Li=normalize(vec3(-.5,-.62,.60)),Hf=normalize(Li+vec3(0.,0.,1.));float d=max(dot(N,Li),0.),sp=pow(max(dot(N,Hf),0.),16.);
 vec3 b=K;vec3 c=b*(.36+.80*d)+mix(b,vec3(1.),.50)*sp*.42;c+=b*pow(1.-N.z,1.4)*.55;c*=.99+.02*sin((gl_FragCoord.x+gl_FragCoord.y)/D*2.4);
 c=mix(c,b*.80,.42*exp(-pow(length((u-vec2(.5,.455))*vec2(1.3,3.)),2.)*1.4)*(1.-e));
 float dx=s-edge;float al=smoothstep(0.,.006,dx);if(p<=0.)al=1.;c*=1.-.30*smoothstep(.10,0.,dx)*min(1.,e*6.);float sh=.34*exp(-max(-dx,0.)*13.)*min(1.,e*6.)*(1.-al);
 c+=(h(gl_FragCoord.xy)-.5)*.012;o=vec4(clamp(c,0.,1.)*al,max(al,sh));}`;

/** Chữ dập: tên hai bạn dập chìm trên giấy bông dày, ánh sáng xiên lướt qua (T2 = bản dập) */
const chudap = `
float B(vec2 u){return textureLod(T2,u,0.).r*.62+textureLod(T2,u,1.6).r*.38;}
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);float sl=e*1.25;vec2 v=u+vec2(0.,sl);vec2 x=q+vec2(0.,sl);
 vec2 ep=1.15*D/R;float a=B(v);vec2 g=vec2(B(v+vec2(ep.x,0.))-B(v-vec2(ep.x,0.)),B(v+vec2(0.,ep.y))-B(v-vec2(0.,ep.y)));
 float an=-2.25+.42*sin(t*.42)+V.z;vec2 L=vec2(cos(an),sin(an));vec3 f1=texture(P,x*2.4).rgb,f2=texture(P,x*2.4+vec2(.0022,.0022)).rgb;float tex=lum(f1)-lum(f2);
 vec3 c=S*(.965+.05*fb(x*3.))*mix(vec3(1.),f1/.93,.55);c+=tex*.55;float r=dot(g,L);c*=1.+clamp(r*.62,-.42,.30);c=mix(c,c*mix(A,vec3(1.),.35),a*V.x);
 float sweep=exp(-pow((x.x*.75+x.y*.45-mix(-.75,.75,fract(t*.085))),2.)*16.);c+=S*.055*sweep;c+=S*r*sweep*.22;
 if(V.y>.5){float b=abs(sdBox(x,vec2(asp*.5-.030,.470)));c*=1.-.09*smoothstep(.0022,.0,b)+.0;}
 float al=step(v.y,1.);float dk=max(v.y-1.,0.);float sh=.36*exp(-dk*15.)*step(1.,v.y);if(al<.5){o=vec4(0.,0.,0.,sh);return;}c*=1.-.14*smoothstep(.985,1.,v.y)*step(.001,p);put(c,1.);}`;

/** Ánh ly: ánh nắng xuyên ly thủy tinh, vân sáng loang trên khăn lanh */
const anhly = `
float ca(vec2 q){vec2 w=vec2(fb(q*2.3+vec2(t*.055,V.w)),fb(q*2.3+vec2(V.w,-t*.05)))*1.25;q=q*V.x+w;float a=1.-abs(n(q*3.1)-n(q*3.3+5.3))*1.9;float b=1.-abs(n(q*5.3+2.)-n(q*5.1+9.))*1.9;return pow(max(a,0.),10.)*.85+pow(max(b,0.),14.)*.55;}
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);vec3 li=texture(W,q*2.1).rgb;vec3 cl=mix(S,vec3(1.),.12)*(.84+.22*lum(li)/.85);
 vec2 c0=V.y<.5?vec2(.12,-.26):V.y<1.5?vec2(-.16,.26):vec2(.0,-.30);vec2 r=rot(q-c0,.5);float pool=exp(-pow(length(r*vec2(1.5,2.5)),2.)*2.6)+.55*exp(-pow(length((r-vec2(.10,.34))*vec2(2.6,2.)),2.)*3.);
 pool=max(pool,e*1.4);vec2 dq=vec2(.0035,.0025);vec3 k=vec3(ca(q-dq),ca(q),ca(q+dq));float body=smoothstep(.06,.55,pool);
 vec3 c=cl*mix(vec3(.875,.87,.88),vec3(1.02,1.01,.985),body);c*=1.-.10*smoothstep(.10,.34,pool)*smoothstep(.62,.30,pool);
 c+=k*mix(vec3(1.),mix(A,vec3(1.),.55),V.z)*pool*.55;c=mix(c,vec3(1.,.995,.98),ez(p*1.5));float al=1.-ez((p-.50)/.50);put(c,al);}`;

/** Chấm in: ảnh in kiểu báo chí bằng chấm mực, chấm nở ra thành tấm ảnh thật */
const chamin = `
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float sz=V.x*D/R.y;float an=V.y;vec3 pa=paper(q);
 float far=length(q-vec2(0.,-.12));float l=ez((p*1.7-far*.75)/.55);
 vec2 g=rot(q,an)/sz;vec2 id=floor(g),f=fract(g)-.5;vec2 cc=rot((id+.5)*sz,-an);vec2 uc=cc/vec2(asp,1.)+.5;float L=lum(phl(uc,3.2));L=mix(.20,1.,smoothstep(.03,.88,L));
 float fade=V.z>0.?smoothstep(.66,.46,uc.y):smoothstep(.02,.22,length((uc-vec2(.5,.455))*vec2(.55,1.35))-.10);fade=mix(fade,1.,l);
 float r=sqrt(1.-L)*.72*fade*(1.+.05*sin(t*1.1+dot(id,vec2(.35,.5))));r=mix(r,1.05,smoothstep(.15,.75,l));float aa=1.1/(sz*R.y);float m=smoothstep(r+aa,r-aa,length(f));
 vec3 ink=mix(E,A,.45);vec3 c=mix(pa,ink*(.94+.08*n(q*300.)),m);c=mix(c,ph(u),smoothstep(.42,1.,l));put(c,1.);}`;

/** Tơ hồng: hai sợi tơ se vào nhau giữa trang giấy trống; chạm thì tơ siết lại và tấm ảnh hiện ra quanh sợi tơ */
const tohong = `
float yarn(vec2 q,float y0,float dy,float w,out float sh,out float hz){float d=(q.y-y0)/sqrt(1.+dy*dy);hz=d/w;sh=sqrt(max(0.,1.-hz*hz));float tw=.5+.5*sin((q.x*1.6+d*2.6)*430.);sh=(.52+.60*sh)*(.84+.24*tw)*(1.-.18*hz);return smoothstep(w,w-.0011,abs(d));}
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);vec3 pa=paper(q)*(1.04-.10*dot(q,q));float y0=V.y;float x=q.x;
 float env=mix(exp(-pow(x/.125,2.)),1.,e);float kf=V.x*(1.+.5*e);float base=y0+.030*sin(x*5.2+t*.25+V.w)*(1.-e)+.010*sin(x*11.-t*.3)*(1.-e);float ph1=x*kf+t*.35+e*9.;float amp=.0135*(1.+.25*sin(t*.4));
 float far=smoothstep(.09,.30,abs(x))*(1.-e);float ya=base+amp*sin(ph1)*env+far*(.055+.05*sin(x*7.+1.+t*.2)),yb=base-amp*sin(ph1)*env-far*(.050+.045*sin(x*6.+t*.17));
 float h0=.0015;float da=amp*kf*cos(ph1)*env+.15*cos(x*5.2+V.w)*(1.-e),db=-amp*kf*cos(ph1)*env+.15*cos(x*5.2+V.w)*(1.-e);float w=V.z;
 float dl=abs(q.y-base);float l=ez((p*1.7-dl*1.5-abs(x)*.25-.12)/.62);vec3 c=mix(pa,ph(u),l);
 float s1,h1,s2,h2_;float sa=smoothstep(w*4.2,w*.2,abs(q.y-ya-.0065)),sb=smoothstep(w*4.2,w*.2,abs(q.y-yb-.0065));c*=1.-.20*max(sa,sb)*(1.-ez(p*1.4));float k=1.-ez((p-.42)/.34);
 float a=yarn(q,ya,da,w,s1,h1)*k,b=yarn(q,yb,db,w,s2,h2_)*k;vec3 ca=A*s1*1.18,cb=mix(A,K,.55)*s2*1.18;bool top=cos(ph1)>0.;if(top){c=mix(c,cb,b);c*=1.-.35*a*0.;c=mix(c,ca,a);}else{c=mix(c,ca,a);c=mix(c,cb,b);}
 float fz=smoothstep(.0006,.0,abs(abs(q.y-ya)-w*1.35-.0022*n(vec2(x*160.,2.))))*step(.62,n(vec2(x*230.,7.)));c=mix(c,A,fz*.35*k);put(c,1.);}`;

/** Phác chì: ảnh vẽ bằng nét chì trên giấy, chạm thì màu loang vào */
const phacchi = `
float G(vec2 u){return lum(phl(u,V.x));}
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);vec3 pa=paper(q);vec2 j=(vec2(n(q*26.),n(q*26.+7.))-.5)*.0032;vec2 v=u+j;vec2 ep=vec2(1.05*D)/R*1.15;
 float a=G(v-ep),b=G(v+vec2(ep.x,-ep.y)),d=G(v+vec2(-ep.x,ep.y)),f=G(v+ep);float ed=length(vec2(a+d-b-f,a+b-d-f));float ln=smoothstep(.05,.62,ed);
 float L=G(v);float gr=lum(texture(P,q*5.).rgb)/.93;float grain=.55+.9*n(q*vec2(420.,420.))*smoothstep(.75,1.05,gr);
 float h1=.5+.5*sin((q.x*.8+q.y)*560.+3.*n(q*22.)),h3=.5+.5*sin((q.x-q.y*.7)*520.+3.*n(q*19.));float sh=smoothstep(.55,.18,L)*smoothstep(.25,.85,h1)*.46+smoothstep(.30,.06,L)*smoothstep(.3,.9,h3)*.40;
 float fade=V.y>.5?smoothstep(.70,.50,u.y+.05*fb(q*6.)):smoothstep(.05,.24,length((u-vec2(.5,.455))*vec2(.55,1.35))-.08);float far=length(q-vec2(0.,-.12));float l=ez((p*1.75-far*.75+(fb(q*6.)-.5)*.35)/.45);fade=mix(fade,1.,l);
 vec3 ink=mix(vec3(.23,.22,.23),E,V.z);vec3 c=mix(pa,ink,clamp((ln*.50+sh*.85)*grain,0.,.78)*fade);vec3 col=ph(u);c=mix(c,mix(c,col,.86),smoothstep(0.,.55,l));c=mix(c,col,smoothstep(.45,1.,l));put(c,1.);}`;

/** Cửa chớp: ô cửa gỗ hai cánh trên tường quét vôi, nan chớp khẽ hé sáng; chạm thì mở cánh rồi bước tới */
const cuachop = `
void main(){vec2 u=U();float asp=R.x/R.y,w=min(asp,.60);vec2 q=(u-.5)*vec2(asp,1.);float op=ez(p/.52),e=ez((p-.34)/.66);
 vec2 ce=vec2(0.,-.135),b=vec2(w*.335,.235);float z=pow(max(asp*.5/b.x,.5/b.y)*1.02,e);vec2 x=(q-ce*(1.-e))/z;
 float pl=fb(x*7.+V.w)*.6+fb(x*38.)*.4;vec3 wall=S*(.93+.12*pl);float li=smoothstep(-.05,.05,sin((x.x*.7+x.y*1.2)*2.6+.6+.1*sin(t*.12))+.2);wall*=mix(vec3(.90,.905,.92),vec3(1.03,1.02,1.),li);
 float d=sdBox(x,b),fr=sdBox(x,b+.020);wall*=1.-.30*smoothstep(.030,-.004,sdBox(x-vec2(.010,.014),b+.020));
 vec3 wd=K*(.93+.12*n(x*vec2(30.,260.)));vec3 c=wall;
 if(fr<0.){c=mix(S,vec3(1.),.25)*.95*(1.-.18*smoothstep(.006,0.,d))*(1.+.06*smoothstep(-.006,-.0,fr));}
 if(d<0.){vec2 s=x/b*.5+.5;vec3 f=texture(T,cov(s,b.x/b.y)).rgb;c=f*(1.-.35*smoothstep(-.05,0.,d)*(1.-e));}
 // cánh cửa quay quanh bản lề: bề ngang co theo cos, khi mở quá thì nằm áp ngoài tường
 float th=op*2.45;float cw=cos(th);for(int i=0;i<2;i++){float sg=i==0?-1.:1.;float hx=sg*b.x;float lx=(x.x-hx)*-sg;float L=b.x*cw;float v=lx/(abs(L)<.002?.002:L);if(v<0.||v>1.)continue;
  float per=1.+.16*sin(th)*v;float y=x.y/per;if(abs(y)>b.y)continue;float ed=min(min(v,1.-v)*b.x,b.y-abs(y));float mid=abs(y-.02);
  float stile=.022;vec3 col;float br=.80+.34*(cw>0.?1.-.45*sin(th):.62);
  if(ed<stile||mid<.012){col=wd*(1.+.10*smoothstep(.003,.0,ed)-.22*smoothstep(.0025,.0,abs(ed-stile)));}
  else{float P0=.0185;float g=fract((y+b.y)/P0);float gap=mix(V.x+.03*sin(t*.5),.55,min(1.,op*2.4));
   if(g<gap){vec2 s=x/b*.5+.5;vec3 f=textureLod(T,cov(s,b.x/b.y),1.5).rgb;col=mix(wd*.30,f*1.05+.08,.72);}else{float k=(g-gap)/(1.-gap);col=wd*mix(1.16,.66,k*k);}
   col*=1.-.28*smoothstep(.010,.0,ed-stile);}
  c=col*br;}
 put(c,1.);}`;

/** Mành tre: nắng lọt qua mành, bóng ảnh sáng lên phía sau; chạm thì mành cuốn lên */
const manhtre = `
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);float r=.026+.030*e;float ed=mix(.5+.03,-.60,e);
 vec3 f=ph(u);vec3 c=f;c*=1.-.32*exp(-max(q.y-ed-r,0.)*22.)*(1.-smoothstep(.85,1.,p));
 float sway=.0016*sin(q.x*6.+t*.6);float s=q.y+sway;vec3 bam=mix(S,vec3(.84,.72,.52),V.x);
 if(s<ed){float P0=.0092;float id=floor(s/P0),g=fract(s/P0);float k=h(vec2(id,V.w));float lx=q.x+k*3.;
  vec3 b=bam*(.90+.16*k)*(.94+.12*n(vec2(lx*7.,id*3.7)));b*=.80+.30*sin(PI*clamp((g-.10)/.88,0.,1.));
  vec3 back=soft(u,.030);float L=lum(back);float lo=1.-smoothstep(.50,.66,u.y);b*=mix(1.03,mix(.74,1.13,smoothstep(.12,.85,L)),lo);b=mix(b,b*(.55+.6*back/max(L,.15)),.24*lo);
  float kn=smoothstep(.0035,.001,abs(fract(lx*1.7)-.5)/1.7*1.)*step(.55,k);b*=1.-.16*kn*lo;b=mix(b,bam*1.02,.45*(1.-lo)*smoothstep(.42,.12,abs(u.x-.5)*min(1.,asp/.6)));
  float slit=1.-smoothstep(.0,.10,g);b=mix(b,back*1.10+.12,slit*.70*lo);
  float st=asp/(2.*floor(asp/.34+.5));float th=abs(mod(q.x+asp*.5,st)-st*.5);float tw=smoothstep(.0026,.0012,th+.0007*sin(s*680.));b=mix(b,mix(K,bam,.25)*(.8+.3*sin(PI*g)),tw*.85);
  b*=1.-.20*smoothstep(.07,.0,ed-s);c=b;}
 else if(s<ed+2.*r){float v=(s-ed-r)/r;float ang=asin(clamp(v,-1.,1.));float s2=ang*r*3.;float id=floor(s2/.0092);float g=fract(s2/.0092);float k=h(vec2(id,V.w+3.));
  vec3 b=bam*(.88+.18*k)*(.78+.30*sin(PI*g))*(.42+.70*sqrt(max(0.,1.-v*v)))*(1.05-.25*v);float st=asp/(2.*floor(asp/.34+.5));float th=abs(mod(q.x+asp*.5,st)-st*.5);b=mix(b,K*(.5+.6*sqrt(max(0.,1.-v*v))),smoothstep(.0034,.0018,th)*.9);c=b;}
 put(c,1.);}`;

/** Giấy dó: tờ giấy dó soi trước đèn, xơ giấy nổi lên, bóng ảnh ẩn bên trong; chạm thì đèn sáng dần tới khi thấy ảnh */
const giaydo = `
float fib(vec2 q,float s,float sd){q*=s;float m=0.;vec2 id=floor(q);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=id+vec2(x,y);vec2 k=h2(g+sd+V.w);float a=h(g+sd*3.)*PI;vec2 d=rot(q-g-k,a);d.y+=.22*sin(d.x*3.+k.x*9.)*.6;float L=.55+.5*k.y;m=max(m,smoothstep(.022,.004,abs(d.y))*smoothstep(L,L*.6,abs(d.x))*(.4+.6*k.x));}return m;}
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);float cl=fb(q*5.+V.w),c2=fb(q*17.);
 float f1=fib(q,5.,1.),f2=fib(q+3.,11.,2.),f3=fib(q+7.,20.,3.);float th=.55*cl+.28*c2+.10*n(q*260.);
 vec3 pp=mix(S,vec3(.96,.89,.76),V.x);vec2 lc=vec2(.03*sin(t*.3),-.13+.02*sin(t*.23));float g=exp(-dot((q-lc)*vec2(1.25,1.),(q-lc)*vec2(1.25,1.))*mix(6.5,.6,e));
 vec3 im=soft(u,.012*(1.-e)+.0002);float bl=.76+.36*g+.020*sin(t*1.1);vec3 c=pp*bl*(1.05-.16*th);
 c*=mix(vec3(1.),im*1.35+.16,(.20+.52*g)*smoothstep(.66,.40,u.y+.04*cl)*(1.-e*.0));
 vec3 fb_=mix(K,pp,.42);c=mix(c,fb_,f1*.34+f2*.22);c=mix(c,vec3(1.,.985,.95),f3*.32);
 float l=ez((p*1.8-length(q-vec2(0.,-.12))*.9+(cl-.5)*.6)/.5);c=mix(c,ph(u)+.10*(1.-l),l);put(c,1.);}`;

/** Song hỷ: chữ hỷ đôi trổ trên giấy dày một màu, nét chữ là cửa sổ nhìn vào ảnh; chạm thì đi vào giữa nét chữ */
const songhy = `
float M(vec2 x){vec2 s=x/.40+.5;if(any(lessThan(s,vec2(0.)))||any(greaterThan(s,vec2(1.))))return 0.;return texture(T2,s).r;}
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);float k=min(asp/.462,1.)*V.x;vec2 ce=vec2(0.,-.125);
 vec2 tg=vec2(0.,.0);float z=k*pow(30.,e*e);vec2 x=(q-ce*(1.-e))/z+tg*0.;vec3 pp=K*(.955+.09*lum(texture(P,q*2.6).rgb)/.93*.6+.04*fb(q*4.));float sw=exp(-pow(q.x*.8+q.y*.5-.7*sin(t*.2),2.)*7.);pp*=.97+.09*sw;
 float m=M(x);float sh=M(x-vec2(.0042,.0058));float hi=M(x+vec2(.0016,.0020));vec3 f=ph(u*mix(.9,1.,e)+.05*(1.-e));f=mix(f,vec3(1.,.96,.90),.42*(1.-e));f*=1.-.42*(1.-smoothstep(.2,.8,sh))*(1.-e);
 float ring=abs(length(x)-.232);float ln=V.y>.5?smoothstep(.0016,.0004,ring)*.55:0.;vec3 c=pp*(1.+.18*clamp(hi-m,0.,1.));c=mix(c,mix(S,A,.35),ln);
 c=mix(c,f,smoothstep(.35,.65,m));c=mix(c,ph(u),smoothstep(.62,.95,p));put(c,1.);}`;

/** Đèn lồng: đèn lồng lụa ngoài tiêu cự treo trước ảnh lúc chập tối, chạm thì đèn bay lên và ảnh nét dần */
const denlong = `
vec4 lan(vec2 q,vec2 c0,float s,float bl,vec3 hue,float sd){c0.x+=.010*sin(t*.5+sd)*s*4.;vec2 d=(q-c0)/s;float a=.05*sin(t*.6+sd);d=rot(d,a);float sh=V.x<.5?length(d*vec2(1.,1.18))-.5:V.x<1.5?length(d*vec2(1.34,.90))-.5:length(vec2(d.x*(1.05+.42*smoothstep(-.4,.5,d.y)),d.y*1.10))-.5;
 float m=smoothstep(bl,-bl,sh);float yy=clamp(d.y/.5,-1.,1.);float wx=sqrt(max(.02,1.-yy*yy*.92))*.5;float ph_=asin(clamp(d.x/wx,-1.,1.));float rib=pow(abs(cos(ph_*6.)),18./(1.+bl*26.))*(1.-min(1.,bl*7.));
 float core=exp(-dot(d,d)*3.6);vec3 c=hue*(.42+.85*core)+vec3(1.,.80,.48)*pow(core,2.6)*.62;c*=1.-.24*rib;
 float cap=smoothstep(bl*.7+.01,-bl*.7,sdBox(d-vec2(0.,-.50),vec2(.13,.022)))+smoothstep(bl*.7+.01,-bl*.7,sdBox(d-vec2(0.,.49),vec2(.12,.020)));c=mix(c,hue*.22,min(cap,1.)*.8);m=max(m,min(cap,1.));
 float st=smoothstep(.012+bl*.4,.0,abs(d.x))*step(d.y,-.48)*.45;float ts=smoothstep(.030+bl*.5,.0,abs(d.x+.01*sin(d.y*9.+t)))*smoothstep(1.05,.85,d.y)*step(.48,d.y)*.75;c=mix(c,hue*.55,step(m,.01)*step(.01,st+ts));return vec4(c,max(m,max(st,ts)));}
void main(){vec2 u=U();float asp=R.x/R.y,w=clamp(asp/.46,.8,2.4);vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p),k=1.-ez((p-.45)/.4);
 vec3 c=soft(u,.05*(1.-e)+.0002);c=mix(c,c*mix(E,vec3(.4),.45)+E*.42,(1.-e)*.90);vec2 x=q+vec2(0.,e*e*1.25);x.x/=mix(1.,w,.75);
 vec3 h1=mix(A,vec3(.95,.34,.12),.40),h2_=mix(K,vec3(.98,.60,.22),.55),h3=vec3(.98,.74,.42);float g=0.;
 vec4 l;l=lan(x,vec2(.165,-.16),.085,.13,h3,1.);c=mix(c,l.rgb,l.a*.75*k);l=lan(x,vec2(-.075,-.335),.075,.15,h2_,2.);c=mix(c,l.rgb,l.a*.75*k);l=lan(x,vec2(.02,-.225),.10,.10,h1,5.);c=mix(c,l.rgb,l.a*.85*k);
 l=lan(x,vec2(-.150,-.185),.150,.045,h1,3.);c=mix(c,l.rgb,l.a*.95*k);l=lan(x,vec2(.135,-.345),.175,.030,V.y>.5?h3:h2_,4.);c=mix(c,l.rgb,l.a*.96*k);
 g=exp(-dot(x-vec2(-.15,-.185),x-vec2(-.15,-.185))*26.)+exp(-dot(x-vec2(.135,-.345),x-vec2(.135,-.345))*22.);c+=vec3(1.,.55,.24)*g*.15*k;put(c,1.);}`;

/** Sơn mài: mặt sơn mài bóng, dưới lớp sơn là vân mây mài lộ ra; chạm thì mài tới lớp ảnh nằm bên dưới */
const sonmai = `
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);vec2 w=vec2(fb(q*vec2(2.2,3.4)+V.w),fb(q*vec2(2.2,3.4)+4.+V.w));float lv=fb(q*vec2(1.7,3.8)+w*V.x);float b=lv*13.;float id=floor(b),f=fract(b);
 vec3 l2=mix(K,A,.55);vec3 c=mix(K*.80,mix(K,l2,.38),smoothstep(.24,.72,lv))*(.97+.06*h(vec2(id,V.w)));c*=1.-.07*smoothstep(.34,.0,f);c=mix(c,mix(l2,vec3(.90,.74,.48),.35),.34*smoothstep(.07,.0,abs(f-.04))*smoothstep(.3,.6,fb(q*4.+2.)));
 float gd=h(floor(gl_FragCoord.xy/D/1.3)+V.w);float sp=step(mix(.9965,.955,pow(smoothstep(.40,.72,fb(q*3.+9.)),2.)),gd);c=mix(c,vec3(.86,.70,.44)*(.7+.5*h(floor(gl_FragCoord.xy/D/1.3)+3.)),sp*.62);
 float l=ez((p*1.75-length((q-vec2(0.,-.04)))*.85+(lv-.5)*.9)/.38);vec3 im=ph(u);float band=exp(-pow((l-.5)/.24,2.));c=mix(c,im,l);c=mix(c,mix(l2,vec3(.90,.76,.52),.45),band*.40*step(.001,p));
 float hz=q.x*.55+q.y+.05*w.x;float gl=exp(-pow((hz-.62*sin(t*.22+.4)),2.)*18.)+.55*exp(-pow((hz-.62*sin(t*.22+.4)+.17),2.)*160.);c+=vec3(1.,.97,.93)*gl*.105*(1.-e);c+=.035*(1.-e)*smoothstep(.4,-.5,q.y);put(c,1.);}`;

/** Gấm: lụa dệt hoa cúc tròn chìm, sợi bóng sợi mờ đổi sáng theo nếp; chạm thì tấm gấm vén sang bên */
const gam = `
float mum(vec2 g){float r=length(g),a=atan(g.y,g.x);float m=smoothstep(.055,.045,r);for(int i=0;i<3;i++){float k=float(i);float N=8.+k*4.;float ri=.075+.095*k,ro=ri+.082;float x=cos(a*N+k*1.57);float top=ro-.030*(1.-sqrt(max(0.,.5+.5*x)));m=max(m,smoothstep(.006,-.006,max(ri-r,r-top))*smoothstep(-.985,-.80,x));}m=max(m,smoothstep(.007,.002,abs(r-.385)));m=max(m,smoothstep(.007,.002,abs(r-.415)));return m;}
float trien(vec2 g){g=abs(g);float d=max(g.x,g.y);float m=smoothstep(.012,.004,abs(d-.075))+smoothstep(.012,.004,abs(g.x+g.y-.055));return min(m,1.);}
float mot(vec2 q){q*=V.x;vec2 a=fract(q)-.5,b=fract(q+.5)-.5;if(V.y<.5)return max(mum(a),trien(b));if(V.y<1.5)return max(mum(a*1.55),mum(b*1.55));
 vec2 s=q*2.;float L=1e3;for(int i=0;i<2;i++){vec2 c=vec2(floor(s.x)+.5*0.,0.);}float r=length(fract(s)-.5);float r2=length(fract(s+.5)-.5);return max(smoothstep(.030,.012,abs(r-.5)),smoothstep(.030,.012,abs(r2-.5)))*.8+.8*smoothstep(.09,.07,min(r,r2));}
float H(vec2 q){q.x+=.10*sin(q.y*2.1+V.w)+.012*sin(t*.4+q.y*4.);return .5+.5*sin(q.x*13.+1.6*n(q*vec2(2.,1.1)+V.w)+t*.10);}
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);float sl=e*(asp+.45);float ed=-asp*.5-.12+sl*1.10+e*.10*sin(q.y*4.+1.)+.16*e*q.y;
 float sq=1.+e*1.6;vec2 x=vec2((q.x-asp*.5)*sq+asp*.5,q.y);float z=H(x),g=(H(x+vec2(.004,0.))-z)/.004;vec3 N=normalize(vec3(-g*.055*(1.+e),-.03,1.));vec3 Li=normalize(vec3(-.55,-.45,.70)),Hf=normalize(Li+vec3(0.,0.,1.));float d=max(dot(N,Li),0.),s1=pow(max(dot(N,Hf),0.),9.);
 float m=mot(x+vec2(.02*z,0.));float wv=sin((x.x+x.y*.35)*R.y/D*1.5)*.5+.5;vec3 b=K;vec3 gd=b*(.50+.62*d)+mix(b,vec3(1.),.35)*s1*.20;vec3 mt=mix(b,mix(A,vec3(1.),.30),V.z)*(.46+.60*d)+mix(b,vec3(1.),.55)*(s1*.52+.04);vec3 c=mix(gd,mt,m*(.72+.28*wv));c*=.975+.05*wv;
 c=mix(c,b*.86,.62*exp(-pow(length((u-vec2(.5,.455))*vec2(1.1,3.)),4.)*1.6)*(1.-e));c=mix(c,b*.84,.72*exp(-pow(length(vec2(q.x*5.,(u.y-.915)*15.)),2.))*(1.-e));
 float dx=q.x-ed;float al=smoothstep(0.,.005,dx);if(p<=0.)al=1.;c*=1.-.32*smoothstep(.06,0.,dx)*min(1.,e*6.);float sh=.34*exp(-max(-dx,0.)*15.)*min(1.,e*6.)*(1.-al);
 c+=(h(gl_FragCoord.xy)-.5)*.012;o=vec4(clamp(c,0.,1.)*al,max(al,sh));}`;

/** Nón lá: nhìn từ trong lòng nón ngược nắng, lá xếp xoè và vành tre đồng tâm; chạm thì nón nâng lên */
const nonla = `
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);vec2 ce=vec2(V.x*.12,-.15);vec2 d=(q-ce);float r=length(d)/(1.+e*2.6);float a=atan(d.y,d.x)+.02*sin(t*.25)+e*.35;
 float N=44.;float al_=a/(2.*PI)*N;float id=floor(al_),f=fract(al_);float k=h(vec2(mod(id,N),V.w));vec3 lf=mix(S,vec3(.95,.88,.70),V.y);
 float fold=.80+.22*f;float ov=smoothstep(.0,.05,f)*smoothstep(1.,.90,f);vec3 c=lf*fold*(.93+.12*k)*mix(.88,1.,ov);c*=.965+.07*n(vec2(al_*9.,r*5.+k*7.));c*=.985+.03*sin(al_*2.*PI*7.);
 float li=exp(-r*r*7.)*.26+.90+.03*sin(t*.5);c*=li;c=mix(c,vec3(1.,.985,.93),.50*exp(-r*r*60.));
 float P0=.0435;float ri=r/P0;float g=abs(fract(ri)-.5)*P0*(1.+e*2.6);float hoop=smoothstep(.0030,.0018,g);vec3 tre=mix(vec3(.66,.49,.28),A,.25);c=mix(c,c*.90,smoothstep(.0075,.003,abs(g-.002)));c=mix(c,tre*(.90+.35*smoothstep(.002,.0,abs(g-.0004))),hoop*step(.5,ri)*.72);
 float st=abs(f-.5)/N*2.*PI*r;float tick=smoothstep(.0016,.0006,abs(st))*smoothstep(.0062,.004,g);c=mix(c,vec3(1.,.98,.93),tick*.55*step(1.,ri));
 float glow=smoothstep(.40,.0,length(vec2(u.x-.5,max(.70-u.y,0.))*vec2(.70,2.2)));c=mix(c,lf*1.03,glow*.66*(1.-e));
 float R0=e*e*1.55;float rr=length(d);float ap=smoothstep(R0-.10*e,R0+.002,rr);c=mix(c,vec3(1.,.97,.88),(1.-ap)*.0);vec3 im=ph(u);c=mix(im+vec3(1.,.93,.76)*.30*(1.-ez((p-.5)/.5)),c,p<=0.?1.:ap);put(c,1.);}`;

/** Gạch thông gió: bức tường gạch bông gió, nắng và ảnh lọt qua từng ô hoa; chạm thì bước qua ô gạch */
const gachgio = `
float hole(vec2 g){vec2 a=abs(g);if(V.x<.5){float d=min(length(a-vec2(.21,0.))-.165,length(a-vec2(0.,.21))-.165);return d;}
 if(V.x<1.5){return max(.545-length(a-vec2(.5,.5)),max(a.x,a.y)-.42);}
 if(V.x<2.5){float r=length(g);float cr=min(a.x,a.y)-.035;return max(r-.385,-cr);}
 float dm=a.x+a.y;return min(max(dm-.40,.0-(min(a.x,a.y)-.030)),max(.47-dm+.03,max(a.x,a.y)-.42));}
void main(){vec2 u=U();float asp=R.x/R.y,w=min(asp,.62);vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);float sz=w/V.y;float n_=floor(V.y*.5)*0.;vec2 c0=vec2(mod(V.y,2.)<.5?sz*.5:0.,-.5+sz*2.5);vec2 tg=V.x<.5?vec2(sz*.21,0.):V.x>1.5?vec2(sz*.18,-sz*.18):vec2(0.);
 float z=pow(34.,e*e*.92+.08*e);vec2 x=(q-mix(c0+tg,vec2(0.),e))/z+c0+tg;vec2 g=(x-c0)/sz;vec2 id=floor(g+.5);vec2 f=g-id;float rows=floor(.575/sz+.5);float yb=-.5+rows*sz;bool br=x.y<yb;
 float pl=fb(x*11.)*.6+n(x*140.)*.4;vec3 cl=mix(mix(S,K,V.z),vec3(1.),.06)*(.93+.10*pl);vec3 c=mix(S,vec3(1.),.10)*(.95+.07*pl);float li=.0;
 if(br){float d=hole(f)*sz;vec2 off=vec2(.0052,.0075);float d2=hole(f-off/sz)*sz;vec3 im=ph(mix(u*vec2(1.,1.)*.92+.04,u,e));float gr=smoothstep(.03,.0,abs(max(abs(f.x),abs(f.y))-.5));c=cl*(1.-.13*gr);c*=1.+.07*smoothstep(.006,.0,d)*step(0.,d);
  if(d<0.){float lit=smoothstep(.0008,-.0012,d2);c=mix(cl*.60*(1.+.35*smoothstep(-.004,.0,d)),im*(1.-.25*smoothstep(-.010,.0,d2)*(1.-e)),lit);}}
 else{// nắng qua gạch in hoa xuống phần tường trơn phía dưới
  vec2 y=vec2(x.x+(x.y-yb)*.55+.004*sin(t*.3),(x.y-yb)*.86+.01);vec2 k=(y-c0)/sz;vec2 kf=k-floor(k+.5);float bl=.010+.10*(x.y-yb);float dl=hole(kf)*sz;float s=smoothstep(bl,-bl,dl)*smoothstep(.17,.0,x.y-yb);c*=mix(vec3(.945,.945,.955),vec3(1.05,1.03,.99),s);c*=1.-.16*smoothstep(.007,.0,x.y-yb);}
 c=mix(c,ph(u),smoothstep(.72,1.,p));put(c,1.);}`;

/** Trống đồng: các vòng hoa văn mặt trống dập nổi cùng màu nền, quay thật chậm; chạm thì vòng mở ra từ ngôi sao giữa */
const trongdong = `
float bd(float r,float a,float b){return smoothstep(.0012,-.0012,max(a-r,r-b));}
float ln(float r,float a){return smoothstep(.0020,.0006,abs(r-a));}
float Hh(vec2 d){float r=length(d),a=atan(d.y,d.x);float sp=t*.018,m=0.;float A0=a+sp;
 float sN=V.x;float sa=abs(mod(A0,2.*PI/sN)-PI/sN);float ray=(PI/sN-sa);float star=smoothstep(.0012,-.0012,ray*r-.0105*(1.-r/.088))*step(r,.088);m=max(m,max(star,smoothstep(.0255,.0235,r)));
 m=max(m,ln(r,.096));m=max(m,ln(r,.102));
 float N=54.;float f=fract((a-sp)/(2.*PI)*N)-.5;m=max(m,smoothstep(.0009,-.0006,length(vec2(f/N*2.*PI*.112,r-.112))-.0038));m=max(m,ln(r,.122));
 f=abs(fract((a+sp*.6)/(2.*PI)*42.)-.5)*2.;m=max(m,smoothstep(.0010,-.0010,abs(r-.136+.018*(f-.5))-.0013)*bd(r,.123,.150));m=max(m,ln(r,.150));m=max(m,ln(r,.156));
 // chim lạc giản lược: thân hình lá, cánh vút, bay ngược chiều kim đồng hồ
 float NB=V.y;float bf=(fract((a-sp*1.4)/(2.*PI)*NB)-.5)/NB*2.*PI*.196;vec2 b=vec2(bf,r-.194);float body=abs(b.y+.0025*sin(b.x*60.))-.0052*smoothstep(.043,.0,abs(b.x+.004))*1.1;float beak=max(abs(b.y+.001)-.0011,abs(b.x-.043)-.013);vec2 wg=rot(b-vec2(-.006,.010),.85);float wing=max(abs(wg.y)-.0052*(1.-abs(wg.x)/.030),abs(wg.x)-.028);vec2 tl=rot(b-vec2(-.036,-.003),-.10);float tail=max(abs(tl.y)-.0050*smoothstep(.022,-.020,tl.x),abs(tl.x)-.020);
 float bird=min(min(body,beak),min(wing,tail));m=max(m,smoothstep(.0011,-.0009,bird));
 m=max(m,ln(r,.230));m=max(m,ln(r,.236));f=fract((a+sp*.8)/(2.*PI)*72.)-.5;m=max(m,smoothstep(.0009,-.0006,abs(length(vec2(f/72.*2.*PI*.247,r-.247))-.0056)-.0008));m=max(m,smoothstep(.0007,-.0006,length(vec2(f/72.*2.*PI*.247,r-.247))-.0014));m=max(m,ln(r,.258));
 f=abs(fract((a-sp*.5)/(2.*PI)*120.)-.5)*2.;m=max(m,smoothstep(.55,.35,f)*bd(r,.262,.276));m=max(m,ln(r,.281));f=abs(fract((a+sp*.4)/(2.*PI)*90.)-.5)*2.;m=max(m,smoothstep(.0010,-.0010,abs(r-.293+.015*(f-.5))-.0011)*bd(r,.283,.304));m=max(m,ln(r,.305));m=max(m,ln(r,.311));return m;}
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);float k=min(asp/.462,1.12)*V.z;vec2 ce=vec2(0.,-.145);vec2 d=(q-ce)/k;float r=length(d);float rr=r/(1.+e*2.2);d*=rr/max(r,1e-4);float ep=1.1*D/R.y/k;
 float m=Hh(d),mx=Hh(d+vec2(ep,ep)*.9);float rl=mx-m;vec3 b=K*(.96+.07*fb(q*5.+V.w)+.02*n(q*300.));vec2 L=vec2(cos(t*.12),sin(t*.12));float sw=.55+.45*dot(normalize(d+1e-4),normalize(vec2(-.6,-.8)));
 vec3 c=mix(b,mix(b,mix(A,vec3(1.,.93,.80),.35),.46),m*(.42+.58*sw));c*=1.+clamp(rl,-1.,1.)*.20;c+=b*.10*exp(-dot(q-vec2(-.1,-.35),q-vec2(-.1,-.35))*5.);
 float R0=e*1.25;float dst=length(q-ce*(1.-e*.5));float al=p<=0.?1.:smoothstep(R0-.045,R0+.002,dst);c+=mix(A,vec3(1.,.9,.7),.4)*.22*exp(-pow((dst-R0)/.03,2.))*step(.001,p);put(c,al);}`;

/** Bóng cau: bóng tàu cau đung đưa trên tường quét vôi trong nắng; chạm thì nắng bừng lên thành tấm ảnh */
const bongcau = `
float frond(vec2 q,vec2 o1,float an,float L,float cv,float bl,float sd){an+=.030*sin(t*.55+sd)+.012*sin(t*1.25+sd*2.);vec2 d=rot(q-o1,-an);float s=d.x/L;d.y-=cv*s*s*L;if(s<-.05||s>1.12)return 0.;
 float st=smoothstep(.0045+bl*.5,.0,abs(d.y))*step(s,1.);float sg=sign(d.y);float y=abs(d.y);float W0=L*.36*pow(max(0.,sin(PI*clamp(s*.92+.10,0.,1.))),.6);float sl=s-y/L*1.05-.012*sin(y*30.);float N=V.y;float f=(fract(sl*N+sg*.21)-.5)/N*L;float k=h(vec2(floor(sl*N+sg*.21),sd+sg));float ln_=W0*(.80+.3*k);float wd=.0075*(L/.6)*(1.-pow(clamp(y/ln_,0.,1.),2.5));float m=smoothstep(wd+bl*(.4+y*2.),wd-bl*(.4+y*2.),abs(f))*smoothstep(ln_+.01,ln_-.03,y)*step(0.,sl);return max(st,m);}
void main(){vec2 u=U();float asp=R.x/R.y,w=max(asp,.46);vec2 q=(u-.5)*vec2(asp,1.);float e=ez(p);float pl=fb(q*6.+V.w)*.6+fb(q*31.)*.4;float tro=fb(rot(q,.3)*vec2(26.,3.)+V.w);vec3 wall=S*(.925+.10*pl+.045*tro);
 float s=0.;float mv=e*.35;if(V.x<.5){s=1.-(1.-frond(q,vec2(w*.5+.12+mv,-.60),2.45,.78,.28,.006,1.))*(1.-.75*frond(q,vec2(w*.5+.16+mv,-.33),2.85,.66,-.26,.012,2.))*(1.-.75*frond(q,vec2(-w*.5-.14-mv,.62),-.80,.60,.22,.010,3.));}
 else if(V.x<1.5){s=1.-(1.-frond(q,vec2(-w*.5-.10-mv,-.58),.72,.80,-.26,.006,1.))*(1.-.75*frond(q,vec2(-w*.5-.16-mv,-.30),.25,.62,.28,.012,2.))*(1.-.75*frond(q,vec2(w*.5+.12+mv,.64),-2.32,.60,-.22,.010,3.));}
 else{s=1.-(1.-frond(q,vec2(w*.10,-.60-mv),2.25,.60,.30,.007,1.))*(1.-frond(q,vec2(-w*.02,-.61-mv),1.0,.62,-.30,.007,2.))*(1.-.75*frond(q,vec2(w*.5+.16+mv,.60),-2.5,.58,-.2,.011,3.));}
 float sun=smoothstep(-.10,.10,sin((q.x*.55+q.y)*2.2+V.z+.06*sin(t*.2))+.55);float sh=1.-(1.-s*.86)*sun;vec3 c=wall*mix(vec3(1.055,1.04,1.005),vec3(.775,.775,.815),sh*(1.-e*.8));
 float l=ez((p*1.8-length(q-vec2(.1,-.25))*.7)/.75);c+=vec3(1.,.95,.84)*.15*sin(PI*clamp(p*1.1,0.,1.));c=mix(c,ph(u),ez((p-.30)/.55));put(c,1.);}`;

/** Gạch bông: nền gạch xi măng hoa văn nhà xưa, viền hoa quanh ô giữa trơn; chạm thì từng viên lật theo sóng để lộ thiệp */
const gachbong = `
vec3 tile(vec2 f,vec2 id,bool plain){vec3 a=mix(S,vec3(1.),.22),b=K,c=mix(A,S,.18),d=mix(K,S,.62);if(plain){float ch=mod(id.x+id.y,2.);float q4=length(abs(f)-.5);vec3 r=mix(a,mix(a,d,.13),ch);r=mix(r,mix(d,a,.35),smoothstep(.012,.0,abs(q4-.13)));return mix(r,mix(c,a,.45),smoothstep(.012,-.004,q4-.085));}
 float r=length(f),an=atan(f.y,f.x);vec2 g=abs(f);float cr=length(g-.5);vec3 o_=a;
 if(V.x<.5){o_=mix(o_,b,smoothstep(.01,-.01,abs(cr-.40)-.055));o_=mix(o_,d,smoothstep(.01,-.01,cr-.27));o_=mix(o_,a,smoothstep(.01,-.01,cr-.13));float pt=.27*pow(abs(cos(an*2.)),.7);o_=mix(o_,c,smoothstep(.01,-.01,r-pt));o_=mix(o_,a,smoothstep(.01,-.01,r-.055));}
 else if(V.x<1.5){float dm=g.x+g.y;o_=mix(o_,b,smoothstep(.01,-.01,.5-dm));o_=mix(o_,a,smoothstep(.01,-.01,cr-.19));o_=mix(o_,c,smoothstep(.01,-.01,cr-.11));o_=mix(o_,d,smoothstep(.01,-.01,abs(dm-.36)-.03));float pt=.24*(.55+.45*cos(an*8.));o_=mix(o_,b,smoothstep(.01,-.01,r-pt));o_=mix(o_,c,smoothstep(.01,-.01,r-.07));}
 else if(V.x<2.5){float l1=length(g-vec2(.5,0.)),l2=length(g-vec2(0.,.5));float le=max(l1,l2)-.5;vec2 k=g-.5;float leaf=max(length(f-vec2(.5,-.5))-.93,length(f-vec2(-.5,.5))-.93);leaf=max(length(g-vec2(.5,0.))-.36,0.)*0.+min(max(length(g-vec2(.36,0.))-.36,length(g-vec2(0.,.36))-.36),1.);o_=mix(o_,d,1.);o_=mix(o_,b,smoothstep(.01,-.01,leaf));o_=mix(o_,a,smoothstep(.01,-.01,abs(leaf+.05)-.012));o_=mix(o_,a,smoothstep(.01,-.01,cr-.17));o_=mix(o_,c,smoothstep(.01,-.01,cr-.105));}
 else{float s=max(g.x,g.y);float st=max(s,(g.x+g.y)*.7071);o_=mix(o_,b,1.);float s8=min(max(g.x,g.y),(g.x+g.y)*.7071);o_=mix(o_,a,smoothstep(.01,-.01,s8-.36));o_=mix(o_,c,smoothstep(.01,-.01,s8-.25));o_=mix(o_,a,smoothstep(.01,-.01,s8-.15));o_=mix(o_,b,smoothstep(.01,-.01,r-.07));o_=mix(o_,d,smoothstep(.01,-.01,cr-.13));}
 return o_;}
void main(){vec2 u=U();float asp=R.x/R.y;vec2 q=(u-.5)*vec2(asp,1.);float nx=max(4.,floor(asp/.46*V.y+.5));float s=asp/nx;float ny=ceil(1./s);vec2 g=vec2((q.x+asp*.5)/s,(q.y)/s+ny*.5);vec2 id=floor(g),f=fract(g)-.5;
 float bx=min(id.x,nx-1.-id.x),by=min(id.y,ny-3.-id.y);bool blank=id.y>=ny-2.;bool plain=bx>=1.&&by>=V.z;float dl=length((id+.5-vec2(nx,ny)*.5)*s)*.75;float l=ez((p*1.75-dl)/.62);float cs=cos(l*PI*.5);float ax=mod(id.x+id.y,2.);vec2 k=f;if(ax<.5)k.x/=max(cs,.001);else k.y/=max(cs,.001);
 float in_=step(max(abs(k.x),abs(k.y)),.5)*step(l,.985);vec3 c=blank?mix(S,vec3(1.),.22):tile(k,id,plain);float jd=.5-max(abs(k.x),abs(k.y));c*=.955+.07*fb(q*9.+h(id)*4.)+.03*h(id+V.w);c=mix(c,c*.80,smoothstep(.013,.003,jd)*.55);c*=1.-.35*l;
 float gl=exp(-pow(q.x*.7+q.y-.55*sin(t*.2),2.)*7.);c+=.050*gl*(1.-l);if(p<=0.)in_=1.;c+=(h(gl_FragCoord.xy)-.5)*.010;o=vec4(clamp(c,0.,1.)*in_,max(in_,.10*(1.-l)*step(.001,p)));}`;

export const SCENES: Record<SceneKind, string> = {
  cuachop, manhtre, giaydo, songhy, denlong, sonmai, gam, nonla, gachgio, trongdong, bongcau, gachbong,
  lattrang, cuonphim, quatgiay, bokeh, saodem, sactroi, ovom, satin, chudap, anhly, chamin, tohong, phacchi,
};
