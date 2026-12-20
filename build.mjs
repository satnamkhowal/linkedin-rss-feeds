import {mkdir,writeFile,rename} from 'node:fs/promises'
const sources=["grootsoftware.com/blog.html","grootacademy.com/blog/","forskcodingschool.com/blog/","jaipurengineers.com/blog","cadmateindia.com/blog/","mangoengineers.com/blog-standard","collegeinjaipur.com/blog/","forsktechnologies.com/blog.html"]
const names=['Groot Software','Groot Academy','Forsk Coding School','Jaipur Engineers','CadMate India','Mango Engineers','College in Jaipur','Forsk Technologies']
const clean=s=>s.replace(/<[^>]*>/g,' ').replace(/&(?:amp|#38);/gi,'&').replace(/&quot;/g,'"').replace(/&#0*39;|&apos;/g,"'").replace(/&nbsp;/g,' ').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/\s+/g,' ').trim()
const xml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
async function read(url,host){
  for(let i=0;i<5;i++){
    if(url.protocol!=='https:'||url.host.replace(/^www\./,'')!==host||url.username||url.password)throw Error('Unexpected origin')
    let r
    for(let attempt=0;attempt<3;attempt++){
      try{
        r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(20000)})
        if(r.status<500||attempt===2)break
        await r.body?.cancel()
      }catch(err){if(attempt===2)throw Error(url.href+' '+(err.cause?.code||err.message))}
      await new Promise(resolve=>setTimeout(resolve,1500*(attempt+1)))
    }
    if(r.status>=300&&r.status<400&&r.headers.has('location')){url=new URL(r.headers.get('location'),url);continue}
    if(!r.ok||!r.headers.get('content-type')?.includes('html'))throw Error(url+' '+r.status)
    return [url,await r.text()]
  }
  throw Error('Redirect limit')
}
sources.push('swiggywala.com/blog.php','forskcodingschool.com/blog/','swiggywala.com/blog.php','grootsoftware.com/blog.html')
names.push('Swiggy Wala','Internship projects from Forsk Coding School','Jaipur travel from Swiggy Wala','Cloud articles from Groot Software')
const topics={9:['internship-projects',/internship/i],10:['jaipur-travel',/jaipur/i],11:['cloud-articles',/cloud/i]}
async function build(source,i){
  const host=source.split('/')[0],name=names[i]
  const [index,html]=await read(new URL('https://'+source),host)
  const urls=new Set(),items=new Map()
  for(const match of html.matchAll(/<a\b[^>]*?\bhref=["']([^"']+)["']/gi)){
    const u=new URL(match[1],index.origin)
    if(u.hostname!==host||u.hash||(topics[i]&&!topics[i][1].test(u.pathname)))continue
    if(/^\/blog\/[a-z0-9-]{9,}(?:\.html|\.php|\/)?$/i.test(u.pathname)&&!/learning-guides|page-|category|index\.php/.test(u.pathname)
      || i===3&&/^\/blogs\/post\?slug=[a-z0-9-]+$/.test(u.pathname+u.search)
      || i===5&&/^\/blog-[\w-]+\.html$/.test(u.pathname)
      || [0,7,11].includes(i)&&/^\/(?:google-cloud-.*guide|unlocking-|harnessing-|seamless-|insider-|why-full-stack-|full-stack-developer-course-in-jaipur\/)/.test(u.pathname))urls.add(u.href)
  }
  for(const url of [...urls].slice(0,14)){
    try{
      const [link,page]=await read(new URL(url),host)
      const title=clean(page.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||page.match(/<title[^>]*>(.*?)<\/title>/i)?.[1]||'')
      if(title.length<12||/not found|404|page unavailable|blog details|techco|octal|^blog\b/i.test(title)||link.pathname==='/'||link.href===index.href)continue
      const desc=clean(page.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']{35,320})["']/i)?.[1]||title)
      const href=xml(link.href)
      items.set(href,'<item><title>'+xml(title)+'</title><link>'+href+'</link><guid isPermaLink="true">'+href+'</guid><description>'+xml(desc)+'</description></item>')
      if(items.size===8)break
    }catch(e){console.warn(url,e.message)}
  }
  if(!items.size)throw Error(host+' has no verified articles')
  const file='public/'+(topics[i]?.[0]||host)+'.xml'
  await writeFile(file+'.tmp','<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>'+name+' Blog</title><link>'+xml(index.href)+'</link><description>Articles from '+name+'</description>\n'+[...items.values()].join('\n')+'\n</channel></rss>\n')
  await rename(file+'.tmp',file)
  console.log(name,items.size)
}
await mkdir('public',{recursive:true})
for(let start=0;start<sources.length;start+=4){
  const results=await Promise.allSettled(sources.slice(start,start+4).map((s,j)=>build(s,start+j)))
  for(const r of results)if(r.status==='rejected'){console.error(r.reason);process.exitCode=1}
}
