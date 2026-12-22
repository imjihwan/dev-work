// In-memory editor and prompt tests. No browser, server, image or video access.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'../simple_ui/index.html'),'utf8');
const source=html.match(/<script>([\s\S]*)<\/script>/)[1];
const section=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
class Element{
 constructor(){this.children=[];this.parts={};this.value='';this.hidden=false;this.style={};this._html='';}
 set innerHTML(value){this._html=value;if(!value)this.children=[];
 const time=value.match(/placeholder="초" value="([^"]*)"/);if(time)this.querySelector("input").value=time[1];}
 get innerHTML(){return this._html;}
 querySelector(key){return this.parts[key]??=(new Element());}
 appendChild(item){this.children.push(item);item.parent=this;}
 remove(){this.parent.children=this.parent.children.filter(x=>x!==this);}
}
const elements=new Map(),$=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
let updates=0;
const ctx=vm.createContext({$,document:{createElement:()=>new Element()},Number,Math,Array,Object,JSON,String,Set,Map,
 FIELDS:['subject','summary','style','keep','sound','music','duration'],S:{},images:[],manualFinal:false,
 updatePromptFromFields:()=>updates++,sendMode:()=> 'REF2VA',isRef:()=>true});
vm.runInContext(section('// Canonical rows remain','const ts ='),ctx);
vm.runInContext(section('function captureSettings()','function rememberManualPromptInputs()'),ctx);
vm.runInContext(section('function apply(s){','let lastDur ='),ctx);
const run=code=>vm.runInContext(code,ctx),plain=value=>JSON.parse(JSON.stringify(value));

vm.runInContext(section('function helperCurrentText()', 'function helperVideoConfig()'),ctx);
vm.runInContext(section('const ts =','// ---------- 프롬프트 조립'),ctx);
vm.runInContext(section('function build(', 'function render(){'),ctx);
Object.assign(ctx,{triggerWords:()=>[],withFaceReferenceRules:text=>text,ONE_TAKE_KEEP:'Continuous take.',ONE_TAKE_FACE_VIEWS:'Face views.',framePromptHead:()=>'Frame head.'});
const old={f:{summary:'Older overview.',style:'Camera stays centered.',keep:'Keep the shape.',subject:'The block.',sound:'Room tone.',music:'N/A',duration:'8'},shots:[[0,'The block moves.'],['3.50','The block rests.']],actionMode:'timeline'};
ctx.S.mode='REF2VA';
ctx.apply(old);
const original=plain(ctx.captureSettings()),before=ctx.build(1,{...old,model:ctx.S});
assert.equal($('actionMode').value,'single');assert($('shots').hidden&&$('summaryBox').hidden&&!$('actionText').hidden);
assert.equal($('actionText').value,'Older overview.\n\nThe block moves.\n\n[3.50s] The block rests.');
assert.equal(ctx.build(1),before);assert.deepEqual(original.shots,old.shots);assert.equal(original.actionMode,'timeline');
assert.equal(ctx.helperCurrentText().context.shots[0][1],$('actionText').value);
assert.equal(ctx.helperCurrentText().context.summary,'');
ctx.manualFinal=true;$('final').value='Hand-written final.';
ctx.setActionMode('timeline');assert(!$('shots').hidden);assert(!$('summaryBox').hidden);
ctx.setActionMode('single');assert.equal(updates,0);
assert.deepEqual(plain(ctx.captureSettings()),{...original,final:'Hand-written final.'});
ctx.manualFinal=false;
$('actionText').value=$('actionText').value.replace('moves','slides');$('actionText').oninput();
const changed=plain(ctx.captureSettings());
assert.deepEqual(changed.shots,[[0,'The block slides.'],['3.50','The block rests.']]);assert.deepEqual(changed.f,old.f);
assert.match(ctx.build(1),/At 00:03\.500, the block rests/);
ctx.apply(changed);assert.deepEqual(plain(ctx.captureSettings()),changed);
$('actionText').value='A new continuous motion.';$('actionText').oninput();
assert.deepEqual(plain(ctx.captureSettings()).shots,[[0,'A new continuous motion.']]);
assert.equal($('summary').value,'');assert.equal(plain(ctx.captureSettings()).actionMode,'single');
for(const mode of ['REF2VA','FL2VA','I2VA']){
 const prompt=ctx.build(1,{...plain(ctx.captureSettings()),model:{mode}});
 for(const token of ['A new continuous motion.','Camera stays centered.','Continuous take.','Room tone.','Keep the shape.'])assert.equal(prompt.split(token).length,2);
 assert.doesNotMatch(prompt,/Older overview|The block rests/);
}
ctx.setActionMode('timeline');assert.equal($('shots').children.length,1,'Edited prose must not restore obsolete timed actions');
ctx.setActionMode('single');
ctx.apply({f:{summary:'Synthetic'},actionMode:'single',shots:[[0,'Loaded prose.']]});
assert.equal($('actionText').value,'Synthetic\n\nLoaded prose.');
$('actionText').value='Programmatic latest prose.';assert.equal(plain(ctx.captureSettings()).shots[0][1],'Programmatic latest prose.');
ctx.apply({f:{summary:''},shots:[[0,'Old first.'],[2,'Old second.']]});assert.equal($('actionMode').value,'single');assert($('shots').hidden);
$('actionText').value='';$('actionText').oninput();assert.equal(ctx.build(1).includes('Old second.'),false);
assert.equal(ctx.captureSettings().f.summary,'');
$('actionText').value='One.\n\n[2.5s] Two.\n\n[4s] Three.';$('actionText').oninput();
assert.deepEqual(plain(ctx.captureSettings()).shots,[[0,'One.'],['2.5','Two.'],['4','Three.']]);
ctx.apply(ctx.captureSettings());assert.equal($('actionText').value,'One.\n\n[2.5s] Two.\n\n[4s] Three.');
console.log('Action editor checks passed: lossless view, automatic assembly, manual final, timed edits, preset round-trip.');
