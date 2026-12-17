import {pathToFileURL} from 'node:url'
const {surfaceFamily,families}=await import(pathToFileURL(process.argv[2]+'/assets/f-profiles.mjs'))
import assert from 'node:assert/strict'
const cases=[
 ['tree','warm tree bark','bark'],['tree','sunlit green','canopy'],['f-street-leaves','paint','canopy'],
 ['bakery-main','creamcloth','cloth'],['bakery-main','red brick','brick'],['bakery-main','aged oak','wood'],
 ['bakery-main','warm plaster','plaster'],['bakery-main','limestone','stone'],['bakery-main','bread','crust'],
 ['florist','warm ceramic','ceramic'],['florist','flower','foliage'],['bakery-main','price label',null],
 ['bakery-main','window glass',null],['bakery-main','unknown',null],['ridge','sky',null],['resident-08','eye',null]
]
for(const [key,name,want] of cases){
 const actual=surfaceFamily({key,name})
 assert.equal(actual,want,name)
 if(want)assert(families[want])
}
assert.equal(surfaceFamily({entity:'town-block-02/surface-sidewalk-60'}),'paving')
console.log('17 material checks passed')
