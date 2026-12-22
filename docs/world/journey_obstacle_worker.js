// Module worker: the walk's obstacle list and routes (journey_avoid.js planWalkData). Only plain data crosses threads.
import {planWalkData} from './journey_avoid.js';
self.onmessage=({data})=>planWalkData(data).then(plan=>self.postMessage(plan),()=>self.postMessage(null));
