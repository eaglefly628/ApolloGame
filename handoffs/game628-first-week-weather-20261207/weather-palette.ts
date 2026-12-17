export const regimes = {
  clear:   {label:'晴朗',     base:'weather.clear', wind:0,    cloud:0,   fog:170, rain:1,    pulse:0},
  cloudy:  {label:'阴天',     base:'weather.clear', wind:.08,  cloud:.46, fog:122, rain:1,    pulse:0},
  wind:    {label:'季风阵风', base:'weather.clear', wind:.72,  cloud:.22, fog:130, rain:1,    pulse:0},
  humid:   {label:'回南潮湿', base:'weather.fog',   wind:.08,  cloud:.58, fog:62,  rain:1,    pulse:0},
  rain:    {label:'小雨',     base:'weather.rain',  wind:.16,  cloud:.54, fog:112, rain:1,    pulse:0},
  shower:  {label:'雷阵雨',   base:'weather.rain',  wind:.36,  cloud:.66, fog:88,  rain:1.12, pulse:.38},
  storm:   {label:'暴风雨',   base:'weather.rain',  wind:.72,  cloud:.89, fog:53,  rain:1.5,  pulse:.55},
  typhoon: {label:'台风风雨', base:'weather.rain',  wind:1,    cloud:.98, fog:42,  rain:1.85, pulse:.26},
  snow:    {label:'飘雪',     base:'weather.snow',  wind:.12,  cloud:.62, fog:78,  rain:1,    pulse:0},
} as const;
export type Regime = keyof typeof regimes;
const clamp = (x:number) => Math.min(1,Math.max(0,x));
const mix = (a:number,b:number,t:number) => a + (b-a)*t;
const color = (a:number,b:number,t:number) => [16,8,0].reduce((v,k)=>v | (Math.round(mix((a>>k)&255,(b>>k)&255,t))<<k),0);
const smooth = (x:number) => {const t=clamp(x);return t*t*(3-2*t);};
export const wrapMinutes = (minutes:number) => (minutes%1440+1440)%1440;

export function daylight(minutes:number, cloud:number) {
  const orbit=(wrapMinutes(minutes)-360)*Math.PI/720;
  const height=Math.sin(orbit);
  const day=smooth((height+.12)/.41);
  const twilight=(1-smooth(Math.abs(height)/.45))*(1-smooth((-height-.05)/.24));
  const night=1-smooth((height+.28)/.24);
  return {
    orbit,height,day,night,twilight,
    top:color(color(0x091631,0x438cce,day),color(0x15202f,0x647887,day),cloud*.81),
    horizon:color(color(color(0x1d324d,0xb5d6ec,day),0xf0a678,twilight*.82),0x798898,cloud*.76),
    direct:mix(.11,3.12,day)*(1-cloud*.76),
    fill:mix(.32,.95,day)*(1-cloud*.27),
    stars:night*(1-cloud)**2,
    sun:smooth((height+.022)/.09)*(1-cloud)**2,
    moon:smooth((-height+.01)/.16)*(1-cloud)**2,
  };
}
