// The offline copy only updates when sw.js changes, so its VERSION is a hash of the files it holds.
// `npm run stamp` writes it; `npm test` fails if it was forgotten.
const fs=require('fs'),path=require('path'),d=path.join(__dirname,'../docs/'),sw=fs.readFileSync(d+'sw.js','utf8');
const files=eval(sw.match(/FILES=(\[.*?\])/)[1]).map(f=>f=='./'?'index.html':f),h=require('crypto').createHash('sha256');
for(const f of files)h.update(fs.readFileSync(d+f));h.update(sw.replace(/VERSION='[^']*'/,''));
const v=h.digest('hex').slice(0,10),now=sw.match(/VERSION='([^']*)'/)[1];
if(process.argv[2]=='--write'){fs.writeFileSync(d+'sw.js',sw.replace(/VERSION='[^']*'/,`VERSION='${v}'`));console.log('stamped',v)}
else if(v!=now){console.error('docs/ changed but the offline version did not. Run: npm run stamp');process.exit(1)}else console.log('offline version ok',v);
