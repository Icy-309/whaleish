/// <reference types="vitest/config" />
import {defineConfig,loadEnv} from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({mode})=>{
 const env=loadEnv(mode,process.cwd(),'')
 const siteUrl=(env.VITE_SITE_URL||'https://whaleish.fun').replace(/\/$/,'')

 return {
 plugins:[
  react(),
  {
   name:'absolute-og-image',
   transformIndexHtml(html){
    return html
     .replaceAll(
      'content="/og-image.jpg"',
      `content="${siteUrl}/og-image.jpg"`
     )
     .replace(
      '<meta property="og:type" content="website" />',
      `<meta property="og:url" content="${siteUrl}/" />\n    <meta property="og:type" content="website" />`
     )
   }
  }
 ],
 server:{
  host:true,
  port:5173,
  strictPort:false
 },
 preview:{
  port:4173
 },
 build:{
  target:'es2022',
  cssMinify:true,
  sourcemap:false
 },
 test:{
  environment:'node',
  include:['src/**/*.test.ts']
 }
}})
