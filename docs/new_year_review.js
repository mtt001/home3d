// Run in look.py's page after loading ?nye=00:00:01. No clock or particle changes.
export async function review(w){
  const stage=document.getElementById('stage');
  stage.homeFireworks();
  await w(18000);
  return {time:window.__newYear.show.time,pose:window.__newYear.show.inspectPose()};
}
