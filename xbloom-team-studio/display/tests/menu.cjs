// Native ArduinoJson test. Compile output with the ArduinoJson src include directory.
const fs=require('fs'),read=f=>fs.readFileSync('BloomPanel/'+f,'utf8');
const display=read('display.h'),desk=read('desk.h');
const menu=JSON.parse(desk.split('R"menu(')[1].split(')menu"')[0]);
const full=Array.from({length:24},(_,i)=>({...menu[i%3],n:'가'.repeat(38)+String(i).padStart(2,'0'),pick:i===18,taste:'맛'.repeat(12)}));
const invalid=[[{...menu[0],taste:'가'.repeat(13)}],[{...menu[1],pick:1}],[{...menu[0],pick:true},{...menu[1],pick:true}],[{...menu[2],taste:'🙂'}]];
const json=a=>'R"menu('+JSON.stringify(a)+')menu"';
console.log([
'#include <ArduinoJson.h>','#include <cassert>','#include <cstdio>','#include <string>',
'using String=std::string;',read('recipe.h').replace('#pragma once',''),
'static Recipe pending[24];',display.slice(display.indexOf('static int letter'),display.indexOf('#include "paint.h"')),
'int widthText(const char* s){return strlen(s);}',
desk.slice(desk.indexOf('static int decodeMenu'),desk.indexOf('static String readMenu')),
'int main(){',
'assert(decodeMenu('+json(full)+')==24);',
'assert(pending[18].featured && !pending[17].featured && strlen(pending[0].taste)==36);',
'assert(decodeMenu('+json(menu)+')==3 && !pending[0].featured && !pending[0].taste[0]);',
...invalid.map(a=>'assert(decodeMenu('+json(a)+')==-1);'),
'puts("PASS: native menu, v4 defaults, max names/notes, one pick, type and character validation");}'
].join('\n'));
