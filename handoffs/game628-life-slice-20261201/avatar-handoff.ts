import catalog from './appearance-catalog.json';

export type Look = Record<keyof typeof catalog.fields, number>;
export type AvatarSelection = { body: string; look: Look };
const fields = Object.keys(catalog.fields) as Array<keyof Look>;
const bodyPattern = /^[0-2][0-2][01][01]$/;
const storageKey = 'game628.appearance.v1';

export function encodeAvatar({body,look}:AvatarSelection):string {
  return ['v2',body,...fields.map(field=>look[field].toString(36))].join('.');
}

export function decodeAvatar(value:string):AvatarSelection {
  const [version,body,...indices] = value.split('.');
  if(version !== 'v2' || !body || !bodyPattern.test(body) || indices.length !== fields.length) {
    throw Error('Invalid expanded avatar selection');
  }
  const look = {} as Look;
  for(const [index,field] of fields.entries()){
    const id = indices[index]!;
    const option = Number.parseInt(id,36);
    if (!/^[0-9a-z]{1,2}$/.test(id) || option.toString(36)!==id || option>=catalog.fields[field].options.length) {
      throw Error(`Unknown avatar option: ${field}`);
    }
    look[field] = option;
  }
  return {body,look};
}

type AvatarEntity = {State?:{current:string};Flag?:{active:boolean};Visibility?:{visible:boolean}};
export function readAvatar(entities:Record<string,AvatarEntity>,shown:string|undefined):AvatarSelection|undefined {
  if(!shown?.startsWith('avatar-') || !entities[shown]?.Visibility?.visible)return;
  const body=shown.slice(7);
  const applied=entities.view?.Flag?.active;
  const requested=applied?entities['applied-look']?.State?.current
    :['expression','build','hat','hand'].map(field=>entities[`state-${field}`]?.State?.current).join('');
  if(requested!==body)return;
  const look = {} as Look;
  for(const field of fields){
    const value=entities[`${applied?'saved':'draft'}-${field}`]?.State?.current;
    const option=Number(value);
    if(value===undefined || !Number.isInteger(option) || option<0 || option>=catalog.fields[field].options.length)return;
    look[field]=option;
  }
  return {body,look};
}
export function saveAvatar(selection:AvatarSelection):void {
  try {localStorage.setItem(storageKey,JSON.stringify(selection));} catch { /* Current street session still uses the URL handoff. */ }
}
