// What each scene asks the picture model for. Kept on the server, so a visitor can only pick a name.
export const SCENES = {
  booked: ['Booked', 'as the guilty suspect in a police booking photo: standing against a plain height chart with lines and no words, white pillow feathers on the nose and around, hard camera flash, deadpan guilty look'],
  boss: ['The boss', 'as a very disappointed boss: sitting behind a huge polished desk at night in a small shirt collar and tie, city lights in the window behind, one brass lamp, a stern stare at the camera'],
  getaway: ['Getaway driver', 'as a getaway driver at night: both front paws on the steering wheel of an old car, a small knit beanie, wide eyes, the back seat overflowing with bone-shaped biscuits, neon street outside'],
  spa: ['Spa day', 'at a spa: lying in a copper bathtub full of bubbles, a white towel wrapped on the head, one slice of cucumber over one eye, candles, total calm'],
  gym: ['Leg day', 'at a gritty gym: upright on the hind legs in red gym shorts and a sweatband, straining to lift a big barbell, chalk dust in the light'],
  sushi: ['Sushi chef', 'as a sushi chef: in a white apron and headband behind a wooden counter, a plate of four spaces with one piece clearly missing, a guilty sideways look'],
  earth: ['Earth, meet paw', 'in outer space as a giant: sitting on a wooden shelf among the stars, one front paw about to push a small planet Earth off the edge, unimpressed'],
  surf: ['Big wave', 'surfing: balanced on a yellow surfboard inside a huge curling wave, small sunglasses, spray everywhere, warm evening light'],
  salon: ['Salon day', 'at a retro hair salon: sitting in a pink chair under a big hood dryer with colorful curlers in the fur, a magazine with a blank cover, a gossiping look'],
  stadium: ['If it fits', 'grown to a gigantic size and curled up inside a packed football stadium that barely fits, seen from the air at dusk, sleepy and content, no logos'],
  long: ['The long walk', 'with an impossibly long body that stretches all the way down a quiet suburban street behind them, walking toward the camera, face in close view, sunny day'],
  space: ['Fetch, in orbit', 'as an astronaut: floating above Earth in a white space suit with a clear round helmet, paws reaching for a drifting tennis ball, joyful'],
};
export const promptFor = (scene) => `Use the attached photo of a real pet. Make one new photorealistic, funny photograph showing this same animal ${SCENES[scene][1]}.
The animal must be recognizably the same individual: keep the exact breed look, face shape, eye color, ear shape and position, coat length, coat colors and every marking, including asymmetrical ones. Keep any missing leg, eye or ear as it is. Do not make it younger, cleaner or prettier.
Anatomy must be natural: one head, one tail at most, the right number of legs and paws. If the photo shows several animals, use only the most prominent one. Show no people. No text, letters, logos, brands or film and cartoon characters. No blood, injury or genitals. Vertical 3:4 framing with the face clearly visible and in focus.`;
