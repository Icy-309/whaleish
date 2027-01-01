export function dexDataChartUrl(mint:string,created=0,show:'price'|'mcap'='price'){
 const age=created>0?Date.now()-created:0
 const interval=
  age>0&&age<3_600_000?'1s':
  age<6*3_600_000?'15s':'1m'

 return 'https://dexdata.org/embed/'
  +encodeURIComponent(mint)
  +'?interval='+interval
  +'&show='+show
}

export function pumpFunCoinUrl(mint:string){
 return 'https://pump.fun/coin/'+encodeURIComponent(mint)
}