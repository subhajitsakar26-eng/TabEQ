/**
 * TabEQ — Exact 18-Band foobar2000 / Winamp Equalizer Presets
 * Generated directly from EQ-Presets-master (107 presets)
 * Bands: 55, 77, 110, 156, 220, 311, 440, 622, 880, 1.2k, 1.8k, 2.5k, 3.5k, 5k, 7k, 10k, 14k, 20k Hz
 */

export const EQ_BANDS = [
  { freq: 55, label: '55', fullLabel: '55 Hz', type: 'lowshelf', major: true },
  { freq: 77, label: '77', fullLabel: '77 Hz', type: 'peaking', major: false },
  { freq: 110, label: '110', fullLabel: '110 Hz', type: 'peaking', major: false },
  { freq: 156, label: '156', fullLabel: '156 Hz', type: 'peaking', major: false },
  { freq: 220, label: '220', fullLabel: '220 Hz', type: 'peaking', major: true },
  { freq: 311, label: '311', fullLabel: '311 Hz', type: 'peaking', major: false },
  { freq: 440, label: '440', fullLabel: '440 Hz', type: 'peaking', major: false },
  { freq: 622, label: '622', fullLabel: '622 Hz', type: 'peaking', major: false },
  { freq: 880, label: '880', fullLabel: '880 Hz', type: 'peaking', major: true },
  { freq: 1200, label: '1.2K', fullLabel: '1.2 kHz', type: 'peaking', major: false },
  { freq: 1800, label: '1.8K', fullLabel: '1.8 kHz', type: 'peaking', major: false },
  { freq: 2500, label: '2.5K', fullLabel: '2.5 kHz', type: 'peaking', major: false },
  { freq: 3500, label: '3.5K', fullLabel: '3.5 kHz', type: 'peaking', major: true },
  { freq: 5000, label: '5K', fullLabel: '5 kHz', type: 'peaking', major: false },
  { freq: 7000, label: '7K', fullLabel: '7 kHz', type: 'peaking', major: false },
  { freq: 10000, label: '10K', fullLabel: '10 kHz', type: 'peaking', major: false },
  { freq: 14000, label: '14K', fullLabel: '14 kHz', type: 'peaking', major: true },
  { freq: 20000, label: '20K', fullLabel: '20 kHz', type: 'highshelf', major: false }
];

const F10=[32,64,125,250,500,1000,2000,4000,8000,16000];
export const SOUNDS=[
['flat','Flat','0 0 0 0 0 0 0 0 0 0'],
['signature','Signature','3 2.5 1 -0.5 -0.5 0 1 2 2 2'],
['acoustic','Acoustic','5 5 4 1 2 2 3.5 4 3.5 2'],
['bass','Bass boost','5.5 4.25 3.5 2.5 1.25 0 0 0 0 0'],
['classical','Classical','4.75 3.75 3 2.5 -1.5 -1.5 0 2.25 3.25 3.75'],
['dance','Dance','3.6 6.5 5 0 2 3.5 5 4.5 3.5 0'],
['electronic','Electronic','4.25 3.8 1.2 0 -2.15 2.25 0.85 1.25 3.95 4.8'],
['hiphop','Hip-hop','5 4.25 1.5 3 -1 -1 1.5 -0.5 2 3'],
['jazz','Jazz','4 3 1.5 2.25 -1.5 -1.5 0 1.5 3 3.75'],
['pop','Pop','-1.5 -1 0 2 4 4 2 0 -1 -1.5'],
['rnb','R&B','2.6 7 5.6 1.3 -2.2 -1.5 2.3 2.65 3 3.75'],
['rock','Rock','5 4 3 1.5 -0.5 -1 0.5 2.5 3.5 4.5'],
['vocal','Vocal','-1.5 -3 -3 1.5 3.75 3.75 3 1.5 0 -1.5'],
['podcast','Speech','-3.5 -0.5 0 0.7 3.5 4.6 4.8 4.25 2.5 0']];
export const DEVICES=[
['headphones','Headphones','1 1 0 -1 -0.5 0 0 0.5 -0.5 0'],
['iem','In-ear','1 0.5 -0.5 -1 0 0 0.5 0 -1.5 0'],
['tws','TWS buds','0.5 0 -1.5 -1.5 0 0.5 1 0 -0.5 1'],
['neckband','Neckband','1 0 -2 -2 0 1 1.5 0.5 0 1'],
['speaker','Speakers','1 1 0 -1 -0.5 0 0.5 0.5 0.5 0.5'],
['theater','Home theater','3 2 0.5 -1 -1 0.5 1 0.5 0 -0.5'],
['laptop','Laptop','-8 -3 2.5 2 -1 0 1 1 0 0.5'],
['phone','Phone','-10 -6 1 2.5 0.5 0 0 -1 -1 0']];
const nums=s=>s.split(' ').map(Number);
export function buildGains(sound,device){
  const s=nums(SOUNDS.find(x=>x[0]===sound)[2]), d=nums(DEVICES.find(x=>x[0]===device)[2]);
  const v=F10.map((_,i)=>sound==='flat'?0:s[i]*0.8+d[i]);
  return EQ_BANDS.map(({freq})=>{
    let i=0; while(i<8&&freq>F10[i+1]) i++;
    const t=Math.max(0,Math.min(1,Math.log(freq/F10[i])/Math.log(F10[i+1]/F10[i])));
    return Math.round(Math.max(-12,Math.min(12,v[i]+(v[i+1]-v[i])*t))*2)/2;
  });
}
export const ALL_PRESETS=[{id:'flat',name:'Flat',category:'tone',gains:buildGains('flat','headphones')},
  ...DEVICES.flatMap(([d,dn])=>SOUNDS.slice(1).map(([s,sn])=>({id:`${d}:${s}`,name:`${sn} (${dn})`,category:d,gains:buildGains(s,d)})))];

export const DEFAULT_TAB_STATE = {
  volume: 100,
  muted: false,
  eqEnabled: true,
  presetId: 'flat',
  gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
};

export const ACCENT_COLORS = [
  { id: 'blue', name: 'Apple Blue', hex: '#0a84ff', glow: 'rgba(10, 132, 255, 0.28)' },
  { id: 'indigo', name: 'Indigo', hex: '#5e5ce6', glow: 'rgba(94, 92, 230, 0.28)' },
  { id: 'teal', name: 'Teal', hex: '#64d2ff', glow: 'rgba(100, 210, 255, 0.28)' },
  { id: 'mint', name: 'Mint', hex: '#30d158', glow: 'rgba(48, 209, 88, 0.28)' },
  { id: 'orange', name: 'Amber', hex: '#ff9f0a', glow: 'rgba(255, 159, 10, 0.28)' },
  { id: 'pink', name: 'Rose', hex: '#ff375f', glow: 'rgba(255, 55, 95, 0.28)' }
];

export function getPresetById(id) {
  return ALL_PRESETS.find((p) => p.id === id) || null;
}
