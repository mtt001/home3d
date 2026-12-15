// A journey crossing takes priority over the ordinary signal cycle.
export function vehicleGreen(id,time,crossing){
  if(crossing?.signal===id)return !crossing.green;
  let hash=0;
  for(const c of String(id))hash=(hash*31+c.charCodeAt(0))>>>0;
  return (time+(hash%1800)/100)%18<12;
}
