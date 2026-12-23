
export interface WorkoutStep {
  name: string;
  section: string;
  duration: number | null;
  group1?: string;
  group2?: string;
  description?: string;
}

export const workout: WorkoutStep[] = [];

// ALKULÄMPPÄ

workout.push({
  name: 'Alkulämppä',
  section: 'Yleislämmittely',
  duration: 600
});

// HIPPALEIKIT

for (const name of [
  'Olkapäähippa',
  'Reisihippa',
  'Molemmat'
]) {
  for (let round = 1; round <= 4; round++) {
    workout.push({
      name: `${name} ${round}/4`,
      section: 'Hippaleikit',
      duration: 60
    });
  }
}

workout.push({
  name: 'Juomatauko',
  section: 'Tauko',
  duration: null
});

// HELVETTI

const group1 = [
  'Polvennostojuoksu',
  'Puhtaat linkkarit',
  'Yhden jalan loikat',
  'Punnerrukset',
  'Ass to grass -hypyt',
  'Selkä',
  'Juoksu 1',
  'Lepo',
  'Juoksu 2',
  'Lepo'
];

const group2 = [
  'Puhtaat linkkarit',
  'Polvennostojuoksu',
  'Punnerrukset',
  'Yhden jalan loikat',
  'Selkä',
  'Ass to grass -hypyt',
  'Lepo',
  'Juoksu 1',
  'Lepo',
  'Juoksu 2'
];

for (let i = 0; i < 10; i++) {
  workout.push({
    name: `Helvetti ${i + 1}/10`,
    section: 'Helvetti',
    duration: 30,
    group1: group1[i],
    group2: group2[i]
  });

  if (i < 9) {
    workout.push({
      name: 'Palautuminen',
      section: 'Helvetti',
      duration: i === 5 ? 60 : 15
    });
  }
}

workout.push({
  name: 'Juomatauko',
  section: 'Tauko',
  duration: null
});

// RANDORI

for (let round = 1; round <= 8; round++) {
  workout.push({
    name: `Randori ${round}/8`,
    section: 'Randori',
    duration: 180
  });

  if (round < 8) {
    workout.push({
      name: 'Randoritauko',
      section: 'Randori',
      duration: 90
    });
  }
}

workout.push({
  name: 'Juomatauko',
  section: 'Tauko',
  duration: null
});

// LOPPURUTISTUS

for (const name of [
  '50 punnerrusta',
  '50 linkkaria',
  '50 kyykkyä',
  'Loppuverryttely',
  'Loppukumarrus'
]) {
  workout.push({
    name,
    section: 'Loppurutistus',
    duration: null
  });
}
