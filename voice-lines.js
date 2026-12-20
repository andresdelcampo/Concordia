// Bridge, flight and civilian messages name ships, places and pilots, so they
// are recorded as phrases. Phrases carry a + in the bank and no end mark.
const phrase=s=>'+'+s.replace(/[.,?!]+$/,'')
// Cover text with the longest recorded phrases. Each comes with the pause that
// follows it, in seconds. Returns null when a part has no recording.
export function compose(lines,who,text){
 const ends=[text.length]
 for(let i=text.lastIndexOf(' ');i>0;i=text.lastIndexOf(' ',i-1))ends.push(i)
 for(const end of ends){
  const part=text.slice(0,end),key=who+'|'+phrase(part)
  if(!lines.has(key))continue
  if(end===text.length)return [{key,pause:0}]
  const rest=compose(lines,who,text.slice(end+1))
  if(rest)return [{key,pause:/[.?!]$/.test(part)?.17:.05},...rest]
 }
 return null
}
