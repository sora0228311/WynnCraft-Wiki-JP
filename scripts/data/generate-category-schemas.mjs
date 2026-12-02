import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

function generateSchemas(manifest) {
  const rows=manifest.trim().split('\n').map(line=>line.split('|'));
  const keys=rows.map(row=>row[0]);
  if(keys.length!==40||new Set(keys).size!==40||rows.some(row=>row.length!==4))throw Error('Invalid category manifest');
  const root='https://wynncraft-wiki-jp.invalid/schemas/';
  const common=root+'common.schema.json';
  const uuid='[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
  const itemTypes=['weapons','armour','accessories','other-items','powders','tomes-aspects','crafted-items','materials-ingredients','gathering-tools'];
  const contentTypes=['quests','mobs','bosses','dungeons','raids','discoveries','secret-discoveries','loot-chests','lootruns','world-events','guilds','guild-wars','guild-raids','npcs'];
  const types=s=>s==='items'?itemTypes:s==='equipment'?['weapons','armour','accessories','crafted-items']:s==='content'?contentTypes:s==='all'?keys: [s];
  const ref=(s)=>({oneOf:types(s).map(key=>{if(!keys.includes(key))throw Error('Unknown target '+key);return {type:'object',properties:{datasetType:{const:key},id:{type:'string',pattern:'^'+key+':'+uuid+'$'}},required:['datasetType','id'],additionalProperties:false};})});
  const str={type:'string',minLength:1,pattern:'\\S'};
  const array=items=>({type:'array',items});
  const obj=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
  const coord={$ref:common+'#/$defs/coordinate'};
  const scalar={n:['integer',{type:'integer',minimum:0}],p:['number',{type:'number',minimum:0}],s:['integer',{type:'integer',minimum:1,maximum:5}],percent:['number',{type:'number',minimum:0,maximum:100}],t:['text',str],b:['boolean',{type:'boolean'}],c:['coordinate',coord],r:['range',{$ref:common+'#/$defs/range'}],dt:['text',{type:'string',format:'date-time'}],url:['text',{type:'string',format:'uri',pattern:'^https?://'}],ls:['list',array(str)],coords:['list',array(coord)],steps:['list',array(obj({stepId:str,description:str,coordinate:coord,spoiler:{type:'boolean'}},['stepId','description','spoiler']))],metrics:['object',{type:'object',propertyNames:{pattern:'\\S'},additionalProperties:{allOf:[{$ref:common+'#/$defs/fact'},{properties:{valueType:{enum:['integer','number','range']}}}]}}],category:['text',{enum:keys.filter(k=>k!=='translations')}],priceKind:['text',{enum:['listing','transaction']}] };
  const field=(code)=>{
    const known=code.startsWith('!');if(known)code=code.slice(1);
    let spec;
    if(code.startsWith('@')){const list=code.endsWith('*'),target=code.slice(1,list?-1:undefined);spec=[list?'list':'reference',list?array(ref(target)):ref(target)];}
    else if(code.startsWith('#'))spec=['list',array(obj({item:ref(code.slice(1)),quantity:{type:'integer',minimum:1}}))];
    else spec=scalar[code];
    if(!spec)throw Error('Unknown field type '+code);
    return {properties:{valueType:{const:spec[0]},...(known?{state:{const:'known'}}:{})},if:{properties:{state:{const:'known'}},required:['state']},then:{properties:{value:spec[1]}}};
  };
  const parse=s=>s.trim()?s.trim().split(/\s+/).map(token=>token.split(':')):[];
  const schemas={};
  for(const [key,source,required,optional] of rows){
    const requiredFields=parse(required),optionalFields=parse(optional),fields=[...requiredFields,...optionalFields];
    if(new Set(fields.map(x=>x[0])).size!==fields.length||fields.some(x=>x.length!==2))throw Error('Duplicate or invalid field '+key);
    const relation=(name,targets)=>({properties:{relation:{const:name},datasetType:{enum:targets}},required:['relation','datasetType']});
    const relationRules=key==='translations'?[relation('translation_of',keys.filter(k=>k!==key))]:[relation('related',keys),relation('translation',['translations'])];
    const references={items:{allOf:[{anyOf:relationRules},{oneOf:keys.map(k=>({properties:{datasetType:{const:k},id:{pattern:'^'+k+':'+uuid+'$'}}}))}]}};
    schemas[key]={$schema:'https://json-schema.org/draft/2020-12/schema',$id:root+'categories/'+key+'.schema.json',title:'Wynncraft JP Wiki '+key,description:'B-04; AGENTS.md '+source,allOf:[{$ref:common},{properties:{datasetType:{const:key},records:{items:{properties:{id:{pattern:'^'+key+':'+uuid+'$'},facts:{type:'object',properties:Object.fromEntries(fields.map(([name,code])=>[name,field(code)])),required:requiredFields.map(x=>x[0]),additionalProperties:false},references}}}}}]};
  }
  return schemas;
}

const base=fileURLToPath(new URL('../../',import.meta.url));
const manifest=readFileSync(base+'data/category-fields.psv','utf8');
const schemas=generateSchemas(manifest);
mkdirSync(base+'data/schemas/categories',{recursive:true});
for(const [key,schema] of Object.entries(schemas))writeFileSync(base+'data/schemas/categories/'+key+'.schema.json',JSON.stringify(schema)+'\n');
