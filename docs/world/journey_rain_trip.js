// Rain exposure belongs to the whole outing, including a shower that ends before arrival.
export function createRainTrip(){
  let wet=false;
  return {
    reset(){wet=false;},
    update(rain,exterior){
      const open=!!rain&&exterior>0;
      if(open)wet=true;
      return open;
    },
    get wet(){return wet;}
  };
}
