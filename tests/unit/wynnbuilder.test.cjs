"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),{buildURL}=require("../../docs/javascripts/wynnbuilder.js");
const base="https://wynnbuilder.github.io/builder/";
for(const input of [
 base+"#Synthetic_+-",base+"?v=8#Synthetic",base+"?v=123#A0+_-",
 "https://hppeng-wynn.github.io/builder?v=4#8_ABC+-",
 "https://hppeng-wynn.github.io/builder/#ABC", "https://wynnbuilder.github.io/builder#A"
])test("preserve exact "+input,()=>assert.equal(buildURL(input),input));
for(const input of [
 null,undefined,{},1,""," ","/builder/#A","//wynnbuilder.github.io/builder/#A",
 "http://wynnbuilder.github.io/builder/#A","javascript:alert(1)","data:text/html,x",
 "https://example.invalid/builder/#A","https://wynnbuilder.github.io.evil.test/builder/#A",
 "https://evil.test/?x=wynnbuilder.github.io/builder/#A",
 "https://evil.test@wynnbuilder.github.io/builder/#A",
 "https://wynnbuilder.github.io@evil.test/builder/#A",
 "https://wynnbuilder.github.io:443/builder/#A","https://wynnbuilder.github.io:444/builder/#A",
 "https://wynnbuilder.github.io./builder/#A",
 "https://wynnbuilder.github.io/crafter/#A","https://wynnbuilder.github.io/builder/../builder/#A",
 "https://wynnbuilder.github.io/%62uilder/#A","https://wynnbuilder.github.io/builder// #A",
 base,base+"#",base+"?v=8",base+"?v=#A",base+"?v=-1#A",
 base+"?v=1&v=2#A",base+"?redirect=evil#A",base+"?v=1&x=2#A",
 base+"#A%20B",base+"#A/B",base+"#A?B",base+"#A#B",base+"#A B",base+"#日本語",
 base+"#A\n",base+"#A\r",base+"#A\t"," "+base+"#A",base+"#A ",
 base+"#A\u0000",base+"#A\u202e",base+"#A".repeat(17000)
])test("reject "+String(input).slice(0,100),()=>assert.equal(buildURL(input),null));
