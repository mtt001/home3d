// Module worker: the landmark names need the park plan, about 75 ms of main thread on the page.
import {fetchJson} from './fetch_retry.js';
import {landmarkSites} from './journey_landmarks.js';
self.onmessage=async({data:url})=>{
  try{self.postMessage({sites:landmarkSites(await fetchJson(url))});}
  catch(error){self.postMessage({error:String(error)});}
};
