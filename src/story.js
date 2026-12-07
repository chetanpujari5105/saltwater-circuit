export const FREE_ROAM = 3;
export const STORY = 4;
export const storyName = 'Last Signal';
export const storyReward = 240;
export const marketContact = [11.9,15.5];
export const ferryRelay = [34.7,50.55];
export const portScanner = [67,-19];
export const vanRoute = [[32,20.7],[67,20.7],[68.5,44],[64,48.15],[40,48.15],ferryRelay];

export const storyStages = {
  storyMeet:['1/7','Talk to Mira outside her garage'],
  storyCar:['2/7','Take Mira’s yellow hatchback'],
  storyMarket:['3/7','Park at the market and talk to Daya'],
  storyTailCar:['4/7','Get in a car to follow the relay van'],
  storyTail:['4/7','Follow the teal relay van'],
  storyRelay:['5/7','Get out and collect the relay from the van'],
  storyGetaway:['6/7','Get into a car and pull away'],
  storyEscape:['6/7','Outrun the patrol'],
  storyReturn:['7/7','Take the relay back to Mira'],
};

export const lines = {
  brief:['The seawall lamps are out. Daya’s got a spare relay at the fish market.',
    'Take the yellow hatchback. Park by the blue awning and find her outside.'],
  market:['The spare’s still in the teal van. Yusuf’s moving it down to the old seawall landing.',
    'Follow him. He’ll leave the relay in the back for you.'],
  finish:['There it is. I can light the seawall again from here.',
    'Take the rest of the evening. The coupe by the waterfront is yours to try.'],
};

export function isEscapeStage(stage) {
  return stage==='escape' || stage==='storyEscape' || stage==='sandboxEscape';
}

export function districtName(x,z) {
  if (x>57 && z>37) return 'FERRY JETTY';
  if (z>41) return 'THE SEAWALL';
  if (x>1 && x<33 && z>-10 && z<25) return 'FISH MARKET';
  if (x<-22 && z>-46 && z<0) return 'MOTOR ROW';
  if (x>55 && z<6) return 'NORTH PORT';
  return 'MIRAVEL';
}
