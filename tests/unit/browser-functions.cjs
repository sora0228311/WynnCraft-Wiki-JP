"use strict";
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../..");
const functions=Object.freeze({
 wikiRollPercent:"identification-tools",endgameEfficiency:"endgame-efficiency",
 professionLevelPlan:"profession-leveling",recipeStockPlan:"profession-recipes",
 professionBoostEstimate:"profession-boosts",professionMoneyPlan:"profession-money",
 professionEfficiency:"profession-efficiency",explorationTravelEstimate:"exploration-travel",rewardPlan:"endgame-rewards"
});
// Execute the complete checked-in browser script, not a copied expression or formula.
// The document stub records registration only; DOM callbacks are not run in a unit test.
function load(name){
 if(!Object.hasOwn(functions,name))throw Error("Unsupported calculation function: "+name);
 const registrations=[];
 const document=Object.freeze({readyState:"loading",addEventListener(type,fn){if(type!=="DOMContentLoaded"||typeof fn!=="function")throw Error("unexpected DOM registration");registrations.push(type);}});
 const context=vm.createContext({document,WikiCalc:require("../../docs/javascripts/calculation-core.js")},{codeGeneration:{strings:false,wasm:false}});
 const file=path.join(root,"docs/javascripts",functions[name]+".js");
 new vm.Script(fs.readFileSync(file,"utf8"),{filename:file}).runInContext(context,{timeout:1000});
 if(registrations.length!==1||typeof context[name]!=="function")throw Error("Browser contract changed: "+name);
 // Copy only result values across realms, preserving null, NaN and Infinity.
 return (...args)=>structuredClone(context[name](...structuredClone(args)));
}
module.exports={load,functions};
