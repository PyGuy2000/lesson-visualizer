#!/usr/bin/env node
// Build one self-contained tour page: node build.mjs <tour.json> <out.html>
import fs from "fs"; import path from "path"; import {fileURLToPath} from "url";
import {layout} from "./layout.mjs";
const here=path.dirname(fileURLToPath(import.meta.url));
const [dataPath,outPath]=process.argv.slice(2);
if(!dataPath||!outPath){ console.error("usage: build.mjs <tour.json> <out.html>"); process.exit(2); }
const tour=JSON.parse(fs.readFileSync(dataPath,"utf8"));
if(tour.nodes.some(n=>n.x===undefined)) await layout(tour);
const template=fs.readFileSync(path.join(here,"../assets/template.html"),"utf8");
const json=JSON.stringify(tour).replace(/<\//g,"<\\/");   // a body cannot close the script tag
if(!template.includes("/*__TOUR_DATA__*/null")) throw new Error("template has no data slot");
const html=template.replace("/*__TOUR_DATA__*/null",()=>json).replace("<title>Lesson Tour</title>",()=>`<title>${tour.meta.title.replace(/</g,"&lt;")}</title>`);
fs.writeFileSync(outPath,html);
console.log(`wrote ${outPath} (${tour.lessons.length} lessons, ${tour.nodes.length} parts, ${tour.edges.length} links)`);
