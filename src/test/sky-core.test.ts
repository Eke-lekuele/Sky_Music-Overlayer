import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const sandbox: any = {};
runInNewContext(readFileSync('public/sky/core.js', 'utf8'), sandbox);
const core = sandbox.SkyCore;

describe('Sky overlay rules', () => {
  it('removes alternate QWERTY and migrates saved layouts', () => {
    expect(Object.keys(core.LAYOUTS).sort()).toEqual(['kb1', 'kbP', 'xbox', 'xbox2', 'xboxP']);
    expect(core.settings({ layout: 'kb2' }).layout).toBe('xbox');
  });
  it('keeps individual key offsets separate for each layout', () => {
    const s = core.settings({ version:3, offsets: { xbox: { 3: { x: 5, y: -2 } } } });
    const a = core.position(3, s, 1920, 1080);
    const b = core.position(3, core.settings(), 1920, 1080);
    expect(a.x - b.x).toBeCloseTo(96);
    expect(a.y - b.y).toBeCloseTo(-21.6);
    s.layout = 'kb1';
    expect(core.position(3, s, 1920, 1080).x).toBe(core.position(3, core.settings({layout:'kb1'}), 1920, 1080).x);
  });
  it('seeks forward and backward within the song', () => {
    expect(core.seek(8000, 10000)).toBe(8000);
    expect(core.seek(2000, 10000)).toBe(2000);
    expect(core.seek(-20, 10000)).toBe(0);
    expect(core.seek(12000, 10000)).toBe(10000);
  });
  it('maps 15 Sky notes to piano pitches', () => {
    expect(core.midi(0)).toBe(60);
    expect(core.midi(7)).toBe(72);
    expect(core.midi(14)).toBe(84);
  });
  it('imports JSON chords and TXT timing', () => {
    const s = core.parseSong('[{"name":"Chords","songNotes":[{"time":0,"key":"1Key0"},{"time":500,"key":"Key4"}]}]', 'test');
    expect(s.notes.length).toBe(2);
    expect(s.notes[0].k).toBe(0);
    expect(core.parseSong('bpm=120\nKey0 Key4\n.\nKey7', 'test').notes[2].t).toBe(1000);
  });
  it('allows silent guidance and independent visibility', () => {
    const s = core.settings({ visible: true, sound: false });
    expect(s.visible).toBe(true);
    expect(s.sound).toBe(false);
    expect(core.settings({ visible: false, sound: true }).sound).toBe(true);
  });
  it('matches the reference screenshot centers and dimensions', () => {
    const s=core.settings();
    const first=core.position(0,s,1366,768);
    const scale=768/1080;
    expect(first.x+first.size/2).toBeCloseTo(683+(766-960)*scale);
    expect(first.y+first.height/2).toBeCloseTo(384+(850-540)*scale);
    expect(first.size).toBeCloseTo(122*scale);
    s.layout='xbox2';
    const second=core.position(14,s,1366,768);
    expect(second.x+second.size/2).toBeCloseTo(683+(1126-960)*scale);
    expect(second.y+second.height/2).toBeCloseTo(384+(872-540)*scale);
    s.layout='kb1';
    expect(core.position(0,s,1366,768).size).toBeCloseTo(96*scale);
  });
  it('remembers whether the overlay was left on or off', () => {
    expect(core.startup({version:4,visible:true}).visible).toBe(true);
    expect(core.startup({version:4,visible:false}).visible).toBe(false);
    expect(core.startup({}).visible).toBe(false);
  });
  it('uses the complete user-supplied Xbox mapping', () => {
    expect(core.LAYOUTS.xbox).toEqual(['LT','RT','dD','A','dL','X','dU','Y','dR','B','LB','RB','LL','RL','LR']);
  });
  it('plays two C-major octaves plus the final C', () => {
    expect(Array.from({length:15},(_,i)=>core.midi(i))).toEqual([60,62,64,65,67,69,71,72,74,76,77,79,81,83,84]);
  });
  it('expands the contour from inside to the edge at hit time', () => {
    expect(core.ringScale(1200,1200)).toBe(.34);
    expect(core.ringScale(600,1200)).toBeCloseTo(.69);
    expect(core.ringScale(0,1200)).toBe(1.04);
  });
  it('groups nearby notes and alternates successive chord colors', () => {
    const groups=core.groups([{t:0,k:0},{t:20,k:4},{t:500,k:7},{t:1000,k:1},{t:1040,k:5},{t:1041,k:9}],40,3);
    expect(groups.map((g:any)=>({t:g.t,keys:g.keys,color:g.color}))).toEqual([{t:0,keys:[0,4],color:0},{t:500,keys:[7],color:-1},{t:1000,keys:[1,5],color:1},{t:1041,keys:[9],color:-1}]);
    expect(core.DEFAULTS.singleColor).toBe('#ffffff');
  });
  it('persists English and Spanish choices and points to offline piano files', () => {
    expect(core.settings({lang:'en'}).lang).toBe('en');
    expect(core.settings({lang:'es'}).lang).toBe('es');
    expect(core.sample(14)).toBe('sounds/piano/14.mp3');
  });
});
describe('Instruments, input and timing', () => {
  it('automatically selects keyboard then Xbox layout 1 from musical inputs', () => {
    const s = core.settings({layout:'auto'});
    expect(core.activeLayout(s)).toBe('xbox');
    s.autoLayout = core.automaticInputLayout(s,{code:'KeyY'});
    expect(core.activeLayout(s)).toBe('kb1');
    s.autoLayout = core.automaticInputLayout(s,{button:'LT'});
    expect(core.activeLayout(s)).toBe('xbox');
    expect(core.inputIndex(s,{button:'LT'})).toBe(0);
  });
  it('ignores shortcuts, unrelated inputs and layout switching during editing', () => {
    const s = core.settings({layout:'auto',autoLayout:'kb1'});
    expect(core.automaticInputLayout(s,{code:'F8'})).toBe('kb1');
    expect(core.automaticInputLayout(s,{button:'Start'})).toBe('kb1');
    expect(core.automaticInputLayout(s,{button:'LT'},true)).toBe('kb1');
    expect(core.automaticInputLayout(core.settings({layout:'xbox2'}),{code:'KeyY'})).toBe('xbox2');
  });
  it('automatically uses the existing percussion layouts and rejects unplayable notes', () => {
    const s = core.settings({layout:'auto',instrument:'drum'});
    s.autoLayout = core.automaticInputLayout(s,{code:'KeyK'});
    expect(core.activeLayout(s)).toBe('kbP');
    expect(core.automaticInputLayout(s,{button:'B'})).toBe('kb1');
    s.autoLayout = core.automaticInputLayout(s,{button:'RT'});
    expect(core.activeLayout(s)).toBe('xboxP');
    expect(core.inputIndex(s,{button:'RT'})).toBe(7);
    expect(core.automaticInputLayout(s,{code:'KeyL'})).toBe('xbox');
  });
  it('retains automatic selection and original geometry with independent offsets on restart', () => {
    const s = core.startup({version:4,layout:'auto',autoLayout:'kb1',visible:true,
      offsets:{kb1:{0:{x:5,y:2}},xbox:{0:{x:-3,y:1}}}});
    expect(s.layout).toBe('auto');
    expect(core.activeLayout(s)).toBe('kb1');
    expect(s.visible).toBe(false);
    expect(core.position(0,s,1920,1080)).toEqual(core.position(0,{...s,layout:'kb1'},1920,1080));
    s.autoLayout = core.automaticInputLayout(s,{button:'LT'});
    expect(core.position(0,s,1920,1080)).toEqual(core.position(0,{...s,layout:'xbox'},1920,1080));
    expect(s.offsets.kb1[0]).toEqual({x:5,y:2});
    expect(core.settings({layout:'auto',autoLayout:'invalid'}).autoLayout).toBe('xbox');
  });
  it('shrinks percussion to the 8-note in-game grids for keyboard and Xbox', () => {
    expect(core.activeLayout(core.settings({instrument:'drum',layout:'kb1'}))).toBe('kbP');
    expect(core.activeLayout(core.settings({instrument:'handpan',layout:'xbox2'}))).toBe('xboxP');
    expect(Array.from(core.LAYOUTS.kbP)).toEqual(['Y','U','I','O','P','H','J','K']);
    expect(Array.from(core.LAYOUTS.xboxP)).toEqual(['dU','Y','dL','X','dD','A','LT','RT']);
    expect(Array.from(core.PRESETS.xboxP.shapes)).toEqual(['both','diamond','circle','diamond','circle','circle','diamond','both']);
    expect(core.activeLayout(core.settings({instrument:'flute',layout:'kb1'}))).toBe('kb1');
  });
  it('plays the same note from the keyboard key and the controller button shown on screen', () => {
    const drum = core.settings({instrument:'drum'});
    expect(core.inputIndex(drum,{button:'dU'})).toBe(0);
    expect(core.inputIndex(drum,{code:'KeyY'})).toBe(0);
    expect(core.inputIndex(drum,{button:'RT'})).toBe(7);
    expect(core.inputIndex(drum,{code:'KeyK'})).toBe(7);
    expect(core.inputIndex(drum,{code:'KeyL'})).toBe(-1);
    expect(core.inputIndex(drum,{button:'B'})).toBe(-1);
    const piano = core.settings({layout:'xbox'});
    expect(core.inputIndex(piano,{button:'LT'})).toBe(0);
    expect(core.inputIndex(piano,{button:'Y'})).toBe(7);
    expect(core.inputIndex(piano,{code:'Slash'})).toBe(14);
    expect(core.inputIndex(core.settings({layout:'kb1'}),{button:'LT'})).toBe(0);
  });
  it('ignores sheet notes a percussion instrument cannot play', () => {
    expect(core.playable([{t:0,k:3},{t:1,k:9}],8).map((n:any)=>n.k)).toEqual([3]);
  });
  it('points each instrument to its offline sample bank', () => {
    expect(core.sample(7,'drum')).toBe('sounds/drum/7.mp3');
    expect(core.sample(14,'flute')).toBe('sounds/flute/14.mp3');
    expect(core.INSTRUMENTS.filter((i:any)=>i.count===8).map((i:any)=>i.id)).toEqual(['drum','handpan','bells','smallbell']);
  });
  it.each(['bells','smallbell'])('matches recorded bell pad order for %s without moving keys', (instrument) => {
    const xbox = core.settings({instrument,layout:'xbox'});
    const keyboard = core.settings({instrument,layout:'kb1'});
    expect(core.pitches(xbox)).toEqual([0,1,2,3,4,5,6,7]);
    expect(core.pitches(core.settings({instrument,layout:'xbox2'}))).toEqual([0,1,2,3,4,5,6,7]);
    expect(core.pitches(keyboard)).toEqual([0,1,2,3,4,5,6,7]);
    expect(core.pitches(xbox)[core.inputIndex(xbox,{button:'Y'})]).toBe(1);
    expect(core.pitches(keyboard)[core.inputIndex(keyboard,{code:'KeyY'})]).toBe(0);
    expect(core.position(0,xbox,1920,1080)).toEqual(core.position(0,core.settings({instrument:'drum'}),1920,1080));
  });
  it('keeps user pitch overrides and unknown percussion mappings unchanged', () => {
    expect(core.pitches(core.settings({version:4,instrument:'bells',pitches:{xboxP:[7,6,5,4,3,2,1,0]}}))).toEqual([7,6,5,4,3,2,1,0]);
    expect(core.pitches(core.settings({instrument:'drum'}))).toEqual([0,1,2,3,4,5,6,7]);
    expect(core.pitches(core.settings({instrument:'handpan'}))).toEqual([0,1,2,3,4,5,6,7]);
  });
  it('never fires notes that are already in the past after a background pause', () => {
    const g = core.groups([{t:0,k:0},{t:1000,k:1},{t:5000,k:2}]);
    expect(core.due(g,-1,5000,5200).map((x:any)=>x.t)).toEqual([5000]);
  });
  it('starts with a 2 second countdown, configurable up to 10', () => {
    expect(core.settings().countdown).toBe(2);
    expect(core.settings({version:4,countdown:25}).countdown).toBe(10);
    expect(core.countdownLeft(10000, 7500)).toBe(3);
    expect(core.countdownLeft(10000, 10000)).toBe(0);
  });
  it('draws guide curves that bend instead of going straight', () => {
    const q = core.curve([0,0],[100,0]);
    expect(Math.abs(core.pointAt(q,.5)[1])).toBeGreaterThan(5);
    expect(core.pointAt(q,1)).toEqual([100,0]);
  });
});
